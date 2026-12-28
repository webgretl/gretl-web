#!/bin/bash
# E5: builds gretlcli for Node (after gretl-build.sh and gretl-plugins.sh) and checks an OLS script
# against native gretl (Ubuntu's gretl package, installed here).
# readline: runtime/readline-stub (no line editing; configure keeps have_readline=no).
# Node: -sNODERAWFS=1 (real filesystem), runtime/node-env.js passes GRETL_HOME/HOME from the shell.
# Output: $GW/gretl-out/gretlcli.{js,wasm}; logs in $GW/t.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"
B=$GW/build/gretl O=$GW/gretl-out T=$GW/t RL=$ROOT/runtime/readline-stub
mkdir -p "$T"
make -C "$B/cli" .deps gretlcli.o READLINE_CFLAGS="-I$RL" > "$T/cli-build.log" 2>&1 || { grep -E 'error' "$T/cli-build.log" | head -20; echo "FAIL: gretlcli.o"; exit 1; }
emcc $CFLAGS -I"$RL" -c "$RL/readline-stub.c" -o "$T/readline-stub.o"
NODEFLAGS="-sNODERAWFS=1 -sENVIRONMENT=node -sEXIT_RUNTIME=1 -sDEFAULT_LIBRARY_FUNCS_TO_INCLUDE=\$ENV \
  --pre-js $ROOT/runtime/node-env.js \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=8MB \
  -sALLOW_TABLE_GROWTH=1 --js-library $GW/port/runtime/library_gw.js \
  $O/libgretlplugins.a $O/libgretl-1.0.a -lopenblas -lfftw3 -lmpfr -lgmp \
  $(pkg-config --libs libxml-2.0 glib-2.0 json-glib-1.0 | sed s/-pthread//g) -lz -lm -lc++ -lc++abi"
emcc $CFLAGS "$B/cli/gretlcli.o" "$T/readline-stub.o" "$O/modtab.o" "$O/gwdl.o" -o "$O/gretlcli.js" $LDFLAGS $NODEFLAGS \
  > "$T/cli-link.log" 2>&1 || { grep -E 'error|undefined' "$T/cli-link.log" | head -30; echo "FAIL: link"; exit 1; }
if grep -q 'signature mismatch' "$T/cli-link.log"; then grep -A2 'signature mismatch' "$T/cli-link.log" | head -30; echo "FAIL: signature mismatches"; exit 1; fi
echo "gretlcli.wasm: $(stat -c %s "$O/gretlcli.wasm") bytes"

# tests/nistcheck (E6 harness): gretl's NIST linear-regression checker, linked the same way
emcc $CFLAGS -DSTANDALONE -I"$GW/gretl/lib/src" $(pkg-config --cflags glib-2.0 libxml-2.0 | sed s/-pthread//g) \
  -c "$GW/gretl/tests/nistcheck.c" -o "$T/nistcheck.o"
emcc $CFLAGS "$T/nistcheck.o" "$O/modtab.o" "$O/gwdl.o" -o "$O/nistcheck.js" $LDFLAGS $NODEFLAGS \
  > "$T/nistcheck-link.log" 2>&1 || { grep -E 'error|undefined' "$T/nistcheck-link.log" | head -20; echo "FAIL: nistcheck link"; exit 1; }
if grep -q 'signature mismatch' "$T/nistcheck-link.log"; then grep -A2 'signature mismatch' "$T/nistcheck-link.log" | head; echo "FAIL: signature mismatches"; exit 1; fi

# run: wasm gretlcli in Node vs native gretlcli
sed "s|DATADIR|$GW/gretl/share|" "$ROOT/tests/e5-ols.inp" > "$T/ols-wasm.inp"
sed "s|DATADIR|$GW/gretl/share|" "$ROOT/tests/e5-ols.inp" > "$T/ols-native.inp"   # same input file: Ubuntu ships the textbook data separately
export GRETL_HOME=$GW/gretl/share/ HOME=$T/home; mkdir -p "$HOME"
( cd "$T" && timeout 120 "$NODE25" "$O/gretlcli.js" -b ols-wasm.inp ) > "$T/ols-wasm.out" 2>&1 || { tail -30 "$T/ols-wasm.out"; echo "FAIL: wasm gretlcli"; exit 1; }
unset GRETL_HOME
( cd "$T" && gretlcli -b ols-native.inp ) > "$T/ols-native.out" 2>&1 || { tail -20 "$T/ols-native.out"; echo "FAIL: native gretlcli"; exit 1; }
echo "--- wasm gretlcli output:"; cat "$T/ols-wasm.out"
python3 -I "$ROOT/tests/compare-model.py" "$T/ols-native.out" "$T/ols-wasm.out"

# P10: programs gretl can't run in the browser (foreign blocks, X-13ARIMA) fail with a clear message
export GRETL_HOME=$GW/gretl/share/
for t in foreign x13; do
  sed "s|DATADIR|$GW/gretl/share|" "$ROOT/tests/p10-$t.inp" > "$T/p10-$t.inp"
  rc=0; ( cd "$T" && timeout 120 "$NODE25" "$O/gretlcli.js" -b "p10-$t.inp" ) > "$T/p10-$t.out" 2>&1 || rc=$?   # an error is expected
  echo "--- p10-$t (exit $rc):"; tail -8 "$T/p10-$t.out"
  grep -q "in the browser version of gretl" "$T/p10-$t.out" || { echo "FAIL: p10-$t: no clear message"; exit 1; }
  grep -q "Failed to fork" "$T/p10-$t.out" && { echo "FAIL: p10-$t: Failed to fork"; exit 1; }
done
unset GRETL_HOME
echo "P10 stubs: OK"
