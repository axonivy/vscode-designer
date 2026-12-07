# Process Editor Architecture

The process editor is split between the VS Code extension (host and IDE integration) and a browser-based webview (diagram UI). The Ivy Engine provides the process model and language-server endpoints. The webview and extension have two logical communication paths: GLSP for the diagram and VS Code Messenger for editor services and commands.

## Overview

```mermaid
flowchart LR
    subgraph Webview["Process editor webview"]
        GLSP["GLSP client<br/>GLSPStarter + Ivy diagram modules"]
        Messenger["vscode-messenger-webview<br/>app messages"]
        Inscription["Inscription + Ivy Script"]
        Inscription --> Messenger
    end

    subgraph Extension["VS Code extension host"]
        Provider["ProcessEditorProvider"]
        Connector["ProcessVscodeConnector<br/>GLSP VS Code integration"]
        HostMessenger["Shared Messenger<br/>+ webview MessageParticipant"]
        Forwarders["WebSocketForwarder instances"]
        Provider --> Connector
        Provider --> HostMessenger
        HostMessenger --> Forwarders
    end

    subgraph Engine["Ivy Engine"]
        GLSPServer["GLSP server"]
        InscriptionLsp["Inscription LSP"]
        ScriptLsp["Ivy Script LSP"]
        WebIde["Web IDE control endpoint"]
    end

    GLSP <-->|"GLSP integration bridge"| Connector
    Connector <-->|"GLSP ActionMessages over JSON-RPC / WebSocket<br/>ivy-glsp-web-ide-process-editor"| GLSPServer

    Messenger <-->|"VS Code webview messaging<br/>Messenger notifications / requests"| HostMessenger
    Forwarders <-->|"WebSocket<br/>ivy-inscription-lsp"| InscriptionLsp
    Forwarders <-->|"WebSocket<br/>ivy-script-lsp"| ScriptLsp

    WebIde -->|"open-process request over ivy-web-ide-lsp"| Provider
```

The diagram distinguishes the **webview-to-extension GLSP integration bridge** from the **extension-to-engine GLSP WebSocket**. The language-server WebSockets are separate from both.

## Build and Webview Hosting

- `webviews/process-editor` is a Vite workspace package. Its build writes to `extension/dist/webviews/process-editor`.
- `extension/src/editors/webview-helper.ts` reads the build manifest, rewrites asset references for the VS Code webview, and applies the webview content security policy.
- `ProcessEditorProvider` registers the custom editor for `.p.json` documents and loads the built webview. It also sets up per-editor communication and saves through the GLSP custom-document provider.
- `webviews/process-editor/src/app.ts` creates the GLSP diagram container and composes Axon Ivy and Eclipse GLSP modules. Most of the process editor UI and domain behavior comes from the `@axonivy/process-editor*` dependencies rather than local webview source.

## Diagram / GLSP Path

1. `ProcessEditorProvider` creates a `SocketGlspVscodeServer` configured with the `ivy-glsp-web-ide-process-editor` endpoint and installs `ProcessVscodeConnector`.
2. The webview starts a GLSP client through `GLSPStarter`. GLSP's VS Code integration bridges its client and the extension's connector.
3. The connector communicates with the engine's GLSP server over the `ivy-glsp-web-ide-process-editor` WebSocket.
4. GLSP messages carry actions in `ActionMessage` envelopes (including a `clientId` and an action with a `kind`). GLSP uses JSON-RPC for client/server communication; actions may be one-way or request/response.
5. `ProcessVscodeConnector` customizes handling for VS Code concerns such as selection, navigation, breakpoints, loading status, and markers. It delegates other messages to the base connector. Breakpoints map between process element IDs and source lines; the provider snapshots and remaps them around saves.

## Inscription and Ivy Script Paths

The webview's `Messenger` and the extension's shared `Messenger` communicate over VS Code's webview message bridge. The extension receives messages for the specific editor through its `MessageParticipant`; this Messenger bridge is **not** an Ivy Engine WebSocket.

The connection handshake is:

1. After the model is requested, the webview sends the `connectionReady` notification.
2. The extension responds with an `initializeConnection` request.
3. The webview creates reader/writer connections with `toConnection(...)` and enables inscription.

After setup, the webview sends JSON-RPC language-server messages through Messenger notifications named `inscriptionWebSocketMessage` and `ivyScriptWebSocketMessage`. The extension's `WebSocketForwarder` instances forward those payloads to separate engine WebSockets: `ivy-inscription-lsp` and `ivy-script-lsp`. Responses travel back through the same forwarders and Messenger notifications to the webview. The Messenger method names are notification routes, not WebSocket endpoint names.

Not every Messenger message is forwarded to a language server. Some are handled in the extension, including save, theme, source-download, process-start, definition-navigation, and local inscription actions. The extension also augments Ivy Script completion and hover with Java information.

## Other Engine Connection

`WebIdeWebSocketProvider` opens a separate connection to `ivy-web-ide-lsp`. The engine can use it to request that the extension open a process editor. This control connection is distinct from the GLSP and language-server connections.

## Key Files

| Area | Files |
| --- | --- |
| Host custom editor and GLSP setup | `extension/src/editors/process-editor/process-editor-provider.ts` |
| GLSP-to-VS-Code behavior | `extension/src/editors/process-editor/process-vscode-connector.ts` |
| Breakpoint mapping | `extension/src/editors/process-editor/process-breakpoint-handler.ts` |
| Messenger and LSP forwarding | `extension/src/editors/process-editor/webview-communication.ts`, `extension/src/editors/websocket-forwarder.ts` |
| Webview GLSP composition and startup | `webviews/process-editor/src/app.ts`, `webviews/process-editor/src/startup.ts` |
| Webview-to-Messenger language connections | `webviews/process-editor/src/startup.ts`, `webviews/webview-common/src/connection.ts` |
| Build output location | `webviews/process-editor/vite.config.ts` |
