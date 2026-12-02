import fs from 'fs';
import path from 'path';
import { expect, test } from '~/fixtures/baseTest';
import type { WorkspacePage } from '~/page-objects/workspace-page';
import { properMultiProjectJavaPath, properMultiProjectPath } from '~/workspaces/workspace';

const TIMEOUT = 80_000;

test.describe('Add Test Project', () => {
  test.setTimeout(TIMEOUT);
  test.use({ workspace: properMultiProjectJavaPath });

  test('should create a test project', async ({ wsPage, tmpWorkspace }) => {
    await wsPage.hasReadyStatusMessage();

    await wsPage.executeCommand('Axon Ivy: New Test Project');
    await wsPage.selectWizardItem('ivy-project-1');
    await wsPage.provideUserInput(undefined, 'Choose a Group ID');
    await wsPage.provideUserInput('test.ivy.project', 'Choose an Artifact ID');
    await wsPage.provideUserInput(undefined, 'Choose test types');
    const ivyTestOption = wsPage.quickInputList.getByText('IvyTest', { exact: true });
    const processTestOption = wsPage.quickInputList.getByText('IvyProcessTest', { exact: true });
    const webITOption = wsPage.quickInputList.getByText('IvyWebTest', { exact: true });
    await ivyTestOption.click();
    await processTestOption.click();
    await webITOption.click();
    await wsPage.quickInputBox.press('Enter', { delay: 100 });
    await wsPage.quickInputBox.press('Enter', { delay: 100 });

    const srcTest = path.join(tmpWorkspace!.tmpWorkspacePath, 'ivy-project-1Test', 'src_test');
    await expect(async () => {
      const files = await fs.promises.readdir(srcTest, { recursive: true });
      expect(files.map(file => path.basename(file))).toEqual(expect.arrayContaining(['SampleIvyTest.java', 'SampleIvyProcessTest.java', 'SampleIvyWebTestIT.java']));
    }).toPass({ intervals: [1_000] });
  });

  test('should create IvyTests and tests should pass', async ({ wsPage, tmpWorkspace }) => {
    await wsPage.hasReadyStatusMessage();

    await wsPage.executeCommand('Axon Ivy: New Test Project');
    await wsPage.selectWizardItem('ivy-project-1');
    await wsPage.provideUserInput(undefined, 'Choose a Group ID');
    await wsPage.provideUserInput('test.ivy.project', 'Choose an Artifact ID');
    await wsPage.provideUserInput('test.ivy.project.1', 'Choose test types');
    const ivyTestOption = wsPage.quickInputList.getByText('IvyTest', { exact: true });
    await ivyTestOption.click();
    await wsPage.quickInputBox.press('Enter', { delay: 100 });

    // the sample test is written after all pom.xml edits: interacting earlier lets keyboard input land in the pom.xml editor
    const srcTest = path.join(tmpWorkspace!.tmpWorkspacePath, 'ivy-project-1Test', 'src_test');
    await expect(async () => {
      const files = await fs.promises.readdir(srcTest, { recursive: true });
      expect(files.map(file => path.basename(file))).toContain('SampleIvyTest.java');
    }).toPass({ intervals: [1_000] });

    await runTestsAndExpectPass(wsPage, 'SampleIvyTest.java');
  });

  test('should create IvyProcessTests and tests should pass', async ({ wsPage, tmpWorkspace }) => {
    await wsPage.hasReadyStatusMessage();

    await wsPage.executeCommand('Axon Ivy: New Test Project');
    await wsPage.selectWizardItem('ivy-project-1');
    await wsPage.provideUserInput(undefined, 'Choose a Group ID');
    await wsPage.provideUserInput('test.ivy.project', 'Choose an Artifact ID');
    await wsPage.provideUserInput('test.ivy.project.1', 'Choose test types');
    const processTestOption = wsPage.quickInputList.getByText('IvyProcessTest', { exact: true });
    await processTestOption.click();
    await wsPage.quickInputBox.press('Enter', { delay: 100 });

    // the sample test is written after all pom.xml edits: interacting earlier lets keyboard input land in the pom.xml editor
    const srcTest = path.join(tmpWorkspace!.tmpWorkspacePath, 'ivy-project-1Test', 'src_test');
    await expect(async () => {
      const files = await fs.promises.readdir(srcTest, { recursive: true });
      expect(files.map(file => path.basename(file))).toContain('SampleIvyProcessTest.java');
    }).toPass({ intervals: [1_000] });

    await runTestsAndExpectPass(wsPage, 'SampleIvyProcessTest.java');
  });
});

test.describe('IvyWebTest Test Project', () => {
  test.use({ workspace: properMultiProjectJavaPath });
  test.skip(process.env.RUN_IN_BROWSER === 'true');

  test('should create IvyWebTest and tests should pass', async ({ wsPage, tmpWorkspace }) => {
    await wsPage.hasReadyStatusMessage();

    await wsPage.executeCommand('Axon Ivy: New Test Project');
    await wsPage.selectWizardItem('ivy-project-1');
    await wsPage.provideUserInput(undefined, 'Choose a Group ID');
    await wsPage.provideUserInput('test.ivy.project', 'Choose an Artifact ID');
    await wsPage.provideUserInput('test.ivy.project.1', 'Choose test types');
    const webITOption = wsPage.quickInputList.getByText('IvyWebTest', { exact: true });
    await webITOption.click();
    await wsPage.quickInputBox.press('Enter', { delay: 100 });

    // the sample test is written after all pom.xml edits: interacting earlier lets keyboard input land in the pom.xml editor
    const srcTest = path.join(tmpWorkspace!.tmpWorkspacePath, 'ivy-project-1Test', 'src_test');
    await expect(async () => {
      const files = await fs.promises.readdir(srcTest, { recursive: true });
      expect(files.map(file => path.basename(file))).toContain('SampleIvyWebTestIT.java');
    }).toPass({ intervals: [1_000] });

    await runTestsAndExpectPass(wsPage, 'SampleIvyWebTestIT.java');
  });
});

test.describe('Test Project already exists', () => {
  test.use({ workspace: properMultiProjectPath });

  test('Existing Test Project', async ({ wsPage }) => {
    await wsPage.hasReadyStatusMessage();
    const projectName = 'ivy-project-1';
    await wsPage.executeCommand('Axon Ivy: New Test Project');
    await wsPage.selectWizardItem(projectName);
    await expect(wsPage.quickInputTitle).toContainText('Choose test project name');
    await wsPage.provideUserInput(projectName);
    await expect(wsPage.quickInputMessage).toBeVisible();
    await expect(wsPage.quickInputMessage).toHaveText('A test project with this name already exists in the workspace or as a Maven dependency.');
  });
});

const runTestsAndExpectPass = async (wsPage: WorkspacePage, fileName: string) => {
  await wsPage.openEditorFile(fileName);
  const editor = wsPage.page.locator('.editor-group-container.active');
  await expect(editor.locator('.codicon-testing-run-icon').first()).toBeVisible({ timeout: 120_000 });
  await wsPage.executeCommand('Test: Run Tests in Current File');
  const anyOutcome = editor.locator('.codicon-testing-passed-icon, .codicon-testing-failed-icon, .codicon-testing-error-icon');
  await expect(anyOutcome.first(), 'no test result in editor: run never started or is still building').toBeVisible({ timeout: 120_000 });
  await expect(editor.locator('.codicon-testing-failed-icon, .codicon-testing-error-icon')).toHaveCount(0);
  await expect(editor.locator('.codicon-testing-passed-icon').first()).toBeVisible();
};
