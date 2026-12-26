#!/bin/bash
# E1: builds tests/numeric-smoke.c against $GW/prefix with the port's flags and runs it in Node.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"
mkdir -p "$GW/t"
emcc $CFLAGS "$ROOT/tests/numeric-smoke.c" -o "$GW/t/numeric-smoke.js" $LDFLAGS \
  -lopenblas -lfftw3 -lmpfr -lgmp -lm 2>&1 | tee "$GW/t/numeric-smoke-build.log"
[ "${PIPESTATUS[0]}" = 0 ] || exit 1
grep -i 'signature mismatch' "$GW/t/numeric-smoke-build.log" && { echo "FAIL: function signature mismatch"; exit 1; }
"$NODE25" "$GW/t/numeric-smoke.js"
