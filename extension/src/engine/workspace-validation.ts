import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { l10n, window, type Disposable } from 'vscode';
import { State, type LanguageClient } from 'vscode-languageclient/node';
import { NotificationType } from 'vscode-languageserver-protocol';
import { DEFAULT_SUCCESS_MESSAGE_DURATION, newMarkdownString, StatusBar } from '../base/status-bar';

type ValidationEvent = { runId: string } & (
  | { phase: 'STARTED' }
  | { phase: 'VALIDATOR_STARTED'; validatorId: string }
  | { phase: 'VALIDATOR_FINISHED'; validatorId: string; durationMs: number }
  | { phase: 'VALIDATOR_SKIPPED'; validatorId: string }
  | { phase: 'WARNING'; message: string }
  | { phase: 'FINISHED'; durationMs: number }
  | { phase: 'FAILED'; durationMs: number; message: string }
);
const validationNotification = new NotificationType<ValidationEvent>('ivy/workspaceValidation');
type Validator = 'Ivy' | 'XHTML';
const validationLogPrefix = (validator: Validator) => `${validator} Workspace validation`;
const withRunId = (message: string, runId: string) => `[${runId.slice(-6)}] ${message}`;
const validatorLabels: Record<string, string> = {
  database: 'Database',
  dataclass: 'Data Class',
  process: 'Process',
  role: 'Role',
  form: 'Form',
  javaindex: 'Java Index',
  restclient: 'REST Client',
  user: 'User',
  variable: 'Variable',
  xhtml: 'XHTML',
  webserviceclient: 'Web Service Client'
};
const validatorLabel = (id: string) => validatorLabels[id.toLowerCase().replace(/[-_]/g, '')] ?? id
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/[-_]/g, ' ')
  .replace(/\b\w/g, character => character.toUpperCase());

type CombinedRun = { runId: string; startedAt: number; failed: boolean };
type ActiveValidation = { validator: Validator; combinedRunId: string };

export class WorkspaceValidation {
  readonly outputChannel = window.createOutputChannel(l10n.t('Axon Ivy Validation'), { log: true });
  private readonly subscriptions: Disposable[] = [];
  private readonly active = new Map<string, ActiveValidation>();
  private combinedRun?: CombinedRun;

  watch(validator: Validator, client: Pick<LanguageClient, 'onNotification' | 'onDidChangeState'>) {
    this.subscriptions.push(
      client.onNotification(validationNotification, event => this.onValidationEvent(validator, event)),
      client.onDidChangeState(({ oldState, newState }) => {
        if (oldState === State.Running && newState !== State.Running) {
          this.onDisconnect(validator);
        }
      })
    );
  }

  private onValidationEvent(validator: Validator, event: ValidationEvent) {
    switch (event.phase) {
      case 'STARTED':
        if (!this.combinedRun) {
          this.combinedRun = { runId: randomUUID(), startedAt: performance.now(), failed: false };
          this.outputChannel.info(withRunId('Axon Ivy Workspace validation started.', this.combinedRun.runId));
        }
        this.active.set(event.runId, { validator, combinedRunId: this.combinedRun.runId });
        this.showRunning();
        return;
      case 'VALIDATOR_STARTED':
        return;
      case 'VALIDATOR_FINISHED':
        this.outputChannel.debug(withRunId(
          `${validatorLabel(event.validatorId)} Workspace validation finished in ${event.durationMs} ms.`,
          this.combinedRunId(event.runId)
        ));
        return;
      case 'VALIDATOR_SKIPPED':
        this.outputChannel.debug(withRunId(
          `${validatorLabel(event.validatorId)} Workspace validation skipped because it is disabled.`,
          this.combinedRunId(event.runId)
        ));
        return;
      case 'WARNING':
        this.outputChannel.warn(withRunId(
          `${validationLogPrefix(validator)}: ${event.message}`,
          this.combinedRunId(event.runId)
        ));
        return;
      case 'FINISHED':
        if (validator === 'XHTML') {
          this.outputChannel.debug(withRunId(
            `${validationLogPrefix(validator)} finished in ${event.durationMs} ms.`,
            this.combinedRunId(event.runId)
          ));
        }
        this.active.delete(event.runId);
        this.finish(validator, true);
        return;
      case 'FAILED':
        this.outputChannel.error(withRunId(
          `${validationLogPrefix(validator)} failed after ${event.durationMs} ms: ${event.message}`,
          this.combinedRunId(event.runId)
        ));
        this.active.delete(event.runId);
        this.finish(validator, false);
    }
  }

  private onDisconnect(validator: Validator) {
    let interrupted = false;
    for (const [runId, active] of this.active) {
      if (active.validator !== validator) {
        continue;
      }
      this.active.delete(runId);
      this.outputChannel.warn(withRunId(
        `${validationLogPrefix(validator)} interrupted: language server disconnected.`,
        active.combinedRunId
      ));
      interrupted = true;
    }
    if (interrupted) {
      this.finish(validator, false);
    }
  }

  private showRunning() {
    StatusBar.showWorkspaceValidationProgress(l10n.t('Validating workspace...'));
  }

  private combinedRunId(runId: string) {
    return this.active.get(runId)?.combinedRunId ?? this.combinedRun?.runId ?? runId;
  }

  private finish(validator: Validator, succeeded: boolean) {
    if (!succeeded && this.combinedRun) {
      this.combinedRun.failed = true;
    }

    if (this.active.size) {
      this.showRunning();
    } else {
      StatusBar.clearWorkspaceValidationProgress();
      const completedRun = this.combinedRun;
      this.combinedRun = undefined;
      if (completedRun) {
        const durationMs = Math.round(performance.now() - completedRun.startedAt);
        const message = completedRun.failed
          ? `Axon Ivy Workspace validation failed in ${durationMs} ms.`
          : `Axon Ivy Workspace validation finished in ${durationMs} ms.`;
        if (completedRun.failed) {
          this.outputChannel.error(withRunId(message, completedRun.runId));
          StatusBar.refreshStatusBar();
        } else {
          this.outputChannel.info(withRunId(message, completedRun.runId));
          const text = l10n.t('Validation successful');
          StatusBar.overrideStatusBar({
            text,
            tooltip: newMarkdownString(text),
            icon: '$(check)',
            resetAfterMs: DEFAULT_SUCCESS_MESSAGE_DURATION
          });
        }
      } else {
        StatusBar.refreshStatusBar();
      }
    }

    if (succeeded) {
      return;
    }
    const openOutput = l10n.t('Open Validation Output');
    const message = `${l10n.t('Workspace validation did not complete')} (${validator})`;
    void window.showErrorMessage(message, openOutput).then(selection => {
      if (selection === openOutput) {
        this.outputChannel.show();
      }
    });
  }

  dispose() {
    this.subscriptions.forEach(subscription => subscription.dispose());
    this.outputChannel.dispose();
  }
}
