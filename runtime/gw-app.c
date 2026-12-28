/* P12: requests from the page around gretl (web/gui/page.js). The port's GDK calls gw_app_request() from
 * the main loop when the page sends one (a display event of type 79, "what\narg"); GDK's own definition is
 * weak, this one replaces it, as the GIMP port's patch does for GIMP.
 *   open <path>   open a file the page has written into the virtual file system ("Open from computer",
 *                 a file dropped on the page), exactly as if it had been dropped on gretl's main window:
 *                 gretl's mdata_handle_drag() ends with the same two calls (data, script, session,
 *                 database or function package, by file type).
 *   picked <path> / pickcancel -   the answer to gw_pick_file() (P12b, below).
 *   test <command>  the menu test's probe (runtime/gw-test.c, P13).
 *
 * P10: requests from gretl to the page, the other way. gretl's gretl_fork() (patch 0015) calls gw_open()
 * for a URL or file it would hand to a web browser, PDF viewer or xdg-open. gw_open() writes the request
 * to a small file, /tmp/.gw-req/<pid>-<n> ("url\n<url>" or "file\n<absolute path>"); the kernel reports
 * every file write to the page (kernel.onFile), and web/gui/page.js opens a new browser tab.
 *
 * P11: the clipboard. Under Broadway, GTK's clipboard stays inside the program (a copy only records the
 * owner, and GTK answers requests for a local owner itself). Every copy -- gretl's Copy commands
 * (gui/clipboard.c), Ctrl+C or Cut in text views and entries -- ends in GDK's set_selection_owner, which
 * the link wraps (scripts/gui-link.sh: -Wl,--wrap=_gdk_broadway_display_set_selection_owner). When the
 * CLIPBOARD gets a new owner, the text is read back on the next idle (the targets are added after the
 * owner is set) and sent to the page as "clip\n<text>", which puts it on the system clipboard. */
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <glib.h>
#include <glib/gstdio.h>
#include <gtk/gtk.h>

void set_tryfile (const char *fname);                 /* gui/gretl.c */
gboolean open_tryfile (gboolean startup, gboolean dnd);

void gw_app_request (const char *what, const char *arg);
void gw_test (const char *command);                    /* runtime/gw-test.c */
static void pick_answer (const char *path);

void gw_app_request (const char *what, const char *arg)
{
    if (what == NULL || arg == NULL) {
        return;
    }
    if (strcmp(what, "pickcancel") == 0) {
        pick_answer(NULL);
    } else if (*arg == '\0') {
        return;
    } else if (strcmp(what, "open") == 0) {
        set_tryfile(arg);
        open_tryfile(FALSE, TRUE);
    } else if (strcmp(what, "picked") == 0) {
        pick_answer(arg);
    } else if (strcmp(what, "test") == 0) {
        gw_test(arg);
    }
}

int gw_open (const char *target);
int gw_page_request (const char *what, const char *arg);
gchar *gw_pick_file (void);

int gw_page_request (const char *what, const char *arg)
{
    static int seq;
    gchar *path;
    FILE *fp;
    int err = 1;

    g_mkdir_with_parents("/tmp/.gw-req", 0700);
    path = g_strdup_printf("/tmp/.gw-req/%d-%d", (int) getpid(), ++seq);
    fp = fopen(path, "w");
    if (fp != NULL) {
        fprintf(fp, "%s\n%s", what, arg);  /* one write: the page sees the whole request */
        err = fclose(fp) != 0;
    }
    g_free(path);
    return err;
}

/* Returns 0 if the page was asked to open @target, non-zero if it can't be opened. */
int gw_open (const char *target)
{
    gchar *path;
    int err = 1;

    if (target == NULL || *target == '\0') {
        return 1;
    }
    if (g_str_has_prefix(target, "https://") || g_str_has_prefix(target, "http://")) {
        return gw_page_request("url", target);
    }
    if (g_str_has_prefix(target, "file://")) {
        target += 7;
    }
    path = g_canonicalize_filename(target, NULL);   /* relative to gretl's current directory */
    if (g_file_test(path, G_FILE_TEST_IS_REGULAR)) {
        err = gw_page_request("file", path);
    }
    g_free(path);
    return err;
}

/* P12b: the browser's file picker for gretl's "open" dialogs (patch 0016, gui/fileselect.c). The page
 * shows the picker on the request "pick", copies the chosen file into gretl's working directory and
 * answers "picked <path>", or "pickcancel". Until then this waits in a nested main loop, as
 * gtk_dialog_run() does. If a browser never reports a cancelled picker (no "cancel" event), the next
 * open dialog counts the pending one as cancelled, so gretl's open dialogs keep working. */
struct pick {
    GMainLoop *loop;
    gchar *path;
};
static struct pick *pending;

static void pick_answer (const char *path)
{
    if (pending != NULL) {
        pending->path = g_strdup(path);
        g_main_loop_quit(pending->loop);
        pending = NULL;
    }
}

gchar *gw_pick_file (void)
{
    struct pick p = { NULL, NULL };

    pick_answer(NULL);
    if (gw_page_request("pick", "") != 0) {
        return NULL;
    }
    p.loop = g_main_loop_new(NULL, FALSE);
    pending = &p;
    g_main_loop_run(p.loop);
    if (pending == &p) {
        pending = NULL;
    }
    g_main_loop_unref(p.loop);
    return p.path;
}

/* P11: the clipboard (see the top of this file) */
gboolean __real__gdk_broadway_display_set_selection_owner (GdkDisplay *display, GdkWindow *owner,
                                                           GdkAtom selection, guint32 time,
                                                           gboolean send_event);
gboolean __wrap__gdk_broadway_display_set_selection_owner (GdkDisplay *display, GdkWindow *owner,
                                                           GdkAtom selection, guint32 time,
                                                           gboolean send_event);

static guint clip_idle;

static void clip_text_received (GtkClipboard *clipboard, const gchar *text, gpointer unused)
{
    if (text != NULL && *text != '\0') {
        gw_page_request("clip", text);
    }
}

static gboolean clip_send (gpointer unused)
{
    clip_idle = 0;
    gtk_clipboard_request_text(gtk_clipboard_get(GDK_SELECTION_CLIPBOARD), clip_text_received, NULL);
    return G_SOURCE_REMOVE;
}

gboolean __wrap__gdk_broadway_display_set_selection_owner (GdkDisplay *display, GdkWindow *owner,
                                                           GdkAtom selection, guint32 time,
                                                           gboolean send_event)
{
    gboolean ret = __real__gdk_broadway_display_set_selection_owner(display, owner, selection,
                                                                    time, send_event);

    if (ret && owner != NULL && selection == GDK_SELECTION_CLIPBOARD && clip_idle == 0) {
        clip_idle = g_idle_add(clip_send, NULL);
    }
    return ret;
}
