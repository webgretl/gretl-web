#!/bin/bash
# E4: builds gretl's plugins (static, after scripts/gretl-build.sh) and makes them reachable through
# gretl's own dlopen()/dlsym() calls with the GIMP port's mechanism, unchanged:
#  - $PORT/tools/mkmodules.py namespaces each plugin's objects (gwm_<name>__ prefix, so equal
#    symbol names in different plugins can't clash) and writes the table modtab.c:
#    module "<plugin>.so" -> every global function of that plugin;
#  - $PORT/runtime/gwdl.c replaces dlopen/dlsym/dlclose with lookups in that table.
# libtool names the static plugin archives .libs/lib<plugin>.a.
# Output in $GW/gretl-out: libgretl-1.0.a, libgretlplugins.a, modtab.o, gwdl.o (link the two .o files
# as objects: gwdl.c holds a weak empty table that an archive member would never replace).
# Test: tests/plugins-smoke.c via a generated list of gretl's plugin functions (lib/src/plugins.c).
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"
B=$GW/build/gretl W=$GW/build/plugtab O=$GW/gretl-out
s=$(date +%s)
make -k -j"$(nproc)" -C "$B/plugin" > "$B/plugin-build.log" 2>&1 || true
echo "plugin make took $(( $(date +%s)-s ))s"
grep -E 'error:' "$B/plugin-build.log" | sed -E 's|^.*/gretl/||' | sort -u > "$B/plugin-errors.txt" || true
printf 'print-%%:\n\t@echo $($*)\n' > "$B/print.mk"   # the plugin list as this configuration expands it
want=$(make -s -C "$B/plugin" -f Makefile -f "$B/print.mk" print-PLUGINS)
built=(); missing=()
for la in $want; do n=${la%.la}; [ -f "$B/plugin/.libs/lib$n.a" ] && built+=("$n") || missing+=("$n"); done
echo "plugins: ${#built[@]} built, ${#missing[@]} missing: ${missing[*]}"
if [ ${#missing[@]} -gt 0 ] || [ ${#built[@]} -eq 0 ]; then
  cut -d: -f1 "$B/plugin-errors.txt" | sort | uniq -c | sort -rn | head -20; head -30 "$B/plugin-errors.txt"
  echo "FAIL: plugins missing"; exit 1
fi

rm -rf "$W" && mkdir -p "$W/x" "$O"
specs=()
for n in "${built[@]}"; do
  mkdir -p "$W/x/$n"; (cd "$W/x/$n" && emar x "$B/plugin/.libs/lib$n.a")
  specs+=("$n.so=$(ls "$W"/x/$n/*.o | paste -sd,)")
done
python3 -I "$PORT/tools/mkmodules.py" "$W/mods" "$W/modtab.c" '.*' "${specs[@]}" > "$W/objs.txt"
rm -f "$O/libgretlplugins.a"; emar rcs "$O/libgretlplugins.a" $(cat "$W/objs.txt")
emcc $CFLAGS -c "$W/modtab.c" -o "$O/modtab.o"
emcc $CFLAGS -c "$PORT/runtime/gwdl.c" -o "$O/gwdl.o"
cp "$B/lib/.libs/libgretl-1.0.a" "$O/"
echo "table: $(grep -c '^static const GwSym' "$W/modtab.c") modules, $(grep -o '{"[^"]*",(void\*)' "$W/modtab.c" | wc -l) functions; $(wc -l < "$W/objs.txt") objects"

# smoke test: every function in gretl's plugin table must be found iff a built plugin defines it
python3 -I - "$GW/gretl/lib/src/plugins.c" "$W/modtab.c" "$W/pluginfuncs.h" "$B/config.h" <<'PY'
# expected: found exactly when the plugin defines the function (modtab.c is what was linked).
# Listed-but-undefined functions (compiled out by #ifdef in the plugin) are reported, not failed.
import re, sys
src, tab, out = open(sys.argv[1]).read(), open(sys.argv[2]).read(), sys.argv[3]
# drop table entries under #ifdef X when config.h doesn't define X (as the compiler does)
defined = set(re.findall(r'^#define (\w+)', open(sys.argv[4]).read(), re.M))
src = re.sub(r'^#ifdef (\w+)\n(.*?)^#endif\n', lambda m: m.group(2) if m.group(1) in defined else '', src, flags=re.M | re.S)
pname = dict(re.findall(r'\{\s*(P_[A-Z0-9_]+),\s*"([^"]+)"', src))
funcs = re.findall(r'\{\s*"([^"]+)",\s*(P_[A-Z0-9_]+)\s*\}', src.split('plugin_functions[]', 1)[1])
syms = {k: set(re.findall(r'\{"([^"]+)",\(void\*\)', v)) for k, v in re.findall(r'static const GwSym (s\d+)\[\] = \{(.*?)\{0,0\}\};', tab)}
mods = {m: syms[k] for m, k in re.findall(r'\{"([^"]+)\.so",(s\d+)\}', tab)}
with open(out, 'w') as f:
    f.write('static const struct { const char *func, *plugin; int built; } pf[] = {\n')
    for fn, code in funcs:
        f.write(f'  {{"{fn}", "{pname[code]}", {int(fn in mods.get(pname[code], ()))}}},\n')
    f.write('  {0, 0, 0}\n};\n')
gone = [f'{fn} ({pname[code]})' for fn, code in funcs if pname[code] in mods and fn not in mods[pname[code]]]
print(f'{len(funcs)} plugin functions listed in plugins.c; in a built plugin but not defined there: {", ".join(gone) or "none"}')
PY
# GRETL_PLUGINS_SMOKE=0 (gui.yml): with the GUI configured, some plugins call GTK, which this console-only
# link lacks; the GUI link (scripts/gui-link.sh) covers the plugins there.
[ "${GRETL_PLUGINS_SMOKE:-1}" = 0 ] && { echo "plugin smoke test skipped (GUI build)"; exit 0; }
T=$GW/t; mkdir -p "$T"
emcc $CFLAGS -I"$W" -I"$B" -I"$GW/gretl/lib/src" $(pkg-config --cflags glib-2.0 libxml-2.0 | sed s/-pthread//g) \
  "$ROOT/tests/plugins-smoke.c" "$O/modtab.o" "$O/gwdl.o" -o "$T/plugins-smoke.js" $LDFLAGS \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=2MB \
  -sALLOW_TABLE_GROWTH=1 --js-library "$GW/port/runtime/library_gw.js" \
  "$O/libgretlplugins.a" "$O/libgretl-1.0.a" -lopenblas -lfftw3 -lmpfr -lgmp \
  $(pkg-config --libs libxml-2.0 glib-2.0 json-glib-1.0 | sed s/-pthread//g) -lz -lm -lc++ -lc++abi \
  > "$T/plugins-smoke-build.log" 2>&1 || { grep -E 'error|undefined' "$T/plugins-smoke-build.log" | head -30; echo "FAIL: link"; exit 1; }
if grep -q 'signature mismatch' "$T/plugins-smoke-build.log"; then
  grep -A2 'signature mismatch' "$T/plugins-smoke-build.log" | head -40; echo "FAIL: signature mismatches"; exit 1
fi
"$NODE25" "$T/plugins-smoke.js"
