# Third-party notices

gretl-web combines the components below. Versions are those pinned in [`vendor/VERSIONS`](vendor/VERSIONS).
Licence texts, copied from each component's own source release, are in [`licenses/`](licenses/); the GPL version 3
is in [`LICENSE`](LICENSE). "Console" is the web console, "GUI" the full GUI build. This list is a careful reading of the
sources, not legal advice.

## Open question, to settle before the GUI is published

1. **The GIMP port has no licence statement.** `wangyenshu/gimp-web` at the pinned commit has no licence file, its
   README doesn't mention one, and its own runtime files have no licence header (checked 2026-12-30; GitHub also
   reports no licence). `docs/gretl-web-plan.md` says GPL-3.0-or-later; nothing found in the port supports that. Its
   runtime, display script (`gw-display.js`), `dlopen` and libffi replacements and build tools are used in the GUI,
   and `web/gui/page.js` is adapted from its page script. The **console that is already online** links two of its files
   (`library_gw.js`, `gwdl.c`) and its glib build. Without a licence there is no clear permission to redistribute
   them. Needed: a licence statement from the port's author.
   The separate gnuplot module (below) also contains the port's runtime, so the licence the author chooses should
   be one that can be combined with gnuplot's as well as with the GPL.

Settled in chunk P8b (2026-12-30): gnuplot used to be linked into the same module as gretl. It is now a separate program.

## gretl and the code inside it

| Component | Licence | Text | In |
|---|---|---|---|
| gretl, © Allin Cottrell, Riccardo "Jack" Lucchetti and contributors | GPL-3.0-or-later | `LICENSE` | both |
| Cephes, © Stephen L. Moshier | notice in gretl's source | `licenses/gretl-cephes.txt` | both |
| MINPACK, © University of Chicago | MINPACK licence (BSD-style) | `licenses/gretl-minpack.txt` | both |
| L-BFGS-B 3.0 | BSD-3-Clause | `licenses/gretl-lbfgsb.txt` | both |
| LIBSVM, © Chih-Chung Chang and Chih-Jen Lin | BSD-3-Clause | `licenses/gretl-libsvm.txt` | both |
| Shapelib, © Frank Warmerdam, Even Rouault | MIT (or LGPL) | `licenses/gretl-libshp.txt` | both |
| Info-ZIP code, © Info-ZIP | Info-ZIP | `licenses/gretl-zipunzip.txt` | both |
| mpack, © Carnegie Mellon University; MD5, © RSA Data Security | permissive, see text | `licenses/gretl-mpack.txt` | GUI |
| libole2, © Helix Code, Ximian, Arturo Tena | part of gretl | `LICENSE` | GUI |
| xoshiro256+, splitmix64 | public domain dedication | — | both |

This product includes software developed by the University of Chicago, as Operator of Argonne National Laboratory.
It includes the RSA Data Security, Inc. MD5 Message-Digest Algorithm.

## Libraries

| Component | Version | Licence | Text | In |
|---|---|---|---|---|
| GLib | 2.88.1 | LGPL-2.1-or-later | `licenses/LGPL-2.1.txt` | both |
| json-glib | 1.10.8 | LGPL-2.1-or-later | `licenses/LGPL-2.1.txt` | both |
| libxml2 | 2.14.6 | MIT | `licenses/libxml2.txt` | both |
| PCRE2 | 10.46 | BSD-3-Clause with PCRE2 exception | `licenses/pcre2.txt` | both |
| zlib | 1.3.2 | zlib | `licenses/zlib.txt` | both |
| OpenBLAS, with LAPACK | 0.3.34 | BSD-3-Clause | `licenses/openblas.txt` | both |
| FFTW | 3.3.11 | GPL-2.0-or-later | `licenses/fftw.txt`, `licenses/GPL-2.0.txt` | both |
| GMP | 6.3.0 | LGPL-3.0-or-later or GPL-2.0-or-later | `licenses/LGPL-3.0.txt` | both |
| MPFR | 4.2.2 | LGPL-3.0-or-later | `licenses/LGPL-3.0.txt` | both |
| GTK | 3.24.52 | LGPL-2.0-or-later | `licenses/LGPL-2.0.txt` | GUI |
| gtksourceview | 4.8.4 | LGPL-2.1-or-later | `licenses/LGPL-2.1.txt` | GUI |
| Pango | 1.57.1 | LGPL-2.0-or-later | `licenses/LGPL-2.0.txt` | GUI |
| ATK | 2.38.0 | LGPL-2.0-or-later | `licenses/LGPL-2.0.txt` | GUI |
| gdk-pixbuf | 2.42.12 | LGPL-2.1-or-later | `licenses/LGPL-2.1.txt` | GUI |
| FriBidi | 1.0.16 | LGPL-2.1-or-later | `licenses/LGPL-2.1.txt` | GUI |
| cairo | 1.18.4 | LGPL-2.1 or MPL-1.1 (used under LGPL-2.1) | `licenses/cairo.txt`, `licenses/LGPL-2.1.txt` | GUI |
| pixman | 0.46.4 | MIT | `licenses/pixman.txt` | GUI |
| HarfBuzz | 11.5.1 | Old MIT | `licenses/harfbuzz.txt` | GUI |
| FreeType | 2.13.3 | FreeType License or GPL-2.0 | `licenses/freetype.txt` | GUI |
| Fontconfig | 2.17.1 | MIT-style | `licenses/fontconfig.txt` | GUI |
| Expat | 2.7.3 | MIT | `licenses/expat.txt` | GUI |
| libepoxy | 1.5.10 | MIT | `licenses/libepoxy.txt` | GUI |
| libpng | 1.6.58 | PNG Reference Library License 2 | `licenses/libpng.txt` | GUI |
| libjpeg-turbo | 3.1.2 | IJG and BSD-3-Clause | `licenses/libjpeg-turbo.txt` | GUI |
| libtiff | 4.7.1 | libtiff | `licenses/libtiff.txt` | GUI |
| liblzma (XZ Utils) | 5.8.3 | 0BSD | `licenses/xz.txt` | GUI |
| bzip2 | 1.0.8 | bzip2 (BSD-style) | `licenses/bzip2.txt` | GUI |
| curl | 8.24.0 | curl (MIT-style) | `licenses/curl.txt` | GUI |

This software is based in part on the work of the Independent JPEG Group. Portions of this software are copyright
© 2024 The FreeType Project (<https://freetype.org>). All rights reserved.

## gnuplot (a separate program)

gnuplot 6.0 patchlevel 6, Copyright (C) 1986-1993, 1998, 2004, 2007-2026 Thomas Williams, Colin Kelley and many others.
Licence: gnuplot's own, `licenses/gnuplot.txt`. It is not under the GPL and not part of gretl.

The GUI starts gnuplot as a program of its own: a separate WebAssembly module (`gnuplot/gnuplot.wasm`), downloaded at
the first plot, that exchanges files with gretl as on a desktop computer. gretl's module contains no gnuplot code and
gnuplot's contains no gretl code; the build checks this. The console doesn't include gnuplot.

This is a modified version. How the conditions of gnuplot's licence are met:

| Condition | Where |
|---|---|
| Changes published as a patch to the released version, with the binary | `patches/gui-deps/gnuplot-6.0.6-gretl-web.patch`; the site has a copy next to `gnuplot.wasm`. Released source: `vendor/sources.txt` |
| Special version identification | "gretl-web 1", next to the base version in `--version`, `--help` and `show version` |
| Primary contact for the modified version | gretl-web project, <https://github.com/webgretl/gretl-web/issues>, in the program and in `gnuplot/README.txt` on the site |
| gnuplot's own contact information kept | Unchanged in the program; also in `gnuplot/README.txt`: <http://www.gnuplot.info>, gnuplot-beta@lists.sourceforge.net |
| Copyright and permission notice kept | `licenses/gnuplot.txt`; `gnuplot/Copyright.txt` on the site |

The patch is offered under gnuplot's own licence terms, not the GPL. The module also contains cairo, pixman, pango, GLib,
HarfBuzz, FriBidi, FreeType, Fontconfig, Expat, PCRE2, libpng, zlib and bzip2 (licences above) and the runtime parts below.

## Runtime, fonts and port

| Component | Licence | Text | In |
|---|---|---|---|
| Emscripten 7.0.5 runtime | MIT or NCSA | `licenses/emscripten.txt` | both |
| musl libc | MIT | `licenses/musl.txt` | both |
| libc++, libc++abi, compiler-rt | Apache-2.0 with LLVM exceptions | `licenses/llvm-libcxx-compiler-rt.txt` | both |
| DejaVu fonts | Bitstream Vera and Arev licences | `licenses/dejavu-fonts.txt` | GUI |
| GIMP WebAssembly port: runtime, display script, build recipes | **not stated** (open question 1) | — | both (console: two files) |

## Changes to these components

GLib, GTK, Pango, ATK and gdk-pixbuf are changed by `patches/deps/`, GTK and gtksourceview also by
`patches/gui-deps/`, gnuplot by `patches/gui-deps/` (see above), gretl by `patches/gretl/`. `scripts/openblas-void.py` changes return types in OpenBLAS.
