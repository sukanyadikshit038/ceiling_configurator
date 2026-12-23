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
// Reduced motion: the markers do not pulse.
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
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<!--
  The chooser at configurator.univicoustic.com/ — the wall configurator at
  /wall/, the ceiling configurator at /ceiling/. Generated: edit and run
  home/build.mjs, not this file. The room fills the window, one photograph, a
  marker on the wall and one on the ceiling's clouds. The first script hands
  the visitor's source on to the wall app; the second fits the room to the
  window. See DEPLOY-CEILING.md, 14.
-->
<style>
:root { --txt: #344256; --txt-2: #65758B; --txt-3: #8996A9; --line: #E2E8F0;
  --accent: #D65757; --accent-hover: #BE4B4B; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #2A2F36; }
body { font-family: Inter, 'Segoe UI', system-ui, sans-serif; color: var(--txt); -webkit-font-smoothing: antialiased;
  height: 100vh; height: 100dvh; }
/* The room: the window, all of it. The frame is the picture's own shape (16:9),
   covering the window (CSS); the second script crops it round the markers. */
.room { position: fixed; inset: 0; overflow: hidden; }
.blur { position: absolute; inset: -40px; width: calc(100% + 80px); height: calc(100% + 80px); object-fit: cover;
  filter: blur(28px) brightness(.8) saturate(1.05); }
.frame { position: absolute; left: 50%; top: 50%; width: max(100vw, 177.78vh); height: max(100vh, 56.25vw);
  transform: translate(-50%, -50%); }
.fitted .frame { transform: none; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
/* A marker: a dot on the product, its name under it. The dot's middle is the spot. */
.spot { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 7px;
  transform: translate(-50%, -11px); color: var(--txt); text-decoration: none; z-index: 2; }
.dot { position: relative; width: 22px; height: 22px; border-radius: 50%; background: var(--accent);
  border: 4px solid #fff; box-shadow: 0 2px 10px rgba(52, 66, 86, .45); transition: transform .25s ease; }
.dot::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; border: 2px solid #fff;
  opacity: 0; animation: ping 2.4s ease-out infinite; }
@keyframes ping { 0% { transform: scale(.6); opacity: .9; } 80%, 100% { transform: scale(1.5); opacity: 0; } }
.tag { white-space: nowrap; padding: 8px 14px; border-radius: 999px; background: rgba(255, 255, 255, .94);
  font-size: 13.5px; font-weight: 600; letter-spacing: .01em; box-shadow: 0 6px 18px -6px rgba(52, 66, 86, .5);
  transition: background .25s ease, color .25s ease; }
.tag i { display: inline-block; font-style: normal; color: var(--accent); transition: transform .25s ease, color .25s ease; }
.spot:hover .dot, .spot:focus-visible .dot { transform: scale(1.18); }
.spot:hover .tag, .spot:focus-visible .tag { background: var(--accent); color: #fff; }
.spot:hover .tag i, .spot:focus-visible .tag i { color: #fff; transform: translateX(3px); }
.spot:focus-visible { outline: none; }
.spot:focus-visible .tag { box-shadow: 0 0 0 3px rgba(214, 87, 87, .35), 0 6px 18px -6px rgba(52, 66, 86, .5); }
/* Over the room: the logo, and the question */
.over { position: fixed; z-index: 3; pointer-events: none; }
.over > * { pointer-events: auto; }
.brand { top: 18px; left: 18px; }
.lockup { display: inline-flex; flex-direction: column; gap: 3px; padding: 10px 14px; border-radius: 12px;
  background: rgba(255, 255, 255, .86); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  box-shadow: 0 8px 24px -12px rgba(20, 26, 36, .5); }
.lockup img { height: 16px; width: auto; align-self: flex-start; }
.lockup span { font-size: 10px; font-weight: 500; letter-spacing: .15em; text-transform: uppercase; color: var(--txt-3); white-space: nowrap; }
.ask { left: 18px; bottom: 18px; max-width: min(440px, calc(100vw - 36px)); }
.panel { padding: 16px 20px 15px; border-radius: 14px; background: rgba(255, 255, 255, .86);
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); box-shadow: 0 10px 30px -14px rgba(20, 26, 36, .55); }
h1 { margin: 0; font-family: Manrope, Inter, sans-serif; font-weight: 600; font-size: 24px; letter-spacing: -.01em; line-height: 1.2; }
.lead { margin: 6px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--txt-2); }
.motto { margin: 9px 0 0; font-size: 11px; color: var(--txt-3); }
@media (max-width: 520px) { h1 { font-size: 20px; } .lead { font-size: 12.5px; } .tag { font-size: 12px; padding: 6px 11px; } }
@media (prefers-reduced-motion: reduce) { .dot, .tag, .tag i { transition: none; } .dot::after { animation: none; } }
</style>
</head>
<body>
<main class="room" data-room>
  <img class="blur" src="${imgSmall(ROOM)}" alt="" aria-hidden="true">
  <div class="frame" data-frame>
    <img class="shot" src="${img(ROOM)}" srcset="${imgSmall(ROOM)} 1000w, ${img(ROOM)} 2000w" sizes="100vw" alt="${ALT}" width="2000" height="1125" fetchpriority="high">
    <a class="spot" href="/wall/" data-choose="wall" style="left:${WALL_SPOT[0]}%;top:${WALL_SPOT[1]}%">
      <span class="dot" aria-hidden="true"></span><span class="tag">Wall Configurator <i>&rarr;</i></span>
    </a>
    <a class="spot" href="/ceiling/" data-choose="ceiling" style="left:${CEILING_SPOT[0]}%;top:${CEILING_SPOT[1]}%">
      <span class="dot" aria-hidden="true"></span><span class="tag">Ceiling Configurator <i>&rarr;</i></span>
    </a>
  </div>
</main>
<header class="over brand">
  <div class="lockup">
    <img src="/ceiling/brand/wordmark.png" alt="UniVicoustic" width="171" height="16">
    <span>Configurators</span>
  </div>
</header>
<section class="over ask">
  <div class="panel">
    <h1>What are you designing today?</h1>
    <p class="lead">Acoustic panels for walls and ceilings, designed in 3D, right in your browser. Pick the wall or the ceiling to start.</p>
    <p class="motto">UniVicoustic &middot; The Science of Sound, The Art of Experience.</p>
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
  var EDGE = ${EDGE}, W = 2000, H = 1125;
  var room = document.querySelector('[data-room]'), frame = document.querySelector('[data-frame]');
  if (!room || !frame) return;
  var spots = [].slice.call(frame.querySelectorAll('.spot'));
  room.classList.add('fitted');
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  // each marker: where it is on the picture (a share of it), and how far its
  // dot and label reach round that point, in px (the dot's middle is the point)
  function reach() {
    return spots.map(function (a) {
      var x = parseFloat(a.style.left) / 100, y = parseFloat(a.style.top) / 100;
      var w = a.offsetWidth, h = a.offsetHeight;
      return { x: x, y: y, l: w / 2, r: w / 2, t: 11, b: h - 11 };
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
