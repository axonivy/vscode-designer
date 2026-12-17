import { isTag, isText, type Element, type ParentNode } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import {
  CodeAction,
  CodeActionKind,
  Diagnostic,
  DiagnosticSeverity,
  FileSystemError,
  l10n,
  languages,
  Range,
  Uri,
  workspace,
  WorkspaceEdit,
  type CodeActionContext,
  type CodeActionProvider,
  type ExtensionContext,
  type LogOutputChannel,
  type Selection,
  type TextDocument as VSCodeTextDocument
} from 'vscode';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { IvyProjectManager } from '../project-explorer/ivy-project-manager';
import type { EngineVersion } from './api/generated/client';
import { IvyEngineManager } from './engine-manager';

const POM_DIAGNOSTIC_SOURCE = 'Axon Ivy POM';
const POM_FILE = 'pom.xml';
const POM_GLOB = `**/${POM_FILE}`;

export class PomValidation {
  private readonly diagnostics = languages.createDiagnosticCollection(POM_DIAGNOSTIC_SOURCE);
  private pending = Promise.resolve();
  private runningEngineInfo?: EngineVersion;

  static register(context: ExtensionContext, outputChannel: LogOutputChannel) {
    new PomValidation(context, outputChannel);
  }

  private constructor(
    context: ExtensionContext,
    private readonly outputChannel: LogOutputChannel
  ) {
    const watcher = workspace.createFileSystemWatcher(POM_GLOB);
    const onPomChange = (uri: Uri) => this.enqueue(uri);
    const codeActionProvider = languages.registerCodeActionsProvider(
      { pattern: POM_GLOB },
      new PomValidationCodeActionProvider(context.extension.id, () => this.getRunningEngineInfo()),
      { providedCodeActionKinds: [CodeActionKind.QuickFix] }
    );
    context.subscriptions.push(
      this.diagnostics,
      watcher,
      watcher.onDidCreate(onPomChange),
      watcher.onDidChange(onPomChange),
      watcher.onDidDelete(onPomChange),
      codeActionProvider,
      // The project manager also refreshes this list when workspace folders change.
      IvyProjectManager.instance.onDidChangeProjects(() => this.enqueue())
    );
    this.enqueue();
  }

  private async getRunningEngineInfo() {
    if (this.runningEngineInfo) {
      return this.runningEngineInfo;
    }
    this.runningEngineInfo = await IvyEngineManager.instance.getEngineVersionInfo();
    return this.runningEngineInfo;
  }

  private enqueue(changedPom?: Uri) {
    this.pending = this.pending
      .then(async () => {
        const projects = await IvyProjectManager.instance.getIvyProjects();
        if (changedPom && !projects.some(path => Uri.joinPath(Uri.file(path), POM_FILE).fsPath === changedPom.fsPath)) {
          this.diagnostics.delete(changedPom);
          return;
        }
        const poms = changedPom ? [changedPom] : projects.map(path => Uri.joinPath(Uri.file(path), POM_FILE));
        const diagnostics = await validateProjectPoms(poms, () => this.getRunningEngineInfo());
        if (changedPom) {
          this.diagnostics.delete(changedPom);
        } else {
          this.diagnostics.clear();
        }
        this.diagnostics.set(diagnostics);
        for (const [uri, warnings] of diagnostics) {
          for (const warning of warnings) {
            this.outputChannel.warn(`${POM_DIAGNOSTIC_SOURCE}: ${uri.fsPath}: ${warning.message}`);
          }
        }
      })
      .catch(error => {
        this.outputChannel.error(`${POM_DIAGNOSTIC_SOURCE} validation failed: ${error instanceof Error ? error.message : String(error)}`);
      });
  }
}

const ENGINE_SETTINGS_QUERY = ['@id:axonivy.engine.runByExtension', '@id:axonivy.engine.version', '@id:axonivy.engine.url'].join(' ');

class PomValidationCodeActionProvider implements CodeActionProvider {
  constructor(
    private readonly extensionId: string,
    private readonly getRunningEngineInfo: () => Promise<EngineVersion | undefined>
  ) {}

  async provideCodeActions(document: VSCodeTextDocument, _range: Range | Selection, context: CodeActionContext) {
    const diagnostic = context.diagnostics.find(item => item.source === POM_DIAGNOSTIC_SOURCE);
    if (!diagnostic) {
      return [];
    }
    const parent = readIvyParent(document.getText());
    if (!parent) {
      return [];
    }

    const openExtensionTitle = l10n.t('Open Axon Ivy VS Code extension');
    const openExtension = new CodeAction(openExtensionTitle, CodeActionKind.QuickFix);
    openExtension.diagnostics = [diagnostic];
    openExtension.command = {
      command: 'extension.open',
      title: openExtensionTitle,
      arguments: [this.extensionId]
    };

    const openSettingsTitle = l10n.t('Open Engine settings');
    const openSettings = new CodeAction(openSettingsTitle, CodeActionKind.QuickFix);
    openSettings.diagnostics = [diagnostic];
    openSettings.command = {
      command: 'workbench.action.openSettings',
      title: openSettingsTitle,
      arguments: [ENGINE_SETTINGS_QUERY]
    };

    const quickFixes = [openExtension, openSettings];
    const targetVersion = parentVersionForEngine(await this.getRunningEngineInfo());
    if (!targetVersion) {
      return quickFixes;
    }

    const setVersionTitle = l10n.t('Set ivy-project-parent version to {0}', targetVersion);
    const setVersion = new CodeAction(setVersionTitle, CodeActionKind.QuickFix);
    setVersion.diagnostics = [diagnostic];
    setVersion.isPreferred = true;
    const edit = new WorkspaceEdit();
    edit.replace(document.uri, new Range(document.positionAt(parent.startOffset), document.positionAt(parent.endOffset)), targetVersion);
    setVersion.edit = edit;
    quickFixes.push(setVersion);
    return quickFixes;
  }
}

const findChild = (node: ParentNode, name: string) =>
  node.children.find((element): element is Element => isTag(element) && element.name.split(':').at(-1) === name);

const hasValue = (parent: Element, name: string, value: string) => {
  const element = findChild(parent, name);
  return element && DomUtils.textContent(element).trim() === value;
};

export const readIvyParent = (xml: string) => {
  const project = findChild(parseDocument(xml, { xmlMode: true, withStartIndices: true, withEndIndices: true }), 'project');
  const parent = project && findChild(project, 'parent');
  if (!parent || !hasValue(parent, 'groupId', 'com.axonivy.ivy.api') || !hasValue(parent, 'artifactId', 'ivy-project-parent')) {
    return;
  }
  const [text, extraText] =
    findChild(parent, 'version')
      ?.children.filter(isText)
      .filter(node => node.data.trim()) ?? [];
  if (!text || extraText || text.startIndex === null || text.endIndex === null) {
    return;
  }

  // The parser's end index is inclusive. Use the raw XML for offsets because entities may have been decoded.
  const rawText = xml.slice(text.startIndex, text.endIndex + 1);
  const rawValue = rawText.trim();
  const startOffset = text.startIndex + rawText.indexOf(rawValue);
  return { version: text.data.trim(), startOffset, endOffset: startOffset + rawValue.length };
};

const readProjectPom = async (uri: Uri) => {
  let xml: string;
  try {
    xml = new TextDecoder().decode(await workspace.fs.readFile(uri));
  } catch (error) {
    if (error instanceof FileSystemError && error.code === 'FileNotFound') {
      return;
    }
    throw error;
  }
  const parent = readIvyParent(xml);
  if (!parent) {
    return;
  }
  const document = TextDocument.create(uri.toString(), 'xml', 0, xml);
  const start = document.positionAt(parent.startOffset);
  const end = document.positionAt(parent.endOffset);
  return { uri, version: parent.version, range: new Range(start.line, start.character, end.line, end.character) };
};

// For the same base version, milestones precede the final release, and snapshots sort after it.
const buildRank = { milestone: 0, release: 1, snapshot: 2 } as const;

const parseVersion = (version: string) => {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-m(\d+)|(-SNAPSHOT))?$/i.exec(version);
  if (!match) {
    return;
  }
  const [, major, minor, patch, milestone, snapshot] = match;
  const buildParts =
    milestone !== undefined ? [buildRank.milestone, Number(milestone)] : [snapshot ? buildRank.snapshot : buildRank.release];
  return [Number(major), Number(minor), Number(patch), ...buildParts];
};

export const parentVersionForEngine = (engine?: EngineVersion) => {
  const version = engine?.version?.match(/^(\d+\.\d+\.\d+)\.\d+$/)?.[1];
  if (!version) {
    return;
  }
  if (engine.buildType === 'dev') {
    return `${version}-SNAPSHOT`;
  }
  return version;
};

const isParentVersionNewer = (parentVersion: string, engineParts: number[]) => {
  const parent = parseVersion(parentVersion);
  if (!parent) {
    return false;
  }
  // Compare only the version parts available from the Engine.
  for (const [index, enginePart] of engineParts.entries()) {
    const parentPart = parent[index];
    if (parentPart !== enginePart) {
      return parentPart !== undefined && parentPart > enginePart;
    }
  }
  return false;
};

export const parentVersionMessage = (parentVersion: string, engine?: EngineVersion): string | undefined => {
  const runningVersion = engine?.version;
  const expectedParentVersion = parentVersionForEngine(engine);
  const version = expectedParentVersion?.match(/^(\d+\.\d+\.\d+)/)?.[1];
  if (!runningVersion || !expectedParentVersion || !version) {
    throw new Error(`Could not determine the running Ivy Engine version: ${runningVersion ?? 'no version returned'}.`);
  }

  const engineParts = version.split('.').map(Number);
  if (engine?.buildType === 'dev') {
    const expectedSnapshot = expectedParentVersion;
    if (parentVersion === expectedSnapshot) {
      return undefined;
    }
    return isParentVersionNewer(parentVersion, [...engineParts, buildRank.snapshot])
      ? l10n.t(
          'The Designer is using a Nightly Ivy Engine ({0}), but the ivy-project-parent version is {1}, which is newer. Update the Designer extension, use a newer Ivy Engine, or downgrade the ivy-project-parent version.',
          version,
          parentVersion
        )
      : l10n.t(
          'The Designer is using a Nightly Ivy Engine ({0}), but the ivy-project-parent version is {1}. Set the parent version to {2} to match, or use a compatible release Engine, for example by switching to a release version of the Designer extension.',
          version,
          parentVersion,
          expectedSnapshot
        );
  }

  if (engine?.buildType === 'milestone') {
    // The REST version does not include the milestone number, so compare only the milestone stage.
    engineParts.push(buildRank.milestone);
  } else if (engine?.buildType === 'official') {
    engineParts.push(buildRank.release);
  }
  if (!isParentVersionNewer(parentVersion, engineParts)) {
    return undefined;
  }
  return l10n.t(
    'This project uses Ivy {0}, which is newer than the running Ivy Engine ({1}). Update the VS Code extension, use a newer Ivy Engine, or downgrade the ivy-project-parent version.',
    parentVersion,
    version
  );
};

const validateProjectPoms = async (poms: Uri[], getRunningEngineInfo: () => Promise<EngineVersion | undefined>) => {
  const parents = (await Promise.all(poms.map(readProjectPom))).filter(parent => parent !== undefined);
  const runningEngine = parents.length ? await getRunningEngineInfo() : undefined;
  const diagnostics: [Uri, Diagnostic[]][] = [];
  for (const parent of parents) {
    const message = parentVersionMessage(parent.version, runningEngine);
    if (!message) {
      continue;
    }
    const diagnostic = new Diagnostic(parent.range, message, DiagnosticSeverity.Warning);
    diagnostic.source = POM_DIAGNOSTIC_SOURCE;
    diagnostics.push([parent.uri, [diagnostic]]);
  }
  return diagnostics;
};
