import path from 'path';
import { expect, test, vi } from 'vitest';

const { createProcessFromBpmn, readFile, getIvyProjects } = vi.hoisted(() => ({
  createProcessFromBpmn: vi.fn(),
  readFile: vi.fn(),
  getIvyProjects: vi.fn()
}));

vi.mock('../../engine/engine-manager', () => ({
  IvyEngineManager: { instance: { createProcessFromBpmn } }
}));
vi.mock('../../project-explorer/ivy-project-manager', () => ({
  IvyProjectManager: { instance: { getIvyProjects } }
}));
vi.mock('vscode', () => ({
  l10n: { t: (message: string) => message },
  Uri: { file: (fsPath: string) => ({ fsPath }) },
  workspace: { fs: { readFile } }
}));

import { importBpmnProcess } from './import-bpmn-process';

const projectPath = path.resolve('purchase');
const filePath = path.resolve('order.bpmn');

test('imports a BPMN file into the selected project', async () => {
  getIvyProjects.mockResolvedValue([projectPath]);
  readFile.mockResolvedValue(new TextEncoder().encode('<definitions/>'));

  await importBpmnProcess({ projectPath, filePath });

  expect(readFile).toHaveBeenCalledWith({ fsPath: filePath });
  expect(createProcessFromBpmn).toHaveBeenCalledWith({ projectDir: projectPath, file: expect.any(File) });
  const file = createProcessFromBpmn.mock.calls[0]![0].file as File;
  expect(file.name).toBe('order.bpmn');
  expect(file.type).toBe('application/xml');
  expect(await file.text()).toBe('<definitions/>');
});
