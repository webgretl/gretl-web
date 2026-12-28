/* P8: gretl's module holds more than one program. As with the GIMP port's plug-ins (tools/plugins.py),
 * every process is a Worker running the same .wasm, and main() picks the program by argv[0]:
 * ".../gnuplot" runs gnuplot (its objects namespaced with the prefix p_gnuplot__ by the port's
 * tools/wasmsym.py in scripts/gui-link.sh); anything else runs gretl's GUI (main renamed to gretlapp_).
 * P9: a child started by runtime/gw-spawn.c gets GW_STDOUT / GW_STDERR: its stdout/stderr go to those
 * files, closed at exit so that the parent has them when the child's pipe closes. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

extern int gretlapp___main_argc_argv (int argc, char **argv);
extern int p_gnuplot____main_argc_argv (int argc, char **argv);

static int redirected;

static void close_redirected (void)
{
    fflush(stdout);
    fflush(stderr);
    if (redirected & 1) fclose(stdout);
    if (redirected & 2) fclose(stderr);
}

static void redirect (void)
{
    const char *o = getenv("GW_STDOUT"), *e = getenv("GW_STDERR");

    if (o != NULL && *o && freopen(o, "w", stdout) != NULL) redirected |= 1;
    if (e != NULL && *e && freopen(e, "w", stderr) != NULL) redirected |= 2;
    if (redirected) atexit(close_redirected);
}

int main (int argc, char **argv)
{
    const char *base = strrchr(argv[0], '/');

    base = base ? base + 1 : argv[0];
    if (!strcmp(base, "gnuplot")) {
        redirect();
        return p_gnuplot____main_argc_argv(argc, argv);
    }
    return gretlapp___main_argc_argv(argc, argv);
}
