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
    await output.clearOutput();

    await wsPage.executeCommand('Run Workspace Validation');
    await expect(wsPage.ivyStatusBar).toContainText('Validation successful');
    const startLog = /\[info\]\s+\[([0-9a-f]{6})\]\s+Axon Ivy Workspace validation started\./;
    await output.expectLogEntry(startLog);
    await output.expectLogEntry(/\[info\]\s+\[[0-9a-f]{6}\]\s+Axon Ivy Workspace validation finished in [\d,]+ ms\./);
    const runId = (await output.logEntries.innerText()).match(startLog)?.[1];
    expect(runId).toBeDefined();
    await output.expectLogEntry(`[info] [${runId}] Axon Ivy Workspace validation finished in`);
    await wsPage.hasReadyStatusMessage();
  });
});
