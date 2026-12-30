#!/bin/bash
# P17: compiles and links gretl's GUI natively (x86-64, distribution GTK 3) from a gretl source tree, to check
# that the patches proposed upstream (upstream/gretl/) are fine outside WebAssembly.
# Installs its own build packages with apt, like native-gretl.sh. Not part of CI.
# Usage: scripts/native-gui-check.sh <gretl source tree> <build dir>; logs in <build dir>
set -e
S=$(cd "${1:?source tree}" && pwd); mkdir -p "${2:?build dir}"; cd "$2"
sudo apt-get update -qq > /dev/null
sudo apt-get install -qq -y --no-install-recommends libgtk-3-dev libgtksourceview-4-dev libcurl4-openssl-dev \
  libopenblas-dev libfftw3-dev libxml2-dev libgmp-dev libmpfr-dev libjson-glib-dev zlib1g-dev libreadline-dev \
  pkg-config gettext > apt.log 2>&1 || { tail -20 apt.log; exit 1; }
"$S/configure" --disable-openmp --without-mpi --without-odbc --without-libR --disable-build-addons \
  --disable-build-doc --disable-build-editor --disable-xdg --disable-xdg-utils --disable-gnuplot-checks \
  LAPACK_LIBS=-lopenblas CFLAGS='-O0 -Wall' > configure.log 2>&1 || { tail -30 configure.log; echo "FAIL: configure"; exit 1; }
# top-level targets (they make build.h first); -O0: a compile and link check, not a build to use
for d in lib gui; do
  make -j"$(nproc)" $d > $d.log 2>&1 || { grep -E 'error|undefined' $d.log | head -20; echo "FAIL: $d"; exit 1; }
  echo "OK $d: $(grep -c 'warning:' $d.log || true) warnings"
done
ls -l gui/gretl_x11 2>/dev/null || ls -lt gui | head -5
