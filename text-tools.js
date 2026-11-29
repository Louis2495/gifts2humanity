import { button, element, statusLine } from './ui.js';
import { downloadFile, field, select, textBox, outputBox, toolForm, numberInput } from './tool-ui.js';

const caseModes = {
  lower: 'lowercase', upper: 'UPPERCASE', title: 'Capitalize Every Word', sentence: 'Sentence case', slug: 'web-friendly-slug',
};
const whitespaceModes = {
  trim: 'Trim each line', blank: 'Remove blank lines', spaces: 'Collapse spaces and tabs per line', reflow: 'Join lines into one paragraph',
};
const words = new Intl.Segmenter(undefined, { granularity: 'word' });
const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' });
function capitalize(text) {
  return text.replace(/\p{L}/u, letter => letter.toUpperCase());
}

function convertCase(text, mode) {
  if (mode === 'lower') return text.toLowerCase();
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'slug') return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const segments = (mode === 'sentence' ? sentences : words).segment(text.toLowerCase());
  return Array.from(segments, ({ segment, isWordLike }) => mode === 'sentence' || isWordLike ? capitalize(segment) : segment).join('');
}

function cleanWhitespace(text, mode) {
  if (mode === 'reflow') return text.trim().replace(/\s+/gu, ' ');
  const lines = text.split('\n');
  if (mode === 'blank') return lines.filter(line => line.trim()).join('\n');
  if (mode === 'spaces') return lines.map(line => line.trim().replace(/[ \t]+/g, ' ')).join('\n');
  return lines.map(line => line.trim()).join('\n');
}

function textWorkbench(content) {
  const input = textBox(7);
  const stats = statusLine();
  const mode = select({ case: 'Change case', whitespace: 'Clean whitespace', numbers: 'Add line numbers', replace: 'Find and replace' });
  const caseSelect = select(caseModes);
  const whitespaceSelect = select(whitespaceModes);
  const first = numberInput(1, { min: 0, max: Number.MAX_SAFE_INTEGER, step: 1 });
  const numbering = select({ period: '1. Text', brackets: '[1] Text', tab: '1 followed by a tab' });
  const find = element('input');
  const replacement = element('input');
  const numberingFields = element('div', '', 'tool-fields');
  numberingFields.append(field('First line number', first), field('Number style', numbering));
  const replacementFields = element('div', '', 'tool-fields');
  replacementFields.append(field('Find text', find), field('Replace with', replacement));
  const fields = { case: field('Case style', caseSelect), whitespace: field('Whitespace operation', whitespaceSelect),
    numbers: numberingFields, replace: replacementFields };
  let result;
  function configure() {
    for (const [name, wrapper] of Object.entries(fields)) wrapper.hidden = mode.value !== name;
    first.disabled = mode.value !== 'numbers';
  }
  function count() {
    const value = input.value;
    let wordCount = 0;
    for (const word of words.segment(value)) if (word.isWordLike) wordCount++;
    let sentenceCount = 0;
    for (const sentence of sentences.segment(value)) if (sentence.segment.trim()) sentenceCount++;
    stats.textContent = `${wordCount} words · ${[...value].length} characters · ${value ? value.split('\n').length : 0} lines · ${sentenceCount} sentences`;
  }
  function run() {
    const value = input.value;
    switch (mode.value) {
      case 'case': result = convertCase(value, caseSelect.value); break;
      case 'whitespace': result = cleanWhitespace(value, whitespaceSelect.value); break;
      case 'replace':
        if (!find.value) {
          result = undefined;
          apply.disabled = save.disabled = true;
          show('', 'Enter text to find.');
          return;
        }
        result = value.split(find.value).join(replacement.value);
        break;
      case 'numbers': {
        const start = BigInt(first.valueAsNumber);
        result = value ? value.split('\n').map((line, i) => {
          const n = start + BigInt(i);
          const prefix = { period: `${n}. `, brackets: `[${n}] `, tab: n + '\t' }[numbering.value];
          return prefix + line;
        }).join('\n') : '';
        break;
      }
    }
    apply.disabled = false;
    save.disabled = !result;
    show(result, result === value ? 'No changes.' : 'Done.');
  }
  content.append(field('Input text', input), stats);
  toolForm(content, [field('Operation', mode), ...Object.values(fields)], 'Process text', run);
  const show = outputBox(content, 'Result');
  const apply = button('Use result as input', () => {
    input.value = result;
    count();
    input.focus();
  });
  const save = button('Download text', () => downloadFile(new Blob([result], { type: 'text/plain;charset=utf-8' }), 'text.txt'));
  apply.disabled = save.disabled = true;
  content.append(apply, save);
  mode.addEventListener('change', configure);
  input.addEventListener('input', count);
  configure();
  count();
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

export const textTools = { textWorkbench, tableConverter };
