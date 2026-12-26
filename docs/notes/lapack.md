# BLAS/LAPACK for the WebAssembly build (chunk E1)

**Choice: OpenBLAS 0.3.34, `TARGET=WASM128_GENERIC`, `C_LAPACK=1`, `NOFORTRAN=1`, single-threaded,
static.** One library, `libopenblas.a`, gives BLAS, CBLAS and the full reference LAPACK.

## Why
- **No Fortran compiler.** Emscripten has none. OpenBLAS's `C_LAPACK=1` builds its bundled
  reference LAPACK from a C translation (`lapack-netlib/SRC/*.c`) that ships in the tarball.
- **Current LAPACK.** The C translation tracks recent reference LAPACK (3.11+), so every
  routine gretl calls is there. The alternative, netlib CLAPACK, stopped at LAPACK 3.2.1 (2009).
- **Upstream wasm support.** OpenBLAS has a `WASM128_GENERIC` target (README "WASM"): SIMD128
  kernels for SGEMM/DGEMM, DAXPY, DDOT, DSUM, DROT; generic C for the rest. It matches our
  `-msimd128`.
- **Calling convention.** The C-translated routines take no hidden string-length arguments
  (e.g. `void dgesvd_(char *jobu, char *jobvt, integer *m, ...)`), which is how gretl's
  `clapack_double.h` declares them, so direct calls should not hit wasm signature mismatches.
  E3 must still check the link for `function signature mismatch` warnings (`void` vs `int`
  return types are a possible source).

Rejected: netlib CLAPACK 3.2.1 (too old), f2c'd reference LAPACK of our own (more glue),
Eigen/other C++ BLAS (not the LAPACK API gretl uses), `-sUSE_*` emscripten ports (no LAPACK port exists).

## Build
`scripts/build-numeric.sh` (`b_openblas`): OpenBLAS's own Makefile with `CC=$PORT/bin/gw-emcc`,
`HOSTCC=gcc` (for getarch), `BINARY=32`, `USE_THREAD=0 USE_OPENMP=0 NUM_THREADS=1`,
`NO_SHARED=1 NO_LAPACKE=1`, and the port's flags passed in `COMMON_OPT` (not `CFLAGS`, which
would reach the host-built getarch). Targets `libs netlib`, then `install`.

## For E2 (gretl's configure)
gretl's configure looks for LAPACK/BLAS libraries; point it at `-lopenblas` (no separate
`-llapack -lblas`). gretl also detects OpenBLAS and calls `openblas_set_num_threads` etc.;
those exist in the single-threaded build.

The other E1 libraries (autotools via the port's `ac` helper): fftw 3.3.11
(`--disable-fortran --disable-threads --disable-openmp`), gmp 6.3.0 (`--disable-assembly
--disable-cxx`, `CC_FOR_BUILD=gcc`), mpfr 4.2.2 (`--with-gmp=$PREFIX --disable-thread-safe`).
