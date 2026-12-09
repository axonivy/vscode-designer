import fs from 'fs';
import path from 'path';
import { l10n } from 'vscode';
import { type ExtensionVersion } from '../version/extension-version';

export const MIN_PATCH_VERSION = 3; // to be maintained manually

export class EngineVersionValidator {
  private minPatchVersion = MIN_PATCH_VERSION;

  constructor(private readonly extensionVersion: ExtensionVersion) {}

  setMinPatchVersion = (min: number) => {
    this.minPatchVersion = min;
  };

  public validate = async (engineVersion: string): Promise<{ valid: boolean; isDirectory?: boolean; reason?: string }> => {
    if (this.isDirectory(engineVersion)) {
      return await this.isValidEngineDir(engineVersion);
    }
    return this.isValidEngineVersion(engineVersion);
  };

  private isDirectory = (engineDir: string) => {
    try {
      return fs.statSync(engineDir).isDirectory();
    } catch {
      return false;
    }
  };

  public isValidEngineDir = async (
    engineDir: string
  ): Promise<{ valid: boolean; isDirectory?: boolean; reason?: string; engineVersion?: string }> => {
    const pluginsDir = path.join(engineDir, 'system', 'plugins');
    if (!this.isDirectory(pluginsDir)) {
      return { valid: false, reason: l10n.t("Invalid engine directory '{0}'.", engineDir) };
    }
    const isDirectory = true;
    const utilBundleFileName = await fs.promises
      .readdir(pluginsDir, { withFileTypes: true })
      .then(files => files.find(file => file.isFile() && file.name.startsWith('ch.ivyteam.util_') && file.name.endsWith('.jar'))?.name);
    if (!utilBundleFileName) {
      return {
        valid: false,
        isDirectory,
        reason: l10n.t("Failed to determine engine version, no util bundle found in '{0}'.", pluginsDir)
      };
    }
    const splittedBundleName = utilBundleFileName.split('_');
    if (splittedBundleName.length !== 2 || !splittedBundleName[1]) {
      return {
        valid: false,
        isDirectory,
        reason: l10n.t("Failed to check engine version, unexpected util bundle name '{0}'.", utilBundleFileName)
      };
    }
    const engineVersion = splittedBundleName[1].replace('.jar', '');
    const releaseVersion = engineVersion.split('.').slice(0, 3).join('.');
    return { isDirectory, ...this.isValidEngineVersion(releaseVersion), engineVersion };
  };

  private isValidEngineVersion = (engineVersion: string) => {
    const versionParts = /^(\d+)\.(\d+)\.(\d+)(?:-m\d+)?$/.exec(engineVersion);
    if (!versionParts) {
      return {
        valid: false,
        reason: l10n.t("Engine version validation failed, unexpected Engine version or path '{0}'.", engineVersion)
      };
    }
    const minEngineVersion = `${this.extensionVersion.major}.${this.extensionVersion.minor}.${this.minPatchVersion}`;
    if (this.toInt(versionParts[1]) !== this.extensionVersion.major) {
      return {
        valid: false,
        reason: l10n.t("Engine major version '{0}' does not match expected major version '{1}'.", engineVersion, minEngineVersion)
      };
    }
    if (this.toInt(versionParts[2]) !== this.extensionVersion.minor) {
      return {
        valid: false,
        reason: l10n.t("Engine minor version '{0}' does not match expected minor version '{1}'.", engineVersion, minEngineVersion)
      };
    }
    if (this.toInt(versionParts[3]) < this.minPatchVersion) {
      return {
        valid: false,
        reason: l10n.t("Engine patch version '{0}' is older than expected version '{1}'.", engineVersion, minEngineVersion)
      };
    }
    return { valid: true };
  };

  private toInt = (value?: string) => parseInt(value ?? '');
}
