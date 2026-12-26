#!/bin/bash
# E1: builds tests/numeric-smoke.c against $GW/prefix with the port's flags and runs it in Node.
# Also links all of libopenblas.a once to list every function signature mismatch inside it
# ($GW/t/openblas-mismatches.txt); any mismatch fails the test (wasm traps on such calls).
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"
T=$GW/t; mkdir -p "$T"
# memory settings as in the port's link.sh: OpenBLAS allocates a large work buffer on first use,
# which the default fixed 16 MB heap can't hold (Aborted(OOM) in run 52020154017)
MEM="-sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=2MB"
echo 'int main(void){return 0;}' > "$T/empty.c"
emcc $CFLAGS "$T/empty.c" -o "$T/whole.js" $LDFLAGS -Wl,--whole-archive -lopenblas -Wl,--no-whole-archive \
  > "$T/openblas-whole.log" 2>&1 || { tail -20 "$T/openblas-whole.log"; echo "FAIL: whole-archive link"; exit 1; }
grep -o 'signature mismatch: [A-Za-z0-9_]*' "$T/openblas-whole.log" | awk '{print $3}' | sort -u > "$T/openblas-mismatches.txt"
echo "OpenBLAS: $(wc -l < "$T/openblas-mismatches.txt") symbols with signature mismatches"
[ -s "$T/openblas-mismatches.txt" ] && { tr '\n' ' ' < "$T/openblas-mismatches.txt"; echo; echo "FAIL: signature mismatches"; exit 1; }

emcc $CFLAGS -DWITH_LAPACK "$ROOT/tests/numeric-smoke.c" -o "$T/numeric-smoke.js" $LDFLAGS $MEM \
  -lopenblas -lfftw3 -lmpfr -lgmp -lm > "$T/numeric-smoke-build.log" 2>&1 || { cat "$T/numeric-smoke-build.log"; exit 1; }
if grep -q 'signature mismatch' "$T/numeric-smoke-build.log"; then grep -A2 'signature mismatch' "$T/numeric-smoke-build.log"; echo "FAIL: signature mismatch"; exit 1; fi
"$NODE25" "$T/numeric-smoke.js"
