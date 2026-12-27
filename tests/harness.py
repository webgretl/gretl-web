#!/usr/bin/env python3
"""E6 test harness: runs gretl's own tests with native and WebAssembly gretl and compares them.

  harness.py --gretl SRC --native-bin DIR --wasm-dir DIR --node NODE --nistcheck NATIVE_NISTCHECK
             --out OUT [--jobs N] [--only SUBSTR]

Cases: every *.inp under SRC/unittests (practice_scripts, test_scripts/*), SRC/tests/nasty.inp
(run as `gretlcli -b -q -e <script>` in the script's directory, as gretl's run_scripts_quiet.sh
does), and tests/nistcheck (NIST linear regressions). Not covered: tests/rng (needs TestU01),
tests/nist-nls (downloads data from NIST).

Each run gets a fresh copy of the case's tree (scripts may write files), so runs can't interfere;
the copy's path is replaced by <DIR> before comparing. GRETL_HOME is native gretl's installed
share/gretl for both. stdout and stderr are captured and compared separately (their interleaving
differs between native stdio and Node). Missing-plugin messages are normalised; lines in DROP are
ignored; numbers on lines containing "elapsed" aren't compared.
Output lines are compared as text with numbers taken out; numbers match if
|a-b| <= max(RTOL*max(|a|,|b|), ATOL) (printed values carry ~6 significant digits).

Results: OUT/results.json, OUT/summary.md, OUT/runs/<case>/{native,wasm}.out, diffs.
Status per case: PASS (same exit status, same output), BOTH-FAIL (both exit non-zero, same output),
DIFF (same exit status, output differs), WASM-FAIL (only wasm fails), NATIVE-FAIL (only native fails).
NONDET (cases in NONDET: output differs between any two runs, only exit status compared).
nistcheck's libgretl accuracy lines are judged against gretl's own pass mark (see NIST_OK).
"""
import argparse, concurrent.futures as cf, json, os, re, shutil, subprocess, sys, time

RTOL, ATOL = 2e-5, 1e-9
NUM = re.compile(r'(?<![\w.])[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?(?![\w.])')
# lines that differ for known reasons, dropped before comparing:
# wasm: BLAS detection can't spawn ldd (docs/gaps.md); native: diagnostics printed when GRETL_HOME
# points elsewhere than the installed share dir
DROP = [re.compile(p) for p in (r'^Failed to fork \(Function not implemented\)$',
                                r"^gretl is process \d+, '.*'$", r"^gretldir is maybe '.*'\?$")]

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
    env = dict(os.environ, GRETL_HOME=a.share + '/', HOME=home, LC_ALL='C', LANG='C')
    if variant == 'wasm':   # plugin data files (urcdata.bin, ...) live in <plugin path>/data; wasm's
        env['GRETL_PLUGIN_PATH'] = a.plugindir   # compiled-in /gretl/lib/gretl-gtk2 is empty under Node
    if case['kind'] == 'script':
        cwd = os.path.join(rundir, os.path.dirname(case['script']))
        args = ['-b', '-q', '-e', os.path.basename(case['script'])]
        cmd = ([os.path.join(a.native_bin, 'gretlcli')] if variant == 'native'
               else [a.node, os.path.join(a.wasm_dir, 'gretlcli.js')]) + args
    else:   # native nistcheck finds plugins via ../plugin/.libs, relative to its build dir
        cwd = os.path.dirname(a.nistcheck) if variant == 'native' else tree
        cmd = ([a.nistcheck] if variant == 'native'
               else [a.node, os.path.join(a.wasm_dir, 'nistcheck.js')]) + [tree]
    t = time.time()
    try:
        p = subprocess.run(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           timeout=a.timeout * (2 if variant == 'wasm' else 1))
        code, out, err = p.returncode, p.stdout, p.stderr
    except subprocess.TimeoutExpired as e:
        code, out, err = 'timeout', e.stdout or b'', e.stderr or b''
    fix = lambda b: (b.decode('utf-8', 'replace').replace(rundir, '<DIR>').replace(a.share, '<GRETL_HOME>')
                     .replace(a.gretl, '<GRETL_SRC>').replace(a.plugindir, '<PLUGINDIR>')
                     .replace('/gretl/lib/gretl-gtk2', '<PLUGINDIR>'))   # wasm: prefix /gretl
    return code, fix(out), fix(err), time.time() - t

# a plugin that isn't there: native dlopen and the wasm table (runtime gwdl.c) word it differently
NOPLUGIN = re.compile(r'\S*?([\w-]+)\.so: (?:cannot open shared object file: No such file or directory|not linked into this program)')

def norm(text):
    return [NOPLUGIN.sub(r'<no plugin \1>', l.rstrip()) for l in text.splitlines() if not any(r.search(l) for r in DROP)]

# Cases whose output differs between any two runs (no random seed set): only exit status is compared.
NONDET = {'unittests/test_scripts/functions/run_ksmooth.inp': 'draws normal() without set seed'}

# nistcheck: libgretl's accuracy on the ill-conditioned sets (Filip.dat) depends on BLAS rounding, so it
# differs between OpenBLAS builds. Compare against gretl's own pass mark (>= 6 digits, tests/nistcheck.c)
# rather than the exact figure; failures print different text ("POOR", counts in the summary) and still show.
NIST_OK = re.compile(r'^(\* Standard libgretl: results correct to at least )(\d+)( digits)$')
NIST_PROG = re.compile(r"'\S*nistcheck(?:\.js)?")   # program path in "You may run '... -v'"
NIST_WC = re.compile(r'^(  \(worst-case log relative error = )([\d.]+)(\))$')

def nist_norm(lines):
    out = []
    for l in lines:
        m = NIST_OK.match(l)
        w = NIST_WC.match(l)
        if m and int(m.group(2)) >= 6:
            l = m.group(1) + '>=6' + m.group(3)
        elif w and out and out[-1].endswith('at least >=6 digits') and float(w.group(2)) >= 6:
            l = w.group(1) + '>=6' + w.group(3)
        out.append(NIST_PROG.sub("'<nistcheck>", l))
    return out

def same_line(x, y):
    if x == y:
        return True
    nx, ny = NUM.findall(x), NUM.findall(y)
    if NUM.sub('#', x) != NUM.sub('#', y) or len(nx) != len(ny):
        return False
    if 'elapsed' in x:   # timings
        return True
    for u, v in zip(nx, ny):
        u, v = float(u), float(v)
        if abs(u - v) > max(RTOL * max(abs(u), abs(v)), ATOL):
            return False
    return True

def compare(n, w, nist=False):
    ln, lw = norm(n), norm(w)
    if nist:
        ln, lw = nist_norm(ln), nist_norm(lw)
    for i, (x, y) in enumerate(zip(ln, lw)):
        if not same_line(x, y):
            return f'line {i+1}: native `{x.strip()[:120]}` / wasm `{y.strip()[:120]}`'
    if len(ln) != len(lw):
        k = min(len(ln), len(lw))
        extra = (ln if len(ln) > len(lw) else lw)[k].strip()[:120]
        return f'{len(ln)} native lines, {len(lw)} wasm lines; first extra ({"native" if len(ln) > len(lw) else "wasm"}): `{extra}`'
    return None

def classify(res, ntext, wtext):
    """ntext/wtext: (stdout, stderr); stdout is compared first, then stderr"""
    nc, wc = res['native']['code'], res['wasm']['code']
    nist = res['id'] == 'tests/nistcheck'
    diff = compare(ntext[0], wtext[0], nist)
    if not diff:
        diff = compare(ntext[1], wtext[1], nist)
        diff = diff and 'stderr ' + diff
    if (nc == 0) != (wc == 0):
        res['status'] = 'WASM-FAIL' if nc == 0 else 'NATIVE-FAIL'
    elif res['id'] in NONDET:
        res['status'], res['detail'] = 'NONDET', NONDET[res['id']] + f' (exit native {nc}, wasm {wc})'
        return res
    elif diff:
        res['status'] = 'DIFF'
    else:
        res['status'] = 'PASS' if nc == 0 else 'BOTH-FAIL'
    res['detail'] = diff or (f'exit native {nc}, wasm {wc}' if nc != wc else '')
    return res

def one(case, a):
    d = os.path.join(a.out, 'runs', case['id'].replace('/', '__'))
    res = {'id': case['id']}
    if a.from_runs:   # recompare saved outputs (exit codes from the saved results.json)
        old = a.old[case['id']]
        res['native'], res['wasm'] = old['native'], old['wasm']
        rd = os.path.join(a.from_runs, 'runs', case['id'].replace('/', '__'))
        def rd_(v, x):
            f = os.path.join(rd, v + x)
            t = open(f).read() if os.path.exists(f) else ''
            return t.replace(a.from_native_plugindir, '<PLUGINDIR>').replace('/gretl/lib/gretl-gtk2', '<PLUGINDIR>')
        return classify(res, (rd_('native', '.out'), rd_('native', '.err')), (rd_('wasm', '.out'), rd_('wasm', '.err')))
    for v in ('native', 'wasm'):
        rd = os.path.join(a.out, 'work', case['id'].replace('/', '__'), v)
        shutil.rmtree(rd, ignore_errors=True); os.makedirs(rd)
        code, out, err, secs = run(case, v, a, rd)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, v + '.out'), 'w').write(out)
        open(os.path.join(d, v + '.err'), 'w').write(err)
        res[v] = {'code': code, 'secs': round(secs, 1)}
        res[v + '_text'] = (out, err)
        shutil.rmtree(rd, ignore_errors=True)
    classify(res, res.pop('native_text'), res.pop('wasm_text'))
    return res

def main():
    ap = argparse.ArgumentParser()
    for k in ('gretl', 'native-bin', 'wasm-dir', 'node', 'nistcheck', 'out'):
        ap.add_argument('--' + k, required=True)
    ap.add_argument('--jobs', type=int, default=os.cpu_count())
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--only', default='')
    ap.add_argument('--from-runs', default='', help='recompare the outputs saved in this earlier --out dir')
    ap.add_argument('--from-native-plugindir', default='/home/runner/work/gretl-web/gretl-web/gw/native/lib/gretl-gtk2',
                    help='with --from-runs: native plugin dir of that run (CI default)')
    a = ap.parse_args()
    for k in ('gretl', 'out', 'native_bin', 'wasm_dir', 'node', 'nistcheck') + (('from_runs',) if a.from_runs else ()):
        setattr(a, k, os.path.abspath(getattr(a, k)))   # cases run in their own directories
    # GRETL_HOME for both: native gretl's installed share tree (complete: e.g. db/fedstl.bin is
    # generated at install; native gretl uses it whatever GRETL_HOME says)
    a.share = os.path.join(os.path.dirname(a.native_bin), 'share', 'gretl')
    a.plugindir = os.path.join(os.path.dirname(a.native_bin), 'lib', 'gretl-gtk2')
    todo = [c for c in cases(a.gretl) if a.only in c['id']]
    if a.from_runs:
        a.old = {r['id']: r for r in json.load(open(os.path.join(a.from_runs, 'results.json')))}
        todo = [c for c in todo if c['id'] in a.old]
    t = time.time()
    with cf.ThreadPoolExecutor(a.jobs) as ex:
        results = sorted(ex.map(lambda c: one(c, a), todo), key=lambda r: r['id'])
    json.dump(results, open(os.path.join(a.out, 'results.json'), 'w'), indent=1)
    order = ['PASS', 'BOTH-FAIL', 'DIFF', 'WASM-FAIL', 'NATIVE-FAIL', 'NONDET']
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
