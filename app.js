import { categories, items } from './catalog.js';

import { element } from './ui.js';
import { games } from './games.js';
import { tools } from './tools.js';
import { textTools } from './text-tools.js';
import { calculatorTools } from './calculator-tools.js';
import { utilityTools } from './utility-tools.js';
import { geography } from './geography.js';
import { speedTools } from './speed-tools.js';
import { everydayTools } from './everyday-tools.js';

const cards = document.querySelector('#cards');
const filters = document.querySelector('#filters');
const search = document.querySelector('#search');
const resultCount = document.querySelector('#result-count');
const dialog = document.querySelector('#item-dialog');
const content = document.querySelector('#item-content');
let category = 'Tools';
let disposeItem;
const expand = document.querySelector('#expand-item');

function setExpanded(expanded) {
  dialog.classList.toggle('expanded', expanded);
  const label = expanded ? 'Exit full screen' : 'Full screen';
  expand.setAttribute('aria-label', label);
  expand.title = label;
}

let ownsFullscreen = false;
function exitItemFullscreen() {
  setExpanded(false);
  if (ownsFullscreen && document.fullscreenElement === document.documentElement) {
    document.exitFullscreen().catch(() => {});
  }
  ownsFullscreen = false;
}

expand.addEventListener('click', async () => {
  if (dialog.classList.contains('expanded')) {
    exitItemFullscreen();
    return;
  }
  setExpanded(true);
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen();
    ownsFullscreen = true;
    if (!dialog.open || !dialog.classList.contains('expanded')) exitItemFullscreen();
  } catch {
    // Fill the browser window if native fullscreen is unavailable.
  }
});

dialog.addEventListener('cancel', event => {
  if (!dialog.classList.contains('expanded')) return;
  event.preventDefault();
  exitItemFullscreen();
});

document.addEventListener('fullscreenchange', () => {
  if (ownsFullscreen && !document.fullscreenElement) {
    ownsFullscreen = false;
    setExpanded(false);
  }
});

function render() {
  const words = search.value.toLowerCase().trim().split(/\s+/);
  const matches = items.filter(item => {
    const haystack = [item.title, item.description, item.category, item.credit, item.keywords].join(' ').toLowerCase();
    return (item.category === category) && words.every(word => haystack.includes(word));
  });
  resultCount.textContent = matches.length
    ? `${matches.length} ${matches.length === 1 ? 'item' : 'items'}`
    : 'No items match. Try another search or category.';
  cards.replaceChildren(...matches.map(card));
  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.textContent === category));
  }
}

function card(item) {
  const article = element('article', '', 'card');
  article.dataset.category = item.category;
  const icon = element('span', categories[item.category], 'card-icon');
  icon.setAttribute('aria-hidden', 'true');
  const action = element(item.url ? 'a' : 'button', item.action ?? 'Read at Project Gutenberg', 'card-action');
  action.setAttribute('aria-label', `${action.textContent} — ${item.title}`);
  if (item.url) {
    action.href = item.url;
    action.append(' ↗');
  } else {
    action.type = 'button';
    action.addEventListener('click', () => {
      document.querySelector('#item-title').textContent = item.title;
      content.replaceChildren(element('p', item.description));
      disposeItem?.();
      disposeItem = localItems[item.local](content, item);
      dialog.classList.toggle('map-dialog', Boolean(item.wide));
      dialog.showModal();
    });
  }
  const actions = element('div', '', 'card-actions');
  actions.append(action);
  if (item.category === 'Music') {
    const download = musicDownload(item, 'card-action');
    download.setAttribute('aria-label', `Download WAV — ${item.title}`);
    actions.append(download);
  }
  article.append(icon, element('p', item.category, 'card-type'), element('h3', item.title),
    element('p', item.description, 'description'), element('p', item.credit, 'credit'), actions);
  return article;
}

function counter(content) {
  const input = element('textarea');
  input.rows = 7;
  input.setAttribute('aria-label', 'Text to count');
  const output = element('p');
  output.setAttribute('role', 'status');
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
  function update() {
    const value = input.value;
    const words = [...segmenter.segment(value)].filter(segment => segment.isWordLike).length;
    output.textContent = `${words} words · ${[...value].length} characters · ${value ? value.split('\n').length : 0} lines`;
  }
  input.addEventListener('input', update);
  content.append(input, output);
  update();
}

function game(content, size, resetLabel, play, reset) {
  const board = element('div', '', 'board');
  board.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  const status = element('p');
  status.setAttribute('role', 'status');
  const cells = Array.from({ length: size ** 2 }, (_, index) => {
    const button = element('button', '', 'cell');
    button.type = 'button';
    button.addEventListener('click', () => play(index, cells, status));
    return button;
  });
  board.append(...cells);
  const restart = element('button', resetLabel, 'button');
  restart.type = 'button';
  restart.addEventListener('click', () => reset(cells, status));
  content.append(board, status, restart);
  reset(cells, status);
}

function ticTacToe(content) {
  const lines = [[0,1,2], [3,4,5], [6,7,8], [0,3,6], [1,4,7], [2,5,8], [0,4,8], [2,4,6]];
  let marks;
  let current;
  function draw(cells) {
    const done = lines.some(line => line.every(cell => marks[cell] === current));
    cells.forEach((cell, index) => {
      cell.textContent = marks[index];
      cell.disabled = done || Boolean(marks[index]);
      cell.setAttribute('aria-label', `Square ${index + 1}, ${marks[index] || 'empty'}`);
    });
    return done;
  }
  game(content, 3, 'Play again', (index, cells, status) => {
    marks[index] = current;
    if (draw(cells)) {
      status.textContent = `${current} wins!`;
    } else if (marks.every(Boolean)) {
      status.textContent = 'Draw.';
    } else {
      current = current === 'X' ? 'O' : 'X';
      status.textContent = `${current} to move.`;
    }
  }, (cells, status) => {
    marks = Array(9).fill('');
    current = 'X';
    draw(cells);
    status.textContent = 'X to move.';
  });
}

function lights(content) {
  let lit;
  let moves;
  function toggle(index) {
    const row = Math.floor(index / 4);
    const col = index % 4;
    for (const [r, c] of [[row, col], [row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]) {
      if (r >= 0 && r < 4 && c >= 0 && c < 4) lit[r * 4 + c] = !lit[r * 4 + c];
    }
  }
  function draw(cells, status) {
    const solved = !lit.includes(true);
    cells.forEach((cell, index) => {
      cell.textContent = lit[index] ? '●' : '○';
      cell.disabled = solved;
      cell.setAttribute('aria-pressed', String(lit[index]));
      cell.setAttribute('aria-label', `Light ${index + 1}`);
    });
    status.textContent = solved ? `Solved in ${moves} moves!` : `Moves: ${moves}`;
  }
  game(content, 4, 'New puzzle', (index, cells, status) => {
    toggle(index);
    moves++;
    draw(cells, status);
  }, (cells, status) => {
    lit = Array(16).fill(false);
    while (!lit.includes(true)) {
      for (let count = 0; count < 8; count++) toggle(Math.floor(Math.random() * lit.length));
    }
    moves = 0;
    draw(cells, status);
  });
}

function music(content, item) {
  const audio = element('audio');
  audio.controls = true;
  audio.loop = Boolean(item.loop);
  audio.src = './music/' + item.file;
  content.append(audio, musicDownload(item, 'button'));
  return () => audio.pause();
}

function musicDownload(item, className) {
  const link = element('a', 'Download WAV', className);
  link.href = './music/' + item.file;
  link.download = item.file;
  return link;
}

const localItems = { counter, ticTacToe, lights, music, ...games, ...tools, ...textTools, ...calculatorTools, ...utilityTools, ...geography, ...speedTools, ...everydayTools };
dialog.addEventListener('close', () => {
  exitItemFullscreen();
  disposeItem?.();
  disposeItem = undefined;
  content.replaceChildren();
});
for (const name of Object.keys(categories)) {
  const button = element('button', name, 'filter');
  button.type = 'button';
  button.addEventListener('click', () => {
    category = name;
    render();
  });
  filters.append(button);
}
search.addEventListener('input', render);
render();
