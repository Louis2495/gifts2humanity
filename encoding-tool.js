import { button, element } from './ui.js';
import { byteFormats } from './encoding.js';
import { downloadFile, field, numberInput, outputBox, select, textBox, toolForm } from './tool-ui.js';

export function encodingTool(content) {
  const mode = select({ bytes: 'Text, bytes, and files', integer: 'Whole numbers (bases 2–62)' });
  const input = textBox();
  const file = element('input');
  file.type = 'file';
  const fileField = field('Source file', file);
  const inputField = field('Input', input);
  const from = select({ ...byteFormats, file: 'File' });
  const to = select({ ...byteFormats, file: 'Downloadable file' });
  to.value = 'base64';
  const fromBase = numberInput(10, { min: 2, max: 62, step: 1 });
  const toBase = numberInput(16, { min: 2, max: 62, step: 1 });
  const byteOptions = element('div', '', 'tool-fields');
  const baseOptions = element('div', '', 'tool-fields');
  byteOptions.append(field('Input format', from), field('Output format', to));
  baseOptions.append(field('Input base', fromBase), field('Output base', toBase));
  const note = element('p', '', 'description');
  let worker;
  let operation = 0;
  let converted;
  let payload;
  const save = button('Download result', () => {
    if (!payload) return;
    downloadFile(payload.blob, payload.name);
  });
  save.disabled = true;

  function stop() {
    operation++;
    worker?.terminate();
    worker = undefined;
    cancel.disabled = true;
  }

  function clearResult() {
    stop();
    converted = undefined;
    payload = undefined;
    save.disabled = true;
    show('');
  }

  function settings() {
    clearResult();
    const integer = mode.value === 'integer';
    const importing = !integer && from.value === 'file';
    inputField.hidden = importing;
    fileField.hidden = !importing;
    byteOptions.hidden = integer;
    baseOptions.hidden = !integer;
    fromBase.disabled = toBase.disabled = !integer;
    swap.disabled = !integer && (importing || to.value === 'file');
    note.textContent = integer
      ? 'Use 0–9, A–Z, then a–z in bases above 36. Supports signed integers and ignores digit-group underscores.'
      : 'Choose a representation for the same bytes. Numeric byte outputs use spaces between bytes.';
  }

  async function convert() {
    clearResult();
    const run = operation;
    const integer = mode.value === 'integer';
    if (!integer && from.value === 'file' && !file.files.length) return show('', 'Choose a source file.');
    show('', 'Converting…');
    cancel.disabled = false;
    try {
      const data = integer
        ? { mode: 'integer', from: fromBase.valueAsNumber, to: toBase.valueAsNumber, text: input.value }
        : { mode: 'bytes', from: from.value, to: to.value, text: from.value === 'file' ? '' : input.value };
      if (data.from === 'file') data.file = await file.files[0].arrayBuffer();
      if (run !== operation) return;
      worker = new Worker(new URL('./encoding-worker.js', import.meta.url), { type: 'module' });
      worker.addEventListener('message', ({ data: output }) => {
        if (run !== operation) return;
        stop();
        if (output.error) return show('', output.error);
        converted = output.text;
        if (output.file) {
          payload = { blob: new Blob([output.file], { type: 'application/octet-stream' }), name: 'decoded.bin' };
          show('', `${output.size.toLocaleString()} bytes ready to download.`);
        } else {
          payload = { blob: new Blob([converted], { type: 'text/plain;charset=utf-8' }), name: 'converted.txt' };
          show(converted, integer ? `Base ${data.to}` : `${output.size.toLocaleString()} bytes`);
        }
        save.disabled = false;
      });
      worker.addEventListener('error', () => {
        if (run !== operation) return;
        stop();
        show('', 'The converter could not start. Reload the page and try again.');
      });
      worker.postMessage(data, data.file ? [data.file] : []);
    } catch {
      if (run !== operation) return;
      stop();
      show('', 'The selected input could not be read.');
    }
  }

  const form = toolForm(content, [field('Conversion type', mode), byteOptions, baseOptions, note, inputField, fileField], 'Convert', convert);
  const swap = button('Swap formats', () => {
    if (mode.value === 'integer') [fromBase.value, toBase.value] = [toBase.value, fromBase.value];
    else [from.value, to.value] = [to.value, from.value];
    if (converted !== undefined) input.value = converted;
    settings();
  });
  const cancel = button('Cancel conversion', () => { clearResult(); show('', 'Conversion canceled.'); });
  form.append(swap, cancel);
  const show = outputBox(content, 'Result');
  content.append(save);
  for (const control of [mode, from, to]) control.addEventListener('change', settings);
  for (const control of [input, file, fromBase, toBase]) {
    control.addEventListener('input', () => { if (!cancel.disabled || converted !== undefined || payload) clearResult(); });
  }
  settings();
  return stop;
}
