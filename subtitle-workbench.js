import { button, element, statusLine } from './ui.js';
import { downloadFile, field, numberInput, select, textBox, toolForm } from './tool-ui.js';

export function parseCueTime(text) {
  const match = /^(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})$/.exec(text.trim());
  if (!match) return NaN;
  const [, h, m, s, ms] = match;
  if (Number(m) >= 60 || Number(s) >= 60) return NaN;
  const value = ((Number(h || 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms);
  return Number.isSafeInteger(value) ? value : NaN;
}

function timeLabel(value, web = true) {
  const hours = Math.floor(value / 3600000);
  const minutes = Math.floor(value / 60000) % 60;
  const seconds = Math.floor(value / 1000) % 60;
  return [hours, minutes, seconds].map(number => String(number).padStart(2, '0')).join(':')
    + (web ? '.' : ',') + String(value % 1000).padStart(3, '0');
}

export function parseSubtitles(text) {
  const blocks = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim().split(/(?:\n[\t ]*){2,}/);
  const web = /^WEBVTT(?:[\t ]|\n|$)/.test(blocks[0]);
  const skipped = [];
  const cues = [];
  for (let i = web ? 1 : 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (web && /^(NOTE|STYLE|REGION)(?:[\t ]|\n|$)/.test(block)) {
      skipped.push(block);
      continue;
    }
    const lines = block.split('\n');
    const first = lines[0].includes('-->') ? 0 : 1;
    const timing = /^\s*(\S+)\s+-->\s+(\S+)(?:\s+(.*))?$/.exec(lines[first] || '');
    if (!timing) throw new Error(`Missing or invalid timing in cue ${cues.length + 1}.`);
    const start = parseCueTime(timing[1]), end = parseCueTime(timing[2]);
    if (!(start >= 0 && end > start)) throw new Error(`Cue ${cues.length + 1} has an invalid start or end time.`);
    const id = first ? lines[0] : '';
    cues.push({ id, start, end, settings: timing[3] || '', text: lines.slice(first + 1).join('\n') });
  }
  if (!cues.length) throw new Error('No subtitle cues found.');
  return { cues, web, skipped };
}

export function subtitleWorkbench(content) {
  const upload = element('input');
  upload.type = 'file';
  upload.accept = '.srt,.vtt,text/vtt,text/plain';
  const source = textBox(5, '1\n00:00:12,500 --> 00:00:15,000\nExample subtitle');
  const status = statusLine();
  const panel = element('section', '', 'subtitle-panel');
  panel.hidden = true;
  const shift = numberInput(0, { min: -86400000, max: 86400000, step: 1 });
  const scale = numberInput(1, { min: .01, max: 100 });
  const transform = element('div', '', 'tool-fields');
  transform.append(field('Shift (milliseconds)', shift), field('Timing multiplier', scale));
  const format = select({ srt: 'SubRip (.srt)', vtt: 'WebVTT (.vtt)' });
  const filter = element('input');
  filter.type = 'search';
  const settings = element('div', '', 'tool-fields');
  settings.append(field('Find cue text', filter), field('Download format', format));
  const table = element('div', '', 'work-scroll');
  const pages = element('div', '', 'control-row');
  const pagerStatus = element('span', '', 'description');
  const previous = button('Previous cues', () => { page--; draw(); });
  const next = button('Next cues', () => { page++; draw(); });
  pages.append(previous, pagerStatus, next);
  let initial, entries, page = 0, operation = 0;
  const previousVersions = [];
  const maxRows = 25;
  function push() { previousVersions.push(entries.map(cue => ({ ...cue }))); }
  function diagnose() {
    const ordered = [...entries].sort((a, b) => a.start - b.start);
    let maximum = -1, overlap = 0, invalid = 0;
    for (const cue of ordered) {
      if (!Number.isSafeInteger(cue.start) || !Number.isSafeInteger(cue.end) || cue.start < 0 || cue.start >= cue.end) {
        invalid++;
        continue;
      }
      if (cue.start < maximum) overlap++;
      maximum = Math.max(maximum, cue.end);
    }
    status.textContent = `${entries.length} cues · ${overlap} overlaps${invalid ? ` · ${invalid} invalid timings` : ''}`;
    save.disabled = Boolean(invalid) || !entries.length;
    undo.disabled = !previousVersions.length;
  }
  function load(text) {
    initial = parseSubtitles(text);
    entries = initial.cues.map(cue => ({ ...cue }));
    previousVersions.length = 0;
    format.value = initial.web ? 'vtt' : 'srt';
    filter.value = '';
    page = 0;
    panel.hidden = false;
    draw();
  }
  function draw() {
    const needle = filter.value.trim().toLocaleLowerCase();
    const selected = entries.map((cue, i) => ({ cue, i })).filter(({ cue }) => cue.text.toLocaleLowerCase().includes(needle));
    const offset = page * maxRows;
    const rows = selected.slice(offset, offset + maxRows);
    const grid = element('table', '', 'work-table subtitle-table');
    const heading = grid.createTHead().insertRow();
    for (const name of ['Cue', 'Start', 'End', 'Subtitle']) {
      const th = element('th', name);
      th.scope = 'col';
      heading.append(th);
    }
    const body = grid.createTBody();
    for (const { cue, i } of rows) {
      const row = body.insertRow();
      row.insertCell().textContent = i + 1;
      for (const key of ['start', 'end']) {
        const input = element('input');
        input.value = Number.isFinite(cue[key]) ? timeLabel(cue[key]) : '';
        input.placeholder = '00:00:00.000';
        input.setAttribute('aria-label', key + ' time for cue ' + (i + 1));
        input.addEventListener('change', () => {
          push();
          cue[key] = parseCueTime(input.value);
          diagnose();
        });
        row.insertCell().append(input);
      }
      const edit = textBox(2);
      edit.value = cue.text;
      edit.setAttribute('aria-label', 'Text for cue ' + (i + 1));
      edit.addEventListener('change', () => {
        push();
        cue.text = edit.value.replace(/\r\n?/g, '\n').replace(/\n[\t ]*\n/g, '\n');
        diagnose();
      });
      row.insertCell().append(edit);
    }
    table.replaceChildren(grid);
    previous.disabled = !page;
    next.disabled = offset + rows.length >= selected.length;
    pagerStatus.textContent = selected.length ? `${offset + 1}–${offset + rows.length} of ${selected.length}` : 'No matching cues';
    diagnose();
  }
  const undo = button('Undo', () => {
    entries = previousVersions.pop();
    page = 0;
    draw();
  });
  const reset = button('Restore imported cues', () => {
    push();
    entries = initial.cues.map(cue => ({ ...cue }));
    page = 0;
    draw();
  });
  const save = button('Download subtitles', () => {
    const web = format.value === 'vtt';
    const cues = entries.map((cue, i) => {
      const id = web ? cue.id : String(i + 1);
      const timings = `${timeLabel(cue.start, web)} --> ${timeLabel(cue.end, web)}${web && cue.settings ? ' ' + cue.settings : ''}`;
      return [id, timings, cue.text].filter((value, index) => index !== 0 || value).join('\n');
    });
    const text = (web ? ['WEBVTT', ...initial.skipped, ...cues] : cues).join('\n\n') + '\n';
    downloadFile(new Blob([text], { type: web ? 'text/vtt;charset=utf-8' : 'application/x-subrip' }), 'captions.' + format.value);
  }, 'button primary');
  toolForm(content, [field('Open SRT or VTT', upload), field('Paste subtitles', source)], 'Load subtitles', async () => {
    const job = ++operation;
    try {
      const file = upload.files[0];
      const text = file ? await file.text() : source.value;
      if (job !== operation) return;
      load(text);
      if (file) {
        upload.value = '';
        source.value = text;
      }
    } catch (error) {
      if (job === operation) status.textContent = error.message;
    }
  });
  toolForm(panel, [transform], 'Apply timing changes', () => {
    if (entries.some(cue => !Number.isFinite(cue.start) || !Number.isFinite(cue.end))) {
      status.textContent = 'Correct invalid timings before applying a global change.';
      return;
    }
    push();
    const adjust = time => Math.max(0, Math.round(time * scale.valueAsNumber + shift.valueAsNumber));
    const count = entries.length;
    const updated = entries.map(cue => ({ ...cue, start: adjust(cue.start), end: adjust(cue.end) }));
    entries = updated.filter(cue => cue.start !== 0 || cue.end !== 0);
    page = 0;
    draw();
    if (entries.length < count) status.textContent += ` · Removed ${count - entries.length} cues ending at or before 00:00`;
  });
  filter.addEventListener('input', () => { page = 0; draw(); });
  upload.addEventListener('change', () => { operation++; });
  panel.append(settings, table, pages, save, undo, reset);
  content.append(status, panel);
  return () => { operation++; };
}
