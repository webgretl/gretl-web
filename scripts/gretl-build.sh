#!/bin/bash
# E3: builds libgretl (static) in $GW/build/gretl/lib, after scripts/gretl-configure.sh.
# Then links the whole library once with all its dependencies; undefined symbols and function
# signature mismatches (each a run-time trap on wasm) fail this script.
# Logs: $GW/build/gretl/{lib-build.log,lib-errors.txt,whole-link.log,undefined.txt}
set -e
: "${GW:?}"; source "$GW/port/env.sh"
B=$GW/build/gretl
make -C "$B" buildstamp > "$B/buildstamp.log" 2>&1 || { cat "$B/buildstamp.log"; exit 1; }   # build.h (host tool)
cd "$B/lib"
s=$(date +%s)
make -k -j"$(nproc)" > "$B/lib-build.log" 2>&1 || true
echo "make took $(( $(date +%s)-s ))s"
grep -E 'error:' "$B/lib-build.log" | sed -E 's|^.*/gretl/||' | sort -u > "$B/lib-errors.txt" || true
lib=$B/lib/.libs/libgretl-1.0.a
if [ ! -f "$lib" ]; then
  echo "FAIL: no libgretl-1.0.a; $(wc -l < "$B/lib-errors.txt") distinct error lines, by file:"
  cut -d: -f1 "$B/lib-errors.txt" | sort | uniq -c | sort -rn | head -30
  head -40 "$B/lib-errors.txt"; tail -15 "$B/lib-build.log"; exit 1
fi
echo "libgretl-1.0.a: $(stat -c %s "$lib") bytes, $(emar t "$lib" | wc -l) objects; $(grep -c 'warning:' "$B/lib-build.log" || true) warnings"

T=$GW/t; mkdir -p "$T"; echo 'int main(void){return 0;}' > "$T/empty.c"
# undefined symbols are errors (with ERROR_ON_UNDEFINED_SYMBOLS=0 wasm-ld imports them silently);
# library_gw.js (the port's runtime, unchanged) supplies gw_ffi_caller for its libffi shim (glib/gobject)
emcc $CFLAGS "$T/empty.c" -o "$T/gretl-whole.js" $LDFLAGS -sALLOW_MEMORY_GROWTH=1 -sALLOW_TABLE_GROWTH=1 \
  --js-library "$GW/port/runtime/library_gw.js" \
  -Wl,--whole-archive "$lib" -Wl,--no-whole-archive -lopenblas -lfftw3 -lmpfr -lgmp \
  $(pkg-config --libs libxml-2.0 glib-2.0 json-glib-1.0 | sed s/-pthread//g) -lz -lm > "$B/whole-link.log" 2>&1 || link_failed=1
grep -oE 'undefined symbol: [A-Za-z0-9_]+' "$B/whole-link.log" | awk '{print $3}' | sort -u > "$B/undefined.txt" || true
echo "undefined symbols: $(wc -l < "$B/undefined.txt") — $(head -40 "$B/undefined.txt" | tr '\n' ' ')"
[ -n "$link_failed" ] && { grep -v 'undefined symbol' "$B/whole-link.log" | head -5; echo "FAIL: whole link"; exit 1; }
if grep -q 'signature mismatch' "$B/whole-link.log"; then
  grep -A2 'signature mismatch' "$B/whole-link.log" | head -40; echo "FAIL: signature mismatches"; exit 1
fi
echo "libgretl OK (no signature mismatches)"
