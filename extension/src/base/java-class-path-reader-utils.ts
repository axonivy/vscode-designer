import path from 'path';
import type { ProjectBean } from '../engine/api/generated/client';

export type IarsPerProject = Map<string, Map<string, string>>;
export type VersionConflicts = Map<string, string[]>;
export type OriginArtifactIdsPerProject = Map<string, Map<string, string[]>>;

export const parseIars = (iarPaths: string[]) => {
  const result = new Map<string, string>();
  for (const iarPath of iarPaths) {
    const parts = iarPath.replaceAll('\\', '/').split('/');
    const version = parts.at(-2);
    if (version && parts.length > 3) {
      result.set(parts.slice(0, -2).join('/'), version);
    }
  }
  return result;
};

export const findVersionConflicts = (iarsPerProject: IarsPerProject): VersionConflicts => {
  const versionsPerArtifact = new Map<string, Set<string>>();
  for (const iars of iarsPerProject.values()) {
    for (const [artifactPath, version] of iars) {
      const versions = versionsPerArtifact.get(artifactPath) ?? new Set<string>();
      versions.add(version);
      versionsPerArtifact.set(artifactPath, versions);
    }
  }

  const conflicts = new Map<string, string[]>();
  for (const [artifactPath, versions] of versionsPerArtifact) {
    if (versions.size > 1) {
      conflicts.set(artifactPath, [...versions].sort());
    }
  }
  return conflicts;
};

export const findDirectDependencyOrigins = (
  projectDirectory: string,
  classpathIarPaths: Iterable<string>,
  projectsById: ReadonlyMap<string, ProjectBean>
) => {
  const originsByClasspathPath = new Map<string, string[]>();
  const paths = [...classpathIarPaths];
  const workspaceProject = [...projectsById.values()].find(
    project => !project.id.isIar && path.resolve(project.projectDirectory) === path.resolve(projectDirectory)
  );
  if (!workspaceProject) {
    paths.forEach(classpathPath => originsByClasspathPath.set(classpathPath, []));
    return originsByClasspathPath;
  }

  const originsByArtifactPath = new Map<string, Set<string>>();
  const addDependencyTree = (dependencyId: string, originArtifactId: string, visited: Set<string>) => {
    if (visited.has(dependencyId)) {
      return;
    }
    visited.add(dependencyId);
    const dependency = projectsById.get(dependencyId);
    if (!dependency?.id.isIar) {
      return;
    }
    const artifactPath = `${dependency.groupId.replaceAll('.', '/')}/${dependency.artifactId}`;
    const origins = originsByArtifactPath.get(artifactPath) ?? new Set<string>();
    origins.add(originArtifactId);
    originsByArtifactPath.set(artifactPath, origins);
    dependency.dependencies?.forEach(child => addDependencyTree(child.id, originArtifactId, visited));
  };

  for (const { id } of workspaceProject.dependencies ?? []) {
    const dependency = projectsById.get(id);
    if (dependency?.id.isIar) {
      addDependencyTree(id, dependency.artifactId, new Set());
    }
  }

  for (const classpathPath of paths) {
    const origins = [...originsByArtifactPath].find(([artifactPath]) => classpathPath.endsWith(artifactPath))?.[1];
    originsByClasspathPath.set(classpathPath, origins ? [...origins] : []);
  }
  return originsByClasspathPath;
};
