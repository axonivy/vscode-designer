import type { ExtensionContext } from 'vscode';
import { l10n, window } from 'vscode';
import { config } from '../base/configurations';
import { extensionVersion } from '../version/extension-version';
import { defaultEngineVersion } from './engine-version-utils';
import { EngineVersionValidator } from './engine-version-validator';

export const engineVersion = () => {
  const configuredVersion = config.engineVersion();
  if (configuredVersion) {
    return configuredVersion;
  }
  return defaultEngineVersion(extensionVersion);
};

export const engineDirFromGlobalState = (context: ExtensionContext, engineVersion: string) => {
  return context.globalState.get<string>(`axonivy.${engineVersion}`);
};

export const updateGlobalStateEngineDir = async (context: ExtensionContext, engineVersion: string, engineDir: string) => {
  await context.globalState.update(`axonivy.${engineVersion}`, engineDir);
};

export const configureEngineVersion = async (reason?: string) => {
  const defaultLabel = l10n.t('Use extension default');
  const pinLabel = l10n.t('Pin specific Engine version or directory');
  const selectedAction = (
    await window.showQuickPick([{ label: defaultLabel }, { label: pinLabel }], {
      ignoreFocusOut: true,
      title: reason
    })
  )?.label;

  let selectedEngineVersion;
  if (selectedAction === defaultLabel) {
    await config.setEngineVersionOnWorkspaceLevel(undefined);
    selectedEngineVersion = defaultEngineVersion(extensionVersion);
  } else if (selectedAction === pinLabel) {
    selectedEngineVersion = await askForCustomEngineVersion(config.engineVersion());
    if (selectedEngineVersion) {
      await config.setEngineVersionOnWorkspaceLevel(selectedEngineVersion);
    }
  }
  return selectedEngineVersion;
};

export const pinCurrentEngineVersion = async (engineVersion?: string) => {
  const selection = await askForCustomEngineVersion(engineVersion);
  if (selection) {
    await config.setEngineVersionOnWorkspaceLevel(selection);
  }
};

const askForCustomEngineVersion = async (value?: string) => {
  const title = l10n.t("Enter an Engine version to pin, e.g. '14.0.1', or a path to an existing Engine directory");
  const engineVersionValidator = new EngineVersionValidator(extensionVersion);
  const initialValidation = value ? (await engineVersionValidator.validate(value)).valid : false;
  return await window.showInputBox({
    value: initialValidation ? value : undefined,
    title,
    validateInput: async (value: string) => {
      const result = await engineVersionValidator.validate(value);
      if (result.valid) {
        return;
      }
      return result.reason ?? l10n.t('Enter a valid Engine version or Engine directory');
    },
    ignoreFocusOut: true
  });
};
