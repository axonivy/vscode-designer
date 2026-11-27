import { workspace, type LogOutputChannel } from 'vscode';
import {
  LanguageClient,
  RequestType,
  type ExecuteCommandParams,
  type LanguageClientOptions,
  type StreamInfo
} from 'vscode-languageclient/node';
import { createWebSocket, toSocketConnection } from '../../engine/ws-client';
import { onExecuteClientCommand } from './client-commands';

const ExecuteClientCommandRequest: RequestType<ExecuteCommandParams, unknown, void> = new RequestType('xml/executeClientCommand');

export const XhtmlLanguageClientProvider = (webSocketUrl: URL, outputChannel: LogOutputChannel) => {
  const serverOptions = (): Promise<StreamInfo> => {
    const webSocket = createWebSocket(new URL('ivy-xhtml-lsp', webSocketUrl));
    return new Promise((resolve, reject) => {
      webSocket.onopen = () => {
        const connection = toSocketConnection(webSocket);
        resolve(connection as unknown as StreamInfo);
      };
      webSocket.onerror = reject;
    });
  };

  const clientOptions: LanguageClientOptions = {
    outputChannel,
    documentSelector: [{ language: 'html', scheme: 'file', pattern: '**/*.xhtml' }],

    synchronize: {
      fileEvents: [
        workspace.createFileSystemWatcher('**/*.{d,p}.json'),
        workspace.createFileSystemWatcher('**/*.xhtml'),
        workspace.createFileSystemWatcher('**/jandex.idx')
      ]
    }
  };

  const languageClient = new LanguageClient('Axon Ivy XHTML Language Server', serverOptions, clientOptions);
  languageClient.onRequest(ExecuteClientCommandRequest, params => onExecuteClientCommand(languageClient, params));
  return languageClient;
};
