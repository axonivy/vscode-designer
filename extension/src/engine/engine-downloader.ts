import fs from 'fs';
import path from 'path';
import type { ExtensionContext } from 'vscode';
import { l10n, ProgressLocation, Uri, window } from 'vscode';
import { logErrorMessage, logInformationMessage } from '../base/logging-util';
import { askToReloadWindow } from '../base/reload-window';
import { extensionVersion } from '../version/extension-version';
import { downloadEngine } from './download';
import { engineOutputChannel } from './engine-output-channel';
import { pinCurrentEngineVersion, updateGlobalStateEngineDir } from './engine-version';

export class EngineDownloader {
  private readonly globalEngieStoragePath: string;

  constructor(readonly context: ExtensionContext) {
    this.globalEngieStoragePath = Uri.joinPath(context.globalStorageUri, 'engines').fsPath;
  }
  loadEngineVersion = async (engineVersion: string) => {
    return await window.withProgress(
      { location: ProgressLocation.Notification, title: l10n.t('Downloading Axon Ivy Engine'), cancellable: false },
      async progress => {
        const logger = (message: string) => {
          progress.report({ message });
          engineOutputChannel.appendLine(message);
        };
        const url = this.downloadUrl(engineVersion);
        try {
          return await downloadEngine(url, this.globalEngieStoragePath, logger);
        } catch (error) {
          await logErrorMessage(l10n.t('Failed to download engine from {0}, error: {1}', url, String(error)));
          throw error;
        }
      }
    );
  };

  tryToUpdateDevEngine = async (engineVersion: string, globalStateEngineDir: string, currentEngineVersion?: string) => {
    try {
      const url = this.downloadUrl(engineVersion);
      const response = await fetch(url);
      if (!response.ok) {
        return;
      }
      const zipName = path.basename(response.url);
      const enginePath = path.join(this.globalEngieStoragePath, zipName.replace('.zip', ''));
      if (fs.existsSync(enginePath)) {
        if (globalStateEngineDir !== enginePath) {
          engineOutputChannel.appendLine(`New Axon Ivy Engine version available locally, updating Engine path to ${enginePath}`);
          await updateGlobalStateEngineDir(this.context, engineVersion, enginePath);
          await askToReloadWindow(l10n.t('Axon Ivy Engine updated'));
        }
        return;
      }
      const downloadLabel = l10n.t('Download and switch to new version');
      const pinVerionLabel = l10n.t('Pin current version');
      const cancelLabel = l10n.t('Cancel');
      const message = l10n.t(
        "A newer Axon Ivy Engine is available for '{0}': switch from {1} to {2}",
        engineVersion,
        path.basename(globalStateEngineDir),
        zipName
      );
      const selection =
        extensionVersion.isFinalRelease || extensionVersion.isMilestone
          ? await logInformationMessage(message, downloadLabel, pinVerionLabel, cancelLabel)
          : await logInformationMessage(message, downloadLabel, cancelLabel);
      if (selection === pinVerionLabel) {
        await pinCurrentEngineVersion(currentEngineVersion?.split('.').slice(0, 3).join('.'));
        return;
      }
      if (selection !== downloadLabel) {
        return;
      }
    } catch (error) {
      engineOutputChannel.appendLine(`Failed to check for engine update: ${error}`);
      return;
    }
    const newEngineDir = await this.loadEngineVersion(engineVersion);
    await updateGlobalStateEngineDir(this.context, engineVersion, newEngineDir);
    await askToReloadWindow(l10n.t('Axon Ivy Engine updated'));
  };

  private downloadUrl = (engineVersion: string) => {
    return `https://developer.axonivy.com/permalink/${engineVersion}/axonivy-engine.zip`;
  };
}
