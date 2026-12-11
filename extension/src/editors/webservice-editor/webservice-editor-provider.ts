import { window, type ExtensionContext } from 'vscode';
import { registerOpenConfigEditorCmd } from '../command-helper';
import { OpenActionEditorProvider } from '../open-action-editor-provider';
import { setupCommunication, WebServiceClientWebSocketMessage } from './webview-communication';

export class WebServiceEditorProvider extends OpenActionEditorProvider {
  static readonly viewType = 'ivy.webServiceClientEditor';

  private constructor(context: ExtensionContext, websocketUrl: URL) {
    super(context, websocketUrl, 'webservice-editor', setupCommunication, WebServiceClientWebSocketMessage);
  }

  static register(context: ExtensionContext, websocketUrl: URL) {
    const provider = new WebServiceEditorProvider(context, websocketUrl);
    registerOpenConfigEditorCmd('ivyEditor.openWebServiceClientEditor', context, 'webservice-clients.yaml', (uri, message) =>
      provider.onOpenMessage(uri, message)
    );
    return window.registerCustomEditorProvider(WebServiceEditorProvider.viewType, provider);
  }
}
