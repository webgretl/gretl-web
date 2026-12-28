/* P8: gretl's module holds more than one program. As with the GIMP port's plug-ins (tools/plugins.py),
 * every process is a Worker running the same .wasm, and main() picks the program by argv[0]:
 * ".../gnuplot" runs gnuplot (its objects namespaced with the prefix p_gnuplot__ by the port's
 * tools/wasmsym.py in scripts/gui-link.sh); anything else runs gretl's GUI (main renamed to gretlapp_). */
#include <string.h>

extern int gretlapp___main_argc_argv (int argc, char **argv);
extern int p_gnuplot____main_argc_argv (int argc, char **argv);

int main (int argc, char **argv)
{
    const char *base = strrchr(argv[0], '/');

    base = base ? base + 1 : argv[0];
    if (!strcmp(base, "gnuplot")) {
        return p_gnuplot____main_argc_argv(argc, argv);
    }
    return gretlapp___main_argc_argv(argc, argv);
}
