import fs from 'fs';
import path from 'path';
import { expect, test } from '~/fixtures/baseTest';
import { FormEditor } from '~/page-objects/form-editor';
import { ProblemsView } from '~/page-objects/problems-view';
import { ProcessEditor } from '~/page-objects/process-editor';
import { dependencyClashWorkspacePath, projectNameConflictPath } from '~/workspaces/workspace';

test('Check existing warning and error', async ({ wsPage }) => {
  const editor = new ProcessEditor(wsPage, 'Validation.p.json');
  await editor.open();
  const trigger = editor.elementByPID('18D9CDFA8F58DA2B-f3');
  await editor.hasWarning(trigger);
  const problemsView = await ProblemsView.initProblemsView(wsPage);
  await problemsView.hasWarning('TriggerCall target is not defined');

  const script = editor.elementByPID('18D9CDFA8F58DA2B-f5');
  await editor.hasError(script);
  await problemsView.hasError('f5 > output.code: A statement is expected, not an expression (maybe missing semicolon)');
});

test('Check live validation', async ({ wsPage }) => {
  const editor = new ProcessEditor(wsPage, 'Validation.p.json');
  await editor.open();
  const pid = '18D9CDFA8F58DA2B-f7';
  const script = editor.elementByPID(pid);
  await editor.hasNoValidationMarker(script);
  const inscriptionView = await editor.openInscriptionView(pid);
  await inscriptionView.openInscriptionTab('Output');
  await inscriptionView.openCollapsible('Code');
  const monacoEditor = inscriptionView.monacoEditor;
  await monacoEditor.click();
  await wsPage.page.keyboard.type('make test error');
  await wsPage.executeCommand('File: Save');
  await editor.hasError(script);
  const problemsView = await ProblemsView.initProblemsView(wsPage);
  await problemsView.hasError("f7 > output.code: Unexpected token: identifier '");
});

test('Worspace Validation', async ({ wsPage }) => {
  const editor = new FormEditor(wsPage);
  await editor.open();
  await editor.blockFor('input').click();
  await editor.quickBar.getByRole('button', { name: /Add new Component/ }).click();
  await editor.quickBarMenu.getByRole('textbox').fill('Button');
  await editor.quickBarMenu.locator('.ui-palette-item', { hasText: 'Button' }).click();
  await wsPage.page.keyboard.press('Escape');
  await editor.save();
  const problemsView = await ProblemsView.initProblemsView(wsPage);
  await problemsView.hasError('Button action cannot be empty');
});

test('warns when the Ivy parent POM version becomes newer than the running Engine', async ({ wsPage, tmpWorkspace }) => {
  await wsPage.hasReadyStatusMessage();
  const problemsView = await ProblemsView.initProblemsView(wsPage);
  const pomPath = path.join(tmpWorkspace!.tmpWorkspacePath, 'pom.xml');
  const pom = await fs.promises.readFile(pomPath, 'utf8');
  const newerVersion = '99.0.0';
  const updatedPom = pom.replace(/(<artifactId>ivy-project-parent<\/artifactId>\s*<version>)[^<]+/, (_, opening) => `${opening}${newerVersion}`);
  expect(updatedPom).not.toBe(pom);

  const message = /This project uses Ivy 99\.0\.0, which is newer|ivy-project-parent version is 99\.0\.0, which is newer/;
  const warningRow = problemsView.view.locator('div.monaco-tl-row').filter({ hasText: message }).first();
  const warning = warningRow.locator('div.marker-icon.warning');
  // VS Code delays registering the context menu's mouse-up handler to prevent accidental clicks.
  const menuClickOptions = { delay: 500 };
  await wsPage.page.getByRole('textbox', { name: 'Filter Problems' }).fill(newerVersion);
  try {
    await fs.promises.writeFile(pomPath, updatedPom);
    await expect(warning).toBeVisible();
    await warningRow.click();
    await warningRow.locator('.markers-panel-action-quickfix').click();

    await wsPage.page.getByRole('menuitem', { name: 'Open Axon Ivy VS Code extension' }).click(menuClickOptions);
    await expect(wsPage.page.getByRole('tab', { name: /Axon Ivy PRO Designer \d+/ })).toBeVisible();

    await warningRow.click();
    await warningRow.locator('.markers-panel-action-quickfix').click();
    await expect(wsPage.page.getByRole('menuitem', { name: 'Open Engine settings' })).toBeVisible();
    const setVersionQuickFix = wsPage.page.getByRole('menuitem', { name: /^Set ivy-project-parent version to / });
    await expect(setVersionQuickFix).toBeVisible();
    const targetVersion = (await setVersionQuickFix.innerText()).match(/Set ivy-project-parent version to (\d+\.\d+\.\d+(?:-SNAPSHOT|-m\d+)?)/)?.[1];
    expect(targetVersion).toBeDefined();
    expect(targetVersion).not.toBe(newerVersion);

    await setVersionQuickFix.click(menuClickOptions);
    await expect(wsPage.page.locator('.editor-container .view-lines')).toContainText(targetVersion!);
  } finally {
    await fs.promises.writeFile(pomPath, pom);
  }
  await expect(warning).toHaveCount(0);
});

test.describe('IAR Dependency related errors', () => {
  test.use({ workspace: dependencyClashWorkspacePath });

  test('Ensure dependency clash and outdated dependency are reported', { tag: '@serial' }, async ({ wsPage, tmpWorkspace }) => {
    const problemsView = await ProblemsView.initProblemsView(wsPage);
    await problemsView.hasError("Dependency 'tel-search-ch-connector' is available in multiple versions: 12.0.0, 13.2.0");
    await problemsView.hasNumOfMarkers(2);

    const pom1 = path.join(tmpWorkspace!.tmpWorkspacePath, 'project1', 'pom.xml');
    const pom2 = path.join(tmpWorkspace!.tmpWorkspacePath, 'project2', 'pom.xml');

    const pomContent = (await fs.promises.readFile(pom2, 'utf8')).replace('12.0.0', '13.2.0');
    await fs.promises.writeFile(pom2, pomContent);
    await problemsView.hasError(
      "Dependency 'tel-search-ch-connector' has error: Project is outdated and needs to be converted. Update to a newer compatible version or import the project to VS Code to convert the project."
    );
    await problemsView.hasError(
      "Dependency 'excel-connector' has error: Project is outdated and needs to be converted. Update to a newer compatible version or import the project to VS Code to convert the project."
    );

    for (const pomPath of [pom1, pom2]) {
      const pomContent = await fs.promises.readFile(pomPath, 'utf8');
      const pomWithoutDependencies = pomContent.replace(/^[ \t]*<dependencies>[\s\S]*?^[ \t]*<\/dependencies>\r?\n?/m, '');
      await fs.promises.writeFile(pomPath, pomWithoutDependencies);
    }

    const errorMarker = problemsView.view.locator('div.marker-icon.error');
    await expect(errorMarker).toHaveCount(0);
  });
});

test.describe('Workspace folder names resolution and sanitization errors', () => {
  test.use({ workspace: projectNameConflictPath });

  test('Projects are visible', async ({ wsPage }) => {
    const problemsView = await ProblemsView.initProblemsView(wsPage);
    await problemsView.hasBadgeCount(8);

    const errorToast = wsPage.toasts.filter({ hasText: 'Project name is sanitized as follows' });
    await expect(errorToast).toHaveCount(1);
  });
});
