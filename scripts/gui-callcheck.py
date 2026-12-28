#!/usr/bin/env python3
"""G4: G_CALLBACK type check for gretl's gui/ (after scripts/gui-build.sh).

On wasm a call through a function pointer traps ("function signature mismatch") unless the callee's
type matches the call exactly; native x86 tolerates extra or missing arguments. GObject calls a signal
handler as handler(instance, signal args..., user_data). The port's checksigs.py (used by gw_link) only
finds functions defined with two types, and the port's typescan treats callbacks stored in struct
initialisers (GtkActionEntry tables: gretl's menus) as untyped. So this script:
  1. runs the port's tools/typescan/funcs (built from funcs.cpp, unchanged) over every gui/ source with
     gretl's compile flags -> facts (A: function references with casts and consumer; C: function fields
     of structs; R: first member = parent of structs);
  2. for every handler passed through G_CALLBACK, derives the type the signal calls it with:
     - g_signal_connect*(obj, "sig", G_CALLBACK(f), ...): the "sig" field of the instance's class struct
       (or of any class struct with that field, if all agree), plus the user_data argument;
     - GtkActionEntry / GtkToggleActionEntry tables: GtkAction::activate -> (GtkAction*, gpointer);
     - gtk_action_group_add_radio_actions*(): GtkRadioAction::changed -> (action, current, gpointer);
     - P3 rules (from reading gretl's source): the instance's class from casts, constructor calls
       (gretl's own too: CTOR), declarations of locals/struct members, PARAM, or the handler's own first
       parameter; vfuncs that share a signal's name are skipped (NOT_SIGNAL), signals without a class slot
       come from NOSLOT; gretl helpers that connect a callback (VIA, VIA_TYPE), struct fields that hold one
       (FIELD: GtkActionEntry.callback, GretlToolItem.func, CalcChild.callback), RETURNS, and local
       GCallback variables/arrays followed to the g_signal_connect that uses them;
       `func == G_CALLBACK(f)` comparisons are not calls: listed in compared.txt (don't wrap those blindly);
     anything else is reported as unclear, by consumer;
  3. compares with the handler's own type (wasm value types: i = i32 incl. pointers, l = i64, f, d).
Usage: GW=... scripts/gui-callcheck.py <funcs binary> <out dir>   Exit 0 always (G4 counts, not gates).
"""
import collections, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

GW = os.environ['GW']; FUNCS, OUT = sys.argv[1], sys.argv[2]
B = GW + '/build/gretl/gui'; SRC = GW + '/gretl/gui/'
os.makedirs(OUT, exist_ok=True)

def make_print(var):
    return subprocess.run(['make', '-s', '-C', B, '--eval', f'print-x: ; @echo $({var})', 'print-x'],
                          capture_output=True, text=True, check=True).stdout.split()

# --- 1. facts
BASE = ['-resource-dir', '/usr/lib/llvm-18/lib/clang/18', '-target', 'wasm32-unknown-emscripten',
        f'--sysroot={GW}/emsdk/upstream/emscripten/cache/sysroot', '-Xclang', '-iwithsysroot/include/compat',
        '-D__EMSCRIPTEN__', '-ferror-limit=0', '-Wno-everything']
flags = [] if FUNCS == '-' else [a for a in make_print('CFLAGS')
         if not (a in ('-c', '-w', '-pthread', '-fPIC') or a.startswith(('-W', '-O', '-s', '-g', '-M')))]
srcs = [o[:-2] + '.c' for o in make_print('OBJS')] if FUNCS != '-' else []
def run(f):
    p = SRC + f
    r = subprocess.run([FUNCS, B, p, *BASE, *flags], capture_output=True, text=True, errors='replace')
    return f, r.returncode, r.stdout
import gzip
facts, unreadable = [], []
if FUNCS == '-':   # re-check from a saved facts file (artifact gui-compile -> t/callcheck/facts.jsonl.gz)
    facts = [json.loads(l) for l in gzip.open(OUT + '/facts.jsonl.gz', 'rt')]
else:
    with ThreadPoolExecutor(os.cpu_count() or 2) as ex:
        for f, rc, out in ex.map(run, srcs):
            if rc: unreadable.append(f)
            facts += [json.loads(l) for l in out.splitlines() if l]
    with gzip.open(OUT + '/facts.jsonl.gz', 'wt') as o:
        for r in facts: o.write(json.dumps(r) + '\n')

# --- 2. types of signals from class structs
norm = lambda t: re.sub(r'\b(const|struct|volatile)\b|\*', '', t).strip().lstrip('_')
fields, parent = collections.defaultdict(dict), {}
for r in facts:
    if r[0] == 'C':
        for n in {norm(r[1]), r[2].lstrip('_')}: fields[n][r[3]] = r[4]
    elif r[0] == 'R': parent[norm(r[1])] = norm(r[2])
def ancestors(c):
    out = [c]
    while c in parent and parent[c] != c and len(out) < 40: c = parent[c]; out.append(c)
    return out
GENERIC = {'GtkWidget', 'GObject', 'gpointer', 'void', 'GtkContainer', ''}
def with_data(s): a, r = s.split(':'); return a + 'i:' + r   # + user_data
# class-struct fields with a signal's name that are interface/class vfuncs, not signals
NOT_SIGNAL = {'GtkTreeDragSourceIface', 'GtkTreeDragDestIface', 'GtkCellRendererClass.activate',
              'GtkCellAreaClass.activate', 'GActionInterface.activate'}
WIDGET_IFACES = {'GtkEditableInterface', 'GtkCellEditableIface'}
# signals without a class slot: (instance, args..., user_data) from the GTK 3 docs
NOSLOT = {'event-after': 'iii:v',   # GtkWidget::event-after (widget, GdkEvent*, data), void
          'icon-press': 'iiii:v', 'icon-release': 'iiii:v'}   # GtkEntry (entry, GtkEntryIconPosition, GdkEvent*, data)
def signal_type(name, inst, widget=False):
    fld = name.split('::')[0].replace('-', '_')
    if inst not in GENERIC:
        for c in ancestors(inst):
            for k in (c + 'Class', c + 'Iface', c + 'Interface'):
                if fld in fields.get(k, {}): return with_data(fields[k][fld]), f'{k}.{fld}'
        if 'GtkWidget' in ancestors(inst): widget = True   # e.g. GtkEntry "changed" comes from GtkEditable
    if name in NOSLOT: return NOSLOT[name], f'signal "{name}" (no class slot; type from the GTK docs)'
    cand = {k: v[fld] for k, v in fields.items() if fld in v and re.search(r'(Class|Iface|Interface)$', k)
            and k not in NOT_SIGNAL and f'{k}.{fld}' not in NOT_SIGNAL}
    if widget:   # the instance is a GtkWidget: only widget classes and the interfaces widgets implement
        cand = {k: v for k, v in cand.items() if k in WIDGET_IFACES
                or 'GtkWidget' in ancestors(re.sub(r'(Class|Iface|Interface)$', '', k))}
    sigs = set(cand.values())
    if len(sigs) == 1: return with_data(sigs.pop()), f'{"/".join(sorted(cand))[:60]}.{fld}'
    return None, (f'signal "{name}" on {inst or "?"}: ' + ('no class field' if not cand else f'{len(sigs)} candidate types'))

# class of an instance expression: from a cast macro around it (GTK_MENU_ITEM(x)) or from the call that
# created the variable (x = gtk_menu_item_new_with_label(...) -> GtkMenuItem), as the port's typescan does
snake = lambda c: re.sub(r'(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])', '_', c).lower()
CLASS = {}
for c in set(parent) | set(parent.values()) | {re.sub(r'(Class|Iface|Interface)$', '', k) for k in fields}:
    if c and c[0].isupper(): CLASS[snake(c)] = c
# gretl's own widget constructors (checked in the source): function -> class
CTOR = {'obs_button_new': 'GtkSpinButton',                    # obsbutton.c: gtk_spin_button_new()
        'combo_box_text_new_with_entry': 'GtkComboBox'}       # dlgutils.c: gtk_combo_box_text_new_with_entry()
CLASS.update(CTOR)
TEXT = {}
def first_arg(t):
    """g_signal_connect is a macro: the recorded argument text is the whole call; take its first argument"""
    m = re.match(r'^\s*g_signal_connect\w*\s*\(', t)
    if not m: return t
    depth, i0 = 0, m.end()
    for i in range(i0, len(t)):
        ch = t[i]
        if ch in '([': depth += 1
        elif ch in ')]':
            if depth == 0: return t[i0:i]
            depth -= 1
        elif ch == ',' and depth == 0: return t[i0:i]
    return t[i0:]
def origin(fname, line, t):
    t = first_arg(t).strip()
    while True:
        m = re.match(r'^([A-Z][A-Z0-9_]+) ?\((.*)\)$', t, re.S)
        if not m: break
        c = CLASS.get(m[1].lower()); t = m[2].strip()
        if c and c not in GENERIC: return c
    if fname not in TEXT: TEXT[fname] = open(SRC + fname, encoding='latin-1').read().split('\n')
    before = '\n'.join(TEXT[fname][max(0, line - 150):line - 1])
    found = list(re.finditer(r'(?<![\w>.])' + re.escape(t) + r'\s*=\s*([^;=][^;]*);', before))
    if found:
        for w in re.findall(r'\b([a-z][a-z_0-9]+) *\(', found[-1][1]):
            while '_' in w:
                if w in CLASS and CLASS[w] not in GENERIC: return CLASS[w]
                w = w.rsplit('_', 1)[0]
    return ''

def lines(fname):
    if fname not in TEXT: TEXT[fname] = open(SRC + fname, encoding='latin-1').read().split('\n')
    return TEXT[fname]
NOT_TYPE = {'return', 'else', 'if', 'while', 'for', 'case', 'sizeof', 'goto'}
def decl_type(fname, line, var):
    """declared type of a local variable or parameter, searching back from line (latest declaration wins)"""
    v = re.escape(var)
    pats = [r'^\s*(?:(?:const|static|struct)\s+)*([A-Za-z_]\w*)\s+[\w\s,*\[\]=]*?(?<![\w>.])\**\s*' + v + r'\s*(?:[;,=\[)]|$)',
            r'[(,]\s*(?:const\s+|struct\s+)?([A-Za-z_]\w*)\s*\**\s*' + v + r'\s*[,)]']
    L = lines(fname)
    for i in range(line - 1, max(0, line - 400) - 1, -1):
        for p in pats:
            m = re.search(p, L[i])
            if m and m[1] not in NOT_TYPE: return m[1]
    return ''
def strip_casts(t):
    t = first_arg(t).strip(); widget = False
    while True:
        m = re.match(r'^([A-Z][A-Z0-9_]+) ?\((.*)\)$', t, re.S)
        if not m: return t, widget
        widget |= m[1] == 'GTK_WIDGET'; t = m[2].strip()
HEADERS = None
def member_type(fname, expr):
    """p->field / s.field[i]: class from its constructor calls in the file (expr = gtk_spin_button_new(...)),
    else the field's declared type in the file or gui/*.h (if all declarations of that field name agree)"""
    global HEADERS
    m = re.fullmatch(r'\w+(?:->|\.)(\w+)(?:\[\w+\])?', expr)
    if not m: return ''
    fld = m[1]; text = '\n'.join(lines(fname))
    cls = set()
    for a in re.finditer(r'(?<![\w])\w+(?:->|\.)' + fld + r'(?:\[\w+\])?\s*=\s*([^;=][^;]*);', text):
        if re.fullmatch(r'\s*[a-z_]\w*\s*', a[1]) and a[1].strip() != 'NULL':   # = sb: follow sb
            c = origin(fname, text[:a.start()].count('\n') + 1, a[1].strip())
            if c: cls.add(c)
            continue
        for w in re.findall(r'\b([a-z][a-z_0-9]+) *\(', a[1])[:1]:
            while '_' in w:
                if w in CLASS and CLASS[w] not in GENERIC: cls.add(CLASS[w]); break
                w = w.rsplit('_', 1)[0]
    if len(cls) == 1: return cls.pop()
    if HEADERS is None:
        HEADERS = '\n'.join(open(SRC + h, encoding='latin-1').read() for h in os.listdir(SRC) if h.endswith('.h'))
    types = set(re.findall(r'(?m)^\s*(?:const\s+)?([A-Z]\w*)\s*\*\s*(?:\w+\s*(?:\[\w*\])?\s*,\s*\*?\s*)*'
                           + fld + r'\s*(?:\[\w*\])?\s*[;,]', text + '\n' + HEADERS))
    return types.pop() if len(types) == 1 else ''
# parameters only ever given one widget class (checked at every caller): (file, parameter, function) -> class
PARAM = {('obsbutton.c', 'button', 'obs_button_set_partner'): 'GtkSpinButton',   # dialogs.c: obs_button_new()
         ('selector.c', 'button', 'lagsel_spin_connect'): 'GtkSpinButton'}       # selector.c: vlj->spin1/spin2
def instance_type(fname, line, text, name, enclosing='', hparams=()):
    """signal type when the instance's class comes from the variable's declaration"""
    var, widget = strip_casts(text)
    t = member_type(fname, var)
    if t:
        e, h = signal_type(name, t, widget=(t == 'GtkWidget'))
        if e: return e, h + f' (instance {var}: {t})'
    if not re.fullmatch(r'\w+', var): return None, ''
    t = PARAM.get((fname, var, enclosing)) or decl_type(fname, line, var)
    if t and t not in GENERIC and t != 'GObject':
        e, h = signal_type(name, t)
        if e: return e, h + f' (instance {var} declared {t})'
    if widget or t == 'GtkWidget':
        e, h = signal_type(name, '', widget=True)
        if e: return e, h + f' (instance {var} is a GtkWidget)'
    h0 = norm(hparams[0][0]) if hparams else ''   # last resort: the handler's own instance parameter type
    if h0 and h0 not in GENERIC and h0 != 'GObject':
        e, h = signal_type(name, h0)
        if e: return e, h + f' (instance type from the handler\'s parameter {h0})'
    return None, ''
def connect_type(fname, line, text):
    """type for the signal a g_signal_connect*() call's text connects to (instance resolved as far as possible)"""
    m = re.match(r'\s*g_signal_connect\w*\s*\((.*)', text, re.S)
    args = text[m.start(1):] if m else ''
    m = re.match(r'(.*?),\s*"([^"]+)"', args, re.S)
    if not m: return None, 'signal name not a literal'
    inst_text, name = m[1], m[2]
    inst = origin(fname, line, inst_text)
    exp, how = signal_type(name, inst) if inst else (None, '')
    if exp: return exp, how + f' (instance {inst})'
    exp, how = instance_type(fname, line, inst_text, name)
    return (exp, how) if exp else signal_type(name, '')
def flows_to_connect(fname, line, var):
    """a local GCallback variable (or array) assigned at line: the g_signal_connect*() calls that use it"""
    L = lines(fname); out = []
    text = '\n'.join(L[line - 1:line + 80])
    for m in re.finditer(r'g_signal_connect\w*\s*\([^;]*?(?:G_CALLBACK\s*\(\s*)?(?<![\w>.])' + re.escape(var)
                         + r'\b(?:\[[^\]]*\])?\s*\)?\s*,[^;]*;', text):
        out.append((line + text[:m.start()].count('\n'), m[0]))
    return out

# functions of gretl's that connect the callback they are given: (function, argument) -> (signal, class)
VIA = {('add_popup_item', 2): ('activate', 'GtkMenuItem'),
       ('gretl_opts_combo_full', 3): ('changed', 'GtkComboBox')}       # dlgutils.c: combo "changed"
# ... or that call it with a known type: (function, argument) -> type
VIA_TYPE = {('vwin_menu_add_radios', 5): ('iii:v', 'vwin_menu_add_radios() -> GtkRadioAction changed')}
# gretl structs whose callback field is connected elsewhere: (declared struct type, field) -> type
FIELD = {('GtkActionEntry', 'callback'): ('ii:v', 'GtkActionEntry.callback -> GtkAction activate'),
         ('GtkToggleActionEntry', 'callback'): ('ii:v', 'GtkToggleActionEntry.callback -> GtkAction activate'),
         ('GretlToolItem', 'func'): ('ii:v', 'GretlToolItem.func -> GtkToolButton clicked / GtkMenuItem activate'),
         # calculator.c: child->callback is connected to an entry's "activate" and the OK button's "clicked"
         ('CalcChild', 'callback'): ('ii:v', 'CalcChild.callback -> GtkEntry activate / GtkButton clicked')}
# gretl functions whose returned GCallback is used as a handler: function -> type
RETURNS = {'tool_item_get_callback': ('ii:v', 'tool_item_get_callback() -> GretlToolItem.func')}
# gretl structs holding callbacks, by the type of their initialiser -> call type
INIT = {'GretlToolItem': ('ii:v', 'GretlToolItem.func -> GtkToolButton clicked / GtkMenuItem activate')}

# --- 3. compare
CONNECT = {'g_signal_connect_data': 1, 'g_signal_connect_object': 1}
seen, rows, compared = set(), [], set()
for r in facts:
    if r[0] != 'A' or not r[1][0].startswith(SRC): continue
    if not any('GCallback' in c[1] for c in r[9]): continue
    key = (r[1][0], r[1][1], r[2])
    if key in seen: continue
    seen.add(key)
    where = f'{r[1][0][len(SRC):]}:{r[1][2]}'; own = r[4]; kind = r[14] if len(r) > 14 else '?'
    fname, line = r[1][0][len(SRC):], r[1][2]
    exp, how = None, ''
    if kind == 'call':
        callee, k, texts, bare, strs = r[15], r[16], r[17], r[18], r[19]
        if callee in CONNECT or callee.startswith('g_signal_connect'):
            name = strs[1] if len(strs) > 1 else ''
            if name:
                inst = norm(bare[0]) if bare else ''
                exp, how = signal_type(name, inst, widget=(inst == 'GtkWidget'))
                if not exp and texts:
                    inst2 = origin(r[1][0][len(SRC):], r[1][2], texts[0])
                    if inst2 and inst2 != inst:
                        e2, h2 = signal_type(name, inst2)
                        if e2: exp, how = e2, h2 + f' (instance {inst2} from {texts[0][:40]})'
                if not exp and texts:
                    e2, h2 = instance_type(fname, line, texts[0], name, r[11], r[6])
                    if e2: exp, how = e2, h2
            else: how = f'signal name not a literal ({texts[1] if len(texts) > 1 else "?"})'
        elif (callee, k) in VIA:
            sname, cls = VIA[(callee, k)]; exp, how = signal_type(sname, cls); how = f'{callee}() -> ' + how
        elif (callee, k) in VIA_TYPE: exp, how = VIA_TYPE[(callee, k)]
        elif callee.startswith('gtk_action_group_add_radio_actions'):
            exp, how = 'iii:v', 'GtkRadioAction changed'
        else: how = f'passed to {callee}() argument {k}'
    elif kind == 'init' and re.search(r'\bGtk(Toggle)?ActionEntry\b', r[15]):
        exp, how = 'ii:v', f'{norm(r[15])} -> GtkAction activate'
    elif kind == 'init' and re.sub(r'\[.*\]', '', norm(r[15])).strip() in INIT:
        exp, how = INIT[re.sub(r'\[.*\]', '', norm(r[15])).strip()]
    elif kind == 'op':   # func == G_CALLBACK(f): a comparison, not a call (wrapping f would change it)
        compared.add(r[2]); continue
    elif kind == 'return' and r[11] in RETURNS: exp, how = RETURNS[r[11]]
    elif kind == 'assign' and re.fullmatch(r'\w+(->|\.)\w+', r[15]):
        var, fld = re.split(r'->|\.', r[15]); t = decl_type(fname, line, var)
        exp, how = FIELD.get((t, fld), (None, f'assign {r[15]} ({t or "type not found"})'))
    elif kind in ('assign', 'var', 'init', 'return'):   # a local GCallback variable or array
        var = r[15] if kind == 'assign' and re.fullmatch(r'\w+', r[15]) else ''
        if not var:
            for i in range(line - 1, max(0, line - 15) - 1, -1):
                m = re.search(r'\bGCallback\s+(\w+)', lines(fname)[i])
                if m: var = m[1]; break
        if not var or (kind == 'return' and r[11] not in RETURNS):
            how = f'{kind} {r[15] if len(r) > 15 and isinstance(r[15], str) else ""} (in {r[11]}())'.strip()
        else:
            uses = [connect_type(fname, l, t) for l, t in flows_to_connect(fname, line, var)]
            types = {e for e, h in uses}
            if uses and None not in types and len(types) == 1:
                exp = types.pop(); how = f'local {var} -> ' + '; '.join(sorted({h for e, h in uses}))
            elif not uses and r[11] in RETURNS: exp, how = RETURNS[r[11]]; how = f'local {var}, returned by ' + how
            else: how = f'local {var}: ' + (f'{len(uses)} connects, types {types}' if uses else 'no g_signal_connect found')
    else: how = f'{kind} {r[15] if len(r) > 15 and isinstance(r[15], str) else ""}'.strip()
    rows.append({'where': where, 'handler': r[2], 'own': own, 'expected': exp, 'how': how,
                 'params': r[6], 'ret': r[5]})

bad = [x for x in rows if x['expected'] and x['expected'] != x['own']]
ok = [x for x in rows if x['expected'] and x['expected'] == x['own']]
unclear = [x for x in rows if not x['expected']]
json.dump(rows, open(OUT + '/callbacks.json', 'w'), indent=0)
with open(OUT + '/mismatches.txt', 'w') as o:
    for x in sorted(bad, key=lambda x: x['where']):
        o.write(f"{x['where']}: {x['handler']} is {x['own']}, called as {x['expected']} ({x['how']})\n")
with open(OUT + '/unclear.txt', 'w') as o:
    for x in sorted(unclear, key=lambda x: x['where']): o.write(f"{x['where']}: {x['handler']} {x['own']}: {x['how']}\n")
with open(OUT + '/compared.txt', 'w') as o:   # handlers compared with func == G_CALLBACK(f): don't wrap them blindly
    for h in sorted(compared): o.write(h + '\n')
handlers = lambda l: len({x['handler'] for x in l})
print(f'{len(srcs)} gui sources, {len(unreadable)} not readable{": " + " ".join(unreadable) if unreadable else ""}')
print(f'G_CALLBACK references: {len(rows)}; matching {len(ok)}; MISMATCHED {len(bad)} ({handlers(bad)} handlers); unclear {len(unclear)}')
print(f'compared (func == G_CALLBACK(f), not calls): {len(compared)} handlers: {" ".join(sorted(compared))}')
print('mismatches by file:')
for f, n in collections.Counter(x['where'].split(':')[0] for x in bad).most_common(): print(f'  {n:4d} {f}')
print('mismatches by kind:')
for h, n in collections.Counter(re.sub(r'"[^"]*"', 'SIG', x['how']) if 'Action' not in x['how'] else x['how'] for x in bad).most_common(12): print(f'  {n:4d} {h}')
print('mismatches by (handler type -> call type):')
for h, n in collections.Counter(f"{x['own']} -> {x['expected']}" for x in bad).most_common(12): print(f'  {n:4d} {h}')
print('unclear by reason:')
for h, n in collections.Counter(re.sub(r'argument \d+|"[^"]*"|on \S+', '', x['how']) for x in unclear).most_common(12): print(f'  {n:4d} {h}')
act = sorted([x for x in bad if 'ActionEntry' in x['how']], key=lambda x: x['where'])
def label(x):   # the menu entry's source line: { "Name", icon, N_("_Label"), accel, tooltip, G_CALLBACK(f) }
    f, n = x['where'].rsplit(':', 1); l = open(SRC + f, encoding='latin-1').read().split('\n')[int(n) - 1]
    m = re.search(r'\{\s*"([^"]+)"[^"]*(?:"([^"]*)")?', l); return (m[1] + (' "' + m[2].replace('_', '') + '"' if m and m[2] else '')) if m else l.strip()[:60]
with open(OUT + '/actions.txt', 'w') as o:
    for x in act: o.write(f"{x['where']}: {label(x)} -> {x['handler']} {x['own']}\n")
print(f'menu actions (GtkActionEntry) with a mismatched handler: {len(act)} entries, {handlers(act)} handlers; first 30:')
for x in act[:30]: print(f"  {x['where']}: {label(x)} -> {x['handler']} {x['own']}")
