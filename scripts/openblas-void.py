#!/usr/bin/env python3
"""Give every LAPACK subroutine in OpenBLAS one return type, void (chunk E1b).

OpenBLAS's C translation of LAPACK (C_LAPACK=1, lapack-netlib/SRC) mostly defines subroutines
as `void` but defines some as `int`, its files declare callees sometimes `int`, sometimes
`void`, and OpenBLAS's own LAPACK routines (interface/lapack/*.c) are `int`. Native targets
ignore this; on wasm every call whose declared type differs from the definition traps
(wasm-ld: "function signature mismatch"). `void` is what Fortran LAPACK and LAPACK's own
lapack.h use. xerbla_ stays `int (char *, integer *, ftnlen)`, OpenBLAS's definition, which
almost every caller already uses.

Usage: openblas-void.py <OpenBLAS source dir>   (idempotent; prints a summary, exits 1 if a
name still has conflicting return types afterwards)
"""
import re, sys, glob, os

top = sys.argv[1]
changed = 0

def rewrite(path, fn):
    global changed
    s = open(path, encoding='latin-1').read()
    t = fn(s)
    if t != s:
        open(path, 'w', encoding='latin-1').write(t)
        changed += 1

DEF_INT = re.compile(r'^/\* Subroutine \*/ int ([a-z0-9_]+_)\(', re.M)
EXTERN = re.compile(r'\bextern\s+(/\* Subroutine \*/\s+)?(int|void)\s+[^;]*;')
XERBLA2 = re.compile(r'xerbla_\(\s*char \*,\s*integer\s*\*\s*\)')
XCALL2 = re.compile(r'xerbla_\("([A-Za-z0-9_]+)", ([^,()]+(?:\([^()]*\))?)\)')

def netlib(s):
    # definition int -> void; inside it, `return 0;` -> `return;` (helpers above it untouched)
    m = DEF_INT.search(s)
    if m:
        head, body = s[:m.start()], s[m.start():]
        body = body.replace('/* Subroutine */ int', '/* Subroutine */ void', 1)
        s = head + re.sub(r'\breturn 0;', 'return;', body)
    # extern declarations of subroutines: void, except xerbla_
    def ext(e):
        txt = e.group(0)
        m = re.match(r'(extern\s+(?:/\* Subroutine \*/\s+)?)(int|void)\b', txt)
        pre, rest = m.group(1), txt[m.end():-1]
        if not re.search(r'\bxerbla_\(', rest):
            return pre + 'void' + rest + ';'
        # split the declarator list at top-level commas; xerbla_ keeps its own `int` statement
        items, depth, cur = [], 0, ''
        for ch in rest:
            depth += (ch == '(') - (ch == ')')
            if ch == ',' and depth == 0:
                items.append(cur); cur = ''
            else:
                cur += ch
        items.append(cur)
        xs = [i for i in items if re.match(r'\s*xerbla_\(', i)]
        others = [i for i in items if i not in xs]
        out = pre + 'int ' + ','.join(xs).strip() + ';'
        return (pre + 'void ' + ','.join(others).strip() + '; ' + out) if others else out
    s = EXTERN.sub(ext, s)
    # a few files declare and call xerbla_ with two arguments
    s = XERBLA2.sub('xerbla_(char *, integer *, ftnlen)', s)
    s = XCALL2.sub(lambda c: f'xerbla_("{c.group(1)}", {c.group(2)}, (ftnlen){len(c.group(1))})', s)
    return s

def interface(s):
    s = re.sub(r'^int NAME\(', 'void NAME(', s, flags=re.M)
    return re.sub(r'\breturn 0;', 'return;', s)

netlib_files = sorted(glob.glob(f'{top}/lapack-netlib/SRC/**/*.c', recursive=True))   # incl. DEPRECATED/
for f in netlib_files:
    rewrite(f, netlib)
iface = sorted(glob.glob(f'{top}/interface/lapack/*.c'))
for f in iface:
    rewrite(f, interface)
# common_interface.h prototypes of the routines interface/lapack defines
bases = {re.sub(r'^z', '', os.path.basename(f)[:-2]) for f in iface}
pat = re.compile(r'^int(\s+BLASFUNC\([sdqcxz](?:%s)\))' % '|'.join(sorted(bases)), re.M)
rewrite(f'{top}/common_interface.h', lambda s: pat.sub(r'void\1', s))

# self-check: every name defined or declared in the netlib sources has one return type
types = {}
for f in netlib_files:
    s = open(f, encoding='latin-1').read()
    for m in re.finditer(r'^/\* Subroutine \*/ (int|void) ([a-z0-9_]+_)\(', s, re.M):
        types.setdefault(m.group(2), set()).add(m.group(1))
    for e in EXTERN.finditer(s):
        rt = e.group(2)
        for n in re.findall(r'(?:^|,|\s)([a-z][a-z0-9_]*_)\(', e.group(0)[len('extern'):]):
            types.setdefault(n, set()).add(rt)
    if XERBLA2.search(s) or XCALL2.search(s):
        types.setdefault('xerbla_', set()).add('two-argument')
bad = {n: t for n, t in types.items() if len(t) > 1 or (n != 'xerbla_' and t == {'int'})}
print(f'openblas-void: {changed} files changed; {len(types)} names checked; '
      f'conflicts: {" ".join(sorted(bad)) or "none"}')
sys.exit(1 if bad else 0)
