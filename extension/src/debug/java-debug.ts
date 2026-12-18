import type { ExtensionContext } from 'vscode';
import { debug, l10n, window } from 'vscode';
import { executeCommand, registerCommand } from '../base/commands';
import { config } from '../base/configurations';
import { logErrorMessage, logWarningMessage } from '../base/logging-util';
import { askToReloadWindow } from '../base/reload-window';
import type { EngineRunner } from '../engine/engine-runner';

export const registerJavaDebugging = (context: ExtensionContext, engineRunner: EngineRunner) => {
  registerCommand('ivy.debug.attachJava', context, async () => await attachJavaDebugger(engineRunner));
};

let defaultDebugPort = '8000';

const attachJavaDebugger = async (engineRunner: EngineRunner) => {
  if (engineRunner.engineUrl && !engineRunner.debugPort) {
    await handleMissingDebugPort();
    return;
  }
  let port = engineRunner.debugPort;
  if (!isValidPort(port ?? '')) {
    port = await window.showInputBox({
      title: l10n.t('Enter the Java remote debugging port'),
      value: defaultDebugPort,
      validateInput: value => (isValidPort(value) ? undefined : l10n.t('Enter a positive whole number for the port.'))
    });
  }
  if (!port) {
    return;
  }
  defaultDebugPort = port;
  const started = await debug.startDebugging(undefined, {
    type: 'java',
    request: 'attach',
    name: l10n.t('Axon Ivy Engine Java Debugger'),
    hostName: 'localhost',
    port: Number(port)
  });
  if (!started) {
    await logErrorMessage(l10n.t('Could not attach the Java debugger on port {0}.', port));
  }
};

const handleMissingDebugPort = async () => {
  if (config.engineRunInDebugMode()) {
    const reloadLabel = l10n.t('Reload Window');
    const selection = await logErrorMessage(
      l10n.t('No Engine debug port detected. Did you restart the Engine after enabling debug mode?'),
      reloadLabel
    );
    if (selection === reloadLabel) {
      await executeCommand('workbench.action.reloadWindow');
    }
    return;
  }
  const actionLabel = l10n.t('Enable Java debugging');
  const selection = await logWarningMessage(l10n.t('Java debugging is disabled for the locally running Engine.'), actionLabel);
  if (selection === actionLabel) {
    await config.activateEngineDebugMode();
    await askToReloadWindow(l10n.t('Engine Java debugging enabled'));
  }
};

const isValidPort = (value: string) => /^\d+$/.test(value) && Number(value) > 0;
