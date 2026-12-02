import { beforeEach, expect, test, vi } from 'vitest';
import type { TextDocument, Uri } from 'vscode';
import { artifactIdRangesInPom } from '../engine/diagnostics';
import { containsDependencyArtifactId } from './pom-utils';

const mocks = vi.hoisted(() => ({ openTextDocument: vi.fn() }));

vi.mock('vscode', () => {
  class Range {
    readonly start: { line: number; character: number };
    readonly end: { line: number; character: number };

    constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number);
    constructor(start: { line: number; character: number }, end: { line: number; character: number });
    constructor(
      startOrLine: number | { line: number; character: number },
      endOrCharacter: number | { line: number; character: number },
      endLine?: number,
      endCharacter?: number
    ) {
      if (typeof startOrLine === 'number' && typeof endOrCharacter === 'number' && endLine !== undefined && endCharacter !== undefined) {
        this.start = { line: startOrLine, character: endOrCharacter };
        this.end = { line: endLine, character: endCharacter };
      } else if (typeof startOrLine !== 'number' && typeof endOrCharacter !== 'number') {
        this.start = startOrLine;
        this.end = endOrCharacter;
      } else {
        throw new Error('Invalid Range constructor arguments');
      }
    }
  }

  class Position {
    constructor(
      readonly line: number,
      readonly character: number
    ) {}
  }

  return {
    Diagnostic: vi.fn(),
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    EventEmitter: vi.fn(),
    Position,
    Range,
    Uri: { file: vi.fn(), joinPath: vi.fn() },
    l10n: { t: (message: string) => message },
    languages: { createDiagnosticCollection: vi.fn(), registerCodeActionsProvider: vi.fn() },
    workspace: { openTextDocument: mocks.openTextDocument }
  };
});

vi.mock('../base/commands', () => ({ executeCommand: vi.fn() }));
vi.mock('../base/java-extension-api', () => ({ initialJavaCompileStatus: vi.fn(), runJavaServerModeSwitch: vi.fn() }));
vi.mock('../project-explorer/ivy-project-manager', () => ({ IvyProjectManager: { instance: { hasErrors: vi.fn() } } }));
vi.mock('../engine/engine-manager', () => ({ IvyEngineManager: { instance: {} } }));

beforeEach(() => vi.clearAllMocks());

const documentWithText = (text: string) =>
  ({
    getText: () => text,
    positionAt: (offset: number) => {
      const lines = text.slice(0, offset).split('\n');
      return { line: lines.length - 1, character: lines[lines.length - 1]!.length };
    }
  }) as TextDocument;

test('finds artifactIds in project dependencies and dependency management, ignoring comments', async () => {
  const text = [
    '<project>',
    '  <dependencyManagement>',
    '    <dependencies>',
    '      <dependency><artifactId>managed-artifact</artifactId></dependency>',
    '      <dependency><artifactId>shared-artifact</artifactId></dependency>',
    '      <!-- <dependency><artifactId>commented-artifact</artifactId></dependency> -->',
    '    </dependencies>',
    '  </dependencyManagement>',
    '  <dependencies>',
    '    <!-- <dependency><artifactId>shared-artifact</artifactId></dependency> -->',
    '    <dependency><artifactId>shared-artifact</artifactId></dependency>',
    '  </dependencies>',
    '</project>'
  ].join('\n');
  mocks.openTextDocument.mockResolvedValue(documentWithText(text));
  const uri = {} as Uri;

  expect(await containsDependencyArtifactId(uri, 'managed-artifact')).toEqual([text.indexOf('managed-artifact')]);
  expect(await containsDependencyArtifactId(uri, 'commented-artifact')).toEqual([]);
  expect(await containsDependencyArtifactId(uri, 'shared-artifact')).toEqual([
    text.indexOf('shared-artifact'),
    text.lastIndexOf('shared-artifact')
  ]);
});

test('does not find artifactIds outside dependencies sections', async () => {
  const text = [
    '<project>',
    '  <artifactId>outside-artifact</artifactId>',
    '  <build>',
    '    <plugins>',
    '      <plugin><artifactId>outside-artifact</artifactId></plugin>',
    '    </plugins>',
    '  </build>',
    '</project>'
  ].join('\n');
  mocks.openTextDocument.mockResolvedValue(documentWithText(text));

  expect(await containsDependencyArtifactId({} as Uri, 'outside-artifact')).toEqual([]);
});

test('does not locate an artifactId that only occurs in an XML comment', async () => {
  const text = '<project>\n  <!-- <artifactId>old-artifact</artifactId> -->\n</project>';
  mocks.openTextDocument.mockResolvedValue(documentWithText(text));

  const [range] = await artifactIdRangesInPom({} as Uri, 'old-artifact');

  expect(range?.start).toEqual({ line: 1, character: 0 });
  expect(range?.end).toEqual({ line: 1, character: 0 });
});

test('locates an active artifactId after a commented-out match', async () => {
  const text = [
    '<project>',
    '  <!-- <artifactId>shared-artifact</artifactId> -->',
    '  <dependencies>',
    '    <dependency>',
    '      <artifactId>shared-artifact</artifactId>',
    '    </dependency>',
    '  </dependencies>',
    '</project>'
  ].join('\n');
  mocks.openTextDocument.mockResolvedValue(documentWithText(text));

  const [range] = await artifactIdRangesInPom({} as Uri, 'shared-artifact');

  expect(range?.start.line).toBe(4);
  expect(range?.start.character).toBe(text.split('\n')[4]!.indexOf('shared-artifact</artifactId>'));
});

test.each([true, false])('finds every direct match regardless of section order (management first: %s)', async managementFirst => {
  const dependencies = [
    '  <dependencies>',
    '    <dependency><artifactId> shared-artifact </artifactId></dependency>',
    '    <dependency><artifactId>\n      shared-artifact\n    </artifactId></dependency>',
    '    <dependency><artifactId>shared-artifact-other</artifactId></dependency>',
    '  </dependencies>'
  ].join('\n');
  const management = [
    '  <dependencyManagement>',
    '    <dependencies>',
    '      <dependency><artifactId>shared-artifact</artifactId></dependency>',
    '    </dependencies>',
    '  </dependencyManagement>'
  ].join('\n');
  const sections = managementFirst ? [management, dependencies] : [dependencies, management];
  const text = ['<project>', ...sections, '</project>'].join('\n');
  mocks.openTextDocument.mockResolvedValue(documentWithText(text));
  const expectedOffsets = [...text.matchAll(/shared-artifact(?=\s*<\/artifactId>)/g)].map(match => match.index);

  expect(await containsDependencyArtifactId({} as Uri, 'shared-artifact')).toEqual(expectedOffsets);
  const ranges = await artifactIdRangesInPom({} as Uri, 'shared-artifact');
  expect(ranges.map(range => range.start)).toEqual(expectedOffsets.map(documentWithText(text).positionAt));
  expect(ranges.map(range => range.end)).toEqual(
    expectedOffsets.map(offset => documentWithText(text).positionAt(offset + 'shared-artifact'.length))
  );
});

test('ignores matching dependencies in plugins, profiles, exclusions, comments and CDATA', async () => {
  const dependency = '<dependency><artifactId>shared-artifact</artifactId></dependency>';
  const text = [
    '<project>',
    `  <!-- <dependencies>${dependency}</dependencies> -->`,
    `  <![CDATA[<dependencies>${dependency}</dependencies>]]>`,
    `  <build><plugins><plugin><dependencies>${dependency}</dependencies></plugin></plugins></build>`,
    `  <profiles><profile><dependencies>${dependency}</dependencies>`,
    `    <dependencyManagement><dependencies>${dependency}</dependencies></dependencyManagement>`,
    '  </profile></profiles>',
    '  <dependencies><dependency><artifactId>other</artifactId>',
    '    <exclusions><exclusion><artifactId>shared-artifact</artifactId></exclusion></exclusions>',
    '  </dependency></dependencies>',
    `  <dependencyManagement><dependencies>${dependency}</dependencies></dependencyManagement>`,
    '</project>'
  ].join('\n');
  mocks.openTextDocument.mockResolvedValue(documentWithText(text));

  expect(await containsDependencyArtifactId({} as Uri, 'shared-artifact')).toEqual([text.lastIndexOf('shared-artifact')]);
});
