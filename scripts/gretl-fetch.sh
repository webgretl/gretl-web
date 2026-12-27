#!/bin/bash
# Fetches gretl at GRETL_COMMIT into $GW/gretl (once) and applies patches/gretl/*.patch.
# Used by the wasm build (gretl-configure.sh) and the native reference build (native-gretl.sh).
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
. "$ROOT/vendor/VERSIONS"
: "${GW:?}"
S=$GW/gretl
[ -d "$S/.git" ] && exit 0
git init -q "$S"
git -C "$S" fetch -q --depth 1 "$GRETL_REPO" "$GRETL_COMMIT"
git -C "$S" checkout -q FETCH_HEAD
for p in "$ROOT"/patches/gretl/*.patch; do [ -f "$p" ] && { echo "patch: $(basename "$p")"; git -C "$S" apply --whitespace=nowarn "$p"; }; done
exit 0
