import path from 'path';
import { beforeEach, expect, test, vi } from 'vitest';
import { createTestProject, validateNewTestProjectName } from '../../project-explorer/new-test-project';
import { getValidProjectPath } from './tool-util';
import { createNewTestProject } from './new-test-project';

vi.mock('vscode', () => ({ l10n: { t: (message: string) => message } }));
vi.mock('./tool-util', () => ({ getValidProjectPath: vi.fn(async (value: string) => value) }));
vi.mock('../../engine/engine-manager', () => ({
  IvyEngineManager: { instance: { projects: async () => [], context: { extensionUri: 'extension' } } }
}));
vi.mock('../../project-explorer/new-test-project', () => ({
  createTestProject: vi.fn(),
  validateNewTestProjectName: vi.fn()
}));

const referenceProjectPath = path.resolve('purchase');

beforeEach(() => {
  vi.clearAllMocks();
});

test('rejects an invalid reference project path', async () => {
  vi.mocked(getValidProjectPath).mockRejectedValueOnce(new Error('Invalid reference project'));

  await expect(createNewTestProject({ referenceProjectPath: 'missing', testTypes: ['IvyTest'] })).rejects.toThrow('Invalid reference project');
  expect(createTestProject).not.toHaveBeenCalled();
});

test('rejects a duplicate test project name', async () => {
  vi.mocked(validateNewTestProjectName).mockReturnValueOnce('Project already exists');

  await expect(createNewTestProject({ referenceProjectPath, testTypes: ['IvyTest'] })).rejects.toThrow('Project already exists');
  expect(validateNewTestProjectName).toHaveBeenCalledWith('purchaseTest', []);
  expect(createTestProject).not.toHaveBeenCalled();
});

test.each([
  { field: 'groupId', value: 'com.123' },
  { field: 'projectId', value: 'purchase--test' }
])('rejects an invalid $field', async ({ field, value }) => {
  await expect(createNewTestProject({ referenceProjectPath, testTypes: ['IvyTest'], [field]: value })).rejects.toThrow();
  expect(createTestProject).not.toHaveBeenCalled();
});

test('passes the default project path, Maven coordinates and selected test types to createTestProject', async () => {
  await createNewTestProject({ referenceProjectPath, testTypes: ['IvyTest', 'IvyProcessTest'] });

  expect(createTestProject).toHaveBeenCalledExactlyOnceWith(
    {
      name: 'purchaseTest',
      groupId: 'purchaseTest',
      projectId: 'purchaseTest',
      path: path.resolve('purchaseTest')
    },
    referenceProjectPath,
    [{ label: 'IvyTest' }, { label: 'IvyProcessTest' }],
    'extension'
  );
});

test('defaults to purchaseIntegrationTest for IvyWebTest alone', async () => {
  await createNewTestProject({ referenceProjectPath, testTypes: ['IvyWebTest'] });

  expect(createTestProject).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      name: 'purchaseIntegrationTest',
      path: path.resolve('purchaseIntegrationTest')
    }),
    referenceProjectPath,
    [{ label: 'IvyWebTest' }],
    'extension'
  );
});
