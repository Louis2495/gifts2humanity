import { categories, items } from './catalog.js?v=83425cc36f3d';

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
import { bibleLibrary } from './bible.js';
import { newPrintables } from './printables.js';
import { tabletopTools } from './tabletop-tools.js';
import { arcadeGames } from './arcade-games.js';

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
    ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
    : 'No results. Try another search.';
  resultCount.classList.toggle('visually-hidden', matches.length > 0);
  cards.replaceChildren(...matches.map(card));
  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.dataset.category === category));
  }
}

function card(item) {
  const article = element('article', '', 'card');
  article.dataset.category = item.category;
  if (item.art) article.dataset.art = item.art;
  const icon = element('span', item.icon || categories[item.category], 'card-icon');
  icon.setAttribute('aria-hidden', 'true');
  const title = element('span', item.title, 'card-title');
  const arrow = element('span', '→', 'card-arrow');
  arrow.setAttribute('aria-hidden', 'true');
  const action = element(item.url ? 'a' : 'button', '', 'card-hit');
  if (item.category === 'Games') {
    const cover = element('span', '', 'game-cover');
    cover.setAttribute('aria-hidden', 'true');
    cover.append(icon);
    action.append(cover, title, arrow);
  } else {
    action.append(icon, title, arrow);
  }
  if (item.url) {
    action.href = item.url;
    if (item.category === 'Books') {
      const author = element('span', item.credit.split(' · ')[0], 'card-author');
      action.append(author);
    }
  } else {
    action.type = 'button';
    action.setAttribute('aria-haspopup', 'dialog');
    action.addEventListener('click', () => {
      document.querySelector('#item-title').textContent = item.title;
      disposeItem?.();
      content.replaceChildren(element('p', item.description, 'description'));
      disposeItem = localItems[item.local](content, item);
      if (item.category === 'Music' || item.category === 'Geography') {
        content.append(element('p', item.credit, 'description'));
      }
      dialog.classList.toggle('map-dialog', Boolean(item.wide));
      dialog.showModal();
    });
  }
  article.append(action);
  if (item.category === 'Music') {
    const download = musicDownload(item, 'card-download');
    download.textContent = '↓';
    download.setAttribute('aria-label', `Download WAV — ${item.title}`);
    download.title = 'Download WAV';
    article.append(download);
  }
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

const localItems = { encodingTool, listTool, music, bibleLibrary, ...newPrintables, ...tabletopTools, ...arcadeGames, ...games, ...tools, ...textTools, ...calculatorTools, ...utilityTools, ...geography, ...speedTools, ...everydayTools };
dialog.addEventListener('close', () => {
  exitItemFullscreen();
  disposeItem?.();
  disposeItem = undefined;
  content.replaceChildren();
});
for (const name of Object.keys(categories)) {
  const button = element('button', name, 'filter');
  button.type = 'button';
  button.dataset.category = name;
  const icon = element('span', categories[name], 'filter-icon');
  icon.setAttribute('aria-hidden', 'true');
  button.prepend(icon);
  button.addEventListener('click', () => {
    category = name;
    render();
  });
  filters.append(button);
}
search.addEventListener('input', render);
render();
