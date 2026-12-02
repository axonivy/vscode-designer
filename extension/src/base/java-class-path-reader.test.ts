import { beforeEach, expect, test, vi } from 'vitest';
import type { Diagnostic, ExtensionContext, Uri } from 'vscode';

const mocks = vi.hoisted(() => ({
  artifactIdRangesInPom: vi.fn(),
  diagnostics: new Map<string, Diagnostic[]>(),
  getClassPaths: vi.fn(),
  getIvyProjects: vi.fn(),
  projects: vi.fn(),
  logErrorMessage: vi.fn()
}));

vi.mock('vscode', () => ({
  Diagnostic: class {
    source?: string;

    constructor(
      public range: unknown,
      public message: string,
      public severity: number
    ) {}
  },
  DiagnosticSeverity: { Error: 0 },
  EventEmitter: class {
    event = vi.fn();
    fire = vi.fn();
  },
  Uri: { file: (fsPath: string) => ({ fsPath }) },
  languages: {
    createDiagnosticCollection: () => ({
      clear: () => mocks.diagnostics.clear(),
      set: (uri: Uri, diagnostics: Diagnostic[]) => mocks.diagnostics.set(uri.fsPath, diagnostics)
    })
  },
  l10n: {
    t: (message: string, ...args: unknown[]) =>
      args.reduce<string>((text, arg, index) => text.replace(`{${index}}`, String(arg)), message)
  }
}));

vi.mock('../base/java-extension-api', () => ({
  getClassPaths: mocks.getClassPaths,
  onDidClasspathUpdate: vi.fn(async () => ({ dispose: vi.fn() })),
  onDidProjectsImport: vi.fn(async () => ({ dispose: vi.fn() }))
}));
vi.mock('../engine/diagnostics', () => ({
  artifactIdRangesInPom: mocks.artifactIdRangesInPom,
  IvyDiagnostics: { instance: { refresh: vi.fn() } }
}));
vi.mock('../engine/engine-manager', () => ({
  IvyEngineManager: { instance: { projects: mocks.projects, deployIarProjects: vi.fn() } }
}));
vi.mock('../project-explorer/ivy-project-manager', () => ({
  IvyProjectManager: { instance: { getIvyProjects: mocks.getIvyProjects } }
}));
vi.mock('./debounce', () => ({ debouncedAction: (action: () => Promise<void>) => action }));
vi.mock('./logging-util', () => ({ logErrorMessage: mocks.logErrorMessage }));

const projectOne = '/workspace/p1';
const projectTwo = '/workspace/p2';

const initializeReader = async () => {
  const { JavaClassPathReader } = await import('./java-class-path-reader');
  const context: Partial<ExtensionContext> = { subscriptions: [] };
  await JavaClassPathReader.init(context as ExtensionContext);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  mocks.diagnostics.clear();
  mocks.getIvyProjects.mockResolvedValue([projectOne, projectTwo]);
  mocks.getClassPaths.mockImplementation(async (project: string) => ({
    classpaths:
      project === projectOne
        ? ['/maven/com/example/iar-a/100/iar-a-100.iar', '/maven/com/example/iar-b/100/iar-b-100.iar']
        : ['/maven/com/example/iar-b/200/iar-b-200.iar']
  }));
  mocks.projects.mockResolvedValue([
    {
      id: { id: 'p1', isIar: false },
      projectDirectory: projectOne,
      dependencies: [{ id: 'iar-a' }]
    },
    {
      id: { id: 'p2', isIar: false },
      projectDirectory: projectTwo,
      dependencies: [{ id: 'iar-b' }]
    },
    {
      id: { id: 'iar-a', isIar: true },
      groupId: 'com.example',
      artifactId: 'iar-a',
      dependencies: [{ id: 'iar-b' }]
    },
    {
      id: { id: 'iar-b', isIar: true },
      groupId: 'com.example',
      artifactId: 'iar-b',
      dependencies: []
    }
  ]);
  mocks.artifactIdRangesInPom.mockImplementation(async (_uri: Uri, artifactId: string) => [{ artifactId }]);
});

test('locates a transitive version conflict at the direct IAR dependency that introduces it', async () => {
  await initializeReader();

  expect(mocks.artifactIdRangesInPom).toHaveBeenNthCalledWith(
    1,
    { fsPath: `${projectOne}/pom.xml` },
    'iar-a'
  );
  expect(mocks.artifactIdRangesInPom).toHaveBeenNthCalledWith(
    2,
    { fsPath: `${projectTwo}/pom.xml` },
    'iar-b'
  );

  expect(mocks.diagnostics.get(`${projectOne}/pom.xml`)?.[0]).toMatchObject({
    range: { artifactId: 'iar-a' },
    message: "Dependency 'iar-b' is available in multiple versions: 100, 200"
  });
  expect(mocks.diagnostics.get(`${projectTwo}/pom.xml`)?.[0]).toMatchObject({
    range: { artifactId: 'iar-b' },
    message: "Dependency 'iar-b' is available in multiple versions: 100, 200"
  });
});

test('does not fetch the engine dependency graph when there is no version conflict', async () => {
  mocks.getClassPaths.mockImplementation(async (project: string) => ({
    classpaths:
      project === projectOne
        ? ['/maven/com/example/iar-a/100/iar-a-100.iar', '/maven/com/example/iar-b/100/iar-b-100.iar']
        : ['/maven/com/example/iar-b/100/iar-b-100.iar']
  }));
  await initializeReader();

  expect(mocks.projects).not.toHaveBeenCalled();
});

test('reports a version conflict at every matching dependency declaration', async () => {
  mocks.artifactIdRangesInPom.mockImplementation(async (_uri: Uri, artifactId: string) => [
    { artifactId, line: 3 },
    { artifactId, line: 8 }
  ]);

  await initializeReader();

  expect(mocks.diagnostics.get(`${projectOne}/pom.xml`)?.map(diagnostic => diagnostic.range)).toEqual([
    { artifactId: 'iar-a', line: 3 },
    { artifactId: 'iar-a', line: 8 }
  ]);
});
