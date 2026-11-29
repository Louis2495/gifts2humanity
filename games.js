import { button, element, shuffle, statusLine } from './ui.js';
import { skyCourier } from './runner.js';

const words = [
  ['lantern', 'A portable source of light'], ['orchard', 'Fruit trees grow here'],
  ['compass', 'A pocket guide to north'], ['mosaic', 'A picture made of small pieces'],
  ['pebble', 'A small rounded stone'], ['harbor', 'Sheltered water for boats'],
  ['sequoia', 'A towering redwood relative'], ['breeze', 'A gentle wind'],
  ['thimble', 'Protects a finger while sewing'], ['ripple', 'A small wave on water'],
  ['sonnet', 'A fourteen-line poem'], ['quartz', 'A mineral found in many watches'],
  ['badger', 'A burrowing mammal'], ['willow', 'A tree with drooping branches'],
  ['jigsaw', 'A puzzle assembled from shaped pieces'], ['cobweb', 'A spider’s dusty handiwork'],
  ['walnut', 'A nut with a wrinkled kernel'], ['meadow', 'Grassy open ground'],
  ['prism', 'Can split white light into colors'], ['acorn', 'An oak tree’s seed'],
  ['raven', 'A large black bird'], ['fjord', 'A narrow sea inlet carved by glaciers'],
  ['marble', 'A stone sculptors polish'], ['flint', 'A stone that can strike sparks'],
];

function wordWorkshop(content) {
  let deck = shuffle(words);
  let answer, clue, done, score = 0;
  const letters = element('p', '', 'letter-rack');
  const hint = element('p');
  const status = statusLine();
  const form = element('form', '', 'control-row');
  const input = element('input');
  input.setAttribute('aria-label', 'Your answer');
  input.autocomplete = 'off';
  input.spellcheck = false;
  const submit = element('button', 'Check', 'button primary');
  const next = button('Next word', start);
  form.append(input, submit);
  function start() {
    if (!deck.length) deck = shuffle(words.filter(([word]) => word !== answer));
    [answer, clue] = deck.pop();
    let mixed;
    do { mixed = shuffle(answer).join(''); } while (mixed === answer);
    letters.textContent = mixed.toUpperCase().split('').join(' ');
    hint.textContent = clue;
    status.textContent = `Solved: ${score}`;
    input.value = '';
    input.disabled = submit.disabled = done = false;
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (done || !input.value.trim()) return;
    if (input.value.trim().toLowerCase() !== answer) {
      status.textContent = 'Try another arrangement.';
      input.select();
      return;
    }
    input.disabled = submit.disabled = done = true;
    status.textContent = `Correct! Solved: ${++score}`;
    next.focus();
  });
  content.append(letters, hint, form, status, button('Reveal', () => {
    if (done) return;
    status.textContent = `The word was ${answer.toUpperCase()}.`;
    input.disabled = submit.disabled = done = true;
    next.focus();
  }), next);
  start();
}

function squareBoard(content, size, play) {
  const board = element('div', '', 'board solo-board');
  board.style.setProperty('--size', size);
  const cells = Array.from({ length: size * size }, (_, index) => button('', () => play(index), 'cell'));
  board.append(...cells);
  content.append(board);
  return cells;
}

function matchGarden(content) {
  const faces = ['◆', '♣', '✿', '☀', '✦', '☾', '▲', '♥'];
  let deck, exposed, matches, moves, timeout;
  const status = statusLine();
  const cells = squareBoard(content, 4, play);
  function draw() {
    cells.forEach((cell, i) => {
      const matched = matches.has(deck[i]);
      const show = matched || exposed.includes(i);
      cell.textContent = show ? deck[i] : '?';
      cell.dataset.open = String(show);
      cell.disabled = matched;
      cell.setAttribute('aria-label', `Card ${i + 1}, ${show ? deck[i] : 'hidden'}${matched ? ', matched' : ''}`);
    });
    status.textContent = matches.size === faces.length
      ? `All pairs found in ${moves} turns!` : `${matches.size} of 8 pairs · ${moves} ${moves === 1 ? 'turn' : 'turns'}`;
  }
  function play(index) {
    if (exposed.length === 2 || exposed.includes(index) || matches.has(deck[index])) return;
    exposed.push(index);
    if (exposed.length === 2) {
      moves++;
      if (deck[exposed[0]] === deck[exposed[1]]) {
        matches.add(deck[index]);
        exposed = [];
      } else {
        timeout = setTimeout(() => { exposed = []; draw(); }, 850);
      }
    }
    draw();
  }
  function reset() {
    clearTimeout(timeout);
    deck = shuffle([...faces, ...faces]);
    exposed = [];
    matches = new Set();
    moves = 0;
    draw();
  }
  content.append(status, button('New board', reset));
  reset();
  return () => clearTimeout(timeout);
}

const neighbors = (index, size, diagonals = false) => {
  const row = Math.floor(index / size);
  const column = index % size;
  const offsets = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  if (diagonals) offsets.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  return offsets.map(([r, c]) => [row + r, column + c])
    .filter(([r, c]) => r >= 0 && r < size && c >= 0 && c < size)
    .map(([r, c]) => r * size + c);
};

function slideTiles(content) {
  const size = 4;
  const goal = Array.from({ length: 16 }, (_, i) => (i + 1) % 16);
  const status = statusLine();
  let tiles, moves, solved;
  const cells = squareBoard(content, size, move);
  function draw() {
    solved = tiles.every((tile, i) => tile === goal[i]);
    cells.forEach((cell, i) => {
      cell.textContent = tiles[i] || '';
      cell.disabled = solved || !tiles[i];
      cell.dataset.open = String(Boolean(tiles[i]));
      cell.setAttribute('aria-label', tiles[i] ? `Tile ${tiles[i]}` : 'Empty space');
    });
    status.textContent = solved ? `Solved in ${moves} moves!` : `${moves} ${moves === 1 ? 'move' : 'moves'}`;
  }
  function move(index) {
    const hole = tiles.indexOf(0);
    if (solved || !neighbors(hole, size).includes(index)) return;
    [tiles[hole], tiles[index]] = [tiles[index], tiles[hole]];
    moves++;
    draw();
    if (!solved) cells[hole].focus();
  }
  function reset() {
    tiles = [...goal];
    let last = -1;
    for (let i = 0; i < 31; i++) {
      const hole = tiles.indexOf(0);
      const next = shuffle(neighbors(hole, size).filter(index => index !== last))[0];
      [tiles[hole], tiles[next]] = [tiles[next], tiles[hole]];
      last = hole;
    }
    moves = 0;
    draw();
  }
  content.append(status, button('Shuffle', reset));
  reset();
}

function mineField(content) {
  const size = 8;
  const count = 9;
  const status = statusLine();
  let mines, revealed, flags, flagMode, outcome;
  const mode = button('Flag mode off', () => {
    flagMode = !flagMode;
    draw();
  });
  content.append(element('p', 'Reveal a square to see how many mines touch it, including diagonals. Use flag mode or right-click to mark a suspected mine.'));
  const cells = squareBoard(content, size, play);
  cells.forEach((cell, i) => cell.addEventListener('contextmenu', event => {
    event.preventDefault();
    flag(i);
  }));
  function draw() {
    mode.textContent = flagMode ? 'Flag mode on' : 'Flag mode off';
    mode.setAttribute('aria-pressed', String(flagMode));
    cells.forEach((cell, i) => {
      const open = revealed.has(i);
      const mined = outcome === 'lost' && mines.has(i);
      const nearby = open ? neighbors(i, size, true).filter(n => mines.has(n)).length : 0;
      cell.textContent = mined ? '✹' : open ? nearby || '' : flags.has(i) ? '⚑' : '';
      cell.dataset.open = String(open || mined);
      cell.disabled = Boolean(outcome);
      cell.setAttribute('aria-label', `Row ${Math.floor(i / size) + 1}, column ${i % size + 1}: ${mined ? 'mine' : open ? nearby + ' nearby mines' : flags.has(i) ? 'flagged' : 'hidden'}`);
    });
    status.textContent = outcome === 'won' ? 'Field cleared!' : outcome === 'lost' ? 'You hit a mine.' : `${flags.size} ${flags.size === 1 ? 'flag' : 'flags'} placed · ${count} mines`;
  }
  function flag(index) {
    if (outcome || revealed.has(index)) return;
    if (flags.has(index)) flags.delete(index);
    else flags.add(index);
    draw();
  }
  function play(index) {
    if (outcome) return;
    if (flagMode) return flag(index);
    if (flags.has(index) || revealed.has(index)) return;
    if (!mines) {
      const safe = new Set([index, ...neighbors(index, size, true)]);
      mines = new Set(shuffle(cells.map((_, i) => i).filter(i => !safe.has(i))).slice(0, count));
    }
    if (mines.has(index)) {
      outcome = 'lost';
    } else {
      const pending = [index];
      while (pending.length) {
        const square = pending.pop();
        if (revealed.has(square) || flags.has(square)) continue;
        revealed.add(square);
        const around = neighbors(square, size, true);
        if (!around.some(n => mines.has(n))) pending.push(...around);
      }
      if (revealed.size === cells.length - count) outcome = 'won';
    }
    draw();
  }
  function reset() {
    mines = null;
    revealed = new Set();
    flags = new Set();
    flagMode = false;
    outcome = '';
    draw();
  }
  content.append(status, mode, button('New field', reset));
  reset();
}

const pictures = [
  ['00100', '01110', '11111', '01110', '00100'],
  ['01110', '10001', '11111', '10101', '11111'],
  ['11011', '11111', '11111', '01110', '00100'],
  ['11111', '10001', '01110', '00100', '01110'],
  ['00100', '01110', '00100', '10101', '11111'],
  ['00100', '01110', '10101', '01110', '00100'],
];

function pictureGrid(content) {
  let deck = shuffle(pictures);
  let picture, filled, complete;
  const status = statusLine();
  const grid = element('div', '', 'picture-grid');
  const clue = line => (line.match(/1+/g) || []).map(run => run.length).join(' ') || '0';
  function start() {
    if (!deck.length) deck = shuffle(pictures.filter(entry => entry !== picture));
    picture = deck.pop();
    filled = Array(25).fill(false);
    complete = false;
    grid.replaceChildren(element('span'));
    for (let col = 0; col < 5; col++) {
      const text = clue(picture.map(row => row[col]).join(''));
      const label = element('span', text);
      label.id = 'picture-column-' + col;
      grid.append(label);
    }
    picture.forEach((row, r) => {
      const label = element('span', clue(row));
      label.id = 'picture-row-' + r;
      grid.append(label);
      for (let c = 0; c < 5; c++) {
        const index = r * 5 + c;
        const square = button('', () => {
          if (complete) return;
          filled[index] = !filled[index];
          square.setAttribute('aria-pressed', String(filled[index]));
          status.textContent = '';
        }, 'cell');
        square.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`);
        square.setAttribute('aria-describedby', `picture-row-${r} picture-column-${c}`);
        square.setAttribute('aria-pressed', 'false');
        grid.append(square);
      }
    });
    status.textContent = '';
  }
  const directions = element('p', 'Each clue gives the lengths of filled groups in order. Leave at least one blank square between groups. A zero means the row or column is empty.');
  content.append(directions, grid, status, button('Check picture', () => {
    const rows = Array.from({ length: 5 }, (_, r) => filled.slice(r * 5, r * 5 + 5).map(Number).join(''));
    const column = (grid, c) => grid.map(row => row[c]).join('');
    complete = rows.every((row, i) => clue(row) === clue(picture[i])
      && clue(column(rows, i)) === clue(column(picture, i)));
    status.textContent = complete ? 'Picture complete!' : 'Some squares still need changing.';
  }), button('New picture', start));
  start();
}

function targetPractice(content) {
  const total = 12;
  const status = statusLine();
  let index, clicks, start, hits;
  const cells = squareBoard(content, 4, play);
  function draw() {
    cells.forEach((cell, i) => {
      cell.textContent = i === index ? '✦' : '';
      cell.dataset.open = String(i === index);
      cell.disabled = index < 0;
      cell.setAttribute('aria-label', `Square ${i + 1}${i === index ? ', target' : ''}`);
    });
  }
  function play(i) {
    clicks++;
    if (i !== index) return;
    hits++;
    if (hits === total) {
      index = -1;
      status.textContent = `${((performance.now() - start) / 1000).toFixed(1)} seconds · ${Math.round(total / clicks * 100)}% accuracy`;
    } else {
      index = (index + 1 + Math.floor(Math.random() * 15)) % 16;
      status.textContent = `${hits} of ${total} targets`;
    }
    draw();
  }
  function reset() {
    index = Math.floor(Math.random() * 16);
    clicks = hits = 0;
    start = performance.now();
    draw();
    status.textContent = `0 of ${total} targets`;
  }
  index = -1;
  draw();
  content.append(status, button('Start round', reset));
}

const sudokuPuzzles = [
  '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
  '003020600900305001001806400008102900700000008006708200002609500800203009005010300',
  '200080300060070084030500209000105408000000000402706000301007040720040060004010003',
];

function sudoku(content) {
  const grid = element('div', '', 'sudoku');
  const status = statusLine();
  let deck = shuffle(sudokuPuzzles);
  let current, cells;
  const digits = '123456789';
  function start() {
    if (!deck.length) deck = shuffle(sudokuPuzzles.filter(puzzle => puzzle !== current));
    current = deck.pop();
    const permuted = shuffle(digits);
    cells = [...current].map((digit, index) => {
      const cell = element('input');
      cell.inputMode = 'numeric';
      cell.maxLength = 1;
      cell.autocomplete = 'off';
      cell.readOnly = digit !== '0';
      cell.value = digit === '0' ? '' : permuted[Number(digit) - 1];
      cell.setAttribute('aria-label', `Row ${Math.floor(index / 9) + 1}, column ${index % 9 + 1}${cell.readOnly ? ', given' : ''}`);
      cell.addEventListener('input', () => {
        cell.value = cell.value.replace(/[^1-9]/g, '');
        status.textContent = '';
      });
      return cell;
    });
    grid.replaceChildren(...cells);
    status.textContent = '';
  }
  function check() {
    const values = cells.map(cell => cell.value);
    for (let index = 0; index < 9; index++) {
      const row = values.slice(index * 9, index * 9 + 9);
      const col = values.filter((_, i) => i % 9 === index);
      const box = values.filter((_, i) => Math.floor(i / 27) * 3 + Math.floor(i % 9 / 3) === index);
      if ([row, col, box].some(group => new Set(group.filter(Boolean)).size < group.filter(Boolean).length)) {
        status.textContent = 'There is a repeated number in a row, column, or box.';
        return;
      }
    }
    status.textContent = values.includes('') ? 'No repeats so far. Keep filling the grid.' : 'Sudoku solved!';
  }
  content.append(grid, status, button('Check grid', check), button('New puzzle', start));
  start();
}

export const games = { sudoku, wordWorkshop, skyCourier, matchGarden, slideTiles, mineField, pictureGrid, targetPractice };
