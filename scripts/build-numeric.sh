#!/bin/bash
# Builds the numeric libraries gretl needs (E1), which the GIMP port doesn't have, with the
# port's env.sh (flags, compiler wrappers, ac helper). Same interface and output as the port's
# build-libs.sh. Usage: build-numeric.sh [name...]   (called by scripts/deps.sh)
set -e; ROOT=$(cd "$(dirname "$0")/.." && pwd); source $GW/port/env.sh; cd $BLD
# OpenBLAS's own Makefile; its C translation of reference LAPACK (C_LAPACK=1) means no Fortran.
# Flags go in COMMON_OPT, not CFLAGS, so they don't reach the host-compiled getarch.
b_openblas(){ local s=$SRC/OpenBLAS-0.3.34 o
  o=(CC=$PORT/bin/gw-emcc HOSTCC=gcc AR=emar RANLIB=emranlib TARGET=WASM128_GENERIC BINARY=32
     NOFORTRAN=1 C_LAPACK=1 NO_LAPACKE=1 USE_THREAD=0 USE_OPENMP=0 NUM_THREADS=1 DYNAMIC_ARCH=0
     NO_SHARED=1 NO_CBLAS=0 "COMMON_OPT=$OPT $EH" PREFIX=$PREFIX)
  python3 -I $ROOT/scripts/openblas-void.py $s   # one return type for LAPACK routines (E1b)
  ( unset CFLAGS CXXFLAGS LDFLAGS; make -C $s -j$J "${o[@]}" libs netlib && make -C $s "${o[@]}" install >/dev/null ); }
b_fftw(){ ac fftw-3.3.11 --disable-fortran --disable-threads --disable-openmp --disable-doc; }
b_gmp(){ CC_FOR_BUILD=gcc ac gmp-6.3.0 --disable-assembly --disable-cxx; }
b_mpfr(){ ac mpfr-4.2.2 --with-gmp=$PREFIX --disable-thread-safe; }
for l in "$@"; do
  s=$(date +%s)
  ( set -e; b_$l ) > $BLD/$l.log 2>&1 & if wait $!; then echo "OK   $l $(( $(date +%s)-s ))s"; continue; fi
  echo "FAIL $l"; grep -n "error:\|ERROR\|undefined symbol" $BLD/$l.log | head -30; tail -${TAILN:-15} $BLD/$l.log; exit 1
done
