import type { ExtensionContext } from 'vscode';
import { window } from 'vscode';
import { registerOpenConfigEditorCmd } from '../command-helper';
import { OpenActionEditorProvider } from '../open-action-editor-provider';
import { RestClientWebSocketMessage, setupCommunication } from './webview-communication';

export class RestClientEditorProvider extends OpenActionEditorProvider {
  static readonly viewType = 'ivy.restClientEditor';

  private constructor(context: ExtensionContext, websocketUrl: URL) {
    super(context, websocketUrl, 'restclient-editor', setupCommunication, RestClientWebSocketMessage);
  }

  static register(context: ExtensionContext, websocketUrl: URL) {
    const provider = new RestClientEditorProvider(context, websocketUrl);
    registerOpenConfigEditorCmd('ivyEditor.openRestClientEditor', context, 'rest-clients.yaml', (uri, message) =>
      provider.onOpenMessage(uri, message)
    );
    return window.registerCustomEditorProvider(RestClientEditorProvider.viewType, provider);
  }
}
