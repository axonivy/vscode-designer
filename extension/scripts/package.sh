#!/usr/bin/env bash
set -euo pipefail

vsix_package_name="${VSIX_PACKAGE_NAME:-${npm_package_name}}"
vsix_version="${VSIX_VERSION:-${npm_package_version/./}.$(date '+%Y%m%d%H')}"
vsix_file_name="${VSIX_FILE_NAME:-${vsix_package_name}-${vsix_version}.vsix}"

vsce package "$@" --no-update-package-json --no-git-tag-version --no-dependencies "$vsix_version" --out "$vsix_file_name"
