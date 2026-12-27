/* web_session.c: a persistent gretl session for the browser console (chunk E8).
 *
 * gretlcli.c is compiled into this file with its main() renamed, so the command
 * loop, "run" handling, error handling and printed output are gretlcli's own.
 * What differs from `gretlcli -b script.inp`:
 *   - gw_init() does main()'s setup once; dataset, models, scalars, functions,
 *     bundles etc. persist across calls.
 *   - gw_run(path) executes a script file like `run path` in batch mode and
 *     returns instead of exiting (gretlcli exit()s at the end of a batch and on a
 *     fatal error). The JS side writes each submitted script to a file first.
 * Output goes to stdout/stderr (Emscripten's print/printErr), which the worker
 * forwards to the page line by line while a script runs.
 */

#define main gretlcli_main
#include "gretlcli.c"
#undef main

#include <emscripten/emscripten.h>

static DATASET *w_dset;
static MODEL *w_model;
static ExecState w_state;
static CMD w_cmd;
static PRN *w_prn;
static char *w_line;

EMSCRIPTEN_KEEPALIVE int gw_init (void)
{
    int err = 0;

    if (w_dset != NULL) {
        return 0;
    }
    force_language(LANG_AUTO);
    libgretl_init();
    logo(0);
    session_time(NULL);
    cli_read_rc();   /* sets gretl's paths (share dir, working dir), as gretlcli's main() does */

    w_dset = datainfo_new();
    w_prn = gretl_print_new(GRETL_PRINT_STDOUT, &err);
    w_line = malloc(MAXLINE);
    w_model = allocate_working_model();
    if (w_dset == NULL || err || w_line == NULL || w_model == NULL) {
        return E_ALLOC;
    }
    gretl_cmd_init(&w_cmd);
    gretl_exec_state_init(&w_state, 0, w_line, &w_cmd, w_model, w_prn);
    batch = 1;
    fflush(stdout);
    return 0;
}

/* gretlcli's gretl_abort() without the exit(): close every open input file */
static void web_abort (const char *line)
{
    const char *tokline = get_parser_errline();

    fprintf(stderr, "\ngretlcli: error executing script: halting\n");
    if (tokline != NULL && *tokline != '\0' && strcmp(tokline, line)) {
        fprintf(stderr, "> %s\n", tokline);
    }
    if (*line != '\0') {
        fprintf(stderr, "> %s\n", line);
    }
    while (fb != NULL) {
        fclose(fb);
        fb = pop_input_file();
    }
    runit = 0;
}

/* Runs the script in @path in the persistent session (the loop is main()'s
   command loop, minus the parts for interactive use). Returns gretl's error
   code for the last command (0 = success). */
EMSCRIPTEN_KEEPALIVE int gw_run (const char *path)
{
    char linecopy[MAXLINE];
    int err;

    if (w_dset == NULL && (err = gw_init()) != 0) {
        return err;
    }

    /* state left over from a script that stopped half-way */
    if (gretl_compiling_loop()) {
        gretl_abort_compiling_loop();
    }
    gretl_if_state_clear();
    gretl_error_clear();
    w_cmd.ci = 0;
    runit = 0;
    *w_state.runfile = '\0';   /* else re-running the same file reads as an infinite loop */

    snprintf(w_line, MAXLINE, strchr(path, ' ') ? "run \"%s\"" : "run %s", path);
    err = cli_exec_line(&w_state, w_dset, NULL);
    *linecopy = '\0';

    while (w_cmd.ci != QUIT && fb != NULL) {
        if (err && gretl_error_is_fatal()) {
            web_abort(linecopy);
            break;
        }
        if (gretl_execute_loop()) {
            w_state.cmd->ci = RUNLOOP;
            err = cli_exec_line(&w_state, w_dset, NULL);
            w_state.cmd->ci = 0;
            continue;
        }
        err = cli_get_input_line(&w_state, path);
        if (err) {
            errmsg(err, w_prn);
            web_abort(linecopy);
            break;
        } else if (w_cmd.ci == QUIT) {
            /* end of the current script file */
            cli_exec_line(&w_state, w_dset, NULL);
            if (runit == 0) {
                err = gretl_if_state_check(0);
                if (err) {
                    errmsg(err, w_prn);
                }
            }
            continue;
        }
        if (!w_state.in_comment) {
            if (w_cmd.context == FOREIGN || w_cmd.context == MPI ||
                gretl_compiling_python(w_line)) {
                tailstrip(w_line);
            } else {
                err = maybe_get_input_line_continuation(w_line);
                if (err) {
                    errmsg(err, w_prn);
                    web_abort(linecopy);
                    break;
                }
            }
        }
        strcpy(linecopy, w_line);
        tailstrip(linecopy);
        err = cli_exec_line(&w_state, w_dset, NULL);
    }

    fflush(stdout);
    fflush(stderr);
    return err;
}

/* gretl's working directory (where "outfile", "store" etc. write by default) */
EMSCRIPTEN_KEEPALIVE const char *gw_workdir (void)
{
    return gretl_workdir();
}
