#!/bin/bash
# E8: builds the browser console (after gretl-build.sh, gretl-plugins.sh and gretl-cli.sh) and tests
# the session API in Node.
#   module: runtime/web_session.c (gretlcli.c with a persistent session) -> gretl-web.{js,wasm,data}
#   data:   gretl's share tree (`make -C share install`) and plugin data (PLUGIN_DATA in plugin/Makefile),
#           preloaded at their installed paths under the prefix /gretl
#   page:   web/console/* copied next to the module
# Output: $GW/gretl-out/web/ (a static site); logs in $GW/t.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"
B=$GW/build/gretl O=$GW/gretl-out T=$GW/t W=$GW/gretl-out/web RL=$ROOT/runtime/readline-stub
mkdir -p "$T" "$W"

# installed data tree, staged as $ST/gretl/...
ST=$T/web-stage; rm -rf "$ST"
make -C "$B/share" install DESTDIR="$ST" HOSTCC=gcc > "$T/web-share.log" 2>&1 || { tail -20 "$T/web-share.log"; echo "FAIL: share install"; exit 1; }
[ -f "$B/print.mk" ] || printf 'print-%%:\n\t@echo $($*)\n' > "$B/print.mk"
mkdir -p "$ST/gretl/lib/gretl-gtk2/data"
for f in $(make -s -C "$B/plugin" -f Makefile -f "$B/print.mk" print-PLUGIN_DATA); do
  cp "$GW/gretl/plugin/data/$f" "$ST/gretl/lib/gretl-gtk2/data/"
done
echo "data: $(du -sh "$ST/gretl/share/gretl" | cut -f1) share, $(ls "$ST/gretl/lib/gretl-gtk2/data" | wc -l) plugin data files"

# web_session.o, compiled by gretl's cli/Makefile with gretlcli's flags
cp "$ROOT/runtime/web_session.c" "$B/cli/"
make -C "$B/cli" web_session.o READLINE_CFLAGS="-I$RL -I$GW/gretl/cli" > "$T/web-build.log" 2>&1 || { grep -E 'error' "$T/web-build.log" | head -20; echo "FAIL: web_session.o"; exit 1; }

WEBFLAGS="-sENVIRONMENT=web,worker,node -sMODULARIZE=1 -sEXPORT_NAME=createGretl -sEXIT_RUNTIME=0 --no-entry \
  -sEXPORTED_FUNCTIONS=_gw_init,_gw_run,_gw_workdir -sEXPORTED_RUNTIME_METHODS=ccall,FS \
  -sDEFAULT_LIBRARY_FUNCS_TO_INCLUDE=\$ENV -sFORCE_FILESYSTEM=1 --pre-js $ROOT/runtime/web-env.js \
  --preload-file $ST/gretl@/gretl \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=8MB \
  -sALLOW_TABLE_GROWTH=1 --js-library $GW/port/runtime/library_gw.js \
  $O/libgretlplugins.a $O/libgretl-1.0.a -lopenblas -lfftw3 -lmpfr -lgmp \
  $(pkg-config --libs libxml-2.0 glib-2.0 json-glib-1.0 | sed s/-pthread//g) -lz -lm -lc++ -lc++abi"
emcc $CFLAGS "$B/cli/web_session.o" "$T/readline-stub.o" "$O/modtab.o" "$O/gwdl.o" -o "$W/gretl-web.js" $LDFLAGS $WEBFLAGS \
  > "$T/web-link.log" 2>&1 || { grep -E 'error|undefined' "$T/web-link.log" | head -30; echo "FAIL: link"; exit 1; }
if grep -q 'signature mismatch' "$T/web-link.log"; then grep -A2 'signature mismatch' "$T/web-link.log" | head -30; echo "FAIL: signature mismatches"; exit 1; fi
cp "$ROOT"/web/console/* "$W/"
ls -l "$W" | awk 'NR>1 {print $5, $9}'

# session API in Node: persistence across runs, errors, plugin data, upload/download through the FS
timeout 300 "$NODE25" "$ROOT/tests/web-session.cjs" "$W/gretl-web.js" > "$T/web-session.out" 2>&1 \
  || { tail -40 "$T/web-session.out"; echo "FAIL: web session test"; exit 1; }
tail -15 "$T/web-session.out"
