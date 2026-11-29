import { button, element, shuffle, statusLine } from './ui.js';
import { field, select, toolForm } from './tool-ui.js';

const datasets = new Map();
function load(name) {
  if (!datasets.has(name)) {
    const file = new URL(`./map-data/${name}.json`, import.meta.url);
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

function pathsOn(map, records) {
  const layers = new Map();
  for (const [id, path, marker] of records) {
    const group = svg('g', { class: 'map-place' });
    group.append(svg('path', { d: path }));
    if (id) {
      group.dataset.place = id;
      layers.set(id, group);
    }
    map.append(group);
  }
  for (const [id, , marker] of records) {
    if (!marker) continue;
    const [x, y] = marker;
    const dot = svg('circle', { cx: x, cy: y, r: 3.4, class: 'map-small-place', 'data-place': id });
    map.append(dot);
  }
  function highlight(id, className, active = true) {
    layers.get(id)?.classList.toggle(className, active);
    map.querySelector(`circle[data-place="${id}"]`)?.classList.toggle(className, active);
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

function recall(content, { places, label, onGuess, onReset, formHost = content }) {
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
    found.add(match.id);
    onGuess(match);
    results.prepend(element('li', match.name));
    input.value = '';
    status.textContent = `${match.name} · ${found.size} of ${places.length}${found.size === places.length ? ' · Complete!' : ''}`;
  }
  const row = element('div', '', 'control-row quiz-controls');
  row.append(input);
  toolForm(host, [row], 'Add answer', () => grade(false));
  const form = host.querySelector('form');
  form.classList.add('quiz-form');
  form.append(button('Reset', () => {
    found.clear();
    results.replaceChildren();
    onReset();
    input.value = '';
    status.textContent = `0 of ${places.length}`;
    input.focus();
  }));
  input.addEventListener('input', () => grade(true));
  status.textContent = `0 of ${places.length}`;
  host.append(status, results);
  formHost.append(host);
}

function nameRegions(content, data, states) {
  const controls = element('div');
  content.append(controls);
  const map = makeMap(content, states ? 975 : 1000, states ? 610 : 496, states ? 'Map of the 50 U.S. states' : 'World map');
  const highlight = pathsOn(map, data.paths);
  recall(content, {
    places: data.places,
    label: states ? 'Type a state' : 'Type a country',
    onGuess: place => highlight(place.id, 'map-found'),
    onReset: () => map.querySelectorAll('.map-found').forEach(node => node.classList.remove('map-found')),
    formHost: controls,
  });
}

function capitals(content, data) {
  const decks = ['World', ...new Set(data.places.map(place => place.region))];
  const region = select(Object.fromEntries(decks.map(name => [name, name])));
  const question = element('p', '', 'quiz-question');
  const input = answerInput('Capital city');
  const status = statusLine();
  const controls = element('div');
  const map = makeMap(controls, 1000, 496, 'Map of the current country');
  const highlight = pathsOn(map, data.paths);
  let deck, current, right, attempted, marker;
  function next() {
    if (current) highlight(current.id, 'map-current', false);
    marker?.remove();
    current = deck.pop();
    input.value = '';
    input.disabled = !current;
    form.querySelectorAll('button[type=submit], button:not([type=submit])').forEach(control => { control.disabled = !current; });
    if (!current) {
      question.textContent = `Round complete · ${right} of ${attempted} correct`;
      return;
    }
    highlight(current.id, 'map-current');
    map.setAttribute('aria-label', `Map highlighting ${current.name}`);
    if (current.center) {
      marker = svg('circle', { cx: current.center[0], cy: current.center[1], r: 4, class: 'map-focus-dot' });
      map.append(marker);
    }
    question.textContent = `Capital of ${current.name}?`;
  }
  function start() {
    deck = shuffle(data.places.filter(place => place.capitals?.length && (region.value === 'World' || place.region === region.value)));
    right = attempted = 0;
    status.textContent = '';
    next();
  }
  content.append(field('Region', region), question);
  const form = toolForm(content, [input], 'Check answer', () => {
    const guess = normalize(input.value);
    if (!current || !guess) return;
    const accepted = [...current.capitals, ...current.capitalAliases].some(name => normalize(name) === guess);
    if (accepted) {
      attempted++;
      right++;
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
    status.textContent = `${current.name} · ${current.capitals.join(' / ')}`;
    next();
    if (current) input.focus();
  }));
  content.append(status, controls, button('New round', start));
  region.addEventListener('change', start);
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
const placementCountries = new Set('AR AU BR CA CN DE EG ES FR GB ID IN IT JP KE MX NG NZ PH PL TR US VN ZA'.split(' '));

function countryPicker(content, data, mode) {
  const eligible = data.places.filter(place => mode === 'recall' || placementCountries.has(place.id));
  const picker = select({});
  for (const country of eligible) {
    const option = element('option', country.name);
    option.value = country.id;
    picker.append(option);
  }
  picker.value = 'US';
  const body = element('div');
  content.append(field('Country', picker), body);
  let sequence = 0;
  async function display() {
    const current = ++sequence;
    const country = eligible.find(place => place.id === picker.value);
    const status = statusLine();
    status.textContent = 'Loading cities…';
    body.replaceChildren(status);
    try {
      const cities = await load('cities-' + country.region.toLowerCase());
      if (current !== sequence) return;
      if (mode === 'recall') cityRecall(body, country, cities[country.id]);
      else placeCity(body, country, cities[country.id]);
      status.remove();
    } catch {
      if (current !== sequence) return;
      status.textContent = 'City data could not be loaded.';
      body.append(button('Try again', display));
    }
  }
  picker.addEventListener('change', display);
  display();
  return () => { sequence++; };
}

function cityRecall(content, country, data) {
  const control = element('div');
  content.append(control);
  const map = makeMap(content, 640, 360, `Map of ${country.name}`);
  map.append(svg('path', { d: data.outline, class: 'map-outline' }));
  const markerLayer = svg('g', {});
  map.append(markerLayer);
  const alternate = aliases[country.id] || {};
  const places = data.cities.map(([name, x, y], id) => ({ id, name, answers: alternate[name], x, y }));
  if (!places.length) {
    control.textContent = 'The source has no city entries for this country.';
    return;
  }
  recall(content, {
    places, label: 'Type a city', formHost: control,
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

function placeCity(content, country, data) {
  const prompt = element('p', '', 'quiz-question');
  const status = statusLine();
  content.append(prompt, element('p', 'Click or tap the outline to drop a pin. With the map focused, use the arrow keys and press Enter.'));
  const map = makeMap(content, 640, 360, `Map of ${country.name}. Use arrows to move the crosshair and Enter to place a pin.`);
  map.setAttribute('role', 'application');
  map.setAttribute('tabindex', '0');
  map.append(svg('path', { d: data.outline, class: 'map-outline' }));
  const markers = svg('g', {});
  const cross = svg('path', { d: 'M-9 0H9 M0-9V9', class: 'map-crosshair' });
  map.append(markers, cross);
  let deck = shuffle(data.targets);
  let target, x, y, completed, score, count;
  function position() { cross.setAttribute('transform', `translate(${x} ${y})`); }
  function next() {
    if (!deck.length) deck = shuffle(data.targets.filter(city => city !== target));
    target = deck.pop();
    completed = false;
    x = 320;
    y = 180;
    position();
    markers.replaceChildren();
    map.classList.remove('map-guessed');
    prompt.textContent = `Place ${target[0]}`;
    status.textContent = count ? `Average error: ${Math.round(score / count).toLocaleString()} km over ${count} ${count === 1 ? 'guess' : 'guesses'}` : '';
  }
  function guess(px, py) {
    if (completed || px < 0 || px > 640 || py < 0 || py > 360) return;
    completed = true;
    const [name, tx, ty, lon, lat] = target;
    const distance = distanceKm(data, px, py, lon, lat);
    score += distance;
    count++;
    map.classList.add('map-guessed');
    markers.append(svg('path', { d: `M${px},${py} L${tx},${ty}`, class: 'map-miss-line' }),
      svg('circle', { cx: px, cy: py, r: 5, class: 'map-guess' }),
      svg('circle', { cx: tx, cy: ty, r: 6, class: 'map-city' }));
    status.textContent = `${name} is ${distance.toLocaleString()} km from your pin. Green marks the city.`;
    advance.focus();
  }
  map.addEventListener('click', event => {
    const matrix = map.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    guess(point.x, point.y);
  });
  map.addEventListener('keydown', event => {
    const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (completed || (!delta && !['Enter', ' '].includes(event.key))) return;
    event.preventDefault();
    if (!delta) return guess(x, y);
    const step = event.shiftKey ? 20 : 5;
    x = Math.max(0, Math.min(640, x + delta[0] * step));
    y = Math.max(0, Math.min(360, y + delta[1] * step));
    position();
  });
  const advance = button('Next city', () => {
    next();
    map.focus();
  });
  content.append(status, advance);
  score = count = 0;
  next();
}

export const geography = {
  worldCountries: mapTool('world', (content, data) => nameRegions(content, data, false)),
  usStates: mapTool('states', (content, data) => nameRegions(content, data, true)),
  countryCapitals: mapTool('world', capitals),
  cityRecall: mapTool('world', (content, data) => countryPicker(content, data, 'recall')),
  cityPlacement: mapTool('world', (content, data) => countryPicker(content, data, 'placement')),
};
