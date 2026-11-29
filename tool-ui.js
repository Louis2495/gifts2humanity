import { button, element, statusLine } from './ui.js';

let nextFieldId = 0;

export function field(label, input) {
  const wrapper = element('label', '', 'tool-field');
  const title = element('span', label);
  title.id = `tool-label-${++nextFieldId}`;
  input.setAttribute('aria-labelledby', title.id);
  wrapper.append(title, input);
  return wrapper;
}

export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function select(options) {
  const input = element('select');
  for (const [value, label] of Object.entries(options)) {
    const option = element('option', label);
    option.value = value;
    input.append(option);
  }
  return input;
}

export function textBox(rows = 6, placeholder = '') {
  const input = element('textarea');
  input.rows = rows;
  input.placeholder = placeholder;
  input.spellcheck = false;
  return input;
}

export function numberInput(value, { min, max, step = 'any' } = {}) {
  const input = element('input');
  input.type = 'number';
  input.value = value;
  input.step = step;
  if (min !== undefined) input.min = min;
  if (max !== undefined) input.max = max;
  input.required = true;
  return input;
}

export function outputBox(content, label, rows = 5) {
  const result = textBox(rows);
  result.readOnly = true;
  const status = statusLine();
  const copy = button('Copy result', async () => {
    if (!result.value) return;
    try {
      await navigator.clipboard.writeText(result.value);
      status.textContent = 'Copied.';
    } catch {
      result.focus();
      result.select();
      status.textContent = 'Result selected. Use your device’s copy command.';
    }
  });
  copy.disabled = true;
  content.append(field(label, result), copy, status);
  function show(value, message = '') {
    result.value = value;
    copy.disabled = !value;
    status.textContent = message;
  }
  return show;
}

export function toolForm(content, controls, label, action) {
  const form = element('form', '', 'tool-form');
  form.append(...controls, element('button', label, 'button primary'));
  form.addEventListener('submit', event => {
    event.preventDefault();
    action();
  });
  content.append(form);
  return form;
}
