import { button, element, statusLine } from './ui.js';
import { downloadFile, field, select, textBox, toolForm } from './tool-ui.js';
import { delimitedText, parseTable, tableView } from './table-data.js';

const separators = { ',': 'Comma (CSV)', '\t': 'Tab (TSV)', ';': 'Semicolon', '|': 'Pipe' };
const modes = { contains: 'Contains', equal: 'Equals', blank: 'Empty', nonblank: 'Not empty' };
const pageSize = 25;

export function dataWorkbench(content) {
  const input = textBox(5, 'Name,Quantity\nPaper,18\nEnvelopes,6');
  const file = element('input');
  file.type = 'file';
  file.accept = '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain';
  const delimiter = select({ auto: 'Detect automatically', ...separators });
  const firstRow = check(true);
  const inputOptions = element('div', '', 'tool-fields');
  inputOptions.append(field('Input separator', delimiter), field('First row is a header', firstRow));
  const status = statusLine();
  const pane = element('section', '', 'data-work-pane');
  pane.hidden = true;
  let data, columns, transformed, visible, resultPage, currentName = 'data', generation = 0;

  function check(checked = false) {
    const box = element('input');
    box.type = 'checkbox';
    box.checked = checked;
    return box;
  }
  function importRows(text) {
    if (!text.trim()) throw new Error('Paste delimited text or select a file.');
    if (delimiter.value !== 'auto') return { rows: parseTable(text, delimiter.value), detected: delimiter.value };
    const candidates = [];
    for (const separator of Object.keys(separators)) {
      try {
        // Inspect complete records in an initial sample before parsing the full file.
        const sample = text.slice(0, 65536);
        const boundary = sample.lastIndexOf('\n');
        const preview = sample.length === text.length || boundary < 0 ? sample : sample.slice(0, boundary);
        let previewRows;
        try { previewRows = parseTable(preview, separator); }
        catch {
          const back = preview.lastIndexOf('\n');
          if (back < 0) continue;
          previewRows = parseTable(preview.slice(0, back), separator);
        }
        const counts = new Map();
        for (const row of previewRows.slice(0, 30)) {
          if (row.length > 1) counts.set(row.length, (counts.get(row.length) || 0) + 1);
        }
        const score = Math.max(0, ...counts.values()) * 10 / Math.min(30, Math.max(1, previewRows.length));
        candidates.push({ score, separator });
      } catch { /* Try the next separator. */ }
    }
    candidates.sort((a, b) => b.score - a.score);
    const detected = candidates[0]?.separator ?? ',';
    return { rows: parseTable(text, detected), detected };
  }
  function load(text, name) {
    const imported = importRows(text);
    const rows = imported.rows;
    const width = rows.reduce((longest, row) => Math.max(longest, row.length), 0);
    if (!width) throw new Error('The table has no columns.');
    const header = firstRow.checked ? rows.shift() : [];
    columns = Array.from({ length: width }, (_, id) => ({ id, name: header[id] ?? `Column ${id + 1}`, enabled: true }));
    data = rows;
    currentName = name;
    filterSearch.value = '';
    updateSelectors(false);
    renderColumns();
    transform();
    pane.hidden = false;
    status.textContent = `Loaded ${rows.length.toLocaleString()} data rows × ${width.toLocaleString()} columns · ${separators[imported.detected]}.`;
  }

  const filterColumn = select({});
  const filterMode = select(modes);
  const filterSearch = element('input');
  const matchCase = check();
  const trim = check();
  const unique = check();
  const sortColumn = select({});
  const sortOrder = select({ ascending: 'Ascending', descending: 'Descending' });
  const numeric = check();
  const filterFields = element('div', '', 'tool-fields');
  filterFields.append(field('Filter column', filterColumn), field('Match', filterMode), field('Filter value', filterSearch), field('Match case', matchCase));
  const sortFields = element('div', '', 'tool-fields');
  sortFields.append(field('Sort column', sortColumn), field('Order', sortOrder), field('Sort as numbers', numeric),
    field('Trim cell edges', trim), field('Remove duplicate output rows', unique));
  const transformStatus = statusLine();
  const preview = element('div', '', 'work-scroll');
  const pager = element('div', '', 'control-row');
  const visibleRange = element('span', '', 'description');
  const previous = button('Previous rows', () => { resultPage--; renderPreview(); });
  const next = button('Next rows', () => { resultPage++; renderPreview(); });
  pager.append(previous, visibleRange, next);
  const list = element('ol', '', 'data-columns');
  const columnSettings = element('details');
  columnSettings.append(element('summary', 'Choose, rename, and reorder columns'), list);
  const formats = select({ ',': 'CSV', '\t': 'TSV', ';': 'Semicolon', '|': 'Pipe', json: 'JSON arrays', objects: 'JSON objects' });
  const protect = check();
  const withHeaders = check(true);
  const outputOptions = element('div', '', 'tool-fields');
  outputOptions.append(field('Export format', formats), field('Include headers', withHeaders), field('Protect spreadsheet formula cells', protect));

  function updateSelectors(preserve) {
    for (const input of [filterColumn, sortColumn]) {
      const value = input.value;
      const options = [['', input === filterColumn ? 'No filter' : 'Original order'],
        ...columns.map(column => [String(column.id), column.name || `Column ${column.id + 1}`])];
      input.replaceChildren(...options.map(([id, name]) => {
        const option = element('option', name);
        option.value = id;
        return option;
      }));
      if (preserve && options.some(([id]) => id === value)) input.value = value;
    }
  }

  function renderColumns() {
    list.replaceChildren();
    columns.forEach((column, position) => {
      const row = element('li');
      const name = element('input');
      name.value = column.name;
      name.setAttribute('aria-label', `Column ${column.id + 1} name`);
      const include = check(column.enabled);
      include.setAttribute('aria-label', `Include column ${column.id + 1}`);
      include.addEventListener('change', () => {
        column.enabled = include.checked;
        transform();
      });
      name.addEventListener('change', () => {
        column.name = name.value;
        updateSelectors(true);
        transform();
      });
      const earlier = button('↑', () => move(-1), 'small-action');
      const later = button('↓', () => move(1), 'small-action');
      earlier.setAttribute('aria-label', `Move column ${column.id + 1} earlier`);
      later.setAttribute('aria-label', `Move column ${column.id + 1} later`);
      earlier.disabled = position === 0;
      later.disabled = position === columns.length - 1;
      function move(direction) {
        [columns[position], columns[position + direction]] = [columns[position + direction], columns[position]];
        renderColumns();
        list.children[position + direction].querySelector('input[type=text], input:not([type])')?.focus();
        updateSelectors(true);
        transform();
      }
      row.append(include, name, earlier, later);
      list.append(row);
    });
  }

  function transform() {
    visible = columns.filter(column => column.enabled);
    transformed = tableView(data, visible, {
      trim: trim.checked, filterColumn: filterColumn.value, filterMode: filterMode.value, filterText: filterSearch.value,
      matchCase: matchCase.checked, sortColumn: sortColumn.value, descending: sortOrder.value === 'descending',
      numeric: numeric.checked, unique: unique.checked,
    });
    resultPage = 0;
    transformStatus.textContent = visible.length ? `${transformed.length.toLocaleString()} of ${data.length.toLocaleString()} data rows · ${visible.length} columns` : 'Select at least one output column.';
    renderPreview();
  }

  function renderPreview() {
    const begin = resultPage * pageSize;
    const end = Math.min(begin + pageSize, transformed.length);
    const table = element('table', '', 'work-table data-preview');
    const heading = table.createTHead().insertRow();
    for (const column of visible) {
      const th = element('th', column.name);
      th.scope = 'col';
      heading.append(th);
    }
    const body = table.createTBody();
    for (const row of transformed.slice(begin, end)) {
      const tr = body.insertRow();
      for (const value of row) tr.insertCell().textContent = value;
    }
    preview.replaceChildren(table);
    previous.disabled = !resultPage;
    next.disabled = end >= transformed.length;
    visibleRange.textContent = transformed.length ? `${begin + 1}–${end} of ${transformed.length.toLocaleString()}` : 'No data rows';
  }

  function output() {
    if (!visible.length) throw new Error('Select at least one output column.');
    const format = formats.value;
    const headers = visible.map(column => column.name);
    const rows = withHeaders.checked ? [headers, ...transformed] : transformed;
    if (format === 'objects') {
      if (headers.some(header => !header.trim()) || new Set(headers).size !== headers.length) throw new Error('JSON objects need nonblank, unique column names.');
      return { text: JSON.stringify(transformed.map(row => Object.fromEntries(headers.map((header, i) => [header, row[i]]))), null, 2), ext: 'json', mime: 'application/json' };
    }
    if (format === 'json') return { text: JSON.stringify(rows, null, 2), ext: 'json', mime: 'application/json' };
    return { text: delimitedText(rows, format, protect.checked), ext: format === '\t' ? 'tsv' : format === '|' ? 'txt' : 'csv', mime: format === '\t' ? 'text/tab-separated-values' : 'text/csv' };
  }

  toolForm(content, [field('Table text', input), field('Open a local file', file), inputOptions], 'Load table', async () => {
    const job = ++generation;
    try {
      const selected = file.files[0];
      const text = selected ? await selected.text() : input.value;
      if (job !== generation) return;
      load(text, selected?.name.replace(/\.[^.]+$/, '') || 'data');
      if (selected) {
        input.value = text;
        file.value = '';
      }
    } catch (error) {
      if (job === generation) status.textContent = error.message;
    }
  });
  content.append(status, pane);
  pane.append(columnSettings);
  toolForm(pane, [filterFields, sortFields], 'Apply filters and sort', transform);
  pane.append(transformStatus, preview, pager, outputOptions,
    button('Download result', () => {
      try {
        const result = output();
        downloadFile(new Blob([result.text], { type: result.mime + ';charset=utf-8' }), currentName + '-result.' + result.ext);
      } catch (error) { transformStatus.textContent = error.message; }
    }, 'button primary'),
    button('Copy result', async () => {
      try {
        await navigator.clipboard.writeText(output().text);
        transformStatus.textContent = 'Result copied.';
      } catch (error) {
        transformStatus.textContent = error.name === 'NotAllowedError' ? 'Clipboard access denied. Download the result instead.' : error.message;
      }
    }));
  function updateFormats() {
    const json = ['json', 'objects'].includes(formats.value);
    protect.disabled = json;
    withHeaders.disabled = formats.value === 'objects';
  }
  formats.addEventListener('change', updateFormats);
  file.addEventListener('change', () => { generation++; });
  updateFormats();
  return () => { generation++; };
}
