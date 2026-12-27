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
for s in gtk_source_view_new_with_buffer gtk_source_buffer_new_with_language gtk_source_language_manager_get_default; do
  llvm-nm $PREFIX/lib/libgtksourceview-4.a 2>/dev/null | grep -q " T $s\$" || { echo "missing: $s"; exit 1; }
done
echo "gtksourceview-4 check: OK"
