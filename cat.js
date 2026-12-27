/* Fancy Cursor website: Mini lives on the page.
   Behaviour follows the Windows app (windows/Program.cs). Pictures are the app's own frames,
   packed for the web by tools/pack.py into frames/*.webp + frames/frames-<group>.json.
   Plain JavaScript, no build step. */
(() => {
'use strict';
const FR = 'frames/';
const groups = {};           // name -> manifest group
const atlases = {};          // "group-layer" -> {img, ready, tinted:{colour:canvas}}
let man = null;              // shared numbers (w, h, atX, atY)
const rm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- settings the page can change ---------- */
const S = window.Mini = {
  on: true, sound: false, size: 96, colour: '#1C1C1E', eye: '', autoEye: '',
  looks: { stripes: true, socks: true, scarf: false, glasses: false, cap: false, santa: false },
  toysReady: false,
  play: null,                // play('ball'|'eat'|'butterfly'|'meow'|'purr'|'dizzy'|'drink'|'breakTime'|'focusDone')
  onChange: null
};
S.reduced = rm.matches;
const isPhone = matchMedia('(pointer: coarse)').matches;
if (isPhone) S.size = 72; else if (innerWidth >= 1100) S.size = 176;   // big on a big screen
try { const v = JSON.parse(localStorage.getItem('fc-mini') || '{}'); Object.assign(S.looks, v.looks || {}); if (v.colour) S.colour = v.colour; if (v.eye) S.eye = v.eye; if (v.autoEye) S.autoEye = v.autoEye; if (v.size) S.size = v.size; if (v.sound) S.sound = false; if (v.on === false) S.on = false; } catch (_) {}
S.save = () => { try { localStorage.setItem('fc-mini', JSON.stringify({ looks: S.looks, colour: S.colour, eye: S.eye, autoEye: S.autoEye, size: S.size, on: S.on })); } catch (_) {} };

/* ---------- loading ---------- */
function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = src; }); }
async function loadGroup(g, layers) {
  if (!groups[g]) {
    const j = await (await fetch(FR + 'frames-' + g + '.json')).json();
    man = man || j; groups[g] = j.groups[g];
  }
  const G = groups[g];
  await Promise.all(layers.filter(l => G.layers[l]).map(async l => {
    const k = g + '-' + l;
    if (atlases[k]) return atlases[k].p;
    atlases[k] = { tinted: {} };
    atlases[k].p = loadImg(FR + G.layers[l].file).then(img => { atlases[k].img = img; img.decode && img.decode().catch(() => {}); });
    return atlases[k].p;
  }));
}
const BASE = ['base', 'top', 'top_m'];
/* big and Retina screens: every move is drawn from 3x sharper frames, loaded one move at a time when she first does it */
const FRHD = 'frames-hd/';
let HD = null, hdWant = false;
function hdReady(name) {
  if (!HD || !HD.anims[name]) return false;
  const gn = 'hd:' + name, A = HD.anims[name];
  if (!groups[gn]) groups[gn] = { anims: {}, step: { [name]: A.step }, mirror: { [name]: A.mirror }, layers: A.layers };
  const need = ['base', 'top', 'top_m', ...lookLayers()].filter(l => A.layers[l]);
  let ok = true;
  for (const l of need) {
    const k = gn + '-' + l;
    if (!atlases[k]) { atlases[k] = { tinted: {} }; atlases[k].p = loadImg(FRHD + A.layers[l].file).then(img => { atlases[k].img = img; dirty = true; }).catch(() => {}); }
    if (!atlases[k].img) ok = false;
  }
  return ok;
}
const lookLayers = () => {
  const L = [];
  if (S.colour.toUpperCase() !== '#1C1C1E') L.push('fur', 'lines', 'eyes');
  if (S.looks.stripes || S.eye) L.push('stripes', 'eyes');
  if (S.looks.socks) L.push('socks');
  for (const k of ['scarf', 'glasses', 'cap', 'santa']) if (S.looks[k]) L.push(k);
  if (S.looks.cap || S.looks.santa) L.push('top_h', 'top_hm');
  return L;
};
async function ensureLooks() { await Promise.all(Object.keys(groups).map(g => loadGroup(g, lookLayers()))); dirty = true; }
S.refresh = () => { S.save(); ensureLooks(); dirty = true; };

/* tint a mask atlas once per colour */
function tinted(k, col) {
  const a = atlases[k]; if (!a || !a.img) return null;
  if (a.tinted[col]) return a.tinted[col];
  const c = document.createElement('canvas'); c.width = a.img.width; c.height = a.img.height;
  const x = c.getContext('2d'); x.drawImage(a.img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  a.tinted = { [col]: c }; return c;     // keep only the latest colour
}

/* colours that go with the fur (same rules as the app) */
const hex = h => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const mix = (a, b, t) => '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
const luma = c => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;

/* ---------- sounds, made in code like the app (off until the visitor turns them on) ---------- */
let ac = null; const sbuf = {};
function noiseGen(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed >>> 8) / (1 << 24) * 2 - 1; }; }
const makers = {
  meow: [0.55, () => { let ph = 0; return (t, p) => { const f = 520 + 380 * Math.sin(Math.PI * Math.min(p * 1.6, 1)) - 180 * p; ph += 2 * Math.PI * f / 44100; const e = Math.min(t / 0.04, 1) * Math.pow(1 - p, 1.2); return (Math.sin(ph) + .5 * Math.sin(2 * ph) + .25 * Math.sin(3 * ph) + .1 * Math.sin(4 * ph)) * e * .3; }; }],
  mew: [0.22, () => { let ph = 0; return (t, p) => { const f = 900 + 250 * Math.sin(Math.PI * p); ph += 2 * Math.PI * f / 44100; return (Math.sin(ph) + .3 * Math.sin(2 * ph)) * Math.min(t / .02, 1) * (1 - p) * .22; }; }],
  purr: [1.6, () => { const n = noiseGen(1); let lp = 0; return (t, p) => { lp += (n() - lp) * .05; const am = .5 + .5 * Math.sin(2 * Math.PI * 26 * t), e = Math.min(t / .15, 1) * Math.min((1 - p) / .2, 1); return (lp * 4 * am + .3 * Math.sin(2 * Math.PI * 52 * t) * am) * e * .5; }; }],
  snore: [1.4, () => { const n = noiseGen(3); let lp = 0; return (t, p) => { lp += (n() - lp) * .03; const b = p < .55 ? Math.sin(Math.PI * p / .55) : .5 * Math.sin(Math.PI * (p - .55) / .45); return (lp * 3 + .15 * Math.sin(2 * Math.PI * 70 * t) * (p < .55 ? 1 : 0)) * b * .18; }; }],
  tumble: [0.35, () => { const n = noiseGen(11); let lp = 0; return (t, p) => { lp += (n() - lp) * .08; return lp * 2 * Math.sin(Math.PI * p) * (.6 + .4 * Math.sin(2 * Math.PI * 9 * t)) * .3; }; }],
  boing: [0.6, () => { let ph = 0; return (t, p) => { const f = 180 + 260 * Math.pow(1 - p, 2) + 30 * Math.sin(2 * Math.PI * 14 * t); ph += 2 * Math.PI * f / 44100; return Math.sin(ph) * Math.min(t / .01, 1) * Math.pow(1 - p, 1.5) * .3; }; }],
  swish: [0.12, () => { const n = noiseGen(7); let lp = 0; return (t, p) => { lp += (n() - lp) * (.2 + .6 * p); return lp * Math.sin(Math.PI * p) * .25; }; }],
  tap: [0.12, () => { const n = noiseGen(7); let lp = 0; return (t) => { lp += (n() - lp) * .08; return (lp * 3 + .5 * Math.sin(2 * Math.PI * 140 * t)) * Math.exp(-t * 40) * .35; }; }],
  thud: [0.2, () => (t, p) => (Math.sin(2 * Math.PI * (90 - 40 * p) * t) + .3 * Math.sin(2 * Math.PI * 180 * t)) * Math.exp(-t * 18) * .4],
  crunch: [0.09, () => { const n = noiseGen(3); return (t) => n() * (Math.exp(-(((t - .01) * 300) ** 2)) + .7 * Math.exp(-(((t - .035) * 300) ** 2)) + .5 * Math.exp(-(((t - .06) * 300) ** 2))) * .28; }],
  lick: [0.07, () => (t, p) => Math.sin(2 * Math.PI * (1800 - 900 * p) * t) * Math.exp(-t * 60) * .12]
};
function play(name) {
  if (!S.sound || !makers[name]) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (!sbuf[name]) {
      const [sec, mk] = makers[name], n = Math.floor(44100 * sec), b = ac.createBuffer(1, n, 44100), d = b.getChannelData(0), fn = mk();
      for (let i = 0; i < n; i++) { const t = i / 44100; d[i] = Math.max(-1, Math.min(1, fn(t, t / sec) * 0.8)); }
      sbuf[name] = b;
    }
    const s = ac.createBufferSource(); s.buffer = sbuf[name]; s.connect(ac.destination); s.start();
  } catch (_) {}
}
S.setSound = on => { S.sound = on; if (on) { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume && ac.resume(); play('mew'); } };

/* ---------- the cat on screen ---------- */
const cv = document.createElement('canvas');
cv.id = 'mini'; cv.setAttribute('aria-hidden', 'true');
cv.style.cssText = 'position:fixed;left:0;top:0;z-index:50;pointer-events:none;will-change:transform;opacity:0;transition:opacity .4s';
const cx = cv.getContext('2d');

const DUR = { swatL: .42, swatR: .42, swatBoth: .9, roll: .64, meow: 1.1, greet: 1.6, purr: 2.6, dizzy: 3.6, wake: 1.6, hold: 1.5, lieDown: 2.1, ball: 5.6, eat: 4.6, breakTime: 3.6, drink: 4.4, focusDone: 3.0, butterfly: 6.0 };
const EXTRA = new Set(['ball', 'eat', 'butterfly', 'drink', 'breakTime', 'focusDone']);
const groupOf = n => Object.keys(groups).find(g => groups[g].anims[n] != null);

let pos = { x: -200, y: -200 }, vel = { x: 0, y: 0 }, mouse = null, phase = 0, facingLeft = false, side = 1, flipS = 1;
let t = 0, lastT = 0, lastMove = 0, act = null, actStart = 0, actEnd = 0, asleep = false, nextSnore = 0;
let down = false, downAt = 0, downPt = null, lastShake = -9, lastKey = -9, lastSelf = -99, playedRest = false, pendingToy = null;
let sounds = new Set(), dirty = true, lastSig = '', home = null, started = false;
const shake = [];
const now = () => performance.now() / 1000;

function start(a, dur) {
  if ((act === 'dizzy' || act === 'hold') && a !== 'hold') return false;
  if (!groupOf(a)) return false;
  act = a; actStart = t; actEnd = t + (dur || DUR[a]); sounds.clear(); asleep = false; lastMove = now(); return true;
}
function wake() { asleep = false; start('wake'); play('mew'); }
function startOrWake(a) { if (asleep) { pendingToy = a; wake(); } else start(a); }
S.play = a => { if (!S.on) return; if (!groupOf(a)) return; lastSelf = now(); if (a === 'meow') { start('meow'); play('meow'); } else if (a === 'purr') { start('purr'); play('purr'); } else if (a === 'dizzy') { start('dizzy'); play('boing'); } else startOrWake(a); };
const snd = (id, due, s) => { if (due && !sounds.has(id)) { sounds.add(id); play(s); } };

/* where she rests when the mouse hasn't moved yet: the hero stage */
S.setHome = el => { home = el; };
let wPt = null, wNext = 0, pKey = '', pPt = null;
/* when the pointer rests on a card or button, she hops up and sits on its top edge */
const PERCH = '.pgbox,.toy,.btn,.card,.os,.pv>div,.lookbtn,.stage,.unsigned,.end .wrap';
function perch(n) {
  if (!mouse || n - lastMove < 1.6 || S.reduced) return null;
  const k = mouse.x + ',' + mouse.y + ',' + Math.round(scrollY);
  if (k !== pKey) {
    pKey = k; pPt = null;
    const el = document.elementFromPoint(mouse.x, mouse.y), box = el && el.closest && el.closest(PERCH);
    if (box && !box.classList.contains('stage') && !box.classList.contains('pgbox')) {
      const r = box.getBoundingClientRect();
      if (r.top > 60) pPt = { x: Math.max(r.left + 30, Math.min(r.right - 30, mouse.x + side * 40)), y: r.top + 2 };
    }
  }
  return pPt;
}
function wander(n) {            // before the mouse moves she strolls around by herself, always in sight
  if (!home || S.reduced) return homePoint();
  const r = home.getBoundingClientRect(), seen = r.bottom > 80 && r.top < innerHeight - 80;
  if (!wPt || n > wNext || (!seen && wPt.y < innerHeight * 0.5)) {
    wPt = seen ? { x: r.left + r.width * (0.15 + Math.random() * 0.7), y: floorY(r) }
               : { x: innerWidth * (0.1 + Math.random() * 0.8), y: innerHeight - 24 };
    wNext = n + 3 + Math.random() * 4;
  }
  return wPt;
}
function floorY(r) { const f = home.querySelector(".floor"); return f ? f.getBoundingClientRect().top + 3 : r.top + r.height * 0.78; }   // paws on the lit floor
function homePoint() {
  if (!home) return { x: innerWidth * 0.7, y: innerHeight * 0.6 };
  const r = home.getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: floorY(r) };
}

/* ---------- input ---------- */
const scale = () => S.size / 96;                          // 1 = Large
addEventListener('pointermove', e => {
  if (S.reduced) return;
  if (e.pointerType === 'touch' && !down) return;
  const m = { x: e.clientX, y: e.clientY };
  if (!mouse || m.x !== mouse.x || m.y !== mouse.y) {
    mouse = m; lastMove = now(); playedRest = false; pendingToy = null;
    if (EXTRA.has(act)) act = null;
    if (down && act !== 'hold' && t - downAt > .12 && downPt && Math.abs(m.x - downPt.x) + Math.abs(m.y - downPt.y) > 12 && e.pointerType !== 'touch') start('hold', 3600);
  }
}, { passive: true });
addEventListener('pointerdown', e => {
  if (!S.on) return;
  mouse = { x: e.clientX, y: e.clientY }; lastMove = now();
  if (e.button === 0) { down = true; downAt = t; downPt = { x: e.clientX, y: e.clientY }; }
  if (asleep) { wake(); return; }
  if (e.target.closest && e.target.closest('[data-play]')) return;   // the play buttons start their own moves
  const a = e.button === 0 ? 'swatL' : e.button === 2 ? 'swatR' : 'swatBoth';
  start(a); play('swish');
}, { passive: true });
addEventListener('pointerup', () => { down = false; if (act === 'hold') act = null; }, { passive: true });
addEventListener('pointercancel', () => { down = false; if (act === 'hold') act = null; }, { passive: true });
addEventListener('wheel', () => {
  if (!S.on) return;
  if (act === 'roll') actEnd = Math.max(actEnd, t + .35); else if (start('roll', .64)) play('tumble');
}, { passive: true });
/* notes only that a key was pressed, never which one */
addEventListener('keydown', () => { lastKey = now(); }, { passive: true });

function checkShake() {
  if (!mouse) return;
  const l = shake[shake.length - 1];
  if (!l || l.x !== mouse.x || l.y !== mouse.y) shake.push({ t, x: mouse.x, y: mouse.y });
  while (shake.length && t - shake[0].t > 4) shake.shift();
  if (t - lastShake < 2.5 || act || shake.length <= 10) return;
  const rec = shake.filter(s => t - s.t <= 1);
  const segs = []; let run = 0, ls = 0, minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  rec.forEach((s, i) => {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    if (!i) return; const dx = s.x - rec[i - 1].x; if (Math.abs(dx) < .5) return;
    const sg = dx > 0 ? 1 : -1; if (sg !== ls && ls) { segs.push(run); run = 0; } run += Math.abs(dx); ls = sg;
  });
  segs.push(run);
  const w = maxX - minX, h = maxY - minY, lng = segs.filter(v => v > 150).length, sht = segs.filter(v => v >= 15 && v <= 110).length;
  const dizzy = lng >= 6 && h < w * .5, purr = sht >= 8 && lng === 0 && w < 160 && h < 60;
  if (dizzy) { lastShake = t; start('dizzy'); play('boing'); shake.length = 0; }
  else if (purr) { lastShake = t; start('purr'); play('purr'); shake.length = 0; }
}

/* ---------- drawing one picture ---------- */
function rectOf(g, layer, key) { const L = groups[g].layers[layer]; return L && L.f[key]; }
function blit(src, r, k) { if (src && r) cx.drawImage(src, r[0], r[1], r[2], r[3], r[4] * k, r[5] * k, r[2] * k, r[3] * k); }
function compose(g, key, mirror, k, W = man.w) {
  const fur = hex(S.colour), lu = luma(fur), col = S.colour.toUpperCase() !== '#1C1C1E';
  const line = lu < .35 ? '#4d4d4d' : mix(fur, [0, 0, 0], .35), eye = S.eye || S.autoEye || (lu > .42 ? '#33241a' : '#eda833'), stripe = lu < .3 ? mix(fur, [255, 255, 255], .21) : mix(fur, [0, 0, 0], .3);
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
  cx.save(); if (mirror) { cx.translate(W * k, 0); cx.scale(-1, 1); }
  const A = l => atlases[g + '-' + l] && atlases[g + '-' + l].img;
  blit(A('base'), rectOf(g, 'base', key), k);
  if (col) { blit(tinted(g + '-fur', S.colour), rectOf(g, 'fur', key), k); blit(tinted(g + '-lines', line), rectOf(g, 'lines', key), k); }
  if (S.looks.stripes) blit(tinted(g + '-stripes', stripe), rectOf(g, 'stripes', key), k);
  if (S.looks.socks) blit(tinted(g + '-socks', '#f7f7f7'), rectOf(g, 'socks', key), k);
  if (col || S.looks.stripes || S.eye) blit(tinted(g + '-eyes', eye), rectOf(g, 'eyes', key), k);
  if (S.looks.scarf) blit(A('scarf'), rectOf(g, 'scarf', key), k);
  if (S.looks.glasses) blit(A('glasses'), rectOf(g, 'glasses', key), k);
  const hat = S.looks.santa ? 'santa' : S.looks.cap ? 'cap' : null;
  if (hat) blit(A(hat), rectOf(g, hat, key), k);
  cx.restore();
  let top = hat && rectOf(g, 'top_h', key) && A('top_h') ? 'top_h' : 'top';
  if (mirror) top += top === 'top' ? '_m' : 'm';
  blit(A(top), rectOf(g, top, key), k);
}

/* ---------- every frame ---------- */
function frame() {
  requestAnimationFrame(frame);
  const n = now(), dt = Math.min(.05, n - lastT); lastT = n; t += dt;
  if (!man || !S.on) return;
  const s = scale(), u = S.size / 62;
  const m = mouse || homePoint();
  checkShake();
  if (act && t >= actEnd && act !== 'hold') act = null;

  if (side > 0 && m.x > pos.x + 6 * u) side = -1; else if (side < 0 && m.x < pos.x - 6 * u) side = 1;
  let target = mouse ? (perch(n) || { x: m.x + side * 31 * u, y: m.y + 3 * u }) : wander(n);
  const cz = S.chase && S.chase();   // the playground ball: she runs after it
  if (cz) target = { x: cz.x + (pos.x < cz.x ? -1 : 1) * 26 * u, y: cz.y + 4 * u };
  if (S.box && mouse) {           // inside the playground she stays in the box
    const r = S.box.getBoundingClientRect();
    if (mouse.x > r.left && mouse.x < r.right && mouse.y > r.top && mouse.y < r.bottom) {
      target.x = Math.max(r.left + S.size * .5, Math.min(r.right - S.size * .5, target.x));
      target.y = Math.max(r.top + S.size * .9, Math.min(r.bottom - S.size * .12, target.y));
    }
  }
  target.x = Math.max(S.size * .55, Math.min(innerWidth - S.size * .55, target.x));   // always fully on screen
  target.y = Math.max(S.size * .95, Math.min(innerHeight - 4, target.y));
  const dx = target.x - pos.x, dy = target.y - pos.y, dist = Math.hypot(dx, dy);
  const frozen = act && act !== 'hold' && act !== 'roll';
  if (asleep && dist > S.size * .6 && !act && mouse) wake();
  let ax = 0, ay = 0;
  if (act === 'hold') { const k2 = Math.min(1, dt * 22); pos.x += (target.x - pos.x) * k2; pos.y += (target.y + S.size * .1 - pos.y) * k2; }
  else if (!frozen && !asleep && dist > 2) { const runF = dist > S.size * 3, sp = Math.min(runF ? 1500 : 420, dist * (runF ? 5 : 7)); ax = dx / dist * sp; ay = dy / dist * sp; }
  const kk = Math.min(1, dt * 12);
  vel.x += (ax - vel.x) * kk; vel.y += (ay - vel.y) * kk; pos.x += vel.x * dt; pos.y += vel.y * dt;
  const speed = Math.hypot(vel.x, vel.y), walking = speed > 25, runNow = speed > 600;
  phase += speed * dt * Math.PI / ((runNow ? 28 : 16) * u);
  if (Math.abs(vel.x) > 30) facingLeft = vel.x < 0; else if (speed < 25 && mouse) facingLeft = side > 0;

  const idle = n - lastMove;
  if (!act && !walking && !playedRest && idle > 14 && n - lastSelf > 30 && S.toysReady && !asleep) {
    playedRest = true; lastSelf = n; startOrWake(['ball', 'eat', 'butterfly'][Math.floor(Math.random() * 3)]);
  }
  if (!act && pendingToy) { const a = pendingToy; pendingToy = null; start(a); }
  const typing = n - lastKey < .45 && groupOf('type');
  if (!act && !walking && !asleep && idle > (mouse ? 9 : 25) && n - lastKey > 5) start('lieDown');

  const at = t - actStart, A = (name, sec) => { const st = (groups[groupOf(name)].step[name]) || 1; return name + Math.min(groups[groupOf(name)].anims[name] - 1, Math.floor(Math.min(at, sec - .001) * 30 / st)); };
  let key, dir = -1;
  switch (act) {
    case 'hold': key = (groupOf('holdBall') ? 'holdBall' : 'hold') + (Math.floor(t * 30) % 36); break;
    case 'roll': key = 'roll' + Math.min(19, Math.floor(at % .64 * 30)); break;
    case 'ball': key = A('ball', 5.6); snd(0, at > .76, 'tap'); snd(1, at > 2.26, 'thud'); snd(2, at > 4.95, 'tap'); break;
    case 'eat': key = A('eat', 4.6); for (let i = 0; i < 6; i++) snd(10 + i, at > .95 + i * .35, 'crunch'); snd(20, at > 3.3, 'lick'); snd(21, at > 3.62, 'lick'); break;
    case 'breakTime': key = A('breakTime', 3.6); snd(30, at > .25, 'mew'); snd(31, at > 1.7, 'meow'); break;
    case 'drink': key = A('drink', 4.4); for (let i = 0; i < 4; i++) snd(40 + i, at > 1 + i * .42, 'lick'); snd(45, at > 2.95, 'meow'); break;
    case 'focusDone': key = A('focusDone', 3); snd(50, at > .2, 'mew'); snd(51, at > 1.85, 'meow'); break;
    case 'butterfly': key = A('butterfly', 6); snd(60, at > 2.55, 'mew'); snd(61, at > 5.4, 'mew'); break;
    case 'lieDown': key = A('lieDown', 2.1); if (at >= 2.08) { asleep = true; nextSnore = t + 1; act = null; } break;
    case null: case undefined:
      if (asleep) { key = 'sleep' + (Math.floor(t * 15) % groups.core.anims.sleep); if (t > nextSnore) { play('snore'); nextSnore = t + 3.2; } }
      else if (walking) {
        const cyc = (phase / (2 * Math.PI)) % 1, gait = runNow ? 'run' : 'walk';
        const ang = Math.atan2(-vel.y, vel.x), oct = (Math.round(ang / (Math.PI / 4)) + 8) % 8, dd = [0, 7, 6, 5, 4, 3, 2, 1][oct];
        if (dd !== 0 && dd !== 4 && groups.dirs) dir = dd;
        if (dir < 0 && Math.abs(flipS) < .6 && groups.dirs) dir = 2;
        const nm = dir > 0 ? `d${dir}${gait}` : gait, cnt = groups[groupOf(nm)].anims[nm];
        key = nm + (Math.floor(cyc * cnt) % cnt);
      }
      else if (typing) key = 'type' + (Math.floor(t * 20) % 8);
      else key = 'idle' + (Math.floor(t * 10) % groups.core.anims.idle);
      break;
    default: key = A(act, DUR[act]);
  }
  flipS += ((facingLeft ? -1 : 1) - flipS) * Math.min(1, dt * 16);
  const name = key.replace(/\d+$/, ''), g = groupOf(name);
  key = name + (+key.slice(name.length)) * (groups[g].step[name] || 1);   // packed frames keep the app's own numbers
  const mirror = flipS < 0 && groups[g].mirror[name];

  /* size the canvas for this size and screen */
  const dpr = Math.min(2, devicePixelRatio || 1), css = s / (1.5 * man.scale), k = css * dpr;
  const cw = Math.ceil(man.w * k), ch = Math.ceil(man.h * k);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; cv.style.width = man.w * css + 'px'; cv.style.height = man.h * css + 'px'; dirty = true; }
  const sig = key + mirror + cw + S.colour + S.eye + S.autoEye + JSON.stringify(S.looks);
  if (sig !== lastSig || dirty) {
    lastSig = sig; dirty = false;
    if (hdWant && k > 1.2 && hdReady(name)) { compose('hd:' + name, key, mirror, k * man.w / HD.w, HD.w); S.hd = key; }
    else { compose(g, key, mirror, k); S.hd = ''; }
  }
  cv.style.transform = `translate3d(${(pos.x - man.atX * css).toFixed(1)}px,${(pos.y - man.atY * css).toFixed(1)}px,0)`;
  if (!started) { started = true; cv.style.opacity = 1; }
}

S.debug = () => ({ sig: lastSig, act, asleep, groups: Object.keys(groups), loaded: Object.keys(atlases).filter(k => atlases[k].img) });
S.where = () => ({ x: pos.x, y: pos.y, s: S.size });
S.setOn = on => { S.on = on; cv.style.display = on ? '' : 'none'; S.save(); };
S.boot = async () => {
  document.body.appendChild(cv);
  if (!S.on) cv.style.display = 'none';
  await loadGroup('core', BASE);
  const hp = homePoint(), r0 = home && home.getBoundingClientRect();
  pos = S.reduced || !r0 ? { x: hp.x, y: hp.y } : { x: r0.left - 60, y: hp.y };   // she walks in from the left
  wPt = hp; wNext = now() + 2.5;
  lastMove = now(); lastT = now();
  requestAnimationFrame(frame);
  ensureLooks();
  if (S.size >= 120 || (devicePixelRatio || 1) >= 2) fetch(FRHD + 'frames-hd.json').then(r => r.json()).then(j => { HD = j; hdWant = true; dirty = true; }).catch(() => {});
  // the rest arrives quietly after the first paint
  setTimeout(async () => {
    await loadGroup('dirs', ['base']);
    await loadGroup('play', BASE); S.toysReady = true; S.onChange && S.onChange();
    await loadGroup('more', BASE);

    ensureLooks();
  }, 600);
};
S.reduced = rm.matches;
})();
