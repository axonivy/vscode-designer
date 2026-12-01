import { XMLParser } from 'fast-xml-parser';
import type { Uri } from 'vscode';
import { workspace } from 'vscode';

const findDependenciesSection = (xml: string, searchStart = 0) => {
  const dependenciesTag = /<dependencies\b[^>]*>/.exec(xml.slice(searchStart));
  if (!dependenciesTag) {
    return;
  }
  const start = searchStart + dependenciesTag.index + dependenciesTag[0].length;
  const end = xml.indexOf('</dependencies>', start);
  return end === -1 ? undefined : { content: xml.slice(start, end), start };
};

const findArtifactIdOffset = (dependenciesXml: string, sectionStart: number, artifactId: string) => {
  const dependencyTag = /<dependency\b[^>]*>([\s\S]*?)<\/dependency>/g;
  let dependencyMatch: RegExpExecArray | null;
  while ((dependencyMatch = dependencyTag.exec(dependenciesXml))) {
    const dependencyXml = dependencyMatch[1];
    if (dependencyXml === undefined) {
      continue;
    }

    const artifactIdMatch = /<artifactId\b[^>]*>(\s*)([^<]*?)(\s*)<\/artifactId>/.exec(dependencyXml);
    if (!artifactIdMatch || artifactIdMatch[2] !== artifactId) {
      continue;
    }
    if (dependencyMatch.index === undefined) {
      throw new Error('Matched dependency without a source offset');
    }

    const leadingWhitespace = artifactIdMatch[1] ?? '';
    const dependencyContentOffset = dependencyMatch[0].indexOf('>') + 1;
    const artifactIdOffset = artifactIdMatch.index + artifactIdMatch[0].indexOf('>') + 1 + leadingWhitespace.length;
    return sectionStart + dependencyMatch.index + dependencyContentOffset + artifactIdOffset;
  }
  return -1;
};

/**
 * Finds the source offset of an artifact ID in a POM's dependencies, checking project dependencies
 * before dependency management. Returns -1 if the artifact ID is not found.
 */
export const containsDependencyArtifactId = async (pomUri: Uri, artifactId: string): Promise<number> => {
  const xml = (await workspace.openTextDocument(pomUri)).getText();
  const pom = new XMLParser({ parseTagValue: false }).parse(xml);

  const dependencyNodes = [pom.project?.dependencies?.dependency, pom.project?.dependencyManagement?.dependencies?.dependency].flatMap(
    dependencyNode => (dependencyNode ? (Array.isArray(dependencyNode) ? dependencyNode : [dependencyNode]) : [])
  );
  const matchingDependency = dependencyNodes.find((dependency: { artifactId?: string }) => dependency.artifactId === artifactId);
  if (!matchingDependency) {
    return -1;
  }

  const xmlWithoutComments = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, section => section.replace(/[^\r\n]/g, ' '));
  const dependencyManagement = /<dependencyManagement\b[^>]*>([\s\S]*?)<\/dependencyManagement>/.exec(xmlWithoutComments);
  const projectDependenciesSearchStart = dependencyManagement ? dependencyManagement.index + dependencyManagement[0].length : 0;
  const projectDependencies = findDependenciesSection(xmlWithoutComments, projectDependenciesSearchStart);
  if (projectDependencies) {
    const offset = findArtifactIdOffset(projectDependencies.content, projectDependencies.start, artifactId);
    if (offset !== -1) {
      return offset;
    }
  }

  if (dependencyManagement) {
    const managementContentStart = dependencyManagement.index + dependencyManagement[0].indexOf('>') + 1;
    const managementDependencies = findDependenciesSection(dependencyManagement[1] ?? '');
    if (managementDependencies) {
      const offset = findArtifactIdOffset(
        managementDependencies.content,
        managementContentStart + managementDependencies.start,
        artifactId
      );
      if (offset !== -1) {
        return offset;
      }
    }
  }

  return -1;
};
