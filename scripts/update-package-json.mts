/// <reference types="node" />

import { readFile, writeFile } from 'node:fs/promises';

const packageJsonPath = new URL('../extension/package.json', import.meta.url);
const packageJson = JSON.parse(await readFile(packageJsonPath, 'utf8'));

const milestone = process.env.MILESTONE;
if (milestone && (!/^\d+$/.test(milestone) || Number(milestone) <= 0)) {
  throw new Error(`Invalid MILESTONE '${milestone}'. It must be a positive integer.`);
}

const finalRelease = process.env.FINAL_RELEASE;
if (finalRelease && finalRelease !== 'true' && finalRelease !== 'false') {
  throw new Error(`Invalid FINAL_RELEASE '${finalRelease}'. It must be 'true' or 'false'.`);
}

if (milestone) {
  packageJson.milestone = milestone;
} else {
  delete packageJson.milestone;
}

if (finalRelease === 'true') {
  packageJson.finalRelease = true;
} else {
  delete packageJson.finalRelease;
}

await writeFile(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
