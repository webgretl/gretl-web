gnuplot 6.0 patchlevel 6, modified version "gretl-web 1"
========================================================

gnuplot.js and gnuplot.wasm are gnuplot compiled to WebAssembly for gretl-web. gnuplot is a separate program
from gretl. gretl starts it and exchanges files with it, as on a desktop computer.

Copyright (C) 1986-1993, 1998, 2004, 2007-2026 Thomas Williams, Colin Kelley and many others.
Licence: Copyright.txt.

This is a modified version, not the official gnuplot
  Changes to the released source:  gnuplot-6.0.6-gretl-web.patch (in this folder)
  Released source:                 https://downloads.sourceforge.net/project/gnuplot/gnuplot/6.0.6/gnuplot-6.0.6.tar.gz
  Build scripts:                   https://github.com/webgretl/gretl-web (scripts/build-gui-deps.sh, scripts/gui-link.sh)

Support for this modified version (primary contact)
  gretl-web project, https://github.com/webgretl/gretl-web/issues
  Please don't report its problems to the gnuplot developers.

gnuplot itself
  Home page:     http://www.gnuplot.info
  Mailing list:  gnuplot-beta@lists.sourceforge.net

gnuplot-worker.js, which runs gnuplot in the browser, is by the gretl-web project (MIT: LICENSE-worker.txt).
gnuplot.wasm also contains libraries under their own licences (cairo, pango, GLib and others): see
THIRD-PARTY-NOTICES.md in the gretl-web repository.
