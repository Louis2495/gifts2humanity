import { categories, items } from './catalog.js?v=38746ffb8b1c';

import { element } from './ui.js';
import { games } from './games.js?v=ca49bae6e969';
import { tools } from './tools.js';
import { textTools } from './text-tools.js?v=51e658fd0f02';
import { calculatorTools } from './calculator-tools.js';
import { utilityTools } from './utility-tools.js';
import { geography } from './geography.js?v=f77e7b8111ec';
import { speedTools } from './speed-tools.js';
import { everydayTools } from './everyday-tools.js';
import { encodingTool } from './encoding-tool.js';
import { listTool } from './list-tool.js';
import { bibleLibrary } from './bible.js?v=a8db3d534c45';
import { newPrintables } from './printables.js?v=d03368234575';
import { tabletopTools } from './tabletop-tools.js?v=6e3738b19408';
import { arcadeGames } from './arcade-games.js?v=bc6668c31ee2';
import { droneRift } from './rift-game.js?v=c1e504c838b0';
import { pokerGrid } from './card-game.js?v=e9b405d6a2e3';
import { icegateRally } from './rally-game.js?v=9c4e81def6d9';
import { worldClock } from './world-clock.js';
import { projectPlanner } from './project-planner.js';
import { dataWorkbench } from './data-workbench.js';
import { connectFour } from './connect-four.js?v=b2d31cf0f5eb';

import { screenshotColor, compareImages } from './image-workbench.js?v=f258a03d4205';
import { batchRenamer } from './file-renamer.js?v=0bfe3f2e3e8b';
import { subtitleWorkbench } from './subtitle-workbench.js?v=6a36184ac51f';

import { textCompare } from './text-compare.js?v=a060692b228a';
import { timecodeCalculator } from './timecode.js?v=f767b9c80cd9';

import { freightGame } from './freight-game.js?v=01f59b9a89a0';
import { metadataTool } from './metadata-tool.js?v=dbcc4ea51f11';

const cards = document.querySelector('#cards');
const filters = document.querySelector('#filters');
const search = document.querySelector('#search');
const resultCount = document.querySelector('#result-count');
const dialog = document.querySelector('#item-dialog');
const content = document.querySelector('#item-content');
let category = 'Tools';
let disposeItem;
const shelf = document.querySelector('#shelf');
const shelfControl = document.querySelector('#shelf-control');
const pageControls = document.querySelector('#page-controls');
const pageSize = 24;
let page = 0;
let matches = [];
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

function configureShelf() {
  const isMusic = category === 'Music';
  shelfControl.hidden = !isMusic && category !== 'Books';
  document.querySelector('#shelf-label').textContent = isMusic ? 'Listen by' : 'Browse by genre';
  const groups = [...new Set(items.filter(item => item.category === category).map(item => item.group).filter(Boolean))].sort();
  if (isMusic) groups.unshift('Full tracks');
  shelf.replaceChildren(new Option(isMusic ? 'All music' : 'All books', ''), ...groups.map(group => new Option(group, group)));
  shelf.value = isMusic ? 'Full tracks' : '';
}

function searchText(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function render() {
  const words = searchText(search.value).trim().split(/\s+/);
  const selected = shelfControl.hidden ? '' : shelf.value;
  matches = items.filter(item => {
    if (item.category !== category) return false;
    if (selected === 'Full tracks' && item.group === 'Short tracks') return false;
    if (selected && selected !== 'Full tracks' && item.group !== selected) return false;
    const haystack = searchText([item.title, item.description, item.category, item.credit, item.composer, item.group, item.keywords].join(' '));
    return words.every(word => haystack.includes(word));
  });
  const first = page * pageSize;
  const last = Math.min(first + pageSize, matches.length);
  resultCount.textContent = matches.length > pageSize
    ? `${first + 1}–${last} of ${matches.length}`
    : matches.length ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}` : 'No results. Try another search.';
  resultCount.classList.toggle('visually-hidden', matches.length > 0 && shelfControl.hidden);
  cards.replaceChildren(...matches.slice(first, last).map(card));
  const pageCount = Math.ceil(matches.length / pageSize);
  pageControls.hidden = pageCount < 2;
  pageControls.replaceChildren();
  if (pageCount > 1) {
    const previous = pageButton('Previous', -1, page === 0);
    const next = pageButton('Next', 1, page + 1 === pageCount);
    pageControls.append(previous, element('span', `Page ${page + 1} of ${pageCount}`), next);
  }
  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.dataset.category === category));
  }
}

function pageButton(label, direction, disabled) {
  const button = element('button', label, 'filter');
  button.type = 'button';
  button.disabled = disabled;
  button.addEventListener('click', () => {
    page += direction;
    render();
    cards.querySelector('.card-hit')?.focus({ preventScroll: true });
    cards.scrollIntoView({ block: 'start' });
  });
  return button;
}

function coverUrl(item) {
  const path = `./assets/covers/${item.cover}.webp`;
  return item.cover.startsWith('music/') ? path + '?v=painted-1' : path;
}

function openItem(item) {
  document.querySelector('#item-title').textContent = item.title;
  dialog.style.setProperty('--item-cover', `url("${coverUrl(item)}")`);
  dialog.dataset.category = item.category;
  dialog.dataset.tool = item.local || '';
  disposeItem?.();
  content.replaceChildren();
  if (item.description && item.local !== 'worldCountries') content.append(element('p', item.description, 'description'));
  disposeItem = item.url ? book(content, item) : localItems[item.local](content, item);
  if (item.category === 'Music' || (item.category === 'Geography' && item.local !== 'worldCountries')) {
    content.append(element('p', item.credit, 'description'));
  }
  dialog.classList.toggle('map-dialog', Boolean(item.wide));
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
}

function card(item, index) {
  const article = element('article', '', 'card');
  article.dataset.category = item.category;
  const art = element('img', '', 'card-picture');
  art.src = coverUrl(item);
  art.alt = '';
  art.width = 456;
  art.height = 256;
  art.loading = index < 3 ? 'eager' : 'lazy';
  art.decoding = 'async';
  const title = element('span', item.title, 'card-title');
  const arrow = element('span', '→', 'card-arrow');
  arrow.setAttribute('aria-hidden', 'true');
  const external = item.url && item.category !== 'Books';
  const action = element(external ? 'a' : 'button', '', 'card-hit');
  const label = element('span', '', 'card-label');
  label.append(title, arrow);
  action.append(art, label);
  if (external) {
    action.href = item.url;
  } else {
    action.type = 'button';
    action.setAttribute('aria-haspopup', 'dialog');
    action.addEventListener('click', () => openItem(item));
  }
  if (item.url && item.category === 'Books') {
    label.append(element('span', item.author || item.credit.split(' · ')[0], 'card-author'));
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

function book(content, item) {
  const read = element('a', 'Read online', 'button primary');
  read.href = item.url + '.html.images';
  const epub = element('a', 'Download EPUB', 'button');
  epub.href = item.url + '.epub3.images';
  const source = element('a', 'More formats', 'button');
  source.href = item.url;
  const actions = element('div', '', 'library-actions');
  actions.append(read, epub, source);
  content.append(element('p', item.credit, 'description'), actions);
}

function music(content, item) {
  const info = [item.composer, item.group, item.duration && `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`].filter(Boolean);
  if (info.length) content.append(element('p', info.join(' · '), 'description'));
  const audio = element('audio');
  audio.controls = true;
  audio.preload = 'metadata';
  audio.loop = Boolean(item.loop);
  audio.src = './music/' + item.file;
  const actions = element('div', '', 'library-actions');
  actions.append(musicDownload(item, 'button primary'));
  if (item.score) {
    const score = element('a', 'Public-domain score ↗', 'button');
    score.href = item.score;
    actions.append(score);
  }
  content.append(audio, actions);
  const index = matches.indexOf(item);
  if (matches.length > 1 && index >= 0) {
    const sequence = element('div', '', 'library-actions track-sequence');
    for (const [label, adjacent] of [['Previous track', matches[index - 1]], ['Next track', matches[index + 1]]]) {
      if (!adjacent) continue;
      const button = element('button', label, 'button');
      button.type = 'button';
      button.addEventListener('click', () => {
        openItem(adjacent);
        document.querySelector('#item-title').focus();
      });
      sequence.append(button);
    }
    content.append(sequence);
  }
  return () => {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  };
}

function musicDownload(item, className) {
  const fileName = item.file.split('/').at(-1);
  const format = fileName.split('.').at(-1).toUpperCase();
  const link = element('a', 'Download ' + format, className);
  link.href = './music/' + item.file;
  link.download = fileName;
  return link;
}

const localItems = { freightGame, metadataTool, textCompare, timecodeCalculator, screenshotColor, compareImages, batchRenamer, subtitleWorkbench, encodingTool, listTool, music, bibleLibrary, droneRift, pokerGrid, icegateRally, worldClock, projectPlanner, dataWorkbench, connectFour, ...newPrintables, ...tabletopTools, ...arcadeGames, ...games, ...tools, ...textTools, ...calculatorTools, ...utilityTools, ...geography, ...speedTools, ...everydayTools };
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
    page = 0;
    configureShelf();
    render();
  });
  filters.append(button);
}
function resetPage() {
  page = 0;
  render();
}
search.addEventListener('input', resetPage);
shelf.addEventListener('change', resetPage);
configureShelf();
render();
