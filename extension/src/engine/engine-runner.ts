import { ChildProcess, execFile } from 'child_process';
import Os from 'os';
import path from 'path';
import { createInterface } from 'readline';
import { Uri, env } from 'vscode';
import { config } from '../base/configurations';
import { stripTrailingSeparator } from '../utils/path-utils';
import { engineOutputChannel } from './engine-output-channel';

export class EngineRunner {
  private childProcess?: ChildProcess;
  private _engineUrl?: string;
  private _debugPort?: string;

  constructor(private readonly engineDir: Promise<string | undefined>) {}

  public async start(): Promise<void> {
    engineOutputChannel.show(true);
    this.childProcess = await this.launchEngineChildProcess();
    this.childProcess.on('error', (error: Error) => {
      engineOutputChannel.append(error.message);
      throw error;
    });
    const stdout = this.childProcess.stdout;
    if (!stdout) {
      const message = 'Cannot read Axon Ivy Engine output.';
      engineOutputChannel.appendLine(message);
      throw new Error(message);
    }
    return new Promise<void>(resolve => {
      createInterface({ input: stdout, crlfDelay: Infinity }).on('line', line => {
        engineOutputChannel.appendLine(line);
        const debugPort = /^Listening for transport dt_socket at address: (\d+)$/.exec(line)?.[1];
        if (debugPort) {
          this._debugPort = debugPort;
          return;
        }
        if (!this.engineUrl && line.includes('Go to http') && line.includes(' to see')) {
          this._engineUrl = line.split('Go to ')[1]?.split(' to see')[0];
          resolve();
        }
      });
    });
  }

  private async launchEngineChildProcess() {
    const executable = Os.platform() === 'win32' ? 'AxonIvyEngineC.exe' : 'AxonIvyEngine';
    const resolvedEngineDir = await this.engineDir;
    if (!resolvedEngineDir) {
      engineOutputChannel.appendLine('Engine directory is undefined. Cannot start Axon Ivy Engine.');
      throw new Error('Engine directory is undefined');
    }
    const engineLauncherScriptPath = path.join(resolvedEngineDir, 'bin', executable);
    const vmArgs = ['-Ddev.mode=true', '-Divy.engine.testheadless=true'];
    const userVmArgs = config.engineVmArgs();
    if (userVmArgs) {
      vmArgs.push(userVmArgs);
    }
    if (config.engineRunInDebugMode() && !userVmArgs?.includes('-agentlib:jdwp')) {
      vmArgs.push('-agentlib:jdwp=transport=dt_socket,server=y,address=*:0,suspend=n');
    }
    const javaOpts = vmArgs.join(' ');
    const ivyBaseUrl = await this.resolveIvyBaseUrl();
    const env = {
      env: {
        ...process.env,
        JAVA_OPTS_IVY_SYSTEM: javaOpts,
        ...(ivyBaseUrl ? { IVY_BASEURL: ivyBaseUrl } : {})
      }
    };
    engineOutputChannel.appendLine(
      `Start ${engineLauncherScriptPath} with JAVA_OPTS_IVY_SYSTEM=${javaOpts}${ivyBaseUrl ? ` and IVY_BASEURL=${ivyBaseUrl}` : ''}`
    );
    return execFile(engineLauncherScriptPath, env);
  }

  private async resolveIvyBaseUrl() {
    if (process.env.IVY_BASEURL) {
      return process.env.IVY_BASEURL;
    }
    if (process.env.CODESPACES !== 'true' && env.appHost !== 'codespaces') {
      return undefined;
    }
    try {
      return stripTrailingSeparator((await env.asExternalUri(Uri.parse('http://localhost:8080/'))).toString());
    } catch (error) {
      const message = error instanceof Error ? error.message : `${error}`;
      engineOutputChannel.appendLine(`Failed to resolve IVY_BASEURL: ${message}`);
      return undefined;
    }
  }

  public async stop() {
    if (!this.childProcess) {
      return;
    }
    console.log("Send 'shutdown' to Axon Ivy Engine");
    const shutdown = new Promise<void>(resolve => {
      this.childProcess?.on('exit', function (code: number) {
        console.log('Axon Ivy Engine has shutdown with exit code ' + code);
        resolve();
      });
    });
    if (Os.platform() === 'win32') {
      this.childProcess.stdin?.write('shutdown\n');
    } else {
      this.childProcess.kill('SIGINT');
    }
    console.log('Waiting for shutdown of Axon Ivy Engine');
    await shutdown;
    console.log('End waiting for Axon Ivy Engine shutdown');
  }

  public get engineUrl() {
    return this._engineUrl ?? '';
  }

  public get debugPort() {
    return this._debugPort;
  }
}
