import { expect, test, vi } from 'vitest';

vi.mock('../../engine/engine-manager', () => ({
  IvyEngineManager: {
    instance: {
      engineDir: '/workspace/Axon Ivy Engine',
      getEngineVersion: vi.fn().mockResolvedValue('14.0.3.2612040449')
    }
  }
}));

vi.mock('vscode', () => ({
  LanguageModelTextPart: class {
    constructor(public value: string) {}
  },
  LanguageModelToolResult: class {
    constructor(public content: unknown[]) {}
  }
}));

import { GetEngineInfoTool } from './get-engine-info';

test('returns the connected engine version and directory', async () => {
  const result = await new GetEngineInfoTool().invoke();

  expect(result.content).toEqual([{ value: JSON.stringify({ version: '14.0.3.2612040449', directory: '/workspace/Axon Ivy Engine' }) }]);
});
