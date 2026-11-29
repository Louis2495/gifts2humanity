import { button, element, statusLine } from './ui.js';
import { downloadFile, field, numberInput, select, toolForm } from './tool-ui.js';

const formatters = new Map();
function formatter(zone, style) {
  const key = zone + ':' + style;
  if (!formatters.has(key)) {
    const options = {
      parts: { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' },
      date: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
      hour: { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' },
      offset: { timeZoneName: 'shortOffset' },
    }[style];
    formatters.set(key, new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options }));
  }
  return formatters.get(key);
}

function localParts(time, zone) {
  const parts = Object.fromEntries(formatter(zone, 'parts').formatToParts(time).map(({ type, value }) => [type, value]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

export function localInstants(value, zone) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return [];
  const expected = value.length === 16 ? value + ':00' : value;
  const wall = Date.parse(expected + 'Z');
  if (!Number.isFinite(wall)) return [];
  const offsets = new Set();
  for (let delta = -48; delta <= 48; delta += 6) {
    const sample = wall + delta * 3600000;
    offsets.add(Date.parse(localParts(sample, zone) + 'Z') - sample);
  }
  return [...new Set([...offsets].map(offset => wall - offset)
    .filter(time => Number.isFinite(time) && localParts(time, zone) === expected))].sort((a, b) => a - b);
}

const zoneLabel = zone => zone.replaceAll('_', ' ').replaceAll('/', ' / ');
const showTime = (time, zone) => formatter(zone, 'hour').format(time);
const showDate = (time, zone) => formatter(zone, 'date').format(time);
const showOffset = (time, zone) => formatter(zone, 'offset').formatToParts(time).find(part => part.type === 'timeZoneName').value;

function calendarText(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
}

function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  const segments = [];
  let current = '';
  let length = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (length + bytes > 75) {
      segments.push(current);
      current = ' ';
      length = 1;
    }
    current += character;
    length += bytes;
  }
  segments.push(current);
  return segments.join('\r\n');
}

function toCalendar(start, minutes, title) {
  const utc = time => new Date(time).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gifts2Humanity//World Clock//EN', 'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@gifts2humanity', 'DTSTAMP:' + utc(Date.now()),
    'DTSTART:' + utc(start), 'DTEND:' + utc(start + minutes * 60000),
    'SUMMARY:' + calendarText(title || 'Meeting'), 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldCalendarLine).join('\r\n');
}

export function worldClock(content) {
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const common = ['UTC', local, 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
  const zones = [...new Set([...common, ...(Intl.supportedValuesOf?.('timeZone') || [])])].sort();
  const storage = 'gifts-world-clock-zones';
  let watched = [...new Set([local, 'UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo'])];
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || 'null');
    if (Array.isArray(saved)) watched = [...new Set(saved.filter(zone => zones.includes(zone)))];
  } catch { /* Storage unavailable. */ }
  const mode = select({ live: 'Live clocks', meeting: 'Meeting planner' });
  const find = element('input');
  find.type = 'search';
  find.setAttribute('list', 'gifts-world-zones');
  find.placeholder = 'e.g. Tokyo or Europe/London';
  const hints = element('datalist');
  hints.id = 'gifts-world-zones';
  for (const zone of zones) {
    const option = element('option');
    option.value = zone;
    option.label = zoneLabel(zone);
    hints.append(option);
  }
  const addStatus = statusLine();
  const cityInput = field('Add a time zone', find);
  content.append(field('View', mode));
  toolForm(content, [cityInput, hints], 'Add clock', () => {
    const match = find.value.trim().toLowerCase().replaceAll('_', ' ');
    if (!match) return;
    const exact = zones.find(zone => zone.toLowerCase().replaceAll('_', ' ') === match);
    const partial = zones.filter(zone => zoneLabel(zone).toLowerCase().includes(match));
    const zone = exact || (partial.length === 1 ? partial[0] : undefined);
    if (!zone) {
      addStatus.textContent = partial.length ? 'More than one zone matches. Choose a full time-zone name.' : 'No time zone matches that search.';
      return;
    }
    if (watched.includes(zone)) {
      addStatus.textContent = 'That clock is already on your board.';
      return;
    }
    watched.push(zone);
    find.value = '';
    addStatus.textContent = `Added ${zoneLabel(zone)}.`;
    saveBoard();
  });
  const planner = element('section', '', 'meeting-settings');
  const date = element('input');
  date.type = 'datetime-local';
  date.value = localParts(Date.now(), local).slice(0,16);
  const source = select(Object.fromEntries(zones.map(zone => [zone, zoneLabel(zone)])));
  source.value = local;
  const ambiguity = select({});
  const ambiguityField = field('Repeated local time', ambiguity);
  const compare = element('div', '', 'tool-fields');
  compare.append(field('Date and time', date), field('From time zone', source), ambiguityField);
  const feedback = statusLine();
  const clocks = element('div', '', 'world-clock-grid');
  const title = element('input');
  title.placeholder = 'Meeting';
  const duration = numberInput(30, { min: 1, max: 10080, step: 1 });
  const meta = element('div', '', 'tool-fields');
  meta.append(field('Calendar title', title), field('Duration (minutes)', duration));
  const actions = element('div', '', 'control-row');
  const copy = button('Copy times', async () => {
    const start = chosen();
    if (start === undefined) return;
    const detail = [title.value.trim() || 'Meeting', ...watched.map(zone => `${zoneLabel(zone)} · ${showDate(start, zone)}, ${showTime(start, zone).slice(0,5)} ${showOffset(start, zone)}`)].join('\n');
    try {
      await navigator.clipboard.writeText(detail);
      feedback.textContent = 'Meeting times copied.';
    } catch {
      feedback.textContent = 'Clipboard unavailable. Use the calendar download instead.';
    }
  });
  const save = button('Download calendar invite', () => {
    const start = chosen();
    if (start === undefined || !duration.reportValidity()) return;
    downloadFile(new Blob([toCalendar(start, duration.valueAsNumber, title.value.trim())], { type: 'text/calendar;charset=utf-8' }), 'meeting.ics');
  });
  actions.append(copy, save);
  planner.append(compare, meta, actions, feedback);
  content.append(addStatus, planner, clocks);
  let cards = [];
  let instants = [];

  function chosen() {
    return instants[ambiguityField.hidden ? 0 : Number(ambiguity.value)];
  }
  function buildCards() {
    cards = watched.map(zone => {
      const card = element('article', '', 'world-clock-card');
      const heading = element('h3', zoneLabel(zone));
      const time = element('time');
      const detail = element('p', '', 'description');
      const remove = button('×', () => {
        watched = watched.filter(item => item !== zone);
        saveBoard();
        find.focus();
      }, 'clock-remove');
      remove.setAttribute('aria-label', 'Remove ' + zoneLabel(zone));
      card.append(heading, time, detail, remove);
      return { card, zone, time, detail };
    });
    clocks.replaceChildren(...cards.map(card => card.card));
    if (!cards.length) clocks.append(element('p', 'Add a time zone to start.'));
  }
  function updateCards(time) {
    for (const card of cards) {
      card.time.textContent = time === undefined ? '—' : showTime(time, card.zone);
      card.detail.textContent = time === undefined ? '' : `${showDate(time, card.zone)} · ${showOffset(time, card.zone)}`;
      if (time === undefined) card.time.removeAttribute('datetime');
      else card.time.dateTime = new Date(time).toISOString();
    }
  }
  function refreshPlanner() {
    if (mode.value === 'live') return updateCards(Date.now());
    const old = ambiguity.value;
    instants = localInstants(date.value, source.value);
    ambiguityField.hidden = instants.length < 2;
    ambiguity.replaceChildren(...instants.map((time, index) => {
      const option = element('option', `${index === 0 ? 'First occurrence' : 'Second occurrence'} · ${showOffset(time, source.value)}`);
      option.value = String(index);
      return option;
    }));
    if (instants.length > 1 && old) ambiguity.value = old;
    const time = chosen();
    feedback.textContent = time === undefined ? 'That local time does not exist in this zone. Choose another time.'
      : instants.length > 1 ? 'Clocks repeat this hour. Choose the intended occurrence.' : '';
    copy.disabled = save.disabled = time === undefined;
    updateCards(time);
  }
  function saveBoard() {
    try { localStorage.setItem(storage, JSON.stringify(watched)); } catch { /* Storage unavailable. */ }
    buildCards();
    refreshPlanner();
  }
  function switchMode() {
    planner.hidden = mode.value !== 'meeting';
    refreshPlanner();
  }
  mode.addEventListener('change', switchMode);
  for (const control of [date, source]) control.addEventListener('change', refreshPlanner);
  ambiguity.addEventListener('change', () => updateCards(chosen()));
  buildCards();
  switchMode();
  const interval = setInterval(() => { if (mode.value === 'live') updateCards(Date.now()); }, 1000);
  return () => clearInterval(interval);
}
