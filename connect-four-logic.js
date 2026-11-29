export const rows = 6;
export const columns = 7;
const size = rows * columns;
const order = [3, 2, 4, 1, 5, 0, 6];
const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];

export function vacant(board, column) {
  if (column < 0 || column >= columns) return -1;
  for (let index = size - columns + column; index >= 0; index -= columns) if (!board[index]) return index;
  return -1;
}

export function winningCells(board, index) {
  const piece = board[index];
  if (!piece) return [];
  const row = Math.floor(index / columns);
  const col = index % columns;
  for (const [dy, dx] of directions) {
    const run = [index];
    for (const sign of [-1, 1]) {
      for (let step = 1; step <= 3; step++) {
        const y = row + step * dy * sign;
        const x = col + step * dx * sign;
        const candidate = y * columns + x;
        if (x < 0 || x >= columns || y < 0 || y >= rows || board[candidate] !== piece) break;
        run.push(candidate);
      }
    }
    if (run.length >= 4) return run;
  }
  return [];
}

const windows = Array.from({ length: size }, (_, index) => {
  const row = Math.floor(index / columns);
  const col = index % columns;
  return directions.flatMap(([dy, dx]) => {
    const x = col + dx * 3;
    const y = row + dy * 3;
    return x >= 0 && x < columns && y >= 0 && y < rows
      ? [Array.from({ length: 4 }, (_, n) => index + n * (dy * columns + dx))] : [];
  });
}).flat();

function evaluate(board) {
  let score = 0;
  const weights = [0, 1, 8, 70, 20000];
  for (const window of windows) {
    let red = 0;
    let gold = 0;
    for (const index of window) {
      if (board[index] === 1) red++;
      if (board[index] === 2) gold++;
    }
    if (!red) score += weights[gold];
    if (!gold) score -= weights[red];
  }
  for (let index = 3; index < size; index += columns) score += board[index] === 2 ? 4 : board[index] === 1 ? -4 : 0;
  return score;
}

function search(board, player, depth, last, alpha, beta) {
  if (winningCells(board, last).length) return player === 1 ? 100000 + depth : -100000 - depth;
  if (!board.includes(0)) return 0;
  if (!depth) return evaluate(board);
  let best = player === 2 ? -Infinity : Infinity;
  for (const column of order) {
    const index = vacant(board, column);
    if (index < 0) continue;
    board[index] = player;
    const score = search(board, 3 - player, depth - 1, index, alpha, beta);
    board[index] = 0;
    if (player === 2) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseColumn(board, difficulty) {
  const allowed = order.filter(column => vacant(board, column) >= 0);
  if (!allowed.length) return -1;
  function immediate(player) {
    return allowed.find(column => {
      const index = vacant(board, column);
      board[index] = player;
      const won = winningCells(board, index).length;
      board[index] = 0;
      return won;
    });
  }
  const win = immediate(2);
  if (win !== undefined) return win;
  if (difficulty === 'casual') {
    const block = immediate(1);
    return block ?? allowed[Math.floor(Math.random() * allowed.length)];
  }
  let best = -Infinity;
  let move = allowed[0];
  for (const column of allowed) {
    const index = vacant(board, column);
    board[index] = 2;
    const score = search(board, 1, difficulty === 'expert' ? 6 : 4, index, best, Infinity);
    board[index] = 0;
    if (score > best) {
      best = score;
      move = column;
    }
  }
  return move;
}
