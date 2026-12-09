import type { InscriptionActionArgs } from '@axonivy/process-editor-inscription-protocol';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  executeCommand: vi.fn(),
  ensureExtensionInstalled: vi.fn(),
  logErrorMessage: vi.fn()
}));

vi.mock('vscode', () => ({
  commands: { executeCommand: mocks.executeCommand },
  l10n: { t: (message: string) => message }
}));
vi.mock('../../../base/extension-util', () => ({ ensureExtensionInstalled: mocks.ensureExtensionInstalled }));
vi.mock('../../../base/logging-util', () => ({ logErrorMessage: mocks.logErrorMessage }));

import { handleRunAction } from './run-action';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.ensureExtensionInstalled.mockResolvedValue(true);
});

const actionArgs = (payload: string): InscriptionActionArgs => ({
  actionId: 'runAction',
  context: {} as InscriptionActionArgs['context'],
  payload
});

test('ensures the payload extension is installed and passes comma-separated arguments', async () => {
  await handleRunAction(actionArgs('vscode:publisher.extension:extension.run:first,second'));

  expect(mocks.ensureExtensionInstalled).toHaveBeenCalledWith('publisher.extension', expect.any(String), expect.any(String));
  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run', 'first', 'second');
});

test('skips extension installation when no extension id is set', async () => {
  await handleRunAction(actionArgs('vscode::extension.run:first'));

  expect(mocks.ensureExtensionInstalled).not.toHaveBeenCalled();
  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run', 'first');
});

test('preserves colons in URL arguments while splitting comma-separated arguments', async () => {
  await handleRunAction(actionArgs('vscode::extension.run:https://example.com:8443/path,second'));

  expect(mocks.ensureExtensionInstalled).not.toHaveBeenCalled();
  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run', 'https://example.com:8443/path', 'second');
});

test('skips extension installation when extension id is the string null', async () => {
  await handleRunAction(actionArgs('vscode:null:extension.run:first'));

  expect(mocks.ensureExtensionInstalled).not.toHaveBeenCalled();
  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run', 'first');
});

test('rejects a payload when command id is the string null', async () => {
  await handleRunAction(actionArgs('vscode:publisher.extension:null:first'));

  expect(mocks.ensureExtensionInstalled).not.toHaveBeenCalled();
  expect(mocks.executeCommand).not.toHaveBeenCalled();
  expect(mocks.logErrorMessage).toHaveBeenCalledWith(expect.stringContaining('Invalid payload'));
});

test('does not execute the command when extension installation fails', async () => {
  mocks.ensureExtensionInstalled.mockResolvedValueOnce(false);

  await handleRunAction(actionArgs('vscode:publisher.extension:extension.run'));

  expect(mocks.ensureExtensionInstalled).toHaveBeenCalled();
  expect(mocks.executeCommand).not.toHaveBeenCalled();
});

test('executes the command without arguments when none are supplied', async () => {
  await handleRunAction(actionArgs('vscode:publisher.extension:extension.run'));

  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run');
});

test('executes the command without arguments when all supplied arguments are empty', async () => {
  await handleRunAction(actionArgs('vscode:publisher.extension:extension.run:,,'));

  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run');
});

test('executes the command with valid arguments when some supplied arguments are empty', async () => {
  await handleRunAction(actionArgs('vscode:publisher.extension:extension.run:,a,b,'));

  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('extension.run', 'a', 'b');
});

test('does not execute a command for an invalid payload format', async () => {
  await handleRunAction(actionArgs('not-a-vscode-command'));

  expect(mocks.ensureExtensionInstalled).not.toHaveBeenCalled();
  expect(mocks.executeCommand).not.toHaveBeenCalled();
  expect(mocks.logErrorMessage).toHaveBeenCalled();
});
