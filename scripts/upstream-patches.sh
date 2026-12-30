#!/bin/bash
# P17: packages the gretl patches we propose upstream as a `git am` series in upstream/gretl/.
# Source of truth: patches/gretl/ (change a patch there, then rerun this). The header of each patch
# becomes the commit message. General C fixes come first, then the small __EMSCRIPTEN__ blocks.
# Patches 0012-0017 are left out: they only make sense with this project's runtime (upstream/README.md).
# Usage: scripts/upstream-patches.sh <gretl git checkout> [base commit, default GRETL_COMMIT]
# Works in a temporary worktree; the checkout's own files and branches are not changed.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd); . "$ROOT/vendor/VERSIONS"
SRC=${1:?gretl git checkout}; BASE=${2:-$GRETL_COMMIT}; OUT=$ROOT/upstream/gretl
SERIES="0002 0008 0009 0010 0011 0001 0003 0004 0005 0006 0007"
T=$(mktemp -d); trap 'git -C "$SRC" worktree remove --force "$T/w" 2>/dev/null; rm -rf "$T"' EXIT
git -C "$SRC" worktree add -q --detach "$T/w" "$BASE"
# a no-reply author: these files are public (whoever sends the series sets their own name and address)
N=gretl-web E=webgretl@users.noreply.github.com
for n in $SERIES; do
  p=$(ls "$ROOT"/patches/gretl/$n-*.patch)
  awk '/^(diff --git|--- )/{exit}{print}' "$p" > "$T/msg"
  git -C "$T/w" apply --index --whitespace=nowarn "$p"
  # committer date fixed, so that a rerun gives identical files
  GIT_AUTHOR_DATE='2026-12-30T00:00:00Z' GIT_COMMITTER_DATE='2026-12-30T00:00:00Z' \
    git -C "$T/w" -c user.name="$N" -c user.email="$E" commit -q --cleanup=whitespace -F "$T/msg"
done
mkdir -p "$OUT"; rm -f "$OUT"/*.patch
git -C "$T/w" format-patch -q --no-signature --zero-commit -o "$OUT" "$BASE"
ls "$OUT"
