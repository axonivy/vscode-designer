import path from 'path';
import { l10n, workspace, type ExtensionContext, type Uri } from 'vscode';
import { showRememberedFileDialog } from '../base/remembered-file-dialog';
import { IvyEngineManager } from '../engine/engine-manager';

export const importNewProcess = async (projectDir: string, context: Pick<ExtensionContext, 'globalState'>) => {
  const input = await collectImportBpmnProcessParams(context);
  if (input) {
    await importBpmnFile(projectDir, input);
  }
};

const collectImportBpmnProcessParams = async (
  context: Pick<ExtensionContext, 'globalState'>
): Promise<Uri | undefined> => {
  const bpmnXmlFile = await showRememberedFileDialog(context, 'importBpmnProcess', {
    canSelectMany: false,
    title: l10n.t('Select BPMN .bpmn or .xml file to import'),
    openLabel: l10n.t('Import BPMN Process'),
    filters: {
      [l10n.t('BPMN Files')]: ['bpmn', 'xml']
    }
  });
  if (!bpmnXmlFile || bpmnXmlFile.length === 0 || !bpmnXmlFile[0]) {
    return undefined;
  }
  return bpmnXmlFile[0];
};

export const importBpmnFile = async (projectDir: string, fileUri: Uri) => {
  const fileData = await workspace.fs.readFile(fileUri);
  const regularArray = new Uint8Array(fileData);
  const fileName = fileUri.fsPath.split(path.sep).pop();
  const fileObj = new File([regularArray.buffer], fileName ? fileName : 'bpmn.xml', { type: 'application/xml' });
  await IvyEngineManager.instance.createProcessFromBpmn({ projectDir, file: fileObj });
};
