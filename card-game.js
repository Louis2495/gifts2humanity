import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const suits = ['♠', '♥', '♦', '♣'];
const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const fullDeck = suits.flatMap((suit, s) => ranks.map((rank, r) => ({ suit, rank, red: s === 1 || s === 2, value: r + 2 })));

export function pokerHand(cards) {
  if (cards.length !== 5 || cards.some(card => !card)) return { name: 'Incomplete', points: 0 };
  const tally = new Map();
  for (const card of cards) tally.set(card.value, (tally.get(card.value) || 0) + 1);
  const amounts = [...tally.values()].sort((a, b) => b - a);
  const values = [...tally.keys()].sort((a, b) => a - b);
  const flush = cards.every(card => card.suit === cards[0].suit);
  const straight = values.length === 5 && (values[4] - values[0] === 4 || values.join(',') === '2,3,4,5,14');
  if (flush && straight && values[0] === 10) return { name: 'Royal flush', points: 100 };
  if (flush && straight) return { name: 'Straight flush', points: 75 };
  if (amounts[0] === 4) return { name: 'Four of a kind', points: 50 };
  if (amounts[0] === 3 && amounts[1] === 2) return { name: 'Full house', points: 30 };
  if (flush) return { name: 'Flush', points: 20 };
  if (straight) return { name: 'Straight', points: 15 };
  if (amounts[0] === 3) return { name: 'Three of a kind', points: 10 };
  if (amounts[0] === 2 && amounts[1] === 2) return { name: 'Two pair', points: 5 };
  if (amounts[0] === 2) return { name: 'Pair', points: 2 };
  return { name: 'High card', points: 0 };
}

export function pokerGrid(content) {
  const result = gameResults(content);
  const dealMode = select({ random: 'Random deal', daily: 'Daily challenge (UTC)' });
  const date = new Date().toISOString().slice(0, 10);
  const dealKey = () => 'gifts-poker-best' + (dealMode.value === 'daily' ? '-' + date : '');
  const next = element('p', '', 'poker-next');
  const status = statusLine();
  const board = element('div', '', 'poker-grid');
  const summary = element('ul', '', 'poker-hands');
  const cells = Array.from({ length: 25 }, (_, index) => {
    const cell = button('', () => place(index), 'playing-card');
    board.append(cell);
    return cell;
  });
  const rows = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => i * 5 + j));
  const columns = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => j * 5 + i));
  const lines = [...rows, ...columns];
  let deck, table, moves, recordedBest = 0;
  try { recordedBest = Number(localStorage.getItem(dealKey())) || 0; } catch { /* Storage unavailable. */ }
  const undo = button('Undo last card', () => {
    table[moves.pop()] = undefined;
    draw();
  });
  const hint = element('details', '', 'poker-scoring');
  hint.append(element('summary', 'Scoring'),
    element('p', 'Pair 2 · Two pair 5 · Three of a kind 10 · Straight 15 · Flush 20 · Full house 30 · Four of a kind 50 · Straight flush 75 · Royal flush 100'));
  function showCard(node, card) {
    node.dataset.red = String(Boolean(card?.red));
    node.replaceChildren();
    if (card) node.append(element('span', card.rank), element('strong', card.suit));
  }
  function draw() {
    const complete = moves.length === 25;
    const hand = deck[moves.length];
    next.replaceChildren(element('span', complete ? 'Board complete' : 'Next card'));
    if (!complete) {
      const face = element('span', '', 'playing-card next-playing-card');
      showCard(face, hand);
      next.append(face);
    }
    cells.forEach((cell, index) => {
      const card = table[index];
      showCard(cell, card);
      cell.disabled = Boolean(card);
      cell.setAttribute('aria-label', `Row ${Math.floor(index / 5) + 1}, column ${index % 5 + 1}${card ? ': ' + card.rank + ' ' + card.suit : ': empty'}`);
    });
    const hands = lines.map(line => pokerHand(line.map(index => table[index])));
    const score = hands.reduce((total, result) => total + result.points, 0);
    const personalBest = complete && score > recordedBest;
    if (personalBest) {
      recordedBest = score;
      try { localStorage.setItem(dealKey(), String(score)); } catch { /* Storage unavailable. */ }
    }
    summary.replaceChildren(...hands.flatMap(({ name, points }, i) => name === 'Incomplete' ? [] :
      [element('li', `${i < 5 ? 'Row ' + (i + 1) : 'Column ' + (i - 4)} · ${name} · ${points}`)]));
    status.textContent = `${moves.length}/25 placed · Score ${score} · Best ${recordedBest}${complete && score >= 120 ? ' · Table cleared with honors!' : ''}`;
    undo.disabled = !moves.length || complete;
    if (complete) {
      const strongest = hands.reduce((best, hand) => hand.points > best.points ? hand : best);
      result.show({ heading: score >= 120 ? 'Table cleared with honors!' : 'Table complete',
        summary: personalBest ? 'New personal best for this deal.' : '',
        metrics: [['Score', score], ['Best score', recordedBest], ['Strongest hand', strongest.name]],
        again: start, action: 'Deal another table' });
    }
  }
  function place(index) {
    if (table[index] || moves.length === 25) return;
    table[index] = deck[moves.length];
    moves.push(index);
    draw();
    const nextCell = [...cells.slice(index + 1), ...cells.slice(0, index)].find(cell => !cell.disabled);
    nextCell?.focus({ preventScroll: true });
  }
  function start() {
    result.clear();
    table = Array(25).fill(undefined);
    moves = [];
    if (dealMode.value === 'daily') {
      let seed = Number(date.replaceAll('-', ''));
      deck = [...fullDeck];
      for (let i = deck.length - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    } else deck = shuffle(fullDeck);
    try { recordedBest = Number(localStorage.getItem(dealKey())) || 0; } catch { recordedBest = 0; }
    draw();
  }
  dealMode.addEventListener('change', start);
  content.append(field('Deal', dealMode), element('p', 'Place each dealt card on the 5 × 5 table. Every row and column scores as a poker hand. Aim for 120 points.'),
    next, board, status, undo, button('New deal', start), summary, hint);
  start();
}
