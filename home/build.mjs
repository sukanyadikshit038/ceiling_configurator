// node home/build.mjs — writes home/index.html, the chooser page at
// configurator.univicoustic.com/: the wall configurator at /wall/, the ceiling
// configurator at /ceiling/. Asked for as "a small chooser page would be
// great", when the wall app was to move to /wall (DEPLOY-CEILING.md, 14).
//
// THE ROOM, CHANGING: "put those images on the landing page, those images will
// keep changing, and then make two interactable elements each sitting on their
// respective products, either ceiling or on the wall, and on clicking them we
// will navigate to either wall or ceiling configurator". One room photographed
// fifteen ways — the same room, its light and furniture untouched, only the
// wall and the ceiling changed to our own products (landing-room-options/, made
// by compositing; never redrawn). They take turns, fading one into the next
// every few seconds. On them, two markers, each a link: one on the wall, to
// /wall/; one on the ceiling product, to /ceiling/.
//
// FULL SCREEN, THE MARKERS STILL: "we need to make it full screen, also place
// the buttons in a position where they wont move". The room fills the window;
// the logo and the question float over it. The markers never move: the wall's
// on clear wall above the sofa, the ceiling's on the one spot that is on the
// ceiling product in all fifteen pictures (found by laying the fifteen
// products over each other: a cloud, the baffles, a Fly, a Pebble, the Blade
// fins, the tile block). Until then the ceiling marker glided to each
// picture's product.
//
// How it fills the window: the picture covers it, centred as composed and moved
// only as far as keeps both markers in view (KEEP: the part of the picture
// that must show). On a
// window too narrow for that — a phone held upright — it is drawn as large as
// keeps KEEP whole, and a blurred copy of it fills the rest. Without the
// script, the plain cover crop (CSS).
//
// The pictures are served by the ceiling app, at /ceiling/rooms/ (its public
// folder, published with it): the root of the domain carries only this page
// and its few root files (site-root, DEPLOY-CEILING.md 14). Two sizes each,
// 2000 and 1000 px wide WebP; the first loads with the page, each next one
// just before its turn.
//
// The turns stop while the pointer is over the room or a marker has the
// keyboard, and while the tab is hidden. Reduced motion: no fade, no pulse.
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

// The pictures, in the order they take turns (the newer five spread among the
// clouds).
const SLIDES = ['11', '01', '02', '12', '03', '04', '13', '05', '06', '14', '07', '08', '15', '09', '10']
// The two markers, as % across and down the picture, the same on every one:
// the wall's on clear wall above the sofa, beside the lamp; the ceiling's on
// the spot that is on the ceiling product in all fifteen (the products laid
// over each other, the point deepest in what they share).
const WALL_SPOT = [28, 49.8]
const CEILING_SPOT = [47, 24.4]
// What must show however the window is shaped: both markers and their labels,
// as fractions of the picture [left, top, right, bottom].
const KEEP = [0.17, 0.17, 0.6, 0.6]
const ROOMS = '/ceiling/rooms/'
const img = (k) => `${ROOMS}room-${k}.webp`
const imgSmall = (k) => `${ROOMS}room-${k}-1000.webp`
const ALT = 'A living room with acoustic panels on its wall and an acoustic ceiling'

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
  home/build.mjs, not this file. The room fills the window, fifteen pictures
  taking turns, a marker on the wall and one on the ceiling product. The first
  script hands the visitor's source on to the wall app; the second fits the
  room to the window; the third turns the pictures. See DEPLOY-CEILING.md, 14.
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
.shot { position: absolute; inset: 0; width: 100%; height: 100%; display: block;
  opacity: 0; transition: opacity 1.4s ease; }
.shot.on { opacity: 1; }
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
@media (prefers-reduced-motion: reduce) { .shot, .dot, .tag, .tag i { transition: none; } .dot::after { animation: none; } }
</style>
</head>
<body>
<main class="room" data-room>
  <img class="blur" src="${imgSmall(SLIDES[0])}" alt="" aria-hidden="true">
  <div class="frame" data-frame>
    <img class="shot on" src="${img(SLIDES[0])}" srcset="${imgSmall(SLIDES[0])} 1000w, ${img(SLIDES[0])} 2000w" sizes="100vw" alt="${ALT}" width="2000" height="1125" fetchpriority="high">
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
// The room fitted to the window (see home/build.mjs): covering it, cropped
// round the markers so both show (KEEP); where the window is too narrow for
// that, as large as keeps KEEP whole, the blurred copy behind.
(function () {
  var KEEP = ${JSON.stringify(KEEP)}, W = 2000, H = 1125;
  var room = document.querySelector('[data-room]'), frame = document.querySelector('[data-frame]');
  if (!room || !frame) return;
  room.classList.add('fitted');
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  // the frame's offset on one axis: the picture centred, as composed, moved
  // only as far as keeps KEEP in view, and never past the picture's edge
  function offset(view, size, a, b) {
    if (size <= view) return (view - size) / 2;
    var off = clamp((view - size) / 2, -a * size, view - b * size);
    return clamp(off, view - size, 0);
  }
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(Math.max(vw / W, vh / H), vw / ((KEEP[2] - KEEP[0]) * W), vh / ((KEEP[3] - KEEP[1]) * H));
    var w = W * s, h = H * s;
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.left = offset(vw, w, KEEP[0], KEEP[2]) + 'px';
    frame.style.top = offset(vh, h, KEEP[1], KEEP[3]) + 'px';
  }
  fit();
  window.addEventListener('resize', fit);
})();
</script>
<script>
// The room, changing (see home/build.mjs): the next picture every few seconds,
// loaded before its turn, the blurred copy behind with it; the markers stay
// where they are. Paused while the pointer is over the room, a marker has the
// keyboard, or the tab is hidden.
(function () {
  var SLIDES = ${JSON.stringify(SLIDES)};
  var room = document.querySelector('[data-room]'), frame = document.querySelector('[data-frame]');
  var blur = room && room.querySelector('.blur');
  if (!room || !frame || SLIDES.length < 2) return;
  // the 1000 px copy while the room is drawn at most that many pixels wide
  var src = function (k) {
    var px = frame.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    return '${ROOMS}room-' + k + (px <= 1000 ? '-1000' : '') + '.webp';
  };
  var shown = frame.querySelector('.shot'), at = 0, held = 0, busy = false;
  function hold(on) { held += on ? 1 : -1; }
  frame.addEventListener('mouseenter', function () { hold(true); });
  frame.addEventListener('mouseleave', function () { hold(false); });
  frame.addEventListener('focusin', function () { hold(true); });
  frame.addEventListener('focusout', function () { hold(false); });
  function next() {
    if (busy || held > 0 || document.hidden) return;
    busy = true;
    var n = (at + 1) % SLIDES.length, k = SLIDES[n], pic = new Image();
    pic.className = 'shot';
    pic.alt = shown.alt;
    pic.width = 2000; pic.height = 1125;
    pic.src = src(k);
    (pic.decode ? pic.decode() : Promise.resolve()).catch(function () {}).then(function () {
      frame.insertBefore(pic, shown.nextSibling);
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        pic.classList.add('on');
        if (blur) blur.src = '${ROOMS}room-' + k + '-1000.webp';
        var old = shown;
        shown = pic; at = n; busy = false;
        setTimeout(function () { if (old !== shown && old.parentNode) old.parentNode.removeChild(old); }, 1600);
      }); });
    });
  }
  setInterval(next, 5000);
})();
</script>
</body>
</html>
`
fs.writeFileSync(OUT, html.replace(/\n\s*\n/g, '\n'))
console.log('wrote', OUT, html.length, 'bytes')
