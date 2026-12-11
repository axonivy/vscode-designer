import { expect, test, vi } from 'vitest';
import { parentVersionMessage, readIvyParent, resolveEngineVersion } from './pom-validation';

vi.mock('vscode', () => ({
  l10n: { t: (message: string, ...args: string[]) => message.replace(/\{(\d+)\}/g, (placeholder, index) => args[Number(index)] ?? placeholder) }
}));

test.each([
  ['14.0.2', '14.0.3', undefined, false],
  ['14.0.3', '14.0.3', undefined, false],
  ['14.0.4', '14.0.3', undefined, true],
  ['14.0.3-SNAPSHOT', '14.0.3', undefined, true],
  ['14.0.3-SNAPSHOT', undefined, '14.0.3.12345', false],
  ['14.0.2', '/engines/nightly-14', '14.0.3.12345', false],
  ['14.1.0', undefined, '14.0.99.12345', true],
  ['14.0.3-m10', '14.0.3-m9', undefined, true]
])('checks parent %s with non-nightly engine selection %s (API version %s)', async (parent, selection, running, newer) => {
  const engine = await resolveEngineVersion(selection, async () => running);
  const message = parentVersionMessage(parent, engine);
  if (newer) {
    expect(message).toContain(`This project uses Ivy ${parent}, which is newer than the running Ivy Engine`);
  } else {
    expect(message).toBeUndefined();
  }
});

test.each(['14.0.2', '14.0.3', '14.0.4-SNAPSHOT'])('recommends the matching snapshot for nightly parent mismatch %s', async parent => {
  const engine = await resolveEngineVersion('nightly-14', async () => '14.0.3.12345');
  expect(parentVersionMessage(parent, engine)).toBe(
    `The project is using a Nightly Ivy Engine (14.0.3-SNAPSHOT), but the ivy-project-parent version is ${parent}. Update the parent version to 14.0.3-SNAPSHOT to match the running Engine.`
  );
});

test('accepts a matching snapshot for a managed nightly Engine', async () => {
  const engine = await resolveEngineVersion('nightly-14', async () => '14.0.3.12345');
  expect(parentVersionMessage('14.0.3-SNAPSHOT', engine)).toBeUndefined();
});

const parent = (groupId = 'com.axonivy.ivy.api') =>
  `<parent><groupId>${groupId}</groupId><artifactId>ivy-project-parent</artifactId><version>\r\n  14.0.4  \r\n</version></parent>`;

test('reads the direct Ivy parent version and locates only its value', () => {
  const xml = `<project xmlns="http://maven.apache.org/POM/4.0.0"><version>14.0.4</version>${parent()}</project>`;
  const startOffset = xml.lastIndexOf('14.0.4');
  expect(readIvyParent(xml)).toEqual({ version: '14.0.4', startOffset, endOffset: startOffset + '14.0.4'.length });
});

test.each([parent('com.example'), `<!-- ${parent()} -->`, `<profiles><profile>${parent()}</profile></profiles>`])(
  'ignores POMs without a direct Axon Ivy parent',
  xml => {
    expect(readIvyParent(`<project>${xml}</project>`)).toBeUndefined();
  }
);
