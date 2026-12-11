import type { ExtensionContext } from 'vscode';
import { window } from 'vscode';
import { registerOpenConfigEditorCmd } from '../command-helper';
import { OpenActionEditorProvider } from '../open-action-editor-provider';
import { DatabaseWebSocketMessage, setupCommunication } from './webview-communication';

export class DatabaseEditorProvider extends OpenActionEditorProvider {
  static readonly viewType = 'ivy.databaseEditor';

  private constructor(context: ExtensionContext, websocketUrl: URL) {
    super(context, websocketUrl, 'database-editor', setupCommunication, DatabaseWebSocketMessage);
  }

  static register(context: ExtensionContext, websocketUrl: URL) {
    const provider = new DatabaseEditorProvider(context, websocketUrl);
    registerOpenConfigEditorCmd('ivyEditor.openDatabaseEditor', context, 'databases.yaml', (uri, message) =>
      provider.onOpenMessage(uri, message)
    );
    return window.registerCustomEditorProvider(DatabaseEditorProvider.viewType, provider);
  }
}
