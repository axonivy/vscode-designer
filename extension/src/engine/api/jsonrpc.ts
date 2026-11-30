import { BaseRpcClient, createMessageConnection, type Connection, type Disposable } from '@axonivy/jsonrpc';
import type { HdBean, ProcessBean } from './generated/client';
import { Callback, type WebIdeClient } from './jsonrpc-protocol';

export interface WebIdeOnRequestTypes {
  openProcessEditor: [ProcessBean, Promise<boolean>];
  openFormEditor: [HdBean, Promise<boolean>];
  openXhtmlEditor: [OpenXhtmlEditorArgs, Promise<boolean>];
}

export type OpenXhtmlEditorArgs = { bean: HdBean; selection?: string };

export type AnimationSettings = {
  animate: boolean;
  speed: number;
  mode: string;
};

export interface WebIdeNotificationTypes {
  animationSettings: [AnimationSettings];
}

export interface WebIdeRequestTypes {
  initialize: [string, boolean];
}

export class WebIdeClientJsonRpc extends BaseRpcClient implements WebIdeClient {
  onOpenProcessEditor = new Callback<ProcessBean, Promise<boolean>>();
  onOpenFormEditor = new Callback<HdBean, Promise<boolean>>();
  onOpenXhtmlEditor = new Callback<OpenXhtmlEditorArgs, Promise<boolean>>();
  protected override setupConnection(): void {
    super.setupConnection();
    this.toDispose.push(this.onOpenProcessEditor);
    this.toDispose.push(this.onOpenFormEditor);
    this.toDispose.push(this.onOpenXhtmlEditor);
    this.onRequest('openProcessEditor', data => this.onOpenProcessEditor.call(data) ?? Promise.resolve(false));
    this.onRequest('openFormEditor', data => this.onOpenFormEditor.call(data) ?? Promise.resolve(false));
    this.onRequest('openXhtmlEditor', data => this.onOpenXhtmlEditor.call(data) ?? Promise.resolve(false));
  }

  initialize(workspaceId: string) {
    return this.sendRequest('initialize', workspaceId);
  }

  animationSettings(settings: AnimationSettings) {
    return this.sendNotification('animationSettings', settings);
  }

  sendNotification<K extends keyof WebIdeNotificationTypes>(command: K, args: WebIdeNotificationTypes[K][0]) {
    return args === undefined ? this.connection.sendNotification(command) : this.connection.sendNotification(command, args);
  }

  sendRequest<K extends keyof WebIdeRequestTypes>(command: K, args?: WebIdeRequestTypes[K][0]): Promise<WebIdeRequestTypes[K][1]> {
    return args === undefined ? this.connection.sendRequest(command) : this.connection.sendRequest(command, args);
  }

  onRequest<K extends keyof WebIdeOnRequestTypes>(
    kind: K,
    listener: (args: WebIdeOnRequestTypes[K][0]) => WebIdeOnRequestTypes[K][1]
  ): Disposable {
    return this.connection.onRequest(kind, listener);
  }

  public static async startClient(connection: Connection): Promise<WebIdeClient> {
    const messageConnection = createMessageConnection(connection.reader, connection.writer);
    const client = new WebIdeClientJsonRpc(messageConnection);
    client.start();
    connection.reader.onClose(() => client.stop());
    return client;
  }
}
