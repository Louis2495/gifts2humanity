import { gameResults } from './game-results.js';
import { button, element, shuffle, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const width = 640;
const height = 360;
const horizon = 105;
const finish = 309;
const reach = 820;
const laneWidth = 130;

export function skyCourier(content) {
  const result = gameResults(content);
  const canvas = element('canvas', '', 'runner');
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('aria-label', 'Sky Courier flight path');
  const ctx = canvas.getContext('2d');
  const status = statusLine();
  const controls = element('div', '', 'control-row runner-controls');
  const route = select({ standard: 'Classic route', scenic: 'Scenic · slower with a shield', expert: 'Expert · faster with more hazards' });
  const profiles = {
    standard: { speed: 178, max: 390, hazard: .55, double: 1300, spacing: 1, shield: 0 },
    scenic: { speed: 135, max: 280, hazard: .28, double: 2100, spacing: 1.16, shield: 1 },
    expert: { speed: 220, max: 460, hazard: .82, double: 650, spacing: .9, shield: 0 },
  };
  const bestKey = () => 'gifts2humanity-sky-courier-best' + (route.value === 'standard' ? '' : '-' + route.value);
  let shield = 0;
  let best = 0;
  try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { /* Storage can be disabled. */ }
  let lane = 0;
  let visualLane = 0;
  let entities = [];
  let distance = 0;
  let stars = 0;
  let nextRow = 0;
  let previousLane = 0;
  let last = 0;
  let frame = 0;
  let state = 'ready';

  const startButton = button('Start flight', () => {
    if (state === 'running') pause();
    else if (state === 'paused') resume();
    else start();
  }, 'button primary');
  const left = button('← Left', () => steer(-1));
  const right = button('Right →', () => steer(1));
  const quit = button('End flight', () => endFlight(false));
  function endFlight(crashed) {
    cancelAnimationFrame(frame);
    best = Math.max(best, score());
    try { localStorage.setItem(bestKey(), best); } catch { /* Storage unavailable. */ }
    state = 'over';
    updateControls();
    announce();
    draw();
    result.show({ heading: crashed ? 'Flight ended' : 'Flight complete', tone: crashed ? 'loss' : 'even',
      metrics: [['Score', score()], ['Stars', stars], ['Best score', best]], again: start });
  }
  controls.append(left, startButton, right, quit);
  content.append(field('Flight route', route), canvas, controls, status);
  route.addEventListener('change', () => {
    result.clear();
    try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { best = 0; }
    lane = visualLane = distance = stars = 0;
    entities = [];
    state = 'ready';
    updateControls();
    announce();
    draw();
  });
  let swipe;
  canvas.addEventListener('pointerdown', event => {
    if (state !== 'running' || event.pointerType === 'mouse') return;
    swipe = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointerup', event => {
    if (swipe?.id !== event.pointerId) return;
    const distance = event.clientX - swipe.x;
    swipe = undefined;
    if (Math.abs(distance) > 28) steer(Math.sign(distance));
  });
  canvas.addEventListener('lostpointercapture', () => { swipe = undefined; });

  function steer(direction) {
    if (state === 'running') lane = Math.max(-1, Math.min(1, lane + direction));
  }
  function updateControls() {
    const running = state === 'running';
    left.disabled = right.disabled = !running;
    route.disabled = running || state === 'paused';
    quit.disabled = !route.disabled;
    startButton.textContent = running ? 'Pause' : state === 'paused' ? 'Resume' : state === 'over' ? 'Fly again' : 'Start flight';
  }
  function announce() {
    if (state === 'ready') status.textContent = `Ready · Best: ${best}`;
    else if (state === 'paused') status.textContent = 'Flight paused.';
    else if (state === 'over') status.textContent = `Flight ended · Score: ${score()} · Best: ${best}`;
  }
  function score() {
    return Math.floor(distance / 20) + stars * 20;
  }
  function pause() {
    if (state !== 'running') return;
    cancelAnimationFrame(frame);
    state = 'paused';
    updateControls();
    announce();
    draw();
  }
  function resume() {
    state = 'running';
    last = 0;
    updateControls();
    status.textContent = 'Flight in progress.';
    frame = requestAnimationFrame(tick);
  }
  function start() {
    result.clear();
    lane = visualLane = previousLane = distance = stars = 0;
    entities = [];
    shield = profiles[route.value].shield;
    nextRow = 380;
    resume();
  }
  function addRow() {
    const open = shuffle([-1, 0, 1].filter(candidate => Math.abs(candidate - previousLane) <= 1))[0];
    const closed = shuffle([-1, 0, 1].filter(candidate => candidate !== open));
    entities.push({ lane: closed[0], at: nextRow, hazard: true });
    const profile = profiles[route.value];
    if (distance > profile.double && Math.random() < profile.hazard) entities.push({ lane: closed[1], at: nextRow, hazard: true });
    entities.push({ lane: open, at: nextRow, hazard: false });
    previousLane = open;
    nextRow += profile.spacing * Math.max(235, 320 - distance / 100);
  }
  function tick(now) {
    const elapsed = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const profile = profiles[route.value];
    distance += Math.min(profile.max, profile.speed + distance / 41) * elapsed;
    visualLane += (lane - visualLane) * Math.min(1, elapsed * 14);
    while (nextRow < distance + reach) addRow();
    for (const item of entities) {
      if (item.passed || item.at > distance) continue;
      item.passed = true;
      if (item.lane !== Math.round(visualLane)) continue;
      if (item.hazard) {
        if (shield) {
          shield--;
          status.textContent = 'Shield absorbed the collision.';
          continue;
        }
        endFlight(true);
        break;
      } else {
        stars++;
      }
    }
    entities = entities.filter(item => item.at > distance - 130);
    draw();
    if (state === 'running') frame = requestAnimationFrame(tick);
  }
  function project(depth) {
    const t = Math.max(0, 1 - depth / reach);
    return { y: horizon + (finish - horizon) * t * t, scale: 0.11 + 0.89 * t * t };
  }
  function polygon(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
  }
  function scenery() {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#213d63');
    sky.addColorStop(0.63, '#dc9da0');
    sky.addColorStop(1, '#f6ca9b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#f7d8ae';
    ctx.beginPath();
    ctx.arc(458, 78, 36, 0, Math.PI * 2);
    ctx.fill();
    polygon('#937b9e', [[0,160],[82,70],[136,123],[214,60],[273,123],[346,83],[430,135],[535,82],[640,140],[640,360],[0,360]]);
    polygon('#4b617f', [[0,150],[91,126],[162,167],[248,121],[320,174],[401,128],[482,161],[586,121],[640,142],[640,360],[0,360]]);
    polygon('#303e59', [[0,175],[275,horizon],[365,horizon],[640,175],[640,360],[0,360]]);
    polygon('#405169', [[275,horizon],[365,horizon],[595,height],[45,height]]);
    for (let depth = -(distance % 135); depth < reach; depth += 135) {
      const top = project(depth + 41);
      const bottom = project(depth);
      for (const edge of [-0.5, 0.5]) {
        const x = width / 2 + edge * laneWidth * top.scale;
        const farX = width / 2 + edge * laneWidth * bottom.scale;
        polygon('#99a6b5', [[x - 2 * top.scale,top.y],[x + 2 * top.scale,top.y],[farX + 2 * bottom.scale,bottom.y],[farX - 2 * bottom.scale,bottom.y]]);
      }
    }
  }
  function draw() {
    scenery();
    for (const item of [...entities].reverse()) {
      if (item.passed) continue;
      const { y, scale } = project(item.at - distance);
      const x = width / 2 + item.lane * laneWidth * scale;
      if (item.hazard) {
        polygon('#f09078', [[x-31*scale,y],[x-24*scale,y-21*scale],[x-8*scale,y-24*scale],[x+8*scale,y-51*scale],[x+29*scale,y-27*scale],[x+34*scale,y]]);
        polygon('#b84d53', [[x-31*scale,y],[x+8*scale,y-51*scale],[x+17*scale,y-18*scale],[x+34*scale,y]]);
      } else {
        polygon('#ffe49d', [[x,y-46*scale],[x+13*scale,y-30*scale],[x,y-13*scale],[x-13*scale,y-30*scale]]);
      }
    }
    const x = width / 2 + visualLane * laneWidth;
    polygon('#12273b', [[x-33,finish+12],[x+33,finish+12],[x+18,finish+21],[x-18,finish+21]]);
    polygon('#a5e7d8', [[x,finish-42],[x+38,finish+1],[x+9,finish-6],[x,finish+6],[x-9,finish-6],[x-38,finish+1]]);
    polygon('#4ba99f', [[x,finish-42],[x+38,finish+1],[x+9,finish-6],[x,finish+6]]);
    ctx.fillStyle = '#fff5dc';
    ctx.font = '600 19px system-ui';
    ctx.fillText(`Score ${score()}    ◆ ${stars}`, 18, 31);
    if (state !== 'running') {
      ctx.fillStyle = '#152640dc';
      ctx.fillRect(166, 146, 308, 58);
      ctx.fillStyle = '#fff5dc';
      ctx.textAlign = 'center';
      ctx.fillText(state === 'over' ? 'Flight ended' : state === 'paused' ? 'Paused' : 'Sky Courier', width / 2, 181);
      ctx.textAlign = 'left';
    }
  }
  function keydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) {
      if (state !== 'running') return;
      event.preventDefault();
      if (!event.repeat) steer(['ArrowLeft', 'a'].includes(event.key) ? -1 : 1);
    } else if (event.key.toLowerCase() === 'p') {
      if (state === 'running') pause();
      else if (state === 'paused') resume();
    }
  }
  function visibility() {
    if (document.hidden) pause();
  }
  document.addEventListener('keydown', keydown);
  document.addEventListener('visibilitychange', visibility);
  updateControls();
  announce();
  draw();
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('visibilitychange', visibility);
  };
}
