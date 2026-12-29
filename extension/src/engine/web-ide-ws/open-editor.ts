import { Uri, workspace } from 'vscode';
import { executeCommand } from '../../base/commands';

export const openEditor = async (editor: { uri?: string }) => {
  if (!editor.uri) {
    return false;
  }
  const uri = Uri.parse(editor.uri);
  if (!workspace.getWorkspaceFolder(uri)) {
    return false;
  }
  await executeCommand('vscode.open', uri);
  return true;
};
