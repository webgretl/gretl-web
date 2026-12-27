# Known gaps and behaviour differences (WebAssembly vs native gretl)

Each entry: what differs, why, where it is set, and how it could be closed.

## Floating-point exceptions (E3)
- **Differs:** after a math operation sets `errno`, native gretl (with `fenv.h`) treats *pure underflow* as a
  warning ("calculation underflow") and only invalid/divide-by-zero/overflow as an error (E_DATA). On wasm
  every such case is an error (E_DATA).
- **Why:** WebAssembly has no floating-point exception flags; emscripten's `fetestexcept` always returns 0
  and `FE_INVALID` etc. are not defined. Using it would make gretl treat *every* math error as harmless
  underflow. gretl's own fallback for systems without `fenv.h` (`lib/src/gretl_matrix.c`, `math_err_check`)
  is the conservative choice.
- **Where:** `ac_cv_header_fenv_h=no` in `scripts/gretl-configure.sh`.
- **Closing it:** would need gretl to classify the result values (inf/nan/denormal) instead of FP flags.
  Watch for test differences involving underflow in E6/E7.
