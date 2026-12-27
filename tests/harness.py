#!/usr/bin/env python3
"""E6 test harness: runs gretl's own tests with native and WebAssembly gretl and compares them.

  harness.py --gretl SRC --native-bin DIR --wasm-dir DIR --node NODE --nistcheck NATIVE_NISTCHECK
             --out OUT [--jobs N] [--only SUBSTR]

Cases: every *.inp under SRC/unittests (practice_scripts, test_scripts/*), SRC/tests/nasty.inp
(run as `gretlcli -b -q -e <script>` in the script's directory, as gretl's run_scripts_quiet.sh
does), and tests/nistcheck (NIST linear regressions). Not covered: tests/rng (needs TestU01),
tests/nist-nls (downloads data from NIST).

Each run gets a fresh copy of the case's tree (scripts may write files), so runs can't interfere;
the copy's path is replaced by <DIR> before comparing. GRETL_HOME is SRC/share/ for both.
Output lines are compared as text with numbers taken out; numbers match if
|a-b| <= max(RTOL*max(|a|,|b|), ATOL) (printed values carry ~6 significant digits).

Results: OUT/results.json, OUT/summary.md, OUT/runs/<case>/{native,wasm}.out, diffs.
Status per case: PASS (same exit status, same output), BOTH-FAIL (both exit non-zero, same output),
DIFF (same exit status, output differs), WASM-FAIL (only wasm fails), NATIVE-FAIL (only native fails).
"""
import argparse, concurrent.futures as cf, json, os, re, shutil, subprocess, sys, time

RTOL, ATOL = 2e-5, 1e-9
NUM = re.compile(r'(?<![\w.])[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?(?![\w.])')
DROP = [re.compile(p) for p in (r'^Failed to fork \(Function not implemented\)$',)]

def cases(src):
    out = []
    for top in ('unittests',):
        for d, _, files in sorted(os.walk(os.path.join(src, top))):
            for f in sorted(files):
                if f.endswith('.inp'):
                    rel = os.path.relpath(os.path.join(d, f), src)
                    out.append({'id': rel, 'tree': top, 'kind': 'script', 'script': rel})
    out.append({'id': 'tests/nasty.inp', 'tree': 'tests', 'kind': 'script', 'script': 'tests/nasty.inp'})
    out.append({'id': 'tests/nistcheck', 'tree': 'tests', 'kind': 'nistcheck'})
    return out

def run(case, variant, a, rundir):
    tree = os.path.join(rundir, case['tree'])
    shutil.copytree(os.path.join(a.gretl, case['tree']), tree, symlinks=True)
    home = os.path.join(rundir, 'home'); os.makedirs(home)
    env = dict(os.environ, GRETL_HOME=os.path.join(a.gretl, 'share') + '/', HOME=home, LC_ALL='C', LANG='C')
    if case['kind'] == 'script':
        cwd = os.path.join(rundir, os.path.dirname(case['script']))
        args = ['-b', '-q', '-e', os.path.basename(case['script'])]
        cmd = ([os.path.join(a.native_bin, 'gretlcli')] if variant == 'native'
               else [a.node, os.path.join(a.wasm_dir, 'gretlcli.js')]) + args
    else:
        cwd = tree
        cmd = ([a.nistcheck] if variant == 'native'
               else [a.node, os.path.join(a.wasm_dir, 'nistcheck.js')]) + [tree]
    t = time.time()
    try:
        p = subprocess.run(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           timeout=a.timeout * (2 if variant == 'wasm' else 1))
        code, text = p.returncode, p.stdout.decode('utf-8', 'replace')
    except subprocess.TimeoutExpired as e:
        code, text = 'timeout', (e.stdout or b'').decode('utf-8', 'replace')
    text = text.replace(rundir, '<DIR>').replace(os.path.join(a.gretl, 'share'), '<GRETL_HOME>')
    return code, text, time.time() - t

def norm(text):
    return [l.rstrip() for l in text.splitlines() if not any(r.search(l) for r in DROP)]

def same_line(x, y):
    if x == y:
        return True
    nx, ny = NUM.findall(x), NUM.findall(y)
    if NUM.sub('#', x) != NUM.sub('#', y) or len(nx) != len(ny):
        return False
    for u, v in zip(nx, ny):
        u, v = float(u), float(v)
        if abs(u - v) > max(RTOL * max(abs(u), abs(v)), ATOL):
            return False
    return True

def compare(n, w):
    ln, lw = norm(n), norm(w)
    for i, (x, y) in enumerate(zip(ln, lw)):
        if not same_line(x, y):
            return f'line {i+1}: native `{x.strip()[:120]}` / wasm `{y.strip()[:120]}`'
    if len(ln) != len(lw):
        k = min(len(ln), len(lw))
        extra = (ln if len(ln) > len(lw) else lw)[k].strip()[:120]
        return f'{len(ln)} native lines, {len(lw)} wasm lines; first extra ({"native" if len(ln) > len(lw) else "wasm"}): `{extra}`'
    return None

def one(case, a):
    d = os.path.join(a.out, 'runs', case['id'].replace('/', '__'))
    res = {'id': case['id']}
    for v in ('native', 'wasm'):
        rd = os.path.join(a.out, 'work', case['id'].replace('/', '__'), v)
        shutil.rmtree(rd, ignore_errors=True); os.makedirs(rd)
        code, text, secs = run(case, v, a, rd)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, v + '.out'), 'w').write(text)
        res[v] = {'code': code, 'secs': round(secs, 1)}
        res[v + '_text'] = text
        shutil.rmtree(rd, ignore_errors=True)
    nc, wc = res['native']['code'], res['wasm']['code']
    diff = compare(res.pop('native_text'), res.pop('wasm_text'))
    if (nc == 0) != (wc == 0):
        res['status'] = 'WASM-FAIL' if nc == 0 else 'NATIVE-FAIL'
    elif diff:
        res['status'] = 'DIFF'
    else:
        res['status'] = 'PASS' if nc == 0 else 'BOTH-FAIL'
    res['detail'] = diff or (f'exit native {nc}, wasm {wc}' if nc != wc else '')
    return res

def main():
    ap = argparse.ArgumentParser()
    for k in ('gretl', 'native-bin', 'wasm-dir', 'node', 'nistcheck', 'out'):
        ap.add_argument('--' + k, required=True)
    ap.add_argument('--jobs', type=int, default=os.cpu_count())
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    for k in ('gretl', 'out', 'native_bin', 'wasm_dir', 'node', 'nistcheck'):
        setattr(a, k, os.path.abspath(getattr(a, k)))   # cases run in their own directories
    todo = [c for c in cases(a.gretl) if a.only in c['id']]
    t = time.time()
    with cf.ThreadPoolExecutor(a.jobs) as ex:
        results = sorted(ex.map(lambda c: one(c, a), todo), key=lambda r: r['id'])
    json.dump(results, open(os.path.join(a.out, 'results.json'), 'w'), indent=1)
    order = ['PASS', 'BOTH-FAIL', 'DIFF', 'WASM-FAIL', 'NATIVE-FAIL']
    counts = {s: sum(r['status'] == s for r in results) for s in order}
    lines = [f'### gretl test harness: native vs wasm ({len(results)} cases, {time.time()-t:.0f} s)', '',
             '| ' + ' | '.join(order) + ' |', '|' + '---|' * len(order),
             '| ' + ' | '.join(str(counts[s]) for s in order) + ' |', '']
    for s in order[2:] + ['BOTH-FAIL']:
        bad = [r for r in results if r['status'] == s]
        if bad:
            lines += [f'**{s}** ({len(bad)})', '']
            lines += [f'- `{r["id"]}` (native {r["native"]["code"]}, {r["native"]["secs"]} s; wasm '
                      f'{r["wasm"]["code"]}, {r["wasm"]["secs"]} s): {r["detail"]}' for r in bad] + ['']
    open(os.path.join(a.out, 'summary.md'), 'w').write('\n'.join(lines) + '\n')
    print('\n'.join(lines[:5]))
    print(' '.join(f'{s}={counts[s]}' for s in order))

if __name__ == '__main__':
    main()
