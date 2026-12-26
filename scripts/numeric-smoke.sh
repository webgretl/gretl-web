#!/bin/bash
# E1: builds tests/numeric-smoke.c against $GW/prefix with the port's flags and runs it in Node.
# Also links all of libopenblas.a once to list every function signature mismatch inside it
# ($GW/t/openblas-mismatches.txt; informational until chunk E1b fixes them).
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"
T=$GW/t; mkdir -p "$T"
echo 'int main(void){return 0;}' > "$T/empty.c"
emcc $CFLAGS "$T/empty.c" -o "$T/whole.js" $LDFLAGS -Wl,--whole-archive -lopenblas -Wl,--no-whole-archive \
  > "$T/openblas-whole.log" 2>&1 || echo "(whole-archive link failed; expected while mismatches remain)"
grep -o 'signature mismatch: [A-Za-z0-9_]*' "$T/openblas-whole.log" | awk '{print $3}' | sort -u > "$T/openblas-mismatches.txt"
echo "OpenBLAS: $(wc -l < "$T/openblas-mismatches.txt") symbols with signature mismatches (list: openblas-mismatches.txt)"

emcc $CFLAGS "$ROOT/tests/numeric-smoke.c" -o "$T/numeric-smoke.js" $LDFLAGS \
  -lopenblas -lfftw3 -lmpfr -lgmp -lm > "$T/numeric-smoke-build.log" 2>&1 || { cat "$T/numeric-smoke-build.log"; exit 1; }
if grep -q 'signature mismatch' "$T/numeric-smoke-build.log"; then grep -A2 'signature mismatch' "$T/numeric-smoke-build.log"; echo "FAIL: signature mismatch"; exit 1; fi
"$NODE25" "$T/numeric-smoke.js"
