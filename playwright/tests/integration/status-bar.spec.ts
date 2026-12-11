import { expect, test } from '../fixtures/baseTest';
import { OutputView } from '../page-objects/output-view';

test.describe('Status Bar', () => {
  test('Click status bar, open quick pick and toggle animation', async ({ wsPage }) => {
    const ivyStatusBar = wsPage.ivyStatusBar;
    await expect(ivyStatusBar).toBeVisible();
    await ivyStatusBar.click({ delay: 100 });

    const commands = wsPage.quickInputList;
    await expect(commands).toBeVisible();

    await wsPage.selectItemFromQuickPick('Animation');

    await expect(wsPage.quickInputList).toBeHidden();
  });

  test('Shows workspace validation results and opens the shared validation log', async ({ wsPage }) => {
    const output = new OutputView(wsPage);
    await wsPage.hasReadyStatusMessage();
    await wsPage.ivyStatusBar.click({ delay: 100 });
    await wsPage.selectItemFromQuickPick('Open Axon Ivy Validation Log');
    await expect(output.sourceSelection.locator('option:checked')).toHaveText('Axon Ivy Validation');
    await wsPage.executeCommand('Developer: Set Log Level...');
    await wsPage.selectItemFromQuickPick('Axon Ivy Validation');
    await wsPage.selectItemFromQuickPick('Debug');
    await wsPage.executeCommand('View: Toggle Maximized Panel');
    await output.clearOutput();

    await wsPage.executeCommand('Run Workspace Validation');
    await expect(wsPage.ivyStatusBar).toContainText('Axon Ivy: Workspace Validation successful');
    await output.expectLogEntry(
      /\[info\]\s+\[([0-9a-f]{6})\]\s+Axon\s+Ivy\s+Workspace\s+validation\s+started\.[\s\S]*\[debug\]\s+\[\1\]\s+POM\s+Workspace\s+validation\s+finished\s+in\s+\d+\s+ms\.[\s\S]*\[info\]\s+\[\1\]\s+Axon\s+Ivy\s+Workspace\s+validation\s+finished\s+in\s+\d+\s+ms\./
    );
    await wsPage.hasReadyStatusMessage();
  });
});
