import { button, element, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';
import { rows, columns, vacant, winningCells, chooseColumn } from './connect-four-logic.js';

export function connectFour(content) {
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
  let board, current, won, done, worker;
  const tally = { red: 0, gold: 0, draws: 0 };
  const name = player => player === 1 ? 'Red' : 'Gold';
  const botTurn = () => mode.value !== 'local' && current === 2 && !done;

  function draw() {
    cells.forEach((disc, index) => {
      disc.dataset.player = board[index];
      disc.classList.toggle('connect-winning', won.includes(index));
      disc.parentElement.setAttribute('aria-label', board[index] ? name(board[index]) : 'Empty');
    });
    controls.forEach((drop, column) => { drop.disabled = done || botTurn() || vacant(board, column) < 0; });
    table.classList.toggle('connect-active', !done && !botTurn());
    if (won.length) status.textContent = mode.value !== 'local' && current === 1 ? 'You win as Red!' : `${name(current)} wins!`;
    else if (done) status.textContent = 'Draw. The board is full.';
    else if (botTurn()) status.textContent = 'Gold is thinking…';
    else status.textContent = `${name(current)} to move.`;
    score.textContent = `Red ${tally.red} · Gold ${tally.gold} · Draws ${tally.draws}`;
  }

  function drop(column) {
    const index = vacant(board, column);
    if (index < 0 || done) return;
    board[index] = current;
    won = winningCells(board, index);
    if (won.length) {
      done = true;
      if (current === 1) tally.red++;
      else tally.gold++;
    } else if (board.every(Boolean)) {
      done = true;
      tally.draws++;
    } else current = 3 - current;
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
    stopBot();
    board = Array(rows * columns).fill(0);
    current = 1;
    won = [];
    done = false;
    draw();
  }
  function clearScore() {
    tally.red = tally.gold = tally.draws = 0;
    start();
  }
  mode.addEventListener('change', clearScore);
  content.append(field('Players', mode), table, status, score, button('New round', start), button('Reset match', clearScore));
  start();
  return stopBot;
}
