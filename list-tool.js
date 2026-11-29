import { button, element, shuffle } from './ui.js';
import { downloadFile, field, numberInput, outputBox, select, textBox, toolForm } from './tool-ui.js';

export function listTool(content) {
  const first = textBox(6);
  const second = textBox(5);
  const separator = select({ line: 'One item per line', ',': 'Comma', ';': 'Semicolon', '\t': 'Tab' });
  const custom = {
    trim: element('input'),
    blank: element('input'),
    deduplicate: element('input'),
    case: element('input'),
  };
  for (const input of Object.values(custom)) {
    input.type = 'checkbox';
    input.checked = true;
  }
  const order = select({ original: 'Keep original order', ascending: 'Sort A–Z', descending: 'Sort Z–A', reverse: 'Reverse order', shuffle: 'Shuffle' });
  const action = select({
    clean: 'Clean or reorder one list', overlap: 'Items in both lists', first: 'Only in list A',
    second: 'Only in list B', combined: 'Combine lists', exclusive: 'Items in either list but not both',
    sample: 'Pick random items',
  });
  const sampleSize = numberInput(1, { min: 1, max: Number.MAX_SAFE_INTEGER, step: 1 });
  const sizeField = field('Number of items to pick', sampleSize);
  const secondField = field('List B', second);
  const options = element('div', '', 'tool-fields');
  options.append(field('Trim item edges', custom.trim), field('Ignore empty items', custom.blank),
    field('Remove duplicates', custom.deduplicate), field('Match case', custom.case));
  const controls = element('div', '', 'tool-fields');
  controls.append(field('Operation', action), field('Item separator', separator), field('Output order', order));
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  let result = '';
  const save = button('Download text', () => downloadFile(new Blob([result], { type: 'text/plain;charset=utf-8' }), 'list.txt'));

  function configure() {
    const compare = !['clean', 'sample'].includes(action.value);
    secondField.hidden = !compare;
    sizeField.hidden = action.value !== 'sample';
    sampleSize.disabled = sizeField.hidden;
  }

  function run() {
    const delimiter = separator.value === 'line' ? '\n' : separator.value;
    const parse = value => (value ? value.split(delimiter) : [])
      .map(item => custom.trim.checked ? item.trim() : item)
      .filter(item => !custom.blank.checked || item.trim());
    const key = item => custom.case.checked ? item : item.toLowerCase();
    const a = parse(first.value);
    const b = parse(second.value);
    const inA = new Set(a.map(key));
    const inB = new Set(b.map(key));
    const unique = items => {
      const seen = new Set();
      return items.filter(item => {
        const id = key(item);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    };
    let items;
    switch (action.value) {
      case 'overlap': items = a.filter(item => inB.has(key(item))); break;
      case 'first': items = a.filter(item => !inB.has(key(item))); break;
      case 'second': items = b.filter(item => !inA.has(key(item))); break;
      case 'combined': items = [...a, ...b]; break;
      case 'exclusive': items = [...a.filter(item => !inB.has(key(item))), ...b.filter(item => !inA.has(key(item)))]; break;
      case 'sample':
        items = unique(a);
        if (sampleSize.valueAsNumber > items.length) {
          result = '';
          save.disabled = true;
          show('', `Only ${items.length} unique items are available.`);
          return;
        }
        items = shuffle(items).slice(0, sampleSize.valueAsNumber);
        break;
      default: items = a;
    }
    if (custom.deduplicate.checked) items = unique(items);
    if (order.value === 'ascending') items.sort(collator.compare);
    if (order.value === 'descending') items.sort((a, b) => collator.compare(b, a));
    if (order.value === 'reverse') items.reverse();
    if (order.value === 'shuffle') items = shuffle(items);
    result = items.join(delimiter);
    save.disabled = !result;
    show(result, `${items.length} ${items.length === 1 ? 'item' : 'items'} in result`);
  }

  toolForm(content, [controls, field('List A', first), secondField, sizeField, options], 'Process list', run);
  const show = outputBox(content, 'Result');
  save.disabled = true;
  content.append(save);
  action.addEventListener('change', configure);
  configure();
}
