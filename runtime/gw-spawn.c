/* P9: g_spawn_command_line_sync() for the browser, where there is no fork/exec. gretl runs gnuplot this way
 * (lib/src/gretl_utils.c gretl_spawn(), lib/src/graphing.c get_gp_version_info(); patch 0012 calls this
 * function under __EMSCRIPTEN__). Same signature and meaning as GLib's.
 *
 * gnuplot is a separate program: a WebAssembly module of its own (gnuplot/gnuplot.wasm, P8b), which the page
 * (web/gui/page.js) downloads when it is first started. The two share no code or memory, only files and a pipe.
 * gw_spawn() (the port's runtime, in gretl's module only) asks the page to start it, which runs it as a job in
 * gnuplot's own worker (web/gnuplot/gnuplot-worker.js, P8c). There is no waitpid(). So:
 *  - the child's place holder in the page has the write end of a pipe; when gnuplot exits the kernel closes the pipe,
 *    and the read end here reaches EOF. g_poll() suspends the wasm stack meanwhile (the port's gw_poll);
 *  - stdout/stderr: GW_STDOUT/GW_STDERR name files that gnuplot writes them to and closes at exit
 *    (patches/gui-deps/gnuplot-6.0.6-gretl-web.patch);
 *  - exit status: the page (web/gui/page.js) writes it to /tmp/.gw-exit/<pid> before the kernel closes the
 *    child's pipes; files and pipe events reach this process in order, so it is there at EOF.
 * Only programs that the page has a module for can run (gnuplot); anything else fails with G_SPAWN_ERROR_NOENT. */
#include <string.h>
#include <stdlib.h>
#include <unistd.h>
#include <poll.h>
#include <glib.h>
#include <glib/gstdio.h>
#include "gwrt.h"

gboolean gw_spawn_command_line_sync (const gchar *command_line, gchar **standard_output,
                                     gchar **standard_error, gint *wait_status, GError **error);

static const char *programs[] = { "gnuplot", NULL };   /* web/gui/page.js has its module */

static gchar *slurp_and_remove (const char *path)
{
    gchar *s = NULL;

    if (!g_file_get_contents(path, &s, NULL, NULL)) {
        s = g_strdup("");
    }
    g_remove(path);
    return s;
}

gboolean gw_spawn_command_line_sync (const gchar *command_line, gchar **standard_output,
                                     gchar **standard_error, gint *wait_status, GError **error)
{
    static int seq;
    gchar **argv = NULL, **envp, *base, *out, *err, *st;
    gboolean known = FALSE;
    int fds[2], pid, i;

    if (standard_output) *standard_output = NULL;
    if (standard_error) *standard_error = NULL;
    if (wait_status) *wait_status = 0;

    if (!g_shell_parse_argv(command_line, NULL, &argv, error)) {
        return FALSE;
    }
    base = g_path_get_basename(argv[0]);
    for (i = 0; programs[i] != NULL; i++) {
        if (strcmp(base, programs[i]) == 0) known = TRUE;
    }
    if (!known) {
        g_set_error(error, G_SPAWN_ERROR, G_SPAWN_ERROR_NOENT,
                    "%s: this program is not available in the browser version of gretl", base);
        g_free(base);
        g_strfreev(argv);
        return FALSE;
    }
    g_free(base);

    g_mkdir_with_parents("/tmp/.gw-exit", 0700);
    seq++;
    out = g_strdup_printf("/tmp/gw-spawn-%d-%d.out", (int) getpid(), seq);
    err = g_strdup_printf("/tmp/gw-spawn-%d-%d.err", (int) getpid(), seq);
    envp = g_get_environ();
    envp = g_environ_setenv(envp, "GW_STDOUT", out, TRUE);
    envp = g_environ_setenv(envp, "GW_STDERR", err, TRUE);

    if (gw_pipe(fds) != 0 || (pid = gw_spawn(argv, envp, -1, fds[1])) <= 0) {
        g_set_error(error, G_SPAWN_ERROR, G_SPAWN_ERROR_FAILED, "could not start %s", argv[0]);
        g_strfreev(envp); g_strfreev(argv); g_free(out); g_free(err);
        return FALSE;
    }
    close(fds[1]);   /* the child holds it now */

    for (;;) {       /* until EOF: the child has exited */
        GPollFD p = { fds[0], G_IO_IN | G_IO_HUP | G_IO_ERR, 0 };
        char buf[256];
        ssize_t n;

        g_poll(&p, 1, -1);
        n = read(fds[0], buf, sizeof buf);
        if (n == 0 || (n < 0 && p.revents & (G_IO_HUP | G_IO_ERR))) break;
    }
    close(fds[0]);

    st = g_strdup_printf("/tmp/.gw-exit/%d", pid);
    {
        gchar *s = slurp_and_remove(st);
        int code = *s ? atoi(s) : 0;   /* no file: a page without the exit hook; assume success */

        if (wait_status) *wait_status = (code & 0xff) << 8;   /* as waitpid(): WEXITSTATUS */
        g_free(s);
    }
    if (standard_output) *standard_output = slurp_and_remove(out); else g_remove(out);
    if (standard_error) *standard_error = slurp_and_remove(err); else g_remove(err);

    g_free(st); g_free(out); g_free(err);
    g_strfreev(envp);
    g_strfreev(argv);
    return TRUE;
}
