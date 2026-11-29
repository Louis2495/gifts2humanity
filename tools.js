import { button, element, statusLine } from './ui.js';

function field(label, input) {
  const wrapper = element('label', '', 'tool-field');
  wrapper.append(element('span', label), input);
  return wrapper;
}

function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function jsonWorkbench(content) {
  const input = element('textarea');
  input.rows = 9;
  input.spellcheck = false;
  input.placeholder = '{"hello":"world"}';
  const status = statusLine();
  function transform(indent) {
    try {
      JSON.parse(input.value);
      const tokens = input.value.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g);
      if (!indent) {
        input.value = tokens.join('');
      } else {
        let depth = 0;
        const line = () => '\n' + ' '.repeat(depth * indent);
        input.value = tokens.map((token, i) => {
          const previous = tokens[i - 1];
          const next = tokens[i + 1];
          if (token === '[' || token === '{') {
            const empty = token === '[' ? next === ']' : next === '}';
            if (empty) return token;
            depth++;
            return token + line();
          }
          if (token === ']' || token === '}') {
            if (previous === '[' || previous === '{') return token;
            depth--;
            return line() + token;
          }
          if (token === ',') return token + line();
          if (token === ':') return ': ';
          return token;
        }).join('');
      }
      status.textContent = indent ? 'Valid JSON · Formatted' : 'Valid JSON · Minified';
    } catch (error) {
      status.textContent = 'Invalid JSON: ' + error.message;
    }
  }
  const controls = element('div', '', 'control-row');
  controls.append(button('Format', () => transform(2), 'button primary'),
    button('Minify', () => transform(0)),
    button('Save JSON', () => {
      try { JSON.parse(input.value); } catch { return transform(0); }
      downloadFile(new Blob([input.value], { type: 'application/json' }), 'data.json');
    }));
  content.append(field('JSON text', input), controls, status);
}

function contrastChecker(content) {
  const inputs = ['#1d3029', '#f9f7f0'].map(value => {
    const input = element('input');
    input.type = 'color';
    input.value = value;
    return input;
  });
  const [foreground, background] = inputs;
  const sample = element('p', 'Readable type starts here.', 'contrast-sample');
  const status = statusLine();
  function luminance(hex) {
    const parts = hex.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
  }
  function update() {
    const [a, b] = inputs.map(input => luminance(input.value)).sort((a, b) => b - a);
    const ratio = (a + 0.05) / (b + 0.05);
    sample.style.color = foreground.value;
    sample.style.background = background.value;
    status.textContent = `${ratio.toFixed(2)}:1 · WCAG AA normal text ${ratio >= 4.5 ? 'passes' : 'fails'} · Large text ${ratio >= 3 ? 'passes' : 'fails'}`;
    controls.querySelectorAll('code').forEach((value, i) => { value.textContent = inputs[i].value; });
  }
  const controls = element('div', '', 'control-row');
  inputs.forEach((input, i) => {
    const label = field(i === 0 ? 'Text' : 'Background', input);
    const color = element('div');
    color.append(label, element('code'));
    controls.append(color);
    input.addEventListener('input', update);
  });
  content.append(controls, sample, status);
  update();
}

function cleanList(content) {
  const input = element('textarea');
  input.rows = 9;
  const sort = element('input');
  sort.type = 'checkbox';
  const status = statusLine();
  content.append(field('One item per line', input), field('Sort alphabetically', sort), button('Clean list', () => {
    const lines = input.value.split(/\r?\n/);
    const kept = [...new Set(lines.map(line => line.trim()).filter(Boolean))];
    if (sort.checked) kept.sort((a, b) => a.localeCompare(b));
    input.value = kept.join('\n');
    status.textContent = `${kept.length} kept · ${lines.filter(line => line.trim()).length - kept.length} duplicates removed`;
  }, 'button primary'), status);
}

function imageResizer(content) {
  const picker = element('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.multiple = true;
  const edge = element('input');
  edge.type = 'number';
  edge.min = '1';
  edge.max = '8192';
  edge.value = '1600';
  edge.required = true;
  const format = element('select');
  for (const value of ['WebP', 'JPEG', 'PNG']) {
    const option = element('option', value);
    option.value = value.toLowerCase();
    format.append(option);
  }
  const status = statusLine();
  const results = element('ul', '', 'tool-results');
  const form = element('form');
  const submit = element('button', 'Resize images', 'button primary');
  let urls = [];
  let closed = false;
  function clear() {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    results.replaceChildren();
  }
  form.append(field('Images', picker), field('Longest side in pixels', edge), field('Output format', format), submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const files = [...picker.files];
    if (!files.length) {
      status.textContent = 'Choose at least one image.';
      return;
    }
    const bound = edge.valueAsNumber;
    const mime = 'image/' + format.value;
    clear();
    submit.disabled = true;
    let succeeded = 0;
    for (const file of files) {
      if (closed) break;
      status.textContent = `Processing ${file.name}…`;
      const row = element('li');
      let image;
      try {
        image = await createImageBitmap(file);
        const scale = Math.min(1, bound / Math.max(image.width, image.height));
        const canvas = element('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext('2d', { alpha: mime !== 'image/jpeg' });
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, 0.88));
        if (!blob) throw new Error('Encode failed');
        if (closed) break;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const extension = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[blob.type] || 'png';
        const link = element('a', `Download ${file.name} · ${canvas.width} × ${canvas.height}`);
        link.href = url;
        link.download = file.name.replace(/\.[^.]+$/, '') + '-resized.' + extension;
        row.append(link);
        succeeded++;
      } catch {
        row.textContent = `Could not resize ${file.name}. Try a browser-supported image.`;
      } finally {
        image?.close();
      }
      if (!closed) results.append(row);
    }
    if (!closed) {
      status.textContent = `${succeeded} of ${files.length} images ready`;
      submit.disabled = false;
    }
  });
  content.append(form, status, results);
  return () => { closed = true; clear(); };
}

function printable(content, item) {
  const paper = element('div', '', 'print-paper');
  paper.append(element('h3', item.title));
  if (item.local === 'weeklyPlan') {
    const days = element('div', '', 'print-week');
    for (const label of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Notes']) {
      days.append(element('div', label));
    }
    paper.append(days);
  } else {
    paper.append(element('div', '', 'print-dots'));
  }
  content.append(button('Print or save as PDF', () => window.print(), 'button primary'), paper);
}

export const tools = { jsonWorkbench, contrastChecker, cleanList, imageResizer, weeklyPlan: printable, dotPaper: printable };
