#!/bin/bash
# E3: builds libgretl (static) in $GW/build/gretl/lib, after scripts/gretl-configure.sh.
# Then links the whole library once with all its dependencies, to list function signature
# mismatches (each is a run-time trap on wasm; any fails this script) and undefined symbols.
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
emcc $CFLAGS "$T/empty.c" -o "$T/gretl-whole.js" $LDFLAGS -sALLOW_MEMORY_GROWTH=1 -sERROR_ON_UNDEFINED_SYMBOLS=0 \
  -Wl,--whole-archive "$lib" -Wl,--no-whole-archive -lopenblas -lfftw3 -lmpfr -lgmp \
  $(pkg-config --libs libxml-2.0 glib-2.0 json-glib-1.0 | sed s/-pthread//g) -lz -lm > "$B/whole-link.log" 2>&1 || { grep -v "undefined symbol" "$B/whole-link.log" | head -5; echo "FAIL: whole link"; exit 1; }
grep -oE 'undefined symbol: [A-Za-z0-9_]+' "$B/whole-link.log" | awk '{print $3}' | sort -u > "$B/undefined.txt" || true
echo "undefined symbols: $(wc -l < "$B/undefined.txt") — $(head -40 "$B/undefined.txt" | tr '\n' ' ')"
if grep -q 'signature mismatch' "$B/whole-link.log"; then
  grep -A2 'signature mismatch' "$B/whole-link.log" | head -40; echo "FAIL: signature mismatches"; exit 1
fi
echo "libgretl OK (no signature mismatches)"
