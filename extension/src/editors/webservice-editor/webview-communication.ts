import type {
  FilePickRequest,
  WebServiceActionArgs,
  WsGeneratorConfig,
  WsGeneratorResult,
  WsInfo
} from '@axonivy/webservice-editor-protocol';
import { DisposableCollection } from '@eclipse-glsp/vscode-integration';
import { promises } from 'fs';
import * as path from 'path';
import { l10n, type TextDocument, type WebviewPanel } from 'vscode';
import { Messenger } from 'vscode-messenger';
import type { MessageParticipant, NotificationType } from 'vscode-messenger-common';
import { runJavaProjectConfigurationUpdate } from '../../base/java-extension-api';
import { logErrorMessage, logInformationMessage } from '../../base/logging-util';
import { updateTextDocumentContent } from '../content-writer';
import { EditorWebSocketForwarder } from '../editor-websocket-forwarder';
import { pickFile } from '../file-picker';
import {
  createJsonRpcErrorResponse,
  createJsonRpcSuccessResponse,
  hasEditorFileContent,
  InitializeConnectionRequest,
  isAction,
  isIntegrationRequest,
  noUnknownAction,
  noUnknownIntegrationMethod,
  openUrlExternally,
  WebviewReadyNotification
} from '../notification-helper';
import { runMavenCommand } from '../restclient-editor/maven-runner';

export const WebServiceClientWebSocketMessage: NotificationType<unknown> = { method: 'webServiceClientWebSocketMessage' };
const WebServiceClientEditorReadyNotification: NotificationType<void> = { method: 'editorReady' };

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
    new WebServiceClientWebSocketForwarder(websocketUrl, messenger, messageParticipant, document, engineFileName, readOnly),
    messenger.onNotification(
      WebviewReadyNotification,
      () => messenger.sendNotification(InitializeConnectionRequest, messageParticipant, { file: engineFileName, readOnly }),
      { sender: messageParticipant }
    ),
    messenger.onNotification(WebServiceClientEditorReadyNotification, onReady, { sender: messageParticipant }),
    webviewPanel.onDidDispose(() => toDispose.dispose())
  );
  return messageParticipant;
};

class WebServiceClientWebSocketForwarder extends EditorWebSocketForwarder {
  constructor(
    websocketUrl: URL,
    messenger: Messenger,
    messageParticipant: MessageParticipant,
    document: TextDocument,
    engineFileName: string,
    private readonly readOnly: boolean
  ) {
    super(websocketUrl, 'ivy-webservice-lsp', messenger, messageParticipant, WebServiceClientWebSocketMessage, document, engineFileName);
  }

  protected override handleClientMessage(message: unknown) {
    if (isIntegrationRequest(message)) {
      if (this.readOnly) {
        logErrorMessage(l10n.t('Editor is read-only'));
        super.handleServerMessage(createJsonRpcErrorResponse(message, -32000, l10n.t('Editor is read-only')));
        return;
      }
      switch (message.method) {
        case 'integration/generate':
          void generateClient(message.params as WsGeneratorConfig, this.document).then(result => {
            const response = createJsonRpcSuccessResponse(message, result);
            super.handleServerMessage(response);
          });
          break;
        case 'integration/file/pick':
          void pickFile(message.params as FilePickRequest, this.document).then(result => {
            const response = createJsonRpcSuccessResponse(message, result);
            super.handleServerMessage(response);
          });
          break;
        default: {
          const response = noUnknownIntegrationMethod(message, message.method);
          super.handleServerMessage(response);
        }
      }
      return;
    }

    if (isAction<WebServiceActionArgs>(message)) {
      switch (message.params.actionId) {
        case 'openUrl':
          openUrlExternally(message.params.payload as string);
          break;
        default:
          noUnknownAction(message.params.actionId);
      }
    }
    super.handleClientMessage(message);
  }

  protected override handleServerMessage(message: string) {
    const obj = JSON.parse(message);
    if (hasEditorFileContent(obj) && !this.readOnly) {
      updateTextDocumentContent(this.document, obj.result).then(() => super.handleServerMessage(message));
    } else {
      super.handleServerMessage(message);
    }
  }
}

async function generateClient(codegen: WsGeneratorConfig, document: TextDocument): Promise<WsGeneratorResult> {
  const projectPath = path.dirname(path.dirname(document.uri.fsPath));

  try {
    const outputDir = `src_generated/ws/${codegen.clientName}`;

    const commandParts = [
      'mvn com.axonivy.ivy.tool.soap:cxf-client-codegen:generate-cxf-client -ntp',
      `"-Divy.generate.webservice.client.wsdl=${codegen.wsdlUrl}"`,
      `"-Divy.generate.webservice.client.output=${outputDir}"`,
      `"-Divy.generate.webservice.client.underscoreNames=${codegen.underscoreNames}"`,
      `"-Divy.generate.webservice.client.writeServiceInfo=true"`
    ];
    if (codegen.namespace?.trim()) {
      commandParts.push(`"-Divy.generate.webservice.client.namespace=${codegen.namespace}"`);
    }
    const command = commandParts.join(' ');

    await runMavenCommand(projectPath, command);

    await runJavaProjectConfigurationUpdate(document.uri);

    const serviceJson = path.join(projectPath, outputDir, 'service.json');
    const serviceContent = await promises.readFile(serviceJson, 'utf-8');
    const wsInfo = JSON.parse(serviceContent) as WsInfo;
    await promises.unlink(serviceJson).catch(error => {
      logErrorMessage(l10n.t('Could not delete generated service info file {0}: {1}', serviceJson, String(error)));
    });

    const successMessage = l10n.t('{0} web service client generated successfully', codegen.clientName);
    logInformationMessage(successMessage);
    return {
      success: true,
      message: successMessage,
      ...wsInfo
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : `${error}`;
    const failureMessage = l10n.t('Web service client generation failed: {0}', errorMessage);
    logErrorMessage(failureMessage);
    return {
      success: false,
      message: failureMessage
    } as WsGeneratorResult;
  }
}
