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
- **Calling convention — open problem (chunk E1b).** On wasm a direct call whose declared
  return type differs from the definition's becomes a trap (wasm-ld: `function signature
  mismatch`). Native builds never notice. Run 52015500079 (OpenBLAS 0.3.34) found:
  - the C LAPACK in `lapack-netlib/SRC` defines 1857 routines `void` but 42 `int`
    (e.g. `cgesv_`, `cgedmd_`); its files hold 4554 `extern ... void` and 1212 `extern ... int`
    declarations, so callers disagree (e.g. `dlarft.c` declares `dlacpy_` as `int`, `dlacpy.c`
    defines it `void`; `dlarft_lvl2` declares BLAS `dgemv_` as `int`, OpenBLAS defines it `void`);
  - OpenBLAS's optimised LAPACK in `interface/lapack/*.c` (getrf, getrs, gesv, potrf, potri,
    lauum, trtri, trtrs, laswp, ...) is `int NAME(...)`;
  - gretl's `lib/src/clapack_double.h` declares 327 LAPACK routines `int` (old CLAPACK style),
    7 `void`.
  The link of the smoke test then also failed in `wasm-opt` ("parse exception: popping from
  empty stack"), possibly because of the mismatch stubs.
  **Fix (E1b): `void` for every LAPACK subroutine**, as Fortran LAPACK and LAPACK's `lapack.h`
  have it. (Last session proposed `int`; the mismatch list showed `void` needs far fewer edits.)
  `scripts/openblas-void.py`, run by `b_openblas` before `make`, rewrites the unpacked source
  (178 files, idempotent): the 42 `int` definitions in `lapack-netlib/SRC` → `void` (and
  `return 0;` → `return;` inside them); all `extern ... int` subroutine declarations → `void`;
  `interface/lapack/*.c` (`int NAME(`) and their `common_interface.h` prototypes → `void`.
  **Exception: `xerbla_` stays `int xerbla_(char *, integer *, ftnlen)`**, OpenBLAS's definition
  (driver/others/xerbla.c), used by ~1500 callers; 5 files (`*geqp3rk`, `*laqp*rk`) that declared
  and called it with two arguments get the `ftnlen` argument added. The script checks itself
  (no name left with two return types). Of the 111 symbols the whole-archive link reported, all
  came from these groups.
  **Consequence for E3:** gretl's `lib/src/clapack_double.h` declares 327 LAPACK routines `int`;
  they must become `void` (a `patches/gretl/` patch). gretl never uses a LAPACK return value
  (checked at commit 2118d7a: lib/src, plugin, cli), and already declares BLAS and `dgejsv_` `void`.
  Re-run the wasm-ld check when linking gretl: any `signature mismatch` warning is a runtime trap.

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
