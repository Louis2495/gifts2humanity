import { button, element, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';
import { gameResults } from './game-results.js';
import { freightLevels } from './freight-levels.js';

const directions = [
  ['ArrowUp', '↑', 'Move up', 0, -1], ['ArrowLeft', '←', 'Move left', -1, 0],
  ['ArrowDown', '↓', 'Move down', 0, 1], ['ArrowRight', '→', 'Move right', 1, 0],
];
const storage = 'gifts-night-freight-v1';

export function freightGame(content) {
  const result = gameResults(content);
  const board = element('div', '', 'freight-board');
  board.tabIndex = 0;
  board.setAttribute('autofocus', '');
  board.setAttribute('aria-description', 'Use the arrow keys to move and Z to undo.');
  board.setAttribute('role', 'img');
  const level = select(Object.fromEntries(freightLevels.map((_, i) => [i, 'Depot ' + (i + 1)])));
  const status = statusLine();
  const controls = element('div', '', 'control-row freight-controls');
  let tiles, cells, width, player, crates, history, pushes, goals, won;
  let records = {};
  try { records = JSON.parse(localStorage.getItem(storage)) || {}; } catch { /* Storage unavailable. */ }

  function draw() {
    for (const [i, tile] of cells.entries()) {
      const crate = crates.has(i);
      tile.dataset.tile = i === player ? 'worker' : crate ? (goals.has(i) ? 'parked' : 'crate') : tiles[i] === '#' ? 'wall' : goals.has(i) ? 'goal' : 'floor';
    }
    const loaded = [...crates].filter(i => goals.has(i)).length;
    status.textContent = `${loaded}/${goals.size} loaded · ${history.length} moves · ${pushes} pushes`;
    const x = player % width + 1;
    const y = Math.floor(player / width) + 1;
    const nearby = directions.map(([, , name, dx, dy]) => {
      const i = (y - 1 + dy) * width + x - 1 + dx;
      const tile = tiles[i] === '#' ? 'wall' : crates.has(i) ? (goals.has(i) ? 'loaded crate' : 'crate') : goals.has(i) ? 'bay' : 'floor';
      return `${name.slice(5)}: ${tile}`;
    });
    board.setAttribute('aria-label', `Depot ${Number(level.value) + 1}, worker at row ${y}, column ${x}. ${nearby.join(', ')}. ${status.textContent}.`);
    undo.disabled = !history.length;
  }
  function start() {
    result.clear();
    const layout = freightLevels[Number(level.value)];
    width = layout[0].length;
    tiles = [...layout.join('')];
    player = tiles.findIndex(tile => tile === '@' || tile === '+');
    crates = new Set();
    goals = new Set();
    for (const [i, tile] of tiles.entries()) {
      if (tile === '$') crates.add(i);
      if (tile === '.' || tile === '+') goals.add(i);
    }
    history = [];
    pushes = 0;
    won = false;
    cells = tiles.map(() => element('span', '', 'freight-tile'));
    board.style.setProperty('--freight-columns', width);
    board.replaceChildren(...cells);
    draw();
  }
  function move(dx, dy) {
    if (won) return;
    const step = dx + dy * width;
    const next = player + step;
    const beyond = next + step;
    const push = crates.has(next);
    if (tiles[next] === '#' || (push && (tiles[beyond] === '#' || crates.has(beyond)))) return;
    history.push({ player, from: push ? next : -1, to: beyond });
    player = next;
    if (push) {
      crates.delete(next);
      crates.add(beyond);
      pushes++;
    }
    draw();
    if (![...crates].every(i => goals.has(i))) return;
    won = true;
    const old = records[level.value];
    const best = !old || pushes < old.pushes || (pushes === old.pushes && history.length < old.moves);
    if (best) {
      records[level.value] = { pushes, moves: history.length };
      try { localStorage.setItem(storage, JSON.stringify(records)); } catch { /* Storage unavailable. */ }
    }
    const last = Number(level.value) === freightLevels.length - 1;
    result.show({ heading: last ? 'Final depot loaded!' : 'Depot loaded!',
      summary: best ? 'New personal best for this depot.' : '',
      metrics: [['Pushes', pushes], ['Moves', history.length], ['Best pushes', records[level.value].pushes]],
      again: () => { if (!last) level.value = String(Number(level.value) + 1); start(); board.focus(); },
      action: last ? 'Replay final depot' : 'Load the next depot' });
  }

  for (const [, glyph, name, dx, dy] of directions) {
    const control = button(glyph, () => move(dx, dy));
    control.setAttribute('aria-label', name);
    controls.append(control);
  }
  const undo = button('Undo move', () => {
    const previous = history.pop();
    if (!previous) return;
    result.clear();
    won = false;
    player = previous.player;
    if (previous.from !== -1) {
      crates.delete(previous.to);
      crates.add(previous.from);
      pushes--;
    }
    draw();
    board.focus();
  });
  const restart = button('Restart depot', () => { start(); board.focus(); });
  board.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = directions.find(([key]) => key === event.key);
    if (direction) {
      event.preventDefault();
      move(direction[3], direction[4]);
    } else if (event.key.toLowerCase() === 'z') undo.click();
  });
  level.addEventListener('change', start);
  content.append(field('Depot', level), board, status, controls, undo, restart);
  start();
}
