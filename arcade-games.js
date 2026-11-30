import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

function brickRally(content) {
  const result = gameResults(content);
  const canvas = element('canvas', '', 'arcade-canvas');
  canvas.width = 600;
  canvas.height = 390;
  canvas.setAttribute('aria-label', 'Brick Rally playfield');
  const ctx = canvas.getContext('2d');
  const status = statusLine();
  const controls = element('div', '', 'control-row arcade-controls');
  const stages = 6;
  const palette = ['#fda6c8', '#cbbbff', '#83e8f0', '#9ef2b5', '#ffcd89'];
  const paddle = { x: 250, y: 356, width: 100, height: 12 };
  const ball = { x: 300, y: 347, dx: 0, dy: 0, radius: 7 };
  const keys = new Set();
  let bricks, stage = 1, lives = 3, score = 0, state = 'serve', raf = 0, previous = 0;
  let best = 0;
  try { best = Number(localStorage.getItem('gifts-brick-best')) || 0; } catch { /* Storage unavailable. */ }

  function build() {
    bricks = [];
    for (let row = 0; row < Math.min(7, 3 + stage); row++) {
      for (let col = 0; col < 9; col++) {
        if (stage === 2 && (row + col) % 4 === 0) continue;
        if (stage === 3 && row <= 1 && (col === 0 || col === 8)) continue;
        if (stage === 4 && Math.abs(col - 4) > row + 1) continue;
        if (stage === 5 && (col === 4 || Math.abs(col - 4) === (row % 4) + 1)) continue;
        if (stage === 6 && row % 2 === 1 && col % 2 === 0) continue;
        const hp = stage >= 4 && (row + col) % 3 === 0 ? 2 : 1;
        bricks.push({ x: 25 + 62 * col, y: 67 + 24 * row, color: palette[row % palette.length], hp });
      }
    }
  }
  function resetBall() {
    paddle.x = 250;
    ball.x = 300;
    ball.y = paddle.y - ball.radius - 1;
    ball.dx = ball.dy = 0;
  }
  function message() {
    start.textContent = ({ serve: 'Launch', playing: 'Pause', paused: 'Resume', between: 'Next stage', lost: 'Play again', won: 'Play again' })[state];
    status.textContent = `Stage ${stage}/${stages} · ${lives} ${lives === 1 ? 'ball' : 'balls'} left · Score ${score} · Best ${best}`;
  }
  function transition(next) {
    state = next;
    message();
    draw();
    if (next === 'lost' || next === 'won' || next === 'between') {
      result.show({ heading: { lost: 'Out of balls', won: 'All six stages cleared!', between: `Stage ${stage} cleared!` }[next],
        tone: next === 'lost' ? 'loss' : 'win',
        metrics: [['Score', score], ['Stages cleared', `${next === 'lost' ? stage - 1 : stage}/${stages}`], ['Best score', best]],
        again: begin, action: next === 'between' ? 'Continue to next stage' : 'Play another round' });
    }
  }
  function begin() {
    result.clear();
    if (state === 'playing') return transition('paused');
    if (state === 'paused') return transition('playing');
    if (state === 'won' || state === 'lost') {
      stage = 1;
      lives = 3;
      score = 0;
      build();
      resetBall();
    } else if (state === 'between') {
      stage++;
      lives = Math.min(5, lives + 1);
      build();
      resetBall();
    }
    ball.dx = (stage % 2 ? 1 : -1) * (110 + stage * 15);
    ball.dy = -250 - Math.min(stage, 4) * 25;
    transition('playing');
  }
  function setPaddle(x) {
    paddle.x = Math.max(6, Math.min(canvas.width - paddle.width - 6, x));
    if (state === 'serve') ball.x = paddle.x + paddle.width / 2;
  }
  function update(dt) {
    if (state === 'playing' || state === 'serve') {
      const direction = Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a'));
      if (direction) setPaddle(paddle.x + direction * 465 * dt);
    }
    if (state !== 'playing') return;
    const lastX = ball.x;
    const lastY = ball.y;
    ball.x += ball.dx * dt;
    ball.y += ball.dy * dt;
    if (ball.x < ball.radius || ball.x > canvas.width - ball.radius) {
      ball.x = Math.max(ball.radius, Math.min(canvas.width - ball.radius, ball.x));
      ball.dx *= -1;
    }
    if (ball.y < 47 + ball.radius) {
      ball.y = 47 + ball.radius;
      ball.dy = Math.abs(ball.dy);
    }
    if (ball.dy > 0 && ball.y + ball.radius >= paddle.y && lastY + ball.radius <= paddle.y &&
      ball.x >= paddle.x - ball.radius && ball.x <= paddle.x + paddle.width + ball.radius) {
      const hit = (ball.x - paddle.x - paddle.width / 2) / (paddle.width / 2);
      const speed = Math.min(470, Math.hypot(ball.dx, ball.dy) * 1.045);
      const angle = Math.abs(hit) < .11 ? .13 * (Math.sign(ball.dx) || 1) : Math.max(-1, Math.min(1, hit)) * 1.08;
      ball.dx = speed * Math.sin(angle);
      ball.dy = -speed * Math.cos(angle);
      ball.y = paddle.y - ball.radius;
    }
    for (const brick of bricks) {
      if (!brick.hp || ball.x + ball.radius < brick.x || ball.x - ball.radius > brick.x + 54 ||
        ball.y + ball.radius < brick.y || ball.y - ball.radius > brick.y + 16) continue;
      brick.hp--;
      if (lastY + ball.radius <= brick.y || lastY - ball.radius >= brick.y + 16) {
        ball.dy *= -1;
        ball.y = lastY;
      } else {
        ball.dx *= -1;
        ball.x = lastX;
      }
      score += (brick.hp ? 4 : 10) * stage;
      if (score > best) {
        best = score;
        try { localStorage.setItem('gifts-brick-best', String(best)); } catch { /* Storage unavailable. */ }
      }
      if (bricks.every(target => !target.hp)) transition(stage === stages ? 'won' : 'between');
      else message();
      break;
    }
    if (ball.y > canvas.height + ball.radius) {
      lives--;
      resetBall();
      transition(lives ? 'serve' : 'lost');
    }
  }
  function draw() {
    ctx.fillStyle = '#141429';
    ctx.fillRect(0, 0, 600, 390);
    ctx.strokeStyle = '#45416e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 47);
    ctx.lineTo(600, 47);
    ctx.stroke();
    ctx.fillStyle = '#e8defd';
    ctx.font = '700 18px system-ui';
    ctx.fillText(`STAGE ${stage}`, 24, 29);
    ctx.fillText(`SCORE ${score}`, 238, 29);
    ctx.fillText(`BALLS ${lives}`, 478, 29);
    for (const brick of bricks) {
      if (!brick.hp) continue;
      ctx.fillStyle = brick.color;
      ctx.fillRect(brick.x, brick.y, 54, 16);
      ctx.fillStyle = '#ffffff42';
      ctx.fillRect(brick.x, brick.y, 54, 3);
      if (brick.hp > 1) {
        ctx.fillStyle = '#292044';
        ctx.fillRect(brick.x + 17, brick.y + 7, 20, 3);
      }
    }
    ctx.fillStyle = '#b8fcdf';
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fill();
    if (state !== 'playing') {
      ctx.fillStyle = '#17142ce8';
      ctx.fillRect(130, 220, 340, 72);
      ctx.fillStyle = '#f5e9ff';
      ctx.textAlign = 'center';
      ctx.font = '700 24px system-ui';
      ctx.fillText(({ serve: 'Ready to rally?', paused: 'Paused', between: 'Stage cleared!', won: 'All stages cleared!', lost: 'Out of balls' })[state], 300, 265);
      ctx.textAlign = 'start';
    }
  }
  function animate(now) {
    const elapsed = previous ? Math.min(.045, (now - previous) / 1000) : 0;
    previous = now;
    if (state === 'playing' || (state === 'serve' && keys.size)) {
      for (let left = elapsed; left > 0; left -= .008) update(Math.min(left, .008));
      draw();
    }
    raf = requestAnimationFrame(animate);
  }
  function keydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) {
      event.preventDefault();
      keys.add(event.key);
    } else if (event.code === 'Space' && !event.repeat && !event.target.closest('button')) {
      event.preventDefault();
      begin();
    }
  }
  function keyup(event) { keys.delete(event.key); }
  function pauseOnHide() {
    keys.clear();
    if (state === 'playing') transition('paused');
  }
  const start = button('Launch', begin, 'button primary');
  controls.append(start);
  canvas.tabIndex = 0;
  canvas.addEventListener('pointermove', event => {
    if (!['serve', 'playing'].includes(state)) return;
    const area = canvas.getBoundingClientRect();
    setPaddle((event.clientX - area.left) / area.width * canvas.width - paddle.width / 2);
    if (state === 'serve') draw();
  });
  canvas.addEventListener('pointerdown', event => canvas.setPointerCapture(event.pointerId));
  content.append(element('p', 'Move with the arrow keys, mouse, or a swipe. Clear six stages. Striped bricks take two hits, and each stage clear earns one ball.'), canvas, controls, status);
  document.addEventListener('keydown', keydown);
  document.addEventListener('keyup', keyup);
  window.addEventListener('blur', pauseOnHide);
  build();
  resetBall();
  message();
  draw();
  raf = requestAnimationFrame(animate);
  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', pauseOnHide);
  };
}

const steps = [
  { name: 'Up', key: 'ArrowUp', glyph: '↑', x: 0, y: -1, wall: 1, reverse: 4 },
  { name: 'Right', key: 'ArrowRight', glyph: '→', x: 1, y: 0, wall: 2, reverse: 8 },
  { name: 'Down', key: 'ArrowDown', glyph: '↓', x: 0, y: 1, wall: 4, reverse: 1 },
  { name: 'Left', key: 'ArrowLeft', glyph: '←', x: -1, y: 0, wall: 8, reverse: 2 },
];

export function createMaze(size) {
  const board = Array(size * size).fill(15);
  const seen = new Set([0]);
  const route = [0];
  while (route.length) {
    const current = route.at(-1);
    const x = current % size;
    const y = Math.floor(current / size);
    const candidates = steps.map(step => ({ step, x: x + step.x, y: y + step.y }))
      .filter(move => move.x >= 0 && move.x < size && move.y >= 0 && move.y < size && !seen.has(move.x + size * move.y));
    if (!candidates.length) {
      route.pop();
      continue;
    }
    const move = candidates[Math.floor(Math.random() * candidates.length)];
    const next = move.x + size * move.y;
    board[current] &= ~move.step.wall;
    board[next] &= ~move.step.reverse;
    seen.add(next);
    route.push(next);
  }
  // Remove every bridge so a closed corridor can never force a single route.
  const walls = [];
  for (let i = 0; i < board.length; i++) {
    if (i % size < size - 1) walls.push([i, i + 1, steps[1]]);
    if (i + size < board.length) walls.push([i, i + size, steps[2]]);
  }
  function openWall([a, b, step]) {
    board[a] &= ~step.wall;
    board[b] &= ~step.reverse;
  }
  function bridges() {
    const entered = Array(board.length).fill(-1);
    const last = Array(board.length).fill(-1);
    const low = Array(board.length).fill(-1);
    const cuts = [];
    let time = 0;
    function visit(current, parent) {
      entered[current] = low[current] = time++;
      for (const step of steps) {
        if (board[current] & step.wall) continue;
        const next = current + step.x + size * step.y;
        if (next === parent) continue;
        if (entered[next] !== -1) low[current] = Math.min(low[current], entered[next]);
        else {
          visit(next, current);
          low[current] = Math.min(low[current], low[next]);
          if (low[next] > entered[current]) cuts.push(next);
        }
      }
      last[current] = time;
    }
    visit(0, -1);
    return cuts.map(child => [entered[child], last[child], entered]);
  }
  for (;;) {
    const [bridge] = bridges();
    if (!bridge) break;
    const [from, to, entered] = bridge;
    const inside = cell => entered[cell] >= from && entered[cell] < to;
    const alternatives = walls.filter(([a, b, step]) => (board[a] & step.wall) && inside(a) !== inside(b));
    openWall(alternatives[Math.floor(Math.random() * alternatives.length)]);
  }
  const junctions = () => board.filter(wallMask => [1, 2, 4, 8].filter(bit => wallMask & bit).length <= 1).length;
  for (const wall of shuffle(walls.filter(([a, , step]) => board[a] & step.wall))) {
    if (junctions() >= Math.ceil(board.length * .32)) break;
    if (wall.slice(0, 2).every(cell => [1, 2, 4, 8].filter(bit => board[cell] & bit).length < 2)) continue;
    openWall(wall);
  }
  return board;
}

function gemLabyrinth(content) {
  const result = gameResults(content);
  const canvas = element('canvas', '', 'arcade-canvas maze-canvas');
  canvas.width = canvas.height = 460;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Gem Labyrinth maze. Move with arrow keys.');
  const ctx = canvas.getContext('2d');
  const controls = element('div', '', 'control-row arcade-controls');
  const status = statusLine();
  let level = 1, board, gems, originalGems, visited, size, player, moves, completed, highlight, assisted;
  function setup() {
    size = 7 + 2 * level;
    board = createMaze(size);
    const regions = [[], [], [], []];
    for (let i = 1; i < board.length - 1; i++) {
      const east = i % size >= Math.floor(size / 2);
      const south = Math.floor(i / size) >= Math.floor(size / 2);
      regions[Number(east) + 2 * Number(south)].push(i);
    }
    gems = new Set(shuffle(regions).slice(0, 3).map(region => region[Math.floor(Math.random() * region.length)]));
    originalGems = new Set(gems);
    restartMaze();
  }
  function restartMaze() {
    result.clear();
    gems = new Set(originalGems);
    visited = new Set([0]);
    highlight = undefined;
    assisted = false;
    player = moves = 0;
    completed = false;
    next.disabled = true;
    next.textContent = level === 4 ? 'Play again' : 'Next maze';
    hint.disabled = false;
    update();
  }
  function update() {
    status.textContent = completed ? `Maze ${level} cleared in ${moves} moves!`
      : `Maze ${level}/4 · ${3 - gems.size}/3 gems · ${moves} moves${gems.size ? '' : ' · Exit unlocked'}`;
    const gap = 13;
    const cell = (460 - gap * 2) / size;
    ctx.fillStyle = '#11192d';
    ctx.fillRect(0, 0, 460, 460);
    ctx.strokeStyle = '#786dda';
    ctx.lineWidth = 2;
    board.forEach((walls, i) => {
      const x = gap + (i % size) * cell;
      const y = gap + Math.floor(i / size) * cell;
      if (visited.has(i)) {
        ctx.fillStyle = '#29304d';
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
      if (i === highlight) {
        ctx.fillStyle = '#7e6943';
        ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      }
      if (gems.has(i)) {
        ctx.fillStyle = '#ffbd86';
        ctx.beginPath();
        ctx.moveTo(x + .5 * cell, y + .2 * cell);
        ctx.lineTo(x + .78 * cell, y + .5 * cell);
        ctx.lineTo(x + .5 * cell, y + .8 * cell);
        ctx.lineTo(x + .22 * cell, y + .5 * cell);
        ctx.fill();
      }
      if (i === board.length - 1) {
        ctx.fillStyle = gems.size ? '#4b5266' : '#9bf0c8';
        ctx.fillRect(x + .22 * cell, y + .22 * cell, .56 * cell, .56 * cell);
      }
      if (i === player) {
        ctx.fillStyle = '#e2c9ff';
        ctx.beginPath();
        ctx.arc(x + cell / 2, y + cell / 2, cell * .24, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [bit, a, b, c, d] of [[1, 0, 0, 1, 0], [2, 1, 0, 1, 1], [4, 0, 1, 1, 1], [8, 0, 0, 0, 1]]) {
        if (!(walls & bit)) continue;
        ctx.beginPath();
        ctx.moveTo(x + cell * a, y + cell * b);
        ctx.lineTo(x + cell * c, y + cell * d);
        ctx.stroke();
      }
    });
  }
  function move(step) {
    if (completed || (board[player] & step.wall)) return;
    player += step.x + size * step.y;
    moves++;
    highlight = undefined;
    visited.add(player);
    gems.delete(player);
    completed = player === board.length - 1 && !gems.size;
    next.disabled = !completed;
    hint.disabled = completed;
    update();
    let bestMoves;
    if (completed && !assisted) {
      try {
        const key = 'gifts-maze-moves-' + level;
        const best = Number(localStorage.getItem(key)) || moves;
        if (moves <= best) localStorage.setItem(key, String(moves));
        bestMoves = Math.min(best, moves);
        status.textContent += ` · Best unaided: ${bestMoves} moves`;
      } catch { /* Storage unavailable. */ }
    }
    if (completed) result.show({ heading: level === 4 ? 'Labyrinth conquered!' : `Maze ${level} cleared!`,
      summary: assisted ? 'Solved with a hint.' : '',
      metrics: [['Gems', '3/3'], ['Moves', moves], ...(bestMoves ? [['Best unaided', bestMoves]] : [])],
      action: level === 4 ? 'Start a new labyrinth' : 'Continue to next maze', again: () => next.click() });
  }
  const hint = button('Show a turn', () => {
    const goal = gems.size ? gems : new Set([board.length - 1]);
    const queue = [player];
    const marked = new Map([[player, null]]);
    for (const current of queue) {
      if (goal.has(current)) {
        let child = current;
        while (marked.get(child)?.parent !== player) child = marked.get(child).parent;
        highlight = child;
        assisted = true;
        update();
        status.textContent += ' · Try moving ' + marked.get(child).step.name.toLowerCase() + '.';
        return;
      }
      for (const step of steps) {
        if (board[current] & step.wall) continue;
        const next = current + step.x + size * step.y;
        if (!marked.has(next)) {
          marked.set(next, { parent: current, step });
          queue.push(next);
        }
      }
    }
  });
  const next = button('Next maze', () => { level = level === 4 ? 1 : level + 1; setup(); }, 'button primary');
  for (const step of steps) {
    const control = button(step.glyph, () => move(step));
    control.setAttribute('aria-label', step.name);
    controls.append(control);
  }
  function keyboard(event) {
    const step = steps.find(candidate => candidate.key === event.key);
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    move(step);
  }
  document.addEventListener('keydown', keyboard);
  content.append(element('p', 'Collect all three gems, then reach the bottom-right exit. Use the arrow keys or onscreen controls.'), canvas, controls, status,
    next, hint, button('Restart maze', restartMaze), button('New maze', setup));
  setup();
  return () => document.removeEventListener('keydown', keyboard);
}

function signalSequence(content) {
  const result = gameResults(content);
  const signals = ['Sun', 'Moon', 'Star', 'Comet'];
  const symbols = ['☀', '☾', '✦', '☄'];
  const pace = select({ practice: 'Slow practice', standard: 'Standard', rapid: 'Rapid' });
  pace.value = 'standard';
  const bestKey = () => pace.value === 'standard' ? 'gifts-signal-best' : 'gifts-signal-best-' + pace.value;
  const status = statusLine();
  const panel = element('div', '', 'signal-board');
  let timer, sequence = [], index = 0, score = 0, state = 'ready', best = 0;
  try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { /* Storage unavailable. */ }
  const pads = signals.map((name, i) => {
    const pad = button(`${symbols[i]} ${name}`, () => play(i), 'signal-pad');
    panel.append(pad);
    return pad;
  });
  function flash(pad) {
    pads.forEach((node, i) => { node.dataset.lit = String(i === pad); });
  }
  function lock(value) { for (const pad of pads) pad.disabled = value; }
  function nextRound() {
    state = 'showing';
    index = 0;
    sequence.push(Math.floor(Math.random() * pads.length));
    lock(true);
    let count = 0;
    const profile = { practice: [460, 710, 9, 240], standard: [210, 460, 17, 170], rapid: [130, 310, 20, 125] }[pace.value];
    const hold = Math.max(profile[0], profile[1] - score * profile[2]);
    function show() {
      if (count === sequence.length) {
        state = 'guessing';
        status.textContent = `Repeat the ${sequence.length}-signal sequence.`;
        lock(false);
        return;
      }
      const pad = sequence[count++];
      status.textContent = `Watch: ${signals[pad]} · ${count}/${sequence.length}`;
      flash(pad);
      timer = setTimeout(() => {
        flash(-1);
        timer = setTimeout(show, profile[3]);
      }, hold);
    }
    status.textContent = 'Watch the sequence.';
    timer = setTimeout(show, 470);
  }
  function play(pad) {
    if (state !== 'guessing') return;
    clearTimeout(timer);
    flash(pad);
    if (pad !== sequence[index]) {
      state = 'over';
      start.disabled = false;
      pace.disabled = false;
      lock(true);
      status.textContent = `Expected ${signals[sequence[index]]}. Score ${score} · Best ${best}`;
      timer = setTimeout(() => flash(-1), 220);
      result.show({ heading: 'Sequence broken', summary: `The next signal was ${signals[sequence[index]]}.`,
        tone: 'loss', metrics: [['Sequences matched', score], ['Best streak', best]], again: () => start.click() });
      return;
    }
    index++;
    if (index === sequence.length) {
      score++;
      if (score > best) {
        best = score;
        try { localStorage.setItem(bestKey(), String(best)); } catch { /* Storage unavailable. */ }
      }
      state = 'showing';
      lock(true);
      status.textContent = `Correct · Score ${score} · Best ${best}`;
      timer = setTimeout(() => { flash(-1); nextRound(); }, 420);
    } else {
      status.textContent = `${index}/${sequence.length} correct`;
      timer = setTimeout(() => flash(-1), 155);
    }
  }
  const start = button('Start sequence', () => {
    result.clear();
    clearTimeout(timer);
    flash(-1);
    sequence = [];
    score = 0;
    start.disabled = true;
    pace.disabled = true;
    nextRound();
  }, 'button primary');
  function keyboard(event) {
    if (!event.repeat && /^[1-4]$/.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey) play(Number(event.key) - 1);
  }
  document.addEventListener('keydown', keyboard);
  lock(true);
  status.textContent = `Best ${best}`;
  pace.addEventListener('change', () => {
    result.clear();
    try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { best = 0; }
    status.textContent = `Best ${best}`;
  });
  const restart = button('End run', () => {
    clearTimeout(timer);
    state = 'ready';
    start.disabled = pace.disabled = false;
    flash(-1);
    lock(true);
    status.textContent = `Run ended · Score ${score} · Best ${best}`;
    result.show({ heading: 'Run complete', tone: 'even',
      metrics: [['Sequences matched', score], ['Best streak', best]], again: () => start.click() });
  });
  content.append(field('Pace', pace), element('p', 'Watch the signals, then repeat them in order. Use the tiles or keys 1–4.'), panel, start, restart, status);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('keydown', keyboard);
  };
}

export const arcadeGames = { brickRally, gemLabyrinth, signalSequence };
