import { expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from '~/fixtures/baseTest';
import { FileExplorer } from '~/page-objects/explorer-view';
import { OutputView } from '~/page-objects/output-view';
import { ProcessEditor } from '~/page-objects/process-editor';

const processName = 'testCreateProcess';

test('Add business process, execute, edit and refresh rdm', { tag: '@slow' }, async ({ wsPage }) => {
  await wsPage.activateExpensiveJavaStandardMode({ waitForReady: false });
  const explorer = new FileExplorer(wsPage);

  const output = new OutputView(wsPage);
  await output.openLog('Axon Ivy Extension');
  await output.expectLogEntry('Success - Invalidating class loader');
  await output.expectLogEntry('Success - Deploying IAR dependencies');
  await output.clearOutput();

  await explorer.addProcess(processName, 'Business Process');
  await explorer.hasNodeExact(`${processName}.p.json`);
  const processEditor = new ProcessEditor(wsPage, `${processName}.p.json`);
  const start = processEditor.elementByType('start:requestStart');
  const end = processEditor.elementByType('end:taskEnd');

  await output.expectLogEntry('Success - Invalidating class loader');

  await processEditor.startProcessAndAssertExecuted(start, end);

  await processEditor.appendActivity(start, 'Script');
  await processEditor.saveAll();
  const script = processEditor.elementByType('script');
  await expect(script).toHaveClass(/selected/);
  await expect(start).not.toHaveClass(/executed/);
  // engine does rdm refresh async on file change event, so wait a bit
  await wsPage.page.waitForTimeout(1_000);
  await processEditor.startProcessAndAssertExecuted(start, script);
});

test('Add nested business process', async ({ wsPage }) => {
  const explorer = new FileExplorer(wsPage);
  await explorer.addProcess(processName, 'Business Process', 'parent1.parent2');
  await explorer.hasNodeExact('parent1');
  await explorer.hasNodeExact('parent2');
  await explorer.hasNodeExact(`${processName}.p.json`);
  const processEditor = new ProcessEditor(wsPage, `${processName}.p.json`);
  const start = processEditor.elementByType('start:requestStart');
  await expect(start).toBeVisible();
});

test('Add callable sub process', async ({ wsPage }) => {
  const explorer = new FileExplorer(wsPage);
  await explorer.addProcess(processName, 'Callable Sub Process');
  await explorer.hasNodeExact(`${processName}.p.json`);
  const processEditor = new ProcessEditor(wsPage, `${processName}.p.json`);
  const start = processEditor.elementByType('start:callSubStart');
  await expect(start).toBeVisible();
});

test('Add web service process', async ({ wsPage }) => {
  const explorer = new FileExplorer(wsPage);
  await explorer.addProcess(processName, 'Web Service Process');
  await explorer.hasNodeExact(`${processName}.p.json`);
  const processEditor = new ProcessEditor(wsPage, `${processName}.p.json`);
  const start = processEditor.elementByType('start:webserviceStart');
  await expect(start).toBeVisible();
});

test('Process validation', async ({ wsPage }) => {
  // Validate Java Keywords Validation from Backend
  const explorer = new FileExplorer(wsPage);
  await explorer.addProcess('default', 'Business Process');
  await expect(wsPage.toasts.first()).toContainText("Error validating Artifact Name: The input 'default' is not allowed (Java keywords are not allowed)");

  // Validate duplicate nested namespace
  await explorer.addProcess(processName, 'Business Process', 'parent1.parent2');
  // The process opens asynchronously and gets revealed in the explorer, which would steal the selection from the next addProcess
  await explorer.isSelected(`${processName}.p.json`);
  const processEditor = new ProcessEditor(wsPage, `${processName}.p.json`);
  await expect(processEditor.elementByType('start:requestStart')).toBeVisible();
  await explorer.addProcess(processName, 'Business Process', 'parent1.parent2');
  await expect(wsPage.quickInputMessage).toBeVisible();
  await expect(wsPage.quickInputMessage).toHaveText('A process with this name and namespace already exists in this project.');
});

test('Process data class is created in the same namespace', async ({ wsPage, tmpWorkspace }) => {
  const explorer = new FileExplorer(wsPage);
  await explorer.addProcess(processName, 'Business Process', 'parent1.parent2');
  await explorer.hasNodeExact(`${processName}.p.json`);

  const projectPath = tmpWorkspace!.tmpWorkspacePath;
  expect(existsSync(path.join(projectPath, 'process', 'parent1', 'parent2', `${processName}.p.json`))).toBe(true);
  const dataClass = path.join(projectPath, 'dataclass', 'parent1', 'parent2', `${processName}Data.d.json`);
  await expect.poll(() => existsSync(dataClass), { message: `Missing data class at ${dataClass}` }).toBe(true);
});

test('Warn when process reuses an existing data class', async ({ wsPage }) => {
  const explorer = new FileExplorer(wsPage);
  await explorer.addDataClass(`${processName}Data`, 'parent1.parent2');
  await explorer.hasNodeExact(`${processName}Data.d.json`);

  // The warning does not block the input, so check it before confirming with Enter closes the dialog
  await explorer.openProcessNamespaceStep(processName, 'Business Process');
  await wsPage.fillUserInput('parent1.parent2');
  await expect(wsPage.quickInputMessage).toBeVisible();
  await expect(wsPage.quickInputMessage).toHaveText(
    'A data class with this name and namespace already exists in this project. Continue to use the existing data class, or choose a different namespace to create a new one.'
  );

  await wsPage.provideUserInput('parent1.parent2');
  await explorer.hasNodeExact(`${processName}.p.json`);
});
