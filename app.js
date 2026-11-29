import { categories, items } from './catalog.js?v=807deaca0693';

import { element } from './ui.js';
import { games } from './games.js?v=e0985062b326';
import { tools } from './tools.js';
import { textTools } from './text-tools.js?v=51e658fd0f02';
import { calculatorTools } from './calculator-tools.js';
import { utilityTools } from './utility-tools.js';
import { geography } from './geography.js?v=af1f6ba53a61';
import { speedTools } from './speed-tools.js';
import { everydayTools } from './everyday-tools.js';
import { encodingTool } from './encoding-tool.js';
import { listTool } from './list-tool.js';
import { bibleLibrary } from './bible.js?v=a8db3d534c45';
import { newPrintables } from './printables.js';
import { tabletopTools } from './tabletop-tools.js';
import { arcadeGames } from './arcade-games.js?v=7308d3d19fd7';
import { droneRift } from './rift-game.js?v=f4ba1bb9847a';
import { pokerGrid } from './card-game.js?v=b3f8e3d2a591';
import { icegateRally } from './rally-game.js?v=34788df735ac';
import { worldClock } from './world-clock.js';
import { projectPlanner } from './project-planner.js';
import { dataWorkbench } from './data-workbench.js';
import { connectFour } from './connect-four.js?v=e95be2f8b3e2';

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
    const haystack = [item.title, item.description, item.category, item.credit, item.composer, item.keywords].join(' ').toLowerCase();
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

function card(item, index) {
  const article = element('article', '', 'card');
  article.dataset.category = item.category;
  const art = element('img', '', 'card-picture');
  art.src = './assets/covers/' + item.cover + '.webp';
  art.alt = '';
  art.width = 456;
  art.height = 256;
  art.loading = index < 3 ? 'eager' : 'lazy';
  art.decoding = 'async';
  const title = element('span', item.title, 'card-title');
  const arrow = element('span', '→', 'card-arrow');
  arrow.setAttribute('aria-hidden', 'true');
  const action = element(item.url ? 'a' : 'button', '', 'card-hit');
  const label = element('span', '', 'card-label');
  label.append(title, arrow);
  action.append(art, label);
  if (item.url) {
    action.href = item.url;
    if (item.category === 'Books') {
      const author = element('span', item.credit.split(' · ')[0], 'card-author');
      label.append(author);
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
  if (item.composer) label.append(element('span', item.composer, 'card-author'));
  article.append(action);
  if (item.category === 'Music') {
    const download = musicDownload(item, 'card-download');
    download.title = download.textContent;
    download.setAttribute('aria-label', `${download.textContent} — ${item.title}`);
    download.textContent = '↓';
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
  if (item.score) {
    const score = element('a', 'Public-domain score ↗', 'button');
    score.href = item.score;
    content.append(score);
  }
  return () => audio.pause();
}

function musicDownload(item, className) {
  const fileName = item.file.split('/').at(-1);
  const format = fileName.split('.').at(-1).toUpperCase();
  const link = element('a', 'Download ' + format, className);
  link.href = './music/' + item.file;
  link.download = fileName;
  return link;
}

const localItems = { encodingTool, listTool, music, bibleLibrary, droneRift, pokerGrid, icegateRally, worldClock, projectPlanner, dataWorkbench, connectFour, ...newPrintables, ...tabletopTools, ...arcadeGames, ...games, ...tools, ...textTools, ...calculatorTools, ...utilityTools, ...geography, ...speedTools, ...everydayTools };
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
