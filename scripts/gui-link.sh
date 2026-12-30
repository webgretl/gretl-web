#!/bin/bash
# G3: links gretl's GUI (gui/ objects from scripts/gui-build.sh) with libgretl, the plugins
# (scripts/gretl-plugins.sh), the port's GTK stack and its runtime (link.sh gw_link, which runs the
# port's checksigs.py first), stages the files gretl needs at run time into a root image, and writes the
# site to $GW/gui-out (app.js, app.wasm, root.img, gw-display.js, index.html).
# Logs: $GW/t/gui-link.log, $GW/t/gui-stage.log
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"; source "$GW/port/env.sh"; source "$PORT/link.sh"
B=$GW/build/gretl O=$GW/gretl-out G=$GW/gui-out S=$GW/stage/gui T=$GW/t SRCG=$GW/gretl
mkdir -p "$G" "$T"

# --- link
objs=$(make -s -C "$B/gui" --eval='print-objs: ; @echo $(OBJS) $(HACK_OBJ)' print-objs | tr ' ' '\n' | sed "/^$/d; s|^|$B/gui/|")
# *_get_type table, as the port's build-test.sh (type lookup by name without dlsym)
python3 -I "$PORT/tools/mksymtab.py" "$BLD/symtab-gretl.c" "^(gtk|gdk|g|atk|pango)_.*_get_type$" \
  "$PREFIX"/lib/lib{gtk-3,gdk-3,gio-2.0,gobject-2.0,atk-1.0,pango-1.0,gdk_pixbuf-2.0,gtksourceview-4}.a
emcc $CFLAGS -c "$BLD/symtab-gretl.c" -o "$BLD/symtab-gretl.o"
NS=$BLD/gw-objs; mkdir -p "$NS"
emcc $CFLAGS $(pkg-config --cflags gtk+-3.0 | sed 's/-pthread//g') -c "$ROOT/runtime/gw-app.c" -o "$NS/gw-app.o"   # P12: page requests, P11: clipboard, P12b: file picker
emcc $CFLAGS $(pkg-config --cflags gtk+-3.0 | sed 's/-pthread//g') -c "$ROOT/runtime/gw-test.c" -o "$NS/gw-test.o"   # P13: the menu test's probe
emcc $CFLAGS -I"$RT" $(pkg-config --cflags glib-2.0 | sed 's/-pthread//g') -c "$ROOT/runtime/gw-spawn.c" -o "$NS/gw-spawn.o"   # P9: running gnuplot
L=$(pkg-config --static --libs gtk+-3.0 gmodule-2.0 gtksourceview-4 cairo-pdf libcurl libxml-2.0 json-glib-1.0 | sed 's/-pthread//g; s/-sPTHREAD[^ ]*//g; s/-lrt//g')
# gtksourceview registers its GResource (gtksourcecompletion.ui) only from a constructor in its
# gtksourceview-gresources object, which nothing references: a static link drops it ("resource ... does
# not exist" when the completion is created; -Wl,--undefined=<getter> did not pull it in). So the object
# is extracted from the archive and linked as an object: always included, constructor kept.
GA=$PREFIX/lib/libgtksourceview-4.a GRES=$NS/gsv-res; mkdir -p "$GRES"
mem=$(emar t "$GA" | grep -i 'gresource' || true)
[ -n "$mem" ] || { echo "FAIL: no gresource member in $GA; members with 'res':"; emar t "$GA" | grep -i res | head; exit 1; }
(cd "$GRES" && emar x "$GA" $mem)
echo "gtksourceview resource object: $mem ($(emnm "$GRES/$mem" | grep -v ' U ' | awk '{print $NF}' | tr '\n' ' '))"
KEEP="$GRES/$mem"
s=$(date +%s)
# P11: runtime/gw-app.c sees every clipboard copy through this wrap (in LOPT: checksigs.py gets gw_link's other arguments)
WRAP=-Wl,--wrap=_gdk_broadway_display_set_selection_owner
GW_MEM=128MB LOPT="-O1 --profiling-funcs $WRAP" gw_link "$G/app.js" "$NS/gw-app.o" "$NS/gw-test.o" "$NS/gw-spawn.o" $objs "$BLD/symtab-gretl.o" "$O/modtab.o" "$O/gwdl.o" \
  "$O/libgretlplugins.a" "$O/libgretl-1.0.a" -lopenblas -lfftw3 -lmpfr -lgmp $L -lbz2 -lz -lm -lc++ -lc++abi $KEEP \
  > "$T/gui-link.log" 2>&1 || link_failed=1
echo "link took $(( $(date +%s)-s ))s"
if [ -n "$link_failed" ]; then
  grep -oE 'undefined symbol: [A-Za-z0-9_]+' "$T/gui-link.log" | sort -u | head -40
  grep -iE 'mismatch|error' "$T/gui-link.log" | grep -v 'undefined symbol' | head -30; tail -5 "$T/gui-link.log"; echo "FAIL: link"; exit 1
fi
ls -l "$G"/app.* | awk '{print $5, $9}'

# --- P8b, P8c: gnuplot is a program of its own: its own module, in its own folder with everything its licence asks a
# modified version to come with (the patch, contact, notices). web/gui/page.js loads it at the first plot. It is
# linked from gnuplot's objects, the libraries, and libffi and GObject from $PREFIX/gnuplot-deps (build-gui-deps.sh);
# web/gnuplot/gnuplot-worker.js runs it. No gretl code and none of the GIMP port's own: so not link.sh's gw_link.
P=$G/gnuplot GPD=$PREFIX/gnuplot-deps; mkdir -p "$P"
GPL=$(pkg-config --static --libs pangocairo cairo-pdf glib-2.0 | sed 's/-pthread//g; s/-sPTHREAD[^ ]*//g; s/-lrt//g; s/-lgobject-2\.0//g; s/-lffi//g')
GPL="$GPD/lib/libgobject-2.0.a $GPD/lib/libffi.a $GPL -lbz2 -lz -lm -lc++ -lc++abi"
{ python3 -I "$PORT/tools/checksigs.py" "$PREFIX"/lib/gnuplot/*.o $GPL && emcc -O1 --profiling-funcs $EH -sMODULARIZE -sEXPORT_NAME=createGnuplot -sENVIRONMENT=worker \
    -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=2MB -sALLOW_TABLE_GROWTH=1 \
    -sFORCE_FILESYSTEM=1 -lworkerfs.js -sEXPORTED_RUNTIME_METHODS=FS,ENV,WORKERFS,callMain \
    -sEXPORTED_FUNCTIONS=_main,_emscripten_stack_get_current,__emscripten_stack_restore \
    "$PREFIX"/lib/gnuplot/*.o -Wl,--start-group $GPL -Wl,--end-group -o "$P/gnuplot.js"; } \
  > "$T/gui-link-gnuplot.log" 2>&1 || { grep -oE 'undefined symbol: [A-Za-z0-9_]+' "$T/gui-link-gnuplot.log" | sort -u | head -40
    grep -iE 'mismatch|error' "$T/gui-link-gnuplot.log" | grep -v 'undefined symbol' | head -30; tail -5 "$T/gui-link-gnuplot.log"; echo "FAIL: gnuplot link"; exit 1; }
cp "$ROOT/web/gnuplot/gnuplot-worker.js" "$ROOT/web/gnuplot/LICENSE-worker.txt" "$P/"
cp "$ROOT/patches/gui-deps/gnuplot-6.0.6-gretl-web.patch" "$ROOT/web/gnuplot/README.txt" "$P/"; cp "$ROOT/licenses/gnuplot.txt" "$P/Copyright.txt"
ls -l "$P" | awk 'NR>1 {print $5, "gnuplot/" $9}'
# two separate programs: gnuplot's authors line only in its module, gretl's name for itself only in gretl's
has(){ grep -qa "$1" "$2"; }
has 'Colin Kelley' "$P/gnuplot.wasm" && ! has 'Colin Kelley' "$G/app.wasm" && has gretl_matrix_alloc "$G/app.wasm" \
  && ! has gretl_matrix_alloc "$P/gnuplot.wasm" || { echo "FAIL: gretl and gnuplot are not separate modules"; exit 1; }
echo "separate modules: no gnuplot in app.wasm, no gretl in gnuplot.wasm"
# P8c: nothing of the port's runtime or libffi replacement (gw_poll() is in the LGPL patch to GLib)
if grep -aoE 'gw_ffi_caller|gw_js_poll|gw_pipe|gw_spawn|pollNow' "$P/gnuplot.wasm" "$P/gnuplot.js" "$P/gnuplot-worker.js" | sort | uniq -c | grep .; then
  echo "FAIL: code of the GIMP port in the gnuplot program"; exit 1; fi
echo "no code of the GIMP port's own in the gnuplot program"
# the GResource bundle must be in the module: the file name occurs in the code (the path asked for) and in
# the bundle's data
[ "$(grep -ao 'gtksourcecompletion\.ui' "$G/app.wasm" | wc -l)" -ge 2 ] || { echo "FAIL: gtksourceview GResource data not linked"; exit 1; }

# --- P14: gretl.lang (script highlighting; without it the Preferences dialog's style sampler is NULL and
# gtk_box_pack fails). gui/Makefile makes it with mklang, a libgretl program: linked here for Node
# like tests/nistcheck in gretl-cli.sh, and run in Node.
make -C "$B/gui" mklang.o > "$T/mklang.log" 2>&1 || { grep -E 'error' "$T/mklang.log" | head -20; echo "FAIL: mklang.o"; exit 1; }
emcc $CFLAGS "$B/gui/mklang.o" "$O/modtab.o" "$O/gwdl.o" -o "$BLD/mklang.js" $LDFLAGS -sNODERAWFS=1 -sENVIRONMENT=node \
  -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=2MB \
  -sALLOW_TABLE_GROWTH=1 --js-library "$GW/port/runtime/library_gw.js" \
  "$O/libgretlplugins.a" "$O/libgretl-1.0.a" -lopenblas -lfftw3 -lmpfr -lgmp \
  $(pkg-config --libs libxml-2.0 glib-2.0 json-glib-1.0 | sed s/-pthread//g) -lz -lm -lc++ -lc++abi \
  >> "$T/mklang.log" 2>&1 || { grep -E 'error|undefined' "$T/mklang.log" | head -20; echo "FAIL: mklang link"; exit 1; }
"${NODE25:-$GW/node25/node_modules/node/bin/node}" "$BLD/mklang.js" > "$BLD/gretl.lang" 2>> "$T/mklang.log" \
  && grep -q '<language id="gretl"' "$BLD/gretl.lang" || { tail -20 "$T/mklang.log"; head -5 "$BLD/gretl.lang"; echo "FAIL: mklang run"; exit 1; }
echo "gretl.lang: $(wc -l < "$BLD/gretl.lang") lines"

# --- root image (layout as the port's build-test.sh, plus gretl's tree under /gretl = its --prefix)
{ rm -rf "$S"; mkdir -p "$S"/{usr/share/fonts,etc,home/user/.config,tmp,usr/share/glib-2.0/schemas,usr/share/icons,usr/bin}
  make -C "$B/share" install DESTDIR="$S" HOSTCC=gcc
  [ -f "$B/print.mk" ] || printf 'print-%%:\n\t@echo $($*)\n' > "$B/print.mk"
  mkdir -p "$S/gretl/lib/gretl-gtk2/data"
  for f in $(make -s -C "$B/plugin" -f Makefile -f "$B/print.mk" print-PLUGIN_DATA); do cp "$SRCG/plugin/data/$f" "$S/gretl/lib/gretl-gtk2/data/"; done
  GD=$S/gretl/share/gretl; mkdir -p "$GD/ui" "$GD/gtksourceview"
  cp "$SRCG"/gui/gretlmain.xml "$SRCG"/gui/gretlmodel.xml "$GD/ui/"        # gui/Makefile install-ui
  cp "$SRCG"/pixmaps/gretl-logo.png "$GD/"                                 # install-data
  cp "$BLD/gretl.lang" "$GD/gtksourceview/"                                 # install-lang (gretl.lang: mklang above)
  for f in gnuplot.lang stata.lang lpsolve.lang gfnspec.lang; do cp "$SRCG/gui/$f" "$GD/gtksourceview/"; done
  for f in build darkslate espresso; do cp "$SRCG/share/styles/$f.xml" "$GD/gtksourceview/"; done                # install-styles
  gcc -o "$BLD/mkpnglist" "$SRCG/gui/mkpnglist.c"                          # install-icons, with host tools
  (cd "$BLD" && ./mkpnglist "$SRCG/share" && glib-compile-resources --sourcedir="$SRCG/share" --target="$GD/gretl-icons.gresource" gretl-icons.xml)
  cp -r "$PREFIX/share/gtksourceview-4" "$S/usr/share/"
  cp -rL "$PREFIX/etc/fonts" "$S/etc/" 2>/dev/null || true; cp -r "$PREFIX/share/fontconfig" "$S/usr/share/"
  cp /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf \
     /usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf "$S/usr/share/fonts/"
  printf '#!/bin/sh\n# gnuplot is a module of its own (gnuplot/gnuplot.wasm), started by web/gui/page.js\n' > "$S/usr/bin/gnuplot"; chmod +x "$S/usr/bin/gnuplot"
  glib-compile-schemas --targetdir="$S/usr/share/glib-2.0/schemas" "$PREFIX/share/glib-2.0/schemas"
  python3 "$PORT/tools/mkimage.py" "$S" "$G/root.img"
} > "$T/gui-stage.log" 2>&1 || { tail -20 "$T/gui-stage.log"; echo "FAIL: staging"; exit 1; }
cp "$PORT/web/gw-display.js" "$G/"; cp "$ROOT"/web/gui/* "$G/"
echo "stage: $(du -sh "$S/gretl" | cut -f1) gretl tree; site:"; ls -l "$G" | awk 'NR>1 {print $5, $9}'
