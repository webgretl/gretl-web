/* P13: a probe for the menu test (tests/gui-menus.mjs). The page sends "test <command>" (runtime/gw-app.c,
 * gw_app_request) and gets the answer as the request "test\n<answer>" (gw_page_request), which page.js
 * collects in window.gwTest. It reads GTK's widgets, so the test can name every menu item and window
 * (titles don't reach the page's display list reliably) and click real coordinates. Commands:
 *   ping                 -> "pong" (gretl's main loop is alive)
 *   menus                -> one line per menu item of every visible window with a menu bar:
 *                           "<S|I|M>|<window>|<label>|<label>..." (S item a user can click: it and every menu above it sensitive, I not, M submenu);
 *                           <window> is "main" for gretl's main window, else the window's title
 *   activate <path>      -> "activated <path>" or "notfound <path>"; then, on an idle, the item is activated
 *                           as if clicked (same path syntax as above, without the first field)
 *   geom <path>          -> "geom <x> <y> <w> <h>" of the item in screen (page) pixels, "notfound" if not shown
 *   wins                 -> one line per visible top-level window: "<main|modal|window>|<title>"
 *   close [<title>]      -> asks every visible window but the main one (and the one titled <title>, if given)
 *                           to close (as its close button does)
 *   minibuf              -> "minibuf"; then, on an idle, opens gretl's command entry (as Alt-x in the main window)
 *   entry <text>         -> puts <text> into the text entry that has the focus in a dialog ("entry ok"/"noentry")
 *   ok [<title>]         -> "ok <window title>" or "nook"; then, on an idle, clicks the OK button of a dialog: a
 *                           modal one first, else the newest other window except the main one and <title>
 * geom answers "notready <x> <y> (item <w>x<h>, screen <W>x<H>)" when the item lies outside the display (P13 saw
 * y = 23539107 for Help > User's guide: a popup clamped to a 0x0 monitor, docs/gaps.md); the caller asks again.
 *   move <x> <y>         -> "moved"; moves gretl's main window (gtk_window_move)
 *   menuinfo <path>      -> the preferred widths of a submenu and its items, toggle sizes, images (diagnosis)
 *   popupinfo <path>     -> allocation and window size of an open popup menu, monitor geometry/workarea (diagnosis) (P14b: entry, ok, minibuf, close <title>)
 * Labels have their mnemonic underscores removed. Not used by the page itself. */
#include <stdio.h>
#include <string.h>
#include <gtk/gtk.h>

int gw_page_request (const char *what, const char *arg);   /* runtime/gw-app.c */
void gw_test (const char *command);

void minibuf_callback (void);   /* gretl's gui/callbacks.c */
extern void *mdata;   /* gretl's windata_t *mdata (gui/gretl.c); its first member is the main GtkWindow */

static GtkWidget *main_window (void)
{
    return mdata != NULL ? *(GtkWidget **) mdata : NULL;
}

static void reply (GString *s)
{
    gw_page_request("test", s->len ? s->str : "-");
    g_string_free(s, TRUE);
}

static GtkWidget *find_menubar (GtkWidget *w)
{
    GtkWidget *found = NULL;
    GList *l, *kids;

    if (GTK_IS_MENU_BAR(w)) {
        return w;
    }
    if (!GTK_IS_CONTAINER(w) || GTK_IS_MENU_ITEM(w)) {
        return NULL;
    }
    kids = gtk_container_get_children(GTK_CONTAINER(w));
    for (l = kids; l != NULL && found == NULL; l = l->next) {
        found = find_menubar(l->data);
    }
    g_list_free(kids);
    return found;
}

static gchar *item_label (GtkWidget *item, int i)
{
    const gchar *s = gtk_menu_item_get_label(GTK_MENU_ITEM(item));
    GString *g = g_string_new(NULL);

    if (s == NULL || *s == '\0') {
        g_string_printf(g, "#%d", i);
    } else {
        for (; *s; s++) {
            if (*s == '_' && s[1] == '_') {
                g_string_append_c(g, '_'); s++;
            } else if (*s != '_' && *s != '|' && *s != '\n') {
                g_string_append_c(g, *s);
            }
        }
    }
    return g_string_free(g, FALSE);
}

static const char *window_name (GtkWidget *win)
{
    const char *t;

    if (win == main_window()) {
        return "main";
    }
    t = gtk_window_get_title(GTK_WINDOW(win));
    return t != NULL && *t ? t : "?";
}

/* the menu items of a menu shell that a user can see (no separators, no hidden items) */
static GList *items_of (GtkWidget *shell)
{
    GList *l, *kids = gtk_container_get_children(GTK_CONTAINER(shell)), *out = NULL;

    for (l = kids; l != NULL; l = l->next) {
        if (GTK_IS_MENU_ITEM(l->data) && !GTK_IS_SEPARATOR_MENU_ITEM(l->data) &&
            !GTK_IS_TEAROFF_MENU_ITEM(l->data) && gtk_widget_get_visible(l->data)) {
            out = g_list_append(out, l->data);
        }
    }
    g_list_free(kids);
    return out;
}

/* @reachable: every menu item above this shell is sensitive. gtk_widget_is_sensitive() doesn't follow a
   submenu to the item it hangs from, so an item under a greyed-out menu would otherwise count as
   sensitive although a user can't get to it (P13). */
static void list_shell (GString *out, GtkWidget *shell, const char *prefix, int depth, gboolean reachable)
{
    GList *l, *items = items_of(shell);
    int i = 0;

    for (l = items; l != NULL; l = l->next, i++) {
        GtkWidget *item = l->data, *sub = gtk_menu_item_get_submenu(GTK_MENU_ITEM(item));
        gchar *lab = item_label(item, i), *path = g_strdup_printf("%s|%s", prefix, lab);

        gboolean ok = reachable && gtk_widget_is_sensitive(item);

        g_string_append_printf(out, "%c|%s\n", sub ? 'M' : ok ? 'S' : 'I', path);
        if (sub != NULL && depth < 6) {
            list_shell(out, sub, path, depth + 1, ok);
        }
        g_free(lab);
        g_free(path);
    }
    g_list_free(items);
}

static GList *visible_windows (void)
{
    GList *l, *all = gtk_window_list_toplevels(), *out = NULL;

    for (l = all; l != NULL; l = l->next) {
        if (gtk_widget_get_visible(l->data) &&
            gtk_window_get_window_type(GTK_WINDOW(l->data)) == GTK_WINDOW_TOPLEVEL) {
            out = g_list_append(out, l->data);
        }
    }
    g_list_free(all);
    return out;
}

/* path: "<window>|<label>|<label>..." */
static GtkWidget *find_item (const char *path)
{
    gchar **parts = g_strsplit(path, "|", -1);
    GList *l, *wins = visible_windows();
    GtkWidget *shell = NULL, *found = NULL;
    int k;

    for (l = wins; l != NULL && shell == NULL; l = l->next) {
        if (parts[0] != NULL && strcmp(window_name(l->data), parts[0]) == 0) {
            shell = find_menubar(l->data);
        }
    }
    g_list_free(wins);
    for (k = 1; shell != NULL && parts[k] != NULL; k++) {
        GList *m, *items = items_of(shell);
        int i = 0;

        found = NULL;
        for (m = items; m != NULL && found == NULL; m = m->next, i++) {
            gchar *lab = item_label(m->data, i);

            if (strcmp(lab, parts[k]) == 0) {
                found = m->data;
            }
            g_free(lab);
        }
        g_list_free(items);
        shell = (found != NULL && parts[k + 1] != NULL) ? gtk_menu_item_get_submenu(GTK_MENU_ITEM(found)) : NULL;
        if (parts[k + 1] != NULL) {
            found = NULL;
        }
    }
    g_strfreev(parts);
    return found;
}

static gboolean activate_later (gpointer item)
{
    gtk_menu_item_activate(GTK_MENU_ITEM(item));
    g_object_unref(item);
    return G_SOURCE_REMOVE;
}

static gboolean minibuf_later (gpointer unused)
{
    minibuf_callback();
    return G_SOURCE_REMOVE;
}

/* the first visible, sensitive OK button (stock "gtk-ok" or label "OK") inside @w */
static GtkWidget *find_ok (GtkWidget *w)
{
    GtkWidget *found = NULL;
    GList *l, *kids;

    if (GTK_IS_BUTTON(w) && gtk_widget_get_visible(w) && gtk_widget_is_sensitive(w)) {
        const char *lab = gtk_button_get_label(GTK_BUTTON(w));

        if (lab != NULL && (!strcmp(lab, "gtk-ok") || !strcmp(lab, "_OK") || !strcmp(lab, "OK"))) {
            return w;
        }
    }
    if (!GTK_IS_CONTAINER(w)) {
        return NULL;
    }
    kids = gtk_container_get_children(GTK_CONTAINER(w));
    for (l = kids; l != NULL && found == NULL; l = l->next) {
        found = find_ok(l->data);
    }
    g_list_free(kids);
    return found;
}

static gboolean click_later (gpointer button)
{
    if (gtk_widget_get_toplevel(button) != button && gtk_widget_get_visible(button)) {
        gtk_button_clicked(GTK_BUTTON(button));
    }
    g_object_unref(button);
    return G_SOURCE_REMOVE;
}

/* a window to act on: a modal one first, else the last listed; never the main one or one titled @keep */
static GtkWidget *pick_window (GList *wins, const char *keep)
{
    GtkWidget *pick = NULL;
    GList *l;

    for (l = wins; l != NULL; l = l->next) {
        const char *t = gtk_window_get_title(l->data);

        if (l->data == main_window() || (keep != NULL && t != NULL && !strcmp(t, keep))) {
            continue;
        }
        if (gtk_window_get_modal(l->data)) {
            return l->data;
        }
        pick = l->data;
    }
    return pick;
}

void gw_test (const char *command)
{
    GString *out = g_string_new(NULL);
    GList *l, *wins;

    if (strcmp(command, "ping") == 0) {
        g_string_append(out, "pong");
    } else if (strcmp(command, "menus") == 0) {
        wins = visible_windows();
        for (l = wins; l != NULL; l = l->next) {
            GtkWidget *bar = find_menubar(l->data);

            if (bar != NULL) {
                list_shell(out, bar, window_name(l->data), 0, TRUE);
            }
        }
        g_list_free(wins);
    } else if (g_str_has_prefix(command, "activate ")) {
        GtkWidget *item = find_item(command + 9);

        if (item != NULL && gtk_menu_item_get_submenu(GTK_MENU_ITEM(item)) == NULL) {
            g_string_printf(out, "activated %s", command + 9);
            g_idle_add(activate_later, g_object_ref(item));
        } else {
            g_string_printf(out, "notfound %s", command + 9);
        }
    } else if (g_str_has_prefix(command, "geom ")) {
        GtkWidget *item = find_item(command + 5), *top;
        GtkAllocation a;
        int x, y, ox, oy;

        if (item != NULL && gtk_widget_get_mapped(item) && (top = gtk_widget_get_toplevel(item)) != NULL &&
            gtk_widget_get_window(top) != NULL &&
            gtk_widget_translate_coordinates(item, top, 0, 0, &x, &y)) {
            gtk_widget_get_allocation(item, &a);
            GdkScreen *scr = gtk_widget_get_screen(top);

            gdk_window_get_origin(gtk_widget_get_window(top), &ox, &oy);
            if (ox + x < 0 || oy + y < 0 || ox + x >= gdk_screen_get_width(scr) || oy + y >= gdk_screen_get_height(scr)) {
                /* a popup GTK hasn't placed or sized: P14b saw popups clamped to broadway's 0x0 monitor
                   (1024x768 page, fixed in P14c) with items 1 px wide and 5 million px high, nothing drawn */
                g_string_printf(out, "notready %d %d (item %dx%d, screen %dx%d)", ox + x, oy + y, a.width, a.height,
                                gdk_screen_get_width(scr), gdk_screen_get_height(scr));
            } else {
                g_string_printf(out, "geom %d %d %d %d", ox + x, oy + y, a.width, a.height);
            }
        } else {
            g_string_append(out, "notfound");
        }
    } else if (strcmp(command, "wins") == 0) {
        wins = visible_windows();
        for (l = wins; l != NULL; l = l->next) {
            g_string_append_printf(out, "%s|%s\n", l->data == main_window() ? "main" :
                                   gtk_window_get_modal(l->data) ? "modal" : "window",
                                   gtk_window_get_title(l->data) ? gtk_window_get_title(l->data) : "");
        }
        g_list_free(wins);
    } else if (strcmp(command, "close") == 0 || g_str_has_prefix(command, "close ")) {
        const char *keep = command[5] == ' ' ? command + 6 : NULL;
        int n = 0;

        wins = visible_windows();
        for (l = wins; l != NULL; l = l->next) {
            const char *t = gtk_window_get_title(l->data);

            if (l->data != main_window() && !(keep != NULL && t != NULL && !strcmp(t, keep))) {
                gtk_window_close(l->data);
                n++;
            }
        }
        g_list_free(wins);
        g_string_printf(out, "closed %d", n);
    } else if (g_str_has_prefix(command, "menuinfo ")) {
        /* P14b: sizes the items of a menu ask for (the Help popup got a negative item width) */
        GtkWidget *mi = find_item(command + 9), *sub = mi != NULL ? gtk_menu_item_get_submenu(GTK_MENU_ITEM(mi)) : NULL;

        if (sub != NULL) {
            GList *m, *items = items_of(sub);
            int i = 0, mw, nw;

            gtk_widget_get_preferred_width(sub, &mw, &nw);
            g_string_printf(out, "menu %s width %d/%d\n", command + 9, mw, nw);
            for (m = items; m != NULL; m = m->next, i++) {
                GtkWidget *it = m->data, *img = GTK_IS_IMAGE_MENU_ITEM(it) ? gtk_image_menu_item_get_image(GTK_IMAGE_MENU_ITEM(it)) : NULL;
                gchar *lab = item_label(it, i);
                gint tg = 0, iw = -1, inw = -1;

                gtk_menu_item_toggle_size_request(GTK_MENU_ITEM(it), &tg);
                gtk_widget_get_preferred_width(it, &mw, &nw);
                if (img != NULL) {
                    gtk_widget_get_preferred_width(img, &iw, &inw);
                }
                g_string_append_printf(out, "%s %s width %d/%d toggle %d image %s %d/%d%s\n", lab, G_OBJECT_TYPE_NAME(it),
                                        mw, nw, tg, img != NULL ? G_OBJECT_TYPE_NAME(img) : "-", iw, inw,
                                        img != NULL && gtk_widget_get_visible(img) ? " visible" : "");
                g_free(lab);
            }
            g_list_free(items);
        } else {
            g_string_append(out, "notfound");
        }
    } else if (g_str_has_prefix(command, "popupinfo ")) {
        /* P14b: how GTK sized and placed an open popup menu, and the monitor it measured against */
        GtkWidget *mi = find_item(command + 10), *sub = mi != NULL ? gtk_menu_item_get_submenu(GTK_MENU_ITEM(mi)) : NULL;
        GtkWidget *top = sub != NULL ? gtk_widget_get_toplevel(sub) : NULL;

        if (sub != NULL && top != NULL) {
            GtkAllocation a, ta;
            GdkRectangle geo, wa;
            GdkWindow *gw = gtk_widget_get_window(top);
            GdkMonitor *mon = gdk_display_get_monitor_at_window(gdk_display_get_default(),
                                                                gtk_widget_get_window(main_window()));
            int mh, nh, gx = 0, gy = 0, gwd = 0, ght = 0;

            gtk_widget_get_allocation(sub, &a);
            gtk_widget_get_allocation(top, &ta);
            gtk_widget_get_preferred_height(sub, &mh, &nh);
            if (gw != NULL) {
                gdk_window_get_geometry(gw, &gx, &gy, &gwd, &ght);
            }
            gdk_monitor_get_geometry(mon, &geo);
            gdk_monitor_get_workarea(mon, &wa);
            g_string_printf(out, "%s mapped %d: menu alloc %d,%d %dx%d (height %d/%d), window alloc %dx%d, "
                            "gdk %d,%d %dx%d; monitor %d,%d %dx%d, workarea %d,%d %dx%d",
                            command + 10, gtk_widget_get_mapped(sub), a.x, a.y, a.width, a.height, mh, nh,
                            ta.width, ta.height, gx, gy, gwd, ght, geo.x, geo.y, geo.width, geo.height,
                            wa.x, wa.y, wa.width, wa.height);
        } else {
            g_string_append(out, "notfound");
        }
    } else if (g_str_has_prefix(command, "move ")) {
        int x = 0, y = 0;

        if (main_window() != NULL && sscanf(command + 5, "%d %d", &x, &y) == 2) {
            gtk_window_move(GTK_WINDOW(main_window()), x, y);
            g_string_append(out, "moved");
        } else {
            g_string_append(out, "nomove");
        }
    } else if (strcmp(command, "minibuf") == 0) {
        g_string_append(out, "minibuf");
        g_idle_add(minibuf_later, NULL);
    } else if (g_str_has_prefix(command, "entry ")) {
        GtkWidget *win, *focus;

        wins = visible_windows();
        win = pick_window(wins, NULL);
        focus = win != NULL ? gtk_window_get_focus(GTK_WINDOW(win)) : NULL;
        if (focus != NULL && GTK_IS_ENTRY(focus)) {
            gtk_entry_set_text(GTK_ENTRY(focus), command + 6);
            g_string_append(out, "entry ok");
        } else {
            g_string_append(out, "noentry");
        }
        g_list_free(wins);
    } else if (strcmp(command, "ok") == 0 || g_str_has_prefix(command, "ok ")) {
        GtkWidget *win, *button;

        wins = visible_windows();
        win = pick_window(wins, command[2] == ' ' ? command + 3 : NULL);
        button = win != NULL ? find_ok(win) : NULL;
        if (button != NULL) {
            g_string_printf(out, "ok %s", window_name(win));
            g_idle_add(click_later, g_object_ref(button));
        } else {
            g_string_append(out, "nook");
        }
        g_list_free(wins);
    } else {
        g_string_printf(out, "unknown %s", command);
    }
    reply(out);
}
