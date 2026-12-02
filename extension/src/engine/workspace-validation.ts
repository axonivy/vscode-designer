import { l10n, window, type Disposable } from 'vscode';
import { State, type LanguageClient } from 'vscode-languageclient/node';
import { NotificationType } from 'vscode-languageserver-protocol';
import { DEFAULT_SUCCESS_MESSAGE_DURATION, newMarkdownString, StatusBar } from '../base/status-bar';

type ValidationEvent = { runId: string } & (
  | { phase: 'STARTED' }
  | { phase: 'WARNING'; message: string }
  | { phase: 'SKIPPED'; durationMs: number; message: string }
  | { phase: 'FINISHED'; durationMs: number }
  | { phase: 'FAILED'; durationMs: number; message: string }
);
const validationNotification = new NotificationType<ValidationEvent>('ivy/workspaceValidation');
type Validator = 'Ivy' | 'XHTML';
const validationLogPrefix = (runId: string, validator: Validator) => `[${runId}] ${validator} Workspace validation`;

export class WorkspaceValidation {
  readonly outputChannel = window.createOutputChannel(l10n.t('Axon Ivy Validation'), { log: true });
  private readonly subscriptions: Disposable[] = [];
  private readonly active = new Map<string, Validator>();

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
        this.finishSkipped();
        return;
      case 'FINISHED':
        this.active.delete(event.runId);
        this.outputChannel.info(`${prefix} finished in ${event.durationMs} ms.`);
        this.finish(validator, true);
        return;
      case 'FAILED':
        this.active.delete(event.runId);
        this.outputChannel.error(`${prefix} failed after ${event.durationMs} ms: ${event.message}`);
        this.finish(validator, false);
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
      this.finish(validator, false);
    }
  }

  private showRunning() {
    const validators = [...new Set(this.active.values())].join(', ');
    const text = `${l10n.t('Validating workspace...')} (${validators})`;
    StatusBar.showWorkspaceValidationProgress(text);
  }

  private finish(validator: Validator, succeeded: boolean) {
    if (this.active.size) {
      this.showRunning();
    } else {
      StatusBar.clearWorkspaceValidationProgress();
    }

    if (!this.active.size && succeeded) {
      const text = `${l10n.t('Validation successful')} (${validator})`;
      StatusBar.overrideStatusBar({ text, tooltip: newMarkdownString(text), icon: '$(check)', resetAfterMs: DEFAULT_SUCCESS_MESSAGE_DURATION });
    } else if (!this.active.size) {
      StatusBar.refreshStatusBar();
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

  private finishSkipped() {
    if (this.active.size) {
      this.showRunning();
    } else {
      StatusBar.refreshStatusBar();
    }
  }

  dispose() {
    this.subscriptions.forEach(subscription => subscription.dispose());
    this.outputChannel.dispose();
  }
}
