import { l10n, window, type Disposable } from 'vscode';
import { State, type LanguageClient } from 'vscode-languageclient/node';
import { NotificationType } from 'vscode-languageserver-protocol';
import { DEFAULT_STATUS_MESSAGE_DURATION, newMarkdownString, StatusBar } from '../base/status-bar';

type ValidationEvent = { runId: string } & (
  | { phase: 'STARTED' }
  | { phase: 'WARNING'; message: string }
  | { phase: 'SKIPPED'; durationMs: number; message: string }
  | { phase: 'FINISHED'; durationMs: number }
  | { phase: 'FAILED'; durationMs: number; message: string }
);
const validationNotification = new NotificationType<ValidationEvent>('ivy/workspaceValidation');
type ValidationClient = Pick<LanguageClient, 'onDidChangeState'> & {
  onNotification(type: typeof validationNotification, handler: (event: ValidationEvent) => void): Disposable;
};
type Validator = 'Ivy' | 'XHTML';
type ValidationOutcome = Exclude<ValidationEvent['phase'], 'STARTED' | 'WARNING'>;
const outcomePriority: Record<ValidationOutcome, number> = { FINISHED: 0, SKIPPED: 1, FAILED: 2 };
const validationLogPrefix = (runId: string, validator: Validator) => `[${runId}] ${validator} Workspace validation`;

export class WorkspaceValidation {
  readonly outputChannel = window.createOutputChannel(l10n.t('Axon Ivy Validation'), { log: true });
  private readonly subscriptions: Disposable[] = [];
  private readonly active = new Map<string, Validator>();
  private pendingResult?: { validator: Validator; outcome: ValidationOutcome; reason?: string };

  watch(validator: Validator, client: ValidationClient) {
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
    const prefix = validationLogPrefix(event.runId, validator);
    switch (event.phase) {
      case 'STARTED':
        this.active.set(event.runId, validator);
        this.outputChannel.info(`${prefix} started.`);
        this.showRunning();
        return;
      case 'WARNING':
        this.outputChannel.warn(`${prefix}: ${event.message}`);
        return;
      case 'SKIPPED':
        this.active.delete(event.runId);
        this.outputChannel.warn(`${prefix} skipped after ${event.durationMs} ms: ${event.message}`);
        this.complete(validator, 'SKIPPED', event.message);
        return;
      case 'FINISHED':
        this.active.delete(event.runId);
        this.outputChannel.info(`${prefix} finished in ${event.durationMs} ms.`);
        this.complete(validator, 'FINISHED');
        return;
      case 'FAILED':
        this.active.delete(event.runId);
        this.outputChannel.error(`${prefix} failed after ${event.durationMs} ms: ${event.message}`);
        this.fail(validator, event.message);
    }
  }

  private onDisconnect(validator: Validator) {
    let interrupted = false;
    for (const [runId, source] of this.active) {
      if (source !== validator) {
        continue;
      }
      this.active.delete(runId);
      this.outputChannel.warn(`${validationLogPrefix(runId, validator)} interrupted: language server disconnected.`);
      interrupted = true;
    }
    if (interrupted) {
      this.fail(validator);
    }
  }

  private showRunning() {
    const validators = [...new Set(this.active.values())].join(', ');
    const text = `${l10n.t('Validating workspace...')} (${validators})`;
    StatusBar.setBackgroundStatus({ text, tooltip: newMarkdownString(text), icon: '$(loading~spin)' });
  }

  private complete(validator: Validator, outcome: ValidationOutcome, reason?: string) {
    if (!this.pendingResult || outcomePriority[outcome] >= outcomePriority[this.pendingResult.outcome]) {
      this.pendingResult = { validator, outcome, reason };
    }
    if (this.active.size) {
      this.showRunning();
      return;
    }

    const result = this.pendingResult;
    this.pendingResult = undefined;
    const outcomes = {
      FINISHED: { label: l10n.t('Validation successful'), icon: '$(check)' },
      SKIPPED: { label: l10n.t('Validation skipped'), icon: '$(circle-slash)' },
      FAILED: { label: l10n.t('Validation failed'), icon: '$(error)' }
    } as const;
    const { label, icon } = outcomes[result.outcome];
    const text = `${label} (${result.validator})`;
    const tooltip = newMarkdownString(text);
    if (result.reason) {
      tooltip.appendText(`\n\n${result.reason}`);
    }
    StatusBar.setBackgroundStatus({
      text,
      tooltip,
      icon,
      isError: result.outcome === 'FAILED',
      resetAfterMs: DEFAULT_STATUS_MESSAGE_DURATION
    });
  }

  private fail(validator: Validator, reason?: string) {
    this.complete(validator, 'FAILED', reason);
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
