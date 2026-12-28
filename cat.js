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
if (isPhone) S.size = 72;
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
const lookLayers = () => {
  const L = [];
  if (S.colour.toUpperCase() !== '#1C1C1E') L.push('fur', 'lines', 'eyes');
  if (S.looks.stripes || S.eye) L.push('stripes', 'eyes');
  if (S.looks.socks) L.push('socks');
  for (const k of ['scarf', 'glasses', 'cap', 'santa']) if (S.looks[k]) L.push(k);
  if (S.looks.cap || S.looks.santa) L.push('top_h', 'top_hm');
  return L;
};
async function ensureLooks() { await Promise.all(Object.keys(groups).map(g => loadGroup(g, lookLayers()))); redrawAll(); }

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
S.sfx = n => play(n);
S.setSound = on => { S.sound = on; if (on) { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume && ac.resume(); play('mew'); } };

/* ---------- shared drawing ---------- */
const DUR = { swatL: .42, swatR: .42, swatBoth: .9, roll: .64, meow: 1.1, greet: 1.6, purr: 2.6, dizzy: 3.6, wake: 1.6, hold: 1.5, lieDown: 2.1, ball: 5.6, eat: 4.6, breakTime: 3.6, drink: 4.4, focusDone: 3.0, butterfly: 6.0 };
const EXTRA = new Set(['ball', 'eat', 'butterfly', 'drink', 'breakTime', 'focusDone']);
const groupOf = n => Object.keys(groups).find(g => groups[g].anims[n] != null);
const now = () => performance.now() / 1000;
let t = 0, lastT = 0, lastKey = -9;

function rectOf(g, layer, key) { const L = groups[g].layers[layer]; return L && L.f[key]; }
function compose(cx, cv, g, key, mirror, k) {
  const blit = (src, r) => { if (src && r) cx.drawImage(src, r[0], r[1], r[2], r[3], r[4] * k, r[5] * k, r[2] * k, r[3] * k); };
  const W = man.w, fur = hex(S.colour), lu = luma(fur), col = S.colour.toUpperCase() !== '#1C1C1E';
  const line = lu < .35 ? '#4d4d4d' : mix(fur, [0, 0, 0], .35), eye = S.eye || S.autoEye || (lu > .42 ? '#33241a' : '#eda833'), stripe = lu < .3 ? mix(fur, [255, 255, 255], .21) : mix(fur, [0, 0, 0], .3);
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
  cx.save(); if (mirror) { cx.translate(W * k, 0); cx.scale(-1, 1); }
  const A = l => atlases[g + '-' + l] && atlases[g + '-' + l].img;
  blit(A('base'), rectOf(g, 'base', key));
  if (col) { blit(tinted(g + '-fur', S.colour), rectOf(g, 'fur', key)); blit(tinted(g + '-lines', line), rectOf(g, 'lines', key)); }
  if (S.looks.stripes) blit(tinted(g + '-stripes', stripe), rectOf(g, 'stripes', key));
  if (S.looks.socks) blit(tinted(g + '-socks', '#f7f7f7'), rectOf(g, 'socks', key));
  if (col || S.looks.stripes || S.eye) blit(tinted(g + '-eyes', eye), rectOf(g, 'eyes', key));
  if (S.looks.scarf) blit(A('scarf'), rectOf(g, 'scarf', key));
  if (S.looks.glasses) blit(A('glasses'), rectOf(g, 'glasses', key));
  const hat = S.looks.santa ? 'santa' : S.looks.cap ? 'cap' : null;
  if (hat) blit(A(hat), rectOf(g, hat, key));
  cx.restore();
  let top = hat && rectOf(g, 'top_h', key) && A('top_h') ? 'top_h' : 'top';
  if (mirror) top += top === 'top' ? '_m' : 'm';
  blit(A(top), rectOf(g, top, key));
}

/* when the pointer rests on a card or button, the page cat hops up and sits on its top edge */
const PERCH = '.pgbox,.toy,.btn,.card,.os,.pv>div,.lookbtn,.unsigned,.end .wrap';

/* ---------- one cat. Two live on the page:
   the page cat follows the pointer everywhere except the top stage;
   the stage cat lives in the stage, shows her moves by herself, and follows the pointer while it is inside ---------- */
function makeCat(stage) {
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = stage
    ? 'position:absolute;left:0;top:0;z-index:2;pointer-events:none;will-change:transform'
    : 'position:fixed;left:0;top:0;z-index:50;pointer-events:none;will-change:transform;opacity:0;transition:opacity .3s';
  if (!stage) cv.id = 'mini';
  const C = { cv, mouse: null, shown: false };
  let pos = { x: -200, y: -200 }, vel = { x: 0, y: 0 }, phase = 0, facingLeft = false, side = 1, flipS = 1, wasWalking = false, slowSince = null, octNow = null, octT = 0, shown = null, shownT = 0, cand = null, candT = 0;
  let lastMove = now(), act = null, actStart = 0, actEnd = 0, asleep = false, nextSnore = 0;
  let down = false, downAt = 0, downPt = null, lastShake = -9, lastSelf = -99, playedRest = false, pendingToy = null;
  let sounds = new Set(), dirty = true, lastSig = '', pKey = '', pPt = null, sleepUntil = 0;
  const shake = [];
  const size = () => stage ? Math.max(100, Math.min(170, stage.clientWidth * 0.27)) : S.size;

  function start(a, dur) {
    if ((act === 'dizzy' || act === 'hold') && a !== 'hold') return false;
    if (!groupOf(a)) return false;
    act = a; actStart = t; actEnd = t + (dur || DUR[a]); sounds.clear(); asleep = false; return true;
  }
  const wake = () => { asleep = false; start('wake'); play('mew'); };
  const startOrWake = a => { if (asleep) { pendingToy = a; wake(); } else start(a); };
  const snd = (id, due, s) => { if (due && !sounds.has(id)) { sounds.add(id); play(s); } };
  C.play = a => {
    if (!groupOf(a)) return; lastSelf = now(); lastMove = now();
    if (a === 'meow') { start('meow'); play('meow'); } else if (a === 'purr') { start('purr'); play('purr'); }
    else if (a === 'dizzy') { start('dizzy'); play('boing'); } else if (a === 'hold') start('hold', 1.6) ;
    else startOrWake(a);
  };
  C.act = () => asleep ? 'sleep' : act;

  /* ---------- input, already given in this cat's own coordinates ---------- */
  C.move = (m, e) => {
    if (!C.mouse || m.x !== C.mouse.x || m.y !== C.mouse.y) {
      C.mouse = m; lastMove = now(); playedRest = false; pendingToy = null;
      if (EXTRA.has(act)) act = null;
      if (down && act !== 'hold' && t - downAt > .12 && downPt && Math.abs(m.x - downPt.x) + Math.abs(m.y - downPt.y) > 12 && e.pointerType !== 'touch') start('hold', 3600);
    }
  };
  C.down = (m, e) => {
    C.mouse = m; lastMove = now();
    if (e.button === 0) { down = true; downAt = t; downPt = m; }
    if (asleep) { wake(); return; }
    if (e.target.closest && e.target.closest('[data-play],[data-act]')) return;   // buttons start their own moves
    start(e.button === 0 ? 'swatL' : e.button === 2 ? 'swatR' : 'swatBoth'); play('swish');
  };
  C.up = () => { down = false; if (act === 'hold') act = null; };
  C.wheel = () => { lastMove = now(); if (act === 'roll') actEnd = Math.max(actEnd, t + .35); else if (start('roll', .64)) play('tumble'); };
  C.leave = () => { C.mouse = null; down = false; if (act === 'hold') act = null; lastMove = now(); };

  function checkShake() {
    const mouse = C.mouse; if (!mouse) { shake.length = 0; return; }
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
    if (lng >= 6 && h < w * .5) { lastShake = t; start('dizzy'); play('boing'); shake.length = 0; }
    else if (sht >= 8 && lng === 0 && w < 160 && h < 60) { lastShake = t; start('purr'); play('purr'); shake.length = 0; }
  }

  function perch(n) {
    const mouse = C.mouse;
    if (stage || !mouse || n - lastMove < 1.6 || S.reduced) return null;
    const k = mouse.x + ',' + mouse.y + ',' + Math.round(scrollY);
    if (k !== pKey) {
      pKey = k; pPt = null;
      const el = document.elementFromPoint(mouse.x, mouse.y), box = el && el.closest && el.closest(PERCH);
      if (box && !box.classList.contains('pgbox')) {
        const r = box.getBoundingClientRect();
        if (r.top > 60) pPt = { x: Math.max(r.left + 30, Math.min(r.right - 30, mouse.x + side * 40)), y: r.top + 2 };
      }
    }
    return pPt;
  }

  /* ---------- the stage show: she walks, runs and plays her moves by herself ---------- */
  const SHOW = [
    { go: .7 }, { act: 'meow' }, { go: .25, run: 1 }, { act: 'swatL' }, { act: 'swatR' }, { act: 'roll' }, { act: 'ball' },
    { go: .6 }, { act: 'purr' }, { act: 'dizzy' }, { go: .35 }, { act: 'eat' }, { act: 'greet' }, { go: .78, run: 1 }, { act: 'drink' },
    { act: 'breakTime' }, { go: .45 }, { act: 'swatBoth' }, { nap: 4 }, { act: 'butterfly' }, { go: .2, run: 1 }, { act: 'roll' }, { go: .5 }, { act: 'meow' }
  ];
  let si = -1, step = null, stepUntil = 0;
  const floorY = () => stage.clientHeight * 0.78 + size() * 0.03;
  function showTarget(n) {
    const W = stage.clientWidth, sz = size();
    const next = () => { si = (si + 1) % SHOW.length; step = SHOW[si]; stepUntil = n + 12; if (step.act && !start(step.act)) step = null; if (step && step.nap) start('lieDown'); };
    if (!step) next();
    else if (step.go != null && Math.abs(pos.x - step.go * W) < 4 && Math.hypot(vel.x, vel.y) < 30) { step = null; return { x: pos.x, y: floorY() }; }
    else if (step.act && !act) step = null;
    else if (step.nap && asleep && !sleepUntil) sleepUntil = n + step.nap;
    else if (step.nap && sleepUntil && n > sleepUntil) { sleepUntil = 0; step = null; wake(); }
    if (step && n > stepUntil) step = null;   // never get stuck
    const gx = step && step.go != null ? step.go * W : pos.x;
    return { x: Math.max(sz * .5, Math.min(W - sz * .5, gx)), y: floorY(), run: step && step.run };
  }

  /* ---------- every frame ---------- */
  C.frame = (n, dt) => {
    if (!man) return;
    const sz = size(), s = sz / 96, u = sz / 62;
    if (!stage) {   // the page cat shows only while the pointer is on the page and not in the stage
      const want = S.on && !!C.mouse;
      if (want !== C.shown) { C.shown = want; cv.style.opacity = want ? 1 : 0; if (want && pos.x < -100) pos = { x: C.mouse.x - 60, y: C.mouse.y + 3 * u }; }
      if (!want) return;
    }
    checkShake();
    if (act && t >= actEnd && act !== 'hold') act = null;
    const mouse = C.mouse;
    if (mouse) { if (side > 0 && mouse.x > pos.x + 6 * u) side = -1; else if (side < 0 && mouse.x < pos.x - 6 * u) side = 1; }

    let target, runHint = false;
    if (stage) {
      if (S.reduced) target = { x: stage.clientWidth * .5, y: floorY() };
      else if (mouse) {
        target = act === 'hold' ? { x: mouse.x, y: Math.min(floorY(), mouse.y + sz * .4) } : { x: mouse.x + side * 31 * u, y: floorY() };
        si = Math.max(-1, si); step = null;
      } else if (n - lastMove > 1.2) { const st = showTarget(n); target = st; runHint = st.run; }
      else target = { x: pos.x, y: floorY() };
      target.x = Math.max(sz * .5, Math.min(stage.clientWidth - sz * .5, target.x));
    } else {
      target = perch(n) || { x: mouse.x + side * 31 * u, y: mouse.y + 3 * u };
      const cz = S.chase && S.chase();   // the playground ball: she runs after it
      if (cz) target = { x: cz.x + (pos.x < cz.x ? -1 : 1) * 26 * u, y: cz.y + 4 * u };
      if (S.box) {           // inside the playground she stays in the box
        const r = S.box.getBoundingClientRect();
        if (mouse.x > r.left && mouse.x < r.right && mouse.y > r.top && mouse.y < r.bottom) {
          target.x = Math.max(r.left + sz * .5, Math.min(r.right - sz * .5, target.x));
          target.y = Math.max(r.top + sz * .9, Math.min(r.bottom - sz * .12, target.y));
        }
      }
      target.x = Math.max(sz * .55, Math.min(innerWidth - sz * .55, target.x));   // always fully on screen
      target.y = Math.max(sz * .95, Math.min(innerHeight - 4, target.y));
    }
    const dx = target.x - pos.x, dy = target.y - pos.y, dist = Math.hypot(dx, dy);
    const frozen = act && act !== 'hold' && act !== 'roll';
    if (asleep && dist > sz * .6 && !act && mouse) wake();
    let ax = 0, ay = 0;
    if (act === 'hold') { const k2 = Math.min(1, dt * 22); pos.x += (target.x - pos.x) * k2; pos.y += (target.y + sz * .1 - pos.y) * k2; }
    else if (!frozen && !asleep && dist > 2) { const runF = runHint || dist > sz * 3, sp = Math.min(runF ? 1500 : 420, dist * (runF ? 5 : 7)); ax = dx / dist * sp; ay = dy / dist * sp; }
    const kk = Math.min(1, dt * 12);
    vel.x += (ax - vel.x) * kk; vel.y += (ay - vel.y) * kk; pos.x += vel.x * dt; pos.y += vel.y * dt;
    if (stage && act !== 'hold') { pos.y = floorY(); vel.y = 0; }
    const speed = Math.hypot(vel.x, vel.y), runNow = speed > 600;
    // a small hold so a slow stop, start or turn-around never blinks between walk and still (feet follow the real speed, so no sliding)
    if (speed > (wasWalking ? 15 : 25)) slowSince = null; else if (slowSince === null) slowSince = t;
    const walking = speed > 25 || (wasWalking && (slowSince === null || t - slowSince < .25 || speed > 8));
    wasWalking = walking;
    if (!walking || act) { octNow = null; shown = null; }
    phase += speed * dt * Math.PI / ((runNow ? 28 : 16) * u);
    if (facingLeft ? vel.x > 30 : vel.x < -30) facingLeft = !facingLeft; else if (!walking && mouse) facingLeft = side > 0;   // turns only on a clear move the other way

    const idle = n - lastMove;
    if (!stage && !act && !walking && !playedRest && idle > 14 && n - lastSelf > 30 && S.toysReady && !asleep) {
      playedRest = true; lastSelf = n; startOrWake(['ball', 'eat', 'butterfly'][Math.floor(Math.random() * 3)]);
    }
    if (!act && pendingToy) { const a = pendingToy; pendingToy = null; start(a); }
    const typing = n - lastKey < .45 && groupOf('type');
    if (!act && !walking && !asleep && (mouse || !stage) && idle > (mouse ? 9 : 25) && n - lastKey > 5) start('lieDown');
    if (stage && S.reduced) { act = null; asleep = false; }

    const at = t - actStart, A = (name, sec) => { const st = (groups[groupOf(name)].step[name]) || 1; return name + Math.min(groups[groupOf(name)].anims[name] - 1, Math.floor(Math.min(at, sec - .001) * 30 / st)); };
    let key, dir = -1, walkLeft = null;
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
          // the view changes only once the way she moves is clearly past the line, holds each view a moment, turns one view at a time
          const raw = (speed > 50 ? Math.atan2(-vel.y, vel.x) : Math.atan2(-dy, dx)) / (Math.PI / 4);   // at a crawl, the way to the pointer
          if (octNow === null) { octNow = (Math.round(raw) + 8) % 8; octT = t; }
          else { let df = (raw - octNow) % 8; if (df > 4) df -= 8; else if (df < -4) df += 8;
            if (Math.abs(df) >= 2.5 && t - octT > .1) { octNow = (Math.round(raw) + 8) % 8; octT = t; }
            else if (Math.abs(df) > .75 && t - octT > .2) { octNow = (octNow + (df > 0 ? 1 : -1) + 8) % 8; octT = t; } }
          const oct = octNow, dd = [0, 7, 6, 5, 4, 3, 2, 1][oct];
          if (dd !== 0 && dd !== 4 && groups.dirs) dir = dd;
          if (dir < 0 && Math.abs(flipS) < .6 && groups.dirs) dir = 2;
          // what shows changes only once the new view is wanted for a moment and the old one has shown for 0.12 s: nothing flashes;
          // turning round always passes through facing you, never a mirror jump
          let lf = flipS < 0;
          // the pointer is now the other way: turn at once through facing you (never walks backwards), no other view in between
          const turnWanted = groups.dirs && shown && Math.abs(ax) > 80 && (ax < 0) !== shown.left;
          if (shown && groups.dirs && (turnWanted || lf !== shown.left) && shown.dir !== 2 && t - shownT >= .12) { shown = { dir: 2, left: shown.left }; shownT = candT = t; }
          if (turnWanted && lf === shown.left) dir = 2;
          if (!shown) { shown = { dir, left: lf }; shownT = t; }
          else if (dir !== shown.dir || lf !== shown.left) {
            if (!cand || cand.dir !== dir || cand.left !== lf) { cand = { dir, left: lf }; candT = t; }
            if (t - shownT >= .12 && t - candT >= .04 && (speed > 60 || lf !== shown.left)) { shown = { dir, left: lf }; shownT = t; }
          }
          dir = shown.dir; walkLeft = shown.left;
          const nm = dir > 0 ? `d${dir}${gait}` : gait, cnt = groups[groupOf(nm)].anims[nm];
          key = nm + (Math.floor(cyc * cnt) % cnt);
        }
        else if (typing && !stage) key = 'type' + (Math.floor(t * 20) % 8);
        else key = 'idle' + (Math.floor(t * 10) % groups.core.anims.idle);
        break;
      default: key = A(act, DUR[act]);
    }
    flipS += ((facingLeft ? -1 : 1) - flipS) * Math.min(1, dt * 16);
    const name = key.replace(/\d+$/, ''), g = groupOf(name);
    key = name + (+key.slice(name.length)) * (groups[g].step[name] || 1);   // packed frames keep the app's own numbers
    const mirror = (walkLeft ?? flipS < 0) && groups[g].mirror[name];

    /* size the canvas for this size and screen */
    const dpr = Math.min(2, devicePixelRatio || 1), css = s / (1.5 * man.scale), k = css * dpr;
    const cw = Math.ceil(man.w * k), ch = Math.ceil(man.h * k);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; cv.style.width = man.w * css + 'px'; cv.style.height = man.h * css + 'px'; dirty = true; }
    const sig = key + mirror + cw + S.colour + S.eye + S.autoEye + JSON.stringify(S.looks);
    if (sig !== lastSig || dirty) { lastSig = sig; dirty = false; compose(cx, cv, g, key, mirror, k); }
    cv.style.transform = `translate3d(${(pos.x - man.atX * css).toFixed(1)}px,${(pos.y - man.atY * css).toFixed(1)}px,0)`;
  };
  C.redraw = () => { dirty = true; };
  C.place = p => { pos = { x: p.x, y: p.y }; };
  C.where = () => ({ x: pos.x, y: pos.y, s: size() });
  return C;
}

/* ---------- the two cats and who gets the pointer ---------- */
const page = makeCat(null);
let stageEl = null, stageCat = null, chips = [], lastChip = '';
function redrawAll() { page.redraw(); stageCat && stageCat.redraw(); }
const CHIP = { swatL: 'swatL', swatR: 'swatR', swatBoth: 'swatL', roll: 'roll', dizzy: 'dizzy', purr: 'purr', hold: 'hold', ball: 'wait', eat: 'wait', drink: 'wait', butterfly: 'wait', breakTime: 'wait', lieDown: 'wait', sleep: 'wait', meow: 'wait', greet: 'wait', wake: 'wait' };
const inStage = e => { if (!stageEl) return null; const r = stageEl.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? { x: e.clientX - r.left, y: e.clientY - r.top } : null; };
const route = e => { const p = inStage(e); return p ? [stageCat, p, page] : [page, { x: e.clientX, y: e.clientY }, stageCat]; };

S.setHome = el => { stageEl = el; };
let quietEl = null; S.setQuiet = el => { quietEl = el; };   // over this (the big Mini) the small one steps aside
const inQuiet = e => { if (!quietEl) return false; const r = quietEl.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
addEventListener('pointermove', e => {
  if (S.reduced) return;
  if (inQuiet(e)) { page.leave(); return; }
  const [c, p, other] = route(e);
  if (other && other.mouse) other.leave();
  if (e.pointerType === 'touch' && c === page) return;   // on phones the page cat stays put; the stage cat follows the finger
  if (c) c.move(p, e);
}, { passive: true });
addEventListener('pointerdown', e => {
  if (inQuiet(e)) return;
  if (!S.on && !inStage(e)) return;
  const [c, p, other] = route(e);
  if (other && other.mouse) other.leave();
  if (c) c.down(p, e);
}, { passive: true });
const up = () => { page.up(); stageCat && stageCat.up(); };
addEventListener('pointerup', e => { up(); if (e.pointerType === 'touch' && stageCat) stageCat.leave(); }, { passive: true });
addEventListener('pointercancel', () => { up(); stageCat && stageCat.leave(); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { page.leave(); stageCat && stageCat.leave(); });
addEventListener('wheel', e => { const [c] = route(e); if (c && (c === stageCat || S.on)) c.wheel(); }, { passive: true });
addEventListener('keydown', () => { lastKey = now(); }, { passive: true });   // notes only that a key was pressed, never which one

S.play = a => { if (S.on) page.play(a); };
S.refresh = () => { S.save(); ensureLooks(); redrawAll(); };
S.debug = () => ({ page: page.act(), stage: stageCat && stageCat.act(), groups: Object.keys(groups), loaded: Object.keys(atlases).filter(k => atlases[k].img) });
S.where = () => page.shown ? page.where() : null;
S.hide = () => { S.on = false; page.cv.style.display = 'none'; };   // page Mini switched off by the site (not saved)
S.setOn = on => { S.on = on; page.cv.style.display = on ? '' : 'none'; S.save(); };

function loop() {
  requestAnimationFrame(loop);
  const n = now(), dt = Math.min(.05, n - lastT); lastT = n; t += dt;
  if (!man) return;
  if (S.on) page.frame(n, dt);
  if (stageCat) {
    stageCat.frame(n, dt);
    const a = stageCat.act(), ch = (a && CHIP[a]) || '';
    if (ch !== lastChip) { lastChip = ch; chips.forEach(b => b.classList.toggle('on', b.dataset.act === ch)); }
  }
}

S.boot = async () => {
  document.body.appendChild(page.cv);
  if (!S.on) page.cv.style.display = 'none';
  if (stageEl) {
    stageCat = makeCat(stageEl); stageEl.appendChild(stageCat.cv);
    chips = [...stageEl.querySelectorAll('[data-act]')];
    const go = b => { const a = b.dataset.act; stageCat.play(a === 'wait' ? ['ball', 'eat', 'butterfly', 'drink'][Math.floor(Math.random() * 4)] : a); };
    chips.forEach(b => { b.addEventListener('click', () => go(b)); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') go(b); }); });
  }
  await loadGroup('core', BASE);
  if (stageCat) { const W = stageEl.clientWidth; stageCat.place({ x: S.reduced ? W * .5 : -60, y: stageEl.clientHeight * .78 }); }   // she walks in from the left
  lastT = now();
  requestAnimationFrame(loop);
  ensureLooks();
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
