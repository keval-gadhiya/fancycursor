/* The big Mini on the first screen. Her frames are drawn by the app's own engine at full size
   (media/big/*.webp, made by tools/big-mini), so she stays sharp on Retina and 4K screens.
   She breathes and blinks, now and then stretches, sits, meows or takes a nap, and purrs or meows when clicked. */
(() => {
'use strict';
const host = document.getElementById('bigmini'); if (!host) return;
const cv = document.createElement('canvas'), cx = cv.getContext('2d');
cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Mini the cat, breathing and blinking');
host.appendChild(cv);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sheets = {};   // file -> Image
let man = null, move = 'idle', f = 0, acc = 0, last = 0, queue = [], loopsLeft = 0, nextBig = 0, drawn = '';

const load = file => sheets[file] || (sheets[file] = new Promise(ok => { const i = new Image(); i.decoding = 'async'; i.onload = () => { sheets[file] = i; ok(i); }; i.onerror = () => ok(null); i.src = 'media/big/' + file; }));
const ready = m => man.moves[m].sheets.every(s => sheets[s] instanceof Image);
const loadMove = m => Promise.all(man.moves[m].sheets.map(load));

function size() {
  const dpr = Math.min(2, devicePixelRatio || 1), w = host.clientWidth, h = host.clientHeight;
  const k = Math.min(w / man.w, h / man.h), cw = Math.round(man.w * k * dpr), ch = Math.round(man.h * k * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; cv.style.width = cw / dpr + 'px'; cv.style.height = ch / dpr + 'px'; drawn = ''; }
}
function draw() {
  const M = man.moves[move], key = move + f + ':' + cv.width;
  if (key === drawn) return;
  const img = sheets[M.sheets[Math.floor(f / M.per)]]; if (!(img instanceof Image)) return;
  const i = f % M.per, sx = (i % M.cols) * man.w, sy = Math.floor(i / M.cols) * man.h;
  cx.clearRect(0, 0, cv.width, cv.height);
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, sx, sy, man.w, man.h, 0, 0, cv.width, cv.height);
  drawn = key; cv.dataset.move = move;
}
/* what she does next: a few smooth moves, then back to breathing */
/* she plays every move, one after another, forever */
const SHOW = [['wake'], ['sit', 'sit'], ['meow'], ['purr'], ['lieDown', 'sleep', 'sleep', 'wake'], ['sit', 'meow']];
let showAt = 0;
function play(list) { queue = list.filter(m => man.moves[m]); next(); }
function next() {
  const m = queue.shift();
  if (m && ready(m)) { move = m; f = 0; return; }
  move = 'idle'; f = 0; loopsLeft = 1;
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(.1, (now - last) / 1000); last = now; acc += dt;
  const step = 1 / man.fps;
  while (acc >= step) {
    acc -= step; f++;
    if (f >= man.moves[move].n) {
      if (move === 'idle' && !queue.length) { f = 0; if (now / 1000 > nextBig) { nextBig = now / 1000 + 2; play(SHOW[showAt++ % SHOW.length].slice()); } }
      else next();
    }
  }
  draw();
}
let pet = 0;
cv.addEventListener('click', () => {
  if (reduced || !man) return;
  const a = pet++ % 2 ? 'meow' : 'purr';
  play([a]); nextBig = performance.now() / 1000 + 4;
  const M = window.Mini; if (M && M.sfx) M.sfx(a);
});
cv.style.cursor = 'pointer';
addEventListener('resize', () => man && size());

fetch('media/big/big.json').then(r => r.json()).then(async j => {
  man = j; size();
  await loadMove('idle'); draw();
  if (reduced) return;
  nextBig = performance.now() / 1000 + 5; last = performance.now();
  requestAnimationFrame(tick);
  for (const m of ['purr', 'meow', 'wake', 'sit', 'lieDown', 'sleep']) await loadMove(m);   // the rest arrives quietly
});
})();
