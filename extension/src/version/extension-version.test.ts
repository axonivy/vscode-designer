import { expect, test } from 'vitest';
import type { ExtensionContext } from 'vscode';
import { extensionVersion, parseMilestone, resolveExtensionVersion, toVersion } from './extension-version';

test('parses version', () => {
  expect(toVersion('132.3.2026')).toEqual({ major: 13, minor: 2, patch: 3 });
});

test('parses version with extra parts', () => {
  expect(toVersion('122.3.4.5')).toEqual({ major: 12, minor: 2, patch: 3 });
});

test('throws error for version with less than 3 parts', () => {
  expect(() => toVersion('1.2')).toThrow('Invalid version 1.2');
});

test('throws error for empty string', () => {
  expect(() => toVersion('')).toThrow('Invalid version ');
});

test('throws error for non-numeric major version', () => {
  expect(() => toVersion('a.2.3')).toThrow('Invalid version part a in version a.2.3');
});

test.each([undefined, null, '', ' '])('parses absent milestone %s', milestone => {
  expect(parseMilestone(milestone)).toEqual({ isMilestone: false, milestone: 0 });
});

test.each([32, true, {}])('throws error for non-string milestone %s', milestone => {
  expect(() => parseMilestone(milestone)).toThrow(`Invalid milestone ${milestone}. Must be a string`);
});

test.each(['abc', 'a1', '1a', 'a1a', 'a 1 a'])('throws error for invalid milestone %s', milestone => {
  expect(() => parseMilestone(milestone)).toThrow(`Invalid milestone ${milestone.trim()}. Must be a positive integer`);
});

test.each(['0', '-1'])('throws error for invalid milestone %s', milestone => {
  expect(() => parseMilestone(milestone)).toThrow(`Invalid milestone ${milestone.trim()}. Must be a positive integer`);
});

test.each([
  ['1', 1],
  [' 32 ', 32]
])('parses milestone %s', (milestone, expected) => {
  expect(parseMilestone(milestone)).toEqual({ isMilestone: true, milestone: expected });
});

test('resolveExtensionVersion', () => {
  resolveExtensionVersion({ extension: { packageJSON: { version: '140.3.2026' } } } as ExtensionContext);
  expect(extensionVersion).toEqual({ major: 14, minor: 0, patch: 3, isFinalRelease: false, isMilestone: false, milestone: 0 });
  resolveExtensionVersion({ extension: { packageJSON: { version: '140.3.2026', finalRelease: true } } } as ExtensionContext);
  expect(extensionVersion).toEqual({ major: 14, minor: 0, patch: 3, isFinalRelease: true, isMilestone: false, milestone: 0 });
  resolveExtensionVersion({ extension: { packageJSON: { version: '140.3.2026', milestone: '42' } } } as ExtensionContext);
  expect(extensionVersion).toEqual({ major: 14, minor: 0, patch: 3, isFinalRelease: false, isMilestone: true, milestone: 42 });
});
