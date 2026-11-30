import path from 'path';
import { afterEach, expect, test, vi } from 'vitest';

const uriFile = vi.hoisted(() => vi.fn((fsPath: string) => ({ fsPath })));
const createProject = vi.fn().mockResolvedValue(undefined);

vi.mock('../../engine/engine-manager', () => ({
  IvyEngineManager: {
    get instance() {
      return { createProject };
    }
  }
}));

vi.mock('vscode', () => ({
  l10n: {
    t: (message: string, ...args: unknown[]) =>
      args.reduce<string>((result, arg, index) => result.replace(`{${index}}`, String(arg)), message)
  },
  LanguageModelTextPart: class {
    constructor(public value: string) {}
  },
  LanguageModelToolResult: class {
    constructor(public content: unknown[]) {}
  },
  MarkdownString: class {
    constructor(public value: string) {}
  },
  Uri: { file: uriFile }
}));

import { createNewProject, NewProjectTool } from './new-project';

afterEach(() => {
  createProject.mockClear();
  uriFile.mockReset();
});

test('invoke creates a new project with resolved path', async () => {
  const tool = new NewProjectTool();
  const input = {
    name: 'DemoProject',
    path: '/tmp/ivy',
    groupId: 'com.acme',
    projectId: 'com.acme.demo'
  };

  const result = await tool.invoke({ input } as never);

  expect(createProject).toHaveBeenCalledWith({
    ...input,
    path: path.join(input.path, input.name)
  });
  expect((result as { content: Array<{ value: string }> }).content[0]?.value).toBe(
    `Project created successfully at '${path.join(input.path, input.name)}'`
  );
});

test('defaults an omitted project id to the project name', async () => {
  await createNewProject({
    name: 'DemoProject',
    path: '/tmp/ivy',
    groupId: 'com.acme'
  });

  expect(createProject).toHaveBeenCalledWith({
    name: 'DemoProject',
    path: path.join('/tmp/ivy', 'DemoProject'),
    groupId: 'com.acme',
    projectId: 'DemoProject'
  });
});

test('creates a project and reports its normalized Windows path', async () => {
  const tool = new NewProjectTool();
  const input = {
    name: 'DemoProject',
    path: 'C:/work',
    groupId: 'com.acme',
    projectId: 'com.acme.demo'
  };
  const projectPath = 'c:\\work\\DemoProject';
  uriFile.mockReturnValueOnce({ fsPath: projectPath });

  const result = await tool.invoke({ input } as never);

  expect(uriFile).toHaveBeenCalledWith(path.join(input.path, input.name));
  expect(createProject).toHaveBeenCalledWith({
    ...input,
    path: projectPath
  });
  expect(result.content[0]).toMatchObject({ value: `Project created successfully at '${projectPath}'` });
});
