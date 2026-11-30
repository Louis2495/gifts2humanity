import { button, element, statusLine } from './ui.js';
import { field, numberInput, outputBox, select, textBox, toolForm } from './tool-ui.js';

function chessClock(content) {
  const minutes = numberInput(5, { min: .25, max: 180 });
  const bonus = numberInput(0, { min: 0, max: 180, step: 1 });
  const settings = element('div', '', 'tool-fields');
  settings.append(field('Minutes per player', minutes), field('Increment per move (seconds)', bonus));
  const clocks = element('div', '', 'chess-clock');
  const status = statusLine();
  const playerNames = ['White', 'Black'];
  const faces = playerNames.map((name, index) => {
    const face = button('', () => tap(index), 'clock-face');
    face.append(element('span', name), element('strong'));
    clocks.append(face);
    return face;
  });
  let amounts, active, increment, mark, timer, running, finished;
  function record() {
    const now = performance.now();
    amounts[active] = Math.max(0, amounts[active] - (now - mark));
    mark = now;
    if (!amounts[active]) {
      finished = true;
      running = false;
      clearInterval(timer);
    }
  }
  function label(ms) {
    const seconds = Math.ceil(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  function draw() {
    faces.forEach((face, i) => {
      face.querySelector('strong').textContent = label(amounts[i]);
      face.dataset.active = String(active === i && running);
      face.disabled = finished || !running || i !== active;
      face.setAttribute('aria-label', `${playerNames[i]} clock, ${label(amounts[i])}`);
    });
    pause.textContent = running ? 'Pause' : 'Resume';
    pause.disabled = finished;
    status.textContent = finished ? `${playerNames[active]} ran out of time.`
      : running ? `${playerNames[active]} to move.` : 'Clock paused.';
  }
  function resume() {
    clearInterval(timer);
    running = true;
    mark = performance.now();
    draw();
    timer = setInterval(() => { record(); draw(); }, 100);
  }
  function tap(index) {
    if (index !== active || !running) return;
    const focused = document.activeElement === faces[index];
    record();
    if (!finished) {
      amounts[index] += increment;
      active = 1 - index;
    }
    draw();
    if (focused && running) faces[active].focus();
  }
  const pause = button('Pause', () => {
    if (running) {
      record();
      running = false;
      clearInterval(timer);
      draw();
    } else if (!finished) resume();
  });
  const form = toolForm(content, [settings], 'Start new game', () => {
    amounts = [minutes.valueAsNumber * 60000, minutes.valueAsNumber * 60000];
    increment = bonus.valueAsNumber * 1000;
    active = 0;
    finished = false;
    resume();
    faces[active].focus();
  });
  form.after(clocks);
  const controls = element('div', '', 'control-row');
  controls.append(pause);
  content.append(controls, status);
  function keydown(event) {
    if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey
      || event.target.closest('input, select, button, a, textarea')) return;
    if (running) {
      event.preventDefault();
      tap(active);
    }
  }
  document.addEventListener('keydown', keydown);
  amounts = [300000, 300000];
  active = 0;
  finished = true;
  draw();
  status.textContent = 'Choose a time and start the game.';
  return () => {
    clearInterval(timer);
    document.removeEventListener('keydown', keydown);
  };
}

function diceRoller(content) {
  const quantity = numberInput(2, { min: 1, max: 100, step: 1 });
  const sides = select({ 4: '4', 6: '6', 8: '8', 10: '10', 12: '12', 20: '20', 100: '100' });
  sides.value = '6';
  const modifier = numberInput(0, { min: -10000, max: 10000, step: 1 });
  const fields = element('div', '', 'tool-fields');
  const help = element('p', 'A modifier is a bonus or penalty applied once to the total. If your dice add up to 7, a modifier of +2 gives 9 and −2 gives 5. Leave it at 0 to use the dice total as rolled.', 'description');
  help.id = 'dice-modifier-explanation';
  modifier.setAttribute('aria-describedby', help.id);
  fields.append(field('Dice', quantity), field('Sides', sides), field('Modifier', modifier));
  const history = element('ol', '', 'dice-history');
  const result = statusLine();
  const faces = element('p', '', 'dice-faces');
  toolForm(content, [fields, help], 'Roll dice', () => {
    const max = Number(sides.value);
    const sample = new Uint32Array(1);
    const ceiling = 2 ** 32 - (2 ** 32 % max);
    const dice = Array.from({ length: quantity.valueAsNumber }, () => {
      do { crypto.getRandomValues(sample); } while (sample[0] >= ceiling);
      return 1 + sample[0] % max;
    });
    const delta = modifier.valueAsNumber;
    const total = dice.reduce((sum, n) => sum + n, delta);
    faces.replaceChildren(...dice.map(value => element('span', String(value))));
    const adjusted = delta ? ` ${delta > 0 ? '+' : '−'} ${Math.abs(delta)}` : '';
    const roll = `${dice.length} × ${max}-sided${adjusted}`;
    result.textContent = `Total: ${total} · ${roll}`;
    history.prepend(element('li', `${roll} → ${total} (${dice.join(', ')})`));
    if (history.children.length > 10) history.lastElementChild.remove();
  });
  const past = element('details');
  past.append(element('summary', 'Roll history'), history);
  content.append(faces, result, past);
}

const fractions = { '¼': .25, '½': .5, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875 };
const amountPattern = /^(\s*)(?:(\d+)?\s*([¼½¾⅓⅔⅛⅜⅝⅞])|(?:(\d+)\s+)?(\d+)\/(\d+)|((?:\d+(?:\.\d+)?|\.\d+)))(?=\s|$)/;
function recipeScaler(content) {
  const original = numberInput(4, { min: .01 });
  const desired = numberInput(6, { min: .01 });
  const input = textBox(7, '2 cups flour\n1 1/2 tsp salt\n½ cup water');
  const fields = element('div', '', 'tool-fields');
  fields.append(field('Original servings', original), field('Desired servings', desired));
  toolForm(content, [fields, field('Ingredients', input)], 'Scale recipe', () => {
    const multiplier = desired.valueAsNumber / original.valueAsNumber;
    if (!Number.isFinite(multiplier)) return show('', 'Enter a smaller serving ratio.');
    let changed = 0;
    const output = input.value.split('\n').map(line => {
      const match = amountPattern.exec(line);
      if (!match) return line;
      const [token, space, whole, glyph, mixed, numerator, denominator, decimal] = match;
      const amount = glyph ? Number(whole || 0) + fractions[glyph]
        : decimal ? Number(decimal) : Number(mixed || 0) + Number(numerator) / Number(denominator);
      const result = amount * multiplier;
      if (!Number.isFinite(result)) return line;
      changed++;
      const value = Number(result.toPrecision(6));
      return space + value + line.slice(token.length);
    });
    show(output.join('\n'), `${changed} ${changed === 1 ? 'quantity' : 'quantities'} scaled. Other lines were left as entered.`);
  });
  const show = outputBox(content, 'Scaled ingredients', 7);
}

export const tabletopTools = { chessClock, diceRoller, recipeScaler };
