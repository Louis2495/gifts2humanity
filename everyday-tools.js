import { button, element, statusLine } from './ui.js';
import { downloadFile, field, numberInput, outputBox, select, textBox, toolForm } from './tool-ui.js';

const noteKey = 'gifts2humanity-notes';
function notes(content) {
  const area = textBox(12, 'Start writing…');
  const status = statusLine();
  try { area.value = localStorage.getItem(noteKey) || ''; }
  catch { status.textContent = 'Browser storage is unavailable. Download the note before closing.'; }
  area.addEventListener('input', () => {
    try {
      if (area.value) localStorage.setItem(noteKey, area.value);
      else localStorage.removeItem(noteKey);
      status.textContent = 'Saved in this browser.';
    } catch {
      status.textContent = 'Browser storage is unavailable. Download the note before closing.';
    }
  });
  content.append(field('Your note', area), button('Download text', () => {
    downloadFile(new Blob([area.value], { type: 'text/plain;charset=utf-8' }), 'notes.txt');
  }), status);
}

const taskKey = 'gifts2humanity-tasks';
function checklist(content) {
  const list = element('ul', '', 'task-list');
  const input = element('input');
  input.type = 'text';
  input.required = true;
  const status = statusLine();
  let tasks = [];
  let storageWorks = true;
  try {
    const saved = JSON.parse(localStorage.getItem(taskKey) || '[]');
    if (Array.isArray(saved)) tasks = saved.filter(task => task && typeof task.text === 'string' && typeof task.done === 'boolean');
  } catch {
    storageWorks = false;
  }
  function save() {
    try {
      localStorage.setItem(taskKey, JSON.stringify(tasks));
      storageWorks = true;
    } catch {
      storageWorks = false;
    }
  }
  function updateCount() {
    const done = tasks.filter(task => task.done).length;
    status.textContent = `${done} of ${tasks.length} complete${storageWorks ? '' : ' · Browser storage unavailable'}`;
  }
  function render() {
    const rows = tasks.map(task => {
      const row = element('li');
      const label = element('label');
      const check = element('input');
      check.type = 'checkbox';
      check.checked = task.done;
      check.addEventListener('change', () => {
        task.done = check.checked;
        row.classList.toggle('task-done', task.done);
        save();
        updateCount();
      });
      label.append(check, element('span', task.text));
      const remove = button('Remove', () => {
        const index = tasks.indexOf(task);
        tasks.splice(index, 1);
        row.remove();
        save();
        updateCount();
        (list.children[Math.min(index, tasks.length - 1)]?.querySelector('button') || input).focus();
      });
      remove.setAttribute('aria-label', 'Remove ' + task.text);
      row.classList.toggle('task-done', task.done);
      row.append(label, remove);
      return row;
    });
    list.replaceChildren(...rows);
    updateCount();
  }
  toolForm(content, [field('New task', input)], 'Add task', () => {
    const text = input.value.trim();
    if (!text) return;
    tasks.push({ text, done: false });
    input.value = '';
    save();
    render();
    input.focus();
  });
  content.append(list, status);
  render();
}

function loanCalculator(content) {
  const principal = numberInput(25000, { min: '.01', step: '.01' });
  const interest = numberInput(6.5, { min: 0 });
  const term = numberInput(60, { min: 1, step: 1 });
  const fields = element('div', '', 'tool-fields');
  fields.append(field('Amount borrowed', principal), field('Annual interest rate (%)', interest), field('Months', term));
  toolForm(content, [fields], 'Calculate payment', () => {
    const amount = principal.valueAsNumber;
    const rate = interest.valueAsNumber / 1200;
    const months = term.valueAsNumber;
    const payment = rate === 0 ? amount / months : amount * rate / -Math.expm1(-months * Math.log1p(rate));
    const repayment = payment * months;
    if (!Number.isFinite(repayment)) return show('', 'Payment is outside the supported number range.');
    const format = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    show(`Monthly payment: ${format.format(payment)}\nTotal repaid: ${format.format(repayment)}\nTotal interest: ${format.format(Math.max(0, repayment - amount))}`);
  });
  const show = outputBox(content, 'Estimated payments', 3);
}

function gradient(content) {
  const colors = ['#265647', '#f1b679'].map(value => {
    const input = element('input');
    input.type = 'color';
    input.value = value;
    return input;
  });
  const angle = element('input');
  angle.type = 'range';
  angle.min = 0;
  angle.max = 360;
  angle.value = 115;
  const mode = select({ linear: 'Linear', radial: 'Radial' });
  const preview = element('div', '', 'gradient-preview');
  preview.setAttribute('aria-hidden', 'true');
  const degrees = element('span');
  const angleField = field('Angle', angle);
  angleField.append(degrees);
  const row = element('div', '', 'tool-fields');
  row.append(field('First color', colors[0]), field('Second color', colors[1]), field('Gradient type', mode));
  content.append(row, angleField, preview);
  const show = outputBox(content, 'CSS', 2);
  function update() {
    const [start, end] = colors.map(color => color.value);
    const style = mode.value === 'linear' ? `linear-gradient(${angle.value}deg, ${start}, ${end})` : `radial-gradient(circle, ${start}, ${end})`;
    angleField.hidden = mode.value !== 'linear';
    degrees.textContent = `${angle.value}°`;
    preview.style.background = style;
    show(`background: ${style};`);
  }
  for (const control of [...colors, angle, mode]) control.addEventListener('input', update);
  update();
}

function qrCode(content) {
  const input = textBox(4, 'https://example.org/');
  input.required = true;
  const status = statusLine();
  const preview = element('canvas', '', 'qr-preview');
  preview.hidden = true;
  preview.setAttribute('role', 'img');
  preview.setAttribute('aria-label', 'Generated QR code');
  const save = button('Download PNG', () => preview.toBlob(blob => {
    if (blob) downloadFile(blob, 'qr-code.png');
  }));
  save.hidden = true;
  let generation = 0;
  toolForm(content, [field('URL or text', input)], 'Create QR code', async () => {
    const run = ++generation;
    const value = input.value;
    status.textContent = '';
    preview.hidden = save.hidden = true;
    if (!value.trim()) {
      status.textContent = 'Enter a URL or some text.';
      return;
    }
    try {
      const { default: createQr } = await import('./vendor/qrcode.mjs');
      if (run !== generation) return;
      createQr.stringToBytes = text => Array.from(new TextEncoder().encode(text));
      const qr = createQr(0, 'M');
      qr.addData(value, 'Byte');
      qr.make();
      const count = qr.getModuleCount();
      const scale = Math.max(4, Math.floor(560 / (count + 8)));
      const edge = (count + 8) * scale;
      preview.width = preview.height = edge;
      const ctx = preview.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, edge, edge);
      ctx.fillStyle = '#000';
      for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
          if (qr.isDark(row, col)) ctx.fillRect((col + 4) * scale, (row + 4) * scale, scale, scale);
        }
      }
      preview.hidden = save.hidden = false;
      status.textContent = 'QR code ready.';
    } catch (error) {
      if (run === generation) status.textContent = String(error).includes('overflow') ? 'This text is too long for a single QR code.' : 'Could not create the QR code.';
    }
  });
  content.append(preview, save, status);
  return () => { generation++; };
}

export const everydayTools = { notes, checklist, loanCalculator, gradient, qrCode };
