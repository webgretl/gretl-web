# gretl-web

[gretl](https://gretl.sourceforge.net/) (Gnu Regression, Econometrics and Time-series Library)
running in the browser as WebAssembly. Nothing to install, and your data stays on your computer.

This is an **experimental, unofficial** build. It is not made or endorsed by the gretl developers, so please
don't send them problems you find here; open an [issue](https://github.com/webgretl/gretl-web/issues) instead.
Every calculation uses gretl's own source code; this project adds only glue code. The GUI is gretl's real GTK 3
interface, built on the GTK stack of the unofficial GIMP WebAssembly port
([wangyenshu/gimp-web](https://github.com/wangyenshu/gimp-web)).

| Version | What it is | Status |
|---|---|---|
| Web console | A script editor, output pane and command line around gretl's engine | Online: <https://webgretl.github.io/gretl-web/> |
| Full GUI | gretl's own windows, menus, dialogs and plots in a browser tab | Built and tested in CI; **not published yet** |

## User guide: the full GUI

**Browser.** Chrome or Edge 137, Firefox 153, Safari 27, or newer (it needs WebAssembly stack switching, JSPI).
The automated tests run in Chrome only. Use a computer with a mouse and keyboard. The first load is about
13 MB compressed; the first plot adds about 2 MB.

**Open data**
- *Sample data:* File › Open data › Sample file.
- *Your own file:* **Open from computer** (top right), drag the file onto the page, or
  File › Open data › User file. All three also take gretl scripts and sessions.

The file is copied into gretl's working directory inside the browser. The original on your computer is never
changed, and nothing is uploaded.

**Work** as in desktop gretl: menus, model windows, the console, the script editor, plots. gretl's windows float
inside the tab. On a Mac, Ctrl+click is a right-click. Plot commands in a *script* need `--output=display` to
show the plot; from the menus and the console plots appear directly. The first plot takes a little longer, because the
plotting program (gnuplot) is downloaded then.

**Get results out**
- *Text:* gretl's Copy commands and Ctrl+C put plain text on your clipboard. "Copy as RTF" gives a file for Word.
- *Files:* save in gretl, then download from **My files** (top right).
- *Plots:* save the plot as a file and download it; copying a plot as an image doesn't work.

**Keep your work.** Saved files and settings are stored in this browser, on this computer, only. Unsaved work is
lost when the tab closes, and clearing the site's data deletes everything, so **download what matters**. Use
File › Exit to make sure changed settings are stored.

**Manuals.** The Help menu opens the online versions; a few manuals can only be downloaded.

## User guide: the web console

1. Type a script and choose **Run script** (Ctrl+Enter), or type one command in the line under the output.
2. Data, models and variables stay in memory between runs. **Stop** ends a running script but restarts gretl, so
   they are lost.
3. **Upload…** adds your files to the working directory; then use, for example, `open mydata.csv`. Files last only
   until the tab closes, so download what you want to keep.

The console needs no JSPI, so it also runs in somewhat older browsers. It has no plots, no `help` texts and no
import of xls, xlsx, ods or gnumeric files.

## Known gaps

The main differences from desktop gretl. The full list, with reasons, is in [`docs/gaps.md`](docs/gaps.md).

| Area | In the browser |
|---|---|
| Other programs | No R, Python, Octave, Stata, Ox or Julia (`foreign` blocks), X-13ARIMA, TRAMO/SEATS or LaTeX typesetting. gretl shows a message. Saving `.tex` files works |
| Internet | No downloads from gretl's servers: databases, function packages, dbnomics, update check. Install a function package from a file on your computer instead |
| Printing and mail | Not available: save the file, download it and print it from your computer |
| Clipboard | Plain text only from gretl to other programs; text copied *outside* the page can't be pasted into gretl |
| Parallel computing | No MPI and no multithreading, so long simulations are slower |
| Numerical errors | An operation that only underflows is reported as an error; desktop gretl gives a warning |
| Appearance | English only as tested; dark desktop themes aren't detected |
| Browser shortcuts | Ctrl+W, Ctrl+T and Ctrl+N belong to the browser |

**Accuracy.** CI runs 158 of gretl's own test cases in both native gretl and the WebAssembly engine and compares the
printed results: no unexplained differences (140 pass; 17 fail the same way in both, for example because they need
gnuplot; 1 uses unseeded random numbers). This is not a guarantee: check important results in desktop gretl.

**Confidential data.** Files are processed in your browser and not sent anywhere, but saved files stay in the
browser's storage. Don't use confidential or health data on a shared computer, and follow your institution's rules.

## For developers

| Folder | Contents |
|---|---|
| `scripts/` | fetch and build scripts |
| `patches/gretl/` | our small patches to gretl |
| `patches/deps/` | patches inherited unchanged from the GIMP port |
| `patches/gui-deps/` | our patches to GTK, gtksourceview and gnuplot |
| `upstream/` | the gretl patches packaged for the gretl developers |
| `runtime/` | browser glue code (C and JS) |
| `web/` | the static site |
| `tests/` | Node/headless-browser tests and the native-vs-wasm harness |
| `docs/` | plan, known gaps, investigation notes |
| `vendor/` | `VERSIONS`: pinned gretl, GIMP-port, Emscripten and library versions; `gimp-port/`: unchanged copy of the port |
| `licenses/` | licence texts of the third-party components |
| `.github/` | CI workflows; all heavy builds run in GitHub Actions |

Start with [`ROADMAP.md`](ROADMAP.md) and [`PROGRESS.md`](PROGRESS.md).

## License and source code

gretl-web is free software under the GNU General Public License, version 3, like gretl. It comes with no warranty.
See [`LICENSE`](LICENSE). Plots are drawn by gnuplot, a separate program under its own licence; the worker that runs it
(`web/gnuplot/gnuplot-worker.js`) is under the MIT licence. gretl is copyright Allin Cottrell, Riccardo "Jack" Lucchetti and contributors.

Third-party components and their licences are listed in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
This repository holds the patches, glue code and build scripts; `vendor/VERSIONS` and `vendor/sources.txt` name the
exact sources they are applied to.
