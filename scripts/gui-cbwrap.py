#!/usr/bin/env python3
"""P1/P2: writes `_cb` wrappers for G_CALLBACK handlers whose type differs from the type GTK calls them
with (as found by scripts/gui-callcheck.py), into one gui/ source file of a gretl checkout.

For each mismatched reference in <file> it adds a static wrapper with exactly the called type (all
arguments are pointers on wasm32: gpointer) and changes that G_CALLBACK(handler) to G_CALLBACK(handler_cb).
The wrapper passes the handler the first arguments it declares (what it received natively; the rest of a
native call's arguments were ignored), 0 for parameters the signal doesn't supply, and returns FALSE when
the signal expects a gboolean from a handler that returns nothing (natively that value was undefined).
Wrappers go just before the top-level declaration holding the first reference. Preprocessor
conditions: a wrapper is guarded by the #if/#ifdef/#ifndef blocks all its references share; if the first
reference sits in a block that another reference is outside of, the wrapper moves above that block (only if
the wrapped function is declared before that point). #elif/#else cases stop the script (edit by hand).
Usage: scripts/gui-cbwrap.py <callbacks.json> <gretl source dir> <gui file, e.g. gretl.c>
"""
import collections, glob, json, re, sys

rows, src, fname = json.load(open(sys.argv[1])), sys.argv[2].rstrip('/'), sys.argv[3]
path = f'{src}/gui/{fname}'
lines = open(path, encoding='latin-1', newline='').read().split('\n')
# wrappers are static: a name only has to be free in this file and in the headers it may include
alltext = '\n'.join(open(f, encoding='latin-1').read() for f in [path, *glob.glob(f'{src}/gui/*.h'), *glob.glob(f'{src}/lib/src/*.h')])
bad = [x for x in rows if x['expected'] and x['expected'] != x['own'] and x['where'].split(':')[0] == fname]

# void event handlers that always handle the event themselves (pop up a menu, start a window drag, destroy
# the dialog): their wrapper returns TRUE ("handled"); all others return FALSE (let GTK go on).
RETURN_TRUE = {'tool_item_popup', 'drag_to_move', 'vwin_winlist_popup', 'window_list_popup', 'joiner_deleted'}
PTR = lambda t: '*' in t or t.strip() in ('gpointer', 'gconstpointer')
INT = re.compile(r'^(const )?(g?u?int|g?u?long|gboolean|gsize|gssize|guint\d*|gint\d*|unsigned( int)?|int|long|char|gchar|guchar)$')

names = {}   # (handler, expected) -> wrapper name
def wname(h, e):
    if (h, e) in names: return names[(h, e)]
    n = h + '_cb'; k = 2
    while re.search(rf'\b{n}\b', alltext) or n in names.values(): n = f'{h}_cb{k}'; k += 1
    names[(h, e)] = n; return n

def wrapper(x, n):
    args, ret = x['expected'].split(':')
    assert set(args) <= {'i'} and ret in ('v', 'i'), x
    params, call = [], []
    for k in range(len(args)):
        params.append(f'gpointer p{k}' if k < len(x['params']) else ('gpointer unused' if k == len(x['params']) else f'gpointer unused{k}'))
    for k, (t, _) in enumerate(x['params']):
        if k >= len(args): call.append('NULL' if PTR(t) else '0')
        elif PTR(t): call.append(f'p{k}')
        elif INT.match(t.strip()): call.append(f'GPOINTER_TO_INT(p{k})')
        else: raise SystemExit(f"{x['where']}: {x['handler']}: can't pass {t}")
    c = f"{x['handler']}({', '.join(call)})"
    if ret == 'i':
        body = f'    return {c};' if x['own'].endswith(':i') else f'    {c};\n    return {"TRUE" if x["handler"] in RETURN_TRUE else "FALSE"};'
        rt = 'gboolean'
    else:
        body, rt = f'    {c};', 'void'
    return f"static {rt} {n} ({', '.join(params)})\n{{\n{body}\n}}\n"

def decl_start(i):
    """index of the first line of the top-level declaration that holds line i (0-based)"""
    while i > 0 and not re.match(r'^[A-Za-z_]', lines[i]): i -= 1
    while i > 0 and re.match(r'^[A-Za-z_][^;{}]*$', lines[i - 1]) and not lines[i - 1].startswith('#'): i -= 1
    if i > 0 and lines[i - 1].rstrip().endswith('*/'):
        j = i - 1
        while j > 0 and '/*' not in lines[j]: j -= 1
        i = j
    return i

# preprocessor stack per line: list of (directive text, line index of the opening #if)
stack, ctx = [], []
for i, l in enumerate(lines):
    m = re.match(r'\s*#\s*(if|ifdef|ifndef|elif|else|endif)\b(.*)', l)
    ctx.append(list(stack))   # the stack in effect on this line (a directive line itself: before it)
    if m:
        d = m[1]
        if d in ('if', 'ifdef', 'ifndef'): stack.append((f'#{d}{m[2]}'.split('/*')[0].strip(), i))
        elif d in ('elif', 'else'): stack[-1] = (stack[-1][0] + ' | #' + d, stack[-1][1])
        else: stack.pop()

def declared_before(h, i):
    if re.match(r'^(gtk|gdk|g)_', h): return True   # GTK/GLib: declared by the headers at the top
    return re.search(rf'\b{re.escape(h)}\s*\(', '\n'.join(lines[:i])) is not None

uses = collections.defaultdict(list); changed = 0
for x in sorted(bad, key=lambda x: int(x['where'].split(':')[1])):
    ln = int(x['where'].split(':')[1]) - 1; h = x['handler']; n = wname(h, x['expected'])
    new, k = re.subn(rf'G_CALLBACK\s*\(\s*{re.escape(h)}\s*\)', f'G_CALLBACK({n})', lines[ln], count=1)
    if not k: raise SystemExit(f"{x['where']}: G_CALLBACK({h}) not on this line: {lines[ln].strip()}")
    lines[ln] = new; changed += 1; uses[n].append((ln, x))

insert = collections.defaultdict(list)
for n, us in uses.items():
    first, x = us[0]; h = x['handler']
    common = ctx[first]
    for ln, _ in us[1:]:
        c = ctx[ln]; k = 0
        while k < len(common) and k < len(c) and common[k] == c[k]: k += 1
        common = common[:k]
    at = decl_start(first); here = ctx[at]
    k = 0
    while k < len(here) and k < len(common) and here[k] == common[k]: k += 1
    if k < len(here):   # the insertion point is inside a block not shared by all uses: move above it
        at = here[k][1]
        while at > 0 and lines[at - 1].rstrip().endswith('*/'):
            j = at - 1
            while j > 0 and '/*' not in lines[j]: j -= 1
            at = j
        if not declared_before(h, at): raise SystemExit(f'{n}: {h} not declared before line {at + 1}; edit by hand')
        here = ctx[at]
    guards = [d for d, _ in common[len(here):]]
    def positive(g):   # the condition under which a line in the current branch is compiled
        if '|' not in g: return g
        if '#elif' in g or g.count('|') > 1: raise SystemExit(f'{n}: needs #elif guards {guards}; edit by hand')
        c = g.split('|')[0].strip()
        if c.startswith('#ifdef'): return '#ifndef' + c[6:]
        if c.startswith('#ifndef'): return '#ifdef' + c[7:]
        return f'#if !({c[3:].strip()})'
    guards = [positive(g) for g in guards]
    code = wrapper(x, n)
    if guards: code = '\n'.join(guards) + '\n' + code + '\n'.join('#endif' for _ in guards) + '\n'
    insert[at].append(code)
done = set(uses)
for i in sorted(insert, reverse=True):
    block = ('/* G_CALLBACK wrappers with the exact type GTK calls the handler with\n'
             '   (a call through a different function type traps on WebAssembly) */\n\n' + '\n'.join(insert[i]) + '\n')
    lines[i:i] = block.split('\n')[:-1]
open(path, 'w', encoding='latin-1', newline='').write('\n'.join(lines))
print(f'{fname}: {changed} references -> {len(done)} wrappers in {len(insert)} blocks')
