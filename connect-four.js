import { gameResults } from './game-results.js';
import { button, element, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';
import { rows, columns, vacant, winningCells, chooseColumn } from './connect-four-logic.js';

export function connectFour(content) {
  const result = gameResults(content);
  const mode = select({ local: 'Two players', casual: 'Solo · Casual', standard: 'Solo · Standard', expert: 'Solo · Expert' });
  mode.value = 'standard';
  const status = statusLine();
  const score = element('p', '', 'description');
  const table = element('table', '', 'connect-table');
  table.setAttribute('aria-label', 'Connect Four board');
  const head = table.createTHead().insertRow();
  const controls = Array.from({ length: columns }, (_, column) => {
    const heading = element('th');
    heading.scope = 'col';
    const drop = button(String(column + 1), () => play(column), 'connect-drop');
    drop.setAttribute('aria-label', 'Drop in column ' + (column + 1));
    drop.addEventListener('keydown', event => {
      const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (!direction) return;
      event.preventDefault();
      for (let next = column + direction; next >= 0 && next < columns; next += direction) {
        if (!controls[next].disabled) return controls[next].focus();
      }
    });
    heading.append(drop);
    head.append(heading);
    return drop;
  });
  const body = table.createTBody();
  const cells = Array.from({ length: rows }, () => {
    const row = body.insertRow();
    return Array.from({ length: columns }, () => {
      const cell = row.insertCell();
      const disc = element('span', '', 'connect-disc');
      cell.append(disc);
      return disc;
    });
  }).flat();
  body.addEventListener('click', event => {
    const cell = event.target.closest('td');
    if (cell) play(cell.cellIndex);
  });
  let board, current, won, done, worker, moves;
  const tally = { red: 0, gold: 0, draws: 0 };
  const totals = element('p', '', 'description');
  const storage = () => 'gifts-connect-four-stats-' + mode.value;
  const undo = button('Undo turn', () => {
    stopBot();
    if (mode.value !== 'local' && moves.at(-1)?.player === 2 && moves.length > 1) board[moves.pop().index] = 0;
    const move = moves.pop();
    if (!move) return;
    board[move.index] = 0;
    current = move.player;
    won = [];
    done = false;
    draw();
    controls[move.index % columns].focus();
  });
  const name = player => player === 1 ? 'Red' : 'Gold';
  const botTurn = () => mode.value !== 'local' && current === 2 && !done;

  function draw() {
    cells.forEach((disc, index) => {
      disc.dataset.player = board[index];
      disc.classList.toggle('connect-winning', won.includes(index));
      disc.classList.toggle('connect-last', moves.at(-1)?.index === index);
      disc.parentElement.setAttribute('aria-label', board[index] ? name(board[index]) : 'Empty');
    });
    controls.forEach((drop, column) => { drop.disabled = done || botTurn() || vacant(board, column) < 0; });
    table.classList.toggle('connect-active', !done && !botTurn());
    if (won.length) status.textContent = mode.value !== 'local' && current === 1 ? 'You win as Red!' : `${name(current)} wins!`;
    else if (done) status.textContent = 'Draw. The board is full.';
    else if (botTurn()) status.textContent = 'Gold is thinking…';
    else status.textContent = `${name(current)} to move.`;
    score.textContent = `This match · Red ${tally.red} · Gold ${tally.gold} · Draws ${tally.draws}`;
    undo.disabled = done || !moves.length;
  }

  function drop(column) {
    const index = vacant(board, column);
    if (index < 0 || done) return;
    board[index] = current;
    moves.push({ index, player: current });
    won = winningCells(board, index);
    if (won.length) {
      done = true;
      if (current === 1) tally.red++;
      else tally.gold++;
    } else if (board.every(Boolean)) {
      done = true;
      tally.draws++;
    } else current = 3 - current;
    if (done) {
      const record = savedTotals();
      const key = won.length ? (current === 1 ? 'red' : 'gold') : 'draws';
      record[key]++;
      try { localStorage.setItem(storage(), JSON.stringify(record)); } catch { /* Storage unavailable. */ }
      showTotals(record);
      const local = mode.value === 'local';
      result.show({ heading: won.length ? (local ? `${name(current)} wins!` : current === 1 ? 'You win!' : 'Computer wins') : 'It’s a draw',
        tone: won.length ? (local || current === 1 ? 'win' : 'loss') : 'even',
        metrics: [['Red wins', tally.red], ['Gold wins', tally.gold], ['Draws', tally.draws]], again: start });
    }
    draw();
  }
  function stopBot() {
    worker?.terminate();
    worker = undefined;
  }
  function runBot(focusColumn) {
    const finish = column => {
      stopBot();
      if (!botTurn()) return;
      drop(Number.isInteger(column) && vacant(board, column) >= 0 ? column : chooseColumn(board, 'casual'));
      if (!done && document.activeElement === document.body) {
        (controls[focusColumn].disabled ? controls.find(control => !control.disabled) : controls[focusColumn])?.focus();
      }
    };
    try {
      const currentWorker = new Worker(new URL('./connect-four-worker.js', import.meta.url), { type: 'module' });
      worker = currentWorker;
      currentWorker.onmessage = event => { if (worker === currentWorker) finish(event.data); };
      currentWorker.onerror = () => { if (worker === currentWorker) finish(chooseColumn(board, 'casual')); };
      currentWorker.postMessage({ board, mode: mode.value });
    } catch {
      finish(chooseColumn(board, 'casual'));
    }
  }
  function play(column) {
    if (done || botTurn()) return;
    drop(column);
    if (botTurn()) runBot(column);
  }
  function start() {
    result.clear();
    stopBot();
    board = Array(rows * columns).fill(0);
    moves = [];
    current = 1;
    won = [];
    done = false;
    draw();
  }
  function savedTotals() {
    try {
      const record = JSON.parse(localStorage.getItem(storage()));
      if (record && ['red', 'gold', 'draws'].every(key => Number.isSafeInteger(record[key]) && record[key] >= 0)) return record;
    } catch { /* Storage unavailable. */ }
    return { red: 0, gold: 0, draws: 0 };
  }
  function showTotals(record) {
    totals.textContent = `All time on this mode · Red ${record.red} · Gold ${record.gold} · Draws ${record.draws}`;
  }
  function clearScore() {
    tally.red = tally.gold = tally.draws = 0;
    start();
    showTotals(savedTotals());
  }
  mode.addEventListener('change', clearScore);
  content.append(field('Players', mode), table, status, score, totals, undo, button('New round', start), button('Reset match', clearScore));
  clearScore();
  return stopBot;
}
