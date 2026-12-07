/// <reference types="node" />

import { readFile, writeFile } from 'node:fs/promises';

const packageJsonPath = new URL('../extension/package.json', import.meta.url);
const packageJson = JSON.parse(await readFile(packageJsonPath, 'utf8'));

const milestone = process.env.MILESTONE;
if (milestone && (!/^\d+$/.test(milestone) || Number(milestone) <= 0)) {
  throw new Error(`Invalid MILESTONE '${milestone}'. It must be a positive integer.`);
}

if (!milestone) {
  delete packageJson.milestone;
} else {
  packageJson.milestone = milestone;
}

await writeFile(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
