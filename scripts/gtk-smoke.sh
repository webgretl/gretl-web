#!/bin/bash
# GTK smoke test (chunk S6): builds the GIMP port's test-gtk.c with its build-test.sh against
# $GW/prefix and runs it in headless Chrome. Output: $GW/t/web (the test site),
# $GW/t/gtk-smoke.png (screenshot), $GW/t/gtk-smoke.log (browser console).
# Usage: GW=<workdir> scripts/gtk-smoke.sh   (after scripts/ci-setup.sh and the deps2 prefix)
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export GW=${GW:?set GW to a working directory}
chmod +x "$GW"/port/*.sh "$GW"/port/bin/*
"$GW/port/build-test.sh" > "$GW/build-test.log" 2>&1 || { grep -n 'error:\|undefined symbol' "$GW/build-test.log" | head -30; tail -20 "$GW/build-test.log"; exit 1; }
ls -la "$GW/t/web"
"$GW/node25/node_modules/node/bin/node" "$ROOT/tests/gtk-smoke.mjs"
