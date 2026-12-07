import type { ExtensionVersion } from '../version/extension-version';

export const defaultReleaseTrain = (version: ExtensionVersion) => {
  if (version.isFinalRelease || version.isMilestone) {
    return exactReleaseTrain(version);
  }
  return nightlyTrain(version.major);
};

export const exactReleaseTrain = (version: ExtensionVersion) => {
  const release = `${version.major}.${version.minor}.${version.patch}`;
  if (version.isMilestone) {
    return `${release}-m${version.milestone}`;
  }
  return release;
};

const nightlyTrain = (major: number) => `nightly-${major}`;
