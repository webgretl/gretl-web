#!/bin/bash
# E6: native reference gretl, built from the same (patched) sources as the wasm build, with the
# same feature options (docs/notes/gretl-configure.md) and OpenBLAS; installed to $GW/native.
# Our patches are #ifdef __EMSCRIPTEN__ or no-cURL-only, so they change nothing here.
# Also builds tests/nistcheck. Logs: $GW/build/native/*.log
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${GW:?}"
NB=$GW/build/native; mkdir -p "$NB"
sudo apt-get update -qq > /dev/null
sudo apt-get install -qq -y --no-install-recommends libopenblas-dev libfftw3-dev libglib2.0-dev libxml2-dev \
  libgmp-dev libmpfr-dev libjson-glib-dev zlib1g-dev libreadline-dev pkg-config gettext > "$NB/apt.log" 2>&1 || { tail -20 "$NB/apt.log"; exit 1; }
"$ROOT/scripts/gretl-fetch.sh"
cd "$NB"
"$GW/gretl/configure" --prefix="$GW/native" \
  --disable-gui --disable-www --disable-openmp --without-mpi --without-odbc --without-libR \
  --disable-build-addons --disable-build-doc --disable-build-editor --disable-xdg --disable-xdg-utils \
  --disable-gnuplot-checks LAPACK_LIBS=-lopenblas > configure.log 2>&1 || { tail -30 configure.log; echo "FAIL: native configure"; exit 1; }
s=$(date +%s)
make -j"$(nproc)" > make.log 2>&1 || { grep -E 'error' make.log | head -20; tail -20 make.log; echo "FAIL: native make"; exit 1; }
make install > install.log 2>&1 || { tail -20 install.log; echo "FAIL: native install"; exit 1; }
make -C tests nistcheck > nistcheck.log 2>&1 || { tail -20 nistcheck.log; echo "FAIL: native nistcheck"; exit 1; }
echo "native gretl built in $(( $(date +%s)-s ))s: $("$GW/native/bin/gretlcli" --version 2>&1 | head -1)"
