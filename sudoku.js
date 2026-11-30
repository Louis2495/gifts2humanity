import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const all = 0x3fe;
const indices = Array.from({ length: 81 }, (_, i) => i);
const row = index => Math.floor(index / 9);
const col = index => index % 9;
const box = index => 3 * Math.floor(index / 27) + Math.floor(col(index) / 3);
const sameUnit = (a, b) => row(a) === row(b) || col(a) === col(b) || box(a) === box(b);

function solutionCount(givens) {
  const board = [...givens];
  const rows = new Uint16Array(9);
  const columns = new Uint16Array(9);
  const boxes = new Uint16Array(9);
  function toggle(index, bit) {
    rows[row(index)] ^= bit;
    columns[col(index)] ^= bit;
    boxes[box(index)] ^= bit;
  }
  board.forEach((digit, index) => { if (digit) toggle(index, 1 << digit); });
  function search() {
    let best = -1;
    let choices = 0;
    let shortest = 10;
    for (let i = 0; i < 81; i++) {
      if (board[i]) continue;
      const mask = all & ~(rows[row(i)] | columns[col(i)] | boxes[box(i)]);
      if (!mask) return 0;
      let count = 0;
      for (let bits = mask; bits; bits &= bits - 1) count++;
      if (count < shortest) {
        best = i;
        choices = mask;
        shortest = count;
        if (count === 1) break;
      }
    }
    if (best < 0) return 1;
    let total = 0;
    for (let bits = choices; bits && total < 2; bits &= bits - 1) {
      const bit = bits & -bits;
      board[best] = Math.log2(bit);
      toggle(best, bit);
      total += search();
      toggle(best, bit);
      board[best] = 0;
    }
    return total;
  }
  return search();
}

export function newSudoku(clues) {
  const order = () => shuffle([0, 1, 2]).flatMap(block => shuffle([0, 1, 2]).map(offset => 3 * block + offset));
  const rows = order();
  const columns = order();
  const numbers = shuffle(digits);
  const solution = rows.flatMap(r => columns.map(c => numbers[(r * 3 + Math.floor(r / 3) + c) % 9]));
  const givens = [...solution];
  let remaining = 81;
  for (const index of shuffle(indices)) {
    if (remaining === clues) break;
    givens[index] = 0;
    if (solutionCount(givens) === 1) remaining--;
    else givens[index] = solution[index];
  }
  return { givens, solution };
}

export function sudoku(content) {
  const result = gameResults(content);
  const sizes = { relaxed: 44, standard: 36, challenge: 29 };
  const difficulty = select({ relaxed: 'Relaxed · more clues', standard: 'Standard', challenge: 'Challenge · fewer clues' });
  difficulty.value = 'standard';
  const status = statusLine();
  const grid = element('div', '', 'sudoku');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Sudoku board');
  const history = [];
  const storage = 'gifts-sudoku-v2';
  function save() {
    try { localStorage.setItem(storage, JSON.stringify({ difficulty: difficulty.value, givens, solution, board, notes, selected, marking, history })); }
    catch { /* Storage unavailable. */ }
  }
  let givens, solution, board, notes, selected, marking = false, completed, marked = new Set();
  const cells = indices.map(index => button('', () => choose(index, false), 'sudoku-cell'));
  const pad = element('div', '', 'sudoku-pad');
  const numberButtons = digits.map(digit => button(String(digit), () => edit(digit), 'button'));
  pad.append(...numberButtons);
  const mode = button('Pencil marks', () => {
    marking = !marking;
    mode.setAttribute('aria-pressed', String(marking));
    status.textContent = marking ? 'Pencil marks on.' : 'Pencil marks off.';
    save();
  });
  mode.setAttribute('aria-pressed', 'false');
  const erase = button('Erase', () => edit(0));
  const undo = button('Undo', () => {
    const change = history.pop();
    if (!change) return;
    board[change.index] = change.value;
    notes[change.index] = change.notes;
    completed = false;
    result.clear();
    marked.clear();
    status.textContent = 'Move undone.';
    choose(change.index, false);
  });
  const hint = button('Hint', () => {
    if (givens[selected]) return;
    assign(solution[selected], 0);
    status.textContent = completed ? 'Sudoku solved!' : 'Hint filled the selected square.';
  });
  function draw() {
    cells.forEach((cell, index) => {
      const value = board[index];
      const pencil = digits.filter(digit => notes[index] & (1 << digit));
      cell.textContent = value || pencil.join(' ');
      cell.tabIndex = index === selected ? 0 : -1;
      cell.dataset.given = String(Boolean(givens[index]));
      cell.dataset.notes = String(!value && pencil.length > 0);
      cell.dataset.related = String(index !== selected && sameUnit(selected, index));
      cell.dataset.selected = String(index === selected);
      cell.dataset.error = String(marked.has(index));
      const label = value ? `${value}${givens[index] ? ', given' : ''}` : pencil.length ? `notes ${pencil.join(', ')}` : 'empty';
      cell.setAttribute('aria-label', `Row ${row(index) + 1}, column ${col(index) + 1}, ${label}`);
      cell.setAttribute('aria-pressed', String(index === selected));
    });
    const locked = completed || Boolean(givens[selected]);
    for (const key of [...numberButtons, erase, hint]) key.disabled = locked;
    undo.disabled = !history.length;
    save();
  }
  function choose(index, focus) {
    selected = index;
    draw();
    if (focus) cells[index].focus();
  }
  function assign(value, pencil) {
    if (value === board[selected] && pencil === notes[selected]) return;
    history.push({ index: selected, value: board[selected], notes: notes[selected] });
    board[selected] = value;
    notes[selected] = pencil;
    marked.clear();
    completed = board.every((digit, i) => digit === solution[i]);
    status.textContent = completed ? 'Sudoku solved!' : '';
    draw();
    if (completed) result.show({ heading: 'Sudoku solved!', metrics: [['Difficulty', difficulty.selectedOptions[0].textContent],
      ['Edits', history.length]], again: start, action: 'Play a new puzzle' });
  }
  function edit(digit) {
    if (completed || givens[selected]) return;
    if (marking && digit) {
      if (board[selected]) {
        status.textContent = 'Erase the number before adding pencil marks.';
        return;
      }
      assign(0, notes[selected] ^ (1 << digit));
    } else {
      assign(digit, 0);
    }
  }
  function check() {
    marked = new Set(indices.filter(index => board[index] && board[index] !== solution[index]));
    status.textContent = completed ? 'Sudoku solved!' : marked.size
      ? `${marked.size} ${marked.size === 1 ? 'entry needs' : 'entries need'} another look. Check the highlighted squares.`
      : 'All entries so far are correct.';
    draw();
  }
  function start() {
    result.clear();
    ({ givens, solution } = newSudoku(sizes[difficulty.value]));
    board = [...givens];
    notes = Array(81).fill(0);
    history.length = 0;
    marked.clear();
    completed = false;
    marking = false;
    mode.setAttribute('aria-pressed', 'false');
    status.textContent = '';
    choose(board.indexOf(0), false);
  }
  grid.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const offsets = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    if (offsets) {
      event.preventDefault();
      const r = Math.min(8, Math.max(0, row(selected) + offsets[0]));
      const c = Math.min(8, Math.max(0, col(selected) + offsets[1]));
      choose(9 * r + c, true);
    } else if (/^[1-9]$/.test(event.key) || ['Backspace', 'Delete', '0'].includes(event.key)) {
      event.preventDefault();
      edit(Number(event.key) || 0);
    }
  });
  const actions = element('div', '', 'control-row');
  actions.append(mode, erase, undo, hint, button('Check grid', check), button('New puzzle', start));
  grid.append(...cells);
  content.append(field('Difficulty', difficulty), grid, pad, actions, status);
  difficulty.addEventListener('change', start);
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    const digitsOnly = values => Array.isArray(values) && values.length === 81
      && values.every(value => Number.isInteger(value) && value >= 0 && value <= 9);
    if (saved && Object.hasOwn(sizes, saved.difficulty) && digitsOnly(saved.board) && digitsOnly(saved.givens)
        && digitsOnly(saved.solution) && saved.solution.every(Boolean)
        && saved.givens.every((given, i) => !given || given === saved.solution[i] && given === saved.board[i])
        && Array.isArray(saved.notes) && saved.notes.length === 81 && saved.notes.every(value => Number.isInteger(value) && value >= 0 && value <= 1022)
        && Number.isInteger(saved.selected) && saved.selected >= 0 && saved.selected < 81 && Array.isArray(saved.history)
        && saved.history.every(move => move && Number.isInteger(move.index) && move.index >= 0 && move.index < 81
          && !saved.givens[move.index] && Number.isInteger(move.value) && move.value >= 0 && move.value <= 9
          && Number.isInteger(move.notes) && move.notes >= 0 && move.notes <= 1022)) {
      ({ givens, solution, board, notes, selected } = saved);
      marking = Boolean(saved.marking);
      history.push(...saved.history);
      difficulty.value = saved.difficulty;
      completed = board.every((digit, index) => digit === solution[index]);
      mode.setAttribute('aria-pressed', String(marking));
      status.textContent = completed ? 'Sudoku solved!' : 'Saved puzzle restored.';
      draw();
      return;
    }
  } catch { /* Start fresh if the session is unavailable. */ }
  start();
}
