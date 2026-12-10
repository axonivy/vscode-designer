import { commands, extensions, l10n, ProgressLocation, window } from 'vscode';
import { logErrorMessage, logInformationMessage, logWarningMessage } from './logging-util';

export const ensureExtensionInstalled = async (
  extensionId: string,
  warningIfNotInstalled: string,
  infoInstalling: string
): Promise<boolean> => {
  if (extensions.getExtension(extensionId)) {
    return true;
  }
  const installLabel = l10n.t('Install');
  const selection = await logWarningMessage(warningIfNotInstalled, installLabel);
  if (selection !== installLabel) {
    return false;
  }

  try {
    await window.withProgress({ location: ProgressLocation.Notification, title: infoInstalling, cancellable: false }, async () => {
      await commands.executeCommand('workbench.extensions.installExtension', extensionId);
    });
    logInformationMessage(l10n.t('Extension {0} was installed successfully.', extensionId));
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logErrorMessage(l10n.t('Failed to install extension {0}: {1}', extensionId, message));
    return false;
  }
};
