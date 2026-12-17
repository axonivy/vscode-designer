import { expect, test, vi } from 'vitest';
import { parentVersionForEngine, parentVersionMessage, readIvyParent } from './pom-validation';

vi.mock('vscode', () => ({
  l10n: {
    t: (message: string, ...args: string[]) => message.replace(/\{(\d+)\}/g, (placeholder, index) => args[Number(index)] ?? placeholder)
  }
}));
vi.mock('../project-explorer/ivy-project-manager', () => ({ IvyProjectManager: { instance: {} } }));
vi.mock('./engine-manager', () => ({ IvyEngineManager: { instance: {} } }));

test.each([
  ['14.0.2', false],
  ['14.0.3-m10', false],
  ['14.0.3', false],
  ['14.0.3-SNAPSHOT', true],
  ['14.0.4', true],
  ['14.0.10-SNAPSHOT', true]
])('checks parent %s against an official Engine', (parent, newer) => {
  const message = parentVersionMessage(parent, { version: '14.0.3.12345', buildType: 'official' });
  expect(message).toBe(
    newer
      ? `This project uses Ivy ${parent}, which is newer than the running Ivy Engine (14.0.3). Update the VS Code extension, use a newer Ivy Engine, or downgrade the ivy-project-parent version.`
      : undefined
  );
});

const milestone = { version: '14.0.3.12345', buildType: 'milestone' };

test('creates the matching parent version for each Engine build type', () => {
  expect(parentVersionForEngine({ version: '14.0.3.12345', buildType: 'official' })).toBe('14.0.3');
  expect(parentVersionForEngine({ version: '14.0.3.12345', buildType: 'dev' })).toBe('14.0.3-SNAPSHOT');
  expect(parentVersionForEngine(milestone)).toBe('14.0.3');
  expect(parentVersionForEngine({ version: '14.0.3.12345', buildType: 'milestone' })).toBe('14.0.3');
});

test.each([
  ['14.0.2', false],
  ['14.0.3-m1', false],
  ['14.0.3-m2', false],
  ['14.0.3', true],
  ['14.0.3-SNAPSHOT', true],
  ['14.0.4-m1', true],
  ['14.0.4', true]
])('checks parent %s against a milestone Engine', (parent, newer) => {
  const message = parentVersionMessage(parent, milestone);
  if (newer) {
    expect(message).toContain(
      `This project uses Ivy ${parent}, which is newer than the running Ivy Engine (14.0.3).`
    );
  } else {
    expect(message).toBeUndefined();
  }
});

test('compares only the milestone stage when the milestone number is unavailable', () => {
  const engineWithoutMilestone = { version: '14.0.3.12345', buildType: 'milestone' };
  expect(parentVersionMessage('14.0.3-m3', engineWithoutMilestone)).toBeUndefined();
  expect(parentVersionMessage('14.0.3-SNAPSHOT', engineWithoutMilestone)).toContain(
    'newer than the running Ivy Engine (14.0.3)'
  );
  expect(parentVersionMessage('14.0.4-m3', engineWithoutMilestone)).toContain(
    'newer than the running Ivy Engine (14.0.3)'
  );
});

test('compares only the numeric version when the Engine does not report its build type', () => {
  const engine = { version: '14.0.3.12345' };
  expect(parentVersionMessage('14.0.3-SNAPSHOT', engine)).toBeUndefined();
  expect(parentVersionMessage('14.1.0', engine)).toContain('newer than the running Ivy Engine (14.0.3)');
});

const nightly = { version: '14.0.3.12345', buildType: 'dev' };

test.each(['14.0.2', '14.0.3'])('offers a matching snapshot or a release Engine for older parent %s', parent => {
  const message = parentVersionMessage(parent, nightly);
  expect(message).toContain(`The Designer is using a Nightly Ivy Engine (14.0.3), but the ivy-project-parent version is ${parent}.`);
  expect(message).toContain('Set the parent version to 14.0.3-SNAPSHOT to match');
  expect(message).toContain('switching to a release version of the Designer extension');
});

test.each(['14.0.4', '14.0.4-SNAPSHOT'])('offers upgrade or downgrade advice for newer parent %s', parent => {
  const message = parentVersionMessage(parent, nightly);
  expect(message).toContain(
    `The Designer is using a Nightly Ivy Engine (14.0.3), but the ivy-project-parent version is ${parent}, which is newer.`
  );
  expect(message).toContain('Update the Designer extension, use a newer Ivy Engine, or downgrade');
});

test('does not warn on a matching snapshot', () => {
  expect(parentVersionMessage('14.0.3-SNAPSHOT', nightly)).toBeUndefined();
});

const parent = (groupId = 'com.axonivy.ivy.api') =>
  `<parent><groupId>${groupId}</groupId><artifactId>ivy-project-parent</artifactId><version>\r\n  14.0.4  \r\n</version></parent>`;

test.each([
  ['14.0.4', '14.0.4'],
  ['14&#46;0.4', '14.0.4'],
  ['14.0.3-m1', '14.0.3-m1']
])('reads the direct Ivy parent version and locates its raw value %s', (rawVersion, version) => {
  const parentXml = parent().replace('14.0.4', rawVersion);
  const xml = `<project xmlns="http://maven.apache.org/POM/4.0.0"><version>14.0.4</version>${parentXml}</project>`;
  const startOffset = xml.lastIndexOf(rawVersion);
  expect(readIvyParent(xml)).toEqual({ version, startOffset, endOffset: startOffset + rawVersion.length });
});

test.each([parent('com.example'), `<!-- ${parent()} -->`, `<profiles><profile>${parent()}</profile></profiles>`])(
  'ignores POMs without a direct Axon Ivy parent',
  xml => {
    expect(readIvyParent(`<project>${xml}</project>`)).toBeUndefined();
  }
);
