import path from 'path';
import { expect, test } from '~/fixtures/baseTest';
import { FileExplorer } from '~/page-objects/explorer-view';

test('Export Ivy Project .iar', async ({ wsPage, tmpWorkspace }) => {
  const exportFolderName = 'test-export-folder';
  const explorer = new FileExplorer(wsPage);
  // Project build plugin allows export into target, but not into root or nested folders outside target
  await explorer.selectNodeExact('target');
  await explorer.addFolder(exportFolderName);

  await wsPage.executeCommand('Axon Ivy: Export Project Archive (.iar)', 'prebuiltProject');
  await expect(wsPage.quickInputTitle).toContainText('Target folder for .iar file');
  await wsPage.selectFolderFromQuickPick(path.join(tmpWorkspace!.tmpWorkspacePath, 'target', exportFolderName));
  await expect(wsPage.quickInputTitle).toContainText('Choose name of export file (without extension .iar)');
  await wsPage.provideUserInput('testExportIar');
  await expect(wsPage.toasts.filter({ hasText: new RegExp('Project archive testExportIar has been exported to') })).toHaveCount(1);

  await wsPage.executeCommand('Refresh Explorer');
  await explorer.expandNodeExact('target');
  await explorer.expandNodeExact(exportFolderName);
  await explorer.hasNodeExact('testExportIar.iar');
});
