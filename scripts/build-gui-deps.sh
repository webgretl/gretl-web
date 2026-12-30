#!/bin/bash
# Builds the libraries gretl's GUI needs beyond the port's GTK stack (G1), with the port's env.sh.
# Same interface and output as the port's build-libs.sh. Usage: build-gui-deps.sh [name...]
# (called by .github/workflows/gui.yml: scripts/deps.sh with gtk + GUI_TARBALLS/GUI_LIBS)
set -e; ROOT=$(cd "$(dirname "$0")/.." && pwd); source $GW/port/env.sh; cd $BLD
# GTK 3 (P14c): rebuilt over the deps2 copy with the port's own b_gtk recipe plus one fix, so the
# broadway monitor has a size at a 1024x768 page (patches/gui-deps/gtk-3.24.52-broadway-monitor-size.patch).
b_gtk(){ local s=$SRC/gtk-3.24.52 p=$ROOT/patches/gui-deps/gtk-3.24.52-broadway-monitor-size.patch
  patch -d $s -p1 -N --dry-run -s < $p >/dev/null && patch -d $s -p1 -s < $p
  grep -q 'Size it from the screen now' $s/gdk/broadway/gdkdisplay-broadway.c
  eval "$(grep '^b_gtk()' $PORT/build-libs.sh)"; b_gtk; }
# gtksourceview 4: its meson.build hardcodes shared_library() and always builds tests/ and testsuite/
# executables. Make the library follow default_library (static in the port's cross file) and skip
# the test programs; nothing else is changed.
b_gtksourceview(){ local s=$SRC/gtksourceview-4.8.4
  sed -i 's/^gtksource_lib = shared_library(/gtksource_lib = library(/' $s/gtksourceview/meson.build
  sed -i "/^subdir('tests')\$/d; /^subdir('testsuite')\$/d" $s/meson.build
  grep -q '^gtksource_lib = library(' $s/gtksourceview/meson.build && ! grep -q "^subdir('tests" $s/meson.build
  patch -d $s -p1 < $ROOT/patches/gui-deps/gtksourceview-4.8.4-callback-signatures.patch   # signal handler types
  mes gtksourceview-4.8.4 -Dgir=false -Dvapi=false -Dgtk_doc=false -Dglade_catalog=false -Dinstall_tests=false; }
# libcurl: gretl's GUI requires it (configure refuses --disable-www with the GUI). No TLS and no optional
# libraries; network access from the browser is a gap (docs/gaps.md). Tarball GPG-checked (Daniel Stenberg).
b_curl(){ cm curl-8.24.0 -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON -DBUILD_CURL_EXE=OFF -DBUILD_TESTING=OFF \
  -DBUILD_EXAMPLES=OFF -DBUILD_LIBCURL_DOCS=OFF -DBUILD_MISC_DOCS=OFF -DENABLE_CURL_MANUAL=OFF \
  -DCURL_ENABLE_SSL=OFF -DCURL_USE_LIBPSL=OFF -DUSE_LIBIDN2=OFF -DCURL_USE_LIBSSH2=OFF -DUSE_NGHTTP2=OFF \
  -DCURL_BROTLI=OFF -DCURL_ZSTD=OFF -DCURL_ZLIB=ON -DENABLE_THREADED_RESOLVER=OFF -DENABLE_UNIX_SOCKETS=OFF \
  -DCURL_USE_GSSAPI=OFF -DZLIB_LIBRARY=$PREFIX/lib/libz.a -DZLIB_INCLUDE_DIR=$PREFIX/include; }
# gnuplot (P8, P8b): the released source plus patches/gui-deps/gnuplot-6.0.6-gretl-web.patch. Only its objects are
# kept ($PREFIX/lib/gnuplot/*.o); scripts/gui-link.sh links them into a module of their own, gnuplot.wasm.
# Terminals: the cairo ones (pngcairo, pdfcairo) against the port's cairo/pango, plus gnuplot's built-in
# text/svg terminals. No X11/Qt/wx/Lua/gd/libcerf, built-in readline, no plugins (dlopen).
b_gnuplot(){ local n=gnuplot-6.0.6; fresh $n; mkdir -p $BLD/$n
  patch -d $SRC/$n -p1 < $ROOT/patches/gui-deps/$n-gretl-web.patch
  ( cd $BLD/$n; export CC=$PORT/bin/gw-emcc CXX=$PORT/bin/gw-em++ AR=emar RANLIB=emranlib NM=emnm STRIP=true PKG_CONFIG=pkg-config GW_LINK=
    $SRC/$n/configure --host=wasm32-unknown-emscripten --prefix=$PREFIX --without-x --disable-x11-mbfonts \
      --disable-x11-external --disable-wxwidgets --with-qt=no --without-lua --without-latex --without-gd \
      --without-caca --without-libcerf --without-amos --with-readline=builtin --disable-plugins --with-cairo
    grep -q '^#define HAVE_CAIROPDF 1' config.h || { echo "cairo terminals not configured"; exit 1; }
    make -C src -j$J -k gnuplot || true     # the standalone link isn't needed (and has no runtime): objects only
    objs=$(make -s -C src --eval='print-objs: ; @echo $(am_gnuplot_OBJECTS)' print-objs)
    missing=$(cd src && for o in $objs; do [ -f "$o" ] || echo "$o"; done)
    [ -z "$missing" ] || { echo "missing objects: $missing"; grep -n "error:" src/*.log 2>/dev/null | head; exit 1; }
    rm -rf $PREFIX/lib/gnuplot; mkdir -p $PREFIX/lib/gnuplot
    (cd src && cp $objs $PREFIX/lib/gnuplot/)
    echo "gnuplot: $(ls $PREFIX/lib/gnuplot | wc -l) objects" ); }
for l in "$@"; do
  s=$(date +%s)
  ( set -e; b_$l ) > $BLD/$l.log 2>&1 & if wait $!; then echo "OK   $l $(( $(date +%s)-s ))s"; continue; fi
  echo "FAIL $l"; grep -n "error:\|ERROR\|undefined symbol" $BLD/$l.log | head -30; tail -${TAILN:-15} $BLD/$l.log; exit 1
done
