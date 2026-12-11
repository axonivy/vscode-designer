import { isTag, isText, type Element, type ParentNode } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import { Diagnostic, DiagnosticSeverity, FileSystemError, l10n, Range, Uri, workspace } from 'vscode';
import { TextDocument } from 'vscode-languageserver-textdocument';

export const POM_DIAGNOSTIC_SOURCE = 'Axon Ivy POM';

const child = (node: ParentNode, name: string) =>
  node.children.find((element): element is Element => isTag(element) && element.name.split(':').at(-1) === name);

export const readIvyParent = (xml: string) => {
  const project = child(parseDocument(xml, { xmlMode: true, withStartIndices: true, withEndIndices: true }), 'project');
  const parent = project && child(project, 'parent');
  if (!parent || !hasValue(parent, 'groupId', 'com.axonivy.ivy.api') || !hasValue(parent, 'artifactId', 'ivy-project-parent')) {
    return;
  }
  const nodes = child(parent, 'version')
    ?.children.filter(isText)
    .filter(node => node.data.trim());
  const text = nodes?.[0];
  if (nodes?.length !== 1 || !text || text.startIndex === null || text.endIndex === null) {
    return;
  }
  const raw = xml.slice(text.startIndex, text.endIndex + 1);
  return {
    version: text.data.trim(),
    startOffset: text.startIndex + raw.length - raw.trimStart().length,
    endOffset: text.startIndex + raw.trimEnd().length
  };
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

const hasValue = (parent: Element, name: string, value: string) => {
  const element = child(parent, name);
  return element && DomUtils.textContent(element).trim() === value;
};

const parseVersion = (version: string) => {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-m(\d+)|(-SNAPSHOT))?$/i.exec(version);
  if (!match) {
    return;
  }
  const [, major, minor, patch, milestone, snapshot] = match;
  const release = [Number(major), Number(minor), Number(patch)];
  // For the same release, milestones precede the final release, and snapshots require a nightly.
  const build = milestone !== undefined ? [0, Number(milestone)] : [snapshot ? 2 : 1];
  return { release, build, snapshot };
};

type EngineVersion = { label: string; order: number[] } | { snapshot: string };

export const resolveEngineVersion = async (
  selection: string | undefined,
  runningVersion: () => Promise<string | undefined>
): Promise<EngineVersion> => {
  const pinned = selection ? parseVersion(selection) : undefined;
  if (selection && pinned && !pinned.snapshot) {
    return { label: selection, order: [...pinned.release, ...pinned.build] };
  }
  // The engine API includes a numeric build revision but does not indicate the release channel.
  const running = await runningVersion();
  const label = running?.match(/^(\d+\.\d+\.\d+)\.\d+$/)?.[1];
  if (!label) {
    throw new Error(`Could not determine the running Ivy Engine version: ${running ?? 'no version returned'}.`);
  }
  if (selection && /^nightly-\d+$/.test(selection)) {
    return { snapshot: `${label}-SNAPSHOT` };
  }
  return { label, order: label.split('.').map(Number) };
};

const isParentVersionNewer = (parentVersion: string, engineOrder: number[]) => {
  const version = parseVersion(parentVersion);
  if (!version) {
    return false;
  }
  const order = [...version.release, ...version.build];
  const difference = engineOrder.findIndex((part, index) => part !== order[index]);
  const required = order[difference];
  const running = engineOrder[difference];
  return required !== undefined && running !== undefined && required > running;
};

export const parentVersionMessage = (parentVersion: string, engine: EngineVersion) => {
  if ('snapshot' in engine) {
    if (parentVersion !== engine.snapshot) {
      return l10n.t(
        'The project is using a Nightly Ivy Engine ({0}), but the ivy-project-parent version is {1}. Update the parent version to {0} to match the running Engine.',
        engine.snapshot,
        parentVersion
      );
    }
  } else if (isParentVersionNewer(parentVersion, engine.order)) {
    return l10n.t(
      'This project uses Ivy {0}, which is newer than the running Ivy Engine ({1}). Update the VS Code extension, use a newer Ivy Engine, or downgrade the ivy-project-parent version.',
      parentVersion,
      engine.label
    );
  }
};

export const validateProjectPoms = async (
  projects: string[],
  selection: string | undefined,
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
