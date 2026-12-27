// gretl web console, page side (E8): script editor, command line with history, output, files.
// gretl itself runs in worker.js; this file only passes messages and updates the page.
const $ = (id) => document.getElementById(id);
const editor = $('editor'), output = $('output'), cmdline = $('cmdline'), status = $('status');
let worker, busy = false, history = [], hpos = 0;

function append(text, cls) {
  const atEnd = output.scrollTop + output.clientHeight >= output.scrollHeight - 4;
  const span = document.createElement('span');
  if (cls) span.className = cls;
  span.textContent = text + '\n';
  output.appendChild(span);
  if (atEnd) output.scrollTop = output.scrollHeight;
}

function setBusy(b, text) {
  busy = b;
  $('run').disabled = b; cmdline.disabled = b; $('stop').disabled = !b;
  status.textContent = text;
}

function showFiles(files) {
  const ul = $('files');
  ul.replaceChildren(...files.map((f) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.textContent = f.name; a.title = 'Download ' + f.name;
    a.onclick = () => worker.postMessage({ type: 'download', name: f.name });
    const size = document.createElement('span');
    size.className = 'size'; size.textContent = f.size < 1024 ? f.size + ' B' : Math.round(f.size / 1024) + ' kB';
    const del = document.createElement('button');
    del.textContent = '×'; del.title = 'Delete ' + f.name;
    del.onclick = () => !busy && worker.postMessage({ type: 'delete', name: f.name });
    li.append(a, size, del);
    return li;
  }));
}

function start() {
  worker = new Worker('worker.js');
  setBusy(true, 'loading gretl…');
  $('stop').disabled = true;
  worker.onmessage = ({ data }) => {
    switch (data.type) {
      case 'out': append(data.text, data.stream === 'stderr' ? 'stderr' : null); break;
      case 'ready': showFiles(data.files); setBusy(false, 'ready'); document.body.dataset.state = 'ready'; break;
      case 'done':
        showFiles(data.files);
        setBusy(false, (data.rc === 0 ? 'done' : 'finished with an error') + ` (${(data.ms / 1000).toFixed(1)} s)`);
        document.body.dataset.state = 'done'; document.body.dataset.rc = data.rc;
        break;
      case 'files': showFiles(data.files); break;
      case 'file': {
        const url = URL.createObjectURL(new Blob([data.bytes]));
        const a = document.createElement('a');
        a.href = url; a.download = data.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        break;
      }
      case 'error': append(data.text, 'stderr'); break;
    }
  };
}

function run(code, echo) {
  if (busy || !code.trim()) return;
  if (echo) append('? ' + echo, 'cmd');
  document.body.dataset.state = 'running';
  setBusy(true, 'running…');
  worker.postMessage({ type: 'run', code });
}

$('run').onclick = () => run(editor.value);
editor.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(editor.value); }
  if (e.key === 'Tab') {   // insert a tab instead of leaving the editor
    e.preventDefault();
    editor.setRangeText('\t', editor.selectionStart, editor.selectionEnd, 'end');
  }
});
cmdline.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const c = cmdline.value;
    if (c.trim()) { history.push(c); hpos = history.length; }
    cmdline.value = '';
    run(c, c);
  } else if (e.key === 'ArrowUp' && hpos > 0) {
    cmdline.value = history[--hpos]; e.preventDefault();
  } else if (e.key === 'ArrowDown' && hpos < history.length) {
    cmdline.value = history[++hpos] ?? ''; e.preventDefault();
  }
});
$('stop').onclick = () => {
  worker.terminate();
  append('[stopped: gretl was restarted; data, models and variables of this session are gone]', 'stderr');
  start();
};
$('clear').onclick = () => output.replaceChildren();
$('uploadbtn').onclick = () => $('upload').click();
$('upload').onchange = async (e) => {
  for (const f of e.target.files) {
    const bytes = await f.arrayBuffer();
    worker.postMessage({ type: 'upload', name: f.name, bytes }, [bytes]);
  }
  e.target.value = '';
};

start();
