# Test harness: native vs WebAssembly gretl (chunk E6)

`tests/harness.py`, run by the `harness` job in `.github/workflows/engine.yml` (needs `libgretl`, which
uploads artifact `gretl-wasm`: gretlcli/nistcheck .js+.wasm). Summary in the job summary; artifact
`harness` = `summary.md`, `results.json`, `runs/<case>/{native,wasm}.{out,err}`.

## What runs
- Native reference: `scripts/native-gretl.sh` builds gretl from the **same patched sources** (`scripts/gretl-fetch.sh`)
  with the same feature options, Ubuntu's OpenBLAS (`LAPACK_LIBS=-lopenblas`), installs to `$GW/native`,
  builds `tests/nistcheck`. ~45 s build (+ apt). Needs `gettext` (msgfmt for po/).
- Cases (158): every `*.inp` in `unittests/` (incl. plotspec_roundtrip, practice_scripts, test_scripts/*),
  `tests/nasty.inp`, `tests/nistcheck`. Scripts run as `gretlcli -b -q -e <script>` in their directory, like
  gretl's `unittests/run_scripts_quiet.sh`. Not covered: `tests/rng` (needs TestU01), `tests/nist-nls`
  (fetches data from NIST, a new domain — owner's call).
- Each run gets a fresh copy of its tree (runs can't interfere; parallel = nproc). GRETL_HOME = native's
  installed `share/gretl` for both (complete tree: e.g. `db/fedstl.bin` is generated at install).

## Comparison
- stdout and stderr compared separately (native stdio buffers stdout in a pipe; interleaving differs from Node).
- Normalised: run dir → `<DIR>`, share → `<GRETL_HOME>`, plugin dirs → `<PLUGINDIR>`, missing-plugin wording
  (dlopen vs runtime gwdl.c) → `<no plugin x>`. Dropped lines: wasm "Failed to fork (...)" (docs/gaps.md),
  native "gretl is process N…"/"gretldir is maybe…" diagnostics. Numbers on lines with "elapsed" ignored.
- Numbers: `|a-b| <= max(2e-5*max(|a|,|b|), 1e-9)` (printed output has ~6 significant digits).
- Status: PASS, BOTH-FAIL (both non-zero, same output), DIFF, WASM-FAIL, NATIVE-FAIL. The job doesn't fail on
  differences; it fails only if the harness itself breaks.
- Re-compare saved outputs without running anything (e.g. after changing normalisation):
  `python3 tests/harness.py --gretl <gretl src> --native-bin x/bin --wasm-dir x --node x --nistcheck x
   --out <new dir> --from-runs <downloaded harness artifact dir>`

## Baseline (E6, run 52044354925)
PASS 132, BOTH-FAIL 17, DIFF 4, WASM-FAIL 5, NATIVE-FAIL 0. Work list for E7:
1. WASM-FAIL ×5 — "Failed to parse data values at obs 1" (`gretl_xml.c:3327: bad data`, "Invalid argument")
   opening abdata.gdt, np.gdt, arma.gdt, klein.gdt, practice_scripts/data/crash_ordered_probit_omit.gdt.
   Lead: native says "Reading N Kbytes of data..." for these (likely the gzip-compressed .gdt path);
   data4-1.gdt (E5) reads fine.
2. DIFF run_adf_multi_options — wasm "p-value unknown": plugin data files (`urcdata.bin` etc., PLUGIN_DATA in
   plugin/Makefile) looked for in `/gretl/lib/gretl-gtk2/data/`; need packaging / GRETL_PLUGIN_PATH.
3. DIFF tests/nistcheck — "results correct to at least 7 digits" (wasm) vs 8 (native). Different OpenBLAS
   build/kernels (Ubuntu's vs ours, wasm128); find which NIST set and whether it's within gretl's own tolerance.
4. DIFF run_ksmooth — "Function evaluations: 20" vs 18 (optimizer path; floating-point detail).
5. DIFF geoplot_null_geometry — wasm stderr `"A": Invalid argument` (2 lines), native none.
BOTH-FAIL 17 are not wasm problems (same failure natively: plots need gnuplot, GUI-only plugins, scripts that
are expected to fail). They become relevant only if native starts passing.

## E7 (run 52052116658): PASS 139, BOTH-FAIL 18, DIFF 0, WASM-FAIL 0, NATIVE-FAIL 0, NONDET 1
Causes found and fixed:
1. WASM-FAIL ×5 and geoplot stderr: **musl's `strtod()` sets `errno = EINVAL` when nothing converts** (e.g. "NA",
   `"A"`); glibc never does. gretl tests errno after strtod: `process_values()` (gretl_xml.c) failed at the first
   NA ("Failed to parse data values at obs 1" — not the gzip path), csvdata.c's `converted_ok()` printed
   `"A": Invalid argument`. A leftover EINVAL could also turn later values of XML double arrays into NA silently.
   Fix: `patches/gretl/0004-strtod-no-einval.patch` (wrapper macro in libgretl.h). Other libraries in the
   wasm build (glib's `g_ascii_strtod`, libsvm C++) are not covered; nothing in the harness hits them.
2. run_adf_multi_options "p-value unknown": plugin data (`urcdata.bin`, … PLUGIN_DATA in plugin/Makefile) is read
   from `gretl_plugin_path()/data/`. The harness now sets `GRETL_PLUGIN_PATH` to native's installed plugin dir for
   wasm (gwdl.c finds modules by basename, so the path only affects data files). **The web build (E8) must place
   these files under `/gretl/lib/gretl-gtk2/data/`** in its virtual file system.
3. nistcheck 7 vs 8 digits: Filip.dat (the ill-conditioned 10th-degree polynomial); 7.04 digits wasm vs 8.03
   native, Longley 10.94 vs 10.90 — BLAS rounding differences between OpenBLAS builds. gretl's own pass mark is
   6 digits (tests/nistcheck.c); the harness now compares libgretl accuracy against that mark (`NIST_OK`).
4. run_ksmooth: the script draws `normal()` without `set seed`; output differs between any two native runs.
   Listed in `NONDET` (only exit status compared).
Flaky: `run_qform_speed.inp` asserts one timing beats another; it failed natively too in this run (BOTH-FAIL
under CI load). If it ever shows WASM-FAIL alone, rerun before investigating.
