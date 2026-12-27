# G4 — Go/no-go report: gretl's GTK GUI in the browser

Date: 2026-12-27. Inputs: G3 build (gui.yml run 52179872741), G_CALLBACK check (gui.yml run 52182317281,
artifact `gui-compile` → `t/callcheck/`), the owner's test of the G3 site in Chrome.
**Decision needed from the owner:** continue with the GTK route (P chunks) or stay with the console (E9, live).

## Where G3 got to

- gretl's real GUI (`gui/`, 56 objects, gretl 2118d7a + 7 small patches) links with libgretl, the plugins, the
  GIMP port's GTK 3.24.52 stack, gtksourceview 4.8.4 and libcurl 8.24.0 into one module: app.wasm 24.5 MB, root
  image 9.5 MB (gretl share tree, plugin data, icons, fonts).
- In headless Chrome the main window opens: menus, toolbar icons, variable list (screenshot in run 52179872741).
- Start-up needed two gretl patches (0006: no "running as root" question, 0007: no GNOME settings lookup).

## The crash the owner saw

Clicking a menu item traps with `RuntimeError: function signature mismatch in g_cclosure_marshal_VOID__VOID,
called from gtk_action_activate`.

**Cause.** GTK calls a menu item's handler (a `GtkActionEntry` callback, connected to `GtkAction::activate`)
as `void handler(GtkAction *action, gpointer user_data)` — wasm type `(i32, i32) -> ()`. Many gretl handlers
are declared with fewer or other parameters, e.g. `void open_data (GtkAction *action)` (one argument) or
`static void auto_store (void)`. On x86 the extra argument is ignored; in WebAssembly an indirect call must
match the callee's type exactly, so it traps.

**Which handler.** The owner's message didn't name the menu item, so it can't be pinned to one entry. Every
one of the **121 menu entries** listed in `t/callcheck/actions.txt` traps in exactly this way (74 distinct
handlers). The most likely first click, *File › Open data › User file…*, is `gretl.c:1771` →
`open_data (GtkAction *action)` (callbacks.c:190), type `i:v`, called as `ii:v`. Other frequent ones:
`display_pdf_help` (10 entries), `new_script_callback` (9), `filter_callback` (7), `open_data`, `ur_callback`,
`logs_etc_callback` (4 each). Exact menu item → handler mapping: `actions.txt`.

## Why the link check said 0

G3's link ran the port's `checksigs.py` over the whole link: **8447 objects, 34700 functions, 0 defined with
more than one type.** That check only finds a function *defined* with two types. It can't see a function cast
through `G_CALLBACK()` and called later through another type, which is how GTK signal handlers work.
(The port's `typescan` does compare those, but treats callbacks in struct initialisers — gretl's menu tables —
as untyped, and it needs the GTK build trees.) So G4 added `scripts/gui-callcheck.py`: it runs the port's
`typescan/funcs` (clang-18, unchanged) over every `gui/` source and compares each `G_CALLBACK` handler's own
type with the type its signal calls it through (signal type = the class-struct field of that name, plus
`user_data`; menu tables = `GtkAction::activate`; radio actions = `changed`).

## Counts (gui/, gretl 2118d7a)

| | references |
|---|---|
| `G_CALLBACK` references | **1282** (64 sources read, 0 unreadable) |
| type matches the call | 608 |
| **mismatched — traps when the signal fires** | **220** (117 handlers) |
| unclear (call type not derivable statically) | 454 |

Mismatches by file: gretl.c 124 · dialogs.c 30 · ssheet.c 7 · dlgutils.c 6 · gpt_dialog.c 6 · selector.c 5 ·
settings.c 5 · viewers.c 5 · about.c 4 · console.c 3 · helpfiles.c 3 · winstack.c 3 · callbacks.c, fnsave.c,
gpt_control.c, gui_utils.c, textbuf.c, textutil.c 2 each · calculator.c, filters.c, graphics.c, join-gui.c,
series_view.c, tabwin.c, toolbar.c 1 each (25 files).

By signal: menu entries (activate) 121 · clicked 58 · destroy 16 · delete-event 5 · button-press-event 5 ·
show 3 · enter-notify-event 2 · response 2 · paste-clipboard 2 · button-release-event, leave-notify-event,
realize, switch-page, deactivate, radio changed 1 each.

By type (handler → call): `i:v → ii:v` 114 (missing `user_data`) · `:v → ii:v` 63 (no parameters) ·
`ii:i → ii:v` 23 (returns a value, signal is void) · `iii:v → iii:i` 6 and `ii:v → iii:i` 4 (event handlers
that don't return gboolean) · rest ≤ 3.

Unclear (454), by reason: signal name shared by classes with different types and the instance is a plain
`GtkWidget *` (2/3/5 candidate types: 251) · gretl's own toolbar table `GretlToolItem` (87) · passed to
gretl's `add_popup_item()` (28) · stored in gretl structs (`item->func`, `item.callback`, `entry.callback`,
`child->callback`: 69) · other (19). These need gretl-specific rules (e.g. `GretlToolItem.func` → `clicked`)
or instance-type inference; expect a similar mismatch rate (220 of 828 resolved = 27 %), i.e. roughly another 120.

## Can a dataset be opened and OLS run through the GUI?

Not yet. *File › Open data* is one of the trapping menu entries (`open_data`), and *Model › Ordinary Least
Squares* goes through the same `GtkActionEntry` mechanism. This wasn't automated in CI; it follows from the
owner's observation plus the static result above.

## Fixing it

The mismatches are mechanical. CLAUDE.md's rule applies: give the handler the full parameter list (unused
ones named `unused`) or add a `_cb` wrapper; never `EMULATE_FUNCTION_POINTER_CASTS`. A handler called from
several signals with different types needs a wrapper per type. The fix can be checked by re-running
`gui-callcheck.py` (target: 0 mismatched) and later by the menu test (P13).

**Owner question (affects patch form):** CLAUDE.md asks for `#ifdef __EMSCRIPTEN__` blocks. Adding the
missing `gpointer unused` parameters is correct C on every platform; wrapping ~120 handler definitions in
`#ifdef` would double them and be harder to upstream. Proposal: allow these signature fixes as plain
(unconditional) patches, still one topic per patch file.

## Revised estimate (P1–P7 → 4 chunks)

| Chunk | Content |
|---|---|
| P1 | gretl.c: 124 mismatches (menu tables: 74 handlers, many defined in callbacks.c, library.c, helpfiles.c, …) |
| P2 | the other 24 files: 96 mismatches |
| P3 | checker rules for the 454 unclear (GretlToolItem, add_popup_item, gretl's callback structs, instance types) |
| P4 | fix what P3 finds (~120 expected) |

Then P13 (menu test) catches the rest at run time; the port's `tools/callcheck` (instrumented build that logs
every mismatched indirect call instead of trapping) is a good debugging aid there. Remaining GUI estimate
(P block): about 19 sessions instead of 22 (P1–P7 become P1–P4). Other known GUI gaps: plots (P8/P9), network access, gretl.lang,
persistence (P12) — `docs/gaps.md`.

## Recommendation

**Go.** The hard parts of the GTK route work: gretl's unmodified GUI compiles against the port's GTK, links
clean, and runs in the browser after two small start-up patches. The blocker found here is large in number
but uniform and mechanical, measurable by a script, and every fix is valid C upstream too. The console stays
live as the fallback product meanwhile.
