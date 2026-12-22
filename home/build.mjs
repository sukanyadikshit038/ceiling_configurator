// node home/build.mjs — writes home/index.html, the chooser page at
// configurator.univicoustic.com/: the wall configurator at /wall/, the ceiling
// configurator at /ceiling/. Asked for as "a small chooser page would be
// great", when the wall app was to move to /wall (DEPLOY-CEILING.md, 14).
//
// THE ROOM, CHANGING: "put those images on the landing page, those images will
// keep changing, and then make two interactable elements each sitting on their
// respective products, either ceiling or on the wall, and on clicking them we
// will navigate to either wall or ceiling configurator". The two drawn cards
// gave way to one room photographed fifteen ways — the same room, its light
// and furniture untouched, only the wall and the ceiling changed to our own
// products (landing-room-options/, made by compositing; never redrawn). They
// take turns, fading one into the next every few seconds. On each, two
// markers: one on the wall, one on the ceiling product, each a link — the
// wall's to /wall/, the ceiling's to /ceiling/. The ceiling's product moves
// from picture to picture (the clouds, a baffle field, three Flys...), so its
// marker glides to where the product is in the one showing (SLIDES: its
// centre, as a share of the picture, measured for each).
//
// The pictures are served by the ceiling app, at /ceiling/rooms/ (its public
// folder, published with it): the root of the domain carries only this page
// and its few root files (site-root, DEPLOY-CEILING.md 14). Two sizes each,
// 2000 and 1000 px wide WebP; the first loads with the page, each next one
// just before its turn.
//
// The turns stop while the pointer is over the room or a marker has the
// keyboard, so a marker is never moving under the hand about to click it, and
// while the tab is hidden. Reduced motion: no fade, no glide.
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
// FITTED TO THE SCREEN: "dont have it scroll either horizontally or
// vertically, scale the contents according to the screen". Everything under
// the header (the heading, the room, the footer line) is laid out at a fixed
// size, wide or narrow, and scaled to the space under the header: whichever
// comes out larger, wide unless narrow is clearly larger (a phone held
// upright). Up to 1.6×, so a big screen gets a bigger page, not a small one in
// the middle. The second script does it; without it (html without .fit) it is
// an ordinary page.
//
// Look at it with: node home/preview.mjs (http://localhost:4291/).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.html')

// The pictures, in the order they take turns (the newer five spread among the
// clouds), and where the ceiling product is in each: its centre, as % across
// and down the picture. Measured: the clouds' middle cloud, and for the rest
// the product's middle from the room's own geometry (landing-room-options/
// tools/roomframe.py). The wall marker is in one place on all of them: clear
// wall above the sofa, beside the lamp.
const SLIDES = [
  { k: '11', c: [51.0, 29.1] },
  { k: '01', c: [63.2, 22.2] },
  { k: '02', c: [63.2, 22.2] },
  { k: '12', c: [52.4, 28.3] },
  { k: '03', c: [63.2, 22.2] },
  { k: '04', c: [63.2, 22.2] },
  { k: '13', c: [52.2, 35.8] },
  { k: '05', c: [63.2, 22.2] },
  { k: '06', c: [63.2, 22.2] },
  { k: '14', c: [58.6, 30.2] },
  { k: '07', c: [63.2, 22.2] },
  { k: '08', c: [63.2, 22.2] },
  { k: '15', c: [56.9, 25.4] },
  { k: '09', c: [63.2, 22.2] },
  { k: '10', c: [63.2, 22.2] },
]
const WALL_SPOT = [28, 49.8]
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
  home/build.mjs, not this file. One file: the pictures are drawn in SVG, in
  the ceiling app's colours. The first script hands the visitor's source on
  to the wall app; the second fits the page to the screen, no scrolling.
  See DEPLOY-CEILING.md, section 14.
-->
<style>
:root { --txt: #344256; --txt-2: #65758B; --txt-3: #8996A9; --line: #E2E8F0; --line-soft: #D9DDE3;
  --accent: #D65757; --accent-hover: #BE4B4B; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #fff; }
body { font-family: Inter, 'Segoe UI', system-ui, sans-serif; color: var(--txt); -webkit-font-smoothing: antialiased;
  min-height: 100vh; display: flex; flex-direction: column; }
header { flex-shrink: 0; height: 56px; display: flex; align-items: center; padding: 0 16px; border-bottom: 1px solid var(--line-soft); }
@media (max-height: 480px) { header { height: 44px; } }
/* Fitted: no scrolling; .stage is scaled into .fit-box (the second script). */
.fit-box { flex: 1; min-height: 0; position: relative; }
html.fit, html.fit body { height: 100%; overflow: hidden; }
html.fit body { height: 100vh; height: 100dvh; min-height: 0; }
html.fit .fit-box { overflow: hidden; }
html.fit .stage { position: absolute; left: 50%; top: 50%; max-width: none; margin: 0;
  transform: translate(-50%, -50%) scale(var(--s, 1)); }
.lockup { display: flex; flex-direction: column; gap: 3px; }
.lockup img { height: 16px; width: auto; align-self: flex-start; }
.lockup span { font-size: 10px; font-weight: 500; letter-spacing: .15em; text-transform: uppercase; color: var(--txt-3); white-space: nowrap; }
main.stage { width: 1060px; max-width: 100%; margin: 0 auto; padding: 36px 24px 0; }
main.stage.tall { width: 460px; }
h1 { margin: 0; text-align: center; font-family: Manrope, Inter, sans-serif; font-weight: 600; font-size: 30px; letter-spacing: -.01em; }
.tall h1 { font-size: 25px; }
.lead { margin: 10px auto 0; max-width: 520px; text-align: center; font-size: 14px; line-height: 1.55; color: var(--txt-2); }
.room { position: relative; margin-top: 30px; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 14px;
  background: #EDF1F5; border: 1px solid var(--line); box-shadow: 0 22px 44px -26px rgba(52, 66, 86, .45); }
.tall .room { margin-top: 22px; border-radius: 12px; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block;
  opacity: 0; transition: opacity 1.4s ease; }
.shot.on { opacity: 1; }
/* A marker: a dot on the product, its name under it. The dot's middle is the spot. */
.spot { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 7px;
  transform: translate(-50%, -11px); color: var(--txt); text-decoration: none; z-index: 2;
  transition: left 1.1s ease, top 1.1s ease; }
.dot { position: relative; width: 22px; height: 22px; border-radius: 50%; background: var(--accent);
  border: 4px solid #fff; box-shadow: 0 2px 10px rgba(52, 66, 86, .45); transition: transform .25s ease; }
.dot::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; border: 2px solid #fff;
  opacity: 0; animation: ping 2.4s ease-out infinite; }
@keyframes ping { 0% { transform: scale(.6); opacity: .9; } 80%, 100% { transform: scale(1.5); opacity: 0; } }
.tag { white-space: nowrap; padding: 7px 12px; border-radius: 999px; background: rgba(255, 255, 255, .94);
  font-size: 12.5px; font-weight: 600; letter-spacing: .01em; box-shadow: 0 6px 18px -6px rgba(52, 66, 86, .5);
  transition: background .25s ease, color .25s ease; }
.tall .tag { font-size: 11px; padding: 5px 10px; }
.tag i { display: inline-block; font-style: normal; color: var(--accent); transition: transform .25s ease, color .25s ease; }
.spot:hover .dot, .spot:focus-visible .dot { transform: scale(1.18); }
.spot:hover .tag, .spot:focus-visible .tag { background: var(--accent); color: #fff; }
.spot:hover .tag i, .spot:focus-visible .tag i { color: #fff; transform: translateX(3px); }
.spot:focus-visible { outline: none; }
.spot:focus-visible .tag { box-shadow: 0 0 0 3px rgba(214, 87, 87, .35), 0 6px 18px -6px rgba(52, 66, 86, .5); }
footer { padding: 26px 0 22px; text-align: center; font-size: 11px; color: var(--txt-3); }
@media (prefers-reduced-motion: reduce) { .shot, .spot, .dot, .tag, .tag i { transition: none; } .dot::after { animation: none; } }
</style>
</head>
<body>
<header>
  <div class="lockup">
    <img src="/ceiling/brand/wordmark.png" alt="UniVicoustic" width="171" height="16">
    <span>Configurators</span>
  </div>
</header>
<div class="fit-box">
<main class="stage">
  <h1>What are you designing today?</h1>
  <p class="lead">Acoustic panels for walls and ceilings, designed in 3D, right in your browser. Pick the wall or the ceiling to start.</p>
  <div class="room" data-room>
    <img class="shot on" src="${img(SLIDES[0].k)}" srcset="${imgSmall(SLIDES[0].k)} 1000w, ${img(SLIDES[0].k)} 2000w" sizes="(max-width: 700px) 100vw, 1060px" alt="${ALT}" width="2000" height="1125" fetchpriority="high">
    <a class="spot" href="/wall/" data-choose="wall" style="left:${WALL_SPOT[0]}%;top:${WALL_SPOT[1]}%">
      <span class="dot" aria-hidden="true"></span><span class="tag">Wall Configurator <i>&rarr;</i></span>
    </a>
    <a class="spot" href="/ceiling/" data-choose="ceiling" style="left:${SLIDES[0].c[0]}%;top:${SLIDES[0].c[1]}%">
      <span class="dot" aria-hidden="true"></span><span class="tag">Ceiling Configurator <i>&rarr;</i></span>
    </a>
  </div>
  <footer>UniVicoustic &middot; The Science of Sound, The Art of Experience.</footer>
</main>
</div>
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
// Fitted to the screen, no scrolling (see home/build.mjs): the stage at its
// own size, side by side or stacked, scaled into the space under the header.
(function () {
  var box = document.querySelector('.fit-box'), stage = document.querySelector('.stage');
  if (!box || !stage) return;
  document.documentElement.classList.add('fit');
  function scale(tall) {
    stage.classList.toggle('tall', tall);
    return Math.min(box.clientWidth / stage.offsetWidth, box.clientHeight / stage.offsetHeight);
  }
  function fit() {
    var wide = scale(false), tall = scale(true), stacked = tall > wide * 1.15;
    scale(stacked);
    stage.style.setProperty('--s', Math.min(stacked ? tall : wide, 1.6).toFixed(4));
  }
  fit();
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();
</script>
<script>
// The room, changing (see home/build.mjs): the next picture every few seconds,
// loaded before its turn; the ceiling marker glides to its product. Paused
// while the pointer is over the room, a marker has the keyboard, or the tab is
// hidden.
(function () {
  var SLIDES = ${JSON.stringify(SLIDES)};
  var room = document.querySelector('[data-room]'), spot = room && room.querySelector('[data-choose="ceiling"]');
  if (!room || !spot || SLIDES.length < 2) return;
  // the 1000 px copy while the room is drawn at most that many pixels wide
  var src = function (k) {
    var px = room.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    return '${ROOMS}room-' + k + (px <= 1000 ? '-1000' : '') + '.webp';
  };
  var shown = room.querySelector('.shot'), at = 0, held = 0, busy = false;
  function hold(on) { held += on ? 1 : -1; }
  room.addEventListener('mouseenter', function () { hold(true); });
  room.addEventListener('mouseleave', function () { hold(false); });
  room.addEventListener('focusin', function () { hold(true); });
  room.addEventListener('focusout', function () { hold(false); });
  function next() {
    if (busy || held > 0 || document.hidden) return;
    busy = true;
    var n = (at + 1) % SLIDES.length, s = SLIDES[n], pic = new Image();
    pic.className = 'shot';
    pic.alt = shown.alt;
    pic.width = 2000; pic.height = 1125;
    pic.src = src(s.k);
    (pic.decode ? pic.decode() : Promise.resolve()).catch(function () {}).then(function () {
      room.insertBefore(pic, shown.nextSibling);
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        pic.classList.add('on');
        spot.style.left = s.c[0] + '%';
        spot.style.top = s.c[1] + '%';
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
