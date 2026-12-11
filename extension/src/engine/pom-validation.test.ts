import { expect, test, vi } from 'vitest';
import { parentVersionMessage, readIvyParent, resolveEngineVersion } from './pom-validation';

vi.mock('vscode', () => ({
  l10n: { t: (message: string, ...args: string[]) => message.replace(/\{(\d+)\}/g, (placeholder, index) => args[Number(index)] ?? placeholder) }
}));

test.each([
  ['14.0.2', '14.0.3', undefined, false],
  ['14.0.3', '14.0.3', undefined, false],
  ['14.0.4', '14.0.3', undefined, true],
  ['14.0.10-SNAPSHOT', '14.0.9', undefined, true],
  ['14.0.3-SNAPSHOT', '14.0.3', undefined, true],
  ['14.0.3-SNAPSHOT', undefined, '14.0.3.12345', false],
  ['14.1.0', undefined, '14.0.99.12345', true],
  ['14.0.3-m10', '14.0.3-m9', undefined, true]
])('checks parent %s with non-nightly engine selection %s (API version %s)', async (parent, selection, running, newer) => {
  const engine = await resolveEngineVersion({ version: selection, configured: false }, async () => running);
  const message = parentVersionMessage(parent, engine);
  if (newer) {
    expect(message).toContain(`This project uses Ivy ${parent}, which is newer than the running Ivy Engine`);
    expect(message).toContain('Update the VS Code extension');
  } else {
    expect(message).toBeUndefined();
  }
});

test.each(['14.0.3', undefined])('recommends upgrading the configured Engine (version pin: %s)', async version => {
  const engine = await resolveEngineVersion({ version, configured: true }, async () => '14.0.3.12345');
  expect(parentVersionMessage('14.0.4', engine)).toBe(
    'This project uses Ivy 14.0.4, which is newer than the running Ivy Engine (14.0.3). Upgrade the configured Ivy Engine to 14.0.4 or a newer compatible version.'
  );
});

test.each(['14.0.2', '14.0.3-SNAPSHOT'])('accepts %s for a configured Engine with an unknown release channel', async parent => {
  const engine = await resolveEngineVersion({ configured: true }, async () => '14.0.3.12345');
  expect(parentVersionMessage(parent, engine)).toBeUndefined();
});

test.each(['14.0.2', '14.0.3', '14.0.4-SNAPSHOT'])('recommends the matching snapshot for nightly parent mismatch %s', async parent => {
  const engine = await resolveEngineVersion({ version: 'nightly-14', configured: false }, async () => '14.0.3.12345');
  expect(parentVersionMessage(parent, engine)).toBe(
    `The project is using a Nightly Ivy Engine (14.0.3-SNAPSHOT), but the ivy-project-parent version is ${parent}. Update the parent version to 14.0.3-SNAPSHOT to match the running Engine.`
  );
});

test('accepts a matching snapshot for a managed nightly Engine', async () => {
  const engine = await resolveEngineVersion({ version: 'nightly-14', configured: false }, async () => '14.0.3.12345');
  expect(parentVersionMessage('14.0.3-SNAPSHOT', engine)).toBeUndefined();
});

const parent = (groupId = 'com.axonivy.ivy.api') =>
  `<parent><groupId>${groupId}</groupId><artifactId>ivy-project-parent</artifactId><version>\r\n  14.0.4  \r\n</version></parent>`;

test.each(['14.0.4', '14&#46;0.4'])('reads the direct Ivy parent version and locates its raw value %s', rawVersion => {
  const parentXml = parent().replace('14.0.4', rawVersion);
  const xml = `<project xmlns="http://maven.apache.org/POM/4.0.0"><version>14.0.4</version>${parentXml}</project>`;
  const startOffset = xml.lastIndexOf(rawVersion);
  expect(readIvyParent(xml)).toEqual({ version: '14.0.4', startOffset, endOffset: startOffset + rawVersion.length });
});

test.each([parent('com.example'), `<!-- ${parent()} -->`, `<profiles><profile>${parent()}</profile></profiles>`])(
  'ignores POMs without a direct Axon Ivy parent',
  xml => {
    expect(readIvyParent(`<project>${xml}</project>`)).toBeUndefined();
  }
);
