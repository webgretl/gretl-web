#!/bin/bash
# Builds the libraries gretl's GUI needs beyond the port's GTK stack (G1), with the port's env.sh.
# Same interface and output as the port's build-libs.sh. Usage: build-gui-deps.sh [name...]
# (called by scripts/deps.sh GUI_TARBALLS GUI_LIBS scripts/build-gui-deps.sh)
set -e; ROOT=$(cd "$(dirname "$0")/.." && pwd); source $GW/port/env.sh; cd $BLD
# gtksourceview 4: its meson.build hardcodes shared_library() and always builds tests/ and testsuite/
# executables. Make the library follow default_library (static in the port's cross file) and skip
# the test programs; nothing else is changed.
b_gtksourceview(){ local s=$SRC/gtksourceview-4.8.4
  sed -i 's/^gtksource_lib = shared_library(/gtksource_lib = library(/' $s/gtksourceview/meson.build
  sed -i "/^subdir('tests')\$/d; /^subdir('testsuite')\$/d" $s/meson.build
  grep -q '^gtksource_lib = library(' $s/gtksourceview/meson.build && ! grep -q "^subdir('tests" $s/meson.build
  mes gtksourceview-4.8.4 -Dgir=false -Dvapi=false -Dgtk_doc=false -Dglade_catalog=false -Dinstall_tests=false; }
# libcurl: gretl's GUI requires it (configure refuses --disable-www with the GUI). No TLS and no optional
# libraries; network access from the browser is a gap (docs/gaps.md). Tarball GPG-checked (Daniel Stenberg).
b_curl(){ cm curl-8.24.0 -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON -DBUILD_CURL_EXE=OFF -DBUILD_TESTING=OFF \
  -DBUILD_EXAMPLES=OFF -DBUILD_LIBCURL_DOCS=OFF -DBUILD_MISC_DOCS=OFF -DENABLE_CURL_MANUAL=OFF \
  -DCURL_ENABLE_SSL=OFF -DCURL_USE_LIBPSL=OFF -DUSE_LIBIDN2=OFF -DCURL_USE_LIBSSH2=OFF -DUSE_NGHTTP2=OFF \
  -DCURL_BROTLI=OFF -DCURL_ZSTD=OFF -DCURL_ZLIB=ON -DENABLE_THREADED_RESOLVER=OFF -DENABLE_UNIX_SOCKETS=OFF \
  -DCURL_USE_GSSAPI=OFF -DZLIB_LIBRARY=$PREFIX/lib/libz.a -DZLIB_INCLUDE_DIR=$PREFIX/include; }
for l in "$@"; do
  s=$(date +%s)
  ( set -e; b_$l ) > $BLD/$l.log 2>&1 & if wait $!; then echo "OK   $l $(( $(date +%s)-s ))s"; continue; fi
  echo "FAIL $l"; grep -n "error:\|ERROR\|undefined symbol" $BLD/$l.log | head -30; tail -${TAILN:-15} $BLD/$l.log; exit 1
done
