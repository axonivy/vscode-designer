import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  executeCommand: vi.fn(),
  getExtension: vi.fn(),
  logErrorMessage: vi.fn(),
  logInformationMessage: vi.fn(),
  logWarningMessage: vi.fn(),
  withProgress: vi.fn(async (_options: unknown, task: () => Promise<unknown>) => await task())
}));

vi.mock('vscode', () => ({
  commands: { executeCommand: mocks.executeCommand },
  extensions: { getExtension: mocks.getExtension },
  l10n: { t: (message: string) => message },
  ProgressLocation: { Notification: 15 },
  window: { withProgress: mocks.withProgress }
}));
vi.mock('./logging-util', () => ({
  logErrorMessage: mocks.logErrorMessage,
  logInformationMessage: mocks.logInformationMessage,
  logWarningMessage: mocks.logWarningMessage
}));

import { ensureExtensionInstalled } from './extension-util';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getExtension.mockReturnValue(undefined);
  mocks.logWarningMessage.mockResolvedValue('Install');
});

test('reports successful extension installation after the command completes', async () => {
  const installed = await ensureExtensionInstalled('publisher.extension', 'not installed', 'installing');

  expect(mocks.withProgress).toHaveBeenCalledWith(
    { location: 15, title: 'installing', cancellable: false },
    expect.any(Function)
  );
  expect(mocks.executeCommand).toHaveBeenCalledExactlyOnceWith('workbench.extensions.installExtension', 'publisher.extension');
  expect(mocks.logInformationMessage).toHaveBeenCalledWith(expect.stringContaining('installed successfully'));
  expect(mocks.logErrorMessage).not.toHaveBeenCalled();
  expect(installed).toBe(true);
});

test('reports extension installation failures', async () => {
  mocks.executeCommand.mockRejectedValueOnce(new Error('installation failed'));

  const installed = await ensureExtensionInstalled('publisher.extension', 'not installed', 'installing');

  expect(mocks.logErrorMessage).toHaveBeenCalledWith(expect.stringContaining('Failed to install extension'));
  expect(installed).toBe(false);
});

test('returns true when the extension is already installed', async () => {
  mocks.getExtension.mockReturnValueOnce({});

  const installed = await ensureExtensionInstalled('publisher.extension', 'not installed', 'installing');

  expect(mocks.logWarningMessage).not.toHaveBeenCalled();
  expect(mocks.executeCommand).not.toHaveBeenCalled();
  expect(installed).toBe(true);
});

test('returns false when extension installation is declined', async () => {
  mocks.logWarningMessage.mockResolvedValueOnce(undefined);

  const installed = await ensureExtensionInstalled('publisher.extension', 'not installed', 'installing');

  expect(mocks.executeCommand).not.toHaveBeenCalled();
  expect(installed).toBe(false);
});
