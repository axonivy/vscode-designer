import AdmZip from 'adm-zip';
import { XMLBuilder } from 'fast-xml-parser';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { l10n, window, workspace } from 'vscode';
import { runMavenCommand } from '../editors/restclient-editor/maven-runner';
import type { MarketProduct, MavenProjectInstaller, Project } from './generated/market-product';

const MAVEN_DEPENDENCY_PLUGIN_VERSION = '3.11.0';
const COORDINATE_PATTERN = /^[\w.-]+$/;

const outputChannel = window.createOutputChannel('Axon Ivy Market');

/**
 * Splits a product into the Maven projects, which are downloaded by the extension,
 * and the remaining installers, which are still executed by the engine.
 */
export const splitProduct = (product: MarketProduct) => {
  const installers = product.installers ?? [];
  const imports = installers
    .filter(installer => installer.id === 'maven-import')
    .map(installer => installer.data as MavenProjectInstaller)
    .map(data => ({ ...data, projects: data.projects.filter(project => project.importInWorkspace !== false) }))
    .filter(data => data.projects.length > 0);
  const others = installers.filter(installer => installer.id !== 'maven-import');
  return { imports, engineProduct: others.length > 0 ? { ...product, installers: others } : undefined };
};

/** Downloads the projects with the Maven CLI and returns them as one ZIP, containing an `<artifactId>.iar` for each project. */
export const downloadProjects = async (imports: MavenProjectInstaller[]) => {
  assertUniqueArtifactIds(imports.flatMap(data => data.projects));
  const tmpDir = await mkdtemp(path.join(tmpdir(), 'ivy-market-'));
  try {
    const iarDir = path.join(tmpDir, 'iars');
    await mkdir(iarDir);
    for (const data of imports) {
      await writeFile(path.join(tmpDir, 'pom.xml'), createDownloadPom(data, iarDir));
      await runDownload(tmpDir);
    }
    const iars = (await readdir(iarDir)).filter(file => file.endsWith('.iar'));
    const zip = new AdmZip();
    iars.forEach(iar => zip.addLocalFile(path.join(iarDir, iar)));
    return { iars, file: new File([new Uint8Array(zip.toBuffer())], 'market-product.zip', { type: 'application/zip' }) };
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
};

const runDownload = async (directory: string) => {
  try {
    await runMavenCommand(directory, `${mavenExecutable()} dependency:copy -B -ntp${mavenSettings()}`, { outputChannel, show: false });
  } catch (error) {
    outputChannel.show(true);
    throw new Error(
      l10n.t('Could not download the projects with Maven. See the "{0}" output for details.', outputChannel.name),
      { cause: error }
    );
  }
};

const mavenExecutable = () => {
  const setting = mavenSetting('executable.path');
  return setting ? `"${setting}"` : 'mvn';
};

const mavenSettings = () => {
  const setting = mavenSetting('settingsFile');
  return setting ? ` -s "${setting}"` : '';
};

const mavenSetting = (key: string) => {
  const config = workspace.getConfiguration('maven', workspace.workspaceFolders?.[0]?.uri);
  // same as the Maven extension: do not let an untrusted workspace decide what is executed
  const value = workspace.isTrusted ? config.get<string | null>(key) : config.inspect<string | null>(key)?.globalValue;
  return value?.trim();
};

export const createDownloadPom = ({ projects, repositories }: MavenProjectInstaller, outputDirectory: string) => {
  const pom = {
    project: {
      '@_xmlns': 'http://maven.apache.org/POM/4.0.0',
      modelVersion: '4.0.0',
      groupId: 'com.axonivy.market',
      artifactId: 'market-download',
      version: '1',
      packaging: 'pom',
      repositories: { repository: repositories ?? [] },
      build: {
        plugins: {
          plugin: {
            groupId: 'org.apache.maven.plugins',
            artifactId: 'maven-dependency-plugin',
            version: MAVEN_DEPENDENCY_PLUGIN_VERSION,
            configuration: {
              outputDirectory,
              stripVersion: true,
              artifactItems: { artifactItem: projects.map(toArtifactItem) }
            }
          }
        }
      }
    }
  };
  assertNoExpressions(repositories);
  return new XMLBuilder({ ignoreAttributes: false, format: true }).build(pom);
};

const toArtifactItem = ({ groupId, artifactId, version, type = 'iar' }: Project) => {
  const item = { groupId, artifactId, version, type };
  for (const [key, value] of Object.entries(item)) {
    if (!value || !COORDINATE_PATTERN.test(value)) {
      throw new Error(`Invalid Maven ${key} "${value ?? ''}" in product.json.`);
    }
  }
  return item;
};

// Maven would replace expressions like ${env.TOKEN}, which could leak local values to a remote repository.
const assertNoExpressions = (repositories: MavenProjectInstaller['repositories']) => {
  if (JSON.stringify(repositories ?? []).includes('${')) {
    throw new Error('Maven expressions are not allowed in the repositories of a product.json.');
  }
};

const assertUniqueArtifactIds = (projects: Project[]) => {
  const artifactIds = projects.map(project => project.artifactId);
  const duplicates = new Set(artifactIds.filter((id, index) => artifactIds.indexOf(id) !== index));
  if (duplicates.size > 0) {
    throw new Error(`Multiple projects with the same artifactId: ${[...duplicates].join(', ')}.`);
  }
};
