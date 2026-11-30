import { element, statusLine } from './ui.js';
import { field, select, toolForm } from './tool-ui.js';

const rates = {
  '23.976': [24, 24000, 1001, 0], '24': [24, 24, 1, 0], '25': [25, 25, 1, 0],
  '29.97n': [30, 30000, 1001, 0], '29.97d': [30, 30000, 1001, 2],
  '30': [30, 30, 1, 0], '48': [48, 48, 1, 0], '50': [50, 50, 1, 0],
  '59.94n': [60, 60000, 1001, 0], '59.94d': [60, 60000, 1001, 4], '60': [60, 60, 1, 0],
};

export function framesFromTimecode(value, rate) {
  const [fps, , , drop] = rates[rate];
  const text = value.trim();
  if (/^-?\d+$/.test(text)) {
    const frames = Number(text);
    if (Number.isSafeInteger(frames) && Math.abs(frames) <= 1000000000000) return frames;
    throw new Error('Enter a frame count of up to 1 trillion.');
  }
  const match = /^(-?)(\d{1,6}):([0-5]\d):([0-5]\d)([:;])(\d\d)$/.exec(text);
  if (!match) throw new Error('Enter a frame count or timecode in HH:MM:SS:FF format.');
  const [, sign, hours, minutes, seconds, delimiter, frame] = match;
  if (+frame >= fps) throw new Error(`The frame field must be below ${fps}.`);
  if (delimiter === ';' && !drop) throw new Error('Select a drop-frame rate for semicolon timecode.');
  if (drop && +seconds === 0 && +minutes % 10 !== 0 && +frame < drop) {
    throw new Error('That label is skipped in drop-frame timecode. Choose a later frame in this minute.');
  }
  const minuteCount = +hours * 60 + +minutes;
  const omitted = drop * (minuteCount - Math.floor(minuteCount / 10));
  return (sign ? -1 : 1) * ((minuteCount * 60 + +seconds) * fps + +frame - omitted);
}

export function timecodeFromFrames(frames, rate) {
  const [fps, , , drop] = rates[rate];
  let value = Math.abs(frames);
  if (drop) {
    const tenMinutes = fps * 600 - drop * 9;
    const minute = fps * 60 - drop;
    const remaining = value % tenMinutes;
    value += drop * (Math.floor(value / tenMinutes) * 9 + Math.max(0, Math.floor((remaining - drop) / minute)));
  }
  const parts = [Math.floor(value / (fps * 3600)), Math.floor(value / (fps * 60)) % 60, Math.floor(value / fps) % 60, value % fps];
  const [h, m, s, f] = parts.map(part => String(part).padStart(2, '0'));
  return (frames < 0 ? '-' : '') + `${h}:${m}:${s}${drop ? ';' : ':'}${f}`;
}

export function timecodeCalculator(content) {
  const rate = select({
    '23.976': '23.976 fps (24000/1001)', '24': '24 fps', '25': '25 fps',
    '29.97n': '29.97 fps non-drop', '29.97d': '29.97 fps drop-frame', '30': '30 fps',
    '48': '48 fps', '50': '50 fps', '59.94n': '59.94 fps non-drop',
    '59.94d': '59.94 fps drop-frame', '60': '60 fps',
  });
  rate.replaceChildren(...[...rate.options].sort((a, b) => parseFloat(a.value) - parseFloat(b.value) || b.value.localeCompare(a.value)));
  rate.value = '29.97d';
  const operation = select({ convert: 'Convert one value', duration: 'Duration (B minus A)', add: 'Add an offset (A plus B)' });
  const inputs = [element('input'), element('input')];
  inputs[0].value = '01:00:00;00';
  inputs[1].placeholder = '00:00:10;00 or 300';
  const secondary = field('Value B', inputs[1]);
  const fields = element('div', '', 'tool-fields');
  fields.append(field('Frame rate', rate), field('Operation', operation), field('Value A', inputs[0]), secondary);
  const output = element('dl', '', 'sample-values');
  const status = statusLine();
  function sync() { secondary.hidden = operation.value === 'convert'; }
  operation.addEventListener('change', sync);
  toolForm(content, [fields], 'Calculate', () => {
    output.replaceChildren();
    status.textContent = '';
    try {
      const a = framesFromTimecode(inputs[0].value, rate.value);
      const b = operation.value === 'convert' ? 0 : framesFromTimecode(inputs[1].value, rate.value);
      const frames = operation.value === 'duration' ? b - a : a + b;
      const [, numerator, denominator] = rates[rate.value];
      const elapsed = frames * denominator / numerator;
      const values = { Timecode: timecodeFromFrames(frames, rate.value), Frames: String(frames), 'Elapsed seconds': elapsed.toFixed(6) };
      output.replaceChildren(...Object.entries(values).flatMap(([name, value]) => [
        element('dt', name), element('dd', value),
      ]));
      status.textContent = operation.value === 'duration' ? 'Duration excludes the end frame.' : '';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  content.append(output, status);
  sync();
}
