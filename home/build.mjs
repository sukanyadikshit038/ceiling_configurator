// node home/build.mjs — writes home/index.html, the chooser page at
// configurator.univicoustic.com/: the wall configurator at /wall/, the ceiling
// configurator at /ceiling/. Asked for as "a small chooser page would be
// great", when the wall app was to move to /wall (DEPLOY-CEILING.md, 14).
//
// THE ROOM: the chooser is one photograph of a living room — the room as it
// was sent to us, its terracotta wave wall and its clouds — filling the
// window, with two markers on it, each a link: one on the wall, to /wall/; one
// on the ceiling's clouds, to /ceiling/. "make two interactable elements each
// sitting on their respective products, either ceiling or on the wall, and on
// clicking them we will navigate to either wall or ceiling configurator";
// "we need to make it full screen, also place the buttons in a position where
// they wont move".
//
// ONE PICTURE: "dont do the picture change thingy, just keep one image there
// without having it change, and it will be the original one". It was fifteen
// pictures of the room (landing-room-options/), other walls and ceilings,
// fading one into the next; the ceiling marker sat on the one spot all fifteen
// ceiling products covered. With the original alone it sits on the middle of
// its big yellow cloud.
//
// How it fills the window: the picture covers it, centred as composed and moved
// only as far as keeps both markers, labels and all, in view (measured as
// drawn). On a window too narrow for that — a phone held upright — it is drawn
// as large as keeps them in view, and a blurred copy of it fills the rest.
// Without the script, the plain cover crop (CSS).
//
// The picture is served by the ceiling app, at /ceiling/rooms/ (its public
// folder, published with it): the root of the domain carries only this page
// and its few root files (site-root, DEPLOY-CEILING.md 14). 2000 and 1000 px
// wide WebP, made from the photograph as sent.
//
// THE LOOK: "make the landing page UI more refined, modern and more elegant,
// u dont have to use the univicoustic's color scheme for this landing page,
// tho we will use white mostly". White paper and a warm near-black ink, no
// brand red; an editorial serif (Newsreader, at its optical sizes) for the
// question and the two names, Albert Sans for the rest. The markers are drawn as an
// architect annotates a drawing: a small white pin on the product, a hairline
// down to a white label, its arrow drawn, not typed. Corners 6 px, shadows
// soft and long. One entrance as the page opens, and a slow ring round each
// pin.
//
// Reduced motion: no entrance, and the pins do not pulse.
//
// THE HAND-OFF TO THE WALL APP, asked for by its side: its sign-up tracking
// reads where a visitor came from, and a visitor who reaches /wall/ through
// this page would otherwise come from HERE, counted as direct. So when this
// page was reached from another site, the wall marker carries that site's host
// as ?uv_ref=, and any query this page was opened with (a campaign's utm_*,
// a ?dl=). CloudFront normally sends a query on / straight to /wall/ (the
// site-root function), so that half is the fallback. Only the host is passed:
// it is all a browser sends another site anyway. The ceiling marker is left
// alone; the ceiling app has no such tracking.
//
// Look at it with: node home/preview.mjs (http://localhost:4291/).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.html')

// The picture: the room as it was sent (room-original).
const ROOM = 'original'
// The two markers, as % across and down the picture: the wall's on clear wall
// above the sofa, beside the lamp; the ceiling's on the middle of the big
// yellow cloud.
const WALL_SPOT = [28, 49.8]
const CEILING_SPOT = [63.2, 22.2]
// However the window is shaped, both markers show whole, labels and all, at
// least EDGE px from its edges. Measured as drawn: a label is a fixed size in
// pixels however large the picture, so a share of the picture could not hold
// it (on a 390 px phone the ceiling's ran 4 px past the edge).
const EDGE = 8
// The pin's radius, px: the pin's middle is the spot, and the fit reads the
// marker from there (its label below it).
const PIN_R = 15
const ROOMS = '/ceiling/rooms/'
const img = (k) => `${ROOMS}room-${k}.webp`
const imgSmall = (k) => `${ROOMS}room-${k}-1000.webp`
const ALT = 'A living room with acoustic panels on its wall and acoustic clouds hung from its ceiling'

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>UniVicoustic Configurators — Walls and Ceilings</title>
<meta name="description" content="Design acoustic wall panels and acoustic ceilings in 3D, in your browser, with the UniVicoustic Wall and Ceiling Configurators.">
<link rel="canonical" href="https://configurator.univicoustic.com/">
<meta property="og:type" content="website">
<meta property="og:url" content="https://configurator.univicoustic.com/">
<meta property="og:title" content="UniVicoustic Configurators — Walls and Ceilings">
<meta property="og:description" content="Design acoustic wall panels and acoustic ceilings in 3D, in your browser.">
<link rel="icon" type="image/png" href="/ceiling/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&family=Albert+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<!--
  The chooser at configurator.univicoustic.com/ — the wall configurator at
  /wall/, the ceiling configurator at /ceiling/. Generated: edit and run
  home/build.mjs, not this file. The room fills the window, one photograph, a
  marker on the wall and one on the ceiling's clouds. The first script hands
  the visitor's source on to the wall app; the second fits the room to the
  window. See DEPLOY-CEILING.md, 14.
-->
<style>
:root {
  --paper: #FFFFFF; --paper-2: #F5F2EE;
  --ink: #1C1B19; --ink-2: #4B4843; --ink-3: #7D7871; --hair: rgba(28, 27, 25, .12);
  --lift: 0 1px 2px rgba(28, 27, 25, .08), 0 20px 50px -20px rgba(28, 27, 25, .42);
  --lift-hi: 0 2px 4px rgba(28, 27, 25, .1), 0 26px 60px -18px rgba(28, 27, 25, .5);
  --ease: cubic-bezier(.16, 1, .3, 1);
  --serif: 'Newsreader', 'Iowan Old Style', Georgia, serif;
  --sans: 'Albert Sans', 'Segoe UI', system-ui, sans-serif;
}
* { box-sizing: border-box; }
::selection { background: var(--ink); color: var(--paper); }
html, body { margin: 0; height: 100%; overflow: hidden; background: #ECE8E2; }
body { font-family: var(--sans); color: var(--ink); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
  height: 100vh; height: 100dvh; }
/* The room: the window, all of it. The frame is the picture's own shape (16:9),
   covering the window (CSS); the second script crops it round the markers. */
.room { position: fixed; inset: 0; overflow: hidden; }
.blur { position: absolute; inset: -40px; width: calc(100% + 80px); height: calc(100% + 80px); object-fit: cover;
  filter: blur(28px) brightness(.92) saturate(1.05); }
.frame { position: absolute; left: 50%; top: 50%; width: max(100vw, 177.78vh); height: max(100vh, 56.25vw);
  transform: translate(-50%, -50%); }
.fitted .frame { transform: none; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
/* A marker, drawn as a callout: a pin on the product, a hairline down to its
   label. The pin's middle is the spot. */
.spot { position: absolute; display: flex; flex-direction: column; align-items: center;
  transform: translate(-50%, -${PIN_R}px); color: var(--ink); text-decoration: none; z-index: 2; outline: none;
  -webkit-tap-highlight-color: transparent; }
.pin { position: relative; width: ${PIN_R * 2}px; height: ${PIN_R * 2}px; display: grid; place-items: center; }
.pin::before { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 1.5px solid rgba(255, 255, 255, .95);
  background: rgba(255, 255, 255, .14); box-shadow: 0 2px 12px rgba(28, 27, 25, .22), inset 0 0 0 1px rgba(28, 27, 25, .04); }
.pin::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 1px solid #fff; opacity: 0;
  animation: breathe 3.4s var(--ease) 1.6s infinite; }
.core { position: relative; width: 10px; height: 10px; border-radius: 50%; background: #fff;
  box-shadow: 0 1px 4px rgba(28, 27, 25, .3); transition: transform .5s var(--ease); }
@keyframes breathe { 0% { transform: scale(1); opacity: .85; } 70%, 100% { transform: scale(2.2); opacity: 0; } }
.stem { width: 1px; height: 22px; background: linear-gradient(rgba(255, 255, 255, .95), rgba(255, 255, 255, .75));
  box-shadow: 0 0 6px rgba(28, 27, 25, .18); transform-origin: top; transition: transform .5s var(--ease); }
.tag { display: inline-flex; align-items: center; gap: 14px; padding: 7px 7px 7px 16px; border-radius: 6px;
  background: var(--paper); box-shadow: var(--lift); white-space: nowrap;
  transition: box-shadow .5s var(--ease), transform .5s var(--ease); }
.name { font-family: var(--serif); font-size: 18px; font-weight: 500; line-height: 1; letter-spacing: -.005em;
  font-optical-sizing: auto; padding-top: 1px; }
.go { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 4px; background: var(--paper-2); color: var(--ink);
  transition: background .4s var(--ease), color .4s var(--ease); }
.go svg { width: 15px; height: 15px; transition: transform .5s var(--ease); }
.spot:hover .tag, .spot:focus-visible .tag { transform: translateY(2px); box-shadow: var(--lift-hi); }
.spot:hover .stem, .spot:focus-visible .stem { transform: scaleY(1.09); }
.spot:hover .core, .spot:focus-visible .core { transform: scale(1.35); }
.spot:hover .go, .spot:focus-visible .go { background: var(--ink); color: var(--paper); }
.spot:hover .go svg, .spot:focus-visible .go svg { transform: translateX(2px); }
.spot:active .tag { transform: translateY(3px) scale(.985); }
.spot:focus-visible .tag { box-shadow: 0 0 0 2px var(--paper), 0 0 0 4px var(--ink), var(--lift-hi); }
/* Over the room: the logo, and the question */
.over { position: fixed; z-index: 3; pointer-events: none; }
.over > * { pointer-events: auto; }
.brand { top: 20px; left: 20px; }
.lockup { display: inline-flex; align-items: center; gap: 12px; padding: 11px 16px 11px 15px; border-radius: 6px;
  background: var(--paper); box-shadow: var(--lift); }
.lockup img { height: 15px; width: auto; display: block; }
.lockup span { padding-left: 12px; border-left: 1px solid var(--hair); font-size: 11px; font-weight: 500;
  letter-spacing: .14em; text-transform: uppercase; color: var(--ink-3); white-space: nowrap; line-height: 15px; }
/* Bottom RIGHT: the window, the plant and the table, where neither marker is
   however the room is cropped. Bottom left, over the sofa, it covered the
   wall's label on a short laptop window. */
.ask { right: 20px; bottom: 20px; width: min(452px, calc(100vw - 40px)); }
.panel { padding: 28px 30px 22px; border-radius: 6px; background: var(--paper); box-shadow: var(--lift); }
h1 { margin: 0; font-family: var(--serif); font-weight: 400; font-size: 42px; line-height: 1.04; letter-spacing: -.02em;
  font-optical-sizing: auto; text-wrap: balance; }
h1 em { font-style: italic; }
.lead { margin: 14px 0 0; max-width: 38ch; font-size: 15px; line-height: 1.55; color: var(--ink-2); text-wrap: pretty; }
.motto { margin: 22px 0 0; padding-top: 14px; border-top: 1px solid var(--hair); font-size: 12px; letter-spacing: .01em;
  color: var(--ink-3); }
.motto b { font-weight: 600; color: var(--ink-2); }
/* One entrance, as the page opens: the question settles, then the pins and
   their labels, in turn. Held only until each has played (backwards), so a
   label's hover is its own again after. */
@keyframes settle { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes land { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: none; } }
@keyframes drop { from { opacity: 0; transform: scaleY(0); } to { opacity: 1; transform: none; } }
@keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.panel, .lockup { animation: settle 1.1s var(--ease) .15s backwards; }
.lockup { animation-delay: .05s; }
.pin { animation: land .9s var(--ease) .55s backwards; }
.stem { animation: drop .6s var(--ease) .8s backwards; }
.tag { animation: rise .8s var(--ease) .95s backwards; }
.spot + .spot .pin { animation-delay: .7s; }
.spot + .spot .stem { animation-delay: .95s; }
.spot + .spot .tag { animation-delay: 1.1s; }
@media (max-height: 720px) and (min-width: 521px) {
  .panel { padding: 22px 24px 18px; }
  h1 { font-size: 34px; }
  .lead { margin-top: 10px; font-size: 14px; }
  .motto { margin-top: 16px; padding-top: 11px; }
}
@media (max-width: 520px) {
  .brand { top: 12px; left: 12px; }
  .lockup { gap: 10px; padding: 9px 12px; }
  .lockup img { height: 13px; }
  .lockup span { padding-left: 10px; font-size: 10px; }
  .ask { right: 12px; bottom: 12px; width: calc(100vw - 24px); }
  .panel { padding: 20px 20px 16px; }
  h1 { font-size: 30px; }
  .lead { margin-top: 10px; font-size: 13.5px; }
  .motto { margin-top: 16px; padding-top: 11px; font-size: 11px; }
  .tag { gap: 10px; padding: 5px 5px 5px 12px; }
  .name { font-size: 16px; }
  .go { width: 26px; height: 26px; }
}
@media (prefers-reduced-motion: reduce) {
  .panel, .lockup, .pin, .stem, .tag { animation: none; }
  .pin::after { animation: none; }
  .tag, .stem, .core, .go, .go svg { transition: none; }
}
</style>
</head>
<body>
<main class="room" data-room>
  <img class="blur" src="${imgSmall(ROOM)}" alt="" aria-hidden="true">
  <div class="frame" data-frame>
    <img class="shot" src="${img(ROOM)}" srcset="${imgSmall(ROOM)} 1000w, ${img(ROOM)} 2000w" sizes="100vw" alt="${ALT}" width="2000" height="1125" fetchpriority="high">
    <a class="spot" href="/wall/" data-choose="wall" style="left:${WALL_SPOT[0]}%;top:${WALL_SPOT[1]}%">
      <span class="pin" aria-hidden="true"><span class="core"></span></span><span class="stem" aria-hidden="true"></span>
      <span class="tag"><span class="name">Wall Configurator</span><span class="go"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.75 8h10M8.75 4 12.75 8l-4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span>
    </a>
    <a class="spot" href="/ceiling/" data-choose="ceiling" style="left:${CEILING_SPOT[0]}%;top:${CEILING_SPOT[1]}%">
      <span class="pin" aria-hidden="true"><span class="core"></span></span><span class="stem" aria-hidden="true"></span>
      <span class="tag"><span class="name">Ceiling Configurator</span><span class="go"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.75 8h10M8.75 4 12.75 8l-4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span>
    </a>
  </div>
</main>
<header class="over brand">
  <div class="lockup">
    <img src="/ceiling/brand/wordmark.png" alt="UniVicoustic" width="160" height="15">
    <span>Configurators</span>
  </div>
</header>
<section class="over ask">
  <div class="panel">
    <h1>What are you <em>designing</em> today?</h1>
    <p class="lead">Acoustic panels for walls and ceilings, designed in 3D, right in your browser. Pick the wall or the ceiling to start.</p>
    <p class="motto"><b>UniVicoustic</b> &middot; The Science of Sound, The Art of Experience.</p>
  </div>
</section>
<script>
// Where this visitor came from, handed on to the wall app (see home/build.mjs).
(function () {
  var wall = document.querySelector('a[data-choose="wall"]');
  var add = location.search.slice(1) ? [location.search.slice(1)] : [];
  try {
    var from = document.referrer ? new URL(document.referrer).host : '';
    if (from && from !== location.host) add.push('uv_ref=' + encodeURIComponent(from));
  } catch (e) { /* an unreadable referrer is no referrer */ }
  if (wall && add.length) wall.href = wall.getAttribute('href') + '?' + add.join('&');
})();
</script>
<script>
// The room fitted to the window (see home/build.mjs): covering it, centred,
// moved only as far as keeps both markers whole in view (labels and all, as
// drawn, EDGE px from the edges); where the window is too narrow for that, as
// large as keeps them in view, the blurred copy behind.
(function () {
  var EDGE = ${EDGE}, R = ${PIN_R}, W = 2000, H = 1125;
  var room = document.querySelector('[data-room]'), frame = document.querySelector('[data-frame]');
  if (!room || !frame) return;
  var spots = [].slice.call(frame.querySelectorAll('.spot'));
  room.classList.add('fitted');
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  // each marker: where it is on the picture (a share of it), and how far its
  // pin and label reach round that point, in px (the pin's middle is the point)
  function reach() {
    return spots.map(function (a) {
      var x = parseFloat(a.style.left) / 100, y = parseFloat(a.style.top) / 100;
      var w = a.offsetWidth, h = a.offsetHeight;
      return { x: x, y: y, l: w / 2, r: w / 2, t: R, b: h - R };
    });
  }
  // on one axis: the scale that keeps the markers in view, and the offset
  function most(view, size, at, lo, hi) {
    var a = Math.min.apply(null, at.map(function (m) { return m[0]; }));
    var b = Math.max.apply(null, at.map(function (m) { return m[0]; }));
    var pad = 2 * EDGE + lo + hi;
    return b > a ? (view - pad) / ((b - a) * size) : Infinity;
  }
  function offset(view, size, at) {
    if (size <= view) return (view - size) / 2;
    // the frame's offset: centred, but every marker whole, EDGE from the edges
    var low = -Infinity, high = Infinity;
    at.forEach(function (m) {
      low = Math.max(low, EDGE + m[1] - m[0] * size);
      high = Math.min(high, view - EDGE - m[2] - m[0] * size);
    });
    var off = clamp((view - size) / 2, low, high);
    return clamp(off, view - size, 0);
  }
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight, ms = reach();
    var xs = ms.map(function (m) { return [m.x, m.l, m.r]; }), ys = ms.map(function (m) { return [m.y, m.t, m.b]; });
    var left = ms.reduce(function (p, m) { return m.x < p.x ? m : p; }), right = ms.reduce(function (p, m) { return m.x > p.x ? m : p; });
    var top = ms.reduce(function (p, m) { return m.y < p.y ? m : p; }), bottom = ms.reduce(function (p, m) { return m.y > p.y ? m : p; });
    var s = Math.min(Math.max(vw / W, vh / H), most(vw, W, xs, left.l, right.r), most(vh, H, ys, top.t, bottom.b));
    var w = W * s, h = H * s;
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.left = offset(vw, w, xs) + 'px';
    frame.style.top = offset(vh, h, ys) + 'px';
  }
  fit();
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();
</script>
</body>
</html>
`
fs.writeFileSync(OUT, html.replace(/\n\s*\n/g, '\n'))
console.log('wrote', OUT, html.length, 'bytes')
