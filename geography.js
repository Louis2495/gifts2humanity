import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { field, select, toolForm } from './tool-ui.js';

const datasets = new Map();
function load(name) {
  if (!datasets.has(name)) {
    const file = new URL(`./map-data/${name}.json?v=${name.startsWith('placement-') ? 'placement-2' : 'placement-1'}`, import.meta.url);
    const request = fetch(file).then(response => {
      if (!response.ok) throw new Error('Map data could not be loaded.');
      return response.json();
    }).catch(error => {
      datasets.delete(name);
      throw error;
    });
    datasets.set(name, request);
  }
  return datasets.get(name);
}

function mapTool(dataset, create) {
  return content => {
    const status = statusLine();
    status.textContent = 'Loading map…';
    content.append(status);
    let closed = false;
    let dispose;
    load(dataset).then(data => {
      if (closed) return;
      dispose = create(content, data);
      status.remove();
    }).catch(() => {
      if (!closed) status.textContent = 'The map could not load. Close this panel and open it to try again.';
    });
    return () => { closed = true; dispose?.(); };
  };
}

const normalize = text => text.normalize('NFKD').toLowerCase()
  .replace(/[łđøı]/g, letter => ({ ł: 'l', đ: 'd', ø: 'o', ı: 'i' })[letter])
  .replaceAll('ß', 'ss').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '');

function svg(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function makeMap(content, width, height, label) {
  const map = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'quiz-map', role: 'img', 'aria-label': label });
  content.append(map);
  return map;
}

function pathsOn(map, records, withMarkers = true) {
  const layers = new Map();
  for (const [id, path] of records) {
    const group = svg('g', { class: 'map-place' });
    group.append(svg('path', { d: path }));
    if (id) {
      group.dataset.place = id;
      layers.set(id, group);
    }
    map.append(group);
  }
  const dots = new Map();
  for (const [id, , marker] of withMarkers ? records : []) {
    if (!marker) continue;
    const [x, y] = marker;
    const dot = svg('circle', { cx: x, cy: y, r: 3.4, class: 'map-small-place', 'data-place': id });
    map.append(dot);
    dots.set(id, dot);
  }
  function highlight(id, className, active = true) {
    layers.get(id)?.classList.toggle(className, active);
    dots.get(id)?.classList.toggle(className, active);
  }
  return highlight;
}

function answerInput(label) {
  const input = element('input');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', label);
  input.placeholder = label;
  return input;
}

function recall(content, { places, label, onGuess, onReset, storage, formHost = content, compact = false, openEnded = false }) {
  const result = gameResults(content);
  const host = element('div', '', 'quiz-recall');
  const status = statusLine();
  const input = answerInput(label);
  const results = element('ol', '', 'quiz-found');
  const lookup = new Map();
  const found = new Set();
  for (const item of places) {
    for (const name of [item.name, ...(item.answers || [])]) {
      const key = normalize(name);
      if (key && !lookup.has(key)) lookup.set(key, item);
    }
  }
  const keys = [...lookup.keys()].sort();
  const prefixes = new Set(keys.filter((key, start) => {
    for (let i = start + 1; keys[i]?.startsWith(key); i++) {
      if (lookup.get(keys[i]) !== lookup.get(key)) return true;
    }
    return false;
  }));
  function persist() {
    if (!storage) return;
    try { localStorage.setItem(storage, JSON.stringify([...found])); } catch { /* Storage unavailable. */ }
  }
  function record(match) {
    found.add(match.id);
    onGuess(match);
    results.prepend(element('li', match.name));
  }
  function grade(automatic) {
    const key = normalize(input.value);
    if (automatic && prefixes.has(key)) return;
    const match = lookup.get(key);
    if (!match) {
      if (!automatic && key) status.textContent = 'Name not found. Try another spelling or name.';
      return;
    }
    if (found.has(match.id)) {
      if (!automatic) status.textContent = `${match.name} is already on your list.`;
      return;
    }
    record(match);
    persist();
    input.value = '';
    status.textContent = `${match.name} · ${found.size} of ${places.length}${found.size === places.length ? ' · Complete!' : ''}`;
    if (found.size === places.length) showResults();
  }
  function showResults() {
    const complete = found.size === places.length;
    result.show({ heading: complete ? 'Every place found!' : 'Your city recall results',
      tone: complete ? 'win' : 'even',
      metrics: [['Named', `${found.size}/${places.length}`], ['Still to find', places.length - found.size]],
      again: reset, review: complete ? 'Review your answers' : 'Keep playing' });
  }
  const row = element('div', '', 'control-row quiz-controls');
  row.append(input);
  toolForm(host, [row], 'Add answer', () => grade(false));
  const form = host.querySelector('form');
  form.classList.add('quiz-form');
  function reset() {
    result.clear();
    found.clear();
    persist();
    results.replaceChildren();
    onReset();
    input.value = '';
    status.textContent = `0 of ${places.length}`;
    input.focus();
  }
  form.append(button('Reset', reset));
  if (openEnded) form.append(button('See results', showResults));
  input.addEventListener('input', () => grade(true));
  if (storage) {
    try {
      const saved = JSON.parse(localStorage.getItem(storage));
      const byId = new Map(places.map(place => [place.id, place]));
      if (Array.isArray(saved)) for (const id of saved) if (!found.has(id) && byId.has(id)) record(byId.get(id));
    } catch { /* Storage unavailable. */ }
  }
  status.textContent = `${found.size} of ${places.length}${found.size ? ' · Progress restored' : ''}`;
  host.append(status);
  if (compact) {
    const review = element('details', '', 'world-review');
    review.append(element('summary', 'Found countries'), results);
    host.append(review);
  } else {
    host.append(results);
  }
  formHost.append(host);
}

function enableWorldZoom(map, controls, width, height) {
  const base = { left: 0, top: 0, width, height };
  const maxZoom = 128;
  let view = { ...base };
  let zoom = 1;
  let drag;
  const zoomOut = button('−', () => changeZoom(1 / 1.5), 'world-map-action');
  const zoomIn = button('+', () => changeZoom(1.5), 'world-map-action');
  const reset = button('Fit', () => {
    zoom = 1;
    setView(0, 0);
  }, 'world-map-action');
  zoomOut.setAttribute('aria-label', 'Zoom out');
  zoomIn.setAttribute('aria-label', 'Zoom in');
  reset.setAttribute('aria-label', 'Fit world map');
  controls.append(zoomIn, zoomOut, reset);
  map.tabIndex = 0;

  function setView(left, top) {
    const w = base.width / zoom;
    const h = base.height / zoom;
    view = {
      left: Math.max(0, Math.min(base.width - w, left)),
      top: Math.max(0, Math.min(base.height - h, top)),
      width: w,
      height: h,
    };
    map.setAttribute('viewBox', `${view.left} ${view.top} ${w} ${h}`);
    map.classList.toggle('world-zoomed', zoom > 1);
    zoomOut.disabled = reset.disabled = zoom === 1;
    zoomIn.disabled = zoom === maxZoom;
  }

  function changeZoom(factor, anchor) {
    const previous = zoom;
    zoom = Math.max(1, Math.min(maxZoom, zoom * factor));
    if (previous === zoom) return;
    const x = anchor?.x ?? view.left + view.width / 2;
    const y = anchor?.y ?? view.top + view.height / 2;
    const proportion = previous / zoom;
    setView(x - (x - view.left) * proportion, y - (y - view.top) * proportion);
  }

  map.addEventListener('wheel', event => {
    event.preventDefault();
    const matrix = map.getScreenCTM();
    if (!matrix || !event.deltaY) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 160 : 1;
    const amount = Math.max(-230, Math.min(230, event.deltaY * unit));
    changeZoom(Math.exp(-amount * .0028), point);
  }, { passive: false });

  map.addEventListener('pointerdown', event => {
    if (zoom === 1 || event.button !== 0 || drag) return;
    const matrix = map.getScreenCTM();
    if (!matrix) return;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: view.left, top: view.top, scaleX: matrix.a, scaleY: matrix.d,
    };
    map.setPointerCapture(event.pointerId);
  });
  map.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    setView(drag.left - (event.clientX - drag.x) / drag.scaleX,
      drag.top - (event.clientY - drag.y) / drag.scaleY);
  });
  map.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  map.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      changeZoom(event.key === '-' ? 1 / 1.5 : 1.5);
      return;
    }
    const direction = directions[event.key];
    if (!direction || zoom === 1) return;
    event.preventDefault();
    setView(view.left + direction[0] * view.width * .18, view.top + direction[1] * view.height * .18);
  });
  setView(0, 0);
}

function nameRegions(content, data, states) {
  const controls = element('div', '', states ? '' : 'world-answer');
  const stage = states ? content : element('div', '', 'world-map-stage');
  content.append(controls);
  if (!states) content.append(stage);
  const width = states ? 975 : 1000;
  const height = states ? 610 : 496;
  const map = makeMap(stage, width, height, states ? 'Map of the 50 U.S. states' :
    'World map. Use the wheel or plus and minus to zoom. Drag or use arrow keys to pan.');
  const highlight = pathsOn(map, data.paths, states);
  recall(content, {
    places: data.places,
    label: states ? 'Type a state' : 'Type a country',
    storage: states ? 'gifts-geo-found-states' : 'gifts-geo-found-world',
    onGuess: place => highlight(place.id, 'map-found'),
    onReset: () => map.querySelectorAll('.map-found').forEach(node => node.classList.remove('map-found')),
    formHost: controls,
    compact: !states,
  });
  if (states) return;
  const viewControls = element('div', '', 'world-map-controls');
  viewControls.setAttribute('role', 'group');
  viewControls.setAttribute('aria-label', 'World map view');
  stage.append(viewControls);
  enableWorldZoom(map, viewControls, width, height);
  const credit = element('a', 'World Countries · ODbL', 'world-data-credit');
  credit.href = './map-data/SOURCES.md';
  stage.append(credit);
}

function capitals(content, data) {
  const result = gameResults(content);
  const decks = ['World', ...new Set(data.places.map(place => place.region))];
  const region = select(Object.fromEntries(decks.map(name => [name, name])));
  const length = select({ 10: '10 countries', 20: '20 countries', all: 'Full region deck' });
  length.value = '20';
  const selection = element('div', '', 'tool-fields');
  selection.append(field('Region', region), field('Round length', length));
  const review = element('ol');
  const details = element('details', '', 'capital-review');
  details.append(element('summary', 'Review this round'), review);
  details.hidden = true;
  const question = element('p', '', 'quiz-question');
  const input = answerInput('Capital city');
  const status = statusLine();
  const controls = element('div');
  const map = makeMap(controls, 1000, 496, 'Map of the current country');
  const highlight = pathsOn(map, data.paths);
  let deck, current, right, attempted, marker, total;
  function next() {
    if (current) highlight(current.id, 'map-current', false);
    marker?.remove();
    current = deck.pop();
    input.value = '';
    input.disabled = !current;
    form.querySelectorAll('button[type=submit], button:not([type=submit])').forEach(control => { control.disabled = !current; });
    if (!current) {
      question.textContent = `Round complete · ${right} of ${attempted} correct`;
      details.open = true;
      result.show({ heading: right === attempted && attempted ? 'Perfect capitals round!' : 'Capitals round complete',
        tone: right ? 'win' : 'even', summary: region.value === 'World' ? '' : region.value,
        metrics: [['Correct', `${right}/${attempted}`], ['Skipped', attempted - right],
          ['Accuracy', `${attempted ? Math.round(100 * right / attempted) : 0}%`]], again: start, review: 'Review the answers' });
      return;
    }
    highlight(current.id, 'map-current');
    map.setAttribute('aria-label', `Map highlighting ${current.name}`);
    if (current.center) {
      marker = svg('circle', { cx: current.center[0], cy: current.center[1], r: 4, class: 'map-focus-dot' });
      map.append(marker);
    }
    question.textContent = `Capital of ${current.name}? (${attempted + 1}/${total})`;
  }
  function start() {
    result.clear();
    deck = shuffle(data.places.filter(place => place.capitals?.length && (region.value === 'World' || place.region === region.value)));
    if (length.value !== 'all') deck = deck.slice(0, Number(length.value));
    total = deck.length;
    right = attempted = 0;
    details.hidden = true;
    details.open = false;
    review.replaceChildren();
    status.textContent = '';
    next();
  }
  function log(result) {
    review.append(element('li', `${current.name} · ${current.capitals.join(' / ')} · ${result}`));
    details.hidden = false;
  }
  content.append(selection, question);
  const form = toolForm(content, [input], 'Check answer', () => {
    const guess = normalize(input.value);
    if (!current || !guess) return;
    const accepted = [...current.capitals, ...current.capitalAliases].some(name => normalize(name) === guess);
    if (accepted) {
      attempted++;
      right++;
      log('Correct');
      status.textContent = `Correct for ${current.name} · ${right} of ${attempted}`;
      next();
      if (current) input.focus();
    } else {
      status.textContent = 'Try again, or skip to see the answer.';
      input.select();
    }
  });
  form.classList.add('quiz-form');
  form.append(button('Skip', () => {
    if (!current) return;
    attempted++;
    log('Skipped');
    status.textContent = `${current.name} · ${current.capitals.join(' / ')}`;
    next();
    if (current) input.focus();
  }));
  content.append(status, controls, button('New round', start), details);
  region.addEventListener('change', start);
  length.addEventListener('change', start);
  start();
}

const aliases = {
  US: { 'New York City': ['New York', 'NYC'], 'Los Angeles': ['LA'], 'Washington': ['Washington DC'] },
  GB: { 'London': ['Greater London'] },
  DE: { 'Köln': ['Cologne'], 'Munich': ['München'], 'Frankfurt am Main': ['Frankfurt'] },
  ES: { 'Sevilla': ['Seville'] },
  ZA: { 'Gqeberha': ['Port Elizabeth'] },
  IN: { 'Mumbai': ['Bombay'], 'Kolkata': ['Calcutta'], 'Bengaluru': ['Bangalore'], 'Chennai': ['Madras'] },
  MX: { 'Mexico City': ['Ciudad de México', 'CDMX'], 'Puebla': ['Puebla de Zaragoza'] },
  TH: { 'Bangkok': ['Krung Thep'] },
  VN: { 'Ho Chi Minh City': ['Saigon'] },
  UA: { 'Kyiv': ['Kiev'] },
};
function countryPicker(content, data, mode) {
  const eligible = data.places;
  const picker = select({});
  for (const country of eligible) {
    const option = element('option', country.name);
    option.value = country.id;
    picker.append(option);
  }
  const preference = 'gifts-geo-country-' + mode;
  let remembered;
  try { remembered = localStorage.getItem(preference); } catch { /* Storage unavailable. */ }
  picker.value = eligible.some(place => place.id === remembered) ? remembered : 'US';
  const body = element('div');
  const countryField = field('Country', picker);
  let length;
  if (mode === 'placement') {
    length = select({ '5': 'Up to 5 cities', '10': 'Up to 10 cities', '20': 'Up to 20 cities', practice: 'Free practice' });
    length.value = '10';
    const settings = element('div', '', 'placement-settings');
    settings.append(countryField, field('Round length', length));
    content.append(settings, body);
  } else {
    content.append(countryField, body);
  }
  let sequence = 0;
  let disposeRound;
  let usView = 'continental';
  async function display() {
    const current = ++sequence;
    disposeRound?.();
    disposeRound = undefined;
    const country = eligible.find(place => place.id === picker.value);
    const status = statusLine();
    status.textContent = 'Loading cities…';
    body.replaceChildren(status);
    try {
      const isUSPlacement = mode === 'placement' && country.id === 'US';
      const dataset = isUSPlacement ? 'placement-us'
        : (mode === 'recall' ? 'cities-' : 'placement-') + country.region.toLowerCase();
      const cities = await load(dataset);
      if (current === sequence) {
        try { localStorage.setItem(preference, country.id); } catch { /* Storage unavailable. */ }
      }
      if (current !== sequence) return;
      if (mode === 'recall') cityRecall(body, country, cities[country.id]);
      else if (isUSPlacement) {
        disposeRound = usPlacement(body, cities, length, usView, view => { usView = view; });
      } else {
        disposeRound = placeCity(body, country, cities[country.id], length);
      }
      status.remove();
    } catch {
      if (current !== sequence) return;
      status.textContent = 'City data could not be loaded.';
      body.append(button('Try again', display));
    }
  }
  picker.addEventListener('change', display);
  display();
  return () => { sequence++; disposeRound?.(); };
}

function usPlacement(content, data, length, initial, remember) {
  const regions = { continental: 'Continental US', alaska: 'Alaska', hawaii: 'Hawaii' };
  const keys = Object.keys(regions);
  const bar = element('div', '', 'placement-regions');
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', 'U.S. region');
  const panel = element('div');
  panel.id = 'placement-us-map';
  panel.setAttribute('role', 'tabpanel');
  const tabs = keys.map(key => {
    const tab = button(regions[key], () => open(key), 'filter');
    tab.id = 'placement-region-' + key;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    return tab;
  });
  let active;
  let dispose;
  function open(key) {
    if (key === active) return;
    active = key;
    remember(key);
    tabs.forEach((tab, index) => {
      const selected = keys[index] === key;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', 'placement-region-' + key);
    dispose?.();
    panel.replaceChildren();
    dispose = placeCity(panel, { id: 'US-' + key, name: regions[key] }, data[key], length);
  }
  bar.addEventListener('keydown', event => {
    const index = keys.indexOf(active);
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? keys.length - 1
      : step ? (index + step + keys.length) % keys.length : -1;
    if (next < 0) return;
    event.preventDefault();
    open(keys[next]);
    tabs[next].focus();
  });
  bar.append(...tabs);
  content.append(bar, panel);
  open(initial);
  return () => dispose?.();
}

function cityRecall(content, country, data) {
  const control = element('div');
  content.append(control);
  const map = makeMap(content, 640, 360, `Map of ${country.name}`);
  map.append(svg('path', { d: data.outline, class: 'map-outline' }));
  const markerLayer = svg('g', {});
  map.append(markerLayer);
  const alternate = aliases[country.id] || {};
  const places = data.cities.map(([name, x, y]) => ({ id: name, name, answers: alternate[name], x, y }));
  if (!places.length) {
    control.textContent = 'The source has no city entries for this country.';
    return;
  }
  recall(content, {
    places, label: 'Type a city', formHost: control, openEnded: true, storage: 'gifts-geo-found-cities-' + country.id,
    onGuess: city => markerLayer.append(svg('circle', { cx: city.x, cy: city.y, r: 4, class: 'map-city' })),
    onReset: () => markerLayer.replaceChildren(),
  });
}

const radians = Math.PI / 180;
function distanceKm(data, x, y, targetLon, targetLat) {
  const [lon, lat] = data.center.map(value => value * radians);
  const a = (x - data.translate[0]) / data.scale;
  const b = (data.translate[1] - y) / data.scale;
  const angle = Math.hypot(a, b);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const guessLat = angle === 0 ? lat : Math.asin(Math.max(-1, Math.min(1, cos * Math.sin(lat) + b * sin * Math.cos(lat) / angle)));
  const guessLon = lon + Math.atan2(a * sin, angle * Math.cos(lat) * cos - b * Math.sin(lat) * sin);
  const square = Math.sin((guessLat - targetLat * radians) / 2) ** 2
    + Math.cos(guessLat) * Math.cos(targetLat * radians) * Math.sin((guessLon - targetLon * radians) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, square)))));
}

function placeCity(content, country, data, length) {
  const result = gameResults(content);
  const targets = data.targets;
  const heading = element('div', '', 'placement-heading');
  const prompt = element('p', '', 'quiz-question');
  const stats = element('p', '', 'description');
  const status = statusLine();
  heading.append(prompt, stats);
  content.append(heading);
  const map = makeMap(content, 640, 360, `Map of ${country.name}. Arrow keys move the crosshair, Enter places a pin, and plus or minus zooms.`);
  map.setAttribute('role', 'application');
  map.setAttribute('tabindex', '0');
  map.classList.add('placement-map');
  const outline = svg('path', { d: data.outline, class: 'map-outline', 'vector-effect': 'non-scaling-stroke' });
  map.append(outline);
  const markers = svg('g', {});
  const cross = svg('path', { d: 'M-9 0H9 M0-9V9', class: 'map-crosshair', 'vector-effect': 'non-scaling-stroke' });
  map.append(markers, cross);
  const review = element('ol', '', 'placement-review');
  const details = element('details');
  details.append(element('summary', 'Round review'), review);
  details.hidden = true;
  let deck, target, total, history, x, y, zoom, centerX, centerY, drag, blockClick, aim, done;
  const size = { x: 640, y: 360 };
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function position() {
    cross.setAttribute('transform', `translate(${x} ${y}) scale(${1 / zoom})`);
  }
  function frame(cx = 320, cy = 180) {
    const width = size.x / zoom;
    const height = size.y / zoom;
    centerX = clamp(cx, width / 2, size.x - width / 2);
    centerY = clamp(cy, height / 2, size.y - height / 2);
    map.setAttribute('viewBox', `${centerX - width / 2} ${centerY - height / 2} ${width} ${height}`);
    map.classList.toggle('placement-zoomed', zoom > 1);
    out.disabled = zoom <= 1;
    enlarge.disabled = zoom >= 8;
    position();
  }
  function focusPoint() {
    return { x, y };
  }
  function changeZoom(factor, pin = focusPoint()) {
    zoom = clamp(zoom * factor, 1, 8);
    frame(pin.x, pin.y);
  }
  function resetView() {
    zoom = 1;
    x = 320;
    y = 180;
    aim = undefined;
    frame();
  }
  const km = new Intl.NumberFormat();
  function summary() {
    const scored = history.filter(entry => entry.distance !== null);
    const average = scored.length ? Math.round(scored.reduce((sum, entry) => sum + entry.distance, 0) / scored.length) : null;
    return { average, scored };
  }
  function drawStats() {
    const { average, scored } = summary();
    stats.textContent = [`${km.format(targets.length)} cities available`,
      total ? `${history.length}/${total} answered` : `${history.length} answered`,
      average !== null ? `Average ${km.format(average)} km` : '',
      scored.length ? `Closest ${km.format(Math.min(...scored.map(entry => entry.distance)))} km` : ''].filter(Boolean).join(' · ');
  }
  function finish() {
    done = true;
    target = undefined;
    reveal.disabled = true;
    advance.disabled = true;
    const { average, scored } = summary();
    prompt.textContent = 'Round complete';
    let record = '';
    let bestDistance;
    if (total && scored.length === total) {
      const key = `gifts-placement-best-${country.id}-all-${total}`;
      try {
        const value = localStorage.getItem(key);
        const best = value === null ? Infinity : Number(value);
        if (average < best) localStorage.setItem(key, String(average));
        bestDistance = `${km.format(Math.min(best, average))} km`;
        record = ` · Best ${bestDistance}`;
      } catch { /* Storage unavailable. */ }
    }
    status.textContent = average === null ? 'All cities revealed. Start another round to try some guesses.'
      : `Average error ${km.format(average)} km from ${scored.length} guesses${record}.`;
    details.open = true;
    finishPractice.disabled = true;
    result.show({ heading: total ? 'City round complete' : 'Practice complete',
      tone: scored.length ? 'win' : 'even', summary: country.name,
      metrics: [
        ['Cities played', history.length], ['Pins placed', scored.length],
        ...(average === null ? [] : [['Average error', `${km.format(average)} km`],
          ['Closest pin', `${km.format(Math.min(...scored.map(entry => entry.distance)))} km`]]),
        ...(bestDistance ? [['Best average', bestDistance]] : []),
      ], again: start, review: 'Review your pins' });
  }
  function next() {
    if (total && history.length >= total) return finish();
    if (!deck.length) {
      deck = shuffle(targets);
      if (deck.length > 1 && deck.at(-1) === target) [deck[0], deck[deck.length - 1]] = [deck.at(-1), deck[0]];
    }
    target = deck.pop();
    done = false;
    drag = undefined;
    blockClick = false;
    resetView();
    markers.replaceChildren();
    map.classList.remove('map-guessed');
    prompt.textContent = `Place ${target[0]}`;
    reveal.disabled = false;
    advance.disabled = true;
    status.textContent = '';
    drawStats();
  }
  function start() {
    result.clear();
    total = length.value === 'practice' ? 0 : Math.min(Number(length.value), targets.length);
    deck = shuffle(targets);
    history = [];
    finishPractice.hidden = Boolean(total);
    finishPractice.disabled = true;
    details.hidden = true;
    details.open = false;
    review.replaceChildren();
    next();
  }
  function answer(px, py, skipped = false) {
    if (done || !target || (!skipped && (px < 0 || px > 640 || py < 0 || py > 360))) return;
    done = true;
    const [name, tx, ty, lon, lat] = target;
    const distance = skipped ? null : distanceKm(data, px, py, lon, lat);
    history.push({ distance });
    finishPractice.disabled = false;
    details.hidden = false;
    const label = skipped ? 'Revealed' : km.format(distance) + ' km';
    review.append(element('li', `${name} · ${label}`));
    resetView();
    map.classList.add('map-guessed');
    if (!skipped) {
      markers.append(svg('path', { d: `M${px},${py} L${tx},${ty}`, class: 'map-miss-line', 'vector-effect': 'non-scaling-stroke' }),
        svg('circle', { cx: px, cy: py, r: 4, class: 'map-guess' }));
    }
    markers.append(svg('circle', { cx: tx, cy: ty, r: 5, class: 'map-city' }));
    status.textContent = skipped ? `${name} is marked in green.` : `${km.format(distance)} km off. Green marks ${name}.`;
    advance.textContent = total && history.length === total ? 'See results' : 'Next city';
    advance.disabled = false;
    reveal.disabled = true;
    drawStats();
    advance.focus();
  }
  function point(event) {
    const matrix = map.getScreenCTM();
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }
  map.addEventListener('pointerdown', event => {
    blockClick = false;
    if (zoom <= 1 || event.button !== 0) return;
    const coordinate = point(event);
    if (!coordinate) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, cx: centerX, cy: centerY, scale: map.getScreenCTM().a };
  });
  map.addEventListener('pointermove', event => {
    aim = point(event);
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!blockClick && Math.hypot(dx, dy) < 6) return;
    blockClick = true;
    if (!map.hasPointerCapture(event.pointerId)) map.setPointerCapture(event.pointerId);
    frame(drag.cx - dx / drag.scale, drag.cy - dy / drag.scale);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
    map.addEventListener(event, () => { drag = undefined; });
  }
  map.addEventListener('click', event => {
    if (blockClick) {
      blockClick = false;
      return;
    }
    const coordinate = point(event);
    if (coordinate) answer(coordinate.x, coordinate.y);
  });
  map.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(2); return; }
    if (event.key === '-') { event.preventDefault(); changeZoom(.5); return; }
    const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (!delta && !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    if (!delta) return answer(x, y);
    const step = (event.shiftKey ? 20 : 5) / zoom;
    x = clamp(x + delta[0] * step, 0, 640);
    y = clamp(y + delta[1] * step, 0, 360);
    if (zoom > 1) frame(x, y);
    else position();
  });
  const toolbar = element('div', '', 'control-row');
  const enlarge = button('Zoom in', () => {
    if (aim && zoom === 1) { x = clamp(aim.x, 0, 640); y = clamp(aim.y, 0, 360); }
    changeZoom(2);
  });
  const out = button('Zoom out', () => changeZoom(.5, { x: centerX, y: centerY }));
  const reveal = button('Reveal city', () => answer(0, 0, true));
  const advance = button('Next city', () => {
    next();
    if (target) map.focus();
  }, 'button primary');
  const finishPractice = button('Finish practice', finish);
  const startButton = button('New round', start);
  toolbar.append(enlarge, out, button('Reset map view', resetView), reveal, advance, finishPractice, startButton);
  content.append(toolbar, status, details);
  length.addEventListener('change', start);
  start();
  return () => length.removeEventListener('change', start);
}

export const geography = {
  worldCountries: mapTool('world', (content, data) => nameRegions(content, data, false)),
  usStates: mapTool('states', (content, data) => nameRegions(content, data, true)),
  countryCapitals: mapTool('world', capitals),
  cityRecall: mapTool('world', (content, data) => countryPicker(content, data, 'recall')),
  cityPlacement: mapTool('world', (content, data) => countryPicker(content, data, 'placement')),
};
