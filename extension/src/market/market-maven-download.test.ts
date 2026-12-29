import AdmZip from 'adm-zip';
import { XMLParser } from 'fast-xml-parser';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, expect, test, vi } from 'vitest';

const { mockRunMaven, mockShow, mockVscode } = vi.hoisted(() => ({
  mockRunMaven: vi.fn(),
  mockShow: vi.fn(),
  mockVscode: { isTrusted: true, values: {} as Record<string, string>, globalValues: {} as Record<string, string> }
}));

vi.mock('vscode', () => ({
  l10n: { t: (message: string) => message },
  window: { createOutputChannel: (name: string) => ({ name, show: mockShow }) },
  workspace: {
    get isTrusted() {
      return mockVscode.isTrusted;
    },
    getConfiguration: () => ({
      get: (key: string) => mockVscode.values[key],
      inspect: (key: string) => ({ globalValue: mockVscode.globalValues[key] })
    })
  }
}));

vi.mock('../editors/restclient-editor/maven-runner', () => ({ runMavenCommand: mockRunMaven }));

import { createDownloadPom, downloadProjects, splitProduct } from './market-maven-download';

const demo = { groupId: 'com.axonivy.demo', artifactId: 'sample-demo', version: '14.0.0', type: 'iar' };
const repository = { id: 'demo-repo', url: 'https://repo.example.com?a=1&b=2', snapshots: { enabled: 'true' } };

const readPom = (directory: string) => new XMLParser().parse(readFileSync(path.join(directory, 'pom.xml'), 'utf8')).project;

beforeEach(() => {
  mockShow.mockReset();
  mockRunMaven.mockReset().mockImplementation(async (directory: string) => {
    const { outputDirectory, artifactItems } = readPom(directory).build.plugins.plugin.configuration;
    writeFileSync(path.join(outputDirectory, `${artifactItems.artifactItem.artifactId}.iar`), 'content');
  });
  mockVscode.isTrusted = true;
  mockVscode.values = {};
  mockVscode.globalValues = {};
});

test('splits selected projects from installers of the engine', () => {
  const dependencyInstaller = { id: 'maven-dependency' as const, data: { dependencies: [demo] } };
  const { imports, engineProduct } = splitProduct({
    minimumIvyVersion: '14.0.0',
    installers: [
      { id: 'maven-import', data: { projects: [demo, { ...demo, artifactId: 'skipped', importInWorkspace: false }] } },
      dependencyInstaller
    ]
  });
  expect(imports).toEqual([{ projects: [demo] }]);
  expect(engineProduct).toEqual({ minimumIvyVersion: '14.0.0', installers: [dependencyInstaller] });
});

test('has no engine product or imports if there is nothing to do', () => {
  const { imports, engineProduct } = splitProduct({
    installers: [{ id: 'maven-import', data: { projects: [{ ...demo, importInWorkspace: false }] } }]
  });
  expect(imports).toEqual([]);
  expect(engineProduct).toBeUndefined();
});

test('creates pom with repositories and artifacts', () => {
  const pom = new XMLParser().parse(createDownloadPom({ projects: [{ ...demo, type: undefined }], repositories: [repository] }, '/tmp/a & b'));
  expect(pom.project.repositories.repository).toEqual({ ...repository, snapshots: { enabled: true } });
  expect(pom.project.build.plugins.plugin.configuration).toEqual({
    outputDirectory: '/tmp/a & b',
    stripVersion: true,
    artifactItems: { artifactItem: demo }
  });
});

test('rejects invalid coordinates and expressions', () => {
  expect(() => createDownloadPom({ projects: [{ ...demo, artifactId: '../evil' }] }, 'out')).toThrow('Invalid Maven artifactId');
  expect(() => createDownloadPom({ projects: [{ ...demo, version: undefined }] }, 'out')).toThrow('Invalid Maven version');
  expect(() =>
    createDownloadPom({ projects: [demo], repositories: [{ id: 'evil', url: 'https://example.com/${env.TOKEN}' }] }, 'out')
  ).toThrow('expressions are not allowed');
});

test('downloads projects of all installers into one zip and cleans up', async () => {
  const { iars, file } = await downloadProjects([{ projects: [demo] }, { projects: [{ ...demo, artifactId: 'other-demo' }] }]);

  expect(iars.sort()).toEqual(['other-demo.iar', 'sample-demo.iar']);
  const entries = new AdmZip(Buffer.from(await file.arrayBuffer())).getEntries().map(entry => entry.entryName);
  expect(entries.sort()).toEqual(['other-demo.iar', 'sample-demo.iar']);
  const [directory, command] = mockRunMaven.mock.calls[0] as [string, string];
  expect(command).toBe('mvn dependency:copy -B -ntp');
  expect(existsSync(directory)).toBe(false);
});

test('rejects projects with the same artifactId', async () => {
  await expect(downloadProjects([{ projects: [demo, { ...demo, groupId: 'other' }] }])).rejects.toThrow('same artifactId: sample-demo');
  expect(mockRunMaven).not.toHaveBeenCalled();
});

test('uses settings of the Maven extension', async () => {
  mockVscode.values = { 'executable.path': '/my maven/mvn', settingsFile: '/my/settings.xml' };
  await downloadProjects([{ projects: [demo] }]);
  expect(mockRunMaven.mock.calls[0]?.[1]).toBe('"/my maven/mvn" dependency:copy -B -ntp -s "/my/settings.xml"');
});

test('ignores workspace settings in untrusted workspace', async () => {
  mockVscode.isTrusted = false;
  mockVscode.values = { 'executable.path': './evil' };
  mockVscode.globalValues = { 'executable.path': '/user/mvn' };
  await downloadProjects([{ projects: [demo] }]);
  expect(mockRunMaven.mock.calls[0]?.[1]).toBe('"/user/mvn" dependency:copy -B -ntp');
});

test('shows output and cleans up if Maven fails', async () => {
  mockRunMaven.mockRejectedValue(new Error('exit code 1'));
  await expect(downloadProjects([{ projects: [demo] }])).rejects.toThrow('Could not download the projects with Maven');
  expect(mockShow).toHaveBeenCalledOnce();
  expect(existsSync(mockRunMaven.mock.calls[0]?.[0] as string)).toBe(false);
});
