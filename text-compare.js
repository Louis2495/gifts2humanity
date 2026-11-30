import { button, element, statusLine } from './ui.js';
import { downloadFile, field, select, textBox, toolForm } from './tool-ui.js';

export function textCompare(content) {
  const editors = ['Original', 'Revised'].map(name => {
    const textarea = textBox(7);
    const file = element('input');
    file.type = 'file';
    return { name, file, textarea, filename: name.toLowerCase() + '.txt', load: 0 };
  });
  const layout = element('div', '', 'tool-fields');
  for (const { name, file, textarea } of editors) {
    const pane = element('div');
    pane.append(field('Open ' + name.toLowerCase() + ' file', file), field(name + ' text', textarea));
    layout.append(pane);
  }
  const whitespace = element('input');
  whitespace.type = 'checkbox';
  const view = select({ context: 'Changed sections', all: 'All lines' });
  const options = element('div', '', 'tool-fields');
  options.append(field('Ignore leading and trailing spaces', whitespace), field('Show', view));
  const status = statusLine();
  const result = element('div', '', 'work-scroll diff-scroll');
  const controls = element('div', '', 'control-row');
  const range = element('span');
  const patch = button('Download unified patch', () => {
    if (!comparison) return;
    const { originals, names, api } = comparison;
    const value = api.createTwoFilesPatch(names[0], names[1], originals[0], originals[1], '', '', { context: 3, timeout: 1800 });
    if (typeof value !== 'string') {
      status.textContent = 'Patch generation timed out. Compare a smaller selection.';
      return;
    }
    downloadFile(new Blob([value], { type: 'text/x-diff;charset=utf-8' }), 'changes.patch');
  });
  patch.title = 'The patch includes whitespace changes.';
  let comparison, rows = [], activePage = 0, revision = 0, disposed = false;
  const pageSize = 160;
  const older = button('Previous lines', () => { activePage--; show(); });
  const newer = button('Next lines', () => { activePage++; show(); });
  controls.append(older, range, newer, patch);
  controls.hidden = true;

  function invalidate() {
    revision++;
    comparison = undefined;
    result.replaceChildren();
    controls.hidden = true;
    status.textContent = '';
  }
  for (const entry of editors) {
    entry.textarea.addEventListener('input', () => { entry.load++; invalidate(); });
    entry.file.addEventListener('change', async () => {
      const file = entry.file.files[0];
      if (!file) return;
      invalidate();
      const reading = ++entry.load;
      try {
        const text = await file.text();
        if (disposed || reading !== entry.load) return;
        if (text.includes('\0')) throw new Error('Choose a text file.');
        invalidate();
        entry.textarea.value = text;
        entry.filename = file.name.replace(/[\r\n\t]/g, '_');
      } catch (error) {
        if (!disposed && reading === entry.load) status.textContent = error.message;
      }
    });
  }

  function show() {
    if (!comparison) return;
    const visible = view.value === 'all' ? rows : rows.filter((row, i) => row.kind || [-3, -2, -1, 1, 2, 3].some(offset => rows[i + offset]?.kind));
    const start = activePage * pageSize;
    const shown = visible.slice(start, start + pageSize);
    result.replaceChildren();
    if (shown.length) {
      const table = element('table', '', 'work-table diff-table');
      const headers = table.createTHead().insertRow();
      for (const text of ['Original', 'Revised', 'Line text']) {
        const header = element('th', text);
        header.scope = 'col';
        headers.append(header);
      }
      const body = table.createTBody();
      for (const row of shown) {
        const tr = body.insertRow();
        tr.className = row.kind === '+' ? 'diff-added' : row.kind === '−' ? 'diff-removed' : '';
        tr.insertCell().textContent = row.left ?? '';
        tr.insertCell().textContent = row.right ?? '';
        tr.insertCell().append(element('code', (row.kind || ' ') + ' ' + row.text));
      }
      result.append(table);
    }
    older.hidden = newer.hidden = visible.length <= pageSize;
    older.disabled = activePage === 0;
    newer.disabled = start + pageSize >= visible.length;
    range.textContent = shown.length ? `${start + 1}–${start + shown.length} of ${visible.length} lines` : 'No changed lines';
  }
  view.addEventListener('change', () => { activePage = 0; show(); });
  whitespace.addEventListener('change', invalidate);
  toolForm(content, [layout, options], 'Compare text', async () => {
    invalidate();
    const job = revision;
    status.textContent = 'Comparing…';
    const originals = editors.map(entry => entry.textarea.value.replace(/\r\n?/g, '\n'));
    try {
      const api = await import('./vendor/jsdiff-browser.js');
      if (job !== revision) return;
      const changes = api.diffLines(...originals, { ignoreWhitespace: whitespace.checked, timeout: 1800 });
      if (!changes) throw new Error('This comparison took too long. Compare a smaller selection.');
      let left = 0, right = 0, added = 0, removed = 0;
      rows = [];
      for (const change of changes) {
        const lines = change.value.replace(/\n$/, '').split('\n');
        if (!change.count) continue;
        if (change.added) added += change.count;
        if (change.removed) removed += change.count;
        for (const text of lines.slice(0, change.count)) {
          rows.push({ text, kind: change.added ? '+' : change.removed ? '−' : '', left: change.added ? null : ++left, right: change.removed ? null : ++right });
        }
      }
      comparison = { originals, names: editors.map(entry => entry.filename), api };
      status.textContent = `${added} added · ${removed} removed`;
      patch.disabled = originals[0] === originals[1];
      controls.hidden = false;
      activePage = 0;
      show();
    } catch (error) {
      if (job === revision) status.textContent = error.message;
    }
  });
  content.append(status, result, controls);
  return () => { disposed = true; revision++; };
}
