#!/usr/bin/env python3
"""compare-model.py native.out wasm.out: compares the numbers in gretl's model printout
(from the "Model 1:" line on: coefficient rows and statistics), with relative tolerance 1e-6
on the printed values. Version/date header lines are ignored. Exit 1 on any difference."""
import re, sys
NUM = re.compile(r'[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?')

def model(path):
    lines = open(path, encoding='utf-8', errors='replace').read().splitlines()
    start = next((i for i, l in enumerate(lines) if l.strip().startswith('Model 1:')), None)
    if start is None:
        sys.exit(f'FAIL: no "Model 1:" in {path}')
    rows = []
    for l in lines[start + 1:]:
        nums = NUM.findall(l)
        label = NUM.sub('#', l).split()
        if nums:
            rows.append((' '.join(label), [float(x) for x in nums]))
    return rows

a, b = model(sys.argv[1]), model(sys.argv[2])
bad = 0
for (la, na), (lb, nb) in zip(a, b):
    same = la == lb and len(na) == len(nb) and all(abs(x - y) <= 1e-6 * max(1.0, abs(x)) for x, y in zip(na, nb))
    if not same:
        bad += 1; print(f'DIFF native: {la} {na}\n     wasm:   {lb} {nb}')
if len(a) != len(b):
    bad += 1; print(f'DIFF: {len(a)} numeric lines native, {len(b)} wasm')
print(f'{len(a)} numeric lines compared, {bad} differences')
print('OLS check passed (matches native gretl)' if not bad else 'FAIL: OLS output differs from native gretl')
sys.exit(1 if bad else 0)
