import { button, element, shuffle, statusLine } from './ui.js';
import { field } from './tool-ui.js';

const passages = [
  'The footpath followed a narrow stream through an orchard. At the old stone bridge, a pair of swallows dipped low over the water before turning back into the trees. The air smelled of rain and fresh leaves.',
  'A warm light shone in the kitchen. On the table sat a blue bowl, a loaf of bread, and a note asking us to leave the back door open. We set our muddy boots outside and started a pot of tea.',
  'For most of the morning, the harbor was quiet. Then the tide rose, the fishing boats began to move, and the gulls called to each other from the rooftops. By noon the market was full.',
  'I packed a notebook, a pencil, and a map before setting out. The trail wound past a meadow and climbed toward a ridge. From the top, the roads below looked like threads laid across a green blanket.',
  'The library clock ticked softly above the stairs. Someone had left a row of books on the windowsill, each with a different colored spine. I picked the smallest one and took it to a chair by the window.',
];

function typingTest(content) {
  const duration = 30;
  let deck = shuffle(passages);
  let target, spans, started, timer;
  const passage = element('p', '', 'typing-passage');
  const input = element('textarea');
  input.rows = 3;
  input.spellcheck = false;
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('aria-describedby', 'typing-passage');
  passage.id = 'typing-passage';
  const time = element('p', '', 'typing-time');
  const result = statusLine();

  function reset() {
    clearInterval(timer);
    const previous = target;
    if (!deck.length) deck = shuffle(passages.filter(text => text !== previous));
    target = deck.pop();
    spans = Array.from(target, char => element('span', char));
    passage.replaceChildren(...spans);
    input.disabled = false;
    input.maxLength = target.length;
    input.value = '';
    result.textContent = 'The clock starts when you begin typing.';
    time.textContent = `${duration} seconds`;
    started = undefined;
  }
  function finish(elapsed) {
    clearInterval(timer);
    const entries = input.value;
    const correct = Array.from(entries).filter((char, i) => char === target[i]).length;
    const wpm = Math.round(correct / 5 / (Math.max(elapsed, 1) / 60));
    const accuracy = entries.length ? Math.round(correct / entries.length * 100) : 0;
    input.disabled = true;
    time.textContent = 'Finished';
    result.textContent = `${wpm} WPM · ${accuracy}% accuracy · ${correct} correct characters`;
  }
  function tick() {
    const elapsed = (performance.now() - started) / 1000;
    const left = Math.max(0, Math.ceil(duration - elapsed));
    time.textContent = `${left} ${left === 1 ? 'second' : 'seconds'} left`;
    if (!left) finish(duration);
  }
  input.addEventListener('input', () => {
    if (!started && input.value) {
      started = performance.now();
      timer = setInterval(tick, 100);
      result.textContent = '';
    }
    const text = input.value;
    spans.forEach((span, i) => {
      span.className = i >= text.length ? '' : text[i] === target[i] ? 'typing-correct' : 'typing-wrong';
    });
    if (text.length >= target.length && started) finish((performance.now() - started) / 1000);
  });
  input.addEventListener('paste', event => {
    event.preventDefault();
    result.textContent = 'Type the passage to measure your speed.';
  });
  input.addEventListener('drop', event => event.preventDefault());
  content.append(passage, field('Type the passage', input), time, result, button('New passage', () => {
    reset();
    input.focus();
  }));
  reset();
  return () => clearInterval(timer);
}

function downloadSpeed(content) {
  const bytes = 4 * 1024 * 1024;
  const notes = element('p', 'Transfers a 4 MiB sample from this site. Results estimate download speed to this host. Your connection, device, and the server can all affect the result.');
  const status = statusLine();
  const progress = element('progress');
  progress.max = bytes;
  progress.setAttribute('aria-label', 'Download progress');
  progress.hidden = true;
  let active;
  const go = button('Start test', run, 'button primary');
  const cancel = button('Cancel', () => active?.abort());
  cancel.disabled = true;

  async function run() {
    const test = new AbortController();
    active = test;
    go.disabled = true;
    cancel.disabled = false;
    progress.hidden = false;
    progress.value = 0;
    status.textContent = 'Testing download speed…';
    const url = new URL('./assets/speed-sample.bin', import.meta.url);
    url.searchParams.set('sample', crypto.randomUUID());
    const timeout = setTimeout(() => test.abort('timeout'), 45000);
    try {
      const start = performance.now();
      const response = await fetch(url, { cache: 'no-store', signal: test.signal });
      if (!response.ok || !response.body) throw new Error('The speed sample could not be downloaded.');
      const headers = performance.now();
      const reader = response.body.getReader();
      let received = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        received += value.byteLength;
        progress.value = received;
      }
      if (received !== bytes) throw new Error('The speed sample was incomplete. Try again.');
      const total = Math.max(1, performance.now() - start);
      const mbps = received * 8 / (total * 1000);
      status.textContent = `${mbps.toFixed(mbps < 10 ? 2 : 1)} Mbps download estimate · ${Math.round(headers - start)} ms to response headers`;
    } catch (error) {
      status.textContent = test.signal.reason === 'timeout' ? 'The sample took longer than 45 seconds. Try again.'
        : test.signal.aborted ? 'Test canceled.' : error.message;
    } finally {
      clearTimeout(timeout);
      if (active === test) active = undefined;
      go.disabled = false;
      cancel.disabled = true;
      progress.hidden = true;
    }
  }
  content.append(notes, go, cancel, progress, status);
  return () => active?.abort();
}

export const speedTools = { typingTest, downloadSpeed };
