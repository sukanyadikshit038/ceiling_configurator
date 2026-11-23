# UniVicoustic Ceiling Configurator

Lay acoustic ceiling products out on a snapped ceiling grid inside a real room,
then export the layout as structured JSON that quantities come from.

On Windows, double-click **`Start Ceiling Configurator.bat`** in the repository
root. It installs dependencies on first run, starts the dev server and opens the
browser once the server actually answers. Or, from a terminal:

```bash
npm install
npm run dev       # http://localhost:5190/ceiling/
npm run verify    # 2093 headless assertions over the domain layer
npm run manifest  # rebuild the asset catalogue by hand — the API also does it on start and on change
npm run build
npm run share     # a public https link to a production build, through a Cloudflare tunnel — see "Sharing a link"
```

The dev server runs under `/ceiling/` on purpose: it mirrors production
(BRIEF §4), so a base-path mistake shows up now rather than as a blank white
page after the first CloudFront deploy.

## Accounts

The app is behind a sign-in. `npm run dev` starts the API and the dev
server together; `npm run dev` on its own still works, but every request to
`/api` will fail and the login form with it.

```
server/passwords.mjs   scrypt, and nothing about hashing written by hand
server/db.mjs          SQLite: users, sessions, drafts, and who is an admin
server/auth.mjs        sign up / in / out, with no HTTP in them
server/drafts.mjs      a ceiling saved to the account — the rules, no HTTP
server/index.mjs       the endpoints, on node:http
```

**No dependencies.** `node:sqlite`, `node:crypto` and `node:http` are all in
Node. SQLite is still marked experimental and says so on every start — that is
the real cost, and it is why every statement lives in `db.mjs`: moving to
better-sqlite3 is a rewrite of that one file.

**Two roles, and the browser does not decide.** `varun.s@united-group.in` is
named in `ADMIN_EMAILS` and is made admin on sign-up — and on every start, so
it works whether that address registered before or after the list named it.
One thing is gated on the role: **Export and Import of saved presets are an
admin's** (below). Saving and using presets is everyone's. It is a GATE ON THE
SCREEN rather than enforcement, because what it guards is in the reader's own
browser storage. Anything gated on data the server holds will be checked on
the server; the copy in `lib/auth.js` only ever decides what is worth
drawing.

**The sign-in wears the same wordmark**, at 22px over the product name, rather
than the name typeset in the app's own font — it is the first thing anybody
sees of the product, so it should be the brand and not an approximation of it.
It picks between the two brand files by exactly the rule the bar uses, and
reads the theme from the store rather than assuming light: the theme is not
persisted, so a reload does arrive at the door on the house theme, but signing
out without reloading does not, and that door would have had an invisible logo
on it.

**Right after signing in, a product screen** comes up over the configurator
(`ui/ProductLanding.jsx`). It holds five cards, one per product: Baffles, Ceiling
Tiles, Clouds, Fly and Pebble, in the product list's order. Each shows a room
view and the product's name and range.
- **A greeting by the time of day** heads it, in place of "What are you
  designing?", as asked: *Good Morning, where would you like to start from
  today?*, or Afternoon, or Evening (`lib/greeting.js`, by the reader's own
  clock).
  - **Morning:** 5 am to noon.
  - **Afternoon:** noon to 5 pm.
  - **Evening:** from 5 pm, and after midnight until 5 am, so nobody is told
    "Good Morning" at 2 am.
  - **It is read again every minute** while the screen is up, so a screen left
    open across noon changes.
- **Three by two**, as asked ("make the cards 3x2 and rectangular"): three
  cards to a row, so the five are a row of three over a row of two, the two
  centred. The cards wrap rather than sit in a grid, which would leave the
  empty place on the right. On a narrow window they go two to a row, and on a
  phone one.
- **Landscape cards.** The picture is 16:9 (it was 4:3), so with the name
  under it a card is about 380 × 280 px in a 1500 px window. The room views
  are 3:2 to 16:9, and the tile's 4:3, so each is cropped to fill. The whole
  screen fits a 1000 px window without scrolling.
- **On hover** (or keyboard focus) a card lifts and its room view fades to the
  product on its own.
- **A click** chooses that product, as Add product would
  (`chooseProduct` → `setProduct`), and the screen goes. The ceiling is left
  as it is.
- **Decided with the user:**
  - it comes up only right after signing in through the form. A reload while
    still signed in goes straight to the configurator;
  - the logo in the top bar opens it again, marking the current product;
  - there is no skip; a product is picked.
- **The account button, top right**, as in the bar, asked for as "landing
  page should have the user icon on the top right too, so that they can
  access their drafts from there". It is the bar's own button and menu (who
  you are, Drafts, Sign out). The menu is portalled over the screen. Drafts
  from here comes back here, not to the ceiling, so the drafts are no way
  round choosing a product. Opening a draft is a way in, though, because a
  draft brings its own product.
- **The configurator loads behind it.** While it is up, the configurator is
  `inert` (no Tab stop, no click) and its keyboard shortcuts stand down.
- **Its pictures** are web-sized copies of the supplied ones; see
  `scripts/build-landing.py` below.

**The product is chosen over the canvas's top-left corner**, under the bill
of materials' totals (`ui/ProductSwitcher.jsx`). It was first asked for "above
the angle cube at top right corner", and then moved, on a screenshot with the
spot ringed: "move the product thing from right to the left at the marked
position". It is 12 px in, like the totals, and 44 px down. The totals are
one row of 24 px tiles 12 px down, and folded away they are one 24 px button
in the same place, so it clears them either way. It has two lines:
- **Current product:** the product being set up, the one whose form the
  sidebar shows.
- **Add product:** a red button (the accent, a step darker while open) that
  opens a list of the other products, each with
  its range under its name (*Clouds · Square · Circle · Hexagon · Triangle*).
  The list hangs from the switcher's left edge, so it opens over the canvas
  and not back over the sidebar. The coming-soon one is greyed out and cannot
  be picked. Picking one goes through `setProduct`: the sidebar changes to
  that product's form, starting blank, and what is already on the ceiling
  stays. Esc, or a press anywhere else, shuts the list.

Decided with the user: it **replaces the sidebar's Product section**, which is
gone; "current" is the one product being set up, not every product on the
ceiling; and the list holds the other products only. While it stood top
right, the view cube and its column moved down 82 px and the selection bar
moved left of it; with it top left, they are all back where they were.

**Product view**, a live view of the set being built, comes out of the
sidebar's edge, 8 px under it. It was asked for on a screenshot with the space
ringed: "can we have a live preview of the model being built here"; then
"increase the size of that thing and attach it to the sidebar"
(`ui/BuildPreview.jsx`, `three/BuildPreviewView.jsx`).
- **Called Product view** on its header and its folded tab, as asked: "call
  the preview sideview modal 'product view'". It was headed *Preview*, which
  is also the name of the top bar's client-facing mode. That mode keeps its
  name. The code still calls the card BuildPreview.
- **A drawer from the sidebar:** flush against its edge and square on that
  side, 320 px across.
- **What it shows:** the set the sidebar is building ("Defaults for new
  sets"), which is what the next click lays down. It's built by the same code
  the ceiling's sets are, so it has the same geometry, finish and rods. It
  changes as each field does: more fins, another colour, a deeper drop. All
  five products. With a Runs X × Y of more than one it shows one and says
  *One of 2 × 3 on a click*.
- **Live from the first answer,** as asked: "as soon as you select a model,
  it appears without color if not selected any color, so it should appear
  live wherever possible". Decided with the user:
  - **A size not chosen yet** is drawn at a typical one, and changes as each
    is chosen, with *Typical size* on the card. For baffles that is the
    type's first answer to each, which the form opens on. A cloud is drawn at
    1200 where its shape comes in it, else its middle size. A Fly is drawn at
    its first size, and a tile block at its usual size and grid.
  - **No colour yet** is a plain light grey, on the product's faces only (its
    rods, rails, grids and fixings, and a Pebble's white edge, keep theirs),
    with *No colour yet* on the card.
  - **Which question is next** shows at the bottom, and the header names the
    product until the set is complete.
  - So a baffle run, a Fly, a Pebble and a tile block show the moment their
    form opens. A cloud shows once its shape is picked; until then the card
    says which question is next. `previewSpec` in `lib/buildPreview.js`.
- **The bottom view to start with,** as asked: "the default view of the live
  preview modal will be the bottom view". It looks straight up from below,
  the view cube's own Bottom (nudged off the pole the same way), so the card
  and the main view show a set the same way round. Each new product starts
  from its own view again.
- **Except baffles, which start at an angle from the front,** as asked:
  "Baffle view should not be from the bottom in product view, that needs to
  be front, because this is print focused. or better make it normal angled
  view". A baffle's print is on its faces, and from straight below a run is
  only the fins' bottom edges. The faces look toward the view cube's Front,
  so the card looks from there, turned 30° toward Right and 20° below level,
  as somebody in the room looks up at a run (`previewDirFor`,
  `PREVIEW_ANGLE`). Clouds, the Fly, the Pebble and tiles keep the bottom
  view, since their finish faces down.
- **Still, and dragged to turn,** as decided with the user. There is no spin,
  no zoom and no pan, so a wheel or a stray drag can't lose the set. It is
  framed by its bounding sphere, so no turn takes any of it out of the card.
  When a change makes the set bigger or smaller, it is framed again from the
  side it was turned to, not snapped back. A drag on it is not a drag on the
  ceiling: nothing is placed, and the ceiling's camera doesn't move.
- **It fades and minimises when not in use,** as asked: "Product View
  should fade out naturally when not in use", then "by fade I mean, it just
  fades and minimizes". In use means:
  - the pointer or keyboard focus in the sidebar, where its questions are;
  - on the card itself, looking or dragging to turn;
  - or the set being built changing, from an answer, a key or a preset.

  Three seconds out of use, it **rests**: it fades as it slides back into the
  sidebar, both over 0.7 s, and leaves its **Product view** tab on the edge.
  It's the fold, done for you, and it isn't remembered. Going back to the
  sidebar, any change to the set, or a click on the tab brings it out again
  (0.3 s). The pointer crossing the tab doesn't, since the tab sits on the
  edge between sidebar and ceiling. Resting, it draws no frames.
  - **A fold by hand** is remembered, as before, and stays folded however
    the sidebar is used, until its tab is clicked.
  - `IDLE_MS`, `FADE_MS` in `ui/BuildPreview.jsx`.
- **Always there, folding sideways:** asked for as "when it collapses, it
  should collapse horizontally towards the sidebar instead of vertically".
  The chevron slides it back into the sidebar, clipped at its edge so it
  goes in rather than over it. A slim **Product view** tab is left on the
  edge where it went in, and clicking it pulls the card out again. Nothing is
  drawn while it's in. Folded or open is remembered per viewer, like the
  BOM's. It goes into the sidebar in Preview and while the editor is open,
  tab and all, as the product card goes.
- **Its height:** its view is 300 px tall where there is room, less on a
  short window (never under 140 px), so it stops short of the BOM lines at
  the bottom of the same edge.

**The account is one button in the top bar** — a 32px circle with the initial
of the address, tinted and ringed when that account is an admin, opening a menu
with the address in full, the role in words, and Sign out. It was the address
spelled out with a badge and a Sign out beside it, which read well and cost
about 260px of a bar that wanted 1506px and scrolled sideways at every width up
to 1500. The address is still in the button's `title`, because an initial is not
an identity and "am I signed in as the right person" is the whole reason anybody
looks. The admin tint stays on the button rather than moving into the menu:
something is gated on the role now, so which account you are on changes what
the left panel offers, and that should not need a click to find out.

The menu is portalled to `document.body` at fixed coordinates, for the reason
`Select` documents: the header is `overflow-x-auto`, which makes it a scroll
container on both axes, so a menu positioned inside it is cut off at the bar's
edge. It hangs off the BAR rather than off the button — a 32px button in a 56px
header leaves its own bottom six pixels short.

**Drafts: a ceiling saved to the account, to open again later** (asked for
as "people can save design, and then apply it again… the drafts button will be
under the same container when you click your profile").
- **Save draft** is a button in the top bar, just before Copy link. It was
  an item in that menu until "save draft button to be in top bar". A press
  opens a small box under it to name the draft, and Save saves it. A name is
  offered: what is on it and the day, like *Clouds, 27 Oct*, numbered if one
  is already called that. It is off while the ceiling is empty, and the bar
  says when it is saved. If a save fails, the box stays open with the reason
  and the name, to try again. Escape, Cancel, the button again or a press
  elsewhere closes it, but not while a save is going.
- **Drafts**, in that menu above Sign out, opens the drafts screen. It is the product screen's shell
  (`ui/DraftsScreen.jsx`, put up by `ProductLanding` when `landing` is
  `'drafts'`): the same lockup, cards three to a row, lifting on hover. Each
  card is the draft's picture from straight below, then its name, what is on
  it (products, sets, ceiling size in mm) and when it was saved. Rename and
  Delete show on hover; Delete asks first. Back, or Escape, leaves it,
  back to wherever it was opened from: the ceiling (*Back to the ceiling*),
  or the product screen (*Back to the products*) when its account menu opened
  it. It has the account button top right too, beside Back. With that menu
  open, Escape shuts the menu only.
- **Opening one replaces the whole ceiling**: room, zone, obstructions and
  every set, with the product and background it was saved with. It asks first
  when the ceiling on screen is not saved. One Ctrl+Z puts that ceiling back.
- **Decided with the user:**
  - on the server, per account, so a draft follows its owner to any machine
    and survives clearing the browser;
  - saved from one place only, no shortcut: the profile menu at first, the
    top bar since it was asked for there;
  - every save is a new draft. Opening one and saving again keeps both;
  - opening replaces everything, rather than dropping the sets into the
    current room the way a saved layout does.
- **How:**
  - A draft is what `toJSON()` writes, which is what a share link and the
    saved session already carry, plus the brush and background the session
    keeps. The server checks its shape and no more; opening it goes through
    `fromJSON`, which already says what it cannot read.
  - **The picture** is the preset carousel's kind: the sets alone, shot from
    below through the live renderer by `PresetShooter`. `shootOnce` puts the
    job ahead of the carousel's queue, at 640 px, so a card has twice its
    size. It is taken at once and again 0.7 s later, so a save takes about a
    second. If no picture can be taken, the draft saves without one.
  - **"Not saved" is measured, not guessed.** The server keeps a SHA-256 of
    each draft's document; the browser hashes its own `toJSON()` the same way.
    A ceiling that is exactly a draft is recognised as one after a reload, or
    on another computer.
- **The API**, signed in or 401, and only ever the account's own drafts: one
  saved by somebody else is "no such draft", like one that never existed.
  ```
  GET    /api/drafts              the list, newest first — no documents, no pictures
  POST   /api/drafts              { name, doc, brush, background, thumb }
  GET    /api/drafts/:id          one, with its document
  GET    /api/drafts/:id/thumb    its picture, a JPEG, cached privately for good
  PATCH  /api/drafts/:id          { name }
  DELETE /api/drafts/:id
  ```
  Limits: 200 drafts an account, a 2 MB document, a 600 KB picture, an
  80-character name. A save may send about 3 MB; every other route keeps the
  4 KB ceiling a sign-in needs. Too big is answered 413 before the connection
  is dropped. Dropped first, as it was, the dev proxy saw a dead socket and
  answered 503, "the API is not running".

**`npm run dev` starts both halves** — the API and the dev server, via
`scripts/dev-all.mjs`, with Ctrl+C stopping the pair. `npm run dev:web` is Vite
alone if you want it. This used to be the other way round, with the pair behind
`dev:all`, and the failure that produced was poor: the app came up with a
sign-in that could not work, and the only clue was `AggregateError
[ECONNREFUSED]` in the terminal naming neither the cause nor the cure. The
default command now starts the default thing, and a refused API gets one line
saying which port and which command, plus a JSON 503 the sign-in form can show.

**Both ports are defined once, in `server/ports.mjs`** — `API_PORT` (5180) and
`WEB_PORT` (5190) — and the API, the Vite server and the proxy all read that
file rather than the environment. The generic `PORT` is deliberately NOT read:
it is the name hosting platforms, task runners and other projects all write to,
and it outlives whoever typed it. Set `API_PORT` to move the API; deployment
does the same. `dev-all` refuses to start if the two numbers collide, rather
than letting whichever binds first win.

**The database is `server/data/univ.db`**, which is what the API opens when
`DB_FILE` is unset. Worth knowing because the accounts have to be in the file
the default command opens — a second database under another name is a login
that works one day and says "wrong password" the next.

**The session is an httpOnly cookie over a row in the database**, not a signed
token — so signing out ends the session rather than asking the holder to stop
using something still valid. `lib/auth.js` holds no token and reads no cookie;
it keeps a copy of what the server last said.

**Same origin or the cookie does nothing.** Vite proxies `/api` to the API in
development, and CloudFront does it in production. A browser on one port
talking to an API on another is cross-site, and would neither store nor send
the cookie.

**Passwords go through scrypt** — a key derivation function, deliberately slow
and memory-hungry — with the parameters stored alongside each hash so they can
be raised later without invalidating anything. A wrong password and an unknown
address give the same answer and take the same time, so the form is not a way
to find out who has an account.

`server/data/` is gitignored: it is real data, and it is generated on first run.

## Assets are not in this repository

A fresh clone will start but render nothing: **the supplied product assets are
deliberately not committed.** They are UniVicoustic's property rather than
code, they come to about 1.1 GB, and git would carry every byte of them
forever — a 91 MB FBX cannot be taken back out of a history once it is pushed.

Copy them in alongside the checkout, in this layout — under `assets/` at the
top of the repository, NOT inside `app/`:

```
Cloud Series/                    the printed designs, CL-01/03/04/05
assets/models/Cloud/             cloud panels, by shape and size
assets/models/Fly/               Fly 4 and Fly 8
assets/models/baffles/           Blade
assets/models/ceiling_tiles/     tile ranges
assets/models/pebble/            the Pebble
assets/textures/baffles/         PET, Colour Core, ombré
assets/textures/ceiling-tiles/
assets/textures/clouds/
assets/textures/fly/
assets/textures/pebble/          statement_solution/, the Statement Solution
                                 collections as supplied; statement/ is built from it
assets/landing_selectors/        the product screen's pictures, a room view
                                 and a close-up per product
assets/fixed_presets/            the sources the Fly and Pebble designs are built
                                 from: models/FLY and models/Pebble (each model's
                                 lighter copy in simplified/), and
                                 textures_for_models/ as supplied. Read only by
                                 the build scripts (presetSourceDir in
                                 scripts/fly-parts.mjs); the app loads the
                                 finished models in models/pebble/simplified/
assets/helper/                   was where those came; moved to fixed_presets/
                                 on 19 November, and may be deleted
```

**The fixed presets' sources** moved from `assets/helper/` to
`assets/fixed_presets/` ("i have moved those folders into fixed_presets folder
i made in assets, please change the path in the code"). Every build and probe
script finds them through one function, `presetSourceDir(assetDir, 'FLY' |
'Pebble')` in `scripts/fly-parts.mjs`. The original FBX models are no longer in
either folder, only their lighter `simplified/` copies. That is enough for
`build-pebble-helper.mjs`, which makes the models the app loads, but
`build-helper-fly.mjs`, which lightens an original, needs the FBX put back
first. The older entries below that say `assets/helper/…` mean
`assets/fixed_presets/…` now.

**The product screen's pictures** (`python scripts/build-landing.py`). The
supplied ones are 381 MB between eleven files (the Pebble's close-up alone is
128 MB). This writes WebP copies at 960 px into
`assets/landing_selectors/web/<product>/room.webp` and `focused.webp`: about
650 KB in all.
- **The close-ups** keep their transparency, and are trimmed to the product so
  each sits centred on its card.
- **Baffle's card** uses focused-1, the long run.
- **The supplied files** are only read. Delete `web/` to start again, and pass
  `--force` to rewrite everything.

**The tile range viewer's pictures** (`python scripts/build-tile-previews.py`).
The viewer behind the Range field's View in detail shows every tile face at
once, and the supplied faces are 2–14 MB each, close to 400 MB in all. This
writes a WebP copy of each at 320 px on its shorter side into
`assets/previews/ceiling-tiles/`, at the face's own path under
`textures/ceiling-tiles/`: 116 faces, about 1.2 MB in all.
- **The list of faces** comes from the two manifests the app reads
  (`wood-classic/manifest.json` and `patterns.json`), so run it after
  `npm run manifest` when new artwork arrives.
- **A face without a copy** still shows, from the sidebar's 96 px thumbnail,
  which is slower and softer.
- **The supplied files** are only read. Delete `previews/` to start again, and
  pass `--force` to rewrite everything.

**The Cloud Series viewer's pictures** (`python scripts/build-cloud-series.py
--thumbs-only`). The viewer behind a cloud's View in detail shows each design
in each colourway at about 220 px. The renders can't stand in: their artwork
is smeared past the panel's edge on purpose, so a mesh never filters white
onto it, and the outline is lost. So the pass that writes the 128 px
thumbnails, from the artwork before that bleed, also writes a 480 px copy of
each into `assets/textures/clouds/cloud-series/previews/`: 64 in all, about
2.1 MB.
- **The manifest** gains `preview` and `previewBytes` on each panel, and
  `previewPx`. Nothing else in it changes, and neither do the render JPEGs.
- **A panel without a preview** still shows, from its thumbnail, softer.
- **When the assets move to a bucket,** `previews/` goes with the rest of
  the folder.

**The Pebble's Statement Solution** (`python scripts/build-pebble-statement.py`).
The supplied "Statement Solution (Fly & Pebble Series)", renamed
`assets/textures/pebble/statement_solution/`, is 14
collections, 70 images, 284 MB. This writes web copies into
`assets/textures/pebble/statement/`, 41 MB in all, plus thumbnails and a
manifest the API serves as `/api/catalog/pebble-statement`:
- **Prints** (the square files, a print's cuts _A to _D) at 1024 px.
- **Fabrics** (the 1200 × 2800 mm sheets) turned a quarter, so the 2.8 m side
  runs along x as the textile sheets do, at 1536 px across the 1.2 m side.
- **One texture per code.** A fabric several collections share is built once,
  from its largest copy. Sunwashed's "Straw_TP-NE-14" is a different, yellow
  shade of TP-NE-14, so it is a texture of its own (`TP-NE-14_Straw`).
- **Three folder names are shown corrected:** Botanical Rhythm, Circular
  Rhythm and Garnet Check (supplied as "Rythmn" and "Granet"). The folders
  keep their names.
- **A fifteenth folder, `Flower`,** holds the two fabrics of the Flower
  presets, TP-BL-01 and TP-BL-03. They came on their own, in
  `assets/helper/textures_for_models`, and were copied here so they build as
  every other texture does.
- **A sixteenth, `Olive Stripe`,** holds the Olive Stripe preset's two:
  FB1_Green_6 and the SR-NC-03 print, cut B.
  - **WebP, as asked:** "Convert the textures into webp first". The user
    chose to convert the files in `assets/helper/textures_for_models`, keep
    the `.jpg` originals beside them, and build from the WebP. What the app
    downloads stays `.jpg`, like every other texture. Converted at quality
    80:
    - SR-NC-03_B went from 4.53 MB to 0.48 MB;
    - FB1_Green_6 went from 1.90 MB to 4.04 MB. Its JPEG was saved at very
      low quality, so WebP cannot be smaller without losing detail.
  - **FB1_Green_6 is back to its JPEG,** as asked after: "use jpg … i have
    deleted the webp for it". The collection holds `FB1_Green_6.jpg` and
    `SR-NC-03_B.webp`, and FB1_Green_6 is built from the JPEG (#a4a272).
    The print stays WebP.
  - **The build reads `.webp` now.** Of two copies of one texture it keeps
    the bigger. At the same size it keeps the original over a WebP made from
    it. SR-NC-03_B is the very file Woodland's is, so it is still built from
    Woodland's `.jpg`, and every texture built before came out byte for byte
    the same.
- **A seventeenth, `Sea Mist`,** holds the Sea Mist preset's two sheets, as
  the JPEGs they came as ("use the jpg files only"): TP-GR-03 and
  WP-NC-03 Panel B (`WP-NC-03-PanelB`).
- **An eighteenth, `Sage Mosaic`,** holds the Sage Mosaic preset's four, as
  they came in the helper folder.
  - **FB1_Grey_1** (#dadada) is new.
  - **FB-PT-58, FB-GR-08 and TP-GR-03** are the very files already built,
    so each is still built from the same pixels. TP-GR-03's copy here now
    sorts first, so it is the one named as its source.
- **A nineteenth, `Evergreen`,** holds the Evergreen preset's two, as they
  came in the helper folder.
  - **FB3_Green_4** (#426e5f, a dark green) is new.
  - **TP-GR-03** is the very file Sea Mist and Sage Mosaic wear (all three
    copies are byte for byte the same). Evergreen's copy now sorts first, so
    it is the one named as its source.
- **A twentieth, `Navy Zigzag`,** holds the Navy Zigzag preset's two: the
  FB-PT-43 zigzag's cut B and FB2_Blue_2, the very files Deep Current is
  built from. So nothing new is built, and both stay whole: Deep Current
  wears them too.
- **A twenty-first, `Blue Streak`,** holds the Blue Streak preset's three:
  FB5_Blue_2 (#32516e, a navy sheet) is new, and cropped to what its wings
  use (56%, 361 KB). SR-NC-04_B and FB-BL-17 are Dusk Grain's very files,
  so they stay whole.
- **A twenty-second, `Toffee Stripe`,** holds the Toffee Stripe preset's two:
  SR-NC-05 (a 1200 × 2800 mm sheet of brown, grey and white stripes) is new,
  and cropped to what its two wings use (12%, 96 KB). FB-BR-06 is Aged
  Ink's very file, so it stays whole.
- **A twenty-third, `Russet Check`,** holds the Russet Check preset's two.
  WP-RD-01 is the whole 1200 × 2800 mm sheet of the red-brown check, new, and
  built as a fabric of its own beside Woven Check's four square printed cuts
  (WP-RD-01_A to _D). It is cropped to what its wings use (49%, 553 KB).
  TP-GY-03 is Woven Check's very file, so it stays whole.
- **A twenty-fourth, `Rust Blush`,** holds the Rust Blush preset's two, both
  new: FB5_Rust_1 (a deep rust, #86331a) and FB-PT-61 (a dusty pink-beige,
  #9f7b6c). Each is cropped to what its wings use (51% and 52%).
- **A twenty-fifth, `Sea Glass`,** holds the Sea Glass preset's three:
  FB3_Green_3 (a dark green, #587e71) is new and cropped (43%). TP-GR-03 and
  the WP-NC-03 Panel B are Sea Mist's very files; their crops grew to take in
  the new pebbles.
- **A twenty-sixth, `Ash Fade`,** holds the Ash Fade preset's two: AB-NC-12
  cut B and FB3_Grey_2, Soft Slate's very files. Nothing new is built, and
  both stay whole.
- **A twenty-seventh, `Steel Bloom`,** holds the Steel Bloom preset's two:
  SR-NC-04 cut B and FB-BL-17, Dusk Grain's very files. Nothing new is built.
- **The build still makes 76 textures, 37 of them fabrics.**
- **Measure works for every product** ("we have to put distance thing
  between models for every product type not just baffles"). The Measure button
  is in the top bar whatever the Product. Select any set and the clear,
  edge-to-edge distance to each neighbour within 3 m is drawn.
  - Each set is measured by its own real size (a cloud's, a Fly's or a
    Pebble's plan from its model), turned the way it is turned. A cloud on the
    diagonal is measured from the box it turns into.
  - Anything that hangs measures to anything else that hangs, whatever the
    product: a cloud to the Pebble beside it. Tile blocks measure only to tile
    blocks.
  - `lib/measure.js` (`MEASURE_PRODUCTS`, `MEASURED_KINDS`).
- **Auto align** ("when we have selected multiple models and click on auto
  align, they align in a line, like one of the edges would be on the same
  line"). Select two or more sets (Shift-click, or drag a box) and the
  floating selection bar offers **Auto align**.
  - It puts one edge of every selected set on one line. Sets spread across
    are a row and get their back edges, middles or front edges lined up.
    Sets spread front to back are a column and get their left edges, centres
    or right edges lined up. It picks whichever moves them least, onto the
    line where most of them already are. A note under the bar says which.
  - The selection's editor (the pencil) has a **Line up** panel: Auto align,
    plus the six edges by name. These work like a drawing program's Align:
    Left puts every left edge on the leftmost, and Centre puts every centre
    on the middle of the selection.
  - Only the line moves; nothing is spread out along it. A line that would
    put one set on another, an obstruction or off the ceiling is refused, and
    the note says why (Auto align tries its next-best line first). One undo
    step.
  - `lib/align.js`, `alignSelected()` in the store.
- **Clean up** ("please add a cleanup button , on clicking which , the models
  on the ceiling auto aligns in a good way"), in the top bar beside Clear all.
  One click lines every set up in neat rows and columns, with the same gap
  between every two and the whole arrangement centred on the ceiling.
  - Sets that are already roughly a grid (a messy 3 × 3, a row of four) keep
    that grid, straightened. Scattered sets are dealt into the grid that
    spaces them most evenly both ways, each keeping its rough place: the one
    at the back on the left stays at the back on the left.
  - A group moves as one. Tiles stay where they are laid. Anything that would
    land on a tile or an obstruction is nudged clear in 100 mm steps.
  - One undo step. The bar says what it did ("Cleaned up 7 sets into 2 rows ·
    1120 mm apart · rows 1220 mm apart"), "Already tidy", or why nothing moved.
  - `lib/cleanup.js` (pure, tested with numbers), `cleanUp()` in the store.
- **Suspension height has a slider in the editor** ("in the edit mode , can
  u add a slider for suspension height"). A placed Pebble, Fly or baffle set's
  editor shows the height as a slider over the box, the way the cloud's always
  was: drag it and the set rises or falls in front of you, or type an exact
  number in the box. One drag is one undo step. The sidebar keeps the box
  alone. (`HeightStepper` in `ui/bits.jsx`.)
- **One pebble or wing can be turned on its own** ("can we make the pebble's
  and fly's set's individual pebble and fly rotatable - both horizontally and
  vertically"), then in more than one direction with handles like Fusion's
  Move/Copy ("for the tilting functionality, can u use fusion as a reference").
  Three angles: **Tilt X** tips it front to back, **Tilt Z** side to side
  (each ±45°), and **Spin** turns it about where it hangs (0–359°).
  - **On the ceiling: double-click a pebble or wing.** Fusion's handles come
    up on it: a short arc for each angle in its colour (Tilt X red, Tilt Z
    blue, Spin green) with a round handle in the middle, on the side facing
    the camera, always the same size on screen. Drag a handle (or anywhere on
    its arc) round: the piece turns about that axis. While dragging, the
    whole circle shows faintly, the angle swept is filled in, and a box by the
    handle says the angle. Whole degrees; **Shift snaps to 15°**. One drag is
    one undo step, and the camera stays put.
  - **It may not end up inside anything** ("when it hits a position where its
    touching another model or hardware, it shows red but the user can still
    rotate it, only if he drops it in a red state, it goes back"). While a
    handle is dragged, the piece glows **red** whenever it touches anything:
    a rail, a rod, another piece, another piece's fitting, or another set.
    The angle box then says "touching — let go and it goes back".
    - The drag goes on. Let go red and the piece is back where the drag
      began, with no undo step left behind. Back out of the red before
      letting go and it is kept.
    - It is **swept**: tipped on right through a rail, the piece stays red
      on the far side.
    - **Typed angles are not tested.**
    - `lib/turnClash.js` does the test; `three/turnClash.js` gathers what is
      near the piece when the handle is pressed.
  - **The same angles as boxes** in a small panel under the selection bar,
    each with its handle's colour, with **Done**. **Escape** or Done takes the
    handles off and leaves the set selected; any other selection, the editor,
    Preview or an undo takes them off too. The set's distance labels and the
    edit chip step aside while they are up.
  - **In the editor** (the pencil): click a piece on the plan for the same
    three boxes, or **Turn with handles on the ceiling** to close the editor
    and put the handles on it.
  - "Back to level" puts one piece back; "All … back to level" every piece.
  - Works on a plain Pebble, a plain Fly 4/8, and every Fly design. A preset's
    pieces can be turned too, but still not recoloured.
  - Kept on the set as `pieceTurns` (`lib/pieceTurns.js`), saved with the
    design: `{ spin, tilt, roll }`, one Euler 'YXZ' turn. A turn saved before
    Tilt Z existed has no `roll` and looks exactly as it did. The editor's plan
    draws each piece as turned, the paint tool finds it where it is turned to,
    and the DXF outlines it turned.
  - **Its hardware turns with it** ("have the hardware move with it? the
    round thing"). The 125 mm round plate and the stack of parts above it, up
    to the rail, tip with the piece. The piece now turns about the **top of
    that stack, where it meets the rail**, so the stack stays on the rail and
    the piece swings under it. The rail, the rods and the other pieces don't
    move. The fittings are found once, when a model loads (`lib/fittings.js`).
  - Drawn by re-hanging each piece's meshes, and its fitting, on a pivot at
    that joint (`three/pieceTurns.js`); a piece with no fitting turns about its
    own top centre. The handles are `three/TurnHandles.jsx`. A level set draws
    exactly as before.
- **Every product's finish Series is a dropdown** ("when we are selecting
  finishes series, have it dropdown instead of buttons"). The Fly's and the
  Pebble's were rows of buttons; they now use the same dropdown as the
  baffles', clouds' and tiles' (`Select`), with "Choose a series…" until one
  is chosen.
- **The Fly designs' textures are cropped** to the part their wings use.
  Asked for: "only 50 percent of the texture is applied. so will only 500kb
  be used and the other will be scrapped off", then "yes do it".
  - **Before,** the whole web copy was downloaded and held on the graphics
    card, however little the wings showed: the whale panel 8%, and about
    28 MB of memory for each sheet.
  - **What is kept.** `scripts/statement-crops.mjs` maps every wing through
    the app's own placement rule (`pebbleWingFit` in `lib/pebble.js`, the
    one the ceiling draws with). It takes the rectangle round a texture's
    wings, plus 40 mm, and the build saves only that. The manifest records
    the `crop` and the whole size (`fullPx`), and the app carries each
    wing's placement into the crop (`cropFit`). Run alone, the script prints
    what it would keep.
  - **The result:**

    | Texture | Kept | Download |
    |---|---|---|
    | TP-BL-03 | 59% | 798 → 473 KB |
    | TP-BL-01 | 59% | 720 → 420 KB |
    | FB1_Green_6 | 44% | 991 → 437 KB |
    | TP-GR-03 | 59% | 673 → 403 KB |
    | WP-NC-03 Panel B | 18% | 289 → 34 KB |
    | FB1_Grey_1 | 54% | 891 KB kept |
    | FB3_Green_4 | 57% | 929 KB kept |

    For the first five, that is 3.5 MB down to about 1.8 MB, with memory
    down in proportion. TP-GR-03 was 53% until Sage Mosaic came to wear it
    too; a crop takes in every design that wears the texture. Evergreen
    wears it as well now, and it is still 59%.
  - **Only what the designs alone wear.** SR-NC-03_B is also Woodland's, and
    a texture any Pebble or Fly preset wears is left whole. The thumbnail
    and the swatch colour are always the whole sheet's.
  - **Why not more.** The spread fabrics keep about half, because each wing
    takes its own piece of cloth and the pieces lie along the whole sheet.
    Letting wings share cloth would cut it further, but changes the look.
  - **Kept honest.** A cropped texture is clamped at its edge, never
    repeated. It is fetched with its size in the address (`?v=`), so a
    cache cannot hand back the other copy. `--whole` builds every texture
    whole.
  - **Checked:** rendered unlit from one camera, whole and then cropped,
    the four designs differ by no pixel over 12 grey levels (mean 0.03 to
    0.07). verify holds every wing inside its texture's crop as the app
    places it now, so a crop left stale by a changed preset fails.
- **The supplied folder** is only read. Run it again when artwork changes.

**Lightened copies.** Two models are too heavy to load as supplied, and each
has a build that writes a lighter `.glb` into a `simplified/` folder beside it.
Neither build ever writes to the supplied file, and deleting the folder puts
things back as they were.

- `node scripts/build-fly.mjs` does this for the Fly models.
  - **Isolate on a Fly** opens straight away, with no "Isolate what?": a Fly
    has no parts to choose between. It shows the Fly alone on a plain
    backdrop, at its drop with its rods, in its cloth, with its own fields
    beside it (`FlyFocusView`). No Isolate view draws a slab; see ISSUES,
    "Isolate: no slab". It is framed by the Fly's plan diagonal, so a splayed wing
    does not run off the edge. The ceiling and the view draw it with the same
    hooks (`three/useFlyModel.js`).
  - **The cloth on the wings is at true scale**, the same as a baffle or cloud
    in the same fabric (`wingCrop` in `lib/fly.js`). It is measured when a
    model loads, off the wings' own unwrap, which comes with the model and is
    kept as it is.
    - **Scale:** that unwrap draws a wing at about 1.77 m to one unit of UV, so
      one unit takes 1.77 m of the sheet each way.
    - **The seam:** 1.77 m is more than the sheet's 1.2 m side, so across that
      side the sheet repeats once. The seam is put where it cuts the least
      wing. For both models that is the gap between a wing's two faces, so
      only the 5–10 mm edge strips cross it.
- `node scripts/build-pebble.mjs` does it for the Pebble. It takes about 20
  minutes, almost all of it on two rails.
  - **Panels untouched.** The eight pebble panels keep every triangle and UV.
    The one thing done to them: each board's 5 mm edge band is split off into
    a mesh of its own, so the app can paint it white. Split, not changed:
    every triangle lands in exactly one of the two.
  - **One file per Pebble.** If two files in the folder are the same Pebble
    (`Pebble.fbx` dropped in beside `Pebble 3D Model.fbx`), only the newer is
    built, and the catalogue lists only the newer. It reads the newer file's
    simplified copy when that copy is at least as new as the file.
  - **Hardware simplified.** Rails, rods and fittings are simplified so that
    no surface moves more than **0.1 mm**. That is measured both ways, from
    the original to the copy and from the copy back to the original, and
    measured again on the file it writes.
  - **The result** (for `Pebble.fbx`): 3,884,326 triangles become 511,188, and the 81 MB FBX
    becomes a 17.1 MB GLB.
  - **Refuses rather than guesses.** If any part fails a check, it writes
    nothing.
- `node scripts/build-pebble-helper.mjs [name]` makes six of the helper Fly
  folder's models Pebble models, for their presets: the **Flower**, the
  **2 Formation**, the **3 Formation**, **Random** (from "Direct Mount with
  Extensions"), **Large Round** and **Small Round** (from the `Spiral`
  folder, beside Ceiling Applications), **Flow Wave - Full** and **Flow Wave
  - Half** (from the `chandelier` folder), and **2 Ring Rounded** and **2
  Ring - Small Rounded** (from the `bended` folder, their light copies
  `--quick` ones), the **2 Module Chandelier** (`chandelier`, a `--quick`
  copy too), the **Sunflower** (`bended`, `--quick`), and the helper
  **Pebble** folder's **Way Flow - Full**.
  - **The Pebble folder's files are drawn Y-up already** (Way Flow - Full is
    3,767 × 180 × 762 mm), so they take `up: '+y'`: no turn. Turned either
    Z way, the build refused it as upside down. Run `build-helper-fly.mjs` on them first; this
  reads what that wrote. (It was `build-pebble-flower.mjs` while there was
  one.)
  - **Nothing is simplified again.** It writes into
    `assets/models/pebble/simplified/`, the felt exactly as it came:
    - `Flower.glb`: 73 parts, 35,180 triangles, 1.2 MB, 30 felt parts;
    - `2 Formation.glb`: 114 parts, 54,996 triangles, 1.8 MB, 48 felt parts
      (eight wings), 2,226 mm square and 96 mm deep;
    - `3 Formation.glb`: 171 parts, 85,399 triangles, 2.8 MB, 72 felt parts
      (twelve wings), 2,270 mm square and 100 mm deep;
    - `Random.glb`: 491 parts, 227,413 triangles, 7.6 MB, 192 felt parts
      (thirty-two wings), 2,932 × 2,971 mm and 213 mm deep;
    - `Large Round.glb`: 441 parts, 108,093 triangles, 4.4 MB (a `--quick` build
      since; it was 798,846 and 26.7 MB from the careful one), 108 felt
      parts (eighteen wings), 3,489 × 3,457 mm and 709 mm deep. Its wings
      hang off a spiral rail, each lower than the last; the rail hangs from
      ten fixings, so it is drawn on ten 2 mm wires;
    - `Small Round.glb`: 334 parts, 369,891 triangles, 12.8 MB, 84 felt
      parts (fourteen wings), 2,549 × 2,571 mm and 744 mm deep, on a spiral
      rail in two halves hung from seven fixings;
    - `Flow Wave - Full.glb`: 129 parts, 104,018 triangles, 3.6 MB, 36 felt
      parts (six wings) along a wave-shaped rail, hung from two fixings. The
      loader squares it along the rail: 3,049 × 764 mm, 311 mm deep;
    - `Flow Wave - Half.glb`: 150 parts, 121,602 triangles, 4.3 MB, the same
      six wings with the rail in two pieces of three, hung from four
      fixings: 3,352 × 1,007 mm;
    - `2 Ring Rounded.glb`: 387 parts, 88,184 triangles, 3.6 MB, 84 felt
      parts (fourteen wings) alternating between an inner and an outer ring
      rail, hung from ten fixings: 2,638 × 2,660 mm, 363 mm deep;
    - `2 Ring - Small Rounded.glb`: 351 parts, 79,629 triangles, 3.3 MB, 72
      felt parts (twelve wings) on two ring rails, hung from ten fixings:
      2,643 mm square;
    - `Way Flow - Full.glb`: 143 parts, 226,369 triangles, 6.6 MB, eight
      pebbles (14 felt parts) along a wave-shaped channel, hung from eight
      fixings: squared along it to 3,308 × 771 mm, 132 mm deep;
    - `2 Module Chandelier.glb`: 392 parts, 96,892 triangles, 4.0 MB,
      sixteen wings (96 felt parts) in four fours, eight outer and eight
      inner, on sixteen wires: 2,490 mm square, 429 mm deep;
    - `Sunflower.glb`: 359 parts, 84,490 triangles, 3.4 MB, fourteen wings
      (84 felt parts), seven in a star overlapping at the middle inside a
      ring of seven, on eight wires: 2,667 × 2,692 mm, 439 mm deep.
  - **Stood up.** The Fly files are Z-up; it turns each a quarter about x so
    its fittings are on top, as the Pebble's are. Nothing is mirrored.
    Random is drawn the other way up: its 50 mm ceiling plates are at the
    foot of z, with its wings hung above them on extensions. So it is turned
    the other way (`up: '-z'`). Turned the usual way, the build refused it
    as upside down.
  - **Tagged as the Pebble's build is:** felt parts are `pebblePanel`, never
    `pebbleEdge`, because a wing has no white board between its faces.
  - **Not squared.** The loader turns the Pebble square by its 2,093 mm
    rails. The Flower has no rail, so it is left as drawn: only a part
    1 m long counts (`PEBBLE_RAIL_MIN_MM`). And only a straight one: Large
    Round's spiral rail is 2.9 m across but round, so it is no line to
    square to. A rail must spread at least four times as far along as across
    (`PEBBLE_RAIL_STRETCH`); before that rule, Large Round was turned by
    whatever angle the round rail happened to give.
  - **Refuses** if felt is lost, if the turn did anything but swap y and z,
    or if the fittings end up below the felt.
  - **The catalogue lists it** because it now reads a Pebble build that has
    no supplied file of its own (`buildOnlyPebbles` in `build-manifest.mjs`),
    after the supplied ones, so the Pebble stays first.
- `node --max-old-space-size=8192 scripts/build-helper-fly.mjs [name]` does it
  for the seven Fly models handed over in `assets/helper/models/FLY`: the
  three Module Sets (FLY 2, 4, 8), the Direct Surface Mounting formations (2
  Formation, 3 Formation, Flower) and Random (Direct Mount with Extensions).
  Pass part of a name to build only that one. It takes about 26 minutes for
  all seven, 11 of them on Random. Large Round, in the `Spiral` folder, was
  added later and takes about 31 minutes on its own.
  - **`--quick`** is for when speed matters more than exactness ("we want it
    quick ... we dont want it exactly identical"). About 20–40 seconds for a
    170 MB file, against 15–20 minutes.
    - Each hardware part gets one pass of the simplifier, asked for 1 mm, or
      a tenth of the part's size if that is less.
    - Nothing is measured and nothing is hollowed. The felt is as it came.
    - **Welded on position alone,** so a thread's sharp crests are not seams
      the simplifier must keep. The normals are rebuilt afterwards, with a
      hard edge wherever faces meet at more than 30°.
    - A part its open edges hold back (more than half kept) goes again with
      them free.
    - **Measured once, on 2 Ring Rounded:** the big rail moved up to 2.3 mm,
      a ring segment 2.0 mm, a rod 1.7 mm, a screw 0.9 mm. So it is about
      1–2 mm, not a guarantee.
    - The collapse check is wider (50%), because a 6 mm threaded stud loses
      a third of its area at this size without collapsing.
  - **`--pebble`** builds the helper **Pebble** folder's models
    (`assets/helper/models/Pebble`) instead, by the same rules. Asked for:
    "hollow the wavy flow-half in pebble". Its felt panels are the size of a
    wing, and its bended channels are longer than any wing, so they are
    hardware.
  - **A part too big for one core is simplified on many**
    (`simplify-parallel.mjs`). Asked for: "can u use more cores". Large
    Round's spiral rail is one part of 2.56 M triangles, and measuring it
    kept the build on one core for half an hour.
    - A part over 300,000 triangles is cut into slices of equal counts along
      its longest side, about 250,000 each, and each slice is simplified on
      a worker thread of its own, up to eight at once.
    - Each slice keeps its cut edges exactly (`lockBorder`), so the slices
      meet again where they were cut, and the part comes back whole.
    - The joined part is measured again against the 0.5 mm, as any part is.
    - The rail took 439 s in 11 slices.
  - **The felt keeps every triangle and UV.** Nothing below touches it.
  - **The metal is simplified** by the Pebble's measured simplifier
    (`pebble-simplify.mjs`), so no surface moves more than **0.5 mm**, measured
    both ways and again on what is written. 0.5 mm is `build-fly.mjs`'s limit
    for the Fly-4 and Fly-8 the app already shows. From the closest the room
    view's camera can come (0.4 m), it is about one screen pixel.
  - **Then it is hollowed:** every metal triangle that cannot be seen from any
    direction is removed (`hidden-faces.mjs`). That is faces pressed against
    another part, a stud's shank inside its puck, and the inserts sealed
    between a wing's two felt faces, which go whole. It is about half of what
    the simplifying leaves.
    - **The test:** a triangle stays if, from a point just off either face, a
      ray in any direction leaves the model.
      - It tries four points a triangle and about 64 directions a face,
        turned differently for every triangle.
      - It always tries the 26 axis and diagonal directions too, so the floor
        of a deep drilled hole is seen straight down it.
    - **It errs towards keeping.** A ring of triangles round everything seen
      stays as a margin. A second look from fresh points and directions puts
      back anything the first missed. If it would put back more than 1%, the
      build refuses.
    - `--unhollowed` also writes the same build unhollowed, for comparing
      pictures.
  - **Felt is told by size, not by name** (`fly-parts.mjs`). These files call
    the felt "Material_2" (FLY 2: "Material_23"), and Random also uses that on
    34 threaded studs. A wing piece spans at least 300 mm two ways; no hardware
    does. Anything finished "Metal" is hardware regardless.
    - **And no more than 800 mm along any side** (`WING_MAX_MM`). Large
      Round's spiral rail is in the felt's material too, and 2,876 mm square
      in plan, so it passed as a wing and was left unsimplified. The limit
      was 1.2 m at first; the Pebble Flowers' 1,028 mm ring channel slipped
      under it. Over all eleven helper files the longest felt piece is
      634 mm (Random's) and the shortest channel or rail 1,028 mm. Neither
      the material nor how hollow a part is tells them apart: a wing's felt
      rim is a ring too.
  - **Written beside each file**, as `simplified/<name>.glb` in the same
    folder. Each file stands alone: one that passes is written even if another
    is refused, and a refused one is not written at all.
  - **Coordinates as supplied.** These files are Z-up and sit far from the
    origin; moving them is part of wiring them into the app, which is a
    separate step (done for the Flower and the 2 and 3 Formations:
    `build-pebble-helper.mjs`). Only
    meshes are written, not the cameras the files carry.
  - **The results.** All seven passed. 14.8 M triangles became 668 k, and
    212 MB of FBX became 22.7 MB of GLB.

    | File | Wings | Triangles | Size | Parts sealed inside |
    |---|---|---|---|---|
    | FLY 2 Modules Set | 2 | 1,061,374 → 45,930 (23×) | 13.0 → 1.6 MB | 0 |
    | FLY 4 Modules Set | 4 | 2,055,686 → 83,199 (25×) | 25.4 → 2.9 MB | 0 |
    | FLY 8 Modules Set | 8 | 3,773,874 → 136,353 (28×) | 46.9 → 4.8 MB | 0 |
    | 2 Formation | 8 | 965,451 → 54,996 (18×) | 15.2 → 1.8 MB | 14 |
    | 3 Formation | 12 | 1,448,315 → 85,399 (17×) | 22.5 → 2.8 MB | 21 |
    | Flower | 5 | 603,521 → 35,180 (17×) | 9.8 → 1.2 MB | 7 |
    | Random | 32 | 4,896,866 → 227,413 (22×) | 78.7 → 7.6 MB | 55 |
    | Large Round | 18 | 6,536,678 → 798,846 (8×) | 125.1 → 26.7 MB | 1 |
    | Small Round | 14 | 7,935,706 → 369,891 (21×) | 150.3 → 12.8 MB | 1 |
    | Wavy Flow - Half (`--pebble`) | 20 panels | 3,678,794 → 208,511 (18×) | 65.3 → 6.7 MB | 2 |
    | Large Pebble Flower (`--pebble`) | 7 pebbles | 3,180,175 → 187,937 (17×) | 53.3 → 6.4 MB | 0 |
    | Flow Wave - Full (`chandelier`) | 6 | 2,829,261 → 104,018 (27×) | 48.6 → 3.6 MB | 0 |
    | Flow Wave - Half (`chandelier`) | 6 | 2,973,321 → 121,602 (24×) | 50.5 → 4.3 MB | 0 |
    | 2 Ring Rounded (`bended`, `--quick`) | 14 | 10,677,347 → 88,184 (121×) | 169.7 → 3.6 MB | not hollowed |
    | 2 Ring - Small Rounded (`bended`, `--quick`) | 12 | 10,411,037 → 79,629 (131×) | 164.3 → 3.3 MB | not hollowed |
    | 2 Module Chandelier (`chandelier`, `--quick`) | 16 | 4,172,065 → 96,892 (43×) | 59.3 → 4.0 MB | not hollowed |
    | Sunflower (`bended`, `--quick`) | 14 | 8,887,209 → 84,490 (105×) | 143.1 → 3.4 MB | not hollowed |
    | Rangoli (Pebble folder, `--pebble --quick`) | 48 felt pieces | 4,815,498 → 593,197 (8×) | 79.1 → 17.2 MB | not hollowed |
    | Way Flow - Full (Pebble folder, `--pebble --quick`) | 14 felt pieces | 3,358,377 → 226,369 (15×) | 58.3 → 6.6 MB | not hollowed |

    - **Large Round is lightened least.** Its rail is a long smooth sweep
      that needs many triangles to stay within 0.5 mm (2.56 M → 449 k), and
      little of it is hidden.
    - **Wavy Flow - Half** is the helper Pebble folder's: twenty felt panels
      (112,854 triangles, untouched) in two 1,531 mm bended channels. Each
      channel went from about 970,000 triangles to about 7,900. It is built
      but not yet in the app: no preset wears it.
    - **Small Round** took 12½ minutes. Its two 2 m rail halves went from
      about 2.4 and 2.5 M triangles to about 27,000 each.
    - **Large Pebble Flower** (helper Pebble folder) is seven pebbles, each
      three felt pieces, in a 1,028 mm ring channel. Its first build came
      out bigger than its FBX (53 → 73 MB): the channel slipped under the
      old 1.2 m wing limit and was kept as felt, 1.89 M triangles
      untouched. With the limit at 800 mm the channel went to 60,000
      triangles. Not in the app yet.
    - **The two Flow Wave chandeliers** (`FLY/chandelier`): six wings each
      (36 felt pieces, untouched) on a wave-shaped rail, in one 2,228 mm piece
      (Full) or two 1,330 mm pieces (Half), in the felt's material but
      hardware by length. Each rail went from about 1.87 M triangles to
      16–18 k. Five minutes each. Not in the app yet.

    - **The first build** kept the Pebble's 0.1 mm and did not hollow. It made
      them 5–9× lighter (2.3 M triangles, 76 MB in all).
    - **The felt is now about a third of what is left** (216,828 triangles). It
      is the next thing that could go, but it carries the UVs the cloth is laid
      on and is untouched by promise.
    - **Seen to be the same:** each model, hollowed and unhollowed, was drawn
      flat from 26 directions, whole and close up on the fittings hollowing took
      most from: 1,945 pictures in all.
      - Five models are identical to the pixel.
      - FLY 2 differs by 3 pixels where a face lying flush under another was
        removed. The same surface shows at the same depth, and before, the two
        flickered through each other.
      - FLY 8 differs by two single pixels, each 0.079 mm across in its
        close-up. Those are slivers of an edge where one fitting tucks under
        another, a sixth of the 0.5 mm the shape already may move.
      - A control with every 50th metal triangle knocked out differs in 240
        of 302 pictures, so the check sees holes.

Or put them anywhere and set `ASSET_DIR` to the folder. Then `npm run dev`: the
API builds the catalogue from what is actually there as it starts — it is
generated, never committed, so it always describes the files in front of it
rather than the ones someone else had. If the folder is missing the API says so
in one line at start, rather than every model quietly 404ing.

What IS committed is everything that is code: the source, the 2093-assertion
verification suite, the build scripts that derive artwork and manifests from
the supplied files, and the colour maps.

**The suite needs the assets too.** `npm run verify` reads the cloud panels'
measured geometry out of the manifest and stops with a TypeError without it, so
run `npm run manifest` once the files are in place (or start the app once).
Measured, not assumed — a run with the manifest moved aside does not reach its
tally line. It reads them from the same `ASSET_DIR` as everything else.

## Assets and the catalogue

```
app/      the frontend — React, three.js, Vite. public/ is only its own chrome:
          the favicon and the brand wordmarks, about 200 KB.
assets/   the product catalogue — 769 MB of models and textures, plus the
          documents describing them. Served by the API until it is a bucket.
server/   the backend — accounts, the catalogue API, and the asset files.
```

**The assets used to live in `app/public`**, which meant every build copied
all of them into `dist/` to ship a 1.5 MB app: 771 MB out, measured. The build
is 1.8 MB now, and the frontend and the assets can be deployed separately.

**Files** are served at `/assets/*`, by the API (`server/static.mjs`), with Vite
proxying it in development exactly as it proxies `/api`. An allowlist of asset
types — so the `Thumbs.db` files Windows drops into image folders are never
served — and nothing outside the folder: no `..`, no absolute or drive paths, no
dot-segments, no symlink out, each refusal a plain 404. Unchanged files answer
`304` with no body, so a revisit costs nothing for a 6 MB texture.

**The catalogue** is eight documents, served by name — never by path — at
`/api/catalog/:name`, with `/api/catalog` listing them:

| name | what | where it comes from |
|---|---|---|
| `models` | every model, measured | built by `build-manifest.mjs` |
| `tile-patterns` | the printed families CT1–CT7, and Univic Strip | built by `build-manifest.mjs` |
| `tile-wood-classic` | Wood Classic tile finishes | built by `build-manifest.mjs` |
| `cloud-series` | the printed cloud artwork | `build-cloud-series.py`, run by hand |
| `textiles` | the 275 Designer Textile panels | supplied |
| `baffle-wood-classic` | the veneer sheets | supplied |
| `colour-core` | Colour Core weaves × colours | supplied |
| `colour-core-ombre` | the ombré runs | supplied |

The API **builds** the ones marked built on start, and rebuilds them whenever a model
or a ceiling-tile texture is added, changed or removed — half a second after
the last change, so a folder of twelve textures is one build. It runs the
builder in a child process, the way the dev server used to: the builder loads
the frontend's own measurement code, and a long-lived process would go on using
the version it first loaded. A document caught mid-write is never served; the
last good copy is.

That watcher now covers **everything the builder reads**. The dev server's only
watched some model folders, so a new printed tile, cloud or Fly model sat on
disk unlisted until something restarted.

### Moving the files to S3

Planned, not done. When the bucket exists:

1. Upload `assets/` to it, keeping the folder layout.
2. Build the frontend with `VITE_ASSET_BASE` set to the bucket's URL. That is
   the only place the frontend says where files are (`src/lib/assets.js`).
3. **Give the bucket a CORS rule** allowing `GET` and `HEAD` from the app's
   origin. Not optional: a texture handed to WebGL, or an image drawn into the
   tile-thumbnail canvas and read back, from another origin without CORS is
   refused by the browser. The one image the app creates by hand already asks
   for CORS, so nothing else in the code has to change.
4. The catalogue stays on the API — a bucket cannot build anything — so the API
   still needs a copy of the files to measure. Point `ASSET_DIR` at it.

Or keep one origin: serve the bucket at `/assets/*` on the same CloudFront
distribution as the app and `/api/*`, and step 3 goes away.

The builder needs the frontend's `node_modules` (it measures models with
three.js), so the machine the API runs on needs `app/` installed too.

## Sharing a link: `npm run share`

A public https link to the configurator running on this machine, for people
who aren't on it. Asked for as "can u setup a reverse proxy, maybe ngrok".
Decided with the user: a **Cloudflare quick tunnel** in front of a
**production build**.

```
npm run share              # build, then share
npm run share -- --no-build  # share the last build as it is
```

It prints the link, like
`https://some-random-words.trycloudflare.com/ceiling/`. It can take a minute
to start answering. **Ctrl+C** stops sharing.

What it does (`scripts/share.mjs`):

1. **Builds** the app (`vite build`), unless `--no-build`.
2. **The API:** if one is already answering on `API_PORT` (your
   `npm run dev`), it uses that one and leaves it running when you stop.
   Otherwise it starts one, and stops it with the share.
3. **The preview** (`vite preview`, port 5191, `PREVIEW_PORT` in
   `server/ports.mjs`) serves the build. It proxies `/api` and `/assets` to the
   API just as the dev server does, so sign-in, drafts and every model and
   texture work through the link. If something already holds the port (an old
   share still running), it says so and stops.
4. **The tunnel:** `cloudflared tunnel --url http://localhost:5191
   --http-host-header localhost:5191`. Rewriting the Host header to localhost
   means Vite's allowed-hosts check passes without any tunnel's random name
   being written into `vite.config.js`.

**Why these choices:**
- **Cloudflare, not ngrok:** no account, no warning page for visitors, and no
  small monthly data allowance. The models are about 750 MB, and ngrok's free
  plan would run out after a few visitors.
- **A build, not the dev server:** a few files instead of hundreds of
  separate modules over the tunnel, so it loads far faster from elsewhere. The
  dev server, its source and the Pebble print lab page stay private, because
  none of them is in the build. Your edits show on the link after the next
  `npm run share`.

**cloudflared** isn't installed system-wide. The standalone `cloudflared.exe`
(Cloudflare's signed build, from github.com/cloudflare/cloudflared/releases)
is in `%LOCALAPPDATA%\cloudflared\`, which needs no installer and no admin
rights. The script looks in this order:

1. `CLOUDFLARED`, if you set it;
2. that folder, worked out from your home folder if `LOCALAPPDATA` isn't
   set;
3. where the installer would have put it;
4. every folder on the PATH.

If it finds none, it lists every place it looked. On another computer, put
the exe in the first of those, or point at it:
`$env:CLOUDFLARED = "C:\path\to\cloudflared.exe"`.

**Worth knowing:**
- **The link changes every time.** A quick tunnel's name is random. For a
  fixed address you'd need a named tunnel on a Cloudflare account and a domain.
- **Anyone with the link can sign up** and use the configurator, just like on
  this machine, with the same accounts and drafts (it's the same API and
  database).
- **The Pebble print lab's save** (`POST /api/pebble-designs`) stays on,
  as chosen: anyone signed in through the link could save a Pebble design
  into `assets/textures/pebble/designs/`. The lab page itself isn't on the
  link.
- **It's your machine serving it.** Visitors' downloads come from here,
  through Cloudflare, so the link is only up while this machine and the
  share are running.

## Pebble print lab (temporary)

A tool of its own for laying your own prints on the eight pebbles of a Pebble,
one pebble at a time, and saving the result under a name. With `npm run dev`
running, open:

```
http://localhost:5190/ceiling/pebble-lab.html
```

Sign in to the configurator first; it's the same account, and saving needs it.

1. **Add your prints:** use "Add prints…" or drop the files anywhere on the
   page. JPEG, PNG and WebP all work. Each is kept at no more than 2048 px on
   its longer side, as a JPEG on white. What you see is what gets saved.
2. **Choose a pebble:** click it on the plan or in the 3D view.
3. **Click a print** to put it on that pebble, or drag a print onto any
   pebble. With no pebble chosen, a click puts the print on the next pebble
   without one.
4. **Adjust it** for the chosen pebble:
   - **Fit:** "Same size on all" (how Statement prints sit), or "Fill this
     pebble".
   - **Size:** 25–400%.
   - **Turn:** a slider, or ↺ / ↻ 90°; positive is clockwise seen from below.
   - **Slide:** right and up, as seen from below.
   - **Mirror.**
   - **Reset** squares it up again, keeping the print.
   - **Use on all 8** copies this print, as it sits, to every pebble.
   - **Remove print** takes it off this pebble.
5. **"Pebbles with no print"** sets the colour of the ones left bare.
6. **Name it and Save.**
   - A name that's already taken asks first: the button turns into "Save over
     …" and needs a second click.
   - A design you opened saves over itself.
   - A new name always makes a new design.
7. **Saved designs** are listed at the bottom with their picture. Click one
   to open it again.

The plan beside the view shows every pebble's print exactly where the 3D view
puts it, seen from below with the front of the room at the top (the editor's
plan). A print sits the way a Statement Solution print does: decoded the same
way, on the same plan UVs (`lib/pebble.js`), and untouched it sits exactly
where `pebblePrintFit` puts one. The rules are in `src/lab/pebbleLab.js`.

**Where a design goes:** into the asset folder, one folder each.

```
assets/textures/pebble/designs/<name>/
  design.json    the name; for each pebble its print and fit, size, turn, slide, mirror
  print-1.jpg …  only the prints the design uses, each once
  preview.jpg    the Pebble as it looked when saved
```

The folder name is the design name, lower case and hyphenated ("Ocean Drift"
is `ocean-drift`). A save is written into a hidden folder first and then moved
into place, so a design is never half-written. Saving over one swaps the
whole folder, so prints the new version no longer uses don't stay behind.

**Temporary, and kept out of production:**
- `vite build` builds `index.html` only, so the page isn't deployed.
- Its API (`GET`/`POST /api/pebble-designs`, `server/pebbleDesigns.mjs`)
  answers only to a signed-in account, and **not at all in production**,
  because it writes into the asset folder. Set `PEBBLE_LAB=1` to allow it
  there anyway.
- After pulling this change, restart `npm run dev` once so the API has the
  new routes.

The configurator doesn't offer these designs yet. They're files in a fixed
shape, ready to be read when it does.

## Layout

```
src/lib/       domain — no React, no three.js in the document path
  grid.js        integer cell maths: footprints, snapping, overlap, clamping
  presets.js     one-click layouts, as pure functions of the grid
  layouts.js     layouts you saved yourself: documents, in this browser
  tiles.js       tile ranges, finishes and the printed CT families
  modelFins.js   splits an imported file into fins + hardware, rebuilds the run
  catalog.js     config-data.xlsx: types, sizes, colours, schedule expansion
  scenarios.js   declarative data for the procedural rooms (imports nothing)
  rooms.js       room list: procedural + manifest GLBs, one shape for both
  store.js       the document, its actions, and the schedule
  baffle.js      builds a baffle set from catalogue parameters (three.js)
  furniture.js   procedural furniture geometry (three.js)
  shell.js       floor / walls / ceiling for a procedural room (three.js)
  textures.js    canvas finishes, veneer photos, user fabrics (three.js)
  models.js      GLB/FBX loading registry (three.js)
  fabrics.js     user fabric storage, IndexedDB

src/three/     R3F components — read the store, never own state
  Scene.jsx  Room.jsx  ProceduralRoom.jsx  CeilingGrid.jsx  BaffleSet.jsx

src/ui/        panels
  TopBar.jsx  LeftPanel.jsx  RightPanel.jsx  BaffleFields.jsx
  FabricManager.jsx  bits.jsx

scripts/       build-manifest.mjs · verify.mjs
public/        the app's own chrome only — favicon, brand/

../assets/     models/ · textures/ · the catalogue documents (outside the app)
../server/     accounts · catalogue API · asset files (see "Assets and the catalogue")
```

Four rules hold this together. They are the point of the structure, not
decoration:

1. **`lib/grid.js`, `lib/catalog.js`, `lib/scenarios.js`, `lib/rooms.js` and
   `lib/store.js` import no three.js and no React.** That is what makes
   `npm run verify` possible — the rules behind placement, quantities and
   serialisation are tested in Node, with no browser and no mocks. 453
   assertions.
2. **One document drives everything.** The 3D view and the schedule read the
   same `items` array, so they cannot disagree (BRIEF §6).
3. **Raycasts hit exactly one plane.** The room mesh and every piece of
   furniture is `raycast = () => {}`. Snapping stays predictable no matter what
   is under the cursor.
4. **Assets are data.** Nothing about a model is hardcoded — sizes, mesh counts
   and each room's ceiling plane are measured off the file.

## Adding a room or a model

Drop a `.glb`, `.gltf` or `.fbx` into `assets/models/rooms/` or
`assets/models/baffles/` and it appears in the configurator. No code change, no
restart.

`scripts/build-manifest.mjs` scans the model folders and writes `manifest.json`.
The API runs it when it starts and whenever a model changes — so the folders are
the single source of truth (BRIEF §7).

For a **room** it finds the ceiling plane: the topmost large flat horizontal
surface, sized relative to the model's own footprint so it works for a 6 m
meeting room and a 25 m hall alike. If no such quad exists it falls back to the
model's top face and flags `detected: false`, which the app surfaces as a
warning rather than pretending the number was measured.

It also corrects two export faults that a browser cannot diagnose, **and
reports both** — because the real fix is a corrected re-export:

- **Units.** Over 200 units across is read as millimetres (×0.001); under half a
  metre as a stray 0.001 in the export (×1000).
- **Position.** A room need not be modelled at the origin, but the grid, the
  camera presets and every saved cell coordinate are. The offset that centres
  the ceiling is recorded and replayed on the mesh.

`npm run verify` asserts these hold for *every* room in the folder: a believable
ceiling size and height, centred on the origin, and a usable grid.

### Using a baffle model

A file in `assets/models/baffles/` appears in the **Geometry** dropdown, at the
top of *Defaults for new sets* (left panel) and of a placed set's editor.
Pick it there instead of "Catalogue baffle (parametric)".

A model is placed as the file authored it — every mesh, its own materials —
sized per axis in metres rather than by catalogue options, because it has no
catalogue length or fin count.

**Count and spacing are capped at what the ceiling can hold.** `update()`
refuses a run that will not fit, and refuses it silently — so an uncapped slider
just snaps back and reads as broken. `runLimits()` computes the largest count
and spacing that actually fit and the sliders stop there, with a note saying so.
Spacing is measured against the count that fits rather than the count currently
set: four copies of a 1.5 m model do not fit a boardroom at any spacing at all,
so "how far apart may these four go" has no answer and reporting 0 mm would
point at the wrong control. A rotated run is measured across the other extent.

**Spacing is a range, offered as four shortcuts.** The workbook publishes 50,
100, 150 and 200 mm edge-to-edge, and those are buttons — but `reconcile` has
only ever clamped spacing to a RANGE, so any figure inside it is legal and the
field carries a stepper for the ones between. The two ranges are the store's
own: 50-200 mm for a catalogue run, `MODEL_SPACING`'s 0-2000 for a run of
models. The ceiling caps both from above, and a preset it cannot take is not
offered rather than offered and refused.

**Blade depth is a range too, offered as published sizes.** Every blade shape
is made between 75 and 300 mm deep, so Standard's five sizes and Tapered's
three profiles are shortcut buttons over a stepper rather than the whole offer.
A typed figure is the fin at its DEEPEST point.

**A taper keeps two ends.** Storing one number would make `parseWidth` answer
the same depth at both, and `finGeometry` extrudes the profile from exactly
those two — so a Tapered blade would come out straight. A custom taper is
stored as `"shallow-deep"` with the shallow end at half the deep one, which
reproduces 100-200 and 150-300 exactly; 125-225 does not sit on that rule, so
`reconcile` leaves a published profile alone rather than rewriting it. Both
ends stay inside the range, which is what the range means.

**The first nudge lands on a twelfth of the fin's length** — 1200 → 100,
1800 → 150, 2400 → 200, 2780 → 230, three of which are sizes the workbook
publishes. It is where the stepper starts, not a value written into the spec:
depth stays a question the staircase asks.

**And it is offered under both names.** Edge to edge is the clear gap the
workbook quotes; centre to centre is the pitch a setting-out drawing quotes.
They differ by what one object measures across the run — `acrossUnitMm`, the
fin's thickness or the model's measured width, which is the same split
`baffleExtent` makes when it chooses a pitch. Only the gap is stored; the pitch
is derived through `pitchOf` and written back through `gapOf`, so the two can
never drift apart and the figure on screen is always the one the scene is built
to.

### Fins inside an imported model

An imported file is an installation, not one object: a run of identical fins,
plus a clamp or two per fin and sometimes a rod above each clamp. `lib/modelFins.js`
tells them apart so a fin can be configured on its own and the run rebuilt at
another count.

**The largest group of meshes is not the fins**, and assuming it is has already
gone wrong once here. Baffle Curve has 13 fins and 26 clamps; baffle.fbx has 8
fins, 24 clamps and 24 rods. Two ratio tests do the work, and both are needed:

| test | what it rejects |
|---|---|
| longest dimension is horizontal | the 24 hanger rods — just as slender, but upright |
| aspect ratio ≥ 10:1 | the clamps — 6.5:1 in baffle.fbx, and the curved ones fail the first test outright |

Neither depends on the file's units or authoring scale. Which way the fins run
is read off a fin too, not off the file's bounding box: Baffle Curve is
4.84 × 4.18 m overall, near enough square, while its fins plainly lie along Z.

The manifest records what it found — fin count, one fin's size, the authored
spacing — measured through the same loader the app renders with, so the two
cannot disagree. **Fin count** and **Spacing** then rebuild the run from one fin
and its hardware, so an authored run of 13 becomes 6 or 20 at any spacing.

**The run hangs by the fin's top, not by the file's origin.** A file's origin is
the top of the whole assembly — usually a clamp — so hanging it there buried the
fin a clamp-height below the drop asked for, left a gap between the slab and
anything hanging from it, and made the selection box miss at both ends: it ran
from the ceiling to 644 mm down while the fins actually spanned 626 to 820 mm.
Recentring the unit on the fin's top fixes all three at once, because it makes
`drop` mean for a model exactly what it means for a catalogue set.

The suspension between the file's own hardware and the slab is drawn — the file
supplies the clamp and sometimes a short rod, and the plain span above it is
parametric, so there is never a gap however deep the run hangs. The drop is
floored at the height of that hardware, in the renderer and on the slider alike:
Baffle Curve at a 50 mm drop used to push its clamps 126 mm through the ceiling.

Click a fin in the 3D view, or pick it by number in the set's editor, to give
it its own **finish** (any catalogue family, overriding the file's materials),
**drop**, **shift along the run**, **rotation**, or to **hide** it — for a gap
where a light or sprinkler falls. A hidden fin leaves the schedule but stays in
the document, so it comes back. `sizeMm` describes ONE FIN, which is what lets a
model share every piece of maths with a catalogue set: pitch is spacing plus
thickness either way.

**A model is placed as a run, the same as a catalogue set.** Count and spacing
apply to it exactly as they do to fins — N copies spread across the run at a
pitch — so `baffleExtent`, the footprint, the overlap rules and the schedule are
one set of maths for both. The only difference is what one object is: a fin's
width across the run is its thickness, a model's is its measured width, so the
spacing range is wider (0–2000 mm) because a metre-wide object swallows a 100 mm
gap. A model opens as a run of **one** — the file as authored — and the count
slider is right there.

It opens at **`OPENING_LENGTH`, the same length as a catalogue run**, so the two
are comparable on the ceiling from the first click. Proportions are kept, and a
model never opens larger than the ceiling can hold — which matters because
source files are routinely authored for a bigger space than the one being
configured, and the supplied installation FBX is 27.8 m long. Two presets sit
under the size sliders: **1800 mm** returns it to the opening length, **Fit
room** grows it to the largest the ceiling allows.

In the schedule each copy **counts as one unit**, whatever the file contains.
Counting its meshes would be counting the file's authoring, not the product. It
reports the ceiling it takes like anything else — that is a question its box can
answer, unlike which of its surfaces absorb, which is why the schedule no longer
asks.

Filenames with spaces and brackets are fine; the path is URL-encoded.

## What it does

- **Opens on the grid alone** — the 300 mm ceiling grid against a warm beige
  background, no room. The ceiling is the subject; a furnished room around it is
  context you switch ON (Display → Room), not scenery to switch off. It is also
  what makes the background worth setting — White or Grey (see Background
  below), with the grid lines derived to stay readable against it.
- **Pick a room** — ten built-in furnished sets, plus any GLB in the models
  folder. The furnished sets are built from primitives, so they cost nothing to
  ship and work offline.
- **Millimetres everywhere on screen.** Every length the interface shows or
  takes is in mm: the ceiling zone, a tile block's size, a set's footprint,
  the schedule's run, fabric repeats and tooltips. Areas stay in m²
  ("52.5 m²", not 52,500,000 mm²). The saved document, share links and the 3D
  scene are still in metres, so nothing saved before this means anything
  different. The conversion happens at the screen, through `lib/units.js`.
- **Set the ceiling zone** — width, length and height of the area products go
  on, in mm (7500 × 7000, 3200 high; steps of 300 mm and 100 mm). It defaults to the room's own ceiling and can be resized independently:
  the zone is what defines the grid, so it defines what every saved cell
  coordinate means (BRIEF §6 — "author the ceiling as a parametric zone, not
  just a mesh").

  **Ceiling height shows only while Walls is on**, as asked: "ceiling height
  option should only appear when walls are enabled". The walls are what show
  how high the ceiling is. Hidden, the height is still the zone's: the ceiling
  stands at it, the sets hang from it, a saved file keeps it, and it shows
  again, unchanged, when the walls come back.

  **The panel is compact.** Each dimension is one line, with its name beside
  its box and the − and + either side. Under them is one line of area and grid,
  plus *Custom zone — the room itself is unchanged.* when the zone has been
  changed from the room's. A click on a name changes nothing.

  **The room's geometry never follows the zone.** A zone is an area on the
  ceiling, not a resize of the building. Following it would shrink a procedural
  room's walls while its furniture stayed where it was authored — measured at
  2.72 m of desks standing outside the room — and would move a GLB room's slab
  away from the mesh it was measured from. Shrinking a zone drops sets and
  obstructions that no longer fit, reports how many, and one Ctrl+Z restores
  them; the zone is cleared when you change room, because a 15 m zone is not a
  boardroom.
- **Pick baffle parameters**, in this order:
  1. **What the run is:** type (VMT / Blade / Box / Embossed) and shape.
  2. **Which way it lies:** direction.
  3. **The fin's thickness and length**, before the spacing, as asked:
     "thickness and length of the baffle needs to be asked before baffle
     spacing distance".
  4. **How it is set out:** fins in the set, and spacing.
  5. **The fin's face depth** (Baffle height).
  6. **Its finish:** series, colour, and the pattern (mirroring) for a fading
     finish.
  7. **Suspension height**, last, because it is optional.

  This applies the 6 September meeting's rule for ceiling tiles ("that
  finishes all of your technical stuff. Now it comes to the product"), agreed
  with the user, with the spacing set against the fin it separates:
  - **Centre-to-centre spacing** is the gap plus the fin's thickness, so with
    the thickness already chosen it shows the moment a gap is.
  - **The ceiling-fit limits on count and spacing** depend on the fin and on
    each other. On the left panel, a count or spacing that no longer fits
    (the count raised after the spacing, or the fin changed afterwards) is
    brought down to what does, in step with the "Limited by the ceiling"
    warning, so Place never silently refuses.

  The set editor keeps its finish at the top, beside the fin picker, because
  the finish is the one thing a single fin can have of its own. Its
  "Dimensions & run" panel follows the order above.

  **Baffle height has a default**, given in its turn: it stays locked until
  shape, direction, thickness, length and spacing are chosen, and then
  opens already set to the published size nearest a twelfth of the length —
  1200 → 100, 1800 → 150, 2400 → 200, 2780 → 200 — which can be changed like
  any other answer. One you choose yourself is never replaced. Every baffle opens at 1800 mm, imported models
  included; the workbook publishes 1200/1800/2400/2780, so that is the nearest
  real product to two metres — see `OPENING_LENGTH` in `lib/catalog.js`. Dependent options cascade the way the
  workbook does: dropping a VMT fin from 80 mm to 25 mm corrects a face depth
  that no longer exists, rather than leaving a product that cannot be ordered,
  and switching type keeps the run roughly its current length instead of jumping
  to the longest in the range.

  **VMT is drawn on Blade's models, plain. Blade has the white top edge.**
  VMT has no model files of its own, so it is drawn on Blade's
  (`modelsFrom: 'blade'` in `BAFFLE_TYPES.vmt`). It is finished on every side,
  as its name says ("all sides VMT").
  - **Shapes:** the same three as Blade: Standard, Tapered and Flow.
  - **Sizes and finishes are VMT's own:**
    - 25 / 50 / 80 mm thick;
    - Standard's heights by thickness (100–200, 150–250, 200–300);
    - Tapered and Flow take Blade's profiles, because VMT publishes none;
    - Wood Classic, Designer Textiles, Concrete and Signature Ombré;
    - the catalogue's 50–200 mm spacing.
  - **VMT's finishes come from the handoff** in
    `assets/textures/baffles/vmt/PANEL_URLS_HANDOFF.md`:
    - **Wood Classic** is WD-NC-01 to 37 and **Concrete** is ST-NC-31 and 32.
      They are photographed panels on the UniVicoustic CDN (`VMT_CDN` in
      `lib/catalog.js`), and the picker shows each one's CDN thumbnail.
      - A panel is fetched only when a fin first wears it
        (`ensurePanelSheet` in `lib/textures.js`). It is decoded at a
        resize, and the set rebuilds when it lands.
      - WD-NC-05, 13 and 15 are still read from disk.
      - Until a panel arrives, the fin shows a plain stand-in colour.
      - Both are cut from the panel at true scale, model fin or not
        (`cutToScale`).
    - **Signature Ombré** is the 55 colours (BL-01 … YL-05), drawn with the
      handoff's own fade (`ombreStops`). It runs once along the fin, from a
      pale tint (22% colour) to the full colour.
      - **Both sides match.** Every point along a fin is the same colour on
        both of its sides. Blade Standard maps its two faces onto different
        halves of the texture, so `matchFaceUVs` lays the back over the
        front's half. The fade is then stretched over that half (`faceBand`)
        and clamped, so it never wraps.
      - A **Blend** field (30/70, 40/60, 50/50, default 30/70) sets where the
        fade turns.
      - The blend is ordered with the colour: *BL-02 · 50/50*.
      - The six invented OM-01…06 colours are gone. A saved one opens in the
        nearest real colour of the same hue.
      - The handoff's optional ribbed patterns are not included.
  - **Blade's top edge is white** (`topEdge` on `BAFFLE_TYPES.blade`). That is
    the narrow face along the length that meets the clamps. `splitTopEdge` in
    `lib/modelFins.js` gives it a material group of its own, whether the fin
    comes from a Blade model file or is built from the catalogue
    (`buildBaffleSet`, as a preset or an older save does). On all three Blade
    files it is two up-facing triangles, exactly length × thickness. From
    below it is out of sight; from the side it is a white line along each
    fin. VMT, Box and Embossed have none.
  - **Named and ordered as VMT,** for example *VMT Baffles (all sides VMT) ·
    Standard*, never as the Blade file it is drawn with.

  **Box is drawn on its own model**, on the same footing as VMT
  (`modelsFrom: 'box'`): Box's sizes, finishes, run and order line, with the
  shape from the file.
  - **The supplied file** (`assets/models/baffles/Box/box.fbx`) is a whole
    installation: 19 MB, 973,321 triangles, in centimetres. Besides the eight
    panels it has cross rails, twelve 76,000-triangle rods and a loose bolt.
  - **`node scripts/build-box.mjs`** writes `Box/simplified/box.glb`, 4.4 MB
    and 106,735 triangles, in metres. It keeps:
    - each felt panel's surface as it came, re-mapped (`boxUV`): faces 0..1
      along and down; ends, top and bottom a slice at the same scale. The
      file's own mapping was turned a quarter and packed into a sixth of the
      map, so every finish went on sideways and the edges streaked. The panel
      keeps its black top channel and clips;
    - the three cross rails;
    - one supplied rod, cut by `splitRod` into its gripper
      (`RailHangerFoot`) and its ceiling fixing (`RailHangerHead`), with its
      measured 3.9 mm thickness (`RailHangerShaft`).

    **All the metal is simplified** by the Pebble's method, measured both ways,
    to 0.25 mm (`BOX_MAX_MOVE_MM`):
    - Open edges may move, or the slotted rails lose nothing.
    - The normals are split at a 30° crease, so edges stay crisp.

    It leaves out the other eleven rods, the bolt and the specks. The original
    is not touched.
  - **The run hangs from the rails, as the supplied installation does.**
    - **Run parts:** a part spanning more than 1.5 fin pitches across the run
      belongs to the whole run, not to a fin (`unit.spans` in `analyseFins`).
    - **The rails:** each is stretched across however many fins a run has,
      half a pitch past the outer fins, at its own place along them.
    - **The rods:** they hang the rails, one about every 600 mm and at least
      two per rail (`RAIL_ROD_SPACING_M`). The fins hang from the rails, with
      no rods of their own.
    - **Each rod is the supplied one.** Its gripper sits on the rail where the
      file has it, and its ceiling fixing sits against the slab, both at their
      own size. A 3.9 mm rod joins them at whatever length the drop needs
      (`unit.railHanger`).
      - The least drop is what the fittings need, 59 mm on a 150 mm fin
        (`railHangerMinDrop`).
      - The supplied rods were one length, 257 mm, the file's one drop.
    - **Isolate:** a single fin is shown without the rails.
  - **The catalogue reads a type's `simplified/<shape>.glb`** wherever it is
    there and not older than the file it was built from. Delete the folder
    and the original is read again.
  - **The felt's texture** was not supplied, so the build writes a plain grey
    felt. A placed Box wears whatever finish is picked: PET Solid, Colour Core
    or Colour Core Ombré. It goes on evenly, ends and edges included.
  - **The ends and edges are re-sliced at the size the fin is drawn**
    (`trueScaleEdges` in `lib/modelFins.js`). A run scales the model to the
    set's size, and not evenly: a Box drawn 2400 × 150 × 50 doubles the 25 mm
    model's thickness and shortens it. The faces stretch with the map, but an
    end's slice, cut for the model's 25 mm, was stretched 2.3 times across
    50 mm. So each size gets a copy of the panel with its ends' and edges'
    slices put right, kept on the unit and shared by every fin that size. It
    applies only to a box-mapped panel (`BOX_MAPPED`, `BoxPanel…`).
  - **No shape to choose.** Box takes its type's one model in `reconcile`, so
    there is nothing to wait for.
  - **Stretching:** the rails' slots go a little oval on a run much longer or
    shorter than the file's eight fins.
  - **Fin detection.** When two groups of fin-shaped parts are equally many,
    `analyseFins` takes the deeper one, so the 200 mm felt panel is the fin
    rather than the 23 mm channel on top of it.
  - **Older ceilings:** a VMT saved before this opens as Standard.
- **The sidebar is 320 px wide.** It was 280, then 300 ("slightly"), then
  320 ("a lil more"), as asked.
- **Colour swatches are five to a row**, as asked ("making color thumbs larger
  in size, only 5 could come up in one row"). Every colour picker in a
  product's form uses one rule, `SWATCHES` and `SWATCH` in `ui/bits.jsx`: a
  five-column grid of squares that fill it, about 47 px each in the sidebar.
  That covers:
  - baffle Colour;
  - cloud Colour;
  - Fly Fabric;
  - Pebble Colour;
  - the Designer Textile shades;
  - a square ceiling-tile chip.

  They were fixed 24 or 28 px squares, nine or ten to a line. Two exceptions:
  - **The five Designer Textile weaves** sit on one row, a fifth each. At
    44 px they had wrapped four and one.
  - **A 2:1 tile chip** (a 1200 × 600 panel) kept its 74 × 36 px at first,
    since five to a row would have made it smaller.

  Then the rest, as asked ("there are remaining thumbs where they are still
  small, we have make all of them larger"):
  - **Wide swatches, three to a row at 2:1** (`WIDE_SWATCHES` and
    `WIDE_SWATCH`): about 83 × 42 px, the height of a square swatch. That
    covers a 1200 × 600 tile's colours (were 74 × 36), the loose printed panels
    (74 × 36; square since, below), and Colour Core Ombre's fades (40 × 24).
  - **Square swatches, five to a row:** Colour Core's colours, Colour Core
    Ombre's base colours (both 24 px), and the Background colours (24 px; now
    51 px, as that panel is a little wider than a question's body; White and
    Grey only now).
  - **Ceiling-tile artwork, square, three to a row** (`art` on `PanelGrid`),
    as asked: "in ceiling tiles, artwork, the thumb should be square, not
    rectangle". The printed designs are 595 × 595 pictures, and the 2:1 chip
    cut off their top and bottom.
    - **Where:** the sidebar, one tile's editor, and a pattern set's loose
      panels.
    - **Size:** about 83 px, as large as the wide chip was across.
    - **Univic Strip's colours stay 2:1:** its pictures are tall strips
      (814 × 1900), not squares.
  - **Pattern sets two to a row,** so each of a set's four panels is about
    61 px (was about 40).
  - **One tile's finish in the tile editor** uses the sidebar's chips, square
    or wide.
  - **Not changed:**
    - the tiny swatch on a bill-of-materials chip and the paint-in-hand
      swatch, which are labels, not pickers;
    - the tile editor's map of the set's tiles, whose size follows the
      layout;
    - Colour Core's Structure pictures and the cloud Design pictures, already
      larger;
    - the old `TextilePicker`, which nothing uses.
- **The sidebar's form for a new set asks one question at a time** (`Steps`
  in `ui/bits.jsx`). Each question is a section: a header with its label and,
  once answered, its value, such as *Shape · Standard*.
  - **Later questions are hidden** until the questions above them are
    answered. They no longer show greyed with "Choose … first".
  - **Nothing below an unanswered question**, as asked ("there has to be
    nothing below that section if that section's option is not chosen"). The
    first section still saying *Choose…* is the last thing in the sidebar.
    - **In the form**, everything after it is hidden, including the notes
      printed between questions (such as *Set covers …*). `Steps` marks that
      section `data-step-cutoff`, and one rule in `index.css` hides whatever
      follows it, or follows any block it sits in.
    - **Under the form**, Background, Tool, Layout presets and the shortcuts
      appear only once every answer is given, decided with the user
      ("everything below").
  - **One section is open: the current question.** A choice in it (a button,
    swatch, list option, picture or preset) closes it, and the next question
    opens as it appears.
  - **Numbers:** typing a number, or stepping it with − and +, does not close
    its section. It closes when you open or answer another.
  - **The section that opens is scrolled into view**, as asked ("scroll to
    that field so we dont have to scroll down"). Whether a choice or its
    header opened it, the sidebar scrolls just far enough to show all of it,
    with 12 px to spare (`scroll-my-3`), and not at all when it already
    shows. The scroll is smooth, or instant with reduced motion. The section
    a form starts at, after a product switch, is not scrolled to.
  - **Headers:** clicking an answered header opens it again (and closes the
    open one). Clicking it again closes it.
  - **Facts are passed over.** A section with nothing to choose, such as a
    cloud's fixed 40 mm Thickness, is never opened in turn.
  - **Where a form starts:** at the first answer still to choose, the one the
    Place note names. With nothing left to answer, every section is closed.
    It starts again whenever the product changes.
  - **Only this form** works this way, and not Ceiling zone or Product. The
    editors of a placed set (the pencil, Isolate, group editing) keep their
    whole forms: `Field` is a step only inside `<Steps>`. A question that would
    otherwise show nothing, or only a unit, gives a `summary` for its closed
    header.
- **The Tool panel** comes after Background, near the end of the sidebar, and
  scrolls with it, as asked ("place tool section at the bottom"). Only Layout
  presets and the shortcuts follow it. Each button has its name and a few words
  on what it does.
  - **Place** comes first, as the large button: full width, in larger type,
    with *Click the ceiling to add a set* beside its name on the same line.
  - **It is never seen waiting.** The panel appears only once every answer is
    given (see *Nothing below an unanswered question*), so Place is always
    ready when it shows. Its old note, one very small line such as
    *8 still to choose — Shape next*, is still in the code but cannot show
    while that gate stands. The form's open section, saying *Choose…*, does
    its job now.
  - **No Select button,** as asked: "remove the select button from the tool
    section". Selecting is what you are doing whenever you are not placing,
    so it needs no button. You leave Place with Esc, or with the notice's
    **Exit Place** (below).
  - **Drag to select** (*Box several*) is smaller, under Place. It makes a
    drag on bare ceiling draw a selection box instead of turning the camera.
    Click it again to turn it off, which was the Select button's job.
  - **In Place, a notice at the top of the canvas** says *You're in Place
    mode — press Esc or* with an **Exit Place** button, like Preview's notice
    (`ui/PickNotice.jsx`). Preview's and Space's notices come first when they
    apply: only one shows at a time.
    - **It keeps clear of the BOM totals** along the top-left. Where the two
      would meet (a narrower window, a longer total), it drops below them, and
      below the Current product card too if it would reach that. Where there
      is room, it stays level with the totals. Preview's notice does the same.
    - **And of the selection bar**, top right. Placing a set selects it while
      Place stays on, so both are up together, and on a laptop-width window
      they met. Where they would, the notice drops just below the bar; on a
      wide screen they sit side by side.
  - **Compact.** The padding is tight, and the panel trims its own (`dense`
    on `Panel`), so the whole panel is 132 px.
  - **It no longer folds when you scroll.** It did while it was pinned to the
    top. As the last section, reached by scrolling to it, folding would only
    hide its descriptions.
  - **Drag to select is selecting with the box armed.** At most one of the two
    buttons is lit; neither, when you are selecting with the box off. Leaving
    Place goes back to the box as it was.
- **Place** by clicking the ceiling. Sets snap to 300 mm cells and centre on the
  cursor; a green/red ghost shows whether the footprint fits before you commit.
  Overlapping placements are rejected.
- **Move** by dragging, or nudge one cell at a time with the arrow keys. A drag
  is one undo step, not one per cell crossed.
- **Edit with the pencil.** Hover over a placed set and a chip appears on it:
  a pencil, its name and the design code of what it wears — *Hexagon cloud
  1200 · CL-04 Blue*, *Univic Strip 600 × 600 · Alpine Frost*, *WD-NC-05 +
  PF-NC-08* for a veneer tile, with *+1* when a block has an accent tile in it.
  Click **the pencil** and the editor opens **as a modal**, beside the set rather
  than on top of it, so every change is visible as it is made. Only the pencil:
  the name and code are a label that lets the pointer through, so a click or a
  drag on them is a click or a drag on the set underneath. The **pencil** sits
  on the middle of the set, with the label running off to its right. The middle
  of a set is always inside its outline on screen, so the pencil can be reached
  without the pointer ever leaving the model. Escape, the close button
  or a click on the scrim closes it; it closes by itself if the set is deleted
  or undone away.

  **Drag it by its header** to move it anywhere over the workspace, like a
  floating panel in Photoshop. It stays whole on screen: dragged at an edge it
  stops 16 px short, a window resize pulls it back in, and if it grows while
  low down (another tab, a field that opens more) it slides up rather than out
  of the window. A tab as tall as the workspace can only move across. A press
  that moves less than 3 px is a click, and the close button stays a button.
  Each opening starts beside its set again.

  **Zoom into view**, in its header beside the close button, as asked: "add a
  button that says zoom into view, which zooms into the model we are editing".
  - **What it frames:** the set being edited, or every set of the selection or
    group being edited.
  - **How:** the camera keeps the direction it looks from and comes in until
    they fill most of the view (`frameView` in `lib/views.js`). It measures
    the sets as drawn, rods and all.
  - **Beside the editor, not under it:** the editor stands beside the set, so
    the set is framed in the wider part of the view the editor leaves free.
  - **Either camera:** perspective comes closer; orthographic zooms. Asking
    again frames them again.

  **The set being edited stays lit**, as asked: "that model shouldn't be
  faded like the rest, it should be spotlit". With the editor open, everything
  else dims as it always did: the view, the other sets, the sidebar, the cards
  and buttons over the view, and the view cube. The set being edited (or every
  set of the group or selection being edited) keeps its own colours, along
  with its patch on the ceiling.
  - **The set as seen, not a region round it:** a set standing in front of it
    is still dimmed, and so is the view cube when the set is behind it. A
    column down from its box on the ceiling would have lit whatever stood in
    that column too.
  - **How:** the 3D view dims itself in WebGL everywhere the set isn't, and
    the rest takes the same tint, so the seams don't show (`lib/spotlight.js`,
    `three/Spotlight.jsx`).

  **There is no right panel.** Everything it held is in the modal, in two tabs:
  - **Edit**: the set's **Isolate** (the close-up view of that one set, which
    was called Focus; on every product but the Pebble; no box drawn round the
    model, as asked: "remove the red border for when models go in isolate";
    a fin picked out of a run is still marked in white, and a tile picked
    out of a block is still ringed. Its header has the Whole / Single switch,
    Paint and Done, and no Rotate or Reset view, as asked: "remove rotate and
    reset view from isolate mode". The view is turned by dragging, and frames
    the set afresh each time it opens, and for a switch to or from one part),
    Rotate / Duplicate / Delete, and the
    product's
    own fields. **Every field with several options to pick from is a
    dropdown here** (type, shape, direction, thickness, length, spacing,
    height, pattern, size, grid, range…), as asked: "if there are multiple
    options to choose, just use dropdown". Colour and fabric swatches stay
    swatches, and the sidebar keeps its buttons: it is the same fields, told
    by `DropdownChoices` (`ui/bits.jsx`) which way to draw. A greyed option
    says why on its row ("no model yet", "40 mm only"); a typed spacing or
    height that is none of the presets reads *Other — typed below*. If the
    pencil is on a set that is one of several selected (a group, a marquee,
    shift-clicks), Edit holds the group tools instead (group, rename,
    ungroup), plus the fields applied to all of them at once, as dropdowns
    too. The chip
    says so (*· 2 selected*).
  - **Schedule / BOM**: the bill of materials for the whole ceiling, with what
    the selection takes of it.

  **E** opens the editor on the current selection without hovering, for a
  keyboard or a marquee pick. While the editor is open the item shortcuts
  (arrows, R, D, Delete) are off, so Backspace on a focused button cannot delete
  the set being edited.

  The code is read off the schedule row, so the chip and the BOM cannot name
  one finish two ways. The chip is kept small (10/9 px type, a 20 px pencil) so
  it labels a set without covering it. It holds the hover while the pointer is
  on it, and leaving a set keeps it hovered for 220 ms (`HOVER_GRACE_MS`), which
  is what lets the pointer cross onto the chip at all. It is hidden while
  dragging, while Space-panning, in preview, and with the mask tool.
  - **The view behind the editor stays live** ("in the edit modal, keep the
    background things interactable too (plus fade)"). It is still dimmed, but
    only the dialog takes the pointer.
    - A drag on bare ceiling turns the camera; zoom and pan work as usual.
    - A click on another set edits that one, with the dialog staying where it
      is. The set being edited can still be dragged.
    - The sidebar, the view cube and the other controls over the view all
      work.
    - A plain click on bare ceiling closes the editor, as a click beside it
      always did.
- **Hold Space to pan** — left-drag translates the camera instead of orbiting,
  and the cursor changes so the mode is visible. While Space is held the ceiling
  and the placed sets ignore the pointer entirely, so a pan cannot place a set
  or drag one out of position. Right-drag still pans as well. Releasing Space,
  or the window losing focus, restores orbiting — the blur case matters because
  alt-tabbing away never delivers the keyup.
- **Only the left button acts** (`three/pointer.js`). Selecting and moving a
  set, placing one, Drag to select, painting, clearing the selection on bare
  ceiling, and picking a fin or tile in Isolate all take the left button. The
  right and middle buttons are the camera's everywhere, over a set too:
  right-drag pans, and the middle button or the wheel zooms.
  - Before this a right-drag on a set moved it, and a right-click in Place put
    a set down.
  - Each handler asks first and does not stop the event, so the camera still
    gets the press.
- **Rotate** in place (a cloud 45°, anything else 90°), **duplicate** into the
  nearest free slot, **delete**, and **undo** (see below). Rotate works on
  several selected at once too: see the selection bar.
- **Undo and redo keep history by memory, not by count** (`keptHistory` in
  `lib/store.js`). Each step is the whole ceiling written out, about the size
  of its saved file: 4–15 KB on the shipped layouts, about 70 KB on 300 sets.
  - **How much:** at least 40 steps, as it always was; past that, as many as
    fit in 50 MB (about 4,000 steps of a 68-cloud ceiling, 700 of a 300-set
    one); never more than 10,000.
  - **Why not unlimited:** measured, nothing gets slower with depth, but the
    memory grows with every edit until a reload. Undo history is not saved
    anywhere (drafts, links, the browser): a reload starts it again.
  - **One step per gesture** (`lib/gesture.js`). A slider drag, an arrow key
    held on a slider or in a number box, and an arrow held on a selected set
    are each one step, so one Undo takes the whole movement back. A slider
    drag used to take a step per pixel (61 for one drag of a cloud's
    Suspension height), which pushed out the whole 40-step history and took
    sixty presses to undo. Separate presses and drags are still a step each.
- **Edit one fin** — in a catalogue set or inside an imported model. Click it in
  the 3D view or pick it by number: finish, drop, shift along the run, rotation,
  or hide it entirely. Each shows as its own line in the schedule, and a hidden
  fin drops out of the quantities.
- **Obstruction mask** — paint cells blocked by lights, sprinklers, HVAC or
  beams. Nothing places on them and auto-fill skips them.
- **Univic Strip** — a ceiling-tile range on the same 600 × 600 lay-in tile
  the CT ranges use. It asks for a **Style**, then a **Colour**.
  - **The styles** are Single Groove and Double Groove, in 16 colours each.
    They come from
    `assets/textures/ceiling-tiles/univicstrip/panels/<style>/<colour>.jpg`.
  - **No square styles.** Square (the single groove laid in alternating
    squares) and Double Square (the double groove the same way) were supplied
    but are not offered. Their folders stay on disk, untouched, and are left
    out by `PANEL_STYLES_WITHDRAWN` in `build-manifest.mjs`. A ceiling saved in
    one comes back in the same groove laid straight, colour kept: *Square ·
    Merlot* is *Single Groove · Merlot*, and *Double Square* becomes *Double
    Groove* (`PATTERN_STYLE_RENAMED` in `lib/tiles.js`).
  - **The panel photos** are 814 × 1900 px, a 600 × 1400 mm panel. Each tile
    wears a 600 × 600 cut of one: the panel's full width, and a square of its
    length from the middle.
  - **The Style is a text dropdown** ("Choose a style…"), and the Colour is a
    grid of pictured chips. Changing style keeps the colour, and the Colour
    field waits for a style.
  - **The code** is the style and colour together, for example
    *Single Groove · Monarch Oak*. That is what the BOM and the hover chip
    say.
  - **Older ceilings.** The panels replace the single 600 × 600 photo, so a
    ceiling saved in the old *Alpine Frost* comes back as *Single Groove ·
    Alpine Frost*.
  - **Adding more.** Drop a photo into a style folder and it is a colour, with
    no restart.
  - **Where it is listed.** The machinery is the printed families' own, but
    the range is not printed artwork, so it is listed among the ranges rather
    than under "— printed —".


  The supplied 12-tile block model (`Ceiling Grid Univic Strip.fbx`, tiles of
  1265 × 1289 mm) is set aside rather than deleted: still loadable as the
  hidden type `univicstrip-block`, and still tested. It matched no panel size
  the range is sold in, and it wore Wood Classic's veneers. Univic Strip was a
  baffle series for a day before this; it is not one now.

- **The tile panel asks in the client's order:**
  1. **Ceiling dimensions** — the Ceiling zone panel (width, length, and
     ceiling height while Walls is on). It is one zone shared by every
     product.

  The sidebar reads **Ceiling zone → the product's fields → Background →
  Tool** for every product. The product itself is chosen over the canvas's
  top-left corner (see *The product is chosen over the canvas's top-left
  corner*). The layout presets are a carousel along the bottom of the canvas
  (see *Layout presets, a carousel along the bottom*).
  2. **Tiles X × Y** — two typed boxes with axis icons, no − / +. The arrow
     keys still nudge them.
  3. **Grid type** — one dropdown: Tegular 15 mm, Tegular 24 mm, Silhouette
     15 mm.
  4. **Grid colour** — black or white, with "The grid is for visualisation
     only and is not supplied." under it. The same line is printed under the
     BOM on the downloaded sheet whenever there are tiles. The grid is never
     on the schedule.
  5. **Tile size** — 600 × 600 or 600 × 1200. The long one is still keyed
     `1200x600` in files; only the label changed.
  6. **Thickness** — 12, 25 or 40 mm.
  7. **Range** — and its own options (base colour, perforation, artwork, sets)
     directly under it, only once a range is chosen.

  Because the range comes last, a range not made in the chosen size or board
  is greyed out in the list with the reason: Floral "600 × 600 only",
  Embossed "40 mm only". Changing the size or board under a range that no
  longer fits drops the range and its artwork, not the size. Changing the
  range keeps the X × Y count. Grid type and colour are per block, like every
  other answer. The edit modal asks the same questions in the same order.
- **Three grids: Tegular 15 mm, Tegular 24 mm and Silhouette 15 mm**, each at
  600 × 600 and 600 × 1200, in black or white. The grid models are the three files in
  `assets/models/ceiling_tiles/new/`, and the tile blocks hang from that
  folder's `Suspension Rod.fbx`, four to a block.
  - **Why they are re-cut.** Each supplied file is one cell, and none is set
    out to 600. Their rail centres measured 660 × 644, 655 × 631 and
    669 × 646 mm, with 665 × 639 panels and 14.2 / 23.8 / 15.4 mm tees. On a
    ceiling, tiles repeat at the rail centre line (neighbours share a tee),
    so that is the dimension that has to be 600.
  - **What the re-cut does.** `scripts/fix-tile-models.mjs` keeps each file's
    own tee profile and board, and rebuilds the setting-out:
    - rail centres on an exact 600 / 1200 module;
    - tees at their nominal width;
    - a 595 × 595 (1195 × 595) panel;
    - a planar texture map. The supplied panel's was turned 180°.

    The 1200 × 600 is the same cell lengthened, which a straight tee survives
    unchanged.
  - **Where the output goes.** The cut writes to `corrected/`, which the app
    prefers; the supplied files are never touched.
  - **It reruns itself.** The catalogue builder re-cuts any file in `new/`
    newer than its output, so replacing a grid file there is all it takes.
  - **Silhouette** is a 15 mm tee with a reveal, offered as its own grid. Its
    thin black reveal strips are told apart from the tees by depth, so they
    don't skew the measured module or tee width.
  - **The rod** is 828 mm on an 11.8 × 12.8 mm section, modelled standing, and
    scaled to the block's hanging height. It replaces `Grid Support.fbx`,
    which stays on disk.
- **Wood Classic and Perforation are two ranges.** They are the same lay-in
  tile, veneers and models, offered as two choices in the Type list:
  - **Wood Classic** is the veneer alone. It asks for a Base colour and never
    a perforation; a single tile of it is offered veneers only.
  - **Perforation** is the veneer with a perforation printed over it, so it
    asks for both.

  They used to be one range that always asked for both. Switching between
  them keeps the veneer: going to Wood Classic drops the perforation, and
  going to Perforation asks for one.

  **Saved ceilings keep their holes.** Every file, saved layout, share link
  and session written before the split (schema 3 and older) holds its
  perforated tiles as Wood Classic. On load, `migrateTileParams` opens any
  Wood Classic tile carrying a perforation — on the block or on one tile — as
  **Perforation**, before reconcile can drop it. Files written since (schema 4)
  are taken at their word.

- **Printed tile families** — CT1 Artwork, CT2 Arabic, CT3 Heritage, CT4
  Ornamental, CT5 Floral, CT6 Embossed and CT7 HeraBoard, each a Type of its
  own beside Wood Classic. A printed tile's face is ONE image, so the range
  asks for a Pattern and nothing else: no base colour under it, no perforation
  over it. 595 mm square, one size.

  **The families are read off the folders**, not listed in code:
  `assets/textures/ceiling-tiles/CT<n>/CODE_595x595.jpg`, scanned into
  `patterns.json` by the API's catalogue builder. Drop a family's artwork in and
  it is a range with no code written — and no restart — which is how CT6 and CT7 arrived. An empty
  folder is not a range. Only their selling names live in code, because a
  folder called CT2 does not know it is the Arabic range.

  **A code is the filename without its size suffix**, not the part before the
  first underscore. Wood Classic can use the simpler rule because its names are
  `WD-NC-05_595x595`; CT5 supplies four files per design named
  `CT5-NC-01_1_595x595` … `_4`, and splitting on the first underscore would
  give all four the code `CT5-NC-01` — four textures collapsed into one, three
  of them unreachable.

  **Floral comes in sets of four.** Those four files are the quarters of one
  design, and the pattern only appears when they are laid 2 × 2 in reading
  order: `_1` top-left, `_2` top-right, `_3` bottom-left, `_4` bottom-right.
  The picker shows them that way:
  - Each design is **Pattern 1 … Pattern 5**: its four panels in a square,
    lettered **A B / C D**, with a small gap between them.
  - Click a panel to use just that one.
  - Under each square is a **Use all 4** button. Hovering it closes the gaps so
    the four slide together into the pattern. Clicking it picks the whole set.

  A whole set:
  - **Placing it.** One click puts the set down as one 2 × 2 block that moves
    and turns as one, each tile wearing its own quarter.
  - **A bigger block repeats it.** Raise the Tiles setting and every 2 × 2
    from the top-left is the whole pattern. An odd count ends on half a set
    at the far edges.
  - **The schedule.** It lists one line per panel, named as the picker names
    it: `600×600 · CT5-NC-01_3 · Pattern 1 · C`.
  - **One tile on its own.** In the editor, a tile can be given any single
    panel, which wins over the set.

  Sets are read off the codes (`<design>_1` … `_4`), so any family supplied
  that way gets the same treatment. The edges of a set do not wrap perfectly
  in the artwork itself (`_2` to `_1` and `_4` to `_2`), so a repeated
  pattern shows a soft join every two tiles. That is in the files.

  **Which way up.** A tile's u runs along +x and its v along +z (measured on
  placed faces), and the artwork is flipped at decode so the top of each image
  is at the block's +z edge, which the Below view shows at the top. So the
  set's A B row is the +z row, and the editor's tile chips are drawn the same
  way, +z row on top.

  **Printed artwork used to render as a mirror image.** three.js ignores
  `flipY` for an ImageBitmap, so every printed tile showed its file turned over
  top to bottom. That was invisible on a symmetric medallion, and it was why a
  Floral set would not meet. The fix is the one Cloud Series already had: flip
  at decode, `flipY` off. Wood Classic goes through a canvas, which three.js
  does flip, so it was always right and is not flipped twice.

  **A range may be pressed in more than the square panel.** Embossed is also
  made as a 600 x 1200 board — which this catalogue calls 1200 x 600, because
  `applyTileModels` keys every grid file LONG EDGE FIRST and carries the other
  orientation as a quarter turn. `Grid_600x1200` and `Grid_1200x600` are the
  same panel; a placed tile is turned rather than being a different size.

  **The artwork is laid at true scale, never stretched.** Every file supplied
  is drawn for a 595 square, and there is no 2:1 artwork. On a longer panel it
  repeats along it at the size it is printed, so a 1200 x 600 Embossed tile
  carries two medallions rather than one stretched into an oval. The texture
  cache keys on the panel as well as the code, because the same artwork is two
  different textures on two different boards.

  **A range may be made in fewer boards than the catalogue sells.** Embossed is
  a moulded 40 mm board and comes in nothing else — the Embossed BAFFLE says
  the same in its own entry, which is what makes it a property of the product
  rather than a rule about tiles. `thicknessesForType` is read by the panel and
  by `reconcileTile` both, so a board the range is not made in cannot survive
  by being set from somewhere else, and switching to it drops one that does not
  apply. A range that narrows nothing is offered all three.

  **The range is a dropdown**, not a grid of buttons. Three ranges fitted two
  columns; ten do not, and seven of those ten arrived by dropping folders in,
  so the list grows again whenever artwork does. The printed families sit under
  a `— printed —` caption inside the list, shown only when both kinds are
  present.

  **View in detail** sits under the list, beside the range's hint ("veneer
  lay-in tile"). It opens the range viewer (`ui/TileRangeViewer.jsx`), a big
  modal with every range and every print in it, as asked.
  - **Every range, with its own faces:** Wood Classic's 8 veneers,
    Perforation's veneers and 12 perforations, Univic Strip's 32 colours under
    their two styles, and each printed design. Floral shows as its sets of
    four, with Use all 4 as in the sidebar.
  - **One scroll.** The ranges run one after another, listed down the left;
    click one to jump to it. It opens at the range already chosen.
  - **A click picks at once.** The range and that face change in one go,
    through the field's own `onChange`, so the sidebar (or the editor of a
    placed block) shows it behind.
  - **Stays open until Done, ✕, Escape or a click outside**, so several
    prints can be tried in turn. Escape closes only the viewer, not the editor
    behind it. When it closes after a pick, the sidebar's form moves on to the
    face chosen.
  - **A range not made in the chosen size or board is greyed,** with why
    ("40 mm only" for Embossed at 12 mm). Its prints can be looked at but not
    picked.
  - **Its pictures are web copies** from `scripts/build-tile-previews.py` (see
    Assets). A face with no copy falls back to the sidebar's small thumbnail.

  **One texture per artwork, not per block.** A printed block is a single tile,
  so a field of them asks for the same picture once per block; the cache that
  Wood Classic has had since it was twelve tiles sharing one panel matters more
  here, not less. A printed face is also matter than a veneer — at the veneer's
  sheen the nearest, most directly lit tile blew out to white with its artwork
  on it.

- **Fill rest of the ceiling / Fill whole ceiling** — two buttons under every
  product's X × Y in the sidebar (the tiles' too), as asked: "near the x y
  section, there should be two buttons - fill rest of the ceiling, fill whole
  ceiling". Decided with the user:
  - **Laid as the X × Y lays them:** edge to edge, each turned as the brush
    is, and baffle runs keeping their own fin spacing between runs (`xyStep`
    in `lib/store.js`, which the X × Y's `brushBlock` uses too).
  - **Fill whole ceiling replaces everything** on it.
  - **Fill rest of the ceiling** lays one regular grid across the whole
    ceiling and skips the places a set, or an obstruction, is in the way of.
    So the new sets stay in line with each other, and a whole fill and a
    rest fill share the same grid.
  - **The grid** is the most that fit, centred on the ceiling, on the 100 mm
    step a dropped set snaps to.
  - **Tiles** are laid as modules on the ceiling's module lattice (the one a
    placed block snaps to, so filled and placed tiles share their tees). The
    free modules are gathered into blocks of at most 16 a side, split evenly,
    so a 33-module run is three of 11 (`fillPlacements`).
  - **What you get:** one undo step; the new sets land as one group, or each
    on its own if **Ungrouped** is chosen above the buttons (see below), and
    are selected; a line under the buttons says what was done ("Filled the
    rest: 24 runs", "No room left for another run"). Tile blocks always fill
    as one group: the choice isn't offered beside their buttons.
  - **Faded until the product is fully chosen,** like Place, with the next
    question in the tooltip.
  - **A known fault, not from this:** a Fly or a Pebble turned a quarter
    already had its footprint the wrong way round (its own size and the grid
    both turn it). The X × Y and these fills inherit that; it's flagged to be
    fixed separately.
- **Clouds X × Y** — the first field in the cloud panel: two typed boxes with
  axis icons, the same as the tiles' Tiles X × Y, from 1 to 12 each way. A
  click then places X × Y clouds at once.
  - **Separate clouds, one group.** Each is its own cloud: its own BOM unit
    and its own DXF outline. They land as one group, so they move, turn and
    delete together. Ungroup to move or edit one on its own, or choose
    **Ungrouped** before placing (see below).
  - **Edge to edge, with no gap.** Each cloud is a footprint from the next. A
    cloud turned 45° is stepped by the box it takes once turned, so turned
    clouds never overlap.
  - **The preview shows each cloud.** The placement preview draws a patch per
    cloud, from the same helper the click uses (`brushBlock` in the store), so
    what you see is what lands.
  - **All or none, one undo.** If any of the block would not fit, nothing is
    placed. One Ctrl+Z takes back the whole block and its group.
  - **On the brush only.** A placed cloud has no count of its own, so the
    pencil's editor and group editing do not show X × Y.
- **X × Y for every product,** as asked: "the xy thing needs to be added for
  all products". Baffles (**Runs X × Y**), Fly (**Fly X × Y**) and Pebble
  (**Pebble X × Y**) have the clouds' field now, first on their form.
  - **Always open,** as asked: "the x y thing is collapsed by default in all
    the products, we don't want that". It is pinned: its two counts always
    show, with no header to fold it by, while the other questions open and
    shut beside it. Answering a question moves on to the next question,
    never to the X × Y. The same goes for a tile block's **Tiles X × Y**.
  - **The same rules:** separate sets in one group (or none, see below); all
    or none; one undo; the preview a patch per set; on the brush only.
  - **Baffle runs keep their spacing.** Side by side, two runs stand a fin's
    spacing apart, so the fins stay evenly spaced across the lot; edge to
    edge, two runs would stand fin against fin. End to end along the fins
    they meet. Fly and Pebble go edge to edge, as clouds do.
  - **A new baffle type keeps the count:** the X × Y is asked above the
    type, as a tile's count survives a change of range.
  - **One field and one rule:** `ui/XYField.jsx` (the clouds use it too) and
    `lib/xy.js`. A ceiling tile's X × Y stays what it was, the tiles in its
    own block.
  - **Answered from the start (1 × 1),** so its section is folded to a
    header saying what one click places ("1 run"); click it to change.
- **Grouped or Ungrouped,** as asked: "when multiple models are place together
  through x y functionality, we want to give user either the option to keep
  them grouped or in ungrouped manner". Two buttons under the X × Y counts,
  **Place them: Grouped | Ungrouped**, above the fill buttons.
  - **Grouped**, the default and how it always was: the sets land as one
    group, so they move, turn and delete together. Ungroup frees them later.
  - **Ungrouped:** the same sets in the same places, but each on its own from
    the start, so each one can be dragged away by itself with no Ungroup
    first. No group is made, and a group already on the ceiling is left as
    it is.
  - **Either way** all of them are selected once placed, and one undo takes
    the lot back. Dragging one of an ungrouped lot moves that one only.
  - **The fill buttons follow it** for clouds, baffles, Fly and Pebble.
    Ceiling tiles have no such choice: a tile's X × Y is its own block, and
    a tile fill is still one group.
  - **One choice for every product, remembered per viewer** (in this
    browser), not saved in the design. It is how sets are placed, not what
    they are (`xyGrouped` in `lib/store.js`, `ui/XYField.jsx`).
- **Cloud thickness** is fixed text, *40 mm*, not a dropdown. Clouds are made
  in one thickness, so there is nothing to choose.
  - **Where it shows.** The same text is in the sidebar, the pencil's editor
    and group editing.
  - **Still on the order.** It is still the cloud's stored thickness, so the
    BOM and the schedule still say 40.
  - **Before a size is chosen** it dims with the fields round it, but it never
    says "Choose size first", because it asks for nothing. Series, the next
    real question, says it instead.
- **Cloud Series has View in detail**, as the tiles' Range field does, as
  asked: "For the Cloud Series as well, keep the 'view in detail' CTA". It sits
  under the Series list beside what the range holds (*4 designs × 4
  colourways*), in the sidebar and in the editor, and only while the series
  is Cloud Series. Designer Textiles has its own colour-first picker.
  - **A big modal** (`ui/CloudSeriesViewer.jsx`) with every design (CL-01,
    CL-03, CL-04, CL-05) in every colourway, one scroll, the designs listed
    down the left to jump to. It opens at the design already chosen.
  - **Pictured in the cloud's own shape,** as the sidebar's design chips are:
    a hexagon cloud sees hexagons. The pictures are 480 px previews on the
    white the artwork was drawn on (see Assets).
  - **A click picks at once:** the design and colour together, the same code
    (*CL-03_Green*) the sidebar's two pickers write, so the cloud behind shows
    it.
  - **It stays open until Done, ×, Escape or a click outside,** so colourways
    can be tried in turn. Escape closes only the viewer, not the editor
    behind. Closed after a pick, the sidebar's form moves on past the Design
    the pick answered.
- **Pebble** — a product placed like the Fly: one fixed assembly, chosen
  under Add product.
  - **What it is.** Eight felt pebbles on two rails, 2,207 × 1,100 mm in plan
    and 370 mm deep, hung from four fixings.
  - **Squared to the grid.** The supplied model is drawn turned 5.00° in plan:
    both rails run at 5° to x, and the cross pieces at −85°. So it sat askew on
    the grid, and its footprint was the 2,233 × 1,112 box of the turned
    assembly. Asked for as "the pebble model is kinda tilted, can we straighten
    it".
    - **How:** it is turned back by the rails' own angle as it loads
      (`pebbleYawOf` in `lib/pebble.js`), read off the geometry rather than
      written down, so a file drawn square needs no turn. The manifest measures
      the squared Pebble for its footprint.
    - **Measured, not counted:** the angle is the major axis of the longest
      non-pebble part's surface, each triangle weighted by its area. Counted
      by vertices, the simplified build read 5.014° and the supplied file
      5.000°; weighted, both read 5.000°.
    - **Only about the vertical:** six of the eight pebbles are level to a
      hundredth of a degree. Two lean 0.39° and 1.18°, as drawn. The rails fall
      0.125° along their length; levelling that would tilt the level pebbles
      instead.
  - **What you choose.** A **series**, then a colour of it:
    - **Solid Coloured PET**, the 44 colours the PET baffles come in, which
      is where every Pebble starts; or
    - **Designer Textiles**, the Fly's cloth: the same ten FB3 shades the Fly
      is offered in, asked for as "in fly series, there are some textures, can
      you apply the same textures for pebbles too"; or
    - **Statement Solution**, which is the **presets**: finished designs
      with a Statement Solution texture on every pebble, chosen as a whole
      and locked once placed (see *Presets* below). Offered only before
      placing; a placed ordinary Pebble's editor offers the first two.

    No colour is chosen for you, and a colour doesn't carry over to the other
    series. Then the suspension height: 50–2000 mm from the slab to the top of
    the assembly, 350 by default, the same as the Fly. Once placed, any pebble
    can have a colour of its own, of the Pebble's series (below).
  - **The cloth** is cut from the same 1200 × 2800 mm sheet a Fly's wing is,
    at true scale, so a Pebble and a Fly in one shade match. The supplied
    model's own UVs can't take a picture, so the loader lays new ones: the
    cloth flat across the Pebble by plan, a metre to a metre (`planUv`,
    `PEBBLE_CLOTH`). The Pebble's long side runs along the sheet's and fits it
    whole, centred, so all eight pebbles come from one sheet with no seam
    through any of them. A pebble in a shade of its own is cut from that
    shade's sheet at the same place. The white edge band stays white. While a
    sheet loads, a pebble shows its shade's flat colour. Pebbles read the ten
    shades off disk, as the Fly does.
  - **Statement Solution is the presets, for now.** Asked for: "put them
    all under statement solutions for both pebble and fly … the finishes we
    already have in statement solutions — we dont want that for now". So
    the series is the presets alone, for the Pebble and the Fly, and the
    hand-picked textures described below are not offered anywhere: not in
    the panel, not in the editor's plan, not by the paint tool
    (`PEBBLE_OWN_FAMILIES`, `FLY_OWN_FAMILIES`).
    - **A Pebble or Fly mixed by hand before** — in a saved layout, say —
      is reset when it is read, as the user chose: a Pebble to Solid PET
      Dune, a Fly to Designer Textiles FB3_Neutral_11, their parts' own
      colours with it (`PEBBLE_RESET_FINISH`, `FLY_RESET_FINISH`). So is one
      wearing a preset since withdrawn. Height, turn and size are kept.
    - **The layout cards "Sunwashed" and "Woodland row"** are gone: they
      placed Pebbles mixed by hand. The Pebble keeps Pebble field, Pebble
      drift and Centre cluster.
    - **`ui/StatementPicker.jsx` is kept, unused,** for when the hand-picked
      textures come back. It is not in git. Its header says how to bring it
      back.
    - **What follows describes the textures themselves.** They are still
      how the presets are drawn, ordered and loaded.
  - **Statement Solution**, the Pebble's third series, as first asked: "i
    have put some textures of pebble in textures/pebble folder, please check
    and apply" (`lib/pebbleStatement.js`).
    - **What it is.** 14 collections (Aged Ink, Botanical Rhythm, Sunwashed,
      Woodland…). Each is one print in two to four cuts plus the two or three
      plain fabrics made to go with it: 63 textures in all. The Pebble's own
      product shot is Sunwashed: one pebble in the print, the others in rust
      and straw.
    - **Mixed by hand** — *withdrawn for now, see above.* The textures were
      offered like colours, as image swatches under each collection's name,
      asked as the **Texture**: one dressed the whole Pebble, then any pebble
      took another of the series, in the editor or with the paint tool.
    - **A fabric** goes on as the cloth does: a 1200 × 2800 mm sheet, laid
      flat across the Pebble at true scale.
    - **A print** is a picture of one pebble's face, so it is laid on each
      pebble alone, centred on it. All at one scale: the square is as wide as
      the biggest pebble is across, so that one fills it and a smaller one
      shows its middle (`pebblePrintSide`, `pebblePrintFit`).
    - **Pebble first,** decided with the user, and since "ok same like
      pebble" the Fly's too (see below).
    - **Codes can repeat across series.** FB3_Blue_2 is one of the Fly's ten
      and in Circular Rhythm too, so a Pebble's finish is always looked up in
      its own series.
    - **On the schedule,** a mixed Pebble is one line with its pebbles counted
      by texture (*5 WP-OR-01 A, 1 FB5_Rust_3, …*), as for any mixed Pebble.
  - **One pebble at a time**, as asked: "edit individual pebble, paint
    individual pebbles using the paint option". Decided with the user:
    - **Colour only.** Height, turning and fixings stay the whole Pebble's.
      A pebble's own colour is kept in `params.pebbleOverrides`, by its number
      (0–7, the same pebble every load), and only while it differs from the
      Pebble's. It is of the Pebble's series: another PET colour on a PET
      Pebble, another of the ten shades on a textile one. (A preset's
      pebbles aren't picked at all.) One pebble can't
      change series, as one tile can't change range; painting it with the
      other series says so, and paint the whole Pebble to change it.
    - **Painting, on the ceiling.** With the paint tool, a **left click**
      paints the pebble under the pointer, which is lit while the pointer is
      over it. A **right click** paints the whole Pebble. A right drag still
      pans, and a left click over a gap says how to paint the whole. In Pick,
      a left click takes that pebble's colour.
    - **Editing, in the pencil's editor.** First in the editor, above Rotate
      and the Pebble's fields, a small plan of the eight
      (`ui/PebblePicker.jsx`), each in its colour and numbered. It is 180 px
      along its longer side, whichever way the Pebble is turned, with its note
      beside it, as asked: "this section needs to be at the top of the modal
      and smaller". Click one to choose it; it is lit on the ceiling too. Its
      colours open straight under the plan; pick one, or *Back to the
      Pebble's colour*. The plan is seen from below, the front of the room at
      the top, the way the room sees it (measured against the Home view).
    - **A new colour for the whole Pebble** clears the pebbles' own, whether
      it comes from the editor, a group's edit or the paint. One Undo brings
      them back.
    - **How the pointer finds a pebble:** each pebble's outline is worked out
      once as the model loads (`pebbleOutlines`), and the pointer's ray is met
      at each pebble's own height (`pebbleOnRay`), so no triangle is tested.
  - **Presets**, as asked: "we have to make presets which will not be
    editable, users can still move or remove them". Each one was supplied as
    a picture of the Pebble with a texture marked on every pebble
    (`lib/pebblePresets.js`, `ui/PebblePresetPicker.jsx`). First a fourth
    series of their own; now they **are** Statement Solution (see
    *Statement Solution is the presets* above).
    - **The presets:**
      - **Sage & Slate**: FB-PT-58, FB2_Blue_2, FB-GR-08 and the WP-YL-01
        print's two cuts, from the collection of that name.
      - **Earthbound**: cream TP-NE-14 on pebbles 1 and 5, rust FB5_Rust_5
        on 3, 4 and 7, and the WP-OR-02 leaf print on 2, 6 and 8 (cut A on 6,
        cut B on 2 and 8), from the collection of that name.
      - **Earth & Form**: cream FB-NE-06 on 1 and 6, rust FB3_Rust_1 on 3
        and 8, pink TP-PK-01 on 4, and the AB-NC-15 print's three cuts, A on
        2, B on 5 and C on 7, from the collection of that name.
      - **Woven Check**: taupe FB-BR-04 on 2 and 7, grey TP-GY-03 on 4 and
        5, and the WP-RD-01 check on 1, 3, 6 and 8 (cut B on three, cut D
        on 8), from the collection of that name.
      - **Soft Slate**: brown TP-GY-01 on 2, 4 and 8, cream FB3_Grey_2 on 3
        and 6, and the AB-NC-12 print on 1, 5 and 7 (cuts A, B and C, one
        each in pebble order), from the collection of that name.
      - **Garnet Check**: cream TP-NE-14 on 2 and 6, rust FB3_Rust_1 on 4
        and 8, pink TP-PK-01 on 5, and the WP-RD-02 check on 1, 3 and 7
        (cut B on 1 and 3, cut A on 7), from the collection of that name.
        Its source folder is spelt "Granet Check".
      - **Deep Current**: grey FB-GY-07 on 1, 6 and 8, navy FB2_Blue_2 on 2,
        4 and 5, and the FB-PT-43 zigzag, cut B, on 3 and 7, from the
        collection of that name.
      - **Woodland**: teal AB-BL-01 on 1, 5 and 7, sage FB-GR-16 on 3 and 6,
        and the SR-NC-03 stripes on 2, 4 and 8 (cut B on 2, cut C on 4 and
        8), from the collection of that name. It is not the layout
        carousel's "Woodland row", which stays as it is.
      - **Aged Ink**: brown TP-GY-01 on 1, 6 and 8, mustard FB-BR-06 on 3
        and 7, and the SR-NC-06 ink-band print on 2, 4 and 5 (cut B on 2,
        A on 4, C on 5), from the collection of that name.
      - **Botanical Rhythm**: olive FB1_Green_7 on 2 and 4, grey-green
        FB-GR-08 on 3, 6 and 8, and the AB-GR-03 ring print, cut C, on 1, 5
        and 7, from the collection of that name. Its source folder is spelt
        "Botanical Rythmn".
      - **Circular Rhythm**: navy FB3_Blue_2 on 2 and 6, grey FB1_Grey_7 on
        4 and 5, the blue AB-BL-03 rings on 1 (cut A) and 8 (cut B), and
        the grey AB-GY-03 rings on 3 (cut A) and 7 (cut B), from the
        collection of that name. Its source folder is spelt "Circular
        Rythmn".
      - **Sandstone Ripple**: light cream FB-NE-18 on 2, 4 and 7, mottled
        cream TP-NE-14 on 3, 6 and 8, and the AB-NC-11 ripple on 1 (cut A)
        and 5 (cut B), from the collection of that name.
      - **Dusk Grain**: grey-blue FB-BL-17 on 2, 4 and 7, dark slate
        FB-PT-75 on 3, 6 and 8, and the SR-NC-04 streak print, cut B, on 1
        and 5, from the collection of that name. The picture's dark pebbles
        are bluer than FB-PT-75, the collection's only dark plain; its own
        texture was kept, and the user was told.
      - **The four Fly designs** below were made here and are drawn by this
        code, but they are the Fly's: "all these four are of fly". Their
        cards are in the **Fly's layout presets** (see *Layout presets*), not
        in this panel, which offers only the thirteen above.
      - **Flower · Pale Blue** and **Flower · Mid Blue**, asked for as ("in
        pebble presets on the bottom … the model is flower"). Each is
        one fabric on all five wings of the **Flower**: TP-BL-03 (#c1cfe1)
        and TP-BL-01 (#789ac1), in the order the picture gives them.
        - **The Flower is the helper FLY folder's** "Direct Surface
          Mounting" Flower: five felt wings round a centre, 1,359 × 1,340 mm,
          147 mm deep. The picture's five angular pieces match it outline
          for outline. They are not the Pebble Flowers beside it, which are
          eight or more round pebbles.
        - **A second Pebble model, worn only by these presets**
          (`PRESET_MODELS` in `lib/pebblePresets.js`). A new Pebble is
          still the Pebble. A Pebble that leaves the preset for a series
          goes back on the Pebble, so there is no Flower in PET.
        - **Named for the Flower:** "Flower · Pale Blue" on the card's
          hover, in the panel, the editor, the parts list and the paint
          tool's refusal, which says its wings keep their textures. The
          card counts "5 wings · 1 texture".
        - **Placed from the Fly's layout presets,** not from this panel (see
          above).
        - **Each wing cut from its own place on the sheet.** The Flower is
          1.34 m across both ways and a fabric sheet is 1.2 m, so laid flat
          as the Pebble is, its outer 70 mm would wrap round, a seam across
          two wing tips. The five are cut side by side along the sheet's
          2.8 m instead, at the same true scale (`pebbleClothCuts` in
          `lib/pebble.js`). The Pebble still fits one sheet and is laid
          across it as before.
        - **It hangs on 2 mm wire,** one from each wing's fitting to the
          slab, as do the 2 and 3 Formations ("the suspensions are too thick
          in all the sets we did, they are suppose to be a wire").
          - A hanger is drawn as thick as the widest fitting at its place,
            and theirs is a 50 mm ceiling plate, so they first stood on
            50 mm posts.
          - Their models are marked `hanging: 'wire'` (`PRESET_MODELS`), and
            the loader draws their hangers `PEBBLE_WIRE_M` (2 mm) across
            from the same places (`wireHangers`).
          - The Pebble keeps its 13 mm threaded rods, and the Fly 4 and 8
            theirs.
      - **2 Formation · Olive Stripe**, after the Flower's two ("we will add
        another preset"). The helper FLY folder's **2 Formation**: eight
        wings in four pairs round a centre, 2,226 mm square, 96 mm deep. A
        Pebble model worn only by this preset, as the Flower is.
        - **The SR-NC-03 print** (cut B, the only one given) is on the four
          outer wings, 0, 3, 4 and 7. **FB1_Green_6** (#a4a272) is on the
          four inner ones.
        - **The print is turned with each wing,** as the picture has it: 122°
          on the top and bottom wings and 212° on the left and right. The
          stripes, the green wash and the dashed line fall where the picture
          has them, checked on a render. A preset can now turn its print on
          each piece (`turns`); a turned print is laid a little larger so it
          covers its piece at any angle (`pebblePrintReach`).
        - **More of the print's top shows,** as in the picture: the green wash
          and the first two dark bands. Each wing's middle sits on row 0.33 of
          the print from the top (`printRow`; the picture measures 0.26 to
          0.38), not its middle. At 0.33 every wing stays on the print.
        - **The olive is cut wing by wing** from its sheet, as the Flower's
          is. Eight wings are 4.4 m and the sheet is 2.8 m, so the cuts are
          spread along it and overlap, each wholly on the sheet.
        - **The name is mine;** the picture gives none. It is named for its
          two textures.
      - **3 Formation · Sea Mist**, last ("use the jpg files only, and put
        textures as shown (or try to mimic)"). The helper FLY folder's **3
        Formation**: twelve wings in four threes, 2,270 mm square, 100 mm
        deep. A Pebble model worn only by this preset.
        - **TP-GR-03** (#d1dcd6) is on the outermost wing of each three: 0,
          2, 9 and 11. **WP-NC-03 Panel B** is on the other eight. Both are
          the JPEGs as given.
        - **The panel is a picture, not a cloth:** sky, a green sea wash,
          then a whale, fish and coral, on one 1200 × 2800 mm sheet. The
          picture's wings show the wash alone, each darkening one way. So
          each is cut from the wash (`sheetAt`: 34% down and 32% across the
          panel). Turned as below, every wing stays clear of the sky's edge,
          the whale and the fish. This is a new kind of cut
          (`pebbleSheetFit`): a spot on the sheet, turned, at true scale.
        - **Each is turned so it darkens the way the picture's does.**
          - Measured off the picture by fitting each wing's shading. The
            panel itself darkens 11° off straight up there.
          - So a wing's turn is minus the picture's angle, less 11°.
          - Checked two ways: from the panel image itself, and on an unlit
            render. Every wing darkens within 9° of the picture's.
        - **Gentler than the picture.** At true scale the wash changes less
          across a wing than the picture's wings do, and the ceiling's
          light darkens it.
        - **The name is mine,** for its colours.
      - **Random · Sage Mosaic** ("the model for this is random 1").
        - **The model.** The helper FLY folder's Direct Mount with
          Extensions **Random**: thirty-two wings over a 2.9 m square, hung
          at heights of their own. There is a Pebble Random too, of round
          pebbles; the picture's angular pieces are the Fly's, outline for
          outline.
        - **Four plain fabrics, as the picture labels them:** FB-PT-58 (the
          beige weave, 8 wings), FB-GR-08 (olive, 7), TP-GR-03 (sage, 9) and
          FB1_Grey_1 (grey, 8).
        - **Which wing wears which was read off the picture by place.** Each
          wing's middle was set on the picture by the plan's own extent, and
          the colour there sorted into one of the four. All 32 middles fall
          on felt this way round; read the other way, five fall in the gaps.
          Checked by drawing every outline over the picture.
        - **Its card is in the Fly's bar** like the others. The cards are now
          made from every design on a model of its own, so adding a design
          adds its card. Hung on 2 mm wire.
        - **The name is mine.**
      - **Large Round · Evergreen** ("now this … the name of this
        model is large round").
        - **The model.** The helper FLY folder's **Large Round**, in its
          `Spiral` folder: eighteen wings on a 2.9 m spiral rail, each hung
          a little lower than the last, 709 mm from the fixings to the
          lowest. A Pebble model worn only by this preset.
        - **Two plain fabrics, as the picture labels them:** FB3_Green_4
          (dark green) and TP-GR-03 (sage), nine wings each, by turns round
          the ring.
        - **Which wing wears which.** The ring is nearly even all round, so
          by the wings' places alone the picture fits the model one way or
          its mirror equally well, and the two give opposite colours, one
          wing along. The wings' shapes decide it: drawn over the picture,
          the mirrored fit's outlines cover its pieces 68%, the other 58%.
          Mirrored is also how every Fly picture so far has related to its
          model (the room's view from below).
        - **Hung on ten 2 mm wires,** one from each of the rail's fixings.
          The file has eleven fixing parts at the top, but one is a piece
          nested inside the centre fixing, at the same spot.
        - **The name is mine,** for its colours.
      - **Small Round · Navy Zigzag** ("do this now").
        - **The model.** The helper FLY folder's **Small Round**, beside
          Large Round in `Spiral`: fourteen wings on a 2 m spiral rail in
          two halves, 744 mm from the fixings to the lowest wing. Hung on
          seven 2 mm wires.
        - **Two textures, as the picture labels them:** FB2_Blue_2 (navy)
          and the FB-PT-43 zigzag (cut B), by turns round the ring.
        - **This picture is the plan from above,** unlike the Fly 8's. A
          wing drawn by the app, seen from below and mirrored, lies on the
          picture's pieces 98%; unmirrored, 86%. The ring as a whole could
          not tell, because its fourteen wings are one wing turned round it.
        - **The zigzag turns with its wing,** as in the picture, where every
          piece is one textured wing copied round. Each zigzag wing is
          turned by its own turn in plan plus one turn (151.8°) read off the
          picture. On the render, every wing's stripes are within 5° of the
          picture's.
        - **The name is mine,** for its colours.
      - **Flow Wave Full · Blue Streak** ("model = flow/wave full").
        - **The model.** The helper FLY folder's chandelier **Flow Wave -
          Full**: six wings along a 3 m wave-shaped rail, hung on two wires.
        - **Three textures, as the picture labels them:** FB5_Blue_2 (navy)
          on the two end wings, the SR-NC-04 streaked print (cut B) on the
          next two in, and FB-BL-17 (grey-blue) on the middle two. The
          wings run 0 to 5 along the rail, and the picture reads the same
          from either end.
        - **The picture is the plan from above,** as Navy Zigzag's was: a
          rendered print wing, mirrored, lies on its piece 98%; unmirrored,
          86%.
        - **The print is turned** (65° and 245°, a half turn apart) so its
          dark streaks lie along each print wing as in the picture, within
          about 9°.
        - **The name is mine,** for its colours.
      - **Flow Wave Half · Toffee Stripe** ("now this", then "model is
        flow/wave - half").
        - **The model.** The chandelier folder's **Flow Wave - Half**: the
          six wings in two threes, each on its own piece of rail, hung on
          four wires.
        - **Two textures, as the picture labels them:** FB-BR-06 (tan) on
          four wings and the SR-NC-05 stripe on the middle wing of each
          three (1 and 4).
        - **The stripe is a sheet, not a print,** so a turned wing is cut
          from the sheet's middle (`sheetAt`), at true width: about 170 mm a
          repeat, a little wider than the picture draws them.
        - **The picture is the plan from above,** as the last two were
          (mirrored, a rendered striped wing lies on its piece 96%;
          unmirrored, 85%). Turned 343° and 163°, the stripes cross each
          wing within 1° of the picture's.
        - **The name is mine,** for its colours.
      - **2 Ring Rounded · Russet Check** ("model is 2 ring rounded
        fly").
        - **The model.** The bended folder's **2 Ring Rounded**: fourteen
          wings alternating between an inner ring rail and an outer one, on
          ten wires.
        - **Two textures, as the picture labels them:** the WP-RD-01 check
          (the full sheet) and TP-GY-03 (warm grey).
        - **Which wing wears which is decided by the rings.** On the
          picture every check piece is on the inner ring (radius 170–172
          against the grey's 202–204). So the check goes on the model's
          inner-ring wings (2, 3, 4, 7, 8, 10, 12) and the grey on the outer,
          whichever way up the picture is drawn.
        - **No turns:** a repeating check is laid as the cloth is, at true
          scale. Its squares are about 75 mm, bigger than the picture draws
          them.
        - **The name is mine,** for its colours.
      - **2 Ring Small Rounded · Rust Blush** ("model -2 Ring - Small
        Rounded").
        - **The model.** The bended folder's **2 Ring - Small Rounded**:
          twelve wings on two ring rails, on ten wires.
        - **Two plain fabrics, as the picture labels them:** FB-PT-61
          (pink-beige) on four wings and FB5_Rust_1 (rust) on eight. The
          label reads "FB5_Rust_1 2"; FB5_Rust_1 is the file in the helper
          folder.
        - **Which wing wears which is decided by the rings.** The model's
          wings straight out along its four axes (0, 5, 6, 11) are its
          furthest out (1.05 m). The picture's four FB-PT-61 pieces are its
          furthest out too, at the same four angles, followed round by the
          same pattern of radii.
        - **The name is mine,** for its colours.
      - **Way Flow Full · Sea Glass** ("lets do this now, try to match
        it").
        - **The model was not named.** Eight pebbles in a line, the middle
          two closest, is the helper Pebble folder's **Way Flow - Full**.
          Wavy Flow - Half's eight are two fours with a gap. Its parts are
          called pebbles ("8 pebbles"), not wings.
        - **Three textures, as the picture labels them:** TP-GR-03 (sage)
          on 0, 3 and 6; the WP-NC-03 Panel B wash on 1 and 5; FB3_Green_3
          (dark green) on 2, 4 and 7.
        - **Which end is which, by size.** The model's pebbles are small
          except 2, 4 and 7. Read left to right, the picture's dark green
          pebbles are those three; read the other way, they are not.
        - **The wash** is cut where the panel's pale sky meets its green
          wash (row 0.215, not Sea Mist's 0.34), so each pebble runs pale to
          dark as the picture's do. Turned 100° and 75° so each darkens the
          picture's way, within 2°.
        - **This picture is the view from below** (the dark pebbles'
          outlines lie on it 69% mirrored, 45% not), unlike the three before.
        - **The name is mine,** for its colours.
        - **Its card is in the Pebble's bar, not the Fly's** ("this model
          should be in pebble", on a screenshot of the card in the Fly's
          bar). Way Flow Full is from the helper Pebble folder and its
          parts are pebbles, so the model is marked as the Pebble's
          (`product: 'pebble'` in `PRESET_MODELS`, read by
          `designProductOf`). Its card is the Pebble's fourth
          (`pebble-sea-glass`), and a placed one is called a Pebble
          everywhere the product is named (`shownType`). Like every design
          card it lays one, and it leaves the brush alone (`adopts: false`):
          the sidebar cannot specify a design.
      - **2 Module Chandelier · Ash Fade** ("now this, model: 2 module
        changelier(fly)").
        - **The model.** The chandelier folder's **2 Module Chandelier**:
          sixteen wings in four groups of four, on sixteen wires.
        - **Two textures, as the picture labels them:** the AB-NC-12 print
          (cut B, dark across a third) and FB3_Grey_2 ("Designer Textile
          Grey FB3-2").
        - **Which wing wears which is decided by the rings.** The model's
          wings sit at two distances, 1.11–1.12 m (0, 1, 4, 5, 10, 11, 14,
          15) and 0.76–0.80 m. The picture's print pieces are all the outer.
        - **Each print is turned** so its dark third lies the way the
          picture's darkens: out from the middle, 7 to 34° off straight
          out, each as drawn. The picture is the plan from above.
        - **The name is mine,** for its colours.
      - **Sunflower · Steel Bloom**, last ("ok now this", "the model is
        sunflower fly").
        - **The model.** The bended folder's **Sunflower**: seven wings in a
          star round the middle, inside a ring of seven, on eight wires.
        - **Two textures, as the picture labels them:** the SR-NC-04
          streaked print (cut B) on the star and FB-BL-17 (grey-blue) on the
          ring, by the model's own rings (0.46–0.54 m and 1.06–1.14 m).
        - **The prints are turned** a seventh of a turn apart, wing to wing,
          so the star darkens as the picture's does: towards the middle and
          one side (-113° from straight out there, -106° here). The picture
          draws its star round a hole; the model's wings overlap there, so
          the whole star's darkening was matched rather than each wing's.
        - **The picture is the plan from above** (a rendered outer wing,
          mirrored, lies on its pieces 98%; unmirrored, 86%).
        - **The name is mine,** for its colours.
    - **Choosing one.** Series → Statement Solution, then a preset's
      swatch. Then place it like any Pebble: a click, X × Y, or a fill.
    - **Each preset is a swatch** (`lib/presetSwatch.js`), as asked: "we
      want it in form of normal size swatches but the swatches will be
      compartmentalized … three finishes … three compartments". It is the
      colour swatches' own size and grid, five to a row, ringed when chosen.
      Decided with the user:
      - **one compartment per texture the preset uses,** all equal, in grid
        tiles: three in a row, 2 × 2 for four, three over two for five,
        three over three for six. A shorter second row is spread to the
        swatch's width;
      - **a print is one compartment,** however many of its cuts the preset
        wears, shown by its first cut (A before B), as asked: "in textures
        like ABC-01-a or ABC-01-b, consider them only 1 texture and show any
        one of them in the swatch (swatches only), cause they are very
        similar". Only in the swatch: the presets, the parts list and the
        ceiling keep every cut. Two different prints (Circular Rhythm's blue
        and grey rings) are two compartments;
      - **the compartments in order:** the print first, then the plains in
        the order the parts first wear them;
      - **its name on hover,** with each compartment and how often it is
        worn, a print with the cuts it is worn in ("WP-YL-01 (A, B) ×2"),
        and in the field's header once chosen, as a colour's is.

      It replaced a card with the plan of the whole Pebble.
    - **Locked once placed,** decided with the user. Every pebble's texture is
      fixed:
      - the pencil's editor shows the design and asks only the suspension
        height, and its plan of the eight offers no pebble to pick;
      - the paint tool refuses it ("Sage & Slate is a preset — its pebbles
        keep their textures");
      - a group edit can't reach its finish: a preset and an ordinary Pebble
        aren't the same form.

      Moving, turning, the height, copying and removing all work, because
      they change where it is, not what it is. Presets are placed, not painted
      on: a placed ordinary Pebble isn't offered them.
    - **How:** a preset Pebble is a Statement Solution Pebble with each
      pebble's texture set, plus `params.preset` naming the design. Drawing
      it, keeping its textures loaded, the schedule and saving all work as for
      any Pebble. The lock is `reconcilePebble`: a Pebble naming a preset gets
      the preset's textures back every time it is reconciled, and every change
      to a Pebble goes through it, including a document read back.
      - An ordinary Pebble carries no `preset` field at all, so documents
        saved earlier read back unchanged.
      - A preset that has been withdrawn unlocks its Pebbles and keeps what
        they wear.
    - **Which pebble is which.** A picture is matched to the model by the
      pebbles' shapes. Sage & Slate's picture is the plan seen from above,
      turned a quarter anticlockwise; every outline and its tilt line up that
      way and no other. The later pictures (Earthbound, Earth & Form, Woven
      Check, Soft Slate, Garnet Check, Deep Current, Woodland, Aged Ink,
      Botanical Rhythm, Circular Rhythm, Sandstone Ripple, Dusk Grain) are
      the same drawing, coloured instead of numbered. The textures are stored by the model's own pebble
      numbers, the ones the editor's plan shows.
      - **A print's cuts can't always be read off a picture.** WP-OR-02's
        A and B are one artwork turned about 130°, so which cut a pebble
        wears in the picture can't be told; the user chose. AB-NC-15's and
        SR-NC-03's cuts are different parts of their artwork, and were told
        apart by what is in them. SR-NC-06's were too, though only narrowly,
        because its bands repeat. AB-GR-03's were matched again on blurred
        images, which keep the ring centres and drop the dashes. Circular
        Rhythm's ring cuts can't be told apart in its small picture, and
        AB-NC-11's two are one ring layout shifted 6 %, so both go on in
        pebble order.
      - **Shared fabrics.** A fabric code in several collection folders
        (TP-NE-14, TP-PK-01, TP-GY-01, FB3_Rust_1, FB-GR-08, FB2_Blue_2) is
        built once, from its largest copy. Every preset's textures are its
        own collection's, and an audit found every shared copy the same
        colour as the one in the preset's own folder. WP-RD-01's four cuts are one check turned four ways,
        and the picture turns it on every pebble, so its cuts were chosen
        for how the app draws them: measured on a render, the nearest to
        the picture's angle on each pebble. WP-RD-02's three cuts are one
        checkerboard turned three ways, and FB-PT-43's two are one zigzag
        at two slants; both were chosen the same way. AB-NC-12's three cuts are one
        image with the dark band a little wider or narrower, so they went
        on one each in pebble order.
      - **A print is never turned per pebble.** It lies the same way on
        every pebble, sized to the widest. A picture that turns or scales
        it per pebble (Soft Slate's dark band is tilted on two pebbles and
        about a third of each) is matched as nearly as that allows.
    - **On the schedule:** "Pebble · Sage & Slate", with its textures counted
      under it (*2 FB-PT-58, 2 FB-GR-08, 2 FB2_Blue_2, 1 WP-YL-01 A,
      1 WP-YL-01 B*). That is its own line, apart from a Pebble mixed the
      same way by hand. The chip and the editor are titled the same.
    - **Adding one:** an entry in `PEBBLE_PRESETS`, an id, a name and eight
      texture codes by pebble number. Nothing else changes.
  - **On the ceiling.** It turns in quarters. Like the Fly, it is drawn with
    rods from the slab to its four fixings, and it is edited from the pencil.
    Unlike the Fly, it has no Isolate view: a pebble is painted on the ceiling
    and edited from the pencil instead.
  - **Drawing it.** The pebbles are a flat matte colour, drawn from both sides
    because their domed shells are open surfaces. The rails and fittings are
    steel.
  - **A white edge.** Each pebble is six parts stacked: a domed shell, a thin
    sheet, two 2.5 mm boards, another sheet and a deeper domed shell. Seen side
    on, it is a lens. The one surface facing sideways is the boards' side wall,
    a 5 mm band round the middle that stands about 9 mm proud of the shells.
    That band is always white, whatever colour is picked. It is found by which
    way each triangle faces (`splitPebbleEdge` in `lib/pebble.js`). Every band
    triangle is within 0.113 of horizontal, and every other panel triangle is
    0.922 or more, so the split is exact.
  - **Counted as one unit.** A Pebble of mixed colours is still one Pebble on
    the schedule, its pebbles counted by colour ("5 Teal, 3 Navy"), with a
    swatch of its colours side by side. The colour chips over the canvas count
    pebbles by colour (`bomChips`): one Pebble in Teal is *Teal ×8*, and
    lighting a chip lights exactly those pebbles. It is one BOM line per colour ("Pebble · Teal ·
    2207 × 1100 · ×2"). The DXF has a PEBBLE layer with one outline per
    pebble.
  - **Code.** `lib/pebble.js`, `three/PebbleSet.jsx`, `ui/PebbleFields.jsx`
    and `ui/PebblePicker.jsx`; the outline maths is `lib/hull.js`, shared with
    the DXF export.
    It loads `pebble/simplified/Pebble.glb` (see `build-pebble.mjs`), or the
    supplied FBX if there is no simplified copy, splitting the edge band itself
    in that case.
- **The Fly in Statement Solution, a wing at a time**, as asked: "have we
  applied statement solutions to fly too?", then "ok same like pebble".
  - **Two series.** A Fly's finish is now a **Series**, then a face of it:
    - **Designer Textiles**, its ten FB3 shades, where every Fly starts; or
    - **Statement Solution** — *now the presets, see the Pebble's
      "Statement Solution is the presets"*. It first offered the same 14
      collections and 63 textures as the Pebble, as image swatches asked as
      the **Texture**; that is withdrawn for now. A placed ordinary Fly is
      left one series, so its editor shows no Series row.

    A colour doesn't carry over to the other series unless that series has
    it. FB3_Blue_2 is in both, so a Fly's finish is always looked up in its
    own series.
  - **A fabric** goes on as the FB3 cloth does: the 1200 × 2800 mm sheet, cut
    by the wings' own unwrap at true scale (`wingCrop`).
  - **A print** is a picture of one piece of felt, so it goes on each wing
    alone, as on a Pebble each pebble. It is laid by the wing's plan, centred
    on the wing, all wings at one scale: the square is as wide as the widest
    wing is across (`wingPrintSide`, `flyStatementTexture`). The plan is a
    second set of UVs the loader gives each wing (`planUv1`), so the wings'
    own unwrap stays as supplied for the cloth.
  - **One wing at a time**, colour only, the same rules as a pebble:
    - **Which wing is which.** The loader groups the felt meshes by their
      place in plan (Fly 8's edge strips are meshes of their own) and numbers
      the wings along x, then z (`groupWings`), the same wing every load. Each
      wing's outline is worked out once (`wingOutlines`), the shape a
      pebble's is, so the pointer finds a wing with the Pebble's ray test.
    - **Kept** in `params.wingOverrides`, by wing number, only while it
      differs from the Fly's, and only in the Fly's series. A new colour or
      a new series for the whole Fly clears them; one Undo brings them back.
    - **Painting, on the ceiling.** With the paint tool, a **left click**
      paints the wing under the pointer, lit while the pointer is over it. A
      **right click** paints the whole Fly, its series too. A right drag
      still pans. One wing can't change series; painting it with the other
      series says so. In Pick, a left click takes that wing's finish.
    - **Editing, in the pencil's editor.** First in the editor, a plan of the
      wings (`ui/FlyPicker.jsx`), drawn as the Pebble's is: 180 px along its
      longer side, each wing in its colour and numbered, seen from below with
      the front of the room at the top. Click one to choose it; it is lit on
      the ceiling too. Its colours open under the plan; pick one, or *Back to
      the Fly's colour*.
  - **Counted as one unit.** A Fly of mixed wings is one Fly on the schedule,
    its wings counted by finish ("3 WP-OR-01 A, 1 FB5_Rust_3"). The chips over
    the canvas now count a Fly's **wings**, as they count a Pebble's pebbles:
    one Fly 4 in FB3 Rust 4 is *FB3_Rust_4 ×4*. A Fly 8's wings are a chip
    apart from a Fly 4's. Lighting a chip lights exactly those wings.
  - **Each wing has a material of its own** (`useFlyParts`), so a print is one
    texture per wing and a fabric one per Fly, whichever wings wear it. Only
    the textures something wears are kept decoded, on the ceiling or the
    brush.
  - **Presets** — now the Fly's **Statement Solution** series — as asked:
    "now lets do it fly, we will start with sage and slate". The Pebble's presets for the Fly
    (`lib/flyPresets.js`, `ui/FlyPresetPicker.jsx`), built the same way:
    - **The presets:**
      - **Sage & Slate** (Fly 8): FB-PT-58, FB2_Blue_2, FB-GR-08 and the
        WP-YL-01 print's two cuts, from the collection of that name.
      - **Earthbound** (Fly 8): cream TP-NE-14 on three wings, rust
        FB5_Rust_5 on three, and the WP-OR-02 leaf print's cut B on two.
        The cut was chosen for how the app draws it, as with the Pebble's
        WP-OR-02 and WP-RD cuts.
      - **Earth & Form** (Fly 8): cream FB-NE-06 on two wings, pink
        TP-PK-01 on one, rust FB3_Rust_1 on two, and the AB-NC-15 print's
        three cuts on three, matched by content as the Pebble's were.
      - **Woven Check** (Fly 8): taupe FB-BR-04 on two wings, grey TP-GY-03
        on two, and the WP-RD-01 check on four. Each check wing takes the
        cut the app draws nearest the picture's angle (B, B, A, C). The Fly
        seen from below draws a print as its image lies, so the cut's own
        angle is the one compared.
      - **Soft Slate** (Fly 8): brown TP-GY-01 on three wings, cream
        FB3_Grey_2 on two, and the AB-NC-12 print's three near-identical
        cuts on three, in wing order. A print is laid the same way on every
        wing, so its dark band falls on each wing's left, where the picture
        turns it to the top or bottom.
      - **Garnet Check** (Fly 8): rust FB3_Rust_1 on two wings, cream
        TP-NE-14 on two, pink TP-PK-01 on one, and the WP-RD-02 check's
        three cuts, one each, each on the wing whose picture angle it is
        drawn nearest.
      - **Deep Current** (Fly 8): navy FB2_Blue_2 on three wings, grey
        FB-GY-07 on three, and the FB-PT-43 zigzag's cut A on two. The
        picture turns its zigzags to run up the wing, which no cut does as
        drawn; A is the nearer.
      - **Woodland** (Fly 8): teal AB-BL-01 on three wings, sage FB-GR-16
        on two, and the SR-NC-03 stripes on three (B once, C twice),
        matched by content as the Pebble's were.
      - **Aged Ink** (Fly 8): brown TP-GY-01 on three wings, mustard
        FB-BR-06 on two, and the SR-NC-06 ink bands on three (C twice, B
        once), the best by content on each wing. The match is narrow, as
        on the Pebble's, because the bands repeat.
      - **Botanical Rhythm** (Fly 8): olive FB1_Green_7 on two wings,
        grey-green FB-GR-08 on three, and the AB-GR-03 rings' cut C on
        three, matched on blurred images as the Pebble's were.
      - **Circular Rhythm** (Fly 8): navy FB3_Blue_2 on two wings, grey
        FB1_Grey_7 on two, and the ring print in both colourways, the blue
        AB-BL-03 on two and the grey AB-GY-03 on two. Each colourway's cuts
        go A then B in wing order, as on the Pebble's.
      - **Sandstone Ripple** (Fly 8): light cream FB-NE-18 on three wings,
        mottled cream TP-NE-14 on three, and the AB-NC-11 ripple's two cuts
        on two, A then B in wing order.
      - **Sunwashed** (Fly 8): straw TP-NE-14_Straw on two wings, rust
        FB5_Rust_3 on three, and the WP-OR-01 line print's cut C on three,
        matched by content with a fine search. The picture's rust is nearer
        Earthbound's FB5_Rust_5; Sunwashed's own was kept.
      - **Dusk Grain** (Fly 8): grey-blue FB-BL-17 on three wings, dark
        slate FB-PT-75 on three, and the SR-NC-04 streaks on two, A on one
        and B on the other, each where content puts it. The picture's dark
        is bluer than FB-PT-75, as on the Pebble's.
    - **All fourteen collections have a Fly preset,** in the order the
      pictures came.
    - **Choosing one.** Series → Statement Solution, then a swatch, as the
      Pebble's (see the Pebble's *Each preset is a swatch*). It was a card
      with the plan of the Fly's wings. A preset is made for one size and
      sets it; the Size field then says so instead of offering one.
    - **Locked once placed,** as the Pebble's: the editor shows the design
      and asks only the height, its plan of the wings offers nothing to pick,
      the paint tool refuses it ("Sage & Slate is a preset — its wings keep
      their textures"), and a group edit can't reach its finish. Moving,
      turning, the height, copying and removing all work.
    - **How:** a preset Fly is a Statement Solution Fly with each wing's
      texture set, plus `params.preset`. The lock is `reconcileFly`: a Fly
      naming a preset gets the preset's size and textures back every time it
      is reconciled.
    - **Which wing is which.** The model numbers its wings along x, then z
      (`groupWings`). A picture's wings are matched by **place**: two columns
      of four. The picture draws each wing at a slant of its own while the
      model's eight share one outline, so the shapes couldn't decide it.
      - **The Fly's pictures are the room's view from below,** as the user
        confirmed when shown both readings side by side. So a picture reads
        as the editor's plan and the cards draw it: top to bottom, the left
        column is wings 3, 1, 2, 0 and the right 7, 5, 6, 4. The Pebble's
        pictures are the other way: plans seen from above.
    - **On the schedule:** "Fly 8 · Sage & Slate", its textures counted
      under it.
    - **The swatches are shared with the Pebble's** (`ui/PresetCards.jsx`): one
      drawing for both, so a fix to it is made once.
- **Layout presets, a carousel along the bottom** (`ui/PresetCarousel.jsx`),
  as asked: "it will be removed from the left sidebar and be put into the
  bottom of the main preview screen like a carousel of previews of those
  presets in bottom view".
  - **The cards:** the product's presets, each a card with a picture of the
    layout seen from below and its name. Then the saved layouts that hold this
    product, each tagged *Saved*.
  - **A dial,** as asked ("like dial like — the selected should be slightly
    enlarged and it should rotate like ui ux carousels"). The cards stand
    round a curved drum (`lib/dial.js` for the geometry):
    - **The middle card** is 14 % larger, in front and in full.
    - **The side cards** tilt away round the drum in perspective, fainter and
      behind the further round they are. Up to three show either side; the
      rest are out of sight and out of reach.
    - **Not endless,** asked for as "carousel shouldnt be endless scrolling".
      It stops at its first card and its last: there is no ‹ on the first and
      no › on the last, and the wheel and the keys stop there too. A drag past
      an end gives a little (0.4 of a card) and springs back. It used to loop,
      with the first card after the last, and that wrapping is gone.
    - **Dots** under it, one a card, the middle one long and red.
    - **Decided with the user:** a curved drum rather than a flat row; and
      turning it only browses (below).
  - **Turning it** never changes the ceiling. It turns one card at a time with
    ‹ and ›, a notch of the wheel, ← and → on the keyboard, or a dot; and
    smoothly with a drag or swipe, which settles on a card. The arrow keys
    never reach the shortcut that nudges a selected set. With reduced motion
    asked for, it goes straight there.
  - **Painted without React:** while it turns, `Dial` writes each card's
    transform straight onto its style, a frame at a time, rather than
    re-rendering every card sixty times a second.
  - **Its size:** a card is 92 px across with a 60 px picture (it was 148 and
    84 before "make the carousel smaller"), and every preset's name fits.
    - **The strip** is 490 × 132 px, asked for as "keep cards the same height,
      reduce the container size, reduce the width too". As the first dial it
      was 146 px tall and ran the canvas's full width, mostly empty either side
      of the drum.
    - **Trimmed:** a 22 px header (was 28), and a drum only as tall as the
      enlarged middle card (96 px, was 104).
    - **Clipped at its sides only,** so the ring on a card just applied is not
      cut off top and bottom.
    - **The dots** sit at the foot of their 12 px row, clear of that ring.
    - **No panel behind it,** asked for as "make the carousel background
      transparent": no fill, outline or shadow, so the cards stand over the
      3D view.
      - **Clicks go through** its empty parts to the view: only its buttons
        and fields take clicks. A drag or wheel that starts on a card still
        turns the dial, by bubbling.
      - **The header's words** (the label, and what was just done) are on
        small chips of their own, like the buttons beside them. With nothing
        behind them, the dark theme's pale text was faint on a light ceiling;
        a text halo was tried first and read as a smudge.
  - **The pictures are shot from below,** as asked ("maybe use bottom
    screenshot for the thumbs?"). Each is the real 3D view from straight
    below, through the same camera as the downloaded plan
    (`lib/presetShots.js`, `three/PresetShooter.jsx`).
    - **How:** inside the canvas, a job's sets are mounted into a scene of
      the shooter's own through a portal. They share the live renderer,
      models and textures, have pointer events off, and are never drawn on
      screen. Up to six jobs run at once, started one a frame. Each is shot
      as soon as its sets have built, then again at 1.4 s and 3.2 s, so a
      card fills in as its models and textures arrive.
    - **What it costs** (measured on an Intel laptop GPU):
      - **Time:** five cards fill in 0.7 to 1.0 s.
      - **Each take:** about 0.3 ms of the page's time. It renders into the
        corner of the live drawing buffer, just before the screen is drawn
        over it. The pixels are read back without waiting for the GPU, and
        encoded on an in-memory canvas.
      - **Once per session:** 0.25 to 0.4 s of page time on the first preset,
        building and uploading the product's textures. The live view would
        otherwise pay that the first time the product is placed.
      - **Memory:** none held after the cards fill in. The six slots and
        their portals are made once and reused, because r3f 9.7's
        `createPortal` never releases what it held (see ISSUES.md).
      - **While folded:** the strip shoots nothing.
    - **Kept for the session,** keyed by the layout, the ceiling's corners and
      the obstructions (and, for a preset, the model it arranges). A card is
      shot once, and again only when what it shows changes. Back to a ceiling
      size already shot, the pictures come at once.
    - **Until its picture is ready,** a card shows its drawing (below). The
      shooter only works while the strip is open and showing.
    - **Baffle runs** seen straight from below are the fins' bottom edges, so
      they read as fine lines. Clouds show their artwork.
  - **Clicking a card** turns it to the middle and runs it. It replaces the
    layout, and Ctrl+Z restores what was there. The last one run is ringed in
    red. A product's dial opens on that card if it is one of its own, and
    otherwise on its first. A saved layout asks
    before it replaces a ceiling with sets on it, and warns while the pointer
    or keyboard is on it if it was saved on a bigger ceiling.
  - **The header line:** *Layout presets* (which folds the strip to that one
    line, remembered in this browser), what was just done (*Blade field: 6
    sets*, *Saved as …*, *Deleted …*), and **Save as preset**, with Export
    and Import beside it for an admin. A saved card has its own × to delete
    it.
  - **The drawings**, which stand in until a card's picture is taken, are
    diagrams (`lib/planPreview.js`): every
    fin of a baffle run, every cloud in its outline (circle, square, hexagon,
    triangle), a tile block with its joints, a Fly or a Pebble by its
    footprint, each in its finish colour, inside the ceiling's outline and
    mirrored to be the view from below.
    - **What a click places.** A preset's drawing comes from
      `presetPlacements`, the function `applyPreset` places with, on this
      ceiling with its obstructions. It is drawn again when the ceiling,
      obstructions or brush change, so a smaller ceiling shows fewer clouds.
    - **A saved layout** is drawn as it was saved, on this ceiling's grid.
  - **Centred along the bottom of the canvas,** 12 px up, 490 px wide (never
    wider than the canvas less 12 px a side). It ran the full width until the
    dial made most of that empty. The bill of materials' lines stay down in
    their corner beside it, 8 px clear and only as wide as the gap it leaves.
    Only when that gap is under 200 px (a narrow window) do they lift to sit
    8 px above it instead. It reports its height and left edge to the store
    (`presetStrip`), and `linesPlace` in `lib/bom.js` places the lines from
    that.
  - **When it shows:** on every product, since Save as preset is everyone's.
    Where there are no presets and nothing saved yet (Ceiling Tiles, say), it
    says *No presets for this product yet — Save as preset keeps one here*.
    Not in Preview,
    where it slides down out of the view (see *Preview collapses the
    sidebar*), and back when Preview goes off, folded or open as it was.
  - **The sidebar:** the Layout presets panel is gone from it, and so is the
    Preset / Custom toggle. The sidebar always asks its questions.
  - **Decided with the user, each "for now":** no toggle; drawn diagrams rather
    than rendered pictures (then the pictures, asked for); the full width,
    with the BOM's lines above it (then only as wide as the dial, asked for).
- **Layout presets** — five one-click layouts for every product, in the
  carousel while that product is the current one:
  - **Baffles:** VMT field, Blade field (two alternating PET colours),
    Tapered wave, Ombre run, Perimeter band.
  - **Clouds:** Hexagon field, Circle drift, Chequer, Centre cluster,
    Perimeter ring.
  - **Ceiling tiles,** as asked: "can you make some presets for the products
    that don't have them yet":
    - Wood ceiling (Wood Classic oak, WD-NC-37, Tegular 15 black);
    - Wood chequer (pale ash WD-NC-24 and walnut WD-NC-35, Tegular 24 white);
    - Perforated ceiling (WD-NC-21 with PF-NC-07, Silhouette grid);
    - Floral feature (Floral Pattern 2 in whole sets, a 4 × 4 island over
      the middle);
    - HeraBoard bands (Oat and Latte by row, Tegular 24 white).

    All but the Floral feature are wall to wall: blocks of up to 16 a side,
    split evenly, edge to edge, so every whole 600 mm module that fits is
    laid. A chequer or a band is counted over the whole ceiling, so it
    carries on across the joins between blocks.
  - **Fly:**
    - Fly field (Fly 4s on a grid, FB3 Blue 4);
    - Fly flock (staggered Fly 8s, rust and yellow by row);
    - Fly row (Fly 4s down the middle);
    - Centre cluster (five, the centre lowest);
    - Perimeter ring;
    - then **the Fly designs**, as asked: "these need to be in the fly's
      layout presets section at the bottom, all these four are of fly". The
      first four were **Flower · Pale Blue**, **Flower · Mid Blue**,
      **2 Formation · Olive Stripe** and **3 Formation · Sea Mist**; there are
      thirteen in the Fly's bar now, through **Sunflower · Steel Bloom**
      (Way Flow Full · Sea Glass is the Pebble's, in its bar). The designs
      themselves are described under the Pebble presets, where their
      textures were built.
      - **Each card lays ONE of its design, in the middle of the ceiling**
        ("for layout presets that we added recently, they should only have 1
        of their models, not more than that"). They used to fill the ceiling
        with a field of it. A finished design is a piece on its own, so more
        are placed by hand or with Duplicate. The five layouts above are
        still fields. The card's picture shows the one design in the
        ceiling, so it is drawn smaller than a field was.
      - **What they place is drawn by the Pebble's code.** The models, the
        turned prints and the panel cuts were all built and checked there. So
        a card is the Fly's (`type: 'fly'`) and places `pebble` items
        (`places`; `placesOf` in `lib/presets.js`).
      - **A click leaves the brush on the Fly,** since it is the Fly's bar. A
        card of the product's own still makes its product the brush.
      - **Named as the Fly's** wherever the product is named
        (`shownType` in `lib/pebblePresets.js`): the item ("Flower · Pale
        Blue"), its editor's panel ("Fly"), a group of them, a new draft's
        name ("Fly, 17 Nov") and the drawing's layer (FLY).
      - **Still "Pebble" in one place:** the saved-drafts list. The server
        names a draft's products by item type, and changing that needs an
        API restart.
  - **Pebble:**
    - Pebble field (PET Dune);
    - Pebble drift (staggered, three heights, teal and sand by row);
    - Centre cluster (five in the Fly's FB3 Blue 4);
    - then its design, **Way Flow Full · Sea Glass**: one, in the middle of
      the ceiling ("this model should be in pebble"). See Sea Glass under the
      designs.

    Two more, "Sunwashed" and "Woodland row", placed Pebbles mixed by hand
    in Statement Solution. They were removed, as the user chose, when
    Statement Solution became the presets.

  Only a baffle preset arranges an imported model in place of its product: a
  Fly's, a Pebble's or a tile's `model` is the product's own file. Each is
  a pure function of the room's grid (`lib/presets.js`), so it scales from a
  boardroom to a sports hall, and each placement goes through the same
  `canPlace()` rules as a hand-placed set — a preset cannot produce an
  overlapping or off-grid layout. A preset replaces the layout and adopts its
  product as the brush; Ctrl+Z restores what was there.
  - **No descriptions.** Asked for as "hide all the text in the layout preset
    section"; decided with the user, the descriptions only. Gone: a preset's
    own line, a saved layout's set count, *Each preset brings its own product
    and finish*, *A layout replaces the current one*, and the admin's storage
    note. Kept: the controls, and the replies to something just done, which
    are the smaller-ceiling warning, *Saved* / *Deleted*, and the Replace
    prompt. (The carousel keeps the same rule.)

- **Saved layouts** — cards in the preset carousel: save
  the ceiling you have built and put it back later.
  A built-in preset is CODE, a `product()` recipe and an `arrange()` that
  computes positions from whatever grid it is handed, which is what lets one
  work in a boardroom and a sports hall. Nobody can type a function into a
  panel, so a saved layout is the other kind of thing: a SNAPSHOT of a ceiling
  that existed, stored as the very document `toJSON` writes — the same
  versioned shape the Save button downloads. The price of a snapshot is that it
  cannot adapt to a room it was not laid out in: applying one keeps the ceiling
  you are in, drops what will not fit and says how many, and the panel warns
  beforehand when the saved zone was larger. It replaces the layout like any
  preset, but ASKS first when there is something to lose, because a list you can
  add to is a list you can mis-click. Kept in this browser (`lib/layouts.js`),
  with Export and Import (an admin's) to move them between machines — a name
  that is taken is never overwritten, it is numbered.

  **Both halves are filtered by product.** A ceiling-tile layout is not
  something to offer while baffles are being placed, and that is as true of one
  you saved as of one that ships. They differ in how: a preset places ONE
  product and says which, while a saved layout is a whole ceiling and is shown
  wherever the current product is one it HOLDS — so a ceiling of baffles and
  clouds appears under both rather than being filed under one and lost from the
  other. Export still takes every layout, because it is a backup rather than a
  view of the list.

  **One list, not two.** They answer the same question — what should be on
  this ceiling — so they share one dropdown under one heading, with a disabled
  `— saved —` row between them when both are present. A saved layout that only
  appeared under its own caption would be a second feature to find; in the
  list it is just another layout.

  The control may show only a row still in its own list, so what was last run
  stops being displayed once the product changes under it.

  **The panel is no longer hidden by product.** It used to disappear entirely
  on tiles and Fly, which would have taken your own saved work off the screen
  with it, so the BUILT-IN ROWS hide instead — and which products have presets
  is derived from the presets rather than listed in a constant. It shows on
  every product now: everyone can save, so there is always something it is
  for.

  **Saving your own is for everyone; Export and Import are an admin's.** It
  was all for admins, as a gate on the screen. Then, told the layouts never
  leave the browser they were saved in: "if it stays only on your machine then
  just make this available for everyone". Whoever saves a layout is the only
  one who sees it. Then: "keep the import export only for admin, and change
  wording from save this ceiling to save as preset". So **Save as preset**
  (once *Save this ceiling*, which read like the Drafts save) and the saved
  cards are everyone's, and moving them between browsers in a file is an
  admin's.

  **Kept per browser, not per account.** A preset saved on one machine is not
  on another, even signed in as the same person: an admin can Export there and
  Import here. Moving them onto the API would make them follow an account
  between machines.

  **With an imported model selected, presets arrange the model instead.** A
  preset is two separable halves: the catalogue recipe it would place, and the
  arrangement — where things go. Only the arrangement is used when a model is on
  the brush, so it keeps its size, drop and its own materials (Blade field does
  not repaint it). The two "run" presets place one room-sized set from the
  catalogue, because a catalogue set grows its own fin count to span the depth;
  a model cannot grow, so the run becomes copies laid end to end. Every preset
  works with every product — the panel says which it is about to arrange.
- **Arrange as array** — repeat the selected set into a rows x columns grid.
  The gap is in **grid cells**, not metres: the legacy version took a metre
  spacing unrelated to the snap grid, so a copy could land between cells. Copies
  that would overlap, hit an obstruction or leave the ceiling are dropped and
  counted.
- **Auto-fill** the ceiling at normal or wide spacing.
- **Schedule / BOM** — fin counts, linear run and the ceiling the layout takes,
  grouped by type, size, finish and colour. It also says what the current
  SELECTION takes, beside the total it is part of and from the same function
  that total sums, so the parts add up to the whole by construction. Select
  several and they are summed, not one of them shown. The area is the RECTANGLE each set reserves,
  gaps included: a run of eight 25 mm fins 100 mm apart is 0.36 m² of fin inside
  the 1.62 m² it occupies, and the 1.62 is what nothing else can be placed in.
- **BOM tiles** over the 3D view, for the **whole ceiling** (never the
  selection), always on screen:
  - **Compact.** Every tile is a single 24 px chip.
  - **The totals** are in the **top-left** corner: Units, Ceiling m², Covered
    %, and Baffle run in mm when there are baffles.
  - **One chip per schedule line** sits in the **bottom-left** corner, beside
    the preset carousel, in a block at most 420 px wide: a swatch, the finish and ×qty, with the item and
    its size in the tooltip. Tile lines show the panel's own picture, the same
    thumbnail the picker uses.
  - **Click a line to highlight what it counts.** Exactly those parts are
    outlined in amber: the one accent tile of a 4 × 4 block, the StarGaze fins
    across every run, or a whole cloud. The chip lights in the same amber.
    - The selection is not touched.
    - Clicking another line moves the highlight there.
    - Clicking the same line again, pressing Escape, or clicking the canvas
      puts it out. Dragging to turn the camera does not.
    - Hiding the tiles, or the line leaving the schedule, also puts it out.
  - The lines stop at three rows and scroll after that, so they never take
    more than 80 px of height.
  - **An empty ceiling** shows zeros and "Nothing placed yet".
  - **The chevron**, at the end of the totals, hides both down to a
    "BOM · N units" pill in the top-left, where the chevron was. Hidden or
    shown is remembered per viewer.
  - The totals come from `lib/bom.js`, which the Schedule tab reads too, so the
    two always agree. The full schedule, by zone, stays in the editor's
    Schedule / BOM tab.
  - The space around the tiles still belongs to the ceiling.
- **Walls**, a toggle in the top bar, off at start, puts the room around the
  ceiling as a cutaway. It is sized to the ceiling zone (width × length ×
  ceiling height), in plain, neutral grey.
  - **The pencil on Walls.** While the walls are on, Walls carries a pencil on
    its right end. The label still toggles the room. The pencil opens a small
    **Room** panel under it that holds Outline and the floor and wall colours
    described below. They used to sit in the bar itself and push it into
    scrolling. A click elsewhere, Escape, or the pencil again closes the panel.
    Escape here does not also clear the selection. Turning the walls off takes
    the pencil and the panel away with them.
  - **The floor** always shows. It is one-sided, so from below (the Bottom
    view) it is not drawn and never hides the ceiling. It opens in light oak,
    `#c9a97c`.
  - **Outline**, a button in the Room panel behind Walls' pencil, and on at
    start. It draws a dark slate line (`#4b5563`) round the floor and round
    every standing wall.
    - Each surface carries its own edges, so a wall that has turned its back
      to you takes its outline away with it.
    - The floor's outline is not drawn from below, where the floor is not.
    - The surfaces are pushed back a hair (`polygonOffset`), so the line on
      their edge does not flicker against them.
  - **The floor and wall pickers** are TEMPORARY. They are two dashed rows
    in the Room panel behind Walls' pencil: "Floor #hex ▪" and
    "Wall #hex ▪". Each repaints its surface and shows the hex, and each
    browser remembers them.
    - The walls open in light grey, `#dfe2e6`. All four are repainted,
      ghosts included.
    - Once colours are chosen, they become `DEFAULT_FLOOR_COLOUR` and
      `DEFAULT_WALL_COLOUR` in `store.js`, and `SHOW_FLOOR_PICKER` and
      `SHOW_WALL_PICKER` in `TopBar.jsx` go to false.
  - **Each wall** checks every frame which side of it the camera is on.
    - **Facing you:** the wall stands. From a corner outside, that is the two
      far walls.
    - **Back to you:** the wall fades out and then is not drawn at all, the
      way the floor disappears from below. No tint is left. While it fades it
      stops writing depth, so the sets behind it still show, and clicks pass
      straight through to them.
    - **Inside the room**, every wall faces you, so all four stand.
  - **Not in the downloaded plan**, and not part of the saved document.
- **The selection bar, top right.** Whenever anything is selected (a click,
  shift-clicks, or drag to select), a pill appears beside the view cube.
  **Duplicate** is its main button in every state:
  - **One set:** its name · **Duplicate** · Rotate · delete.
  - **Several:** "N selected" · **Duplicate** · Rotate · Group · delete.
    Group makes them one group, which moves, turns and is deleted as one, and
    shows as its own section on the schedule.
  - **One whole group:** "Group 1 · N sets" · **Duplicate** · Rotate ·
    Ungroup · delete. Ungroup takes it apart, and the sets stay where they
    are.
  - **Rotate turns everything selected** (`rotateSelected` in
    `lib/store.js`), as asked: "we should be able to rotate while
    multiselected too".
    - **Each set on its own centre**, decided with the user: a cloud 45°,
      anything else 90°, and nothing changes position. The same rule as
      Rotate on one set (`turnStep`), so a set by the wall is held on the
      ceiling the same way.
    - **All or nothing, one undo step.** If any set would hit a neighbour or
      the wall once turned, including another selected set, nothing turns
      and the bar says "No room to turn them" for 3 seconds.
    - **Clouds laid edge to edge** (by X × Y) cannot turn 45° where they
      stand: a turned cloud takes a wider box and would cross its neighbour.
      One of them on its own cannot either; space them out first.
    - **The group panel's Rotate** is different and unchanged: it turns the
      whole group about its shared centre, a quarter turn.
  - **Duplicate copies everything selected** (`duplicateSelected` in
    `lib/store.js`), in one undo step, and selects the copies.
    - One set goes beside itself, as the editor's Duplicate puts it.
    - Several go as one block, stepped by the block's own width, so each copy
      keeps its place relative to the others.
    - A group wholly in the selection comes out as a new group, "… copy". A set
      taken without the rest of its group comes out loose.
    - Where nothing near fits, nothing is added, and the bar says "No room for
      a copy" for 3 seconds.
  - Each button does what its key does: D, R, Group, ⌫.
  - **Hidden** while the editor, Isolate or Preview is open, as the keys are,
    so delete here cannot take a set out from under its own editor.
  - The editor's group panel still has the rest: rename and rotate.
- **Paint** is a paint-bucket button on the right of the canvas, under Ortho
  in the column below the view cube. It lays a finish on placed sets with a
  click (`lib/paint.js`; button `ui/PaintButton.jsx`; options
  `ui/PaintPanel.jsx`; bar `ui/PaintBar.jsx`).
  - **The bucket:** a click picks the tool up and opens its options in a
    panel to its left. With the options open, a click puts the tool down.
    The panel's × hides the options and keeps painting; the bucket brings
    them back. The bucket is lit while painting, and hidden in Preview.
  - **Two ways to get a paint**, in that panel:
    - **Pick from a set:** the next set clicked gives up its finish, and every
      click after that lays it. **Pick another** starts again.
    - **Custom:** a finish, then its colour. The Finish list has the colour
      finishes some product offers (each says who takes it), then the
      ceiling-tile ranges with their veneer, perforation or artwork.
  - **What it may go on**, decided with the user:
    - A **picked** paint stays on its own product: off a cloud, it paints clouds.
    - A **custom** paint goes on anything that offers it. Designer Textiles
      paints VMT and Embossed baffles, clouds, and a Fly in one of its ten FB3
      shades. Statement Solution paints nothing: it is the presets only, for
      now, and a preset is never painted.
    - A tile's paint is its **range** and its face, so a block can become
      another range of the same size. Picked off a tile, it paints that size
      only.
  - **Compatibility is the app's own.** Each paint is tried on the set in a dry
    run through that product's reconcile, and goes on only if every painted
    field survives. So a range not made in the block's size or board, a colour
    its family does not publish, or a design missing in a shape is refused.
  - **On the ceiling a click paints the whole set**, clearing its fins' or
    tiles' own finishes (their other edits stay). It does not select, drag or
    open Isolate, and it paints just the set clicked, not its group.
    - **In Isolate**, the header's **Paint** toggle paints one fin or one tile
      per click. With nothing in hand, the first click picks one up.
  - **Each click is one undo step.** Painting a set that already wears the
    paint is no step at all.
  - **Feedback:**
    - The cursor shows `copy` where the paint will go, `not-allowed` where it
      will not, and a crosshair where the click will pick.
    - The bar at the top of the canvas shows the paint in hand. For 4 seconds
      after each click it also says what that click did, and why when nothing
      happened ("Picked from a cloud — it paints clouds only").
  - **Esc** or **Done** puts the tool down. The paint stays in hand for next
    time.
- **Delete (or Backspace) takes every set selected at once**, grouped or not,
  and one Ctrl+Z brings them all back (`removeMany` in `lib/store.js`). Before
  this it removed only the last set picked. The selection then fell back to the
  one picked before it, so each press took one more, last in, first out.
- **Ortho**, a button under Home beside the view cube, switches the camera
  between perspective (the default, a 55° field of view) and orthographic,
  where there is no perspective and sizes stay true at any distance. It is
  lit while orthographic.
  - **The view holds through the switch.** The camera keeps the same place,
    the same direction and the same point looked at. The point being looked
    at stays the same size on screen, because the orthographic zoom is set
    from the perspective camera's distance to it, and back
    (`orthoZoomFor` / `distanceForZoom`).
  - **Everything else works orthographic too.** The cube and Home frame the
    ceiling the way perspective would, by easing the zoom; the wheel zooms
    within the same reach; and orbiting, picking and the download all work.
- **The view cube** replaced the Eye / Corner / Plan / Below buttons. It is
  the AutoCAD / Maya cube, in the top-right corner of the 3D view, and it turns
  with the camera. Its centre is 60 px from the right edge and 76 px down
  (`CUBE_MARGIN` in `three/Scene.jsx`). That is close to the edge, but even a
  corner-on cube (52 px either side of its centre) stays clear of it. Home and
  Ortho sit in one column 60 px below the cube's centre, on the same line:
  - **Click a piece to swing the camera there.** A face, an edge or a corner
    (26 directions) moves the camera to that direction around the middle of
    the ceiling, at the distance that frames all of it. **Top** is the plan from
    above and **Bottom** is the view from below. The camera swings round rather
    than sliding straight, which on Top → Bottom would pass through the
    ceiling. It tilts and turns together, so **Top and Bottom are square as
    they land**, and it then settles exactly on the view, first click
    (`swingStep` in `lib/views.js`, and the arrival in `CameraRig`).
  - **Drag it to orbit.** A drag that ends on the cube is not taken as a click.
  - **Two curved arrows turn the view a quarter at a time**, as on AutoCAD's
    cube, as asked: "arrows to turn the view completely around the cube". The
    anticlockwise one sits over the cube's top right, the clockwise one down
    its right side; the accent colour fills them under the pointer.
    - **Round the vertical**, round what the camera is looking at, at the
      distance it is: four clicks go all the way round. AutoCAD rolls about
      the line of sight instead, but the camera here keeps its up. From below
      or above, this app's usual views, the two are the same: the plan turns
      a quarter on screen.
    - **Clockwise as seen,** whether from below or above. The camera's own
      way flips with which side of the ceiling it is on (`quarterTurn` in
      `lib/views.js`).
    - **Squared to the nearest eighth first:** a face view turns to the next
      face, a corner to the next corner, and a dragged angle is set square.
    - **Two quick clicks are a half turn**, not a quarter and a bit.
    - **The swing is the cube's.** An orthographic camera keeps its zoom.
    - **The cube stays where it is.** At corner-on angles its corner can sit
      just under the clockwise arrow, which is drawn over it.
  - **No press on it reaches the ceiling behind**, so in Place it never puts a
    set down.
  - **Grabbing the camera mid-swing hands it over.**
  - **Home**, the house button under the cube, returns to eye level: standing
    in the room, looking along the ceiling. That is the one view no direction on
    the cube reaches, and it is where the app opens.
    - **On the sets** (`homeView` in `lib/views.js`), as asked: "make it move to
      the models, and if there are multiple models, to the average centre of
      all the models". Home's own angle, eye height and distance, slid across
      to look at the average of the sets' centres, each set counted once. With
      nothing placed it is the old Home.
    - **Read when Home is pressed**, not watched: placing, moving or undoing a
      set never moves the camera.
    - **The distance is Home's own,** so sets spread to opposite corners of a
      large ceiling sit at the edges of the view.

  The faces read Top, Bottom, Front, Back, Left, Right. Both choices were made
  with the user. The framing distance is computed from the camera's live fov
  and aspect, so the whole ceiling is in frame. A fixed multiple of the room's
  larger side would crop it, because the viewport's aspect decides which side
  actually binds. With the room shown, what is dropped follows the camera, not
  a view name: above the slab the slab goes, below the floor the floor goes.
- **Download** — in the top bar, with a menu: **PNG** (sharpest text) or
  **JPEG** (smaller, for WhatsApp and email). It saves one image to send
  instead of a link: the ceiling **seen from below, as a true plan**, with the
  **bill of materials beside it**. Off while the ceiling is empty.
  - **The plan.**
    - **Orthographic and to scale.** No perspective, so tiles are square and
      gaps measure right, with a scale bar under it.
    - **The right way round.** +z is up the picture and +x to the right, the
      way the cube's Bottom view looks, so it is not a mirror of the screen.
    - **Taken off the live renderer**, so tone mapping and textures match the
      screen. It is drawn at 2000 px on its longer side.
    - **What is left out.** The editor's outlines, hover, placement ghost and
      measure lines are cleared for the shot, and so is the room, whose
      furniture would stand between the camera and the ceiling. All of it is
      put back the moment the shot is taken.
    - **Even lighting.** The two point lights under the slab are off for the
      shot (tagged `glare`). Seen straight from below they burn anything near
      them to white.
  - **The BOM.** The same lines, finish names and swatches as the Schedule tab,
    from one helper (`lib/swatch.js`), grouped by zone where there are zones,
    with the totals and coverage.
  - **The file** is named for the room and the day:
    `office-open-ceiling-2026-10-07.png`.

  All of it is in `lib/sheet.js`. The pure half — frame, pixel size, scale bar,
  what the BOM says — is checked by `npm run verify`.
- **DXF for AutoCAD** — the third item in the Download menu, under "For CAD".
  It saves the ceiling as a **2D reflected ceiling plan, to scale, in
  millimetres** (`lib/dxf.js`). Each choice below was made with the user.
  - **What is in it.** Every tile, baffle fin, cloud, Fly wing and pebble is outlined
    on its own. Each set has a label, the same name and code its hover chip
    shows. The ceiling zone has its outline. There is no BOM table; that is
    the image's job.
  - **A layer per product**, each its own colour: ZONE (8), TILES (5),
    BAFFLES (3), CLOUDS (6), FLY (30), PEBBLE (4) and LABELS (7).
  - **Which way round.** It is drawn the way the floor plan is: x to the right
    and the room's back (−z) up the sheet. So it lies straight over the
    architect's drawing and reads like the cube's Top view. That makes it the
    mirror of the image, which shows the ceiling from below.
  - **0,0** is the ceiling zone's front-left corner. The zone runs from 0,0 to
    its width and depth, and nothing is negative.
  - **The outlines are the scene's own.** They are read off the meshes the 3D
    view draws, so a "1200" hexagon comes out at its true 1046 × 1208.
    - Each set's root group carries `userData.setId`. Its parts are the meshes
      tagged `tileFace`, `finBlade`, `cloudPanel` and `flyWing`.
    - A part is the convex hull of its vertices in plan, with near-straight
      sides merged, so a tile has four corners.
    - A round cloud is drawn as a CIRCLE.
    - Hardware is left out: rods, wires, clamps, the tile grid, and a cloud's
      backing plate. The plate overhangs a circle or square panel by 15 to
      30 mm a side.
  - **A set still loading** goes in as its footprint rectangle. The message
    after the download says how many did.
  - **DXF R12 (AC1009)**, in plain ASCII with CRLF line endings, so every
    AutoCAD opens it. R12 cannot declare units, so the menu says millimetres:
    insert it 1:1 into a millimetre drawing. Labels write × and · as x and -,
    which AutoCAD's plain fonts can draw.
  - **The file** is named like the image: `office-open-ceiling-2026-10-12.dxf`.
- **SketchUp (.dae)** — the last item in the Download menu. It saves the
  ceiling as a **3D model in millimetres** for SketchUp (`lib/sketchup.js`).
  - **Why .dae and not .skp.** Only SketchUp's own C SDK can write a .skp.
    That SDK is a Windows/macOS library behind a Trimble sign-in and licence,
    and it cannot run on a Linux server. COLLADA is the 3D format SketchUp has
    always imported natively. This was decided with the user.
  - **What comes down** is a zip containing:
    - the `.dae`;
    - the pictures it uses, as JPEGs in `textures/`;
    - a `README.txt` with the import steps: unzip, then **File › Import ›
      COLLADA File**.
  - **What is in it.** Every placed set, exactly as the 3D view draws it, read
    off the same scene meshes as the DXF:
    - Hardware is included: rods, wires, clamps, the tile grid and the Pebble's
      rails.
    - Left out: the invisible hit boxes, outlines, labels, and the room's walls
      and floor.
    - The ceiling zone goes in as four edges at ceiling height.
  - **How it is organised.** Each set is one node, so one group in SketchUp,
    named the way its hover chip names it. Parts that share a shape share one
    geometry, so 140 tiles are one tile placed 140 times.
  - **Where.** Z is up. The origin is the zone's front-left corner on the
    floor, and X and Y are the DXF's, so the two files line up. Every height
    is a height above the floor.
  - **Colours and pictures.** A flat colour stays a colour. A picture keeps
    each part's offset, repeat and crop, so the same piece of artwork lands in
    the same place. A tinted picture has its tint baked into the JPEG.
  - **Checked against the COLLADA 1.4.1 schema.** SketchUp runs this check
    before importing ("Validate COLLADA File", on by default). Every name is
    made into an `xs:NCName`, so `Hexagon cloud 1200 · CL-04 Blue` goes in as
    `Hexagon_cloud_1200_CL-04_Blue`.
  - **Size.** It is heavy with a Fly or a Pebble, whose model files are around
    360,000 and 511,000 triangles, mostly hardware. Seven sets including one
    of each came to a 64.5 MB `.dae`, or 15.4 MB zipped. The zip is compressed
    off the page's thread.
  - **A set still loading** is left out, and the message after the download
    says how many were.
  - **The file** is named like the others:
    `office-open-ceiling-2026-10-12-sketchup.zip`.
- **Measure** — a toggle in the top bar, **on by default**. With a set
  selected, the clear distance to every neighbour within `MEASURE_RANGE_M`
  (3 m) is drawn on the ceiling plane, square gaps in amber and corner-to-corner
  ones in grey. It starts on because the question it answers — how far apart are
  these — is the one being asked while a layout is set out, and a measurement
  you have to switch on is one you do not take; the button is there to get them
  out of the way. Preview overrules it either way, and the button goes dead and
  says so rather than looking live and doing nothing. A view flag like Grid and
  Room: not in the document, the share link or the session.

  **Preview collapses the sidebar and the presets**, as asked: "in preview
  mode, collapse the sidebar and presets".
  - **The sidebar slides off to the left** and the 3D view takes the full
    width. It moves by its own width rather than narrowing, so nothing in it
    squashes on the way, and it is `inert` while away, so Tab cannot reach it.
  - **The presets slide down** out of the view at the same pace, faded,
    `inert`, and taking no clicks. They used to vanish at once in Preview.
    They take no new pictures while away.
  - **The Current product card goes too**, asked for on a screenshot with it
    ringed: "hide that too in preview mode". It slides off to the left with
    the sidebar, whose question it is, faded, `inert` and taking no clicks;
    an open Add product list shuts.
    The Product view under it goes with it.
  - **Turning Preview off** brings them all back as they were. There is no way
    to open them inside Preview: that is what Preview is for.

  **Baffles only.** The button is in the top bar only while the Product in the
  sidebar is Baffles (`MEASURE_PRODUCTS` in `lib/measure.js`).
  - **Other products.** With Clouds, Ceiling tiles, Fly or Pebble chosen, the
    button is gone, not greyed, and the distances are not drawn either.
    Otherwise lines would be stuck on with no button to turn them off.
  - **Coming back.** Switching back to Baffles brings it back as it was left,
    on or off.
  - **Why only baffles.** `planRect` only knows the true size of a baffle and a
    tile block. Anything else would be measured as if it were a baffle.
- **Spin** — a turntable toggle in the top bar. Orbits the camera horizontally
  around the current target, holding its height and distance, at roughly one
  revolution per 44 s. A pick on the view cube, or Home, takes precedence and the spin
  resumes on arrival; dragging a set pauses it (OrbitControls stops updating
  while `controls.enabled` is false) and it resumes on release.
- **It survives a reload.** The whole document and the panel you had set up are
  kept in `localStorage` and restored on the next visit — see `lib/session.js`.
  Nothing goes in the URL and nothing is sent anywhere. A link in the address
  bar beats the saved session, because following a link means you came to see
  that ceiling. Clear all empties the saved copy too.
- **Pasting a link into a tab that is already open** works too. Changing only
  the fragment does not reload the page, so the app watches for it; if there
  is work on the ceiling it asks first, and Ctrl+Z puts it back.
- **Copy link** — the whole ceiling in a URL, so a configuration can be handed
  to somebody without sending a file. It goes in the *fragment*, which is never
  sent to a server, and carries the placed sets, their group names, the ceiling
  zone and the pitch its cells are counted in. It deliberately does **not**
  carry the room or the obstruction mask; a link opens in whatever room the
  reader is already in. Measured: a twenty-set layout is about 430 characters
  and a twenty-eight-set mixed ceiling about 780. See `lib/share.js`.
- **Export / Load JSON.** Export writes the full document, mask and scene
  included. Load is switched off (`SHOW_LOAD`), so the file half is still
  one-way — a link is the way a layout comes back in.

- **Background.** White or Grey, and nothing else, as asked: "keep only grey
  and white options as background color, no need for custom colors". Dark
  grey and the colour picker are gone.
  - **Any other colour becomes the nearer of the two** (`offeredBackground` in
    `lib/theme.js`, through `setBackground`): a session or draft saved on Dark
    grey or a custom colour opens on Grey or White. Without that, the panel
    would open with nothing chosen.
  - **The grid stays readable:** the setting-out grid's line colour is derived
    from the background (`gridLineColour`), so it reads on the mid grey, where
    a fixed pair of greys does not.
  - **Saved with the session.**
- **Dragging passes through.** A set being dragged moves through other sets
  and through the obstruction mask; the halo under it goes red while it is
  somewhere it could not be left. Let go there and it returns to where the
  drag started. The ceiling edge still bounds it, and the whole drag is one
  undo step.

Shortcuts: `Space`+drag pan, `R` rotate, `D` duplicate (everything selected),
`⌫` delete, arrows
nudge, `Ctrl+Z` undo, `Ctrl+R` or `Ctrl+Shift+Z` redo, `Esc` deselect. In
**Place** or **Paint**, `Esc` switches to **Select**.

**Redo** (`redo` in `lib/store.js`), asked for on Ctrl+R and Ctrl+Shift+Z,
puts back what the last undo took away, one step at a time, and a redo is
itself undoable.
- **Only while the ceiling is as that undo left it.** The store keeps the
  ceiling as the last undo or redo left it (`redoFrom`) and compares. Once
  something has changed, say a set placed after the undo, that starts a new
  line of history and there is nothing to redo.
- **Clicking a set keeps the redo.** It compares rather than clearing the redos
  whenever an undo step is pushed. A drag pushes a step on the press and takes
  it back when the set did not move, so clicking a set between an undo and a
  redo would otherwise lose every redo.
- **Ctrl+R never reloads the configurator**, not even from a field (where it
  redoes nothing). Ctrl+Shift+R, the hard reload, still works. Ctrl+Shift+Z
  is checked before Ctrl+Z, which would otherwise take it for an undo.
- **Undo and redo leave the view where it is.** They used to swing the camera
  back to the Home view every time. Each one built a new room object, and the
  camera rig flies Home on a new room. Now the room is the same object unless
  the room or its zone is what comes back (`roomFor` in `lib/store.js`).
  Undoing a zone change still frames the view again, as changing the zone by
  hand does.
- **The app opens with nothing to redo** (`hydrate` clears both stacks).
  Undo and redo cover the ceiling (sets, obstructions, groups, the zone), not
  the sidebar's answers.
- **Undo and Redo buttons in the top bar, as arrow icons,** asked for as "make
  redo button visible too, use icons instead of names on the buttons" (decided
  with the user: those two only; the rest of the bar keeps its words). Redo
  had only its keys before.
  - **Naming:** each is named in its tooltip, with its keys, and to a screen
    reader. Two 32 px squares take less of the bar than the one word did.
  - **Redo is off whenever it would do nothing,** by the same test `redo()`
    makes (`canRedo` in `lib/store.js`).
  - **Cheap to keep up to date:** the answer is remembered against the
    ceiling's own parts. A store change that is not the ceiling, such as the
    pointer crossing it many times a second, costs six comparisons and not a
    serialisation.
`Esc` always goes to whatever is open first, in this order: a dropdown, the
number being typed, the focus view, the fabric manager, the editor.

## The saved document

Visualisation and BOM read the same structure — they are not two efforts
(BRIEF §6). A layout is a few KB:

```json
{
  "version": 2,
  "sceneId": "sc:edu-class",
  "ceiling": { "height": 3, "width": 9, "length": 7, "pitch": 0.3,
               "cols": 30, "rows": 23, "custom": false },
  "ceilingOverride": null,
  "obstructions": ["2,2"],
  "items": [
    { "id": "it_…", "type": "baffles", "cell": [8, 6], "rot": 0, "ci": 8, "cj": 3,
      "params": { "btype": "vmt", "thickness": 25, "width": 150, "length": 2400,
                  "family": "wood-classic", "colour": "WD-NC-13", "spacing": 100,
                  "count": 8, "drop": 0.45, "finOverrides": { "1": { "colour": "WD-NC-05" } } } }
  ]
}
```

`cell` is the min-corner of the footprint in grid cells, so overlap tests,
obstruction masking and quantity take-off are all integer arithmetic.
`ceilingOverride` is the zone the layout was drawn on, restored before any item
is measured — otherwise a file would reload onto a different grid than it was
laid out on. Files written before zones existed (version 1) still load. A file
laid out on a different ceiling has its off-grid items **dropped and reported**,
not silently clamped into a pile. Tile blocks in files written before the grid
had a colour (version 4 and older) open with a black grid, which is what they
were drawn in.

## Decisions worth knowing

- **Baffles are parametric by default; a model file is opt-in.** The workbook
  defines them by thickness, width, length, spacing and count, so the geometry is
  built from those numbers. A file in `assets/models/baffles/` is offered
  alongside as a whole model. Either way nothing guesses which mesh in a file is
  "the product" — picking wrong silently drops the thing you cared about, so the
  file is used entire or not at all.
- **A set is one item but many fins.** One document entry, N fins on the
  invoice — so `buildSchedule` expands a set through `finSchedule` rather than
  multiplying it. Per-fin colour overrides split into their own rows, which is
  exactly the case a naive count of items gets wrong.
- **Every fin wears the same cut of a photographed panel.** Wood Classic and
  Univic Strip are cut to scale — 150 mm of fin shows 150 mm of panel — and
  every fin in the run takes the SAME strip, the middle one, which is what the
  ceiling tiles do too. It used to step: each fin the next strip across the
  sheet, the way production cuts a run from one panel. That is still one word
  away (`FIN_CUT = 'successive'` in `lib/baffle.js`), because which is wanted
  is a question about the product.
- **Everything built in a `useMemo` is disposed in an `useEffect` cleanup.**
  Leaked three.js resources are the top cause of "it gets laggy after a while",
  and it does not show up in testing because you only switch scenes twice
  (BRIEF §7).
- **Rooms come in two kinds behind one shape.** `procedural` and `glb` differ
  only in how their geometry arrives; both expose the same `ceiling` plane,
  which is all the grid needs.
- **User fabrics live in the browser.** The app is static files on S3, so there
  is nothing to POST an upload to. IndexedDB keeps a fabric on the machine that
  added it. Fabrics everyone should see belong in the repo as files, the way the
  Wood Classic veneers already are.

## Known gaps

- **Ceiling tiles and clouds are catalogued but not buildable.** Their data is
  in `lib/catalog.js`; their builders are the next pass, ported from
  `../legacy/js/products.js`.
- **FBX textures from 3ds Max do not come through.** three's FBXLoader skips
  `3dsMax|basic|texmap_diffuse` and `3dsMax|maps|texmap_diffuse`, so such a model
  renders in its flat material colours. Exporting with standard/physical
  materials — or as GLB, which embeds textures — is the fix, and is what the 3D
  Scene Brief already asks for.
- **An imported model cannot be recoloured or edited fin by fin.** It is one
  unit with the materials it shipped with. Only parametric sets expose finishes
  and per-fin overrides.
- **`workout-room.glb` is 89 MB and 3.78 M triangles** — over BRIEF §7's 1.5 M
  budget and a slow first load from S3. The manifest reports both on every
  build. Decimation or a re-export is the fix.
- **The bundle is 1.27 MB (358 KB gzipped)**, almost all three.js. Code-splitting
  the loaders would help; they are already dynamically imported.
- **No auth, no analytics, no `vertical: "ceiling"` events** (BRIEF §3.2–3.3).
  The seams are there; the wiring is not.
- **`InstancedMesh` is not used.** At a few hundred sets it should be.
- Layout presets and the inspiration gallery from the old build are not ported.
- Fin materials are not shared between sets, so N identical sets build N
  material sets. Caching by finish is the obvious win when it starts to matter.
