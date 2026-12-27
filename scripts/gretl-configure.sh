#!/bin/bash
# E2: fetches gretl at GRETL_COMMIT into $GW/gretl, applies patches/gretl/*.patch, and runs gretl's
# configure for emscripten in $GW/build/gretl with the GIMP port's env.sh (flags, compiler wrappers).
# Expects $GW/prefix to hold the deps1 + numeric prefixes, $GW/port and $GW/emsdk (scripts/ci-setup.sh).
# Usage: GW=<workdir> scripts/gretl-configure.sh   Result: $GW/build/gretl/{config.log,config.h,Makefile}
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
. "$ROOT/vendor/VERSIONS"
: "${GW:?}"
S=$GW/gretl B=$GW/build/gretl
if [ ! -d "$S/.git" ]; then
  git init -q "$S"
  git -C "$S" fetch -q --depth 1 "$GRETL_REPO" "$GRETL_COMMIT"
  git -C "$S" checkout -q FETCH_HEAD
  for p in "$ROOT"/patches/gretl/*.patch; do [ -f "$p" ] && { echo "patch: $(basename "$p")"; git -C "$S" apply "$p"; }; done
fi
chmod +x "$GW"/port/*.sh "$GW"/port/bin/*   # stored without the execute bit (as in deps.sh)
source "$GW/port/env.sh"
rm -rf "$B"; mkdir -p "$B"; cd "$B"
export CC=$PORT/bin/gw-emcc CXX=$PORT/bin/gw-em++ AR=emar RANLIB=emranlib NM=emnm STRIP=true PKG_CONFIG=pkg-config GW_LINK= HOSTCC=gcc
# -Werror=...: CLAUDE.md, wrong function-pointer types are errors.
# -D_BSD_SOURCE -D_XOPEN_SOURCE=700: musl's default feature set. libgretl.h defines _GNU_SOURCE
# around its first <stdio.h> and then undefines it, which on musl (unlike glibc) hides
# strptime, setenv, localtime_r, strnlen, M_SQRT2 in later headers.
export CFLAGS="$CFLAGS -Werror=incompatible-function-pointer-types -D_BSD_SOURCE -D_XOPEN_SOURCE=700"
# Options: docs/notes/gretl-configure.md
"$S/configure" --host=wasm32-unknown-emscripten --build=x86_64-pc-linux-gnu --prefix=/gretl \
  --disable-shared --enable-static \
  --disable-gui --disable-www --disable-openmp --without-mpi --without-odbc --without-libR \
  --disable-build-addons --disable-build-doc --disable-build-editor --disable-xdg --disable-xdg-utils \
  --disable-gnuplot-checks \
  LAPACK_LIBS=-lopenblas ac_cv_header_fenv_h=no > "$B/configure.out" 2>&1 || { tail -40 "$B/configure.out"; echo "FAIL: configure"; exit 1; }
sed -n '/^Configuration:/,$p' "$B/configure.out" | head -60
echo "configure OK"
