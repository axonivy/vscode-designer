import type { ExtensionContext } from 'vscode';
import { l10n, window } from 'vscode';
import { config } from '../base/configurations';
import { extensionVersion } from '../version/extension-version';
import { defaultReleaseTrain } from './release-train-utils';
import { ReleaseTrainValidator } from './release-train-validator';

export const engineReleaseTrain = () => {
  const train = config.engineReleaseTrain();
  if (train) {
    return train;
  }
  return defaultReleaseTrain(extensionVersion);
};

export const engineDirFromGlobalState = (context: ExtensionContext, releaseTrain: string) => {
  return context.globalState.get<string>(`axonivy.${releaseTrain}`);
};

export const updateGlobalStateEngineDir = async (context: ExtensionContext, releaseTrain: string, engineDir: string) => {
  await context.globalState.update(`axonivy.${releaseTrain}`, engineDir);
};

export const switchEngineReleaseTrain = async (reason?: string) => {
  const defaultLabel = l10n.t('Use extension default');
  const pinLabel = l10n.t('Pin specific Engine version or directory');
  const selectedAction = (
    await window.showQuickPick([{ label: defaultLabel }, { label: pinLabel }], {
      ignoreFocusOut: true,
      title: reason
    })
  )?.label;

  let selectedTrain;
  if (selectedAction === defaultLabel) {
    await config.setReleaseTrainOnWorkspaceLevel(undefined);
    selectedTrain = defaultReleaseTrain(extensionVersion);
  } else if (selectedAction === pinLabel) {
    selectedTrain = await askForCustomReleaseTrain(config.engineReleaseTrain());
    if (selectedTrain) {
      await config.setReleaseTrainOnWorkspaceLevel(selectedTrain);
    }
  }
  return selectedTrain;
};

export const pinCurrentReleaseTrain = async (engineVersion?: string) => {
  const selection = await askForCustomReleaseTrain(engineVersion);
  if (selection) {
    await config.setReleaseTrainOnWorkspaceLevel(selection);
  }
};

const askForCustomReleaseTrain = async (value?: string) => {
  const title = l10n.t("Enter an Engine version to pin, e.g. '14.0.1', or a path to an existing Engine directory");
  const releaseTrainValidator = new ReleaseTrainValidator(extensionVersion);
  const initialValidation = value ? (await releaseTrainValidator.validate(value)).valid : false;
  return await window.showInputBox({
    value: initialValidation ? value : undefined,
    title,
    validateInput: async (value: string) => {
      const result = await releaseTrainValidator.validate(value);
      if (result.valid) {
        return;
      }
      return result.reason ?? l10n.t('Invalid release train tag');
    },
    ignoreFocusOut: true
  });
};
