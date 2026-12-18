import fs from 'fs';
import path from 'path';
import { l10n, workspace } from 'vscode';
import { logErrorMessage } from './logging-util';

const EXPECTED_JAVA_VERSION = '25';

export const validateAndSyncJavaVersion = async () => {
  const javaHome = process.env.IVY_JAVA_HOME ?? process.env.JAVA_HOME;
  const envVar = process.env.IVY_JAVA_HOME !== undefined ? 'IVY_JAVA_HOME' : 'JAVA_HOME';
  const jdtJavaHome = workspace.getConfiguration().get<string>('java.jdt.ls.java.home');
  const isValidJavaHome = isValidJavaVersion(javaHome);
  const isValidJdtJavaHome = isValidJavaVersion(jdtJavaHome);
  if (!isValidJavaHome && !isValidJdtJavaHome) {
    const message = l10n.t(
      "No valid Java found under {0}={1} and java.jdt.ls.java.home={2}.\nEither set env variable {0} to valid Java {3} installation path,\nor configure VS Code setting 'java.jdt.ls.java.home'.",
      envVar,
      String(javaHome),
      String(jdtJavaHome),
      EXPECTED_JAVA_VERSION
    );
    logErrorMessage(message);
    throw new Error(message);
  }
  if (!isValidJavaHome) {
    process.env.IVY_JAVA_HOME = jdtJavaHome; // will be used for engine start
    return;
  }
  if (jdtJavaHome && !isValidJdtJavaHome) {
    const message = l10n.t(
      "No valid Java configured for VS Code setting 'java.jdt.ls.java.home={0}'. Remove the setting or set it to a valid Java {1} installation path.",
      String(jdtJavaHome),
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
