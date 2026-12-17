import path from 'path';
import { expect, test, vi } from 'vitest';
import type { ExtensionVersion } from '../version/extension-version';
import { EngineVersionValidator, MIN_PATCH_VERSION } from './engine-version-validator';

vi.mock('vscode', () => ({
  l10n: {
    t: (message: string, ...args: unknown[]) =>
      args.reduce<string>((result, arg, index) => result.replace(`{${index}}`, String(arg)), message)
  }
}));

const extensionVersion = { major: 13, minor: 2, patch: 999, isFinalRelease: false, isMilestone: true, milestone: 999 } as ExtensionVersion;
const validator = new EngineVersionValidator(extensionVersion);

const testDir = (engineDir: string) => path.join(__dirname, 'engine-version-validator-test', engineDir);

test('valid sample', async () => {
  expect(await validator.validate(testDir('engine'))).toEqual({ valid: true, isDirectory: true, engineVersion: '13.2.10.123' });
});

test('wrong major', async () => {
  const customValidator = new EngineVersionValidator({ ...extensionVersion, major: 14 });
  expect(await customValidator.validate(testDir('engine'))).toEqual({
    valid: false,
    isDirectory: true,
    reason: `Engine major version '13.2.10' does not match expected major version '14.2.${MIN_PATCH_VERSION}'.`,
    engineVersion: '13.2.10.123'
  });
});

test('wrong minor', async () => {
  const customValidator = new EngineVersionValidator({ ...extensionVersion, minor: 3 });
  expect(await customValidator.validate(testDir('engine'))).toEqual({
    valid: false,
    isDirectory: true,
    reason: `Engine minor version '13.2.10' does not match expected minor version '13.3.${MIN_PATCH_VERSION}'.`,
    engineVersion: '13.2.10.123'
  });
});

test('wrong patch', async () => {
  const customValidator = new EngineVersionValidator(extensionVersion);
  customValidator.setMinPatchVersion(999);
  expect(await customValidator.validate(testDir('engine'))).toEqual({
    valid: false,
    isDirectory: true,
    reason: "Engine patch version '13.2.10' is older than expected version '13.2.999'.",
    engineVersion: '13.2.10.123'
  });
});

test('invalid when engine directory does not exist', async () => {
  expect(await validator.validate('path/to/nowhere')).toEqual({
    valid: false,
    reason: "Engine version validation failed, unexpected Engine version or path 'path/to/nowhere'."
  });
});

test('invalid when util lib is missing', async () => {
  const dir = testDir('no-util-lib');
  const result = await validator.validate(dir);
  expect(result).toEqual({
    valid: false,
    reason: `Invalid engine directory '${dir}'.`
  });
});

test('pinned version', async () => {
  expect((await validator.validate('13.2.999-m999')).valid).toBeTruthy();
  expect((await validator.validate('13.2.999')).valid).toBeTruthy();

  expect((await validator.validate('milestone')).valid).toBeFalsy();
  expect((await validator.validate('nightly-13')).valid).toBeFalsy();
  expect((await validator.validate('dev')).valid).toBeFalsy();
  expect((await validator.validate('13')).valid).toBeFalsy();
  expect((await validator.validate('13.2')).valid).toBeFalsy();
  expect((await validator.validate('13.2.x')).valid).toBeFalsy();
  expect((await validator.validate('13.2.999.1')).valid).toBeFalsy();

  expect(await validator.validate('12.0.0')).toEqual({
    valid: false,
    reason: `Engine major version '12.0.0' does not match expected major version '13.2.${MIN_PATCH_VERSION}'.`
  });
  expect(await validator.validate('13.1.0')).toEqual({
    valid: false,
    reason: `Engine minor version '13.1.0' does not match expected minor version '13.2.${MIN_PATCH_VERSION}'.`
  });
  const customValidator = new EngineVersionValidator(extensionVersion);
  customValidator.setMinPatchVersion(999);
  expect(await customValidator.validate('13.2.10')).toEqual({
    valid: false,
    reason: "Engine patch version '13.2.10' is older than expected version '13.2.999'."
  });
});
