import { l10n, type ExtensionContext } from 'vscode';

export type ExtensionVersion = {
  raw: string;
  major: number;
  minor: number;
  patch: number;
  isFinalRelease: boolean;
  isMilestone: boolean;
  milestone: number;
};
export let extensionVersion: ExtensionVersion;

export const resolveExtensionVersion = (context: ExtensionContext) => {
  const rawVersion = context.extension.packageJSON.version;
  const isFinalRelease = context.extension.packageJSON.finalRelease === true;
  const milestonePackageJson = context.extension.packageJSON.milestone;
  extensionVersion = {
    raw: rawVersion,
    isFinalRelease,
    ...parseMilestone(milestonePackageJson),
    ...toVersion(rawVersion)
  };
};

export const extensionVersionDisplayString = (): string => {
  const releaseTrain = extensionVersion.major % 2 === 0 ? l10n.t('LTS') : l10n.t('LE');
  let kind;
  if (extensionVersion.isFinalRelease) {
    kind = releaseTrain;
  } else if (extensionVersion.isMilestone) {
    kind = l10n.t('{0} - Milestone {1}', releaseTrain, extensionVersion.milestone);
  } else {
    kind = l10n.t('{0} - Pre-Release', releaseTrain);
  }
  return `${extensionVersion.major}.${extensionVersion.minor}.${extensionVersion.patch} (${extensionVersion.raw} - ${kind})`;
};

export const toVersion = (rawVersion: string) => {
  const splittedVersion = rawVersion.split('.');
  if (splittedVersion.length < 3) {
    throw new Error(`Invalid version ${rawVersion}`);
  }
  const compactVersion = (splittedVersion[0]?.length ?? 0) > 2;
  return compactVersion
    ? {
        major: versionNumberToInt(rawVersion, splittedVersion[0]?.slice(0, 2)),
        minor: versionNumberToInt(rawVersion, splittedVersion[0]?.slice(2)),
        patch: versionNumberToInt(rawVersion, splittedVersion[1])
      }
    : {
        major: versionNumberToInt(rawVersion, splittedVersion[0]),
        minor: versionNumberToInt(rawVersion, splittedVersion[1]),
        patch: versionNumberToInt(rawVersion, splittedVersion[2])
      };
};

const versionNumberToInt = (rawVersion: string, value?: string) => {
  const int = Number(value ?? '');
  if (isNaN(int)) {
    throw new Error(`Invalid version part ${value} in version ${rawVersion}`);
  }
  return int;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const parseMilestone = (milestonePackageJson: any) => {
  if (milestonePackageJson == undefined) {
    return { isMilestone: false, milestone: 0 };
  }
  if (typeof milestonePackageJson !== 'string') {
    throw new Error(`Invalid milestone ${milestonePackageJson}. Must be a string`);
  }
  const milestone = milestonePackageJson.trim();
  if (milestone === '') {
    return { isMilestone: false, milestone: 0 };
  }
  const int = Number(milestone);
  if (isNaN(int) || int <= 0) {
    throw new Error(`Invalid milestone ${milestone}. Must be a positive integer`);
  }
  return { isMilestone: true, milestone: int };
};
