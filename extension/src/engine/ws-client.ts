import { l10n } from 'vscode';
import { WebSocketMessageReader, WebSocketMessageWriter, type IWebSocket } from 'vscode-ws-jsonrpc';
import { logErrorMessage } from '../base/logging-util';

export const toSocketConnection = (webSocket: WebSocket) => {
  const socket = toSocket(webSocket);
  const reader = new WebSocketMessageReader(socket);
  const writer = new WebSocketMessageWriter(socket);
  return { reader, writer };
};

export const createWebSocket = (url: URL) => {
  const webSocket = new WebSocket(url);
  webSocket.onclose = event => {
    if (event.code !== 1000) {
      logErrorMessage(
        l10n.t('WebSocket connection to {0} closed abnormally (code: {1}, reason: {2})', url.toString(), event.code, event.reason)
      );
    }
  };
  return webSocket;
};

const toSocket = (webSocket: WebSocket): IWebSocket => {
  return {
    $type: 'IWebSocket',
    send: content => webSocket.send(content),
    onMessage: cb => {
      webSocket.onmessage = event => cb(event.data);
    },
    onError: cb => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      webSocket.onerror = (event: any) => {
        if (Object.hasOwn(event, 'message')) {
          cb(event.message);
        }
      };
    },
    onClose: cb => {
      webSocket.onclose = event => cb(event.code, event.reason);
    },
    dispose: () => webSocket.close()
  };
};
