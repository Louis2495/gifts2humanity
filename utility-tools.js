import { element, statusLine } from './ui.js';
import { downloadFile, field, numberInput, outputBox, select, textBox, toolForm } from './tool-ui.js';

function randomIndex(size) {
  const range = 2 ** 32;
  const cutoff = range - range % size;
  const sample = new Uint32Array(1);
  do { crypto.getRandomValues(sample); } while (sample[0] >= cutoff);
  return sample[0] % size;
}

function passwordGenerator(content) {
  const groups = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '0123456789', '!@#$%^&*()-_=+?'];
  const length = numberInput(20, { min: 8, max: 1024, step: 1 });
  const checks = groups.map(() => {
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = true;
    return checkbox;
  });
  const choices = element('div', '', 'tool-fields');
  choices.append(...['Lowercase letters', 'Uppercase letters', 'Digits', 'Symbols'].map((label, i) => field(label, checks[i])));
  toolForm(content, [field('Password length', length), choices], 'Generate password', () => {
    const active = groups.filter((_, i) => checks[i].checked);
    if (!active.length) return show('', 'Select at least one character group.');
    const alphabet = active.join('');
    let password;
    do {
      password = Array.from({ length: length.valueAsNumber }, () => alphabet[randomIndex(alphabet.length)]).join('');
    } while (active.some(group => ![...password].some(char => group.includes(char))));
    show(password, 'Generated on this device.');
  });
  const show = outputBox(content, 'Generated password', 2);
}

function randomPicker(content) {
  const input = textBox(6, 'One choice per line');
  toolForm(content, [field('Choices', input)], 'Pick a choice', () => {
    const choices = [...new Set(input.value.split('\n').map(line => line.trim()).filter(Boolean))];
    if (!choices.length) return show('', 'Enter at least one choice.');
    show(choices[randomIndex(choices.length)], `Picked from ${choices.length} unique ${choices.length === 1 ? 'choice' : 'choices'}.`);
  });
  const show = outputBox(content, 'Picked choice', 2);
}

function urlBuilder(content) {
  const input = element('input');
  input.type = 'url';
  input.required = true;
  input.placeholder = 'https://example.org/';
  const params = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].map(key => {
    const value = element('input');
    value.name = key;
    return value;
  });
  const row = element('div', '', 'tool-fields');
  row.append(...params.map((value, i) => field(['Source', 'Medium', 'Campaign', 'Content (optional)', 'Term (optional)'][i], value)));
  toolForm(content, [field('Destination URL', input), row], 'Build link', () => {
    const url = new URL(input.value);
    if (!['http:', 'https:'].includes(url.protocol)) return show('', 'Enter an HTTP or HTTPS link.');
    for (const param of params) {
      if (param.value.trim()) url.searchParams.set(param.name, param.value.trim());
    }
    show(url.href);
  });
  const show = outputBox(content, 'Campaign link', 3);
}

function fileChecksum(content) {
  const input = element('input');
  input.type = 'file';
  input.required = true;
  const algorithm = select({ 'SHA-256': 'SHA-256', 'SHA-384': 'SHA-384', 'SHA-512': 'SHA-512' });
  const expected = element('input');
  expected.spellcheck = false;
  let job = 0;
  toolForm(content, [field('File', input), field('Algorithm', algorithm), field('Expected checksum (optional)', expected)], 'Calculate checksum', async () => {
    const id = ++job;
    const mode = algorithm.value;
    const check = expected.value.trim().toLowerCase();
    const file = input.files[0];
    show('', 'Reading file…');
    try {
      const hash = await crypto.subtle.digest(mode, await file.arrayBuffer());
      if (id !== job) return;
      const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      const message = !check ? mode : !/^[0-9a-f]+$/.test(check) || check.length !== digest.length
        ? 'Expected checksum has the wrong length or format.' : check === digest ? 'Checksums match.' : 'Checksums do not match.';
      show(digest, message);
    } catch {
      if (id === job) show('', 'The browser could not read or hash this file.');
    }
  });
  const show = outputBox(content, 'File checksum', 3);
  return () => { job++; };
}

function colorConverter(content) {
  const input = element('input');
  input.value = '#27614c';
  input.spellcheck = false;
  const preview = element('div', '', 'color-preview');
  preview.setAttribute('aria-hidden', 'true');
  toolForm(content, [field('Hex color (#RGB or #RRGGBB)', input), preview], 'Convert color', () => {
    let hex = input.value.trim().replace(/^#/, '').toLowerCase();
    if (!/^(?:[\da-f]{3}|[\da-f]{6})$/.test(hex)) {
      preview.style.background = '';
      return show('', 'Enter three or six hexadecimal digits.');
    }
    if (hex.length === 3) hex = Array.from(hex, digit => digit.repeat(2)).join('');
    const rgb = hex.match(/../g).map(pair => parseInt(pair, 16));
    const [r, g, b] = rgb.map(value => value / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const diff = max - min;
    const light = (max + min) / 2;
    const saturation = diff ? diff / (1 - Math.abs(2 * light - 1)) : 0;
    const hue = !diff ? 0 : max === r ? ((g - b) / diff + 6) % 6
      : max === g ? (b - r) / diff + 2 : (r - g) / diff + 4;
    const rounded = n => Number(n.toFixed(2));
    preview.style.background = '#' + hex;
    show(`#${hex}\nrgb(${rgb.join(', ')})\nhsl(${rounded(hue * 60)}, ${rounded(saturation * 100)}%, ${rounded(light * 100)}%)`);
  });
  const show = outputBox(content, 'Color values', 3);
  preview.style.background = input.value;
}

function encodeWav(audio, from, to) {
  const channels = Array.from({ length: audio.numberOfChannels }, (_, channel) => audio.getChannelData(channel));
  const frames = to - from;
  const stride = channels.length * 2;
  const size = frames * stride;
  if (size > 0xffffffff - 36) throw new Error('This segment exceeds the WAV format’s maximum size.');
  const buffer = new ArrayBuffer(44 + size);
  const view = new DataView(buffer);
  function label(offset, text) {
    [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  }
  label(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  label(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * stride, true);
  view.setUint16(32, stride, true);
  view.setUint16(34, 16, true);
  label(36, 'data');
  view.setUint32(40, size, true);
  let offset = 44;
  for (let frame = from; frame < to; frame++) {
    for (const data of channels) {
      const value = Math.max(-1, Math.min(1, data[frame]));
      view.setInt16(offset, Math.round(value * (value < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function audioTrimmer(content) {
  const input = element('input');
  input.type = 'file';
  input.accept = 'audio/*';
  const start = numberInput(0, { min: 0 });
  const end = numberInput('', { min: 0 });
  const status = statusLine();
  const times = element('div', '', 'tool-fields');
  times.append(field('Start time (seconds)', start), field('End time (seconds)', end));
  let audio, fileName, job = 0;
  content.append(field('Audio file', input), status);
  const form = toolForm(content, [times], 'Download trimmed WAV', () => {
    if (!audio) return;
    const first = Math.round(start.valueAsNumber * audio.sampleRate);
    const last = Math.round(end.valueAsNumber * audio.sampleRate);
    if (first >= last || last > audio.length) {
      status.textContent = 'Choose an end time after the start and within the clip.';
      return;
    }
    try {
      downloadFile(encodeWav(audio, first, last), fileName + '-trimmed.wav');
      status.textContent = 'Trimmed WAV ready.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  form.hidden = true;
  input.addEventListener('change', async () => {
    const id = ++job;
    const file = input.files[0];
    audio = undefined;
    form.hidden = true;
    status.textContent = file ? 'Decoding audio…' : '';
    if (!file) return;
    try {
      const bytes = await file.arrayBuffer();
      if (id !== job) return;
      const context = new OfflineAudioContext(1, 1, 44100);
      const decoded = await context.decodeAudioData(bytes);
      if (id !== job) return;
      audio = decoded;
      fileName = file.name.replace(/\.[^.]+$/, '');
      start.value = 0;
      start.max = end.max = audio.duration;
      end.value = audio.duration;
      status.textContent = `Duration: ${audio.duration.toFixed(3)} seconds.`;
      form.hidden = false;
    } catch {
      if (id === job) status.textContent = 'This browser could not decode that audio file.';
    }
  });
  return () => { job++; };
}

export const utilityTools = { passwordGenerator, randomPicker, urlBuilder, fileChecksum, colorConverter, audioTrimmer };
