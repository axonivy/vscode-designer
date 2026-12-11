import type {
  CustomTextEditorProvider,
  ExtensionContext,
  TextDocument,
  Uri,
  WebviewPanel,
  WebviewPanelOnDidChangeViewStateEvent
} from 'vscode';
import type { Messenger } from 'vscode-messenger';
import type { MessageParticipant, NotificationType } from 'vscode-messenger-common';
import { messenger } from '..';
import type { OpenActionMessage } from './process-editor/inscription-view/open-action';
import { resolveEditorDocument } from './provider-helper';
import { createWebViewContent } from './webview-helper';

type SetupCommunication = (
  websocketUrls: URL,
  messenger: Messenger,
  panel: WebviewPanel,
  document: TextDocument,
  onReady: () => void,
  engineFileName: string,
  readonly: boolean
) => MessageParticipant;

type EditorPanel = {
  uri: string;
  messageParticipant: MessageParticipant;
  ready: boolean;
  pendingMessage?: OpenActionMessage;
};

export abstract class OpenActionEditorProvider implements CustomTextEditorProvider {
  private readonly panels = new Map<WebviewPanel, EditorPanel>();

  protected constructor(
    readonly context: ExtensionContext,
    readonly websocketUrl: URL,
    private readonly webviewName: string,
    private readonly setupCommunication: SetupCommunication,
    private readonly webSocketMessage: NotificationType<unknown>
  ) {}

  protected onOpenMessage(uri: Uri, message?: OpenActionMessage) {
    if (!message) {
      return;
    }
    const editor = [...this.panels].find(([panel, editor]) => editor.uri === uri.toString() && panel.active)?.[1];
    if (!editor) {
      return;
    }
    if (editor.ready) {
      this.sendMessage(editor.messageParticipant, message);
    } else {
      editor.pendingMessage = message;
    }
  }

  resolveCustomTextEditor(document: TextDocument, webviewPanel: WebviewPanel) {
    const { engineFileName, readOnly } = resolveEditorDocument(document);
    const messageParticipant = this.setupCommunication(
      this.websocketUrl,
      messenger,
      webviewPanel,
      document,
      () => this.handleEditorReady(webviewPanel),
      engineFileName,
      readOnly
    );
    const editor: EditorPanel = {
      uri: document.uri.toString(),
      ready: false,
      messageParticipant
    };
    this.panels.set(webviewPanel, editor);
    webviewPanel.onDidChangeViewState((event: WebviewPanelOnDidChangeViewStateEvent) => {
      if (!event.webviewPanel.visible) {
        editor.ready = false;
      }
    });
    webviewPanel.onDidDispose(() => this.panels.delete(webviewPanel));
    webviewPanel.webview.options = { enableScripts: true };
    webviewPanel.webview.html = createWebViewContent(this.context, webviewPanel.webview, this.webviewName);
  }

  private handleEditorReady(webviewPanel: WebviewPanel) {
    const editor = this.panels.get(webviewPanel);
    if (!editor) {
      return;
    }
    editor.ready = true;
    if (!editor.pendingMessage) {
      return;
    }
    this.sendMessage(editor.messageParticipant, editor.pendingMessage);
    editor.pendingMessage = undefined;
  }

  private sendMessage(messageParticipant: MessageParticipant, message: OpenActionMessage) {
    messenger.sendNotification(
      this.webSocketMessage,
      messageParticipant,
      JSON.stringify({ jsonrpc: '2.0', method: message.method, params: message.payload })
    );
  }
}
