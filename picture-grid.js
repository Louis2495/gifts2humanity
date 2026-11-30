import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const starter = [
  ['00100', '01110', '11111', '01110', '00100'],
  ['01110', '10001', '11111', '10101', '11111'],
  ['11011', '11111', '11111', '01110', '00100'],
  ['11111', '10001', '01110', '00100', '01110'],
  ['00100', '01110', '00100', '10101', '11111'],
  ['00100', '01110', '10101', '01110', '00100'],
];
const runClues = line => (line.match(/1+/g) || []).map(run => run.length).join(' ') || '0';
const bitLine = (value, size) => value.toString(2).padStart(size, '0');
const lineCache = new Map();
function possibilities(size) {
  if (!lineCache.has(size)) {
    const patterns = new Map();
    for (let mask = 0; mask < 2 ** size; mask++) {
      const key = runClues(bitLine(mask, size));
      if (!patterns.has(key)) patterns.set(key, []);
      patterns.get(key).push(mask);
    }
    lineCache.set(size, patterns);
  }
  return lineCache.get(size);
}

const columnAt = (picture, column) => picture.map(row => row[column]).join('');
export function lineSolvable(picture) {
  const size = picture.length;
  const masks = Array.from({ length: size }, () => [0, 0]);
  const columns = Array.from({ length: size }, () => [0, 0]);
  const patternMap = possibilities(size);
  const rowOptions = picture.map(row => patternMap.get(runClues(row)));
  const colOptions = columns.map((_, index) => patternMap.get(runClues(columnAt(picture, index))));
  let changed;
  do {
    changed = false;
    for (const [lines, cross, options] of [[masks, columns, rowOptions], [columns, masks, colOptions]]) {
      for (let i = 0; i < size; i++) {
        const [on, off] = lines[i];
        const possible = options[i].filter(mask => (mask & on) === on && !(mask & off));
        if (!possible.length) return false;
        const all = 2 ** size - 1;
        const fixedOn = possible.reduce((common, mask) => common & mask, all);
        const fixedOff = all ^ possible.reduce((any, mask) => any | mask, 0);
        if (on !== fixedOn || off !== fixedOff) changed = true;
        lines[i] = [fixedOn, fixedOff];
        for (let j = 0; j < size; j++) {
          const bit = 1 << (size - 1 - j);
          const opposite = 1 << (size - 1 - i);
          if (fixedOn & bit) cross[j][0] |= opposite;
          if (fixedOff & bit) cross[j][1] |= opposite;
        }
      }
    }
  } while (changed);
  return masks.every(([on, off]) => (on | off) === 2 ** size - 1);
}

export function makePicture(size, previous = '') {
  if (size === 5 && Math.random() < .35) return shuffle(starter.filter(grid => grid.join('') !== previous))[0];
  for (let attempt = 0; attempt < 100; attempt++) {
    const cells = Array.from({ length: size }, () => Array(size).fill('0'));
    const shapes = 2 + Math.floor(Math.random() * 5);
    for (let shape = 0; shape < shapes; shape++) {
      const cx = Math.random() * size, cy = Math.random() * size;
      const sx = 1 + Math.random() * size / 2, sy = 1 + Math.random() * size / 2;
      const round = Math.random() < .55;
      const ink = shape < 2 || Math.random() < .55 ? '1' : '0';
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
        const dx = Math.abs(c - cx) / sx, dy = Math.abs(r - cy) / sy;
        if (round ? dx ** 2 + dy ** 2 < 1 : dx < 1 && dy < 1) cells[r][c] = ink;
      }
    }
    const picture = cells.map(row => row.join(''));
    const filled = picture.join('').replaceAll('0', '').length;
    if (filled >= size && filled <= size * size * .82 && picture.join('') !== previous && lineSolvable(picture)) return picture;
  }
  const flip = Math.random() < .5;
  return Array.from({ length: size }, (_, i) => flip ? '1'.repeat(i + 1) + '0'.repeat(size - i - 1)
    : '0'.repeat(size - i - 1) + '1'.repeat(i + 1));
}

export function pictureGrid(content) {
  const result = gameResults(content);
  const boardSize = select({ 5: '5 × 5', 7: '7 × 7', 10: '10 × 10' });
  const status = statusLine();
  const grid = element('div', '', 'picture-grid');
  const stats = element('p', '', 'description');
  const cells = [];
  const actions = element('div', '', 'control-row');
  let picture, placed, moves, complete, marking, previous = '', history, solved = 0;
  const storage = 'gifts-picture-grid-v2';
  const mark = button('Mark blank squares', () => {
    marking = !marking;
    mark.setAttribute('aria-pressed', String(marking));
  });
  function save() {
    try { localStorage.setItem(storage, JSON.stringify({ picture, placed, moves, complete, solved, history })); } catch { /* Storage unavailable. */ }
  }
  function update(index, blank) {
    if (complete) return;
    setSquare(index, placed[index] === (blank ? 2 : 1) ? 0 : blank ? 2 : 1);
  }
  function setSquare(index, value) {
    if (placed[index] === value) return;
    history.push([index, placed[index]]);
    placed[index] = value;
    moves++;
    const newlyComplete = picture.join('').split('').every((cell, i) => (cell === '1') === (placed[i] === 1));
    if (newlyComplete) {
      complete = true;
      solved++;
      status.textContent = `Picture complete in ${moves} moves!`;
    }
    else status.textContent = '';
    draw();
    if (newlyComplete) result.show({ heading: 'Picture revealed!',
      metrics: [['Moves', moves], ['Pictures solved', solved]], again: start, action: 'Play a new picture' });
  }
  function draw() {
    cells.forEach((cell, i) => {
      cell.textContent = placed[i] === 2 ? '×' : '';
      cell.setAttribute('aria-pressed', String(placed[i] === 1));
      const size = picture.length;
      cell.setAttribute('aria-label', `Row ${Math.floor(i / size) + 1}, column ${i % size + 1}${placed[i] === 2 ? ', marked blank' : ''}`);
      cell.disabled = complete;
    });
    stats.textContent = `${moves} moves · ${solved} pictures solved`;
    undo.disabled = complete || !history.length;
    hint.disabled = complete;
    save();
  }
  function setup() {
    const size = picture.length;
    grid.style.setProperty('--picture-size', size);
    grid.replaceChildren(element('span'));
    cells.length = 0;
    for (let c = 0; c < size; c++) {
      const heading = element('span', runClues(columnAt(picture, c)).replaceAll(' ', '\n'), 'picture-column-clue');
      heading.id = 'picture-column-' + c;
      grid.append(heading);
    }
    picture.forEach((row, r) => {
      const heading = element('span', runClues(row), 'picture-row-clue');
      heading.id = 'picture-row-' + r;
      grid.append(heading);
      for (let c = 0; c < size; c++) {
        const index = r * size + c;
        const cell = button('', () => update(index, marking), 'cell');
        cell.addEventListener('contextmenu', event => {
          event.preventDefault();
          update(index, true);
        });
        cell.addEventListener('keydown', event => {
          const [dr, dc] = { ArrowUp: [-1,0], ArrowRight: [0,1], ArrowDown: [1,0], ArrowLeft: [0,-1] }[event.key] || [0,0];
          if (!dr && !dc) return;
          event.preventDefault();
          if (r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size) cells[(r + dr) * size + c + dc].focus();
        });
        cell.setAttribute('aria-describedby', `picture-row-${r} picture-column-${c}`);
        grid.append(cell);
        cells.push(cell);
      }
    });
    marking = false;
    mark.setAttribute('aria-pressed', 'false');
    draw();
  }
  function start() {
    result.clear();
    picture = makePicture(Number(boardSize.value), previous);
    previous = picture.join('');
    placed = Array(picture.length ** 2).fill(0);
    moves = 0;
    complete = false;
    history = [];
    status.textContent = '';
    setup();
  }
  const undo = button('Undo', () => {
    const [index, value] = history.pop();
    placed[index] = value;
    moves--;
    status.textContent = 'Move undone.';
    draw();
    cells[index].focus();
  });
  const hint = button('Hint', () => {
    const answer = picture.join('');
    const index = placed.findIndex((value, i) => (answer[i] === '1') !== (value === 1));
    if (index < 0) return;
    setSquare(index, answer[index] === '1' ? 1 : 2);
    if (!complete) {
      status.textContent = 'One square corrected.';
      cells[index].focus();
    }
  });
  actions.append(mark, undo, hint, button('Check picture', () => {
    const wrong = [...picture.join('')].filter((value, i) => value === '0' && placed[i] === 1 || value === '1' && placed[i] === 2).length;
    status.textContent = complete ? 'Picture complete!' : wrong ? `${wrong} marked ${wrong === 1 ? 'square needs' : 'squares need'} changing.` : 'Everything marked so far fits.';
  }), button('New picture', start));
  content.append(field('Board size', boardSize), element('p', 'Clues show the lengths of filled groups in order. Leave at least one blank square between groups.', 'description'), grid, stats, status, actions);
  boardSize.addEventListener('change', start);
  try {
    const state = JSON.parse(localStorage.getItem(storage));
    const n = state?.picture?.length;
    if ([5, 7, 10].includes(n) && state.picture.every(row => typeof row === 'string' && row.length === n && /^[01]+$/.test(row))
      && state.placed?.length === n * n && state.placed.every(value => [0, 1, 2].includes(value))
      && Number.isInteger(state.moves) && state.moves >= 0 && Array.isArray(state.history)
      && state.history.every(pair => Array.isArray(pair) && Number.isInteger(pair[0]) && pair[0] >= 0 && pair[0] < n * n && [0, 1, 2].includes(pair[1]))) {
      ({ picture, placed, moves, history } = state);
      complete = picture.join('').split('').every((cell, i) => (cell === '1') === (placed[i] === 1));
      solved = Number.isInteger(state.solved) && state.solved >= 0 ? state.solved : 0;
      previous = picture.join('');
      boardSize.value = String(n);
      status.textContent = complete ? 'Picture complete!' : 'Saved puzzle restored.';
      setup();
      return;
    }
  } catch { /* Use a new board if storage is unavailable or invalid. */ }
  start();
}
