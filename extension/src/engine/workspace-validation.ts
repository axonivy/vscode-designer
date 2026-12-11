import { randomUUID } from 'node:crypto';
import { l10n, languages, window, workspace, type Disposable, type Uri } from 'vscode';
import { State, type LanguageClient, type Middleware } from 'vscode-languageclient/node';
import { DidChangeWatchedFilesNotification, FileChangeType, type FileEvent } from 'vscode-languageserver-protocol';
import { DEFAULT_STATUS_MESSAGE_DURATION, newMarkdownString, StatusBar } from '../base/status-bar';
import { IvyProjectManager } from '../project-explorer/ivy-project-manager';
import { POM_DIAGNOSTIC_SOURCE, validateProjectPoms, type EngineSelection } from './pom-validation';

type ValidationEvent = { runId: string } & (
  | { phase: 'STARTED' }
  | { phase: 'DETAIL' | 'WARNING'; message: string }
  | { phase: 'SKIPPED'; durationMs: number; message: string }
  | { phase: 'DISABLED'; durationMs: number }
  | { phase: 'FINISHED'; durationMs: number }
  | { phase: 'FAILED'; durationMs: number; message: string }
);
type ValidationClient = Pick<
  LanguageClient,
  'onDidChangeState' | 'onNotification' | 'sendNotification' | 'start' | 'initializeResult' | 'name' | 'error'
>;
type ServerValidator = 'Ivy' | 'XHTML';
type Validator = ServerValidator | 'POM';
type ValidationOutcome = 'FINISHED' | 'SKIPPED' | 'FAILED';
type ValidationBatch = {
  id: string;
  start: number;
  requests: Map<Validator, Map<string, FileEvent>>;
  outcome: ValidationOutcome;
  reason?: string;
};
type ValidationPull = { batch: ValidationBatch; serverRunId?: string };
const outcomePriority: Record<ValidationOutcome, number> = { FINISHED: 0, SKIPPED: 1, FAILED: 2 };
const serverValidators = ['Ivy', 'XHTML'] as const;
const fileTriggers = [
  { pattern: '**/*.{d,p}.json', servers: serverValidators },
  { pattern: '**/jandex.idx', servers: serverValidators },
  { pattern: '**/*.f.json', servers: ['Ivy'] },
  { pattern: '**/config/*.yaml', servers: ['Ivy'] },
  { pattern: '**/*.xhtml', servers: ['XHTML'] },
  { pattern: '**/pom.xml', servers: [] }
] as const;
const batchPrefix = (batch: ValidationBatch) => `[${batch.id.slice(-6)}]`;

export class WorkspaceValidation {
  readonly outputChannel = window.createOutputChannel(l10n.t('Axon Ivy Validation'), { log: true });
  private readonly pomDiagnostics = languages.createDiagnosticCollection(POM_DIAGNOSTIC_SOURCE);
  private readonly subscriptions: Disposable[] = [];
  private readonly clients = new Map<ServerValidator, ValidationClient>();
  private readonly unavailable = new Map<ServerValidator, string>();
  private readonly pulls = new Map<ServerValidator, ValidationPull>();
  private active?: ValidationBatch;
  private queued?: ValidationBatch;

  constructor(
    private readonly engineSelection: () => EngineSelection,
    private readonly runningEngineVersion: () => Promise<string | undefined>
  ) {}

  watch(validator: ServerValidator, client: ValidationClient) {
    this.clients.set(validator, client);
    this.subscriptions.push(
      client.onNotification('ivy/workspaceValidation', (event: ValidationEvent) => this.onValidationEvent(validator, event)),
      client.onDidChangeState(({ oldState, newState }) => {
        if (oldState === State.Running && newState !== State.Running) {
          this.markUnavailable(validator, 'Language server disconnected.');
        } else if (newState === State.Running && this.unavailable.delete(validator)) {
          if (client.initializeResult?.capabilities.diagnosticProvider?.workspaceDiagnostics) {
            this.enqueue([validator]);
          } else {
            this.markUnavailable(validator, 'Language server does not support workspace diagnostics.');
          }
        }
      })
    );
  }

  start() {
    for (const { pattern, servers } of fileTriggers) {
      const watcher = workspace.createFileSystemWatcher(pattern);
      const onFileEvent = (type: FileChangeType) => (uri: Uri) => this.enqueue(servers, { type, uri: uri.toString() });
      this.subscriptions.push(
        watcher,
        watcher.onDidCreate(onFileEvent(FileChangeType.Created)),
        watcher.onDidChange(onFileEvent(FileChangeType.Changed)),
        watcher.onDidDelete(onFileEvent(FileChangeType.Deleted))
      );
    }
    this.subscriptions.push(
      workspace.onDidChangeWorkspaceFolders(() => this.enqueue(['Ivy'])),
      IvyProjectManager.instance.onDidChangeProjects(() => this.enqueue([]))
    );
    this.run();
    for (const [validator, client] of this.clients) {
      void client.start().then(
        () => {
          if (!client.initializeResult?.capabilities.diagnosticProvider?.workspaceDiagnostics) {
            this.markUnavailable(validator, 'Language server does not support workspace diagnostics.');
          }
        },
        error => {
          client.error(`Could not start ${client.name}.`, error, false);
          this.markUnavailable(validator, String(error));
        }
      );
    }
  }

  run() {
    this.enqueue(serverValidators);
  }

  private enqueue(servers: readonly ServerValidator[], change?: FileEvent) {
    if (!this.queued) {
      this.queued = { id: randomUUID(), start: performance.now(), requests: new Map([['POM', new Map()]]), outcome: 'FINISHED' };
      this.outputChannel.info(`${batchPrefix(this.queued)} Axon Ivy Workspace validation started.`);
    }
    const batch = this.queued;
    for (const validator of servers) {
      const changes = batch.requests.get(validator) ?? new Map<string, FileEvent>();
      if (change) {
        changes.set(change.uri, change);
      }
      batch.requests.set(validator, changes);
    }
    this.startNext();
  }

  private startNext() {
    if (this.active || !this.queued) {
      return;
    }
    const batch = this.queued;
    this.queued = undefined;
    this.active = batch;
    const text = l10n.t('Validating workspace');
    StatusBar.setBackgroundStatus({ text, tooltip: newMarkdownString(text), icon: '$(loading~spin)' });
    for (const validator of batch.requests.keys()) {
      if (validator === 'POM') {
        continue;
      }
      const reason = this.unavailable.get(validator);
      if (reason) {
        this.finishParticipant(batch, validator, 'FAILED', reason);
      }
    }
    void this.validatePoms(batch);
  }

  private async validatePoms(batch: ValidationBatch) {
    const start = performance.now();
    try {
      const projects = await IvyProjectManager.instance.getIvyProjects();
      const diagnostics = await validateProjectPoms(projects, this.engineSelection(), this.runningEngineVersion);
      if (this.active === batch) {
        this.pomDiagnostics.clear();
        this.pomDiagnostics.set(diagnostics);
        this.finishParticipant(batch, 'POM', 'FINISHED', undefined, Math.round(performance.now() - start));
      }
    } catch (error) {
      this.finishParticipant(batch, 'POM', 'FAILED', error instanceof Error ? error.message : String(error), Math.round(performance.now() - start));
    }
  }

  middleware(validator: ServerValidator): Middleware {
    return {
      provideWorkspaceDiagnostics: (resultIds, token, reporter, next) => this.pull(validator, () => next(resultIds, token, reporter))
    };
  }

  private async pull(validator: ServerValidator, next: () => ReturnType<NonNullable<Middleware['provideWorkspaceDiagnostics']>>) {
    const batch = this.active;
    const changes = batch?.requests.get(validator);
    const client = this.clients.get(validator);
    if (!batch || !changes || !client || this.pulls.has(validator)) {
      return;
    }
    const pull: ValidationPull = { batch };
    this.pulls.set(validator, pull);
    try {
      // Keep diagnostic publishing in the LSP client; only dispatch a pull for a selected participant.
      await client.sendNotification(DidChangeWatchedFilesNotification.method, { changes: [...changes.values()] });
      return await next();
    } catch (error) {
      this.finishParticipant(batch, validator, 'FAILED', error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      if (this.pulls.get(validator) === pull) {
        this.pulls.delete(validator);
        this.finishParticipant(batch, validator, 'FAILED', 'Language server did not report a validation result.');
      }
    }
  }

  private markUnavailable(validator: ServerValidator, reason: string) {
    this.unavailable.set(validator, reason);
    this.pulls.delete(validator);
    if (this.active) {
      this.finishParticipant(this.active, validator, 'FAILED', reason);
    }
  }

  private onValidationEvent(validator: ServerValidator, event: ValidationEvent) {
    const pull = this.pulls.get(validator);
    if (!pull || !pull.batch.requests.has(validator)) {
      return;
    }
    if (event.phase === 'STARTED') {
      pull.serverRunId ??= event.runId;
      return;
    }
    if (event.runId !== pull.serverRunId) {
      return;
    }
    const batch = pull.batch;
    const prefix = batchPrefix(batch);
    switch (event.phase) {
      case 'DETAIL':
        this.outputChannel.debug(`${prefix} ${event.message}`);
        return;
      case 'WARNING':
        this.outputChannel.debug(`${prefix} ${validator} Workspace validation: ${event.message}`);
        return;
      case 'SKIPPED':
        this.finishParticipant(batch, validator, 'SKIPPED', event.message, event.durationMs);
        return;
      case 'DISABLED':
        this.finishParticipant(batch, validator, 'FINISHED', undefined, event.durationMs, true);
        return;
      case 'FINISHED':
        this.finishParticipant(batch, validator, 'FINISHED', undefined, event.durationMs);
        return;
      case 'FAILED':
        this.finishParticipant(batch, validator, 'FAILED', event.message, event.durationMs);
    }
  }

  private finishParticipant(
    batch: ValidationBatch,
    validator: Validator,
    outcome: ValidationOutcome,
    reason?: string,
    durationMs?: number,
    silent = false
  ) {
    if (this.active !== batch || !batch.requests.delete(validator)) {
      return;
    }
    const prefix = `${batchPrefix(batch)} ${validator} Workspace validation`;
    if (!silent) {
      if (outcome === 'FINISHED' && validator !== 'Ivy' && durationMs !== undefined) {
        this.outputChannel.debug(`${prefix} finished in ${durationMs} ms.`);
      } else if (outcome !== 'FINISHED') {
        const duration = durationMs === undefined ? '' : ` after ${durationMs} ms`;
        this.outputChannel.debug(`${prefix} ${outcome === 'SKIPPED' ? 'skipped' : 'failed'}${duration}: ${reason}`);
      }
    }
    if (outcomePriority[outcome] >= outcomePriority[batch.outcome]) {
      batch.outcome = outcome;
      batch.reason = reason;
    }
    if (batch.requests.size) {
      return;
    }

    this.active = undefined;
    const elapsed = Math.round(performance.now() - batch.start);
    const result = batch.outcome === 'FINISHED' ? '' : ` (${batch.outcome.toLowerCase()})`;
    this.outputChannel.info(`${batchPrefix(batch)} Axon Ivy Workspace validation finished in ${elapsed} ms${result}.`);
    if (batch.outcome === 'FAILED') {
      this.showFailureNotification();
    }
    this.showResult(batch);
    this.startNext();
  }

  private showResult(batch: ValidationBatch) {
    const outcomes = {
      FINISHED: { text: l10n.t('Workspace Validation successful'), icon: '$(check)' },
      SKIPPED: { text: l10n.t('Workspace Validation skipped'), icon: '$(circle-slash)' },
      FAILED: { text: l10n.t('Workspace Validation failed'), icon: '$(error)' }
    } as const;
    const { text, icon } = outcomes[batch.outcome];
    const tooltip = newMarkdownString(text);
    if (batch.reason) {
      tooltip.appendText(`\n\n${batch.reason}`);
    }
    StatusBar.setBackgroundStatus({
      text,
      tooltip,
      icon,
      isError: batch.outcome === 'FAILED',
      resetAfterMs: DEFAULT_STATUS_MESSAGE_DURATION
    });
  }

  private showFailureNotification() {
    const openOutput = l10n.t('Open Validation Output');
    const message = l10n.t('Workspace validation did not complete');
    void window.showErrorMessage(message, openOutput).then(selection => {
      if (selection === openOutput) {
        this.outputChannel.show();
      }
    });
  }

  dispose() {
    this.active = undefined;
    this.queued = undefined;
    this.subscriptions.forEach(subscription => subscription.dispose());
    this.pomDiagnostics.dispose();
    this.outputChannel.dispose();
  }
}
