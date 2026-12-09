#!/usr/bin/env bash

set -euo pipefail

# Launch the stable VS Code version used by the Playwright tests.


WORKSPACE_PATH="/workspace"
CACHE_DIR="/vscode"
DOWNLOAD_DIR="${CACHE_DIR}/download"
VSCODE_VERSION="1.149.0"
INSTALL_DIR="${CACHE_DIR}/install-${VSCODE_VERSION}"
EXTENSIONS_DIR="${CACHE_DIR}/extensions"
ARCHIVE_PATH="${DOWNLOAD_DIR}/vscode-stable-${VSCODE_VERSION}.tar.gz"
DOWNLOAD_URL="https://update.code.visualstudio.com/${VSCODE_VERSION}/linux-x64/stable"

mkdir -p "${DOWNLOAD_DIR}" "${INSTALL_DIR}" "${EXTENSIONS_DIR}"

CODE_BIN=""
if [[ -z "$(find "${INSTALL_DIR}" -mindepth 1 -print -quit 2>/dev/null)" ]]; then
	echo "Downloading VS Code ${VSCODE_VERSION} (stable)..."
	curl -fL "${DOWNLOAD_URL}" -o "${ARCHIVE_PATH}"

	echo "Extracting VS Code stable..."
	rm -rf "${INSTALL_DIR:?}"/*
	tar -xzf "${ARCHIVE_PATH}" -C "${INSTALL_DIR}"
fi

CODE_BIN="$(find "${INSTALL_DIR}" -type f -path '*/bin/code' -print -quit 2>/dev/null || true)"
if [[ -z "${CODE_BIN}" || ! -x "${CODE_BIN}" ]]; then
	echo "Unable to locate code in ${INSTALL_DIR}" >&2
	exit 1
fi

USER_DATA_DIR="/user-data"
echo "Using user-data-dir: ${USER_DATA_DIR}"
mkdir -p "${USER_DATA_DIR}"

declare -a CODE_GLOBAL_ARGS=()
if [[ "$(id -u)" -eq 0 ]]; then
	# Running Chromium/Electron as root requires no-sandbox and an explicit user-data-dir.
	CODE_GLOBAL_ARGS+=(--no-sandbox "--user-data-dir=${USER_DATA_DIR}")
fi

run_code() {
	"${CODE_BIN}" "${CODE_GLOBAL_ARGS[@]}" "$@"
}

echo "VS Code binary: ${CODE_BIN}"
if ! run_code --version >/tmp/code-version.txt 2>&1; then
	echo "VS Code binary preflight failed:" >&2
	cat /tmp/code-version.txt >&2 || true
	exit 1
fi
echo "VS Code version:"
cat /tmp/code-version.txt

echo "Installing Java Extension Pack ..."
run_code --install-extension vscjava.vscode-java-pack --extensions-dir "${EXTENSIONS_DIR}"
echo "Installing/updating Designer extension ..."
DESIGNER_VSIX_NAME="$(find /extension -maxdepth 1 -type f -name 'vscode-designer-*.vsix' -printf '%f\n' | sort -V | tail -n 1)"
if [[ -z "${DESIGNER_VSIX_NAME}" ]]; then
	echo "No Designer VSIX found in /extension" >&2
	exit 1
fi
echo "Installing ${DESIGNER_VSIX_NAME}"
DESIGNER_EXTENSION_ID="$(node -p "'axonivy.' + require('/extension/package.json').name")"
run_code --install-extension "/extension/${DESIGNER_VSIX_NAME}" --extensions-dir "${EXTENSIONS_DIR}"
if ! run_code --list-extensions --extensions-dir "${EXTENSIONS_DIR}" | grep -Fqx "${DESIGNER_EXTENSION_ID}"; then
	echo "Expected extension ${DESIGNER_EXTENSION_ID} is not installed in ${EXTENSIONS_DIR}" >&2
	exit 1
fi


# SETTINGS_DIR="$(mktemp -d -t vscode-settings-XXXXXX)"
mkdir -p "${USER_DATA_DIR}/User"
SETTINGS_FILE="${USER_DATA_DIR}/User/settings.json"

cat > "${SETTINGS_FILE}" << EOF
{
  "java.jdt.ls.java.home": "${JAVA_HOME:-}",
  "axonivy.localMcp.enabled": true,
  "axonivy.localMcp.host": "0.0.0.0",
  "axonivy.localMcp.port": 32140,
  "axonivy.localMcp.exposeAllTools": false
}
EOF

CODE_LOG="${USER_DATA_DIR}/code.log"
XVFB_ERROR_LOG="${USER_DATA_DIR}/xvfb-errors.log"
CODE_PID_FILE="${USER_DATA_DIR}/code.pid"
MCP_HEALTH_URL="http://127.0.0.1:32140/health"
MCP_START_TIMEOUT_SEC="30"

launch_vscode() {
	local -a args
	args=(
		--disable-dev-shm-usage
		--disable-telemetry
		--disable-gpu
		--no-sandbox
		--disable-updates
		--skip-welcome
		--skip-release-notes
		--disable-workspace-trust
		--verbose
		"--extensions-dir=${EXTENSIONS_DIR}"
		"--user-data-dir=${USER_DATA_DIR}"
		"${WORKSPACE_PATH}"
	)

	if [[ -z "${DISPLAY:-}" ]]; then
		if ! command -v xvfb-run >/dev/null 2>&1; then
			echo "DISPLAY is unset and xvfb-run is not available; cannot launch VS Code UI process." >&2
			exit 1
		fi
		xvfb-run -e "${XVFB_ERROR_LOG}" -a --server-args='-screen 0 1920x1080x24' "${CODE_BIN}" "${args[@]}" >> "${CODE_LOG}" 2>&1 &
		return
	fi

	"${CODE_BIN}" "${args[@]}" >> "${CODE_LOG}" 2>&1 &
}

echo "Launching VS Code stable..."
echo "Workspace: ${WORKSPACE_PATH}"
echo "Extensions dir: ${EXTENSIONS_DIR}"
echo "User data dir: ${USER_DATA_DIR}"
echo "Log file: ${CODE_LOG}"
echo "Xvfb error log: ${XVFB_ERROR_LOG}"

rm -f "${CODE_LOG}"
rm -f "${XVFB_ERROR_LOG}"
launch_vscode
VSCODE_PID=$!
echo "VS Code launcher PID: ${VSCODE_PID}"
echo "${VSCODE_PID}" > "${CODE_PID_FILE}"
echo "PID file: ${CODE_PID_FILE}"
echo "Process snapshot right after launch:"
pgrep -af "${CODE_BIN}|Code|electron" || true

wait_for_mcp() {
	local seen_vscode_process=0
	local deadline=$((SECONDS + MCP_START_TIMEOUT_SEC))
	while (( SECONDS < deadline )); do
		if curl -fsS "${MCP_HEALTH_URL}" >/dev/null 2>&1; then
			return 0
		fi

		# code may hand off to a child process and exit quickly.
		# Track real VS Code processes tied to this user-data-dir before deciding failure.
		if pgrep -af "${CODE_BIN}|Code|electron" | grep -F -- "--user-data-dir=${USER_DATA_DIR}" >/dev/null 2>&1; then
			seen_vscode_process=1
		elif kill -0 "${VSCODE_PID}" 2>/dev/null; then
			seen_vscode_process=1
		elif (( seen_vscode_process == 1 )); then
			echo "VS Code process disappeared before MCP became available." >&2
			return 1
		fi

		sleep 2
	done
	echo "Timed out after ${MCP_START_TIMEOUT_SEC}s waiting for ${MCP_HEALTH_URL}" >&2
	return 1
}

if ! wait_for_mcp; then
	echo "==== VS Code process status ===="
	ps -fp "${VSCODE_PID}" || true
	pgrep -af "${CODE_BIN}|Code|electron" || true

	echo "==== code.log (tail) ===="
	tail -n 200 "${CODE_LOG}" || true

	echo "==== xvfb-errors.log (tail) ===="
	tail -n 200 "${XVFB_ERROR_LOG}" || true

	echo "==== exthost logs (tail) ===="
	LATEST_EXT_LOG_DIR="$(find "${USER_DATA_DIR}/logs" -type d -path '*/window*/exthost' 2>/dev/null | sort | tail -n 1 || true)"
	if [[ -n "${LATEST_EXT_LOG_DIR}" ]]; then
		find "${LATEST_EXT_LOG_DIR}" -maxdepth 2 -type f -name '*.log' -print -exec tail -n 80 {} \; || true
	else
		echo "No exthost logs found under ${USER_DATA_DIR}/logs"
	fi

	echo "==== display/xvfb diagnostics ===="
	echo "DISPLAY=${DISPLAY:-<unset>}"
	command -v xvfb-run >/dev/null 2>&1 && xvfb-run --help >/dev/null 2>&1 && echo "xvfb-run available" || echo "xvfb-run not available"
	command -v Xvfb >/dev/null 2>&1 && echo "Xvfb binary available" || echo "Xvfb binary not available"
	command -v xauth >/dev/null 2>&1 && echo "xauth binary available" || echo "xauth binary not available"

	exit 1
fi

echo "MCP health endpoint is reachable at ${MCP_HEALTH_URL}"
curl -fsS "${MCP_HEALTH_URL}"
