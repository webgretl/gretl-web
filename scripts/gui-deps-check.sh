#!/bin/bash
# G1 check: gtksourceview-4 is installed in $GW/prefix as a static library with a working .pc file,
# a C file using it compiles against the port's GTK, and the library defines the API it declares.
set -e; source $GW/port/env.sh
pkg-config --modversion gtksourceview-4
ls -l $PREFIX/lib/libgtksourceview-4.a
ls $PREFIX/share/gtksourceview-4/language-specs | wc -l | sed 's/$/ language specs/'
cat > $BLD/gsv-smoke.c <<'C'
#include <gtksourceview/gtksource.h>
GtkWidget *gsv_smoke (void) {
    GtkSourceLanguageManager *lm = gtk_source_language_manager_get_default();
    GtkSourceBuffer *buf = gtk_source_buffer_new_with_language(
        gtk_source_language_manager_get_language(lm, "c"));
    return gtk_source_view_new_with_buffer(buf);
}
C
emcc $CFLAGS $(pkg-config --cflags gtksourceview-4 | sed s/-pthread//g) -c $BLD/gsv-smoke.c -o $BLD/gsv-smoke.o
emnm $PREFIX/lib/libgtksourceview-4.a > $BLD/gsv-nm.txt
for s in gtk_source_view_new_with_buffer gtk_source_buffer_new_with_language gtk_source_language_manager_get_default; do
  grep -q " T $s\$" $BLD/gsv-nm.txt || { echo "missing: $s"; grep -m3 "$s" $BLD/gsv-nm.txt; head -5 $BLD/gsv-nm.txt; exit 1; }
done
echo "$(grep -c ' T gtk_source_' $BLD/gsv-nm.txt) gtk_source_* functions defined"
# scripts/gui-link.sh links this member as an object (its constructor registers the completion UI)
emar t $PREFIX/lib/libgtksourceview-4.a | grep -i gresource || { echo "missing: gtksourceview GResource object"; exit 1; }
echo "gtksourceview-4 check: OK"
echo "libcurl $(pkg-config --modversion libcurl): $(pkg-config --libs libcurl)"
emnm $PREFIX/lib/libcurl.a 2>/dev/null | grep -q " T curl_easy_perform$" || { echo "missing: curl_easy_perform"; exit 1; }
echo "libcurl check: OK"
