import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { skyCourier } from './runner.js?v=c8229bcb4d1d';
import { field, select } from './tool-ui.js';
import { sudoku } from './sudoku.js?v=4b767c24be71';
import { pictureGrid } from './picture-grid.js?v=c052f6099d0a';
import { lightsSolution } from './puzzle-hints.js';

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
  ['atlas', 'A book full of maps'], ['cedar', 'A tree with pleasantly scented wood'],
  ['linen', 'Fabric made from flax'], ['frost', 'Ice crystals that settle on cold surfaces'],
  ['cabin', 'A small house in the woods'], ['coral', 'A reef-building ocean animal'],
  ['sleet', 'A mixture of rain and ice pellets'], ['quill', 'A feather once used as a pen'],
  ['plaid', 'Fabric patterned with crossing bands'], ['cider', 'A drink made from pressed apples'],
  ['torch', 'A source of light carried by hand'], ['finch', 'A small seed-eating bird'],
  ['basil', 'A fragrant herb used in pesto'], ['cliff', 'A steep face of rock'],
  ['caravan', 'A group traveling together across a desert'], ['fossil', 'The preserved remains of ancient life'],
  ['hammock', 'A hanging bed often made of rope'], ['monsoon', 'A seasonal wind that can bring heavy rains'],
  ['nectarine', 'A smooth-skinned relative of the peach'], ['sandstone', 'Rock formed from compacted grains of sand'],
  ['kaleidoscope', 'A tube of mirrors that makes changing patterns'], ['constellation', 'A named pattern of stars'],
  ['observatory', 'A building fitted for watching the sky'], ['archipelago', 'A group of islands'],
  ['periscope', 'Lets you see over an obstacle with mirrors'], ['metronome', 'Keeps a steady beat for musicians'],
  ['avalanche', 'A large mass of snow sliding downhill'], ['silhouette', 'A dark outline against a brighter background'],
  ['chrysalis', 'The protective stage between caterpillar and butterfly'], ['watercolor', 'A painting medium thinned with water'],
  ['greenhouse', 'A glass structure for growing plants'], ['barometer', 'Measures the pressure of the air'],
  ['labyrinth', 'A winding network of paths'], ['trebuchet', 'A historical catapult powered by a counterweight'],
  ['cardamom', 'An aromatic spice found in chai'], ['telescope', 'Makes distant objects appear closer'],

  ['amber', 'Fossilized tree resin that sometimes traps insects'], ['agave', 'A spiky plant used to make tequila'],
  ['anvil', 'The heavy metal block a blacksmith works on'], ['apron', 'A garment that protects clothes while cooking'],
  ['birch', 'A tree often recognized by papery white bark'], ['bogey', 'In golf, one stroke over par'],
  ['carob', 'A pod sometimes ground as a cocoa substitute'], ['chaff', 'The husks separated from grain'],
  ['cumin', 'An earthy spice often found in chili powder'], ['dowel', 'A wooden pin used to join pieces'],
  ['egret', 'A long-legged white heron'], ['fable', 'A short story that teaches a lesson'],
  ['gourd', 'A hard-shelled squash that can be dried into a vessel'],
  ['heron', 'A long-necked wading bird'], ['inlet', 'A narrow strip of water cutting into land'],
  ['joust', 'A contest between mounted knights with lances'], ['kiosk', 'A small freestanding shop or service booth'],
  ['ledge', 'A narrow horizontal shelf on a rock face'], ['maple', 'A tree whose sap can be boiled into syrup'],
  ['oasis', 'A fertile spot around water in a desert'],
  ['orbit', 'The path of an object traveling around another'], ['pesto', 'A sauce of basil, nuts, cheese, and oil'],
  ['quail', 'A small ground-dwelling game bird'], ['reeds', 'Tall grassy plants found along water'],
  ['shoal', 'A shallow area in a river or sea'], ['spool', 'A cylinder for winding thread'],
  ['tulip', 'A spring flower often shaped like a cup'], ['ulna', 'The forearm bone on the little-finger side'],
  ['vapor', 'The gas form of a substance usually liquid or solid'], ['waltz', 'A ballroom dance in triple time'],
  ['zephyr', 'A soft, gentle breeze'], ['acoustic', 'Relating to sound, or to music without electric amplification'],
  ['chromatic', 'Using all twelve semitones in an octave'], ['evergreen', 'A plant that keeps its leaves through winter'],
  ['granite', 'A hard igneous rock with visible mineral grains'], ['horizon', 'The line where earth and sky seem to meet'],
  ['kilowatt', 'A unit of power equal to a thousand watts'], ['limestone', 'A sedimentary rock made mostly of calcium carbonate'],
  ['migration', 'Seasonal movement from one region to another'], ['narrative', 'A spoken or written account of connected events'],
  ['porcelain', 'A fine, hard ceramic fired at high temperature'], ['radiator', 'A device that gives off heat into a room'],
  ['semaphore', 'A visual signaling system using flags or movable arms'], ['tributary', 'A stream that flows into a larger river'],
  ['ultraviolet', 'Radiation just beyond the violet end of visible light'], ['watershed', 'Land that drains to the same river or lake'],

];

function wordWorkshop(content) {
  const result = gameResults(content);
  const difficulty = select({ mixed: 'Mixed lengths', short: 'Short · 5–6 letters', long: 'Long · 7 or more letters' });
  const round = select({ 10: '10 words', 20: '20 words', all: 'Full deck' });
  const letters = element('p', '', 'letter-rack');
  const clueText = element('p');
  const status = statusLine();
  const tally = element('p', '', 'description');
  const form = element('form', '', 'control-row');
  const input = element('input');
  input.setAttribute('aria-label', 'Your answer');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.autocapitalize = 'none';
  const submit = element('button', 'Check', 'button primary');
  const next = button('Next word', () => {
    start();
    input.focus();
  });
  const hint = button('First-letter hint', () => {
    clueText.textContent = `${clue} · Starts with ${answer[0].toUpperCase()}`;
    usedHint = true;
    hint.disabled = true;
  });
  const reveal = button('Reveal word', () => finish(false));
  let deck, answer, clue, done, score, streak, longest, best, usedHint, attempted, total;
  form.append(input, submit);
  function updateTally() {
    tally.textContent = `Word ${Math.min(total, attempted + (done ? 0 : 1))}/${total} · Solved ${score} · Streak ${streak} · Best ${best}`;
  }
  function start() {
    if (!deck.length) {
      letters.textContent = 'Round complete';
      clueText.textContent = 'Start a new round to play more.';
      status.textContent = `You solved ${score} words.`;
      input.disabled = submit.disabled = hint.disabled = reveal.disabled = next.disabled = true;
      result.show({ heading: score === total ? 'Every word solved!' : 'Word round complete',
        tone: score ? 'win' : 'even', metrics: [['Words solved', `${score}/${total}`],
          ['Longest unaided streak', longest], ['Personal best', best]], again: restartRound });
      return;
    }
    [answer, clue] = deck.pop();
    let mixed;
    do { mixed = shuffle(answer).join(''); } while (mixed === answer);
    letters.textContent = mixed.toUpperCase().split('').join(' ');
    clueText.textContent = clue;
    status.textContent = '';
    input.value = '';
    usedHint = false;
    input.disabled = submit.disabled = hint.disabled = reveal.disabled = done = false;
    next.disabled = true;
    updateTally();
  }
  function restartRound() {
    result.clear();
    const mode = difficulty.value;
    deck = shuffle(words.filter(([word]) => mode === 'mixed' || (mode === 'short' ? word.length <= 6 : word.length >= 7)));
    if (round.value !== 'all') deck = deck.slice(0, Number(round.value));
    total = deck.length;
    attempted = score = streak = longest = 0;
    try { best = Number(localStorage.getItem('gifts-word-best-' + mode)) || 0; }
    catch { best = 0; }
    start();
  }
  function finish(correct) {
    done = input.disabled = submit.disabled = hint.disabled = reveal.disabled = true;
    attempted++;
    if (correct) score++;
    streak = correct && !usedHint ? streak + 1 : 0;
    longest = Math.max(longest, streak);
    if (streak > best) {
      best = streak;
      try { localStorage.setItem('gifts-word-best-' + difficulty.value, String(best)); } catch { /* Storage unavailable. */ }
    }
    status.textContent = correct ? `Correct! ${answer.toUpperCase()}` : `The word was ${answer.toUpperCase()}.`;
    updateTally();
    next.disabled = false;
    next.focus();
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (done || !input.value.trim()) return;
    if (input.value.trim().toLowerCase() !== answer) {
      status.textContent = 'Try another arrangement.';
      input.select();
      return;
    }
    finish(true);
  });
  const restart = button('New round', restartRound);
  content.append(field('Word length', difficulty), field('Round length', round), letters, clueText, form, status, tally, hint, reveal, next, restart);
  difficulty.addEventListener('change', restartRound);
  round.addEventListener('change', restartRound);
  restartRound();
}

function squareBoard(content, size, play) {
  const board = element('div', '', 'board solo-board');
  board.style.setProperty('--size', size);
  const cells = Array.from({ length: size * size }, (_, index) => button('', () => play(index), 'cell'));
  board.append(...cells);
  content.append(board);
  return cells;
}

const winningLines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winningLine = (board, mark) => winningLines.find(line => line.every(index => board[index] === mark));
const emptyCells = board => board.flatMap((mark, index) => mark ? [] : [index]);

function evaluate(board, mark, depth) {
  if (winningLine(board, 'O')) return 10 - depth;
  if (winningLine(board, 'X')) return depth - 10;
  const choices = emptyCells(board);
  if (!choices.length) return 0;
  const scores = choices.map(index => {
    board[index] = mark;
    const score = evaluate(board, mark === 'X' ? 'O' : 'X', depth + 1);
    board[index] = '';
    return score;
  });
  return mark === 'O' ? Math.max(...scores) : Math.min(...scores);
}

function ticTacToe(content) {
  const result = gameResults(content);
  const mode = select({ relaxed: 'Solo · Casual', expert: 'Solo · Expert', local: 'Two players' });
  const status = statusLine();
  const tally = element('p', '', 'description');
  let marks, current, done, wins, history;
  const undo = button('Undo turn', () => {
    if (mode.value !== 'local' && history.at(-1)?.mark === 'O') marks[history.pop().index] = '';
    const previous = history.pop();
    if (!previous) return;
    marks[previous.index] = '';
    current = previous.mark;
    status.textContent = `${current} to move.`;
    draw();
    cells[previous.index].focus();
  });
  content.append(field('Players', mode));
  const cells = squareBoard(content, 3, play);
  function draw() {
    const line = winningLine(marks, 'X') || winningLine(marks, 'O');
    cells.forEach((cell, i) => {
      cell.textContent = marks[i];
      cell.disabled = done || Boolean(marks[i]);
      cell.dataset.winning = String(Boolean(line?.includes(i)));
      cell.setAttribute('aria-label', `Square ${i + 1}, ${marks[i] || 'empty'}`);
    });
    undo.disabled = !history.length || done;
    tally.textContent = `X: ${wins.X} · O: ${wins.O} · Draws: ${wins.draw}`;
  }
  function move(index, mark) {
    marks[index] = mark;
    history.push({ index, mark });
    if (winningLine(marks, mark)) {
      wins[mark]++;
      status.textContent = `${mark} wins!`;
      done = true;
      const versusBot = mode.value !== 'local';
      result.show({ heading: versusBot ? (mark === 'X' ? 'You win!' : 'Computer wins') : `${mark} wins!`,
        tone: versusBot && mark === 'O' ? 'loss' : 'win',
        metrics: [['X wins', wins.X], ['O wins', wins.O], ['Draws', wins.draw]], again: reset });
    } else if (marks.every(Boolean)) {
      wins.draw++;
      status.textContent = 'Draw.';
      done = true;
      result.show({ heading: 'It’s a draw', tone: 'even',
        metrics: [['Moves', history.length], ['X wins', wins.X], ['O wins', wins.O]], again: reset });
    } else {
      current = mark === 'X' ? 'O' : 'X';
      status.textContent = `${current} to move.`;
    }
  }
  function play(index) {
    if (done || marks[index]) return;
    move(index, current);
    if (!done && mode.value !== 'local') {
      const shuffled = shuffle(emptyCells(marks));
      let choice = shuffled[0];
      if (mode.value === 'expert' || Math.random() < .65) {
        let best = -Infinity;
        for (const candidate of shuffled) {
          marks[candidate] = 'O';
          const score = evaluate(marks, 'X', 1);
          marks[candidate] = '';
          if (score > best) {
            best = score;
            choice = candidate;
          }
        }
      }
      move(choice, 'O');
    }
    draw();
    if (!done) cells.find(cell => !cell.disabled)?.focus();
  }
  function reset() {
    result.clear();
    marks = Array(9).fill('');
    history = [];
    current = 'X';
    done = false;
    status.textContent = mode.value === 'local' ? 'X to move.' : 'You play X. Your move.';
    draw();
  }
  function resetMatch() {
    wins = { X: 0, O: 0, draw: 0 };
    reset();
  }
  mode.addEventListener('change', resetMatch);
  content.append(status, tally, undo, button('Play again', reset), button('Reset scores', resetMatch));
  resetMatch();
}

function matchGarden(content) {
  const result = gameResults(content);
  const faces = ['◆', '♣', '✿', '☀', '✦', '☾', '▲', '♥', '♫', '⚑', '☂', '✚', '⌂', '◉', '☕', '☁', '✶', '⬟'];
  const size = select({ 4: '4 × 4 · 8 pairs', 6: '6 × 6 · 18 pairs' });
  const pace = select({ standard: 'Standard · 850 ms', relaxed: 'Relaxed · 1.4 s', rapid: 'Rapid · 450 ms' });
  const delay = () => ({ standard: 850, relaxed: 1400, rapid: 450 })[pace.value];
  const bestKey = () => 'gifts-match-best-' + size.value + (pace.value === 'standard' ? '' : '-' + pace.value);
  const status = statusLine();
  const board = element('div');
  let cards, cells, deck, exposed, matches, moves, timeout, best;
  function draw() {
    cells.forEach((cell, i) => {
      const matched = matches.has(deck[i]);
      const show = matched || exposed.includes(i);
      cell.textContent = show ? deck[i] : '?';
      cell.dataset.open = String(show);
      cell.dataset.winning = String(matched);
      cell.disabled = matched;
      cell.setAttribute('aria-label', `Card ${i + 1}, ${show ? deck[i] : 'hidden'}${matched ? ', matched' : ''}`);
    });
    status.textContent = matches.size === cards.length
      ? `All pairs found in ${moves} turns · Best: ${best} turns`
      : `${matches.size} of ${cards.length} pairs · ${moves} ${moves === 1 ? 'turn' : 'turns'}${best ? ` · Best: ${best}` : ''}`;
  }
  function play(index) {
    if (exposed.length === 2 || exposed.includes(index) || matches.has(deck[index])) return;
    exposed.push(index);
    if (exposed.length === 2) {
      moves++;
      if (deck[exposed[0]] === deck[exposed[1]]) {
        matches.add(deck[index]);
        exposed = [];
        if (matches.size === cards.length) {
          const personalBest = !best || moves < best;
          if (personalBest) {
            best = moves;
            try { localStorage.setItem(bestKey(), String(best)); } catch { /* Storage may be disabled. */ }
          }
          result.show({ heading: 'All pairs found!',
            summary: personalBest ? 'New personal best for this board size and pace.' : '',
            metrics: [['Pairs', cards.length], ['Turns', moves], ['Best turns', best]], again: reset });
        }
      } else {
        timeout = setTimeout(() => { exposed = []; draw(); }, delay());
      }
    }
    draw();
  }
  function reset() {
    result.clear();
    clearTimeout(timeout);
    const edge = Number(size.value);
    cards = faces.slice(0, edge * edge / 2);
    deck = shuffle([...cards, ...cards]);
    exposed = [];
    matches = new Set();
    moves = 0;
    try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { best = 0; }
    board.replaceChildren();
    cells = squareBoard(board, edge, play);
    draw();
  }
  content.append(field('Board size', size), field('Memory pace', pace), board, status, button('New board', reset));
  size.addEventListener('change', reset);
  pace.addEventListener('change', reset);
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

function lights(content) {
  const result = gameResults(content);
  const level = select({ 3: '3 × 3', 4: '4 × 4', 5: '5 × 5' });
  level.value = '4';
  const board = element('div');
  const status = statusLine();
  const history = [];
  let size, lights, initial, cells, assisted;
  const hint = button('Show a move', () => {
    const first = lightsSolution(lights, size)?.[0];
    if (first === undefined) return;
    assisted = true;
    for (const cell of cells) cell.classList.remove('puzzle-hint');
    cells[first].classList.add('puzzle-hint');
    cells[first].focus();
    status.textContent = `Try Light ${first + 1}. It is part of a solution.`;
  });
  function toggle(index) {
    for (const cell of [index, ...neighbors(index, size)]) lights[cell] = !lights[cell];
  }
  function draw() {
    const solved = !lights.includes(true);
    cells.forEach((cell, i) => {
      cell.textContent = lights[i] ? '●' : '○';
      cell.disabled = solved;
      cell.classList.remove('puzzle-hint');
      cell.setAttribute('aria-pressed', String(lights[i]));
      cell.setAttribute('aria-label', `Light ${i + 1}`);
    });
    status.textContent = solved ? `Solved in ${history.length} moves!` : `Moves: ${history.length}`;
    undo.disabled = !history.length;
    hint.disabled = solved;
    let bestMoves;
    if (solved && !assisted) {
      try {
        const key = 'gifts-lights-best-' + size;
        const best = Number(localStorage.getItem(key)) || history.length;
        if (history.length <= best) localStorage.setItem(key, String(history.length));
        bestMoves = Math.min(best, history.length);
        status.textContent += ` · Best ${bestMoves} moves`;
      } catch { /* Storage unavailable. */ }
    }
    if (solved) result.show({ heading: 'Lights out!',
      metrics: [['Moves', history.length], ['Board', `${size} × ${size}`], ...(bestMoves ? [['Best unaided', bestMoves]] : [])],
      summary: assisted ? 'Solved with a hint.' : '', again: start, action: 'Play a new puzzle' });
    else result.clear();
  }
  function play(index) {
    toggle(index);
    history.push(index);
    draw();
  }
  function replay() {
    lights = [...initial];
    history.length = 0;
    assisted = false;
    draw();
  }
  function start() {
    size = Number(level.value);
    const positions = Array.from({ length: size * size }, (_, i) => i);
    do {
      lights = Array(size * size).fill(false);
      for (const index of shuffle(positions).slice(0, size * 2)) toggle(index);
    } while (!lights.includes(true));
    initial = [...lights];
    board.replaceChildren();
    cells = squareBoard(board, size, play);
    replay();
  }
  const undo = button('Undo', () => {
    if (!history.length) return;
    toggle(history.pop());
    draw();
  });
  content.append(field('Board size', level), board, status, undo, hint, button('Restart board', replay), button('New puzzle', start));
  level.addEventListener('change', start);
  start();
}

function slideTiles(content) {
  const result = gameResults(content);
  const difficulty = select({ 3: '3 × 3', 4: '4 × 4', 5: '5 × 5' });
  difficulty.value = '4';
  const status = statusLine();
  const board = element('div');
  const target = element('details');
  const reference = element('div', '', 'slide-reference');
  target.append(element('summary', 'View solved layout'), reference);
  let size, goal, tiles, original, solved, cells;
  const history = [];
  function draw() {
    solved = tiles.every((tile, i) => tile === goal[i]);
    cells.forEach((cell, i) => {
      cell.textContent = tiles[i] || '';
      cell.disabled = !tiles[i];
      cell.dataset.open = String(Boolean(tiles[i]));
      cell.setAttribute('aria-label', tiles[i] ? `Tile ${tiles[i]}` : 'Empty space');
    });
    const moves = history.length;
    undo.disabled = !moves;
    const inPlace = tiles.filter((tile, i) => tile && tile === goal[i]).length;
    status.textContent = solved ? `Solved in ${moves} moves!` : `${moves} ${moves === 1 ? 'move' : 'moves'} · ${inPlace}/${tiles.length - 1} tiles in place`;
    let bestMoves;
    if (solved) {
      try {
        const key = 'gifts-slide-best-' + size;
        const best = Number(localStorage.getItem(key)) || moves;
        if (moves <= best) localStorage.setItem(key, String(moves));
        bestMoves = Math.min(best, moves);
        status.textContent += ` · Best ${bestMoves} moves`;
      } catch { /* Storage unavailable. */ }
    }
    if (solved) result.show({ heading: 'Puzzle solved!',
      metrics: [['Moves', moves], ['Board', `${size} × ${size}`], ...(bestMoves ? [['Best moves', bestMoves]] : [])],
      again: shuffleBoard, action: 'Play a new puzzle' });
    else result.clear();
  }
  function move(index) {
    const hole = tiles.indexOf(0);
    if (solved || !neighbors(hole, size).includes(index)) return;
    [tiles[hole], tiles[index]] = [tiles[index], tiles[hole]];
    history.push(hole);
    draw();
    cells[hole].focus();
  }
  function replay() {
    tiles = [...original];
    history.length = 0;
    draw();
  }
  function shuffleBoard() {
    size = Number(difficulty.value);
    goal = Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size));
    original = [...goal];
    reference.style.setProperty('--size', size);
    reference.replaceChildren(...goal.map(number => element('span', number ? String(number) : '')));
    target.open = false;
    let last = -1;
    const steps = { 3: 17, 4: 47, 5: 97 }[size];
    for (let i = 0; i < steps; i++) {
      const hole = original.indexOf(0);
      const next = shuffle(neighbors(hole, size).filter(index => index !== last))[0];
      [original[hole], original[next]] = [original[next], original[hole]];
      last = hole;
    }
    board.replaceChildren();
    cells = squareBoard(board, size, move);
    replay();
  }
  board.addEventListener('keydown', event => {
    const hole = tiles.indexOf(0);
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size };
    if (!(event.key in moves)) return;
    event.preventDefault();
    move(hole + moves[event.key]);
  });
  const undo = button('Undo', () => {
    const oldHole = history.pop();
    if (oldHole === undefined) return;
    const hole = tiles.indexOf(0);
    [tiles[hole], tiles[oldHole]] = [tiles[oldHole], tiles[hole]];
    draw();
  });
  content.append(field('Board size', difficulty), element('p', 'Tap a tile beside the gap, or use the arrow keys while a tile is focused.'),
    board, status, target, undo, button('Restart board', replay), button('New shuffle', shuffleBoard));
  difficulty.addEventListener('change', shuffleBoard);
  shuffleBoard();
}

function mineField(content) {
  const result = gameResults(content);
  const levels = { beginner: [8, 9], standard: [10, 16], expert: [14, 32] };
  const difficulty = select({ beginner: 'Beginner · 9 mines', standard: 'Standard · 16 mines', expert: 'Expert · 32 mines' });
  const board = element('div', '', 'mine-board');
  const status = statusLine();
  const clock = element('p', '', 'description mine-time');
  let size, count, cells, mines, revealed, flags, flagMode, outcome, exploded, started, timer, best = 0;
  const mode = button('Flag mode off', () => {
    flagMode = !flagMode;
    draw();
  });
  content.append(field('Difficulty', difficulty), element('p', 'Flag with the mode button, right-click, or F. Select a revealed number again to open its neighbors once you’ve placed that many flags.'), board);
  const near = index => neighbors(index, size, true);
  const nearbyMines = index => near(index).filter(n => mines.has(n)).length;
  function time() { return started ? Math.floor((performance.now() - started) / 1000) : 0; }
  function updateClock() {
    clock.textContent = `Time: ${time()}s${best ? ` · Best: ${best}s` : ''}`;
  }
  const hint = button('Find a deduction', () => {
    if (!mines || outcome) return;
    for (const cell of cells) cell.classList.remove('puzzle-hint');
    for (const index of revealed) {
      const around = near(index);
      const hidden = around.filter(cell => !revealed.has(cell) && !flags.has(cell));
      if (!hidden.length) continue;
      const left = nearbyMines(index) - around.filter(cell => flags.has(cell)).length;
      if (left !== 0 && left !== hidden.length) continue;
      for (const index of hidden) cells[index].classList.add('puzzle-hint');
      status.textContent = left === 0 ? 'If your flags are correct, the highlighted squares are safe.'
        : 'If your flags are correct, the highlighted squares are mines.';
      return;
    }
    status.textContent = 'No direct deduction from the current flags and numbers.';
  });
  function draw() {
    mode.textContent = flagMode ? 'Flag mode on' : 'Flag mode off';
    mode.setAttribute('aria-pressed', String(flagMode));
    mode.disabled = Boolean(outcome);
    hint.disabled = !mines || Boolean(outcome);
    cells.forEach((cell, i) => {
      cell.classList.remove('puzzle-hint');
      const open = revealed.has(i);
      const mined = outcome === 'lost' && mines.has(i);
      const nearby = open ? nearbyMines(i) : 0;
      const flagged = flags.has(i);
      const misflag = outcome === 'lost' && flagged && !mines.has(i);
      cell.textContent = misflag ? '×' : mined ? '✹' : open ? nearby || '' : flagged ? '⚑' : '';
      cell.dataset.open = String(open || mined);
      cell.dataset.danger = String(misflag || exploded === i);
      cell.dataset.number = nearby;
      cell.setAttribute('aria-disabled', String(Boolean(outcome)));
      cell.setAttribute('aria-label', `Row ${Math.floor(i / size) + 1}, column ${i % size + 1}: ${misflag ? 'incorrect flag' : mined ? 'mine' : open ? nearby + ' nearby mines' : flagged ? 'flagged' : 'hidden'}`);
    });
    status.textContent = outcome === 'won' ? `Field cleared in ${time()}s!`
      : outcome === 'lost' ? 'You hit a mine. Review the board or start a new field.'
        : `${flags.size} ${flags.size === 1 ? 'flag' : 'flags'} placed · ${count} mines`;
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
    if (flags.has(index)) return;
    if (!mines) {
      const safe = new Set([index, ...near(index)]);
      const candidates = cells.flatMap((_, i) => safe.has(i) ? [] : [i]);
      mines = new Set(shuffle(candidates).slice(0, count));
      started = performance.now();
      timer = setInterval(updateClock, 500);
    }
    let pending = [index];
    if (revealed.has(index)) {
      const around = near(index);
      if (around.filter(n => flags.has(n)).length !== nearbyMines(index)) return;
      pending = around;
    }
    while (pending.length) {
      const square = pending.pop();
      if (revealed.has(square) || flags.has(square)) continue;
      if (mines.has(square)) {
        exploded = square;
        outcome = 'lost';
        break;
      }
      revealed.add(square);
      if (!nearbyMines(square)) pending.push(...near(square));
    }
    if (!outcome && revealed.size === cells.length - count) {
      outcome = 'won';
      const seconds = Math.max(1, time());
      if (!best || seconds < best) {
        best = seconds;
        try { localStorage.setItem('gifts-mine-best-' + difficulty.value, String(best)); } catch { /* Storage may be disabled. */ }
      }
    }
    if (outcome) clearInterval(timer);
    updateClock();
    draw();
    if (outcome) result.show({ heading: outcome === 'won' ? 'Field cleared!' : 'Mine hit',
      tone: outcome === 'won' ? 'win' : 'loss',
      metrics: [['Safe squares', `${revealed.size}/${cells.length - count}`], ['Time', `${time()}s`],
        ...(best ? [['Best clear', `${best}s`]] : [])], again: reset });
  }
  function reset() {
    result.clear();
    clearInterval(timer);
    [size, count] = levels[difficulty.value];
    mines = null;
    revealed = new Set();
    flags = new Set();
    flagMode = false;
    outcome = '';
    started = exploded = undefined;
    try { best = Number(localStorage.getItem('gifts-mine-best-' + difficulty.value)) || 0; } catch { best = 0; }
    board.replaceChildren();
    cells = squareBoard(board, size, play);
    cells.forEach((cell, i) => {
      cell.tabIndex = i === 0 ? 0 : -1;
      cell.addEventListener('focus', () => {
        const old = board.querySelector('[tabindex="0"]');
        if (old) old.tabIndex = -1;
        cell.tabIndex = 0;
      });
      cell.addEventListener('contextmenu', event => {
        event.preventDefault();
        flag(i);
      });
      cell.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size };
        if (event.key.toLowerCase() === 'f') {
          event.preventDefault();
          flag(i);
        } else if (event.key in offsets) {
          event.preventDefault();
          const next = i + offsets[event.key];
          if (neighbors(i, size).includes(next)) cells[next].focus();
        }
      });
    });
    updateClock();
    draw();
  }
  content.append(clock, status, mode, hint, button('New field', reset));
  difficulty.addEventListener('change', reset);
  reset();
  return () => clearInterval(timer);
}

function targetPractice(content) {
  const result = gameResults(content);
  const rounds = select({ 12: '12 targets', 24: '24 targets', 48: '48 targets' });
  const pace = select({ standard: 'Classic · aim for speed', blitz: 'Blitz · 800 ms per target' });
  const status = statusLine();
  let index, clicks, start, hits, total, expired, timer;
  content.append(field('Round length', rounds), field('Pace', pace));
  const cells = squareBoard(content, 4, play);
  function draw() {
    cells.forEach((cell, i) => {
      cell.textContent = i === index ? '✦' : '';
      cell.dataset.open = String(i === index);
      cell.disabled = index < 0;
      cell.setAttribute('aria-label', `Square ${i + 1}${i === index ? ', target' : ''}`);
    });
  }
  function completeRound() {
    clearTimeout(timer);
    index = -1;
    const elapsed = performance.now() - start;
    let record = '';
    let bestTime;
    if (!expired && clicks === total) {
      try {
        const key = 'gifts-target-best-' + total + (pace.value === 'classic' || pace.value === 'standard' ? '' : '-' + pace.value);
        const best = Number(localStorage.getItem(key)) || 0;
        if (!best || elapsed < best) localStorage.setItem(key, String(elapsed));
        bestTime = `${((best ? Math.min(best, elapsed) : elapsed) / 1000).toFixed(1)}s`;
        record = ` · Best perfect round: ${bestTime}`;
      } catch { /* Storage may be disabled. */ }
    }
    status.textContent = `${(elapsed / 1000).toFixed(1)} seconds · ${Math.round(hits / Math.max(1, clicks + expired) * 100)}% accuracy · ${hits}/${total} hit${record}`;
    draw();
    result.show({ heading: hits === total && clicks === total ? 'Perfect round!' : 'Target round complete',
      tone: hits ? 'win' : 'even',
      metrics: [['Hits', `${hits}/${total}`], ['Accuracy', `${Math.round(hits / Math.max(1, clicks + expired) * 100)}%`],
        ['Time', `${(elapsed / 1000).toFixed(1)}s`], ...(bestTime ? [['Best perfect round', bestTime]] : [])], again: reset });
  }
  function deadline() {
    if (pace.value !== 'blitz') return;
    timer = setTimeout(() => {
      expired++;
      advance();
    }, 800);
  }
  function advance() {
    clearTimeout(timer);
    if (hits + expired === total) return completeRound();
    index = (index + 1 + Math.floor(Math.random() * 15)) % 16;
    status.textContent = `${hits + expired}/${total} targets · ${hits} hits`;
    draw();
    deadline();
  }
  function play(i) {
    if (index < 0) return;
    clicks++;
    if (i !== index) return;
    hits++;
    advance();
  }
  function reset() {
    result.clear();
    clearTimeout(timer);
    total = Number(rounds.value);
    index = Math.floor(Math.random() * 16);
    clicks = hits = expired = 0;
    start = performance.now();
    draw();
    status.textContent = `0 of ${total} targets`;
    deadline();
  }
  index = -1;
  draw();
  for (const setting of [rounds, pace]) setting.addEventListener('change', () => {
    result.clear();
    clearTimeout(timer);
    index = -1;
    status.textContent = '';
    draw();
  });
  content.append(status, button('Start round', reset));
  return () => clearTimeout(timer);
}

export const games = { sudoku, ticTacToe, lights, wordWorkshop, skyCourier, matchGarden, slideTiles, mineField, pictureGrid, targetPractice };
