#!/usr/bin/env python3
"""P1/P2: writes `_cb` wrappers for G_CALLBACK handlers whose type differs from the type GTK calls them
with (as found by scripts/gui-callcheck.py), into one gui/ source file of a gretl checkout.

For each mismatched reference in <file> it adds a static wrapper with exactly the called type (all
arguments are pointers on wasm32: gpointer) and changes that G_CALLBACK(handler) to G_CALLBACK(handler_cb).
The wrapper passes the handler the first arguments it declares (what it received natively; the rest of a
native call's arguments were ignored), 0 for parameters the signal doesn't supply, and returns FALSE when
the signal expects a gboolean from a handler that returns nothing (natively that value was undefined).
Wrappers go just before the top-level declaration holding the first reference.
Usage: scripts/gui-cbwrap.py <callbacks.json> <gretl source dir> <gui file, e.g. gretl.c>
"""
import collections, glob, json, re, sys

rows, src, fname = json.load(open(sys.argv[1])), sys.argv[2].rstrip('/'), sys.argv[3]
path = f'{src}/gui/{fname}'
lines = open(path, encoding='latin-1', newline='').read().split('\n')
alltext = '\n'.join(open(f, encoding='latin-1').read() for f in glob.glob(f'{src}/gui/*.[ch]'))
bad = [x for x in rows if x['expected'] and x['expected'] != x['own'] and x['where'].split(':')[0] == fname]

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
        body = f'    return {c};' if x['own'].endswith(':i') else f'    {c};\n    return FALSE;'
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

insert = collections.defaultdict(list); done = set(); changed = 0
for x in sorted(bad, key=lambda x: int(x['where'].split(':')[1])):
    ln = int(x['where'].split(':')[1]) - 1; h = x['handler']; n = wname(h, x['expected'])
    new, k = re.subn(rf'G_CALLBACK\s*\(\s*{re.escape(h)}\s*\)', f'G_CALLBACK({n})', lines[ln], count=1)
    if not k: raise SystemExit(f"{x['where']}: G_CALLBACK({h}) not on this line: {lines[ln].strip()}")
    lines[ln] = new; changed += 1
    if n not in done: done.add(n); insert[decl_start(ln)].append(wrapper(x, n))
for i in sorted(insert, reverse=True):
    block = ('/* G_CALLBACK wrappers with the exact type GTK calls the handler with\n'
             '   (a call through a different function type traps on WebAssembly) */\n\n' + '\n'.join(insert[i]) + '\n')
    lines[i:i] = block.split('\n')[:-1]
open(path, 'w', encoding='latin-1', newline='').write('\n'.join(lines))
print(f'{fname}: {changed} references -> {len(done)} wrappers in {len(insert)} blocks')
