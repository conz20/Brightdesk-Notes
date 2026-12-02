#!/bin/sh
# Source from the Brightdesk project root to install (when needed) and activate
# the exact project Node.js runtime in the current shell.

if [ ! -f package.json ] || [ ! -f scripts/install-node26.sh ]; then
  echo "Run this from the Brightdesk project root, for example: . ./scripts/use-node26.sh" >&2
  return 1 2>/dev/null || exit 1
fi

if command -v node >/dev/null 2>&1 && [ "$(node --version 2>/dev/null || true)" = "v26.14.0" ]; then
  node scripts/check-node26.js
  return 0 2>/dev/null || exit 0
fi

if ! sh scripts/install-node26.sh; then
  return 1 2>/dev/null || exit 1
fi
. scripts/activate-node26.sh || return 1 2>/dev/null || exit 1
