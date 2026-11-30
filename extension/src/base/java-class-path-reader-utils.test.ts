import { expect, test } from 'vitest';
import type { ProjectBean } from '../engine/api/generated/client';
import { findDirectDependencyOrigins, findVersionConflicts, parseIars } from './java-class-path-reader-utils';

const createProject = (
  id: string,
  projectDirectory: string,
  isIar: boolean,
  groupId: string,
  artifactId: string,
  dependencyIds: string[]
): ProjectBean => ({
  artifactId,
  defaultNamespace: '',
  dependencies: dependencyIds.map(dependencyId => ({ id: dependencyId, name: dependencyId, project: '' })),
  errorMessage: '',
  groupId,
  id: { id, isIar, name: id, project: projectDirectory },
  projectDirectory,
  version: '1.0'
});

test('parses IAR artifact paths and normalizes path separators', () => {
  expect(parseIars([String.raw`C:\maven\com\example\iar-b\100\iar-b-100.iar`])).toEqual(
    new Map([['C:/maven/com/example/iar-b', '100']])
  );
});

test('collects only artifacts available in multiple versions', () => {
  const iarsPerProject = new Map([
    ['/workspace/p1', parseIars(['/maven/com/example/iar-a/100/iar-a-100.iar', '/maven/com/example/iar-b/100/iar-b-100.iar'])],
    ['/workspace/p2', parseIars(['/maven/com/example/iar-b/200/iar-b-200.iar'])]
  ]);

  expect(findVersionConflicts(iarsPerProject)).toEqual(new Map([['/maven/com/example/iar-b', ['100', '200']]]));
});

test('maps transitive and direct IAR paths to their direct dependency origins', () => {
  const projectsById = new Map(
    [
      createProject('p1', '/workspace/p1', false, '', '', ['iar-a']),
      createProject('p2', '/workspace/p2', false, '', '', ['iar-b']),
      createProject('iar-a', '/repository/iar-a.iar', true, 'com.example', 'iar-a', ['iar-b']),
      createProject('iar-b', '/repository/iar-b.iar', true, 'com.example', 'iar-b', [])
    ].map(project => [project.id.id, project])
  );

  expect(
    findDirectDependencyOrigins('/workspace/p1', ['/maven/com/example/iar-b'], projectsById)
  ).toEqual(new Map([['/maven/com/example/iar-b', ['iar-a']]]));
  expect(
    findDirectDependencyOrigins('/workspace/p2', ['/maven/com/example/iar-b'], projectsById)
  ).toEqual(new Map([['/maven/com/example/iar-b', ['iar-b']]]));
});
