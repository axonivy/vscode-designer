import path from 'path';
import {
  l10n,
  LanguageModelTextPart,
  LanguageModelToolResult,
  Uri,
  type LanguageModelTool,
  type LanguageModelToolInvocationOptions,
  type LanguageModelToolInvocationPrepareOptions,
  type PreparedToolInvocation
} from 'vscode';
import { importBpmnFile } from '../../project-explorer/import-process';
import { getValidProjectPath } from './tool-util';

type ImportBpmnProcessArgs = {
  projectPath: string;
  filePath: string;
};

export const importBpmnProcess = async ({ projectPath, filePath }: ImportBpmnProcessArgs): Promise<string> => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath) || !['.bpmn', '.xml'].includes(path.extname(filePath).toLowerCase())) {
    const hint = l10n.t('Select BPMN .bpmn or .xml file to import');
    throw new Error(l10n.t('Failed to run action. Invalid payload: {0}', `filePath (${hint})`));
  }
  const projectDir = await getValidProjectPath(projectPath);
  await importBpmnFile(projectDir, Uri.file(filePath));
  return l10n.t('Success - {0}', `${l10n.t('Import BPMN Process')}: ${filePath} → ${projectDir}`);
};

export class ImportBpmnProcessTool implements LanguageModelTool<ImportBpmnProcessArgs> {
  prepareInvocation(options: LanguageModelToolInvocationPrepareOptions<ImportBpmnProcessArgs>): PreparedToolInvocation {
    return { invocationMessage: `${l10n.t('Importing BPMN process')}: ${path.basename(options.input.filePath)}` };
  }

  async invoke(options: LanguageModelToolInvocationOptions<ImportBpmnProcessArgs>): Promise<LanguageModelToolResult> {
    const message = await importBpmnProcess(options.input);
    return new LanguageModelToolResult([new LanguageModelTextPart(message)]);
  }
}
