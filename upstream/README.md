# Patches packaged for upstream

Nothing here has been sent. Contacting the gretl developers is chunk P18 and needs the owner's go-ahead
(draft: `docs/drafts/gretl-devel-message.md`).

## gretl: `gretl/` (11 patches, `git am` series)

Made by `scripts/upstream-patches.sh` from `patches/gretl/`; don't edit these files. Based on the pinned gretl commit
2118d7a (2026-12-26); on 2026-12-30 the series also applied with `git am` to upstream HEAD 22f21f9 (2026-12-28).

| # | From | Topic | Why upstream might want it |
|---|---|---|---|
| 0001 | 0002 | `try_http()` in builds without cURL | Link error in any `--disable-www` build |
| 0002–0005 | 0008–0011 | GUI callbacks called with their exact type | The mismatches are undefined behaviour in C; tolerated on x86, a trap on WebAssembly. No `#ifdef` |
| 0006, 0007 | 0001, 0003 | LAPACK/BLAS subroutines declared `void` | `__EMSCRIPTEN__` only |
| 0008 | 0004 | `strtod()` and `EINVAL` | `__EMSCRIPTEN__` only; the cause is musl's behaviour, so musl-based Linux may be affected too (not tested) |
| 0009–0011 | 0005–0007 | No `ldd`, root check or GNOME settings lookup | `__EMSCRIPTEN__` only |

0004 needs 0003; the others apply on their own. `git am` warns about whitespace on lines that keep the original
spacing. The author is a no-reply address: whoever sends the series sets their own name (`git commit --amend
--reset-author`, or `git rebase` with `--exec`).

Checked on 2026-12-30: upstream HEAD plus this series compiles and links natively (x86-64, Ubuntu's GTK 3,
`scripts/native-gui-check.sh`). The patched GUI was not run natively; its run-time tests are in the browser.

**Not packaged:** `patches/gretl/0012`–`0017` (gnuplot, foreign programs, links, file picker, update check). They
call this project's runtime or only make sense with its web page. They could be discussed if the gretl
developers are interested in a web build in their own tree.

## GTK: `patches/gui-deps/gtk-3.24.52-broadway-monitor-size.patch`

A plain GTK 3 broadway bug (menus unusable when the browser area is exactly 1024×768). A dry run also applies to
the unpatched 3.24.52 sources. Reporting it to GTK or the GIMP port needs the owner's go-ahead.
