#!/bin/bash
# G2: configures gretl with its GTK 3 GUI (gtksourceview-4 from G1) and compiles gui/ against the
# port's GTK. Linking the gretl program is G3; this script only checks that gui/ compiles.
# Expects $GW/prefix = deps2 + GUI libraries + numeric prefixes, $GW/port, $GW/emsdk (ci-setup.sh).
# Logs: $GW/build/gretl/{configure.out,gui-build.log,gui-errors.txt}
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; B=$GW/build/gretl
GRETL_GUI_OPTS=--enable-gui "$ROOT/scripts/gretl-configure.sh"
grep -E "Build with GTK version|gtksourceview|Build gretl GUI" "$B/configure.out" || true
grep -q "Build with GTK version: *3.0" "$B/configure.out" || { echo "FAIL: configure did not pick GTK 3"; exit 1; }
"$ROOT/scripts/gretl-build.sh"
source "$GW/port/env.sh"
cd "$B/gui"
objs=$(make -s --eval='print-objs: ; @echo $(OBJS) $(HACK_OBJ)' print-objs)
echo "gui objects: $(echo $objs | wc -w)"
s=$(date +%s)
make -k -j"$(nproc)" .deps $objs > "$B/gui-build.log" 2>&1 || true
echo "make took $(( $(date +%s)-s ))s"
grep -E 'error:' "$B/gui-build.log" | sed -E 's|^.*/gretl/||' | sort -u > "$B/gui-errors.txt" || true
built=0; for o in $objs; do [ -f "$o" ] && built=$((built+1)); done
echo "compiled $built of $(echo $objs | wc -w) objects; $(wc -l < "$B/gui-errors.txt") distinct error lines; $(grep -c 'warning:' "$B/gui-build.log" || true) warnings"
if [ -s "$B/gui-errors.txt" ]; then
  echo "errors by file:"; cut -d: -f1 "$B/gui-errors.txt" | sort | uniq -c | sort -rn | head -30
  head -40 "$B/gui-errors.txt"; exit 1
fi
[ "$built" = "$(echo $objs | wc -w)" ] || { tail -20 "$B/gui-build.log"; echo "FAIL: objects missing"; exit 1; }
echo "gui/ compiles OK"
