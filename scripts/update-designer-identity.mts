/// <reference types="node" />

import { readdir, readFile, writeFile } from 'node:fs/promises';

const version = process.argv[2];
const [major, minor] = version.split('.').map(Number);
const isLTS = major % 2 === 0;
const identityVersion = isLTS ? `${major}` : `${major}-${minor}`;
const extensionId = `vscode-designer-${identityVersion}`;
const displayVersion = isLTS ? `${major}` : `${major}.${minor}`;
const displayName = `Axon Ivy PRO Designer ${displayVersion}`;
const extensionDir = new URL('../extension/', import.meta.url);

const documentationFiles = [
  new URL('README.md', extensionDir),
  new URL('assets/test-project-templates/ivy-process-test.java.template', extensionDir),
  new URL('assets/test-project-templates/ivy-test.java.template', extensionDir),
  new URL('assets/test-project-templates/ivy-web-test-it.java.template', extensionDir),
  new URL('../playwright/tests/workspaces/screenshotProject/webContent/layouts/frame-10.xhtml', import.meta.url)
];

for (const file of documentationFiles) {
  const contents = await readFile(file, 'utf8');
  const updated = contents.replaceAll(
    /(https:\/\/developer\.axonivy\.com\/(?:doc|portal)\/)\d+\.\d+(?=\/)/g,
    (_match, prefix: string) => `${prefix}${major}.${minor}`
  );
  await writeFile(file, updated);
}

const readJson = async (url: URL) => JSON.parse(await readFile(url, 'utf8'));
const writeJson = async (url: URL, value: unknown) => writeFile(url, `${JSON.stringify(value, null, 2)}\n`);

const extensionPackageUrl = new URL('package.json', extensionDir);
const extensionPackage = await readJson(extensionPackageUrl);
extensionPackage.name = extensionId;
extensionPackage.preview = !isLTS;
await writeJson(extensionPackageUrl, extensionPackage);

const packageNlsFiles = (await readdir(extensionDir)).filter(file => /^package\.nls(?:\.[^.]+)?\.json$/.test(file));
for (const file of packageNlsFiles) {
  const packageNlsUrl = new URL(file, extensionDir);
  const packageNls = await readJson(packageNlsUrl);
  packageNls['extension.displayName'] = displayName;
  await writeJson(packageNlsUrl, packageNls);
}

const devcontainerUrl = new URL('assets/.devcontainer/devcontainer.json', extensionDir);
const devcontainer = await readJson(devcontainerUrl);
devcontainer.customizations.vscode.extensions = [`axonivy.${extensionId}`];
await writeJson(devcontainerUrl, devcontainer);
