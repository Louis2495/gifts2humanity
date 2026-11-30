import { button, element, statusLine } from './ui.js';
import { downloadFile, field, select } from './tool-ui.js';

const hex = value => value.toString(16).padStart(2, '0').toUpperCase();
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

export function colorFormats([r, g, b, a]) {
  const channels = [r, g, b].map(value => value / 255);
  const [R, G, B] = channels;
  const low = Math.min(...channels);
  const high = Math.max(...channels);
  const delta = high - low;
  const lightness = (low + high) / 2;
  const hue = delta ? ((high === R ? (G - B) / delta : high === G ? 2 + (B - R) / delta : 4 + (R - G) / delta) * 60 + 360) % 360 : 0;
  const hsl = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
  const hsv = high ? delta / high : 0;
  const key = 1 - high;
  const cmy = channels.map(value => high ? (high - value) / high : 0);
  const percent = value => Math.round(value * 1000) / 10 + '%';
  const solid = '#' + [r, g, b].map(hex).join('');
  return {
    HEX: solid,
    'HEX alpha': solid + hex(a),
    RGB: `rgb(${r}, ${g}, ${b})`,
    RGBA: `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(3))})`,
    HSL: `hsl(${Math.round(hue) % 360}, ${percent(hsl)}, ${percent(lightness)})`,
    HSV: `${Math.round(hue) % 360}°, ${percent(hsv)}, ${percent(high)}`,
    CMYK: [...cmy, key].map(percent).join(', '),
  };
}

function imageInput() {
  const input = element('input');
  input.type = 'file';
  input.accept = 'image/*';
  return input;
}
async function clipboard(value, status) {
  try {
    await navigator.clipboard.writeText(value);
    status.textContent = 'Copied ' + value;
  } catch {
    status.textContent = 'Clipboard access denied. Select the value to copy it manually.';
  }
}

export function screenshotColor(content) {
  const photo = imageInput();
  const area = select({ 1: 'Single pixel', 5: '5 × 5 average', 15: '15 × 15 average' });
  const controls = element('div', '', 'tool-fields');
  controls.append(field('Upload image', photo), field('Sample area', area));
  const frame = element('div', '', 'sample-frame');
  const canvas = element('canvas', '', 'sample-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Screenshot. Click a point or use the arrow keys to move the sample.');
  const cursor = element('span', '', 'sample-crosshair');
  cursor.setAttribute('aria-hidden', 'true');
  const surface = canvas.getContext('2d', { willReadFrequently: true });
  frame.append(canvas, cursor);
  frame.hidden = true;
  const output = element('section', '', 'sample-output');
  output.hidden = true;
  const swatch = element('span', '', 'sample-swatch');
  const values = element('dl', '', 'sample-values');
  const pos = element('p', '', 'description');
  const status = statusLine();
  const pasteBox = button('', pasteFromClipboard, 'sample-paste');
  pasteBox.append(element('strong', 'Paste screenshot here'), element('span', 'Ctrl+V or ⌘V · You can also drop an image here'));
  const pins = element('div', '', 'control-row');
  const exportButton = button('Export palette CSS', () => {
    const colors = [...saved.values()].map((color, i) => `  --sample-${i + 1}: ${color};`).join('\n');
    downloadFile(new Blob([`:root {\n${colors}\n}\n`], { type: 'text/css;charset=utf-8' }), 'palette.css');
  });
  const headers = element('div', '', 'sample-heading');
  const saved = new Map();
  let x = 0, y = 0, current, revision = 0;
  function showPins() {
    pins.replaceChildren(...[...saved].map(([key, value]) => {
      const remove = button(value + ' ×', () => { saved.delete(key); showPins(); }, 'button');
      remove.setAttribute('aria-label', 'Remove saved color ' + value);
      return remove;
    }));
    exportButton.disabled = !saved.size;
  }
  const pin = button('Save swatch', () => {
    const formats = colorFormats(current);
    const color = current[3] === 255 ? formats.HEX : formats['HEX alpha'];
    saved.set(color, color);
    showPins();
  });
  headers.append(swatch, pos, pin);
  output.append(headers, values, pins, exportButton);
  content.append(pasteBox, controls, status, frame, output);
  showPins();

  function sample() {
    if (frame.hidden) return;
    const radius = Math.floor(Number(area.value) / 2);
    const left = Math.max(0, x - radius);
    const top = Math.max(0, y - radius);
    const width = Math.min(canvas.width - 1, x + radius) - left + 1;
    const height = Math.min(canvas.height - 1, y + radius) - top + 1;
    const pixels = surface.getImageData(left, top, width, height).data;
    let r = 0, g = 0, b = 0, alpha = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const weight = pixels[i + 3];
      r += pixels[i] * weight;
      g += pixels[i + 1] * weight;
      b += pixels[i + 2] * weight;
      alpha += weight;
    }
    current = [r, g, b].map(value => alpha ? Math.round(value / alpha) : 0);
    current.push(Math.round(alpha / (width * height)));
    const formats = colorFormats(current);
    swatch.style.setProperty('--sample-color', formats.RGBA);
    cursor.style.left = (x + .5) / canvas.width * 100 + '%';
    cursor.style.top = (y + .5) / canvas.height * 100 + '%';
    pos.textContent = `Pixel ${x + 1}, ${y + 1} · ${width} × ${height} sample`;
    values.replaceChildren(...Object.entries(formats).flatMap(([key, value]) => {
      const row = element('dd');
      const copy = button('Copy', () => clipboard(value, status), 'color-copy');
      copy.setAttribute('aria-label', 'Copy ' + key);
      row.append(element('code', value), copy);
      return [element('dt', key), row];
    }));
  }

  async function load(file) {
    if (!file) return;
    const id = ++revision;
    status.textContent = 'Opening image…';
    let image;
    try {
      image = await createImageBitmap(file);
      if (id !== revision) return;
      canvas.width = image.width;
      canvas.height = image.height;
      surface.drawImage(image, 0, 0);
      x = Math.floor(canvas.width / 2);
      y = Math.floor(canvas.height / 2);
      frame.hidden = output.hidden = false;
      sample();
      status.textContent = `Image loaded · ${canvas.width} × ${canvas.height}`;
    } catch {
      if (id === revision) status.textContent = 'The browser could not read this image.';
    } finally {
      image?.close();
    }
  }
  photo.addEventListener('change', () => load(photo.files[0]));
  area.addEventListener('change', sample);
  canvas.addEventListener('click', event => {
    const rect = canvas.getBoundingClientRect();
    x = clamp(Math.floor((event.clientX - rect.left) / rect.width * canvas.width), 0, canvas.width - 1);
    y = clamp(Math.floor((event.clientY - rect.top) / rect.height * canvas.height), 0, canvas.height - 1);
    sample();
  });
  canvas.addEventListener('keydown', event => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const amount = event.shiftKey ? 10 : 1;
    x = clamp(x + amount * direction[0], 0, canvas.width - 1);
    y = clamp(y + amount * direction[1], 0, canvas.height - 1);
    sample();
  });
  async function pasteFromClipboard() {
    const start = revision;
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find(value => value.startsWith('image/'));
        if (!type) continue;
        const image = await item.getType(type);
        if (start === revision) load(image);
        return;
      }
      if (start === revision) status.textContent = 'Copy a screenshot first, then paste it here.';
    } catch {
      if (start === revision) status.textContent = 'Press Ctrl+V or ⌘V to paste, or choose an image file.';
    }
  }

  function paste(event) {
    const item = [...(event.clipboardData?.items || [])].find(item => item.type.startsWith('image/'));
    if (!item) return;
    event.preventDefault();
    load(item.getAsFile());
  }
  function dragover(event) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (pasteBox.contains(event.target)) pasteBox.classList.add('drag-over');
  }
  function drop(event) {
    pasteBox.classList.remove('drag-over');
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    load(event.dataTransfer.files[0]);
  }
  content.addEventListener('dragover', dragover);
  pasteBox.addEventListener('dragleave', event => {
    if (!pasteBox.contains(event.relatedTarget)) pasteBox.classList.remove('drag-over');
  });
  content.addEventListener('drop', drop);
  document.addEventListener('paste', paste);
  return () => {
    revision++;
    document.removeEventListener('paste', paste);
    content.removeEventListener('dragover', dragover);
    content.removeEventListener('drop', drop);
    canvas.width = canvas.height = 0;
  };
}

export function compareImages(content) {
  const inputs = [imageInput(), imageInput()];
  const mode = select({ swipe: 'Swipe comparison', blend: 'Opacity blend', diff: 'Pixel differences' });
  const split = element('input');
  split.type = 'range';
  split.value = 50;
  const threshold = element('input');
  threshold.type = 'range';
  threshold.min = '0';
  threshold.max = '255';
  threshold.value = '0';
  const settings = element('div', '', 'tool-fields');
  const rangeLabel = field('Swipe / blend amount', split);
  const thresholdLabel = field('Difference threshold', threshold);
  settings.append(field('Image A', inputs[0]), field('Image B', inputs[1]), field('View', mode), rangeLabel, thresholdLabel);
  const canvas = element('canvas', '', 'compare-canvas');
  canvas.setAttribute('aria-label', 'Comparison preview');
  const status = statusLine();
  let images = [null, null], revisions = [0, 0], differences;
  const scratch = document.createElement('canvas');
  const save = button('Download difference PNG', () => scratch.toBlob(blob => { if (blob) downloadFile(blob, 'image-difference.png'); }));
  content.append(settings, canvas, status, save);
  function makeDiff(a, b) {
    scratch.width = a.width;
    scratch.height = a.height;
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(a, 0, 0);
    const first = ctx.getImageData(0, 0, a.width, a.height).data;
    ctx.clearRect(0, 0, a.width, a.height);
    ctx.drawImage(b, 0, 0);
    const second = ctx.getImageData(0, 0, a.width, a.height).data;
    const deltas = new Uint8Array(a.width * a.height);
    for (let i = 0; i < deltas.length; i++) {
      const p = i * 4;
      deltas[i] = Math.max(
        Math.abs(first[p] - second[p]),
        Math.abs(first[p + 1] - second[p + 1]),
        Math.abs(first[p + 2] - second[p + 2]),
        Math.abs(first[p + 3] - second[p + 3]),
      );
    }
    return deltas;
  }
  function draw() {
    rangeLabel.hidden = mode.value === 'diff';
    thresholdLabel.hidden = mode.value !== 'diff';
    save.hidden = mode.value !== 'diff';
    save.disabled = true;
    const [a, b] = images;
    canvas.hidden = !a || !b;
    if (canvas.hidden) {
      status.textContent = 'Load both images to compare.';
      return;
    }
    if (mode.value === 'diff' && (a.width !== b.width || a.height !== b.height)) {
      canvas.hidden = true;
      status.textContent = 'Pixel comparisons require images with identical dimensions. Swipe and blend support any dimensions.';
      return;
    }
    const width = Math.max(a.width, b.width), height = Math.max(a.height, b.height);
    const scale = Math.min(1, 1400 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (mode.value === 'diff') {
      try {
        differences ??= makeDiff(a, b);
        const context = scratch.getContext('2d');
        const out = context.createImageData(a.width, a.height);
        const minimum = Number(threshold.value);
        let changed = 0;
        for (let i = 0; i < differences.length; i++) {
          const different = differences[i] > minimum;
          if (different) { out.data[i*4] = 252; out.data[i*4+1] = 99; out.data[i*4+2] = 146; changed++; }
          else { out.data[i*4] = 28; out.data[i*4+1] = 22; out.data[i*4+2] = 46; }
          out.data[i*4+3] = 255;
        }
        context.putImageData(out, 0, 0);
        ctx.drawImage(scratch, 0, 0, canvas.width, canvas.height);
        status.textContent = `${changed.toLocaleString()} / ${differences.length.toLocaleString()} changed pixels · ${(100*changed/differences.length).toFixed(2)}% · Threshold ${minimum}/255`;
        save.disabled = false;
      } catch {
        canvas.hidden = true;
        status.textContent = 'These images exceed the browser’s capacity for a full-resolution pixel comparison.';
      }
      return;
    }
    ctx.drawImage(a, 0, 0, a.width * scale, a.height * scale);
    const amount = Number(split.value) / 100;
    if (mode.value === 'blend') ctx.globalAlpha = amount;
    else {
      ctx.beginPath();
      ctx.rect(canvas.width * amount, 0, canvas.width, canvas.height);
      ctx.clip();
    }
    ctx.drawImage(b, 0, 0, b.width * scale, b.height * scale);
    status.textContent = `A: ${a.width} × ${a.height} · B: ${b.width} × ${b.height}`;
  }
  inputs.forEach((input, i) => input.addEventListener('change', async () => {
    const selected = input.files[0];
    if (!selected) return;
    const id = ++revisions[i];
    try {
      const image = await createImageBitmap(selected);
      if (id !== revisions[i]) return image.close();
      images[i]?.close();
      images[i] = image;
      differences = undefined;
      draw();
    } catch {
      if (id === revisions[i]) status.textContent = 'Unable to read this image.';
    }
  }));
  for (const input of [mode, split, threshold]) input.addEventListener('input', draw);
  draw();
  return () => {
    revisions = revisions.map(value => value + 1);
    images.forEach(image => image?.close());
    canvas.width = scratch.width = 0;
  };
}
