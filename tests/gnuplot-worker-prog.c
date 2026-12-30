/* SPDX-License-Identifier: MIT
 * Copyright (c) 2026 The gretl-web project
 *
 * Stands in for gnuplot in tests/gnuplot-worker.mjs. Each argument is one step, "verb" or "verb:operand" or "verb:operand:operand";
 * the steps run in order. It is built with the settings that matter to the worker (OUT is a folder outside the repository):
 *
 *   emcc tests/gnuplot-worker-prog.c -O2 -o $OUT/gnuplot.js -sMODULARIZE -sEXPORT_NAME=createGnuplot -sENVIRONMENT=worker \
 *     -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1 -sFORCE_FILESYSTEM=1 -lworkerfs.js \
 *     -sEXPORTED_RUNTIME_METHODS=FS,ENV,WORKERFS,callMain -fwasm-exceptions -sSUPPORT_LONGJMP=wasm
 */

#include <errno.h>
#include <setjmp.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

static FILE *report;            /* what the test reads back */
static const char *atexit_path;
static char early_env[64];

/* Runs before main(): was the environment already set? */
__attribute__((constructor)) static void read_env_early(void)
{
    const char *s = getenv("EARLY");
    snprintf(early_env, sizeof early_env, "%s", s ? s : "(unset)");
}

static void at_exit(void)
{
    FILE *f = fopen(atexit_path, "w");
    if (f) fputs("from atexit", f);  /* left open: only the C library's own exit code flushes it */
}

static void write_text(const char *path, const char *mode, const char *text)
{
    FILE *f = fopen(path, mode);
    if (!f) {
        fprintf(report, "%s: %s\n", path, strerror(errno));
        return;
    }
    fputs(text, f);
    fclose(f);
}

static void show(const char *path)
{
    char buf[256];
    size_t n;
    FILE *f = fopen(path, "r");
    if (!f) {
        fprintf(report, "%s: %s\n", path, strerror(errno));
        return;
    }
    fprintf(report, "%s=", path);
    while ((n = fread(buf, 1, sizeof buf, f)) > 0) fwrite(buf, 1, n, report);
    fputc('\n', report);
    fclose(f);
}

static volatile int zero;

static int step(const char *verb, char *a, char *b)
{
#define IS(s) (!strcmp(verb, s))
    if (IS("write")) write_text(a, "w", b);
    else if (IS("append")) write_text(a, "a", b);
    else if (IS("patch")) write_text(a, "r+", b);       /* overwrites the start, in place */
    else if (IS("truncate")) write_text(a, "w", "");
    else if (IS("remove")) unlink(a);
    else if (IS("rename")) rename(a, b);
    else if (IS("symlink")) symlink(a, b);
    else if (IS("mkdir")) mkdir(a, 0777);
    else if (IS("chmod0")) chmod(a, 0);
    else if (IS("read")) show(a);
    else if (IS("env")) fprintf(report, "env %s=%s\n", a, getenv(a) ? getenv(a) : "(unset)");
    else if (IS("early")) fprintf(report, "early=%s\n", early_env);
    else if (IS("isdir")) {
        struct stat st;
        fprintf(report, "isdir %s=%d\n", a, stat(a, &st) == 0 && S_ISDIR(st.st_mode));
    } else if (IS("mtime")) {
        struct stat st;
        fprintf(report, "mtime %s=%lld\n", a, stat(a, &st) ? -1LL : (long long) st.st_mtime);
    } else if (IS("cwd")) {
        char buf[256];
        fprintf(report, "cwd=%s\n", getcwd(buf, sizeof buf));
    } else if (IS("stdin")) {
        int c = getchar();
        fprintf(report, "stdin eof=%d error=%d tty=%d\n", c == EOF && feof(stdin), ferror(stdin) != 0, isatty(0));
    } else if (IS("say")) printf("%s", a);              /* no newline is added */
    else if (IS("complain")) fprintf(stderr, "%s\n", a);
    else if (IS("open")) {                              /* never closed */
        FILE *f = fopen(a, "w");
        if (f) fputs(b, f);
    } else if (IS("atexit")) {
        atexit_path = a;
        atexit(at_exit);
    } else if (IS("alloc")) {
        size_t n = (size_t) atoi(a) << 20;
        char *p = malloc(n);
        if (p) memset(p, 1, n);
        fprintf(report, "alloc=%d\n", p && p[n - 1] == 1);
    } else if (IS("longjmp")) {
        jmp_buf env;
        if (!setjmp(env)) longjmp(env, 1);
        fputs("longjmp ok\n", report);
    } else if (IS("exit")) exit(atoi(a));
    else if (IS("return")) return atoi(a);
    else if (IS("abort")) abort();
    else if (IS("trap")) printf("%d\n", atoi("7") / zero);
    else if (IS("segv")) *(volatile int *) 0xfffffff0u = 1;
    return -1;
}

int main(int argc, char **argv)
{
    report = fopen("report.txt", "w");
    if (!report) return 99;
    fprintf(report, "argc=%d\nargv0=%s\n", argc, argv[0]);
    for (int i = 1; i < argc; i++) {
        char *a = strchr(argv[i], ':'), *b = NULL;
        if (a) {
            *a++ = '\0';
            if ((b = strchr(a, ':'))) *b++ = '\0';
        }
        int status = step(argv[i], a ? a : "", b ? b : "");
        if (status >= 0) return status;
    }
    return 0;
}
