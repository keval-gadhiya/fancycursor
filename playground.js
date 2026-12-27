/* Playground page: one big Mini, a yarn ball to throw, and a row of her moves.
   Frames are the app's own drawings (media/play, made by tools/play-mini.swift).
   More pets later: give each pet its own folder like media/play and a PETS entry. */
(() => {
'use strict';
const PETS = { mini: { dir: 'media/play/', name: 'Mini' } };
const pet = PETS.mini;
const M = window.Mini;
M.hide(); M.setQuiet(document.body);          // the small page cat stays away here
const $ = s => document.querySelector(s);
const arena = $('#arena'), cv = $('#cat'), cx = cv.getContext('2d'), yarn = $('#yarn'), floorEl = $('#floor');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* the moves in the row: [frames, label, sound] */
const MOVES = [
  ['sit', 'Sit'], ['meow', 'Meow', 'meow'], ['greet', 'Hello', 'mew'], ['purr', 'Purr', 'purr'],
  ['swatL', 'Swat', 'swish'], ['swatBoth', 'Both paws', 'swish'], ['roll', 'Roll', 'boing'], ['ball', 'Ball', 'tap'],
  ['dizzy', 'Dizzy', 'tumble'], ['wake', 'Stretch', 'mew'], ['lieDown', 'Lie down'], ['sleep', 'Sleep', 'snore'],
  ['eat', 'Eat', 'crunch'], ['drink', 'Drink', 'lick'], ['butterfly', 'Butterfly'], ['breakTime', 'Break'],
  ['walk', 'Walk'], ['run', 'Run']
];
const SOUND = Object.fromEntries(MOVES.filter(m => m[2]).map(m => [m[0], m[2]]));
const LOOP = { idle: 1, sit: 1, sleep: 1, walk: 1, run: 1 };
const MIRROR = { idle: 1, walk: 1, run: 1, swatL: 1, swatR: 1, swatBoth: 1, roll: 1, sit: 1, dizzy: 1, wake: 1, lieDown: 1 };   // no words in these, so she can face left

let man = null; const sheets = {};
const ready = m => man && man.moves[m] && man.moves[m].sheets.every(s => sheets[s] && sheets[s].complete && sheets[s].naturalWidth);
const loadMove = m => Promise.all(man.moves[m].sheets.map(s => new Promise(ok => {
  if (sheets[s]) return sheets[s].complete ? ok() : sheets[s].addEventListener('load', ok, { once: true });
  const i = sheets[s] = new Image(); i.onload = i.onerror = ok; i.src = pet.dir + s;
})));

/* ---------- size of everything ---------- */
let W = 0, H = 0, dpr = 1, scale = 1, floorY = 0;
function fit() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = arena.clientWidth; H = arena.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  floorY = H * (W < 600 ? 0.8 : 0.84);
  scale = Math.max(0.35, Math.min(1.25, (H * 0.62) / man.h, (W * 0.8) / man.w));
  floorEl.style.top = floorY + 'px';
  ball.r = Math.max(16, 28 * scale);
  yarn.style.width = yarn.style.height = ball.r * 2 + 'px';
  cat.x = Math.max(margin(), Math.min(W - margin(), cat.x || W / 2));
  if (!ball.held) ball.y = Math.min(ball.y, floorY - ball.r);
}
const margin = () => man.footX * scale * 0.9 + 10;

/* ---------- Mini ---------- */
const cat = { x: 0, face: 1, move: 'idle', f: 0, queue: [], target: null, busy: false, kicks: 0, idleT: 0 };
let current = '';                                      // the move picked in the row
function setMove(m) {
  if (!ready(m)) { loadMove(m); m = 'idle'; }
  if (!MIRROR[m]) cat.face = 1;
  cat.move = m; cat.f = 0;
  if (SOUND[m]) M.sfx(SOUND[m]);
  mark(m);
}
function play(list, picked) {
  cat.queue = list.slice(); cat.target = null;
  current = picked || '';
  next();
}
function next() {
  const m = cat.queue.shift();
  if (m) return setMove(m);
  current = ''; setMove(cat.target ? (cat.target.run ? 'run' : 'walk') : 'idle');
}
function walkTo(x, run, then) {
  cat.target = { x: Math.max(margin(), Math.min(W - margin(), x)), run, then };
  cat.queue = [];
  cat.face = cat.target.x >= cat.x ? 1 : -1;
  setMove(run ? 'run' : 'walk');
}

/* ---------- yarn ball ---------- */
const ball = { x: 0, y: 0, vx: 0, vy: 0, r: 28, held: false, spin: 0, rest: true };
const G = 2600;
function stepBall(dt) {
  if (ball.held) return;
  const wasAir = ball.y < floorY - ball.r - 1;
  ball.vy += G * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  if (ball.y > floorY - ball.r) {
    ball.y = floorY - ball.r;
    if (wasAir && ball.vy > 380) M.sfx('thud');
    ball.vy = Math.abs(ball.vy) > 220 ? -ball.vy * 0.5 : 0;
    ball.vx *= 0.985;
  }
  if (ball.y >= floorY - ball.r - 0.5) ball.vx *= Math.pow(0.35, dt);
  if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx) * 0.6; }
  if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx) * 0.6; }
  if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy) * 0.4; }
  ball.spin += ball.vx * dt / ball.r;
  const still = Math.abs(ball.vx) < 25 && ball.vy === 0;
  if (still && !ball.rest) { ball.rest = true; chase(); }
  if (!still) ball.rest = false;
}
function drawBall() {
  yarn.style.transform = `translate(${ball.x - ball.r}px,${ball.y - ball.r}px) rotate(${ball.spin}rad)`;
}
/* she goes to the ball and plays with it, a few times, then sits */
function chase() {
  if (current || reduced) return;
  if (cat.kicks >= 3) { cat.kicks = 0; play(['sit']); return; }
  const reach = man.footX * scale * 0.95 + ball.r * 0.6;
  const side = ball.x >= cat.x ? 1 : -1;
  let x = ball.x - side * reach;
  if (x < margin() || x > W - margin()) x = ball.x + side * reach;   // against a wall: come from the other side
  walkTo(x, Math.abs(x - cat.x) > W * 0.25, () => {
    cat.face = ball.x >= cat.x ? 1 : -1;
    const m = ['swatL', 'roll', 'swatBoth'][cat.kicks % 3];
    cat.kicks++; play([m]); cat.kickAt = Math.floor(man.moves[m].n * 0.45);
  });
}
function kick() {
  const dx = ball.x - cat.x;
  if (Math.abs(dx) > man.footX * scale * 1.6 + ball.r || ball.held) return;
  ball.vx = cat.face * (500 + Math.random() * 500); ball.vy = -(400 + Math.random() * 500); ball.rest = false;
  M.sfx('tap');
}

/* drag and throw */
let drag = null;
yarn.addEventListener('pointerdown', e => {
  e.preventDefault(); yarn.setPointerCapture(e.pointerId);
  ball.held = true; ball.vx = ball.vy = 0;
  const r = arena.getBoundingClientRect();
  drag = { ox: e.clientX - r.left - ball.x, oy: e.clientY - r.top - ball.y, pts: [] };
  wakeUp();
});
yarn.addEventListener('pointermove', e => {
  if (!drag) return;
  const r = arena.getBoundingClientRect();
  ball.x = Math.max(ball.r, Math.min(W - ball.r, e.clientX - r.left - drag.ox));
  ball.y = Math.max(ball.r, Math.min(floorY - ball.r, e.clientY - r.top - drag.oy));
  drag.pts.push([performance.now(), ball.x, ball.y]); if (drag.pts.length > 6) drag.pts.shift();
  if (!current && !cat.target && cat.move === 'idle') cat.face = ball.x >= cat.x ? 1 : -1;
});
const drop = () => {
  if (!drag) return;
  const p = drag.pts, a = p[0], b = p[p.length - 1];
  if (a && b && b[0] - a[0] > 0 && performance.now() - b[0] < 120) {
    const t = (b[0] - a[0]) / 1000;
    ball.vx = Math.max(-2200, Math.min(2200, (b[1] - a[1]) / t)); ball.vy = Math.max(-2200, Math.min(2200, (b[2] - a[2]) / t));
  }
  ball.held = false; ball.rest = false; drag = null; cat.kicks = 0; current = '';
  if (Math.abs(ball.vx) > 300) M.sfx('swish');
};
yarn.addEventListener('pointerup', drop); yarn.addEventListener('pointercancel', drop);

/* ---------- mouse and touch on Mini ---------- */
const onCat = (px, py) => {
  const w = man.w * scale, h = man.h * scale, left = cat.x - (cat.face > 0 ? man.footX : man.w - man.footX) * scale, top = floorY - man.footY * scale;
  return px > left + w * 0.15 && px < left + w * 0.85 && py > top + h * 0.3 && py < floorY + 6;
};
let pets = 0, lastTap = 0, lastHello = 0;
arena.addEventListener('pointerdown', e => {
  if (e.target === yarn) return;
  const r = arena.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  wakeUp();
  if (onCat(px, py)) {
    const now = performance.now();
    if (now - lastTap < 350) play(['dizzy'], 'dizzy'); else play([pets++ % 2 ? 'meow' : 'purr'], pets % 2 ? 'purr' : 'meow');
    lastTap = now;
  } else if (py > floorY - 40) walkTo(px, Math.abs(px - cat.x) > W * 0.3);   // tap the floor: she goes there
});
arena.addEventListener('pointermove', e => {
  wakeUp();
  if (e.pointerType !== 'mouse' || current || cat.target) return;
  const r = arena.getBoundingClientRect();
  if (onCat(e.clientX - r.left, e.clientY - r.top) && performance.now() - lastHello > 12000 && cat.move === 'idle') { lastHello = performance.now(); play(['greet']); }
});
arena.addEventListener('wheel', e => { if (cat.move !== 'roll' && !cat.target) play(['roll'], 'roll'); }, { passive: true });
function wakeUp() {
  cat.idleT = 0;
  if (cat.move === 'sleep' && !current) play(['wake']);
}

/* ---------- the row ---------- */
const row = $('#moves'), btns = {};
for (const [m, label] of MOVES) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'mv'; b.dataset.m = m;
  const t = document.createElement('canvas'); t.width = 144; t.height = 116;
  b.append(t, document.createTextNode(label)); row.appendChild(b); btns[m] = b;
  b.addEventListener('click', () => {
    wakeUp(); cat.kicks = 0;
    if (m === 'walk' || m === 'run') { current = m; walkTo(cat.x < W / 2 ? W - margin() : margin(), m === 'run'); return; }
    if (m === 'sleep') { play(['lieDown', 'sleep'], m); return; }
    play([m], m);
  });
}
function mark(m) {
  const on = current || (m === 'walk' || m === 'run' ? '' : m);
  for (const k in btns) btns[k].classList.toggle('on', k === on && k !== 'idle');
}
function thumb(m) {
  const mv = man.moves[m], i = Math.floor(mv.n * (m === 'walk' || m === 'run' ? 0.2 : 0.5)), img = sheets[mv.sheets[Math.floor(i / mv.per)]];
  const j = i % mv.per, t = btns[m].querySelector('canvas'), x = t.getContext('2d');
  x.clearRect(0, 0, t.width, t.height);
  const sw = man.w * (m === "ball" || m === "butterfly" ? 1 : 0.86), sh = man.h * 0.78, k = Math.min(t.width / sw, t.height / sh);   // the part of the frame she fills
  x.drawImage(img, (j % mv.cols) * man.w, Math.floor(j / mv.cols) * man.h + man.h - sh, sw, sh, (t.width - sw * k) / 2, t.height - sh * k, sw * k, sh * k);
}

/* ---------- drawing ---------- */
function drawCat() {
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
  const mv = man.moves[cat.move]; if (!mv || !ready(cat.move)) return;
  const i = cat.f % mv.n, img = sheets[mv.sheets[Math.floor(i / mv.per)]], j = i % mv.per;
  const w = man.w * scale, h = man.h * scale;
  cx.setTransform(dpr * cat.face, 0, 0, dpr, cat.x * dpr, (floorY - man.footY * scale) * dpr);
  cx.drawImage(img, (j % mv.cols) * man.w, Math.floor(j / mv.cols) * man.h, man.w, man.h, -man.footX * scale, 0, w, h);
}

let acc = 0, last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  stepBall(dt); drawBall();
  if (reduced && !current) { cat.move = 'idle'; cat.f = 0; drawCat(); return; }
  cat.idleT += dt;
  if (cat.idleT > 25 && cat.move === 'idle' && !current) { cat.idleT = 0; play(['lieDown', 'sleep']); }
  if (cat.target) {
    const speed = (cat.target.run ? 520 : 200) * scale, d = cat.target.x - cat.x;
    if (Math.abs(d) <= speed * dt) {
      cat.x = cat.target.x; const then = cat.target.then; cat.target = null;
      if (current === 'walk' || current === 'run') current = '';
      if (then) then(); else next();
    } else cat.x += Math.sign(d) * speed * dt;
  }
  acc += dt;
  const step = 1 / man.fps;
  while (acc >= step) {
    acc -= step; cat.f++;
    if (cat.kickAt && cat.f === cat.kickAt) { cat.kickAt = 0; kick(); }
    const n = man.moves[cat.move].n;
    if (cat.f >= n) {
      if (cat.target) cat.f = 0;
      else if (cat.queue.length) next();
      else if (LOOP[cat.move] && (cat.move !== 'sit' || current === 'sit')) cat.f = 0;
      else { const was = current; current = ''; setMove('idle'); if (was === 'dizzy' || !was) { if (ball.rest && !ball.held && !reduced && cat.kicks && cat.kicks < 3) chase(); } }
    }
  }
  drawCat();
}

/* ---------- start ---------- */
const snd = $('#snd');
snd.addEventListener('click', () => {
  const on = !M.sound; M.setSound(on);
  snd.setAttribute('aria-pressed', on); snd.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
  $('#snd-w').style.display = on ? '' : 'none'; $('#snd-x').style.display = on ? 'none' : '';
});
$('#snd-w').style.display = 'none';

fetch(pet.dir + 'play.json').then(r => r.json()).then(async j => {
  man = j;
  fit(); addEventListener('resize', fit);
  ball.x = W * 0.78; ball.y = floorY - ball.r; cat.x = W * 0.4;
  await loadMove('idle'); setMove('idle'); requestAnimationFrame(tick);
  for (const [m] of MOVES) { await loadMove(m); thumb(m); }
});
})();
