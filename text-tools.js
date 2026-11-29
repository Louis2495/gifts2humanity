import { element } from './ui.js';
import { field, select, textBox, outputBox, toolForm, numberInput } from './tool-ui.js';

function textTool(content, options, actionLabel, transform) {
  const input = textBox();
  const mode = select(options);
  toolForm(content, [field('Input text', input), field('Operation', mode)], actionLabel, () => {
    try {
      const result = transform(input.value, mode.value);
      show(result, result ? 'Done.' : 'The result is empty.');
    } catch (error) {
      show('', error.message);
    }
  });
  const show = outputBox(content, 'Result');
}

function caseConverter(content) {
  const modes = { lower: 'lowercase', upper: 'UPPERCASE', title: 'Capitalize Every Word', sentence: 'Sentence case', slug: 'web-friendly-slug' };
  textTool(content, modes, 'Convert text', (text, mode) => {
    if (mode === 'lower') return text.toLowerCase();
    if (mode === 'upper') return text.toUpperCase();
    if (mode === 'slug') return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    if (mode === 'sentence') {
      const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text.toLowerCase());
      return Array.from(sentences, ({ segment }) => segment.replace(/\p{L}/u, letter => letter.toUpperCase())).join('');
    }
    const words = new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text.toLowerCase());
    return Array.from(words, ({ segment, isWordLike }) => isWordLike ? segment.replace(/\p{L}/u, letter => letter.toUpperCase()) : segment).join('');
  });
}

function whitespaceCleaner(content) {
  const modes = { trim: 'Trim each line', blank: 'Remove blank lines', spaces: 'Collapse spaces and tabs per line', reflow: 'Join all lines into one paragraph' };
  textTool(content, modes, 'Clean whitespace', (text, mode) => {
    if (mode === 'reflow') return text.trim().replace(/\s+/gu, ' ');
    const lines = text.split('\n');
    if (mode === 'blank') return lines.filter(line => line.trim()).join('\n');
    if (mode === 'spaces') return lines.map(line => line.trim().replace(/[ \t]+/g, ' ')).join('\n');
    return lines.map(line => line.trim()).join('\n');
  });
}

function listCompare(content) {
  const first = textBox(4);
  const second = textBox(4);
  const mode = select({ common: 'In both lists', onlyA: 'Only in list A', onlyB: 'Only in list B', combine: 'Combine both lists' });
  toolForm(content, [field('List A', first), field('List B', second), field('Show', mode)], 'Compare lists', () => {
    const list = input => new Set(input.value.split('\n').map(line => line.trim()).filter(Boolean));
    const a = list(first);
    const b = list(second);
    const result = {
      common: () => [...a].filter(line => b.has(line)),
      onlyA: () => [...a].filter(line => !b.has(line)),
      onlyB: () => [...b].filter(line => !a.has(line)),
      combine: () => [...new Set([...a, ...b])],
    }[mode.value]();
    show(result.join('\n'), `${result.length} ${result.length === 1 ? 'line' : 'lines'}`);
  });
  const show = outputBox(content, 'Matching lines');
}

function lineNumberer(content) {
  const input = textBox();
  const first = numberInput(1, { min: 0, max: Number.MAX_SAFE_INTEGER, step: 1 });
  const style = select({ period: '1. Text', brackets: '[1] Text', tab: '1 followed by a tab' });
  toolForm(content, [field('Input text', input), field('First line number', first), field('Number style', style)], 'Add line numbers', () => {
    if (!input.value) return show('', 'Enter text to number.');
    const start = BigInt(first.valueAsNumber);
    const lines = input.value.split('\n');
    const output = lines.map((line, i) => {
      const n = start + BigInt(i);
      const prefix = { period: `${n}. `, brackets: `[${n}] `, tab: n + '\t' }[style.value];
      return prefix + line;
    });
    show(output.join('\n'), `${lines.length} lines numbered.`);
  });
  const show = outputBox(content, 'Numbered text');
}

function urlCodec(content) {
  textTool(content, { encode: 'Encode a URL component', decode: 'Decode a URL component', form: 'Decode a form value (+ means space)' }, 'Convert text', (text, mode) => {
    if (mode === 'encode') return encodeURIComponent(text);
    try {
      return decodeURIComponent(mode === 'form' ? text.replaceAll('+', ' ') : text);
    } catch {
      throw new Error('Invalid percent sequence or invalid UTF-8.');
    }
  });
}

function base64(content) {
  textTool(content, { encode: 'Text to Base64', decode: 'Base64 to text', web: 'Text to Base64URL' }, 'Convert text', (text, mode) => {
    if (mode === 'decode') {
      try {
        const normalized = text.replaceAll('-', '+').replaceAll('_', '/');
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(atob(normalized), char => char.charCodeAt(0)));
      } catch {
        throw new Error('Enter Base64 or Base64URL containing valid UTF-8 text.');
      }
    }
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let start = 0; start < bytes.length; start += 8192) {
      binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
    }
    const encoded = btoa(binary);
    return mode === 'web' ? encoded.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') : encoded;
  });
}

function parseTable(text, delimiter) {
  if (!text) return [];
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let closed = false;
  function addCell() {
    row.push(value);
    value = '';
    closed = false;
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
      continue;
    }
    if (char === delimiter) addCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      addCell();
      rows.push(row);
      row = [];
    } else if (char === '"' && !value && !closed) quoted = true;
    else if (closed || char === '"') throw new Error(`Unexpected character in row ${rows.length + 1}.`);
    else value += char;
  }
  if (quoted) throw new Error(`Unclosed quote in row ${rows.length + 1}.`);
  if (row.length || value || closed) {
    addCell();
    rows.push(row);
  }
  return rows;
}

function tableConverter(content) {
  const input = textBox(6, 'Name,Description');
  const from = select({ ',': 'Comma (CSV)', '\t': 'Tab (TSV)', ';': 'Semicolon' });
  const to = select({ '\t': 'Tab (TSV)', ',': 'Comma (CSV)', ';': 'Semicolon', json: 'JSON array of rows' });
  const grid = element('div', '', 'tool-fields');
  grid.append(field('Input separator', from), field('Output format', to));
  toolForm(content, [field('Table text', input), grid], 'Convert table', () => {
    try {
      const rows = parseTable(input.value, from.value);
      const delimiter = to.value;
      const encode = value => value.includes(delimiter) || /["\n\r]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
      const result = delimiter === 'json' ? JSON.stringify(rows, null, 2)
        : rows.map(row => row.map(encode).join(delimiter)).join('\n') + (rows.length ? '\n' : '');
      show(result, `${rows.length} ${rows.length === 1 ? 'row' : 'rows'} converted.`);
    } catch (error) {
      show('', error.message);
    }
  });
  const show = outputBox(content, 'Converted table');
}

export const textTools = { caseConverter, whitespaceCleaner, listCompare, lineNumberer, urlCodec, base64, tableConverter };
