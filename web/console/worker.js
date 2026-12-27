// gretl web console, worker side (E8). Runs the gretl module (gretl-web.js, built by
// scripts/gretl-web.sh) so long computations don't block the page. gretl's printed output is
// forwarded line by line while a script runs.
//
// Messages in:  {type:'run', code} | {type:'upload', name, bytes} | {type:'download', name} | {type:'delete', name}
// Messages out: {type:'out', stream, text} | {type:'ready', workdir, files} | {type:'done', rc, files, ms}
//               {type:'files', files} | {type:'file', name, bytes} | {type:'error', text}
importScripts('gretl-web.js');

const SCRIPT = '_console.inp';   // each submitted script is written here and run with `run`
let M, wd;

const out = (stream) => (text) => postMessage({ type: 'out', stream, text });

function files() {
  return M.FS.readdir(wd).filter((n) => n !== '.' && n !== '..' && n !== SCRIPT)
    .map((n) => ({ name: n, size: M.FS.stat(wd + n).size, dir: M.FS.isDir(M.FS.stat(wd + n).mode) }))
    .filter((f) => !f.dir);
}

// a file name from the page must stay inside the working directory
const safe = (n) => typeof n === 'string' && /^[^/\\]+$/.test(n) && n !== '.' && n !== '..';

createGretl({ print: out('stdout'), printErr: out('stderr') }).then((m) => {
  M = m;
  M.ccall('gw_init', 'number', [], []);
  wd = M.ccall('gw_workdir', 'string', [], []);
  postMessage({ type: 'ready', workdir: wd, files: files() });
}, (e) => postMessage({ type: 'error', text: 'gretl failed to load: ' + e }));

onmessage = ({ data }) => {
  try {
    if (data.type === 'run') {
      const t = performance.now();
      M.FS.writeFile(wd + SCRIPT, data.code.endsWith('\n') ? data.code : data.code + '\n');
      const rc = M.ccall('gw_run', 'number', ['string'], [wd + SCRIPT]);
      postMessage({ type: 'done', rc, files: files(), ms: Math.round(performance.now() - t) });
    } else if (data.type === 'upload' && safe(data.name)) {
      M.FS.writeFile(wd + data.name, new Uint8Array(data.bytes));
      postMessage({ type: 'files', files: files() });
    } else if (data.type === 'download' && safe(data.name)) {
      const bytes = M.FS.readFile(wd + data.name);
      postMessage({ type: 'file', name: data.name, bytes }, [bytes.buffer]);
    } else if (data.type === 'delete' && safe(data.name)) {
      M.FS.unlink(wd + data.name);
      postMessage({ type: 'files', files: files() });
    }
  } catch (e) {
    postMessage({ type: 'error', text: String(e) });
    if (data.type === 'run') postMessage({ type: 'done', rc: -1, files: files(), ms: 0 });
  }
};
