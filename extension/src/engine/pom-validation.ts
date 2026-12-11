import { isTag, isText, type Element, type ParentNode } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import { Diagnostic, DiagnosticSeverity, FileSystemError, l10n, Range, Uri, workspace } from 'vscode';
import { TextDocument } from 'vscode-languageserver-textdocument';

export const POM_DIAGNOSTIC_SOURCE = 'Axon Ivy POM';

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

// For the same release, milestones precede the final release, and snapshots require a nightly.
const buildRank = { milestone: 0, release: 1, snapshot: 2 } as const;

const parseVersion = (version: string) => {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-m(\d+)|(-SNAPSHOT))?$/i.exec(version);
  if (!match) {
    return;
  }
  const [, major, minor, patch, milestone, snapshot] = match;
  const isSnapshot = snapshot !== undefined;
  const buildParts =
    milestone !== undefined ? [buildRank.milestone, Number(milestone)] : [isSnapshot ? buildRank.snapshot : buildRank.release];
  return { comparableParts: [Number(major), Number(minor), Number(patch), ...buildParts], isSnapshot };
};

export type EngineSelection = { version?: string; configured: boolean };
type EngineVersion =
  | { kind: 'compare'; label: string; comparableParts: number[]; configured: boolean }
  | { kind: 'nightly'; expectedSnapshot: string };

export const resolveEngineVersion = async (
  { version, configured }: EngineSelection,
  runningVersion: () => Promise<string | undefined>
): Promise<EngineVersion> => {
  const pinned = version ? parseVersion(version) : undefined;
  // Only releases and milestones can be pinned by version number.
  if (version && pinned && !pinned.isSnapshot) {
    return { kind: 'compare', label: version, comparableParts: pinned.comparableParts, configured };
  }
  // The engine API includes a numeric build revision but does not indicate the release channel.
  const running = await runningVersion();
  const label = running?.match(/^(\d+\.\d+\.\d+)\.\d+$/)?.[1];
  if (!label) {
    throw new Error(`Could not determine the running Ivy Engine version: ${running ?? 'no version returned'}.`);
  }
  if (version && /^nightly-\d+$/.test(version)) {
    return { kind: 'nightly', expectedSnapshot: `${label}-SNAPSHOT` };
  }
  return { kind: 'compare', label, comparableParts: label.split('.').map(Number), configured };
};

const isParentVersionNewer = (parentVersion: string, engineParts: number[]) => {
  const parent = parseVersion(parentVersion);
  if (!parent) {
    return false;
  }
  // If the channel is unknown, the Engine only provides major, minor, and patch for the comparison.
  for (const [index, enginePart] of engineParts.entries()) {
    const parentPart = parent.comparableParts[index];
    if (parentPart !== enginePart) {
      return parentPart !== undefined && parentPart > enginePart;
    }
  }
  return false;
};

export const parentVersionMessage = (parentVersion: string, engine: EngineVersion): string | undefined => {
  if (engine.kind === 'nightly') {
    if (parentVersion === engine.expectedSnapshot) {
      return undefined;
    }
    return l10n.t(
      'The project is using a Nightly Ivy Engine ({0}), but the ivy-project-parent version is {1}. Update the parent version to {0} to match the running Engine.',
      engine.expectedSnapshot,
      parentVersion
    );
  }
  if (!isParentVersionNewer(parentVersion, engine.comparableParts)) {
    return undefined;
  }
  if (engine.configured) {
    return l10n.t(
      'This project uses Ivy {0}, which is newer than the running Ivy Engine ({1}). Upgrade the configured Ivy Engine to {0} or a newer compatible version.',
      parentVersion,
      engine.label
    );
  }
  return l10n.t(
    'This project uses Ivy {0}, which is newer than the running Ivy Engine ({1}). Update the VS Code extension, use a newer Ivy Engine, or downgrade the ivy-project-parent version.',
    parentVersion,
    engine.label
  );
};

export const validateProjectPoms = async (
  projects: string[],
  selection: EngineSelection,
  runningVersion: () => Promise<string | undefined>
) => {
  const parents = (await Promise.all(projects.map(path => readProjectPom(Uri.joinPath(Uri.file(path), 'pom.xml'))))).filter(
    parent => parent !== undefined
  );
  const diagnostics: [Uri, Diagnostic[]][] = [];
  if (!parents.length) {
    return diagnostics;
  }
  const engine = await resolveEngineVersion(selection, runningVersion);
  for (const parent of parents) {
    const message = parentVersionMessage(parent.version, engine);
    if (!message) {
      continue;
    }
    const diagnostic = new Diagnostic(parent.range, message, DiagnosticSeverity.Warning);
    diagnostic.source = POM_DIAGNOSTIC_SOURCE;
    diagnostics.push([parent.uri, [diagnostic]]);
  }
  return diagnostics;
};
