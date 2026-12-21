import path from 'path';
import {
  l10n,
  LanguageModelTextPart,
  LanguageModelToolResult,
  type LanguageModelTool,
  type LanguageModelToolInvocationOptions,
  type LanguageModelToolInvocationPrepareOptions,
  type PreparedToolInvocation
} from 'vscode';
import { IvyEngineManager } from '../../engine/engine-manager';
import { createTestProject, validateNewTestProjectName } from '../../project-explorer/new-test-project';
import { validateDotSeparatedName, validateProjectArtifactId } from '../../project-explorer/utils/util';
import { getValidProjectPath } from './tool-util';

type TestType = 'IvyTest' | 'IvyProcessTest' | 'IvyWebTest';

type NewTestProjectArgs = {
  referenceProjectPath: string;
  testTypes: TestType[];
  name?: string;
  groupId?: string;
  projectId?: string;
};

export const createNewTestProject = async (input: NewTestProjectArgs): Promise<string> => {
  const referenceProjectPath = await getValidProjectPath(input.referenceProjectPath);
  const project = resolveTestProjectParams({ ...input, referenceProjectPath });

  const error =
    validateNewTestProjectName(project.name, (await IvyEngineManager.instance.projects()) ?? []) ??
    validateDotSeparatedName(project.groupId, 'Group ID') ??
    validateProjectArtifactId(project.projectId);
  if (error) {
    throw new Error(error);
  }

  await createTestProject(
    project,
    referenceProjectPath,
    input.testTypes.map(label => ({ label })),
    IvyEngineManager.instance.context.extensionUri
  );
  return l10n.t("Project created successfully at '{0}'", project.path);
};

export class NewTestProjectTool implements LanguageModelTool<NewTestProjectArgs> {
  prepareInvocation(options: LanguageModelToolInvocationPrepareOptions<NewTestProjectArgs>): PreparedToolInvocation {
    const project = resolveTestProjectParams(options.input);
    return {
      invocationMessage: `${l10n.t('Creating new test project')}: ${project.name}`,
      confirmationMessages: {
        title: l10n.t('New Axon Ivy Test Project'),
        message: [
          l10n.t('Create an Axon Ivy project with the following details?'),
          `${l10n.t('Name')}: ${project.name}`,
          `${l10n.t('Reference Project')}: ${options.input.referenceProjectPath}`,
          `${l10n.t('Test Types')}: ${options.input.testTypes.join(', ')}`,
          `${l10n.t('Group ID')}: ${project.groupId}`,
          `${l10n.t('Project ID')}: ${project.projectId}`
        ].join('\n')
      }
    };
  }

  async invoke(options: LanguageModelToolInvocationOptions<NewTestProjectArgs>): Promise<LanguageModelToolResult> {
    const message = await createNewTestProject(options.input);
    return new LanguageModelToolResult([new LanguageModelTextPart(message)]);
  }
}

const resolveTestProjectParams = (input: NewTestProjectArgs) => {
  const { testTypes, referenceProjectPath } = input;
  const isWebTestOnly = testTypes.length === 1 && testTypes[0] === 'IvyWebTest';
  const name = input.name ?? path.basename(referenceProjectPath) + (isWebTestOnly ? 'IntegrationTest' : 'Test');
  const { groupId = name.replace(/-/g, '.'), projectId = name } = input;

  return { name, groupId, projectId, path: path.join(path.dirname(referenceProjectPath), name) };
};
