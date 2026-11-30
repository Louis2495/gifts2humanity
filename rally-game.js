import { gameResults } from './game-results.js';
import { button, element, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const width = 640;
const height = 390;
const end = 1700;
const trackList = {
  glacier: { name: 'Glacier Run', curve: .32, palette: ['#213c63', '#97e6ff', '#fff0b3'], gates: [-.42, .4, .0, -.48, .44, .12, -.40, .48, -.12, .2, -.45, .42] },
  dusk: { name: 'Violet Pass', curve: .61, palette: ['#49326d', '#f0acff', '#baeeff'], gates: [.46, -.04, -.53, .49, -.26, .44, -.54, .18, .55, -.38, -.07, .56] },
  storm: { name: 'Whiteout', curve: .84, palette: ['#314457', '#bdedff', '#ffbc9c'], gates: [-.52, .56, -.54, .57, -.38, .50, -.56, .43, -.54, .55, -.53, .43] },
};
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

export function icegateRally(content) {
  const result = gameResults(content);
  const canvas = element('canvas', '', 'arcade-canvas action-canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Icegate Rally track. Steer with the left and right arrows.');
  const ctx = canvas.getContext('2d');
  const selector = select(Object.fromEntries(Object.entries(trackList).map(([id, track]) => [id, track.name])));
  const status = statusLine();
  const hud = element('p', '', 'action-hud');
  const controls = element('div', '', 'control-row arcade-controls');
  const splitList = element('ol', '', 'rally-splits');
  const splits = element('details');
  splits.append(element('summary', 'Gate splits'), splitList);
  splits.hidden = true;
  const keys = new Set();
  let track, x, speed, velocity, course, elapsed, penalty, clear, gateIndex, gates, best, bestSplits, currentSplits, boost, notice, state, target, pointer, frame, last;
  const start = button('Start race', startOrPause, 'button primary');

  function setup() {
    result.clear();
    track = trackList[selector.value];
    gates = track.gates.map((center, i) => ({ at: 160 + i * 127, center, width: selector.value === 'storm' ? .24 : .32 }));
    x = velocity = speed = elapsed = penalty = course = clear = gateIndex = boost = 0;
    target = pointer = undefined;
    notice = '';
    currentSplits = [];
    splitList.replaceChildren();
    splits.hidden = true;
    splits.open = false;
    state = 'ready';
    keys.clear();
    bestSplits = [];
    try {
      best = Number(localStorage.getItem('gifts-rally-' + selector.value)) || 0;
      const saved = JSON.parse(localStorage.getItem('gifts-rally-splits-' + selector.value));
      if (Array.isArray(saved) && saved.length === gates.length && saved.every(Number.isFinite)) bestSplits = saved;
    } catch { best = 0; }
    setState('ready');
  }
  function setState(next, message = '') {
    state = next;
    if (next !== 'racing') {
      if (pointer !== undefined && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      pointer = undefined;
      target = undefined;
      keys.clear();
    }
    selector.disabled = next === 'racing' || next === 'paused';
    start.textContent = ({ ready: 'Start race', racing: 'Pause', paused: 'Resume', finished: 'Race again' })[next];
    status.textContent = message;
    renderHud();
    draw();
  }
  function startOrPause() {
    if (state === 'racing') return setState('paused', 'Race paused.');
    if (state === 'finished') setup();
    setState('racing');
    canvas.focus();
  }
  function renderHud() {
    const total = elapsed + penalty;
    const message = `${total.toFixed(1)}s · ${clear}/${gates.length} gates · ${Math.floor(Math.min(1, course / end) * 100)}%${best ? ` · Best ${best.toFixed(1)}s` : ''}`;
    if (hud.textContent !== message) hud.textContent = message;
  }
  function update(dt) {
    const direction = target === undefined
      ? Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a'))
      : clamp((target - x) * 7, -1, 1);
    const brake = keys.has('ArrowDown') || keys.has('s');
    const turn = track.curve * Math.sin(course / 95);
    velocity += (direction * 4.3 - velocity * 3.3 - turn * (speed / 60)) * dt;
    x = clamp(x + velocity * dt, -.96, .96);
    boost = Math.max(0, boost - dt);
    const fastest = brake ? 28 : boost ? 95 : Math.abs(x) > .88 ? 47 : 67;
    speed += Math.min(1, dt * 2.8) * (fastest - speed);
    course += speed * dt;
    elapsed += dt;
    while (gateIndex < gates.length && course >= gates[gateIndex].at) {
      const gate = gates[gateIndex++];
      if (Math.abs(x - gate.center) <= gate.width) {
        clear++;
        boost = .75;
        notice = 'GATE CLEAR · BOOST';
      } else {
        penalty += 2;
        notice = 'MISSED GATE · +2s';
      }
      const split = elapsed + penalty;
      currentSplits.push(split);
      const difference = bestSplits.length ? split - bestSplits[gateIndex - 1] : null;
      const compare = difference === null ? '' : ` · ${difference >= 0 ? '+' : '−'}${Math.abs(difference).toFixed(1)}s vs best`;
      splits.hidden = false;
      splitList.append(element('li', `Gate ${gateIndex} · ${split.toFixed(1)}s${compare} · ${notice.startsWith('GATE') ? 'Clear' : 'Missed'}`));
      status.textContent = notice + compare;
    }
    if (course >= end) {
      const total = elapsed + penalty;
      const fastest = !best || total < best;
      if (fastest) {
        best = total;
        try {
          localStorage.setItem('gifts-rally-' + selector.value, String(best));
          localStorage.setItem('gifts-rally-splits-' + selector.value, JSON.stringify(currentSplits));
        } catch { /* Storage unavailable. */ }
      }
      setState('finished', `Finished in ${total.toFixed(1)}s with ${clear} of ${gates.length} gates.`);
      result.show({ heading: fastest ? 'New course record!' : 'Finish line crossed!',
        summary: track.name, metrics: [['Time', `${total.toFixed(1)}s`], ['Gates', `${clear}/${gates.length}`],
          ['Best time', `${best.toFixed(1)}s`]], again: startOrPause, action: 'Race this course again' });
    }
    renderHud();
  }
  function project(depth) {
    const t = Math.max(0, 1 - depth / 330);
    const curve = Math.sin((course + depth) / 95) - Math.sin(course / 95);
    return { y: 117 + 230 * t * t, center: 320 + curve * track.curve * 81, span: 25 + 208 * t * t };
  }
  function polygon(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x0, y0], i) => i ? ctx.lineTo(x0, y0) : ctx.moveTo(x0, y0));
    ctx.closePath();
    ctx.fill();
  }
  function draw() {
    ctx.fillStyle = '#11182d';
    ctx.fillRect(0, 0, width, height);
    const [sky, ice, light] = track.palette;
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#15172c');
    gradient.addColorStop(.55, sky);
    gradient.addColorStop(1, '#171a31');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    polygon([[0,147],[79,69],[123,99],[201,57],[280,134],[392,82],[474,130],[550,73],[640,141],[640,390],[0,390]], sky);
    for (let d = 330; d > -60; d -= 12) {
      const far = project(d);
      const near = project(d - 12);
      polygon([[far.center - far.span,far.y],[far.center + far.span,far.y],[near.center + near.span,near.y],[near.center - near.span,near.y]], Math.floor((course + d) / 20) % 2 ? '#385771' : '#3e617a');
      for (const side of [-1, 1]) {
        polygon([[far.center+side*far.span,far.y],[far.center+side*(far.span-3),far.y],[near.center+side*(near.span-3),near.y],[near.center+side*near.span,near.y]], ice);
      }
    }
    for (const gate of [...gates].reverse()) {
      const gap = gate.at - course;
      if (gap < 0 || gap > 330) continue;
      const point = project(gap);
      for (const side of [-1, 1]) {
        const post = point.center + point.span * (gate.center + side * gate.width);
        const bar = 2 + point.span * .022;
        ctx.fillStyle = light;
        ctx.fillRect(post - bar / 2, point.y - 4 - point.span / 4, bar, 4 + point.span / 4);
      }
    }
    const car = project(0).center + x * project(0).span;
    polygon([[car-19,352],[car-9,328],[car+9,328],[car+21,352],[car+10,364],[car-12,364]], '#a6ffdf');
    polygon([[car-11,352],[car,337],[car+12,352]], '#274869');
    if (boost) polygon([[car-8,366],[car+8,366],[car,381]], '#ffb39b');
    if (state !== 'racing') {
      ctx.fillStyle = '#16162ce5';
      ctx.fillRect(155, 156, 330, 72);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f0e7ff';
      ctx.font = '700 27px system-ui';
      ctx.fillText(state === 'ready' ? track.name : state === 'paused' ? 'Paused' : 'Finish!', 320, 200);
      ctx.textAlign = 'start';
    } else if (notice) {
      ctx.fillStyle = '#fff4e3';
      ctx.font = '700 14px system-ui';
      ctx.fillText(notice, 20, 27);
    }
  }
  function tick(now) {
    const dt = last ? Math.min(.04, (now - last) / 1000) : 0;
    last = now;
    if (state === 'racing') {
      update(dt);
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function keydown(event) {
    const key = event.key.toLowerCase();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['arrowleft', 'arrowright', 'arrowdown', 'a', 'd', 's'].includes(key) && state === 'racing') {
      event.preventDefault();
      keys.add(event.key.length > 1 ? event.key : key);
    } else if (key === 'p' && !event.repeat && ['racing', 'paused'].includes(state)) startOrPause();
  }
  function keyup(event) { keys.delete(event.key.length > 1 ? event.key : event.key.toLowerCase()); }
  function pause() { if (state === 'racing') setState('paused', 'Race paused.'); }
  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    target = clamp(((event.clientX - rect.left) / rect.width * width - 320) / 233, -.96, .96);
  }
  canvas.addEventListener('pointerdown', event => {
    if (state !== 'racing' || pointer !== undefined) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
  });
  canvas.addEventListener('pointermove', event => { if (event.pointerId === pointer) aim(event); });
  canvas.addEventListener('lostpointercapture', () => { pointer = target = undefined; });
  selector.addEventListener('change', setup);
  controls.append(start, button('Restart race', setup));
  content.append(element('p', 'Steer through the gates with left and right arrows or drag on the track. Clean gates boost your speed. Down arrow brakes. A miss adds two seconds.'),
    field('Track', selector), canvas, hud, controls, status, splits);
  document.addEventListener('keydown', keydown);
  document.addEventListener('keyup', keyup);
  window.addEventListener('blur', pause);
  setup();
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', pause);
  };
}
