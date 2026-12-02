import fs from 'fs';
import type { CodeActionContext, CodeActionProvider, DiagnosticCollection, ExtensionContext, Selection, TextDocument } from 'vscode';
import { CodeAction, CodeActionKind, Diagnostic, DiagnosticSeverity, EventEmitter, Range, Uri, l10n, languages, workspace } from 'vscode';
import { executeCommand } from '../base/commands';
import { initialJavaCompileStatus, runJavaServerModeSwitch } from '../base/java-extension-api';
import { IvyProjectManager } from '../project-explorer/ivy-project-manager';
import { containsDependencyArtifactId } from '../utils/pom-utils';
import type { ProjectBean } from './api/generated/client';
import { IvyEngineManager } from './engine-manager';

const DIAGNOSTIC_SOURCE = 'Axon Ivy';
const RUNNABLE_CONVERSION_PREFIX = 'Project exists and ready to use, but is outdated.';
const CONVERSION_PREFIXES = [
  'Project is too old and needs to be converted in VS Code.',
  'Project is outdated and needs to be converted.',
  RUNNABLE_CONVERSION_PREFIX
];

export const IVY_PROJECT_FILE = '.ivyproject';
const POM_FILE = 'pom.xml';
export class IvyDiagnostics {
  private static _instance: IvyDiagnostics;
  private readonly _onDidRefresh = new EventEmitter<void>();
  private readonly diagnostics: DiagnosticCollection;
  readonly onDidRefresh = this._onDidRefresh.event;

  private constructor(context: ExtensionContext) {
    this.diagnostics = languages.createDiagnosticCollection(DIAGNOSTIC_SOURCE);
    const codeActionProvider = languages.registerCodeActionsProvider(
      { pattern: `**/{${POM_FILE},${IVY_PROJECT_FILE}}` },
      new ConvertProjectQuickFix(),
      {
        providedCodeActionKinds: [CodeActionKind.QuickFix]
      }
    );
    context.subscriptions.push(this.diagnostics, codeActionProvider, this._onDidRefresh);
  }

  static init(context: ExtensionContext) {
    if (!IvyDiagnostics._instance) {
      IvyDiagnostics._instance = new IvyDiagnostics(context);
    }
    return IvyDiagnostics._instance;
  }

  public async refresh(refreshProjectStatuses = false) {
    this.diagnostics.clear();
    if (refreshProjectStatuses) {
      await IvyEngineManager.instance.refreshProjectStatuses();
    }
    const projects = await IvyEngineManager.instance.projects(true);
    projects
      ?.filter(p => p && p.errorMessage)
      .filter(p => !p.id.isIar || !p.errorMessage.startsWith(RUNNABLE_CONVERSION_PREFIX))
      .forEach(project => {
        if (project.id.isIar) {
          this.handleIarDiagnostic(project, projects);
        } else {
          this.handleProjectDiagnostic(project);
        }
      });
    this._onDidRefresh.fire();
    if (!(await this.hasFatalError())) {
      await runJavaServerModeSwitch();
      await initialJavaCompileStatus();
      await IvyEngineManager.instance.postCompileStart();
    }
    await executeCommand('setContext', 'ivy:hasProjectsToConvert', this.projectFileUrisToBeConverted().length > 0);
  }

  public async hasFatalError() {
    for (const [, diagnostics] of this.diagnostics) {
      if (diagnostics.some(diagnostic => diagnostic.severity === DiagnosticSeverity.Error)) {
        return true;
      }
    }
    return IvyProjectManager.instance.hasErrors();
  }

  private async handleIarDiagnostic(iar: ProjectBean, projects: ProjectBean[]) {
    projects
      .filter(p => p.id.isIar === false)
      .filter(p => p.dependencies.find(d => d.id === iar.id.id))
      .forEach(async p => {
        const projectUri = Uri.file(p.projectDirectory);
        const uri = Uri.joinPath(projectUri, POM_FILE);
        const error = isConversionMessage(iar.errorMessage)
          ? l10n.t(
              'Project is outdated and needs to be converted. Update to a newer compatible version or import the project to VS Code to convert the project.'
            )
          : iar.errorMessage;
        const message = l10n.t("Dependency '{0}' has error: {1}", iar.artifactId, error);
        const ranges = await artifactIdRangesInPom(uri, iar.artifactId);
        const diagnostics = ranges.map(range => {
          const diagnostic = new Diagnostic(range, message, DiagnosticSeverity.Error);
          diagnostic.source = DIAGNOSTIC_SOURCE;
          return diagnostic;
        });
        this.diagnostics.set(uri, [...(this.diagnostics.get(uri) ?? []), ...diagnostics]);
      });
  }

  private async handleProjectDiagnostic(project: ProjectBean) {
    const projectUri = Uri.file(project.projectDirectory);
    let uri = Uri.joinPath(projectUri, IVY_PROJECT_FILE);
    if (!fs.existsSync(uri.fsPath)) {
      uri = Uri.joinPath(projectUri, POM_FILE);
    }
    const severity = project.errorMessage.startsWith(RUNNABLE_CONVERSION_PREFIX) ? DiagnosticSeverity.Warning : DiagnosticSeverity.Error;
    const diagnostic = new Diagnostic(new Range(1, 0, 1, 0), project.errorMessage, severity);
    diagnostic.source = DIAGNOSTIC_SOURCE;
    this.diagnostics.set(uri, [diagnostic]);
  }

  public projectFileUrisToBeConverted() {
    const projectFileUris: Uri[] = [];
    this.diagnostics.forEach((uri, diagnostics) => {
      if (diagnostics.find(isConversionDiagnostic)) {
        projectFileUris.push(uri);
      }
    });
    return projectFileUris;
  }

  static get instance() {
    if (IvyDiagnostics._instance) {
      return IvyDiagnostics._instance;
    }
    throw new Error('IvyDiagnostics has not been initialized');
  }
}

export class ConvertProjectQuickFix implements CodeActionProvider {
  provideCodeActions(document: TextDocument, range: Range | Selection, context: CodeActionContext) {
    const firstDiagnostic = context.diagnostics[0];
    if (firstDiagnostic === undefined || context.diagnostics.length > 1) {
      return [];
    }
    if (!isConversionDiagnostic(firstDiagnostic)) {
      return [];
    }
    const title = l10n.t('Axon Ivy: Convert Project');
    const action = new CodeAction(title, CodeActionKind.QuickFix);
    action.isPreferred = true;
    action.command = {
      command: 'ivyProjects.convertProject',
      title,
      arguments: [document.uri]
    };
    return [action];
  }
}

const isConversionDiagnostic = (diagnostic: Diagnostic) =>
  diagnostic.source === DIAGNOSTIC_SOURCE && isConversionMessage(diagnostic.message);

const isConversionMessage = (message: string) => CONVERSION_PREFIXES.some(prefix => message.startsWith(prefix));

export const artifactIdRangesInPom = async (uri: Uri, artifactId: string) => {
  const defaultRange = new Range(1, 0, 1, 0);
  try {
    const offsets = await containsDependencyArtifactId(uri, artifactId);
    if (offsets.length === 0) {
      return [defaultRange];
    }
    const doc = await workspace.openTextDocument(uri);
    return offsets.map(offset => {
      const start = doc.positionAt(offset);
      return new Range(start.line, start.character, start.line, start.character + artifactId.length);
    });
  } catch {
    return [defaultRange];
  }
};
