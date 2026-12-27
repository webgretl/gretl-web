// E8: tests the web console module (runtime/web_session.c) in Node, the way web/console/worker.js
// drives it: write a script into gretl's working directory, call gw_run, read the printed output.
// Usage: node web-session.cjs <path to gretl-web.js>
const path = require('path');
const modjs = path.resolve(process.argv[2]);
const createGretl = require(modjs);

let out = '';
const say = (s) => { out += s + '\n'; };
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '\n' + detail));
  if (!ok) failed++;
}

createGretl({ print: say, printErr: say, locateFile: (f) => path.join(path.dirname(modjs), f) }).then((M) => {
  check('init', M.ccall('gw_init', 'number', [], []) === 0, out);
  const wd = M.ccall('gw_workdir', 'string', [], []);
  check('workdir is /home/user/gretl/', wd === '/home/user/gretl/', wd);
  const run = (code) => {
    out = '';
    M.FS.writeFile(wd + '_console.inp', code);
    const rc = M.ccall('gw_run', 'number', ['string'], [wd + '_console.inp']);
    return rc;
  };

  check('open sample data', run('open data4-1\n') === 0 && /price/.test(out), out);
  check('OLS', run('ols price 0 sqft\n') === 0 && /52\.3509/.test(out) && /0\.138750/.test(out), out);
  check('state persists across runs', run('scalar r = $rsq\nprint r\n') === 0 && /0\.82052(2\b|187)/.test(out), out);
  check('error is reported, not fatal', run('ols price 0 nosuchvar\n') !== 0 && /nosuchvar/.test(out), out);
  check('session survives an error', run('print r\n') === 0 && /0\.82052(2\b|187)/.test(out), out);
  check('loop block', run('loop i=1..3 --quiet\n  scalar z = i\nendloop\nprint z\n') === 0 && /\b3\b/.test(out), out);
  check('unfinished loop is dropped', run('loop i=1..3\n  scalar w = i\n') !== -1 && run('print r\n') === 0 &&
        /0\.82052(2\b|187)/.test(out), out);
  check('plugin data (urcdata.bin)', run('adf 1 price --c\n') === 0 && /p-value/.test(out) &&
        !/p-value unknown/.test(out), out);
  M.FS.writeFile(wd + 'upload.csv', 'x,y\n1,2\n2,4.1\n3,5.9\n4,8.2\n5,9.8\n');
  check('uploaded CSV', run('open upload.csv\nols y 0 x\n') === 0 && /1\.9/.test(out), out);
  check('stored file for download', run('store saved.gdt\n') === 0 && M.FS.readFile(wd + 'saved.gdt').length > 100, out);
  console.log(failed ? `${failed} FAILED` : 'all web session checks passed');
  process.exit(failed ? 1 : 0);
}, (e) => { console.log('FAIL: module did not load: ' + e); process.exit(1); });
