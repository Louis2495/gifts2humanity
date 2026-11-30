import { gameResults } from './game-results.js';
import { button, element, statusLine } from './ui.js';
import { field, select } from './tool-ui.js';

const width = 640;
const height = 420;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function droneRift(content) {
  const result = gameResults(content);
  const canvas = element('canvas', '', 'arcade-canvas action-canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Drone Rift arena. Move with arrow keys or W A S D.');
  const ctx = canvas.getContext('2d');
  const status = statusLine();
  const hud = element('div', '', 'action-hud');
  const upgrades = element('div', '', 'control-row rift-upgrades');
  const keys = new Set();
  const mode = select({ standard: 'Standard · 6 waves', training: 'Training · 4 waves', overload: 'Overload · 8 waves' });
  const profile = () => ({ standard: [6, 4, 1], training: [4, 6, .8], overload: [8, 3, 1.15] })[mode.value];
  const bestKey = () => 'gifts-rift-best' + (mode.value === 'standard' ? '' : '-' + mode.value);
  let player, enemies, bullets, particles, wave, score, best = 0;
  let spawned, nextSpawn, cooldown, elapsed, state = 'ready', target, pointer, previous, frame;
  try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { /* Storage unavailable. */ }

  function reset() {
    result.clear();
    player = { x: width / 2, y: height / 2, hp: profile()[1], speed: 220, rate: .34, spread: 1, shield: 0, angle: -Math.PI / 2 };
    enemies = [];
    bullets = [];
    particles = [];
    wave = score = 0;
    elapsed = 0;
    target = undefined;
  }
  function beginWave() {
    wave++;
    cooldown = nextSpawn = spawned = 0;
    bullets = [];
    transition('playing', `Wave ${wave} incoming.`);
  }
  function transition(next, message) {
    state = next;
    if (next !== 'playing') {
      if (pointer !== undefined && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      pointer = undefined;
      target = undefined;
      keys.clear();
    }
    start.textContent = ({ ready: 'Start run', playing: 'Pause', paused: 'Resume', upgrade: 'Choose an upgrade', lost: 'Play again', won: 'Play again' })[next];
    start.disabled = next === 'upgrade';
    upgrades.hidden = next !== 'upgrade';
    quit.disabled = !['playing', 'paused', 'upgrade'].includes(next);
    mode.disabled = ['playing', 'paused', 'upgrade'].includes(next);
    status.textContent = message;
    updateHud();
    draw();
    if (next === 'won' || next === 'lost') result.show({
      heading: next === 'won' ? 'Rift sealed!' : player.hp ? 'Mission ended' : 'Ship lost',
      summary: next === 'won' ? 'The Sentinel is down.' : undefined,
      tone: next === 'won' ? 'win' : player.hp ? 'even' : 'loss',
      metrics: [['Score', score], ['Wave reached', `${wave}/${profile()[0]}`], ['Best score', best]], again: restart });
  }
  function updateHud() {
    hud.textContent = `Wave ${wave || 1}/${profile()[0]} · Hull ${player.hp}/${profile()[1]} · Score ${score} · Best ${best}`;
  }
  function restart() {
    if (state === 'playing') return transition('paused', 'Run paused.');
    if (state === 'paused') return transition('playing', 'Run resumed.');
    if (state === 'upgrade') return;
    reset();
    beginWave();
    canvas.focus();
  }
  function spawn() {
    const side = Math.floor(Math.random() * 4);
    const vertical = side < 2;
    const kind = wave === profile()[0] && spawned === 7 + wave * 4 - 1 ? 'sentinel'
      : wave >= 3 && spawned % 6 === 5 ? 'tank' : wave >= 2 && spawned % 4 === 3 ? 'dart' : 'drone';
    enemies.push({
      x: vertical ? (side === 0 ? -14 : width + 14) : 27 + Math.random() * (width - 54),
      y: vertical ? 25 + Math.random() * (height - 50) : (side === 2 ? -14 : height + 14),
      size: kind === 'sentinel' ? 28 : kind === 'tank' ? 17 : kind === 'dart' ? 9 : 12,
      hp: kind === 'sentinel' ? 24 : kind === 'tank' ? 3 : 1,
      armor: kind === 'sentinel',
      pace: (kind === 'sentinel' ? 92 : kind === 'tank' ? 55 : kind === 'dart' ? 139 : 68 + wave * 8) * profile()[2],
      color: kind === 'sentinel' ? '#f8e476' : kind === 'tank' ? '#ffb076' : kind === 'dart' ? '#f589d4' : '#9b8aff',
    });
  }
  function blast(x, y, color) {
    for (let i = 0; i < 10; i++) {
      const angle = 2 * Math.PI * i / 10 + Math.random() * .3;
      const speed = 30 + Math.random() * 120;
      particles.push({ x, y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed, life: .34, color });
    }
  }
  function update(dt) {
    elapsed += dt;
    player.shield = Math.max(0, player.shield - dt);
    let x = Number(keys.has('d') || keys.has('ArrowRight')) - Number(keys.has('a') || keys.has('ArrowLeft'));
    let y = Number(keys.has('s') || keys.has('ArrowDown')) - Number(keys.has('w') || keys.has('ArrowUp'));
    if (target) {
      x = target.x - player.x;
      y = target.y - player.y;
    }
    const distance = Math.hypot(x, y);
    if (distance) {
      const move = target ? Math.min(distance, player.speed * dt) : player.speed * dt;
      player.x = clamp(player.x + move * x / distance, 13, width - 13);
      player.y = clamp(player.y + move * y / distance, 13, height - 13);
    }
    const total = 7 + wave * 4;
    nextSpawn -= dt;
    if (spawned < total && nextSpawn <= 0) {
      spawn();
      spawned++;
      nextSpawn = Math.max(.30, .84 - wave * .075) / profile()[2];
    }
    cooldown -= dt;
    let nearest;
    let range = Infinity;
    for (const enemy of enemies) {
      const gap = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (gap < range) {
        range = gap;
        nearest = enemy;
      }
    }
    if (nearest) {
      player.angle = Math.atan2(nearest.y - player.y, nearest.x - player.x);
      if (cooldown <= 0) {
        cooldown = player.rate;
        for (let shot = 0; shot < player.spread; shot++) {
          const angle = player.angle + (shot - (player.spread - 1) / 2) * .20;
          bullets.push({ x: player.x, y: player.y, dx: Math.cos(angle) * 450, dy: Math.sin(angle) * 450 });
        }
      }
    }
    for (const bullet of bullets) {
      bullet.x += bullet.dx * dt;
      bullet.y += bullet.dy * dt;
      for (const enemy of enemies) {
        if (enemy.hp <= 0 || Math.hypot(enemy.x - bullet.x, enemy.y - bullet.y) > enemy.size + 4) continue;
        bullet.hit = true;
        if (--enemy.hp === 0) {
          score += 10 * wave;
          blast(enemy.x, enemy.y, enemy.color);
          updateHud();
        }
        break;
      }
    }
    bullets = bullets.filter(bullet => !bullet.hit && bullet.x >= -8 && bullet.x <= width + 8 && bullet.y >= -8 && bullet.y <= height + 8);
    enemies = enemies.filter(enemy => enemy.hp > 0);
    for (const enemy of enemies) {
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      enemy.x += Math.cos(angle) * enemy.pace * dt;
      enemy.y += Math.sin(angle) * enemy.pace * dt;
      if (player.shield || Math.hypot(player.x - enemy.x, player.y - enemy.y) > enemy.size + 11) continue;
      player.hp--;
      player.shield = 1.12;
      if (!enemy.armor) enemy.hp = 0;
      blast(enemy.x, enemy.y, '#ffd79f');
      updateHud();
      if (!player.hp) {
        record();
        transition('lost', `Ship lost on wave ${wave}. Score ${score}.`);
        return;
      }
    }
    enemies = enemies.filter(enemy => enemy.hp > 0);
    particles = particles.filter(particle => {
      particle.life -= dt;
      particle.x += particle.dx * dt;
      particle.y += particle.dy * dt;
      return particle.life > 0;
    });
    if (spawned === total && !enemies.length) {
      record();
      if (wave === profile()[0]) transition('won', `Rift sealed! The Sentinel is down. Score ${score}.`);
      else transition('upgrade', `Wave ${wave} cleared. Choose an upgrade.`);
    }
  }
  function record() {
    if (score <= best) return;
    best = score;
    try { localStorage.setItem(bestKey(), String(best)); } catch { /* Storage unavailable. */ }
  }
  function draw() {
    ctx.fillStyle = '#10142d';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#273253';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 16; x < width; x += 32) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 18; y < height; y += 32) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#577e9d';
    ctx.strokeRect(5, 5, width - 10, height - 10);
    for (const bullet of bullets) {
      ctx.fillStyle = '#a3ffe2';
      ctx.fillRect(bullet.x - 2, bullet.y - 2, 5, 5);
    }
    for (const enemy of enemies) {
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(elapsed * 1.2);
      ctx.fillStyle = enemy.color;
      ctx.fillRect(-enemy.size * .72, -enemy.size * .72, enemy.size * 1.44, enemy.size * 1.44);
      ctx.fillStyle = '#26213c';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
      if (enemy.armor) {
        ctx.fillStyle = '#5c3c4c';
        ctx.fillRect(enemy.x - 25, enemy.y - 32, 50, 4);
        ctx.fillStyle = '#ffe883';
        ctx.fillRect(enemy.x - 25, enemy.y - 32, 50 * enemy.hp / 24, 4);
      }
    }
    for (const particle of particles) {
      ctx.globalAlpha = particle.life / .34;
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = '#a6ffe1';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-11, 10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, -10);
    ctx.closePath();
    ctx.fill();
    if (player.shield) {
      ctx.strokeStyle = '#b5eeff';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    if (state !== 'playing') {
      ctx.fillStyle = '#14142be8';
      ctx.fillRect(width / 2 - 151, height / 2 - 34, 302, 68);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e9ddff';
      ctx.font = '700 27px system-ui';
      ctx.fillText(({ ready: 'Drone Rift', paused: 'Paused', upgrade: 'Wave cleared', lost: 'Ship lost', won: 'Rift sealed' })[state], width / 2, height / 2 + 9);
      ctx.textAlign = 'start';
    }
  }
  function tick(now) {
    const dt = previous ? Math.min(.035, (now - previous) / 1000) : 0;
    previous = now;
    if (state === 'playing') {
      update(dt);
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function aim(event) {
    const box = canvas.getBoundingClientRect();
    target = { x: (event.clientX - box.left) * width / box.width, y: (event.clientY - box.top) * height / box.height };
  }
  canvas.addEventListener('pointerdown', event => {
    if (state !== 'playing' || pointer !== undefined) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
  });
  canvas.addEventListener('pointermove', event => { if (event.pointerId === pointer) aim(event); });
  canvas.addEventListener('lostpointercapture', () => { target = pointer = undefined; });

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
      if (state !== 'playing') return;
      event.preventDefault();
      keys.add(key);
    } else if (key === 'p' && !event.repeat && ['playing', 'paused'].includes(state)) restart();
  }
  function offKey(event) { keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key); }
  function pause() { if (state === 'playing') transition('paused', 'Run paused.'); }
  for (const [name, improve] of [
    ['Faster fire', () => { player.rate *= .73; }],
    ['Spread shot', () => { player.spread++; }],
    ['Repair + speed', () => { player.hp = Math.min(profile()[1], player.hp + 2); player.speed += 28; }],
  ]) {
    upgrades.append(button(name, () => {
      if (state !== 'upgrade') return;
      improve();
      beginWave();
      canvas.focus();
    }));
  }
  const start = button('Start run', restart, 'button primary');
  const quit = button('End mission', () => {
    record();
    transition('lost', `Mission ended on wave ${wave}. Score ${score}.`);
  });
  mode.addEventListener('change', () => {
    try { best = Number(localStorage.getItem(bestKey())) || 0; } catch { best = 0; }
    reset();
    transition('ready', 'Ready to launch.');
  });
  content.append(field('Mission', mode), element('p', 'Move with WASD, arrow keys, or a drag on the arena. Your ship fires automatically. Upgrade between waves, then defeat the armored Sentinel.'),
    canvas, hud, start, quit, upgrades, status);
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', offKey);
  window.addEventListener('blur', pause);
  reset();
  transition('ready', 'Ready to launch.');
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('keyup', offKey);
    window.removeEventListener('blur', pause);
  };
}
