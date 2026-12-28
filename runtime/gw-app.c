/* P12: requests from the page around gretl (web/gui/page.js). The port's GDK calls gw_app_request() from
 * the main loop when the page sends one (a display event of type 79, "what\narg"); GDK's own definition is
 * weak, this one replaces it, as the GIMP port's patch does for GIMP.
 *   open <path>   open a file the page has written into the virtual file system ("Open from computer",
 *                 a file dropped on the page), exactly as if it had been dropped on gretl's main window:
 *                 gretl's mdata_handle_drag() ends with the same two calls (data, script, session,
 *                 database or function package, by file type). */
#include <string.h>
#include <glib.h>

void set_tryfile (const char *fname);                 /* gui/gretl.c */
gboolean open_tryfile (gboolean startup, gboolean dnd);

void gw_app_request (const char *what, const char *arg);

void gw_app_request (const char *what, const char *arg)
{
    if (what == NULL || arg == NULL || *arg == '\0') {
        return;
    }
    if (strcmp(what, "open") == 0) {
        set_tryfile(arg);
        open_tryfile(FALSE, TRUE);
    }
}
