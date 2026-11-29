import { button, element, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const pageSize = 24;
const readers = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
let editionRequest;
function getEditions() {
  editionRequest ??= fetch(new URL('./assets/bible-editions.json?v=niv', import.meta.url)).then(response => {
    if (!response.ok) throw new Error('Edition index unavailable');
    return response.json();
  }).catch(error => {
    editionRequest = undefined;
    throw error;
  });
  return editionRequest;
}

function link(url, label, className = '') {
  const anchor = element('a', label, className);
  anchor.href = url;
  return anchor;
}

export function bibleLibrary(content) {
  const status = statusLine();
  status.textContent = 'Loading editions…';
  const finder = link('https://ebible.org/find/', 'Browse the publisher’s directory ↗');
  content.append(status, finder);
  let closed = false;
  getEditions().then(editions => {
    if (closed) return;
    const languages = new Map(editions.map(([code, english, native]) => [code,
      native && native !== english ? `${english} · ${native}` : english]));
    editions.sort((a, b) => readers.compare(a[1], b[1]) || readers.compare(a[3], b[3]));
    const language = select({ all: 'All languages', ...Object.fromEntries([...languages]
      .sort((a, b) => readers.compare(a[1], b[1]))) });
    const text = element('input');
    text.type = 'search';
    text.placeholder = 'Edition name or language';
    const coverage = select({ all: 'All editions', both: 'Old and New Testaments', new: 'New Testament editions', public: 'Public-domain editions' });
    const fields = element('div', '', 'tool-fields');
    fields.append(field('Language', language), field('Search editions', text), field('Coverage', coverage));
    const list = element('ul', '', 'bible-editions');
    const paging = element('div', '', 'control-row');
    let page = 0;
    const previous = button('Previous', () => { page--; render(); });
    const next = button('Next', () => { page++; render(); });
    paging.append(previous, next);

    function key(value) {
      return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    }

    function render() {
      const needle = key(text.value.trim());
      const matches = editions.filter(([code, english, native, title, , old, newBooks, publicDomain]) =>
        (language.value === 'all' || code === language.value)
        && key(`${english} ${native} ${title}`).includes(needle)
        && (coverage.value === 'all' || (coverage.value === 'both' && old > 0 && newBooks > 0)
          || (coverage.value === 'new' && old === 0 && newBooks > 0) || (coverage.value === 'public' && publicDomain)));
      const start = page * pageSize;
      const batch = matches.slice(start, start + pageSize);
      status.textContent = matches.length ? `${start + 1}–${start + batch.length} of ${matches.length.toLocaleString()} editions` : 'No editions match.';
      list.replaceChildren(...batch.map(([, english, , title, url, old, newBooks, publicDomain]) => {
        const row = element('li');
        const parts = [old && `${old} OT books`, newBooks && `${newBooks} NT books`].filter(Boolean).join(' · ');
        row.append(link(url, title + ' ↗'), element('span', [english, parts, publicDomain && 'Public domain'].filter(Boolean).join(' · ')));
        return row;
      }));
      previous.disabled = !page;
      next.disabled = start + pageSize >= matches.length;
      paging.hidden = matches.length <= pageSize;
    }
    for (const control of [language, coverage, text]) control.addEventListener('input', () => { page = 0; render(); });
    content.insertBefore(fields, status);
    content.insertBefore(list, finder);
    content.insertBefore(paging, finder);
    render();
  }).catch(() => {
    if (!closed) status.textContent = 'The local index could not load. Use the publisher’s directory below.';
  });
  return () => { closed = true; };
}
