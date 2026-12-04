import { expect, test, vi } from 'vitest';

const { createProcess, resolveDefaultNamespace } = vi.hoisted(() => ({
  createProcess: vi.fn(),
  resolveDefaultNamespace: vi.fn().mockResolvedValue('com/acme/corp')
}));

vi.mock('../../engine/engine-manager', () => ({
  IvyEngineManager: {
    get instance() {
      return { createProcess };
    }
  }
}));

vi.mock('../../project-explorer/ivy-project-manager', () => ({
  IvyProjectManager: { instance: { getIvyProjects: async () => ['/workspace/purchase'] } }
}));

vi.mock('../../project-explorer/utils/util', () => ({ resolveDefaultNamespace }));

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
  Uri: {
    file: (fsPath: string) => ({ fsPath })
  }
}));

import { createNewProcess } from './new-process';

test('defaults an omitted namespace to the project namespace', async () => {
  const input = {
    name: 'treePlanting',
    projectPath: '/workspace/purchase',
    type: 'Business Process' as const
  };

  await createNewProcess(input);
  expect(createProcess).toHaveBeenCalledWith({
    name: 'treePlanting',
    namespace: 'com/acme/corp',
    path: '/workspace/purchase',
    kind: 'Business Process'
  });
});
