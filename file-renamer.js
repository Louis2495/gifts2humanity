import { button, element, statusLine } from './ui.js';
import { downloadFile, field, numberInput, select } from './tool-ui.js';
import { delimitedText } from './table-data.js';

function filenameParts(name) {
  const split = name.lastIndexOf('.');
  return split > 0 ? [name.slice(0, split), name.slice(split)] : [name, ''];
}

function safeName(name) {
  const cleaned = name.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().replace(/[ .]+$/, '') || 'file';
  return /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(cleaned) ? '_' + cleaned : cleaned;
}

export function planNames(files, options) {
  const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const ordered = options.order === 'name' ? [...files].sort((a, b) => byName.compare(a.name, b.name))
    : options.order === 'date' ? [...files].sort((a, b) => a.lastModified - b.lastModified) : [...files];
  const used = new Set();
  return ordered.map((file, i) => {
    let [stem, extension] = filenameParts(file.name);
    if (options.find) stem = stem.split(options.find).join(options.replace);
    if (options.case === 'lower') stem = stem.toLocaleLowerCase();
    if (options.case === 'upper') stem = stem.toLocaleUpperCase();
    if (options.sequence === 'prefix') stem = String(options.start + i).padStart(options.padding, '0') + '-' + stem;
    if (options.sequence === 'suffix') stem += '-' + String(options.start + i).padStart(options.padding, '0');
    const base = safeName(options.prefix + stem + options.suffix);
    extension = extension ? '.' + safeName(extension.slice(1)) : '';
    let name = base + extension;
    let index = 2;
    while (used.has(name.toLocaleLowerCase())) name = base + '-' + index++ + extension;
    used.add(name.toLocaleLowerCase());
    return { file, name, collision: index > 2 };
  });
}

export function batchRenamer(content) {
  const input = element('input');
  input.type = 'file';
  input.multiple = true;
  const prefix = element('input'), suffix = element('input'), find = element('input'), replacement = element('input');
  const order = select({ original: 'Selection order', name: 'Name (natural sort)', date: 'Oldest first' });
  const letterCase = select({ keep: 'Preserve', lower: 'lowercase', upper: 'UPPERCASE' });
  const sequence = select({ none: 'None', prefix: 'Before original name', suffix: 'After original name' });
  const start = numberInput(1, { min: 0, max: 100000000, step: 1 });
  const padding = numberInput(3, { min: 1, max: 12, step: 1 });
  const tools = element('div', '', 'tool-fields');
  tools.append(field('Prefix', prefix), field('Suffix', suffix), field('Find in name', find), field('Replace with', replacement),
    field('Name case', letterCase), field('Order', order), field('Numbering', sequence), field('Start number', start), field('Minimum digits', padding));
  const preview = element('div', '', 'work-scroll');
  const status = statusLine();
  let plan = [];
  let revision = 0;
  let exporting = false;
  const saveManifest = button('Download rename log', () => {
    const csv = delimitedText([['Original name', 'Renamed file'], ...plan.map(entry => [entry.file.name, entry.name])], ',', true);
    downloadFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'rename-log.csv');
  });
  const download = button('Download renamed ZIP', async () => {
    if (exporting || !plan.length) return;
    const batch = [...plan];
    const run = ++revision;
    exporting = true;
    renderButtons();
    status.textContent = 'Preparing ZIP…';
    let archive;
    try {
      const { Zip, ZipPassThrough } = await import('./vendor/fflate-browser.js');
      if (run !== revision) return;
      const chunks = [];
      let archiveError;
      archive = new Zip((error, chunk, finished) => {
        if (error) archiveError = error;
        if (chunk) chunks.push(new Uint8Array(chunk));
        if (finished && run === revision && !archiveError) {
          downloadFile(new Blob(chunks, { type: 'application/zip' }), 'renamed-files.zip');
        }
      });
      for (let i = 0; i < batch.length; i++) {
        if (run !== revision) return;
        const entry = batch[i];
        const file = new ZipPassThrough(entry.name);
        // ZIP's legacy DOS header has no representation for dates before 1980.
        file.mtime = new Date(Math.min(Date.UTC(2099, 11, 31), Math.max(Date.UTC(1980, 0, 1), entry.file.lastModified)));
        archive.add(file);
        const reader = entry.file.stream().getReader();
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (run !== revision) {
              await reader.cancel();
              return;
            }
            if (done) break;
            file.push(value);
          }
          file.push(new Uint8Array(), true);
        } finally {
          reader.releaseLock();
        }
        if (archiveError) throw archiveError;
        status.textContent = `Packed ${i + 1} of ${batch.length} files.`;
      }
      archive.end();
      if (archiveError) throw archiveError;
      status.textContent = `ZIP ready · ${batch.length} files.`;
    } catch {
      if (run === revision) status.textContent = 'The ZIP could not be created. Try a smaller batch.';
    } finally {
      archive?.terminate();
      if (run === revision) {
        exporting = false;
        renderButtons();
      }
    }
  }, 'button primary');
  const cancel = button('Cancel ZIP', () => {
    revision++;
    exporting = false;
    renderButtons();
    status.textContent = 'ZIP canceled.';
  });
  function renderButtons() {
    cancel.hidden = !exporting;
    download.disabled = exporting || !plan.length;
    saveManifest.disabled = !plan.length;
  }
  function render() {
    const numbered = sequence.value !== 'none';
    start.disabled = padding.disabled = !numbered;
    const available = !numbered || start.validity.valid && padding.validity.valid;
    plan = available ? planNames(input.files, { order: order.value, prefix: prefix.value, suffix: suffix.value, find: find.value,
      replace: replacement.value, case: letterCase.value, sequence: sequence.value, start: start.valueAsNumber, padding: padding.valueAsNumber }) : [];
    const table = element('table', '', 'work-table');
    const heading = table.createTHead().insertRow();
    for (const name of ['Original name', 'Renamed file']) {
      const th = element('th', name);
      th.scope = 'col';
      heading.append(th);
    }
    const body = table.createTBody();
    for (const entry of plan.slice(0, 60)) {
      const tr = body.insertRow();
      tr.insertCell().textContent = entry.file.name;
      tr.insertCell().textContent = entry.name;
    }
    preview.replaceChildren(...(plan.length ? [table] : []));
    const collisions = plan.filter(entry => entry.collision).length;
    if (!exporting) status.textContent = !available ? 'Enter a valid start number and digit count.'
      : !plan.length ? 'Choose files to start.' : `${plan.length} files${plan.length > 60 ? ' · Showing the first 60' : ''}${collisions ? ` · ${collisions} duplicate names given unique suffixes` : ''}`;
    renderButtons();
  }
  for (const control of [input, prefix, suffix, find, replacement, order, letterCase, sequence, start, padding]) control.addEventListener('input', render);
  content.append(field('Files', input), tools, preview, download, saveManifest, cancel, status);
  render();
  return () => { revision++; };
}
