// node home/build.mjs — writes home/index.html, the chooser page at
// configurator.univicoustic.com/: the wall configurator at /wall/, the ceiling
// configurator at /ceiling/. Asked for as "a small chooser page would be
// great", when the wall app was to move to /wall (DEPLOY-CEILING.md, 14).
//
// Generated rather than written by hand because the two pictures are drawn:
// one room in one-point perspective, with panels on its back wall in one and
// hexagonal clouds hung from its ceiling in the other. Their corners, the
// floorboards and the clouds are worked out here. No photographs: there are
// none of the wall panels in this repository, and none of the ceiling would
// match a drawing. One file, about 14 KB, with one small script: the hand-off
// below.
//
// THE HAND-OFF TO THE WALL APP, asked for by its side: its sign-up tracking
// reads where a visitor came from, and a visitor who reaches /wall/ through
// this page would otherwise come from HERE, counted as direct. So when this
// page was reached from another site, the Wall card carries that site's host
// as ?uv_ref=, and any query this page was opened with (a campaign's utm_*,
// a ?dl=). CloudFront normally sends a query on / straight to /wall/ (the
// site-root function), so that half is the fallback. Only the host is passed:
// it is all a browser sends another site anyway. The Ceiling card is left
// alone; the ceiling app has no such tracking.
//
// FITTED TO THE SCREEN: "dont have it scroll either horizontally or
// vertically, scale the contents according to the screen". Everything under
// the header (the heading, the two cards, the footer line) is laid out at a
// fixed size, two cards side by side or one above the other, and scaled to the
// space under the header: whichever arrangement comes out larger, side by side
// unless stacking is clearly larger (a phone held upright). Up to 1.6×, so a
// big screen gets a bigger page, not a small one in the middle. The second
// script does it; without it (html without .fit) it is an ordinary page.
//
// Look at it with: node home/preview.mjs (http://localhost:4291/).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.html')
const r = (n) => Math.round(n * 10) / 10

// ---- the room: one-point perspective, 480 × 300 ------------------------------
const B = { x0: 150, x1: 330, y0: 92, y1: 212 } // the back wall
const W = 480, H = 300
function room(p, { ceilingGrid = false } = {}) {
  const lines = []
  // floor boards, converging on the back wall
  for (let i = 1; i < 6; i++) {
    const xb = B.x0 + (i * (B.x1 - B.x0)) / 6, xf = (i * W) / 6
    lines.push(`<line x1="${r(xb)}" y1="${B.y1}" x2="${r(xf)}" y2="${H}" />`)
  }
  let grid = ''
  if (ceilingGrid) {
    const g = []
    for (let i = 1; i < 6; i++) {
      const xb = B.x0 + (i * (B.x1 - B.x0)) / 6, xf = (i * W) / 6
      g.push(`<line x1="${r(xb)}" y1="${B.y0}" x2="${r(xf)}" y2="0" />`)
    }
    // depth lines, closer together as they recede
    for (const y of [26, 50, 68, 81]) {
      const xl = (B.x0 * y) / B.y0, xr = W - (W - B.x1) * y / B.y0
      g.push(`<line x1="${r(xl)}" y1="${y}" x2="${r(xr)}" y2="${y}" />`)
    }
    grid = `<g stroke="#D3DAE3" stroke-width="1">${g.join('')}</g>`
  }
  return `
    <polygon points="0,0 ${W},0 ${B.x1},${B.y0} ${B.x0},${B.y0}" fill="#EDF1F5"/>
    ${grid}
    <polygon points="0,0 ${B.x0},${B.y0} ${B.x0},${B.y1} 0,${H}" fill="#F4F6F9"/>
    <polygon points="${W},0 ${B.x1},${B.y0} ${B.x1},${B.y1} ${W},${H}" fill="#EFF2F6"/>
    <rect x="${B.x0}" y="${B.y0}" width="${B.x1 - B.x0}" height="${B.y1 - B.y0}" fill="#F9FAFC"/>
    <polygon points="0,${H} ${W},${H} ${B.x1},${B.y1} ${B.x0},${B.y1}" fill="#E6EBF0"/>
    <g stroke="#DAE0E7" stroke-width="1">${lines.join('')}</g>
    <g stroke="#D5DBE3" stroke-width="1" fill="none">
      <line x1="0" y1="0" x2="${B.x0}" y2="${B.y0}"/><line x1="${W}" y1="0" x2="${B.x1}" y2="${B.y0}"/>
      <line x1="0" y1="${H}" x2="${B.x0}" y2="${B.y1}"/><line x1="${W}" y1="${H}" x2="${B.x1}" y2="${B.y1}"/>
      <rect x="${B.x0}" y="${B.y0}" width="${B.x1 - B.x0}" height="${B.y1 - B.y0}"/>
    </g>`
}

// a bench and a plant, the same in both rooms
const furniture = `
    <ellipse cx="240" cy="209" rx="62" ry="4" fill="#344256" opacity=".08"/>
    <rect x="186" y="190" width="108" height="8" rx="2.5" fill="#5B6B82"/>
    <rect x="192" y="198" width="4" height="10" rx="1" fill="#46546A"/>
    <rect x="284" y="198" width="4" height="10" rx="1" fill="#46546A"/>
    <ellipse cx="312" cy="210" rx="11" ry="2.5" fill="#344256" opacity=".08"/>
    <path d="M304 196h16l-2 14h-12z" fill="#C9D2DD"/>
    <g fill="#8FB09A"><ellipse cx="306" cy="186" rx="6" ry="11" transform="rotate(-24 306 186)"/>
    <ellipse cx="318" cy="185" rx="6" ry="11" transform="rotate(22 318 185)"/>
    <ellipse cx="312" cy="181" rx="5.5" ry="13"/></g>`

// ---- the wall: acoustic panels on the back wall ------------------------------
const PANEL = [['#344256', '#D65757', '#F08A8A', '#5B6B82'], ['#F08A8A', '#344256', '#8996A9', '#D65757']]
function wallPanels() {
  const out = []
  const w = 36, h = 38, gap = 6, x0 = B.x0 + 9, y0 = 101
  PANEL.forEach((row, j) => row.forEach((fill, i) => {
    const x = x0 + i * (w + gap), y = y0 + j * (h + gap)
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}"/>`)
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#w-emb)"/>`)
  }))
  // a soft shadow under the panels, so they sit proud of the wall
  return `<g filter="url(#w-lift)">${out.join('')}</g>`
}

// ---- the ceiling: hexagonal clouds, hung on wires ----------------------------
const DARK = { '#D65757': '#B84848', '#F08A8A': '#D46F6F', '#344256': '#25324A', '#8996A9': '#6E7C92', '#5B6B82': '#46546A' }
const hex = (cx, cy, rx, ry) => Array.from({ length: 6 }, (_, k) => {
  const a = (Math.PI / 3) * k
  return `${r(cx + rx * Math.cos(a))},${r(cy + ry * Math.sin(a))}`
}).join(' ')
function cloud(cx, cy, rx, fill) {
  const ry = rx * 0.3, t = Math.max(1.8, rx * 0.1), drop = rx * 0.75
  const wx = rx * 0.5
  return `
    <g stroke="#8996A9" stroke-width=".8"><line x1="${r(cx - wx)}" y1="${r(cy - t)}" x2="${r(cx - wx)}" y2="${r(cy - t - drop)}"/>
    <line x1="${r(cx + wx)}" y1="${r(cy - t)}" x2="${r(cx + wx)}" y2="${r(cy - t - drop)}"/></g>
    <polygon points="${hex(cx, cy - t, rx, ry)}" fill="${DARK[fill]}"/>
    <polygon points="${hex(cx, cy, rx, ry)}" fill="${fill}"/>`
}
// back to front: the far ones first, so the near ones cover them
const CLOUDS = [
  [205, 106, 15, '#F08A8A'], [275, 106, 15, '#8996A9'],
  [158, 82, 25, '#344256'], [240, 86, 25, '#D65757'], [322, 82, 25, '#F08A8A'],
  [92, 50, 40, '#D65757'], [388, 50, 40, '#344256'], [240, 40, 34, '#8996A9'],
]

const svg = (id, label, inner, defs = '') => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${defs ? `<defs>${defs}</defs>` : ''}${inner}</svg>`

const wallSvg = svg('w', 'A room with acoustic panels on its back wall',
  `${room()}${wallPanels()}${furniture}`,
  `<pattern id="w-emb" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.6" height="5" fill="#fff" fill-opacity=".16"/></pattern>
   <filter id="w-lift" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#344256" flood-opacity=".18"/></filter>`)
const ceilingSvg = svg('c', 'A room with hexagonal acoustic clouds hanging from its ceiling',
  `${room({ ceilingGrid: true })}${furniture}${CLOUDS.map((c) => cloud(...c)).join('')}`)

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
.cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 36px; }
.tall .cards { grid-template-columns: 1fr; gap: 18px; margin-top: 26px; }
@media (max-width: 720px) { html:not(.fit) .cards { grid-template-columns: 1fr; gap: 18px; margin-top: 28px; } }
.card { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--line); border-radius: 14px;
  background: #fff; color: inherit; text-decoration: none;
  transition: transform .3s ease, box-shadow .3s ease, border-color .3s ease; }
.card:hover, .card:focus-visible { transform: translateY(-6px); border-color: rgba(214, 87, 87, .55);
  box-shadow: 0 22px 44px -22px rgba(52, 66, 86, .38); outline: none; }
.card:focus-visible { box-shadow: 0 0 0 3px rgba(214, 87, 87, .3), 0 22px 44px -22px rgba(52, 66, 86, .38); }
.pic { aspect-ratio: 16 / 10; background: #F8FAFC; overflow: hidden; }
.pic svg { display: block; width: 100%; height: 100%; transition: transform .5s ease; }
.card:hover .pic svg, .card:focus-visible .pic svg { transform: scale(1.03); }
.body { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; padding: 16px 18px 18px; border-top: 1px solid var(--line); }
.body h2 { margin: 0; font-family: Manrope, Inter, sans-serif; font-size: 17px; font-weight: 600; }
.body p { margin: 4px 0 0; font-size: 12.5px; line-height: 1.5; color: var(--txt-2); }
.go { flex-shrink: 0; font-size: 12px; font-weight: 600; color: var(--accent); white-space: nowrap; }
.go i { display: inline-block; font-style: normal; transition: transform .3s ease; }
.card:hover .go, .card:focus-visible .go { color: var(--accent-hover); }
.card:hover .go i, .card:focus-visible .go i { transform: translateX(3px); }
footer { padding: 26px 0 22px; text-align: center; font-size: 11px; color: var(--txt-3); }
@media (prefers-reduced-motion: reduce) { .card, .pic svg, .go i { transition: none; } }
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
  <p class="lead">Acoustic panels for walls and ceilings, designed in 3D, right in your browser.</p>
  <div class="cards">
    <a class="card" href="/wall/" data-choose="wall">
      <div class="pic">${wallSvg}</div>
      <div class="body">
        <div>
          <h2>Wall Configurator</h2>
          <p>Acoustic wall panels: finishes, embossing, colours and sizes, previewed in a room.</p>
        </div>
        <span class="go">Design a wall <i>&rarr;</i></span>
      </div>
    </a>
    <a class="card" href="/ceiling/" data-choose="ceiling">
      <div class="pic">${ceilingSvg}</div>
      <div class="body">
        <div>
          <h2>Ceiling Configurator</h2>
          <p>Clouds, Baffles, Ceiling Tiles, Fly and Pebble, laid out on your ceiling in 3D.</p>
        </div>
        <span class="go">Design a ceiling <i>&rarr;</i></span>
      </div>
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
</body>
</html>
`
fs.writeFileSync(OUT, html.replace(/\n\s*\n/g, '\n'))
console.log('wrote', OUT, html.length, 'bytes')
