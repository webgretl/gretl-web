/* Minimal stand-in for GNU readline, enough for gretl's cli/gretlcli.c without line editing
   (gretl-web E5). gretlcli only uses readline when stdin and stdout are terminals; batch mode
   (-b) never does. See runtime/readline-stub/readline-stub.c and docs/gaps.md. */
#ifndef GW_READLINE_STUB_H
#define GW_READLINE_STUB_H
typedef int rl_command_func_t (int count, int key);
extern int rl_done;
int rl_bind_key (int key, rl_command_func_t *function);
char *readline (const char *prompt);
#endif
