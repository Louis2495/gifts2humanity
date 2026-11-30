import { button, element } from './ui.js';

export function gameResults(content) {
  const panel = element('section', '', 'game-results');
  panel.hidden = true;
  const mark = element('span', '', 'game-result-mark');
  mark.setAttribute('aria-hidden', 'true');
  const title = element('h3');
  title.tabIndex = -1;
  const detail = element('p', '', 'game-result-detail');
  const stats = element('dl', '', 'game-result-stats');
  const actions = element('div', '', 'game-result-actions');
  panel.append(mark, title, detail, stats, actions);
  content.prepend(panel);
  let returnFocus;

  function clear() {
    panel.hidden = true;
  }

  function show({ heading, summary = '', metrics = [], tone = 'win', again, action = 'Play another round', review = 'Review the game' }) {
    returnFocus = document.activeElement;
    panel.dataset.outcome = tone;
    mark.textContent = { win: '✦', loss: '↻', even: '◆' }[tone];
    title.textContent = heading;
    detail.textContent = summary;
    detail.hidden = !summary;
    stats.replaceChildren(...metrics.map(([label, value]) => {
      const entry = element('div');
      entry.append(element('dt', label), element('dd', String(value)));
      return entry;
    }));
    actions.replaceChildren(button(action, () => {
      const trigger = document.activeElement;
      clear();
      again();
      if (document.activeElement === trigger || document.activeElement === document.body) content.focus({ preventScroll: true });
    }, 'button primary'), button(review, () => {
      clear();
      (returnFocus?.isConnected && !returnFocus.disabled ? returnFocus : content).focus({ preventScroll: true });
    }));
    content.tabIndex = -1;
    panel.hidden = false;
    title.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  return { show, clear };
}
