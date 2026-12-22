import type { ExtensionVersion } from '../version/extension-version';

export const defaultEngineVersion = (version: ExtensionVersion) => {
  if (version.isFinalRelease || version.isMilestone) {
    return exactEngineVersion(version);
  }
  return nightlyEngineVersion();
};

export const exactEngineVersion = (version: ExtensionVersion) => {
  const release = `${version.major}.${version.minor}.${version.patch}`;
  if (version.isMilestone) {
    return `${release}-m${version.milestone}`;
  }
  return release;
};

const nightlyEngineVersion = () => 'nightly';
