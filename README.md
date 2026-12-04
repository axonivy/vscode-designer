[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/axonivy/vscode-designer)

# VS Code extension

[![translation-status](https://hosted.weblate.org/widget/axonivy/vscode-designer-welcome/svg-badge.svg)](https://hosted.weblate.org/engage/axonivy/)

The available VS Code extension can be found under `/extension`.

## Build & Package

- `pnpm install`: install all packages
- `pnpm run build`: build the extension and webviews
- `pnpm run package`: package the extension as .vsix file

### Generate REST Client from Axon Ivy OpenAPI

To access the REST API of the engine and the market, we generate the Axios client from OpenAPI. To retreive the current OpenAPI specifications, you can run the following command (Maven needed):

```shellscript
pnpm run openapi
```

This will run `"openapi:download"` and `"openapi:codegen"`, which will download the most recent OpenAPI specification with and generate the Axios client under `extension/src/engine/api/generated` and `extension/src/market/api/generated`.
The OpenAPI specifications generated are from the last successful build of a releasing branch. You can also load the file from https://jenkins.ivyteam.io/job/core_openapi/.

If you're working on a feature branch and want to generate the clients from a manually generated OpenAPI specification, you can

- download the OpenAPI specification from the engine and place it under `target/engine/openapi.json` and then run:
- `pnpm run openapi:codegen`

## Debugging the extension

Make sure that:

- all packages are installed, i.e. run `pnpm install`
- webviews are built, i.e. run `pnpm build`

Then simply start the `Run Extension` launch config, which will also activate the watch mode for the extension. If you want to watch webviews, manually run the watch script for the webview you want to watch.

## Connect to another Ivy Engine

If you do not want to use the embedded engine as backend, you can define an alternative under `VS Code Settings / Axon Ivy`. Simply uncheck `Engine: Run By Extension` and set `Engine: Url` you want to use.

## MCP setup for third-party harness

You can expose the extension AI tools through an MCP
and connect your favorite AI harness to that local endpoint.

We tested this with Claude and Copilot CLI, but it should work with other vendors as well.
For MCP setup instructions, see [mcp.md](doc/mcp/mcp.md).

## Integration Tests

Playwright tests can be executed against VSCode Insiders.
Make sure that an Engine is running on localhost:8080. It will be used as the backend for testing.

- `pnpm run test:playwright:download:vscode`: download latest VSCode Insiders
- `pnpm run test:playwright`: run all tests against electron app

### Run Playwright tests against code-server in Docker

The Playwright Docker image includes the browsers, Java, Maven, and (when enabled) code-server. These steps start code-server with this checkout and its packaged Designer extension, so Playwright tests can be run from the host, including from the VS Code Playwright Test Explorer.

Build/package the extension first so there is a `.vsix` to install:

```sh
pnpm install
pnpm run build
pnpm run package
```

Build the image from the repository root:

```sh
docker build \
  --file build/Dockerfile.playwright \
  --build-arg INSTALL_CODE_SERVER=true \
  --tag vscode-designer-playwright:local \
  .
```

Start code-server on port 3000:

```sh
# Playwright creates temporary workspaces under this directory on the host.
# Mount it at the same path so code-server in Docker can open those workspaces.
TMP_DIR="$(node -e 'process.stdout.write(require("fs").realpathSync(require("os").tmpdir()))')"

docker run --detach \
  --name playwright-code-server \
  --publish 127.0.0.1:3000:3000 \
  --volume "$PWD:/workspace" \
  --volume "$TMP_DIR:$TMP_DIR" \
  --workdir /workspace \
  -e VSCODE_PROXY_URI= \
  vscode-designer-playwright:local \
  sh -lc 'code-server --install-extension vscjava.vscode-java-pack && \
    code-server --install-extension "$(ls -t /workspace/extension/*.vsix | head -n 1)" && \
    exec code-server /workspace --bind-addr 0.0.0.0:3000 --auth none \
      --disable-telemetry --disable-update-check --disable-workspace-trust'
```

The temporary-directory mount is important when tests run on the host: they copy fixture projects into the host temp directory and pass that path to code-server. Without the matching mount, code-server reports that the workspace does not exist. Port 3000 is bound to localhost and code-server authentication is disabled, so do not change the port binding to a public interface unless you configure authentication.

Check startup with `docker logs -f playwright-code-server`, then open `http://localhost:3000`. To stop and remove the container:

```sh
docker rm --force playwright-code-server
```

To use the VS Code Playwright Test Explorer, close the current VS Code instance and launch it with the flag so the test runner inherits it:

```sh
RUN_IN_BROWSER=true code .
```

Then run tests from the Playwright Test Explorer. You can also run them from a terminal in the repository root:

```sh
RUN_IN_BROWSER=true pnpm run test:playwright:browser
```

The tests connect to the host-published code-server at `localhost:3000`. From inside the container, `localhost` refers to the container; use `host.docker.internal` to connect to a service running on the host (for example, an Engine on port 8080).
