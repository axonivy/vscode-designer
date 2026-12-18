import { ChildProcess, execFile } from 'child_process';
import { PassThrough } from 'stream';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { engineOutputChannel } from './engine-output-channel';
import { EngineRunner } from './engine-runner';

const getSetting = vi.hoisted(() => vi.fn());

vi.mock('vscode', () => ({
  env: { appHost: 'desktop' },
  workspace: { getConfiguration: () => ({ get: getSetting }) },
  window: { createOutputChannel: () => ({ show: vi.fn(), append: vi.fn(), appendLine: vi.fn() }) }
}));

vi.mock('child_process', async importOriginal => ({
  ...(await importOriginal<typeof import('child_process')>()),
  execFile: vi.fn()
}));

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => vi.unstubAllEnvs());

const defaultVmArgs = '-Ddev.mode=true -Divy.engine.testheadless=true';
const customJdwp = '-agentlib:jdwp=transport=dt_socket,server=y,address=127.0.0.1:9000,suspend=n';
const readyLine = 'Go to http://localhost:8080 to see\n';

const startEngine = async (runner: EngineRunner, startupOutput = [readyLine]) => {
  const stdout = new PassThrough();
  const child = new ChildProcess();
  child.stdout = stdout;
  vi.mocked(execFile).mockReturnValueOnce(child);

  const started = runner.start();
  await vi.waitFor(() => expect(stdout.listenerCount('data')).toBeGreaterThan(0));
  for (const chunk of startupOutput) {
    stdout.write(chunk);
  }
  await started;
  return stdout;
};

test.each([
  { name: 'unset', debug: undefined, userVmArgs: undefined, expected: defaultVmArgs },
  { name: 'disabled', debug: false, userVmArgs: '-Xmx1g', expected: `${defaultVmArgs} -Xmx1g` },
  {
    name: 'enabled with extra VM arguments',
    debug: true,
    userVmArgs: '-Xmx1g',
    expected: `${defaultVmArgs} -Xmx1g -agentlib:jdwp=transport=dt_socket,server=y,address=127.0.0.1:0,suspend=n`
  },
  {
    name: 'enabled with existing JDWP options',
    debug: true,
    userVmArgs: customJdwp,
    expected: `${defaultVmArgs} ${customJdwp}`
  }
])('launches the engine with the expected VM arguments when debug mode is $name', async ({ debug, userVmArgs, expected }) => {
  const settings: Record<string, boolean | string | undefined> = {
    'axonivy.engine.runEngineInDebugMode': debug,
    'axonivy.engine.vmArgs': userVmArgs
  };
  getSetting.mockImplementation((key: string) => settings[key]);
  const stdout = await startEngine(new EngineRunner(Promise.resolve('engine')));
  stdout.end();

  expect(execFile).toHaveBeenCalledExactlyOnceWith(
    expect.any(String),
    expect.objectContaining({ env: expect.objectContaining({ JAVA_OPTS_IVY_SYSTEM: expected }) })
  );
});

test('captures the engine URL across chunks and keeps logging after startup', async () => {
  const runner = new EngineRunner(Promise.resolve('engine'));
  const stdout = await startEngine(runner, ['Go to http://local', 'host:8080 to see\r\n']);
  expect(engineOutputChannel.appendLine).toHaveBeenCalledWith('Go to http://localhost:8080 to see');

  const laterLine = 'another log line';
  stdout.end(`${laterLine}\n`);

  expect(engineOutputChannel.appendLine).toHaveBeenCalledWith(laterLine);
  expect(runner.engineUrl).toBe('http://localhost:8080');
});
