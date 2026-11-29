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
import { encodingTool } from './encoding-tool.js';
import { listTool } from './list-tool.js';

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

const localItems = { encodingTool, listTool, music, ...games, ...tools, ...textTools, ...calculatorTools, ...utilityTools, ...geography, ...speedTools, ...everydayTools };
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
