import fs from 'fs';
import path from 'path';
import { l10n } from 'vscode';
import { logErrorMessage } from './logging-util';

const EXPECTED_JAVA_VERSION = '25';

export const validateAndSyncJavaVersion = async () => {
  const javaHome = process.env.IVY_JAVA_HOME ?? process.env.JAVA_HOME;
  const envVar = process.env.IVY_JAVA_HOME ? 'IVY_JAVA_HOME' : 'JAVA_HOME';
  const isValidJavaHome = isValidJavaVersion(javaHome);
  if (!isValidJavaHome) {
    const message = l10n.t(
      'No valid Java found under {0}={1}.\nSet env variable JAVA_HOME to valid Java {2} installation path.',
      envVar,
      String(javaHome),
      EXPECTED_JAVA_VERSION
    );
    logErrorMessage(message);
    throw new Error(message);
  }
};

const isValidJavaVersion = (javaHome?: string) => {
  if (!javaHome) {
    return false;
  }
  const releasePath = path.join(javaHome, 'release');
  try {
    const releaseContent = fs.readFileSync(releasePath, 'utf8');
    const javaVersion = releaseContent.split('\n').find(line => line.startsWith('JAVA_VERSION='));
    return javaVersion?.startsWith(`JAVA_VERSION="${EXPECTED_JAVA_VERSION}`);
  } catch {
    return false;
  }
};
