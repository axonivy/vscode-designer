/// <reference types="node" />

import { readFile, writeFile } from 'node:fs/promises';

const packageJsonPath = new URL('../extension/package.json', import.meta.url);
const packageJson = JSON.parse(await readFile(packageJsonPath, 'utf8'));

const milestone = process.env.MILESTONE;
if (milestone && (!/^\d+$/.test(milestone) || Number(milestone) <= 0)) {
  throw new Error(`Invalid MILESTONE '${milestone}'. It must be a positive integer.`);
}

const preview = process.env.PREVIEW;
if (preview && preview !== 'true' && preview !== 'false') {
  throw new Error(`Invalid PREVIEW '${preview}'. It must be 'true' or 'false'.`);
}

if (!milestone) {
  delete packageJson.milestone;
} else {
  packageJson.milestone = milestone;
}

if (!preview) {
  packageJson.preview = true;
} else {
  packageJson.preview = preview === 'true';
}

await writeFile(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
