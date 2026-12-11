import type { DatabaseActionArgs } from '@axonivy/database-editor-protocol';
import { DisposableCollection } from '@eclipse-glsp/vscode-integration';
import type { TextDocument, WebviewPanel } from 'vscode';
import { Messenger } from 'vscode-messenger';
import type { MessageParticipant, NotificationType } from 'vscode-messenger-common';
import { updateTextDocumentContent } from '../content-writer';
import { EditorWebSocketForwarder } from '../editor-websocket-forwarder';
import {
  hasEditorFileContent,
  InitializeConnectionRequest,
  isAction,
  noUnknownAction,
  openUrlExternally,
  WebviewReadyNotification
} from '../notification-helper';

export const DatabaseWebSocketMessage: NotificationType<unknown> = { method: 'databaseWebSocketMessage' };
const DatabaseEditorReadyNotification: NotificationType<void> = { method: 'editorReady' };

export const setupCommunication = (
  websocketUrl: URL,
  messenger: Messenger,
  webviewPanel: WebviewPanel,
  document: TextDocument,
  onReady: () => void,
  engineFileName: string,
  readOnly: boolean
) => {
  const messageParticipant = messenger.registerWebviewPanel(webviewPanel);
  const toDispose = new DisposableCollection(
    new DatabaseEditorWebSocketForwarder(websocketUrl, messenger, messageParticipant, document, engineFileName, readOnly),
    messenger.onNotification(
      WebviewReadyNotification,
      () => messenger.sendNotification(InitializeConnectionRequest, messageParticipant, { file: engineFileName, readOnly }),
      { sender: messageParticipant }
    ),
    messenger.onNotification(DatabaseEditorReadyNotification, onReady, { sender: messageParticipant }),
    webviewPanel.onDidDispose(() => toDispose.dispose())
  );
  return messageParticipant;
};

class DatabaseEditorWebSocketForwarder extends EditorWebSocketForwarder {
  constructor(
    websocketUrl: URL,
    messenger: Messenger,
    messageParticipant: MessageParticipant,
    document: TextDocument,
    engineFileName: string,
    private readonly readOnly: boolean
  ) {
    super(websocketUrl, 'ivy-database-lsp', messenger, messageParticipant, DatabaseWebSocketMessage, document, engineFileName);
  }

  protected override handleClientMessage(message: unknown) {
    if (isAction<DatabaseActionArgs>(message)) {
      switch (message.params.actionId) {
        case 'openUrl':
          openUrlExternally(message.params.payload);
          break;
        default:
          noUnknownAction(message.params.actionId);
      }
    }
    super.handleClientMessage(message);
  }

  protected override async handleServerMessage(message: string) {
    const obj = JSON.parse(message);
    if (hasEditorFileContent(obj) && !this.readOnly) {
      await updateTextDocumentContent(this.document, obj.result);
    }
    super.handleServerMessage(message);
  }
}
