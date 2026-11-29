export function parseTable(text, delimiter) {
  text = text.replace(/^\uFEFF/, '');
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

export function delimitedText(rows, delimiter, protectFormulas = false) {
  const escape = value => {
    const safe = protectFormulas && (/^[\s]*[=+@-]/.test(value) || /^[\t\r]/.test(value)) ? "'" + value : value;
    return safe === '' || safe.includes(delimiter) || /["\r\n]/.test(safe)
      ? '"' + safe.replaceAll('"', '""') + '"' : safe;
  };
  return rows.map(row => row.map(escape).join(delimiter)).join('\r\n') + (rows.length ? '\r\n' : '');
}

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
function numericValue(text) {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i.exec(text.trim());
  if (!match) return undefined;
  const [, sign, whole = '', fraction, trailing, exponent = '0'] = match;
  const digits = whole + (fraction ?? trailing ?? '');
  const leading = digits.search(/[1-9]/);
  if (leading < 0) return { sign: 0 };
  return { sign: sign === '-' ? -1 : 1, magnitude: BigInt(whole.length - leading) + BigInt(exponent),
    digits: digits.slice(leading).replace(/0+$/, '') };
}

function compareNumbers(a, b) {
  const first = numericValue(a);
  const second = numericValue(b);
  if (!first || !second) return first ? -1 : second ? 1 : natural.compare(a, b);
  if (first.sign !== second.sign) return first.sign - second.sign;
  if (!first.sign) return 0;
  if (first.magnitude !== second.magnitude) return first.sign * (first.magnitude < second.magnitude ? -1 : 1);
  return first.digits === second.digits ? 0 : first.sign * (first.digits < second.digits ? -1 : 1);
}

export function tableView(rows, columns, options) {
  const { trim, filterColumn, filterMode, filterText, matchCase, sortColumn, descending, numeric, unique } = options;
  const needle = matchCase ? filterText : filterText.toLocaleLowerCase();
  let result = [];
  const seen = new Set();
  for (const row of rows) {
    const value = id => {
      const cell = row[id] ?? '';
      return trim ? cell.trim() : cell;
    };
    if (filterColumn !== '') {
      const raw = value(Number(filterColumn));
      const cell = matchCase ? raw : raw.toLocaleLowerCase();
      if (filterMode === 'blank' ? raw.trim() !== '' : filterMode === 'nonblank' ? raw.trim() === ''
        : filterMode === 'equal' ? cell !== needle : !cell.includes(needle)) continue;
    }
    const output = columns.map(column => value(column.id));
    if (unique) {
      const key = JSON.stringify(output);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push({ output, sort: sortColumn === '' ? '' : value(Number(sortColumn)) });
  }
  if (sortColumn !== '') {
    const compare = numeric ? compareNumbers : natural.compare;
    result.sort((a, b) => (descending ? -1 : 1) * compare(a.sort, b.sort));
  }
  return result.map(row => row.output);
}
