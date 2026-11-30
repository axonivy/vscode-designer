import path from 'path';
import { afterEach, expect, test, vi } from 'vitest';

const { getIvyProjects, uriFile } = vi.hoisted(() => ({
  getIvyProjects: vi.fn<() => Promise<string[]>>(),
  uriFile: vi.fn()
}));

vi.mock('../../project-explorer/ivy-project-manager', () => ({
  IvyProjectManager: { instance: { getIvyProjects } }
}));

vi.mock('vscode', () => ({
  l10n: { t: (message: string) => message },
  Uri: { file: uriFile }
}));

import { getValidProjectPath } from './tool-util';

afterEach(() => {
  vi.restoreAllMocks();
  getIvyProjects.mockReset();
  uriFile.mockReset();
});

test('resolves a Windows path to the discovered project root', async () => {
  vi.spyOn(path, 'isAbsolute').mockImplementation(path.win32.isAbsolute);
  const projectDir = 'c:\\work\\purchase';
  getIvyProjects.mockResolvedValue([projectDir]);
  uriFile.mockReturnValueOnce({ fsPath: projectDir });

  await expect(getValidProjectPath('C:/work/purchase')).resolves.toBe(projectDir);
});
