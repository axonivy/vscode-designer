import path from 'path';
import {
  Diagnostic,
  DiagnosticSeverity,
  EventEmitter,
  l10n,
  languages,
  Uri,
  type DiagnosticCollection,
  type Disposable,
  type ExtensionContext
} from 'vscode';
import { getClassPaths, onDidClasspathUpdate, onDidProjectsImport } from '../base/java-extension-api';
import { artifactIdRangesInPom, IvyDiagnostics } from '../engine/diagnostics';
import { IvyEngineManager } from '../engine/engine-manager';
import { IvyProjectManager } from '../project-explorer/ivy-project-manager';
import { debouncedAction } from './debounce';
import {
  findDirectDependencyOrigins,
  findVersionConflicts,
  parseIars,
  type IarsPerProject,
  type OriginArtifactIdsPerProject,
  type VersionConflicts
} from './java-class-path-reader-utils';
import { logErrorMessage } from './logging-util';

const DIAGNOSTIC_SOURCE = 'Axon Ivy Java Classpath';

export class JavaClassPathReader {
  private static _instance: JavaClassPathReader;
  private static readonly _onDidReadAndValidate = new EventEmitter<void>();
  static readonly onDidReadAndValidate = JavaClassPathReader._onDidReadAndValidate.event;
  private readonly diagnostics: DiagnosticCollection;
  private classpathListener?: Disposable;
  private projectsImportListener?: Disposable;
  private scanQueue: Promise<void> = Promise.resolve();
  private isInitialCall = true;
  private iarsPerProject: IarsPerProject;

  private constructor(context: ExtensionContext) {
    this.diagnostics = languages.createDiagnosticCollection(DIAGNOSTIC_SOURCE);
    this.iarsPerProject = new Map<string, Map<string, string>>();
    context.subscriptions.push(this.diagnostics, this);
    const debouncedReadAndValidate = debouncedAction(() => this.queuedReadAndValidate(), 'readJavaClassPath');
    onDidProjectsImport(debouncedReadAndValidate).then(disposable => (this.projectsImportListener = disposable));
    onDidClasspathUpdate(debouncedReadAndValidate).then(disposable => (this.classpathListener = disposable));
  }

  static async init(context: ExtensionContext) {
    if (JavaClassPathReader._instance) {
      throw new Error('JavaClassPathReader has already been initialized');
    }
    JavaClassPathReader._instance = new JavaClassPathReader(context);
    await JavaClassPathReader._instance.queuedReadAndValidate();
  }

  private async queuedReadAndValidate() {
    const scan = this.scanQueue.then(async () => {
      await this.readAndValidate();
      JavaClassPathReader._onDidReadAndValidate.fire();
    });
    this.scanQueue = scan.catch(error => {
      logErrorMessage(`Failed to read and validate Java classpath, ${error}`);
    });
    return this.scanQueue;
  }

  private async readAndValidate() {
    const isInitialCall = this.isInitialCall;
    this.isInitialCall = false;
    this.diagnostics.clear();
    const projects = await IvyProjectManager.instance.getIvyProjects();
    const { iarsPerProject, allClassPathIars } = await this.readProjectClasspaths(projects);
    this.iarsPerProject = iarsPerProject;
    const versionConflicts = findVersionConflicts(iarsPerProject);
    const origins = await this.findConflictOrigins(iarsPerProject, versionConflicts);
    const hasError = await this.reportVersionConflicts(iarsPerProject, versionConflicts, origins);
    if (hasError || (isInitialCall && allClassPathIars.length === 0)) {
      return;
    }
    await this.deployDependencies(allClassPathIars);
  }

  private async readProjectClasspaths(projects: string[]) {
    const iarsPerProject: IarsPerProject = new Map();
    const allClassPathIars: string[] = [];
    for (const project of projects) {
      const classPaths = await getClassPaths(project);
      const iars = classPaths?.classpaths.filter(entry => entry.endsWith('.iar')) ?? [];
      iarsPerProject.set(project, parseIars(iars));
      allClassPathIars.push(...iars);
    }
    return { iarsPerProject, allClassPathIars };
  }

  /**
   * Finds the direct dependency origins for conflicting IARs.
   * No origins can be determined if `IvyEngineManager.instance.projects(true)` returns no projects,
   * for example when nothing has been deployed to the engine yet.
   */
  private async findConflictOrigins(iarsPerProject: IarsPerProject, conflicts: VersionConflicts) {
    const originsPerProject: OriginArtifactIdsPerProject = new Map();
    if (conflicts.size === 0) {
      return originsPerProject;
    }
    const projectsById = new Map(
      ((await IvyEngineManager.instance.projects(true)) ?? []).map(project => [project.id.id, project] as const)
    );
    for (const [project, iars] of iarsPerProject) {
      const conflictingPaths = [...iars.keys()].filter(key => conflicts.has(key));
      if (conflictingPaths.length > 0) {
        originsPerProject.set(project, findDirectDependencyOrigins(project, conflictingPaths, projectsById));
      }
    }
    return originsPerProject;
  }

  private async reportVersionConflicts(
    iarsPerProject: IarsPerProject,
    conflicts: VersionConflicts,
    originsPerProject: OriginArtifactIdsPerProject
  ) {
    let hasError = false;
    for (const [project, iars] of iarsPerProject) {
      const pomUri = Uri.file(path.join(project, 'pom.xml'));
      const newDiagnostics: Diagnostic[] = [];
      for (const key of iars.keys()) {
        const versions = conflicts.get(key);
        if (!versions) {
          continue;
        }
        const artifactId = key.split('/').at(-1);
        const message = l10n.t("Dependency '{0}' is available in multiple versions: {1}", artifactId ?? key, versions.join(', '));
        const origins = originsPerProject.get(project)?.get(key) ?? [];
        const diagnosticArtifactIds = origins.length > 0 ? origins : [artifactId ?? key];
        for (const diagnosticArtifactId of diagnosticArtifactIds) {
          const ranges = await artifactIdRangesInPom(pomUri, diagnosticArtifactId);
          for (const range of ranges) {
            const diagnostic = new Diagnostic(range, message, DiagnosticSeverity.Error);
            diagnostic.source = DIAGNOSTIC_SOURCE;
            newDiagnostics.push(diagnostic);
          }
        }
      }
      if (newDiagnostics.length > 0) {
        hasError = true;
        this.diagnostics.set(pomUri, newDiagnostics);
      }
    }
    return hasError;
  }

  public getIarsPerProject() {
    return this.iarsPerProject;
  }

  private async deployDependencies(allClassPathIars: string[]) {
    const uniqueIars = Array.from(new Set(allClassPathIars));
    await IvyEngineManager.instance.deployIarProjects(uniqueIars);
    await IvyDiagnostics.instance.refresh();
  }

  dispose() {
    this.classpathListener?.dispose();
    this.projectsImportListener?.dispose();
  }

  static get instance() {
    if (JavaClassPathReader._instance) {
      return JavaClassPathReader._instance;
    }
    throw new Error('JavaClassPathReader has not been initialized');
  }
}
