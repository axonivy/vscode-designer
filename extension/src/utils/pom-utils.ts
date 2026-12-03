import { Element, type AnyNode } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import type { Uri } from 'vscode';
import { workspace } from 'vscode';

const childrenWithTag = (nodes: AnyNode[], name: string) =>
  nodes.filter((node): node is Element => node instanceof Element && node.name === name);

/**
 * Finds all artifact ID source offsets in project.dependencies and project.dependencyManagement.dependencies.
 * Returns offsets in source order, or an empty array if no dependency matches.
 */
export const containsDependencyArtifactId = async (pomUri: Uri, artifactId: string): Promise<number[]> => {
  const xml = (await workspace.openTextDocument(pomUri)).getText();
  const pom = parseDocument(xml, { xmlMode: true, withStartIndices: true });
  const offsets: number[] = [];
  for (const project of childrenWithTag(pom.children, 'project')) {
    const dependencyParents = [project, ...childrenWithTag(project.children, 'dependencyManagement')];
    for (const parent of dependencyParents) {
      for (const dependencies of childrenWithTag(parent.children, 'dependencies')) {
        for (const dependency of childrenWithTag(dependencies.children, 'dependency')) {
          for (const node of childrenWithTag(dependency.children, 'artifactId')) {
            if (DomUtils.textContent(node).trim() !== artifactId) {
              continue;
            }
            if (node.startIndex === null) {
              throw new Error('Matched artifactId without a source offset');
            }
            const contentStart = xml.indexOf('>', node.startIndex) + 1;
            const leadingWhitespace = xml.slice(contentStart).match(/^\s*/)?.[0].length ?? 0;
            offsets.push(contentStart + leadingWhitespace);
          }
        }
      }
    }
  }
  return offsets.sort((left, right) => left - right);
};
