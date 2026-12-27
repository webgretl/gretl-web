/* Readline stand-in for gretlcli (gretl-web E5): no line editing. Provides the readline symbols
   gretlcli.c uses, plus rl_gets()/initialize_readline(), which gretl normally takes from
   cli/complete.c (built only with real readline). rl_gets reads a plain line from stdin. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "readline/readline.h"

int rl_done;

int rl_bind_key (int key, rl_command_func_t *function) { (void) key; (void) function; return 0; }

char *readline (const char *prompt)
{
    char buf[8192];

    if (prompt != NULL) { fputs(prompt, stdout); fflush(stdout); }
    if (fgets(buf, sizeof buf, stdin) == NULL) return NULL;
    buf[strcspn(buf, "\n")] = '\0';
    return strdup(buf);
}

/* as in cli/complete.c: free the previous line, read a new one */
char *rl_gets (char **line_read, const char *prompt)
{
    free(*line_read);
    *line_read = readline(prompt);
    return *line_read;
}

void initialize_readline (void) {}
