import fs from 'fs';
import path from 'path';
import { l10n, Uri } from 'vscode';
import { logErrorMessage } from '../base/logging-util';
import { IvyEngineManager } from '../engine/engine-manager';
import { type AddCommandSelectionContext } from './ivy-project-explorer';
import {
  type InputStep,
  type MSStateBase,
  MultiStepCancelledError,
  MultiStepInput,
  MultiStepInvalidStateError,
  overrideProjectDefaultNamespaceIfAllowed,
  type ProjectSelection,
  resolveAddCommandSelectionContext
} from './utils/multi-step-input';
import { type ResourceDirectoryTarget, validateDotSeparatedName, validateProjectArtifactName } from './utils/util';

interface NewCaseMapState extends MSStateBase {
  project?: ProjectSelection;
  name?: string;
  namespace?: string;
  projectFromSelection?: ProjectSelection;
}

// Backend only accepts namespaces separated by slashes ("/")
const sanitizeNamespaceForPath = (namespace: string) => {
  return namespace.replaceAll('.', '/');
};

export const addNewCaseMap = async (selectionContext: AddCommandSelectionContext) => {
  const validateFinal = async (typedNamespace: string): Promise<string | undefined> => {
    return validateDotSeparatedName(typedNamespace) ?? (await validateNotExisting(typedNamespace));
  };

  const validateNotExisting = async (typedNamespace: string): Promise<string | undefined> => {
    const projectPath = newCaseMapData.project?.path ?? '';
    const name = newCaseMapData.name ?? '';
    const absPathCaseMapFile = Uri.file(
      path.join(projectPath, resourceDirectoryTarget, sanitizeNamespaceForPath(typedNamespace), `${name}.m.json`)
    ).fsPath;
    if (fs.existsSync(absPathCaseMapFile)) {
      return l10n.t('A case map with this name and namespace already exists in this project.');
    }
  };

  const resourceDirectoryTarget: ResourceDirectoryTarget = 'process';
  const existingProjects = selectionContext.existingIvyProjects;
  const { projectFromSelection, namespaceFromSelection } = await resolveAddCommandSelectionContext(
    selectionContext,
    resourceDirectoryTarget
  );

  const stepProject: InputStep<NewCaseMapState> = async (input: MultiStepInput<NewCaseMapState>, state: NewCaseMapState) => {
    if (state.projectFromSelection && state.project === undefined) {
      state.project = state.projectFromSelection;
      state.projectFromSelection = undefined;
    } else {
      const previousProject = state.project;
      state.project = await input.showQuickPick<ProjectSelection>({
        title: state.dialogTitle,
        titleSuffix: l10n.t('Choose project'),
        placeholder: l10n.t('Select one of the available projects'),
        currentStep: state.currentStep,
        totalSteps: state.totalSteps,
        value: state.project ? state.project.label : '',
        items: existingProjects.map(project => {
          return {
            label: project.substring(project.lastIndexOf(path.sep) + 1),
            description: project,
            path: project
          };
        })
      });
      await overrideProjectDefaultNamespaceIfAllowed(state, previousProject, resourceDirectoryTarget, validateDotSeparatedName);
    }
  };

  const stepName: InputStep<NewCaseMapState> = async (input: MultiStepInput<NewCaseMapState>, state: NewCaseMapState) => {
    state.name = await input.showTextInput({
      title: state.dialogTitle,
      titleSuffix: l10n.t('Choose name'),
      placeholder: l10n.t('Enter a name. Must start with a letter or underscore. Allowed characters: a-z, A-Z, 0-9, _'),
      currentStep: state.currentStep,
      totalSteps: state.totalSteps,
      value: state.name,
      validationFunction: validateProjectArtifactName,
      onBack: (typedValue: string) => {
        state.name = typedValue;
      }
    });
  };

  const stepNamespace: InputStep<NewCaseMapState> = async (input: MultiStepInput<NewCaseMapState>, state: NewCaseMapState) => {
    state.namespace = await input.showTextInput({
      title: state.dialogTitle,
      titleSuffix: l10n.t('Choose namespace'),
      placeholder: l10n.t('Enter Namespace separated by ".". Allowed characters: a-z, A-Z, 0-9, _, .'),
      currentStep: state.currentStep,
      totalSteps: state.totalSteps,
      value: state.namespace,
      validationFunction: validateFinal,
      onBack: (typedValue: string) => {
        state.namespace = typedValue;
      }
    });
  };

  const steps: InputStep<NewCaseMapState>[] = [stepProject, stepName, stepNamespace];

  const newCaseMapData: NewCaseMapState = {
    dialogTitle: l10n.t('Add New Case Map'),
    currentStep: 1,
    totalSteps: steps.length,
    namespace: namespaceFromSelection,
    projectFromSelection: projectFromSelection
  };

  try {
    await new MultiStepInput<NewCaseMapState>().stepThrough(steps, newCaseMapData);
  } catch (err) {
    if (err instanceof MultiStepCancelledError) {
      if (err.message.trim()) {
        logErrorMessage(err.message);
      }
      return;
    } else {
      throw err;
    }
  }

  if (newCaseMapData.name !== undefined && newCaseMapData.namespace !== undefined && newCaseMapData.project !== undefined) {
    // sanitize namespace for path usage
    const createCaseMapInput = {
      projectDir: newCaseMapData.project.path,
      name: newCaseMapData.name,
      namespace: sanitizeNamespaceForPath(newCaseMapData.namespace)
    };

    await IvyEngineManager.instance.createCaseMap(createCaseMapInput);
  } else {
    throw new MultiStepInvalidStateError(
      'Case Map creation failed due to corrupted input state. name, namespace or project selection is undefined. Current input state: ' +
        JSON.stringify(newCaseMapData)
    );
  }
};
