import type { InscriptionActionArgs } from '@axonivy/process-editor-inscription-protocol';
import { commands, l10n } from 'vscode';
import { ensureExtensionInstalled } from '../../../base/extension-util';
import { logErrorMessage } from '../../../base/logging-util';

interface RunActionPayload {
  extensionId: string | undefined;
  commandId: string;
  args: Array<string>;
}

export const handleRunAction = async (args: InscriptionActionArgs) => {
  const payload = parseRunActionPayload(args.payload);
  if (!payload) {
    logErrorMessage(l10n.t('Failed to run action. Invalid payload: {0}', args.payload));
    return;
  }

  if (payload.extensionId !== undefined) {
    const extensionInstalled = await ensureExtensionInstalled(
      payload.extensionId,
      l10n.t('Extension {0} is requested to run this action.', payload.extensionId),
      l10n.t('Installing extension {0}...', payload.extensionId)
    );
    if (!extensionInstalled) {
      logErrorMessage(l10n.t('Installation of extension {0} failed, command will not be executed.', payload.extensionId));
      return;
    }
  }

  try {
    await commands.executeCommand(payload.commandId, ...payload.args);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logErrorMessage(l10n.t('Failed to execute command {0}: {1}', payload.commandId, message));
  }
};

const parseRunActionPayload = (value: string): RunActionPayload | undefined => {
  const [protocol, extensionId, commandId, rawArgs] = value.split(':');
  if (protocol !== 'vscode' || !commandId || commandId === 'null') {
    return;
  }

  const args = rawArgs ? rawArgs.split(',').filter(arg => arg !== '') : [];
  return {
    extensionId: extensionId && extensionId !== 'null' ? extensionId : undefined,
    commandId: commandId,
    args: args
  };
};
