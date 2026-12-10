#!/bin/bash
set -e

if [ -z "$1" ]; then
  echo "Usage: $0 <version>"
  exit 1
fi

VERSION="$1"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/version-helper.sh"

NEXT_VERSION="$(to_next_version "$VERSION")"

mvn --batch-mode -f pom.xml versions:set versions:commit -DnewVersion="$VERSION" -DprocessAllModules=true

pnpm install
CURRENT_VERSION="$(node -p "require('./extension/package.json').version")"
pnpm run raise:version "$NEXT_VERSION"
if [[ "${CURRENT_VERSION%.*}" != "${NEXT_VERSION%.*}" ]]; then
  node scripts/update-designer-identity.mts "$NEXT_VERSION"
fi
pnpm install --no-frozen-lockfile
