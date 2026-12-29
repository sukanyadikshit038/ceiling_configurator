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
npm run upload-files   # the models and textures to S3 — a dry run; add -- --go to upload. See "Deploying to S3"
npm run deploy         # a release of the app to S3 — a dry run; add -- --go to upload
```

The dev server runs under `/ceiling/` on purpose: it mirrors production
(BRIEF §4), so a base-path mistake shows up now rather than as a blank white
page after the first CloudFront deploy.

## Accounts

**No password: sign in and sign up take the email alone** ("remove the
password from login signup", 21 December 2026), as the wall configurator's
sign-in does.
- **Sign in** with an address that has an account gets straight in. One with
  none is told *No account with that email. Create one instead.*; signing in
  never makes an account, so a typo is not one.
- **Create an account** makes one, and the walkthrough is due for it. For an
  address that already has one, it signs in instead of refusing.
- **Nothing proves the address is the visitor's.** Anybody who types an
  address opens that account and its drafts. An emailed code would close
  that, and needs a mail service the server does not have.
- **Accounts made before** keep their password hashes in the table, unread.

**The configurator opens for anybody; an account is only for saving.** It was
behind a sign-in. Asked for as "lets go with no password login for now", and
decided with the user as *open, sign in to save*:
- **Designing, downloading and Copy link need no account.** Anybody with the
  address goes straight in.
- **Save draft is in the bar for everybody.** Signed out, a press opens the
  sign-in box (`ui/SignIn.jsx`) saying *Sign in to save this ceiling to your
  drafts*. Once signed in, the box goes and the draft's name box opens as if
  Save draft had been pressed again, so nothing is pressed twice.
- **Signed out, the account button's place says Sign in**, in the bar and on
  the product screen. Nothing is shown there until the server has said who
  this is, so a signed-in person never sees Sign in flash into an avatar.
- **The box** is over everything, the product screen included, with
  everything behind it inert and the keyboard shortcuts stood down (Delete on
  its focused link would otherwise remove the selection). Escape, the × or a
  click beside it closes it, and the ceiling is exactly as it was; not while a
  request is out. It is the same form as before: one for signing in and
  signing up, the email kept across the swap.
- **Signing out leaves the app open**, with the ceiling as it was, and closes
  the drafts screen if it was up, since that is the account's.
- **There is still no password reset**: the server has no way to send email.

`npm run dev` starts the API and the dev server together. `npm run dev:web`
on its own still works, but every request to the API will fail: the catalogue,
and with it every product, and signing in.

**The API is at `/ceiling/api`**, under the app's own path, as it will be in
production (DEPLOY-CEILING.md, section 1): on the shared domain a root `/api`
belongs to the whole site. `src/lib/api.js` is the one place the app says so;
Vite proxies `/ceiling/api` to the API in development. The API answers `/api`
as well, for anything still calling it there (the test suites log in that
way).

```
server/passwords.mjs   scrypt; unused since sign-in is the email alone, kept for old hashes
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

**The sign-in box wears the same wordmark**, at 20px over the product name,
rather than the name typeset in the app's own font. It picks between the two
brand files by exactly the rule the bar uses, and reads the theme from the
store rather than assuming light: the theme can be switched before the box is
opened, and the dark ink of the logo would vanish on the dark theme.

**On arriving, a product screen** comes up over the configurator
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
  - it comes up on arriving: signed out, on an empty ceiling, and not
    following a shared link (`main.jsx`). It used to come up right after
    signing in, while signing in was the way in. Signing in mid-work does not
    bring it up over the work, and a reload while signed in, or with a ceiling
    picked up from last time, goes straight to the configurator;
  - the logo in the top bar opens it again, marking the current product. A
    house beside it, added as a Home button, was taken off again ("remove
    the home button"); the logo is as it was;
  - there is no skip; a product is picked.
- **The account button, top right**, as in the bar, asked for as "landing
  page should have the user icon on the top right too, so that they can
  access their drafts from there". It is the bar's own button and menu (who
  you are, Drafts, Sign out), or Sign in when signed out. The menu is portalled over the screen. Drafts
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
  five products. With an X × Y of more than one (clouds, Fly, Pebble) it
  shows one and says *One of 2 × 3 on a click*.
- **A baffle run lies the way it will on the ceiling,** as asked: "vertical
  horizontal direction needs to be visually represented in the product view,
  right now, either its horizontal or vertical, it looks the same". The run
  is turned by its Direction just as a placed run is, under a camera that
  stays where it is, so choosing Horizontal swings it a quarter round in
  front of you. A note on the view names it (*Vertical run*, *Horizontal
  run*) once Direction is answered. The suspension ruler turns with the run
  and stays at the front fin's end.
- **Live from the first answer,** as asked: "as soon as you select a model,
  it appears without color if not selected any color, so it should appear
  live wherever possible". Decided with the user:
  - **A size not chosen yet** is drawn at a typical one, and changes as each
    is chosen, with *Typical size* on the card. For baffles that is the
    type's first answer to each, which the form opens on. A cloud is drawn at
    1200 where its shape comes in it, else its middle size. A Fly is drawn at
    its first size, and a tile block at its usual size and grid.
  - **No colour yet** is a plain light grey, on the product's faces only (its
    rods, rails, grids and fixings, and the soft white edges of a Pebble or
    a cloud, keep theirs),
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
  - or the set being built changing, from an answer, a key, another product
    or Reset settings.

  Three seconds out of use, it **rests**: it fades as it slides back into the
  sidebar, both over 0.7 s, and leaves its **Product view** tab on the edge.
  It's the fold, done for you, and it isn't remembered. Going back to the
  sidebar, any change to the set, or a click on the tab brings it out again
  (0.3 s). The pointer crossing the tab doesn't, since the tab sits on the
  edge between sidebar and ceiling. Resting, it draws no frames.
  - **A fold by hand** stays folded however the sidebar is used, until the
    set next changes or its tab is clicked. It isn't remembered: every visit
    starts with the card out.
  - `IDLE_MS`, `FADE_MS` in `ui/BuildPreview.jsx`.
- **It comes back out by itself,** as asked: "the product view is not opening
  automatically in many scenarios, fix that". Walking each one with a mouse
  found it stayed in after a product was picked on the start screen, after
  the editor closed, after Preview, and for good once folded by hand (the
  fold was written down per viewer and outlived every visit). Now it comes
  out when the start screen or the sign-in box goes, when the editor closes,
  when Preview ends, and whenever the set changes, a hand fold included.
  Then it rests again three seconds later unless it's in use, as above.
- **Always there, folding sideways:** asked for as "when it collapses, it
  should collapse horizontally towards the sidebar instead of vertically".
  The chevron slides it back into the sidebar, clipped at its edge so it
  goes in rather than over it. A slim **Product view** tab is left on the
  edge where it went in, and clicking it pulls the card out again. Nothing is
  drawn while it's in. It goes into the sidebar in Preview and while the
  editor is open, tab and all, as the product card goes.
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
  saved by somebody else is "no such draft", like one that never existed. The
  app calls these under `/ceiling/api` (see Accounts); `/api` is the same.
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
that works one day and says "no account" the next.

**The session is an httpOnly cookie over a row in the database**, not a signed
token — so signing out ends the session rather than asking the holder to stop
using something still valid. `lib/auth.js` holds no token and reads no cookie;
it keeps a copy of what the server last said.

**Same origin or the cookie does nothing.** Vite proxies `/api` to the API in
development, and CloudFront does it in production. A browser on one port
talking to an API on another is cross-site, and would neither store nor send
the cookie.

**Passwords went through scrypt** — a key derivation function, deliberately
slow and memory-hungry — with the parameters stored alongside each hash. Since
21 December sign-in takes no password, so nothing is hashed or compared; the
module stays for the hashes already stored, should passwords come back.

`server/data/` is gitignored: it is real data, and it is generated on first run.

## Analytics

**The wall configurator's analytics, shared** ("we also have to add the
analytics like in wall configurator"). It follows the wall side's hand-off
(`ANALYTICS_HANDOFF_FOR_CEILING.md` in the wall repository). The user took
each of its recommended options:
- **One events store, the wall's.** Events go to the wall's
  `POST https://api.univicoustic.com/api/events`, which already takes requests
  from this domain, so nothing changed on its side.
  - **How a ceiling event is told apart:** `app: "ceiling"` is sent at the top
    of each event (kept once their store has an `app` column; dropped without
    harm until then) and in its properties (kept now). Its `url` is also under
    `/ceiling/`.
  - **Accounts:** a ceiling account's id is `ceiling:<id>`. The two apps have
    two account databases, and the wall's store looks an id up in its own.
- **The wall's keys, shared across the domain.** The consent choice
  (`uv_analytics_consent`), the visitor (`uv_anon_id`), the session
  (`uv_session_id`, `uv_session_ts`) and the first touch (`uv_src`).
  - **One banner serves both apps.** A visitor who answered it on `/wall/` is
    not asked again here, and the other way round.
  - **A visitor using both apps is one visitor.**
  - **The login stays separate.**
- **The wall's Tag Manager container,** `GTM-MKPS77QV`, with the same
  `{ event, uv, _clear }` push. GA4 and Brevo get ceiling events once
  marketing adds triggers for them in the GTM console (`uv.app` is
  `"ceiling"`).
  - **Off in the release for now, "events only"** (28 December 2026). The
    ceiling's events share the wall's names, so the wall's existing tags
    would fire for them at once: wall-worded Brevo follow-ups to ceiling
    users, ceiling emails into Brevo.
  - **To turn it on:** once marketing has added a "`uv.app` is not
    `ceiling`" condition to the wall-only tags, set `GTM_ID` in
    `scripts/deploy-app.mjs` and deploy.
- **Where an account came from is kept on the account,** as the wall keeps it.

**Strict opt-in** (`src/lib/analytics.js`, a port of the wall's):
- **The banner** (`ui/ConsentBanner.jsx`) shows until it is answered: bottom
  centre, over everything including the sign-in box, and never in the way.
  - **The wording is the wall's,** which legal supplied, with the same privacy
    policy link.
  - **Accept all** sends what was waiting, then everything after.
  - **Decline, or the ×,** sends nothing, ever.
- **Before an answer,** events wait in memory. Tag Manager is told of each
  event regardless, but its own triggers wait for the consent key, as on the
  wall.
- **Batches go out** every 10 s, at 20 events, or when the tab is hidden or
  closed. At most 200 are held, and a failed batch is retried.
- **No beacon, unlike the wall app.** Every batch is a `keepalive` fetch with
  no cookies, the last one included. Measured: a page leaving for another
  site lost its last batch by beacon.
  - **Why:** the store is on another host, so a JSON post needs a CORS
    preflight. A beacon carries cookies and the batches don't, and the
    browser caches those two kinds of preflight separately. So the beacon
    always needed a fresh preflight, which a page that is going cannot wait
    for.
  - **The fetch** goes straight out on the preflight the earlier batches left
    (the store allows ten minutes).
  - **Within the browser's 64 KB** for requests that outlive the page: a
    leaving page sends the newest events that fit.
- **A session** ends after 30 idle minutes, and on signing out.
- **Analytics never breaks the app:** every step is wrapped, and nothing
  waits on it.

**On only in the release build.** `npm run deploy` sets `VITE_ANALYTICS=on`
(and `VITE_GTM_ID` once `GTM_ID` is set there), and nothing else does.
- **Development, the test servers and `npm run share`** send nothing to the
  live data: no banner, no dataLayer, no Tag Manager.
- **`VITE_EVENTS_URL`** points the events elsewhere, as the browser test's
  stand-in store does.

**The events** (`src/lib/tracking.js`). They use the wall's names wherever
the meaning is the same, so a funnel reads alike across both apps.

| Event | When | Properties |
|---|---|---|
| `configurator_loaded` | the page starts | `opened_from`: `link`, `session` or null |
| `product_selected` | the product changes | `from`, `to`, `product_name` |
| `product_dwell` | leaving a product, or the page (the wall's `category_dwell`) | `product`, `product_name`, `duration_ms`, `duration_seconds` |
| `preview_rendered` | the ceiling goes from no sets to some | snapshot |
| `preset_applied` | a layout preset or a saved layout is placed | `preset`, `preset_name`, `kind` (`preset`/`saved`), `product`, `mode` (`new`/`add`/`replace`), `placed`, `skipped` |
| `save_clicked` | a draft is saved, or Save is pressed signed out | snapshot + `result`: `saved`, `failed` or `sign_in_needed` |
| `download_clicked` | a download from the menu | snapshot + `format` (`png`, `jpeg`, `dxf`, `fbx`, `skp`) + `config_url` |
| `tech_specs_viewed` | a technical sheet is opened | snapshot + `sheet`, `sheet_name` |
| `link_copied` | Copy link | `sets`, `length`, `config_url` |
| `reset_clicked` | Clear, confirmed | snapshot (what was cleared) |
| `saved_list_opened` | the drafts screen opens | `count`, once the list has come |
| `draft_opened` | a draft is opened onto the ceiling | `sets`, `dropped` |
| `view_toggled` | Walls, Measure or Preview | `view`, `on` |
| `walkthrough_started` | the tour starts | `auto`: true for a new account's first time |
| `tips_toggled` | the light bulb | `on` |
| `configuration_abandoned` | the page closes, for somebody signed in | snapshot + `config_complete` |
| `user_registered` / `user_logged_in` | a new account / any other sign-in | `method: "email_only"` (+ the account's source on a sign-up) |
| `user_identified` | signed in, or found signed in at start | `email`, `user_id`, `signup_source`, `signup_campaign` |
| `user_logged_out` | signing out | none |

- **The snapshot** is the ceiling's version of the wall's configuration
  snapshot. It goes on the outcome events.
  - **What it holds:** `product`, `product_name`, `products` (all on the
    ceiling), `sets`, `units`, `room`, `ceiling_w_mm` / `_l_mm` / `_h_mm`,
    `coverage_pct` and `run_m` (baffles).
  - **The materials:** `codes` (the finish codes) and `lines` (item, finish,
    code, quantity), at most 20 of each.
- **`config_url`** is the link that reopens the ceiling, for the follow-up
  emails. It is null past the link budget (2,000 characters), since an email
  could cut a longer link.
- **`product_dwell`** counts only while the configurator is in front of
  somebody: the tab visible, signed in, no product screen up. Under a second
  is not counted.
- **`configuration_abandoned`** and the last dwell are sent as the page goes
  (on `beforeunload`, or `pagehide` on phones), once.

**Where a visitor first came from** (`src/lib/attribution.js`, the wall's
rules and key):
- **A campaign link's `utm_*` always wins.** Otherwise only the first visit is
  recorded, from its referrer:
  - another site → referral
  - any `univicoustic.com` page → website
  - no referrer, or this site → direct
- **The page is kept without its fragment,** because here a fragment is a
  whole shared ceiling.
- **The chooser at `/` records it too, by the same rules** (`home/build.mjs`).
  It is the same origin, so a visitor who goes on to `/ceiling/` keeps the
  site that sent them, not the chooser.
- **Sent with a sign-up** (`signup_source`), and kept on a NEW account only
  (`server/db.mjs`, `cleanSource`). The columns have the wall's names:
  `signup_source`, `signup_medium`, `signup_campaign`, `signup_content`,
  `signup_landing_url`, `signup_referrer`, `signup_at`.
  - **Cleaning:** only those keys are kept, each trimmed and cut to 500
    characters.
  - **Older databases** gain the columns on start, and their accounts have
    none.
  - **The browser is told `signup_source` and `signup_campaign`** (`/me`,
    sign-in), for `user_identified`.

**Where to see it:** the wall's dashboard,
`https://api.univicoustic.com/api/admin/analytics?key=<the wall's ADMIN_TOKEN>`,
with its Excel download and its export (`/api/admin/analytics/export`). GA4
and Brevo see the events once Tag Manager forwards them.

**The wall side's part, written but not deployed (24 December 2026):** the
wall repository's branch `ceiling-analytics-app-filter`, cut from
`wall-base-path`.
- **The `app` column:** old rows are filled in by their URL; new ones take
  the app they send.
- **`&app=wall|ceiling`** on the dashboard (an App picker), the Excel and the
  export.
- **Ceiling account ids** shown in full.
- **The wall app's beacon** replaced by the same keepalive fetch as here.

**Not done here; marketing's to do:**
- Tag Manager triggers for the ceiling's events
- a marketing-consent box on the ceiling's sign-up (the wall's form has one;
  `marketing_consent` is not sent, which Tag Manager reads as "no change")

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

**The Statement Solution pictures** (`node scripts/shoot-statements.mjs`, with
the dev server running) go in `assets/previews/statement/fly/` and
`assets/previews/statement/pebble/`, one WebP per design. That is 27 in all,
363 KB, of each Fly and Pebble design seen from below. The View in detail of
a Fly's or Pebble's Statement Solution loads them; see *View in detail, each
design seen from below*.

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
  is in the top bar whatever the Product. (What it draws changed since: a box
  round the selection — see *Measure*, below.)
  - Each set is measured by its own real size (a cloud's, a Fly's or a
    Pebble's plan from its model), turned the way it is turned. A cloud on the
    diagonal is measured from the box it turns into (`planRect`).
- **Auto align** ("when we have selected multiple models and click on auto
  align, they align in a line, like one of the edges would be on the same
  line"). Select two or more sets (Shift-click, or drag a box) and the
  floating selection bar offers **Auto align**.
  - It puts one edge of every selected set on one line. Sets spread across
    are a row and get their back edges, middles or front edges lined up.
    Sets spread front to back are a column and get their left edges, centres
    or right edges lined up. It picks whichever moves them least, onto the
    line where most of them already are. A note under the bar says which.
  - The selection's editor (the pencil) had a **Line up** panel too (Auto
    align and the six edges by name). It was removed, as asked: "remove
    alignment from edit modal when grouped together". Auto align stays on the
    selection bar.
  - Only the line moves; nothing is spread out along it. A line that would
    put one set on another, an obstruction or off the ceiling is refused, and
    the note says why (Auto align tries its next-best line first). One undo
    step.
  - `lib/align.js`, `alignSelected()` in the store.
- **Arrange** — it was **Clean up** ("please add a cleanup button , on
  clicking which , the models on the ceiling auto aligns in a good way"),
  renamed as "Clean up is the wrong term to use - use something like organise,
  arrange, assemble" (its message "Arranged 6 sets into 2 rows", the tip and
  the walkthrough too; `cleanUp` underneath). In the top bar beside Clear all.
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
  number in the box. One drag is one undo step. (`HeightStepper` in
  `ui/bits.jsx`.)
  - **The sidebar too,** now: "make the suspension on the sidebar a slider".
    `HeightStepper` is the slider over the box everywhere, so a baffle set's,
    a Fly's and a Pebble's Suspension height in the left sidebar (and the
    right-hand panel) can be swept. On baffles, the product view's ruler
    follows it as you drag. The cloud's was a slider already.
- **One pebble or wing can be turned on its own** ("can we make the pebble's
  and fly's set's individual pebble and fly rotatable - both horizontally and
  vertically"), then in more than one direction with handles like Fusion's
  Move/Copy ("for the tilting functionality, can u use fusion as a reference").
  Three angles: **Spin** turns it about where it hangs, all the way round
  (0–359°), **Tilt X** tips it front to back and **Tilt Z** side to side
  (each ±30°). Listed in that order, the green one first ("for the tilt
  rotation in pebble and fly, could we reorder them to be green in top
  first"): the boxes, the editor's summary ("Spin 30°, Tilt X 10°") and the
  handles all read one list, `TURN_KEYS` in `lib/pieceTurns.js`.
  - **The tilt limit** was ±45°. Then: "blue and red line can only tilt 30
    degrees, green can 360". Dragging a handle, typing in a box, or loading
    a saved design all hold Tilt X and Tilt Z at ±30°; an older design
    turned further comes back at 30° (`PIECE_TILT_MAX` in
    `lib/pieceTurns.js`).
  - **30° is measured from the ceiling.** "it looks more than 30 degree, are
    u taking the right plane of reference?" It wasn't: each angle was
    counted from how the piece hangs in its model, so:
    - a Fly wing, which already leans 6.4°, went to 36.4°;
    - with both tilts at 30°, any piece sloped 41.4° (a Fly wing 46.4°).

    Now the panel's face is held to 30° from the ceiling, its own lean and
    both tilts counted (`PIECE_SLOPE_MAX`, `slopeOf`, `heldAngle`).
    - A tilt stops at the nearest whole degree that keeps the face within
      30°. A Fly wing tips 23° the way it leans and 30° the other way;
      with Tilt Z at 20°, Tilt X goes to 22°.
    - The drag's angle box and the angle panel both show how far the face
      slopes from the ceiling.
    - Each piece's face is measured when its model loads (`normal` on its
      outline; `lib/pieceBase.js`).
    - Spin never changes the slope; it stays free all the way round.
  - **On the ceiling: double-click a pebble or wing.** Fusion's handles come
    up on it: a short arc for each angle in its colour (Spin green, Tilt X
    red, Tilt Z blue) with a round handle in the middle, on the side facing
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
    - **Only where it is when let go counts.** Turned on past a rail until
      it is clear again, it stops being red, and let go there it is kept.
      Asked for: "while holding it, i turn it more and now its not hitting,
      but when i leave it, it will still return to the position because we
      hit the hardware previosly while we were holding it, we dont want
      that". Before this, the test was swept: a piece turned through
      anything stayed red for the rest of that drag.
    - **The + / − buttons and typed angles are tested too.** Asked: "when
      we do rotate the individual fly pebble from + - buttons, it is hitting
      the hardware sometimes, its not hitting when we do it from handle".
      Each step, or angle typed, is put through the same clash test from
      where the piece is now. One that would touch is not taken: the angle
      stays, and the box says "Tilt X 10° would touch the hardware or
      another wing — it stays at 5°". The boxes are outside the 3D view, so
      each Fly and Pebble set registers its model and pieces for them
      (`three/pieceRegistry.js`, `turnTouches`). (Typed angles were not
      tested before.)
    - **Near never goes in, a step at a time.** "with handles it wasnt going
      through the hardware (good) but with the input fields, i could have
      them clash with the hardware to some extent". A drag is one turn from
      where it was pressed; + and − are 5° turns, each from where the last
      one left the piece. Anything a turn started out touching (within the
      3 mm margin) was left out of that turn. So once a step brought a piece
      within 3 mm of a rail, the next step ignored the rail and could go a
      little in, and the next further. Now anything the piece is NEAR at the
      start of a turn (within the margin, not in it) may stay near or come
      away, never go in (`lib/turnClash.js`, `turnRefused`). Steps now
      add up to no more than one drag would; a drag follows the same rule.
      Something a piece is already IN at the start, which only a design
      saved before 18 December can be, is still left out, so the piece can
      be turned free of it; the first turn that finds it out holds it out.
    - **The piece is tested as its real shape:** its convex hull in 3D, the
      wing or pebble itself. Before, it was its outline seen from above,
      stretched from its lowest point to its highest. That wrongly reported
      touches: "even tho it can rotate, its very limited, even tho the
      fly/pebble is not touching any hardware it says its touching", with a
      photo of real Flys overlapping without touching.
      - A Fly wing hangs 6° off level, so its old box was 81 mm deep around a
        39 mm panel.
      - A pebble is cushion-shaped, thinner at its edge than in the middle.
      - So rails, rods and neighbours 13–60 mm clear were called touching.
        Measured on a Fly 4 and a Pebble: 32 of 38 stops weren't real. Now
        all 36 are, at a gap of 0–3.3 mm.
    - **How far they turn now** before something is really in the way,
      measured per piece:

      | | Tilt | Tilt Z | Spin |
      |---|---|---|---|
      | Fly wing | 5–17° (was 3–6°) | 24–27° (was 11–12°) | −30°, into the next wing |
      | Pebble | mostly free | 14–24° (was 11–17°) | mostly free |

    - `lib/turnClash.js` does the test; `three/turnClash.js` gathers what is
      near the piece when the handle is pressed, and builds each piece's
      solid (three's `ConvexHull`).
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

### Deploying to S3

The whole plan is `DEPLOY-CEILING.md` at the top of the repository. In short:
one CloudFront distribution for `configurator.univicoustic.com`, shared with
the wall configurator; the ceiling app at `/ceiling/`, its models and textures
at `/ceiling/files/`, its API at `/ceiling/api/`. One origin, so no CORS.

**The bucket is `univicoustic-ceiling`** (`ap-south-1`, private, created 23
November 2026), holding the app under `ceiling/` and the files under
`ceiling/files/`. Database backups go to `univicoustic-ceiling-backups`.
Nothing is served from them yet: CloudFront is not set up.

**`npm run upload-files`** puts exactly the files the app loads there: 686
files, 773 MB, of the 2.4 GB asset folder (`scripts/upload-files.mjs`).
- **Uploaded:** the models the catalogue lists, except the room (it cannot be
  picked); `textures/` without the Pebble print sources; the tile previews;
  the web copies of the product pictures; the two Colour Core lists.
- **Left behind:** `fixed_presets/`, `helper/`, `inspiration/`, the
  product pictures as supplied, `textures/pebble/statement_solution/`, and the
  FBX originals the catalogue does not list.
- **A dry run unless `-- --go`**: it lists what would go up, compares that with
  what should, and with what the bucket already holds, file by file and size
  by size. With `--go` it is an `aws s3 sync`, so only what changed goes up,
  with a day's cache.
- **The two catalogue lists in `textures/ceiling-tiles/`** always show as
  "would upload": the API rewrites them with a new time whenever it rebuilds
  the catalogue, and only that time changes.

**`npm run deploy`** is a release of the app (`scripts/deploy-app.mjs`).
- It builds with `VITE_ASSET_BASE=/ceiling/files` into `dist-release/`, not
  `dist/`, which `npm run share` serves.
- It uploads the hashed JavaScript for a year, the rest for a day, and
  `index.html` uncached, then clears CloudFront's copy of `index.html` when
  `CEILING_DISTRIBUTION_ID` is set.
- **It never deletes**: the models live under `ceiling/files/` in the same
  bucket, so a sync of `ceiling/` with `--delete` would remove every one of
  them. And a tab opened before a release still asks for that release's
  files.
- A dry run unless `-- --go`.

Both use the AWS CLI's own credentials (`AWS_PROFILE` picks a profile), and
`CEILING_BUCKET` overrides the bucket. Neither reads or stores a key.

**The catalogue stays on the API**: a bucket cannot build anything, so the
API still needs a copy of the files to measure (`ASSET_DIR`). Where it is
built in production is still open (DEPLOY-CEILING.md, 6.6).

The builder needs the frontend's `node_modules` (it measures models with
three.js), so the machine the API runs on needs `app/` installed too.

### The chooser at the domain's root, and the wall at `/wall`

Asked for: "can we have the wall configurator route be /wall and ceiling be
the usual /ceiling", and at the root "a small chooser page". The plan is
section 14 of `DEPLOY-CEILING.md`. It moves the live wall app, so its owner
does that half; this side's half is done.

**`home/index.html`** is the page at `configurator.univicoustic.com/`:
- **One room, with a marker on each product.** The photograph of the living
  room as it was sent to us (its terracotta wave wall, its clouds), and on it
  two markers, each a link: a pin on the wall labelled "Wall Configurator",
  to `/wall/`, and a pin on the big yellow cloud labelled "Ceiling
  Configurator", to `/ceiling/` ("make two interactable elements each sitting on their
  respective products ... on clicking them we will navigate to either wall
  or ceiling configurator").
  - **One picture, never changing** ("dont do the picture change thingy,
    just keep one image there without having it change, and it will be the
    original one"). For a day it was fifteen pictures of the room, other
    walls and ceilings from `landing-room-options/`, fading one into the
    next; those are out of the app now.
  - **The markers never move** ("place the buttons in a position where they
    wont move"): `WALL_SPOT`, on clear wall above the sofa, and
    `CEILING_SPOT`, the middle of the yellow cloud (`home/build.mjs`).
  - **Served by the ceiling app** at `/ceiling/rooms/` (its `public/rooms/`):
    the domain's root serves only this page and its root files (the
    `site-root` function). 2000 and 1000 px WebP (112 KB, 39 KB), made from
    the photograph as sent.
- **Full screen, never scrolling** ("we need to make it full screen"). The
  room is the whole window; the logo (top left) and the question (bottom
  right) float over it on white panels.
- **The logo is the brand's whole lockup:** the wordmark over its tagline,
  "MAKES SOUND SENSE" ("remove the configurators from top and write the
  intended tagline under the logo").
  - **The supplied artwork, never retyped.** `scripts/build-brand.py` trims it
    into `public/brand/lockup.png` (720 px), beside the wordmark it cuts for
    the app's own header.
  - **Big enough for the tagline to read:** 240 px wide, where the tagline is
    about 9 px high; 216 on a short window, 200 on a phone. The app's header
    leaves the tagline out, since at its size the tagline would be about 7 px.
  - **The "Configurators" label** that sat beside the wordmark is gone. The
    browser tab's title still says "UniVicoustic Configurators".
- **The look, white and quiet** ("make the landing page UI more refined,
  modern and more elegant, u dont have to use the univicoustic's color scheme
  for this landing page, tho we will use white mostly"):
  - **Colour:** white paper and a warm near-black ink (`--paper`, `--ink`),
    hairline rules, no brand red. The logo keeps its own.
  - **Type:** Newsreader, an editorial serif, at its optical sizes, for the
    question and the two names; Albert Sans for the rest. Instrument Serif and
    Instrument Sans were tried first; the design detector flags both as faces
    every new page reaches for.
  - **The markers as an architect annotates a drawing:** a small white pin on
    the product, a hairline down to a white label, its arrow drawn as an SVG.
    Hovered or focused, the label lifts and its arrow turns ink; focus draws a
    white and ink ring that reads on any part of the photograph.
  - **Shape and depth:** corners of 6 px, soft long shadows.
  - **Motion:** one entrance as the page opens (the question settles, then
    each pin lands and its label rises), and a slow ring round each pin.
    Reduced motion: neither.
  - **The question sits bottom right,** over the window and the table, where
    neither marker is however the room is cropped. Bottom left, over the sofa,
    it covered the wall's label on a short laptop window (1366 × 640). Under
    720 px of height it steps down a size.
  - **The pin's middle is the spot:** its radius, `PIN_R` (15 px), is the
    CSS's offset and the fit's alike.
  - **How it fills the window:** the picture covers it, centred as composed,
    moved only as far as keeps both markers whole in view, labels and all,
    8 px from the edges (`EDGE`). The markers are measured as drawn: a label
    is a fixed size in pixels however large the picture, so a share of the
    picture could not hold it (on a 390 px phone the ceiling's label ran 4 px
    past the edge). A 16:9 window shows it all; a 4:3 one its middle three
    quarters.
  - **A phone held upright** is too narrow for that: the picture is drawn as
    large as keeps both markers whole, and a blurred copy of it fills the
    rest.
  - **Never under the logo or the question,** 8 px clear of both, and never
    one marker over the other. Where the placement above would put a marker
    under one, the fit tries in turn:
    - the room moved as little as it can, still covering the window;
    - the question without its motto, then without its lead too (a phone
      held sideways shows the heading alone);
    - the room drawn smaller, 4% at a time.

    Where nothing was under them, the room sits exactly where it did. The
    logo and the question are measured from their layout, so the entrance's
    movement does not fool it. Two windows smaller than any phone's (320 and
    360 wide by 320 high) have no placement that clears everything: there the
    question is at its least and covers the wall's label.
  - **Where covering the window and keeping the markers 8 px in cannot both
    be had** (a 320 px phone, the picture 8 px wider than it), the markers
    win and a sliver of the blurred copy shows.
  - **Without JavaScript** the plain cover crop (CSS), with both markers.
- **One file, about 19 KB,** the picture and the logo beside the app, and
  two Google fonts.
- **A second small script, the hand-off to the wall app**, which the wall
  side asked for. Its sign-up tracking reads where a visitor came from, and
  arriving through the chooser would make every visitor come from the
  chooser.
  - **A visitor who reached the page from another site:** the wall marker
    carries that site's host as `?uv_ref=`.
  - **A query on the page** (a campaign's `utm_*`, a `?dl=`) is carried on as
    well. CloudFront normally sends such links straight to `/wall/`, so this
    is the fallback.
  - **The ceiling marker is never touched.**
- **Generated:** edit `home/build.mjs` and run `node home/build.mjs`. To look
  at it, use `node home/preview.mjs` (http://localhost:4291/), which also
  serves the logo and the pictures from `/ceiling/` as the live site does.
- **Beside it,** the root's `robots.txt`, a sitemap listing `/`, `/wall/` and
  `/ceiling/`, and the Google verification file, carried over from the wall
  app's root.
- **`npm run deploy`** uploads them to `home/` in the bucket, never cached.
  Two CloudFront functions (in the doc) serve them at the root. They send
  every old wall address on to `/wall/…`, and `/` with a query (a campaign
  link) straight to `/wall/?…`, keeping the query and the visitor's referrer.
- **The wall side's questions** about tracking, shared storage, refreshes and
  Search Console are answered in the doc (14.5). None of the ceiling app's
  own browser storage or cookie names clashes with the wall app's. Its
  analytics shares four of the wall's keys on purpose (see Analytics).
- **The chooser keeps the first touch for both apps,** in the wall's
  `uv_src`, by the same rules (see Analytics). A visitor who goes on to
  `/ceiling/` keeps the site that sent them, not the chooser.

**The ceiling app's "Wall configurator" link is `/wall/`** (`TopBar.jsx`).
**Live since 21 December 2026:** the wall app at `/wall/`, the chooser at `/`,
old wall addresses redirected (DEPLOY-CEILING.md, 14, "Done"). The wall app's
next release must be built from its `wall-base-path` branch, or one with it
merged.

### The API behind CloudFront

In production the API sits behind CloudFront on the shared domain
(`server/edge.mjs`):
- **It answers on `/ceiling/api/*`**, and on `/api/*`, the same routes.
- **With `ORIGIN_SECRET` set, only CloudFront gets in.** CloudFront adds
  `X-Origin-Verify` with the secret, and a request without it, or with a wrong
  one, is answered 403 before anything else is looked at. The comparison is
  constant-time. Unset (local, the test server), nothing is asked.
- **The login limit counts the visitor, not CloudFront.** Behind CloudFront
  every connection comes from CloudFront's own addresses, so ten wrong
  passwords from one person would have locked out everybody on that edge. The
  visitor's address is read from `CloudFront-Viewer-Address` (IPv4 or IPv6,
  the port taken off), but only with the secret set: anybody can send that
  header, so without the secret it is ignored.
- **The session cookie is `Path=/ceiling`**, so the wall app's pages do not
  receive it. It was `Path=/`; a cookie from then is cleared on the next
  sign-in or sign-out, or signing out would leave it behind, still signed in.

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

### Baffles mapped to the collection sheet

Asked for, on a picture of the baffle collection sheet: "map baffle fields
according to it". Decided with the user: only the listed heights, and "with
edge band" is a rename only. Flow kept a range to type in at first; then "the
75-300 needs to be a button, actually 75 is height of shorter end 300 the
height of longer end", so it is one profile and one button. At first Box and Embossed
stayed and the finishes kept their extras; then "remove box and embossed
baffles option. also the colored blade will have only colored pet panels and
vmt will only have the wood finished in the series like in the excel" — so
the two types on the sheet are the only ones, in its finishes alone.

| | VMT Baffles (with edge band) | Blade |
|---|---|---|
| **Button** | VMT | Blade |
| **Thickness** | 20 mm HD, 40 mm PET Wool | 12, 25 mm |
| **Standard** | 20 mm: 100, 150, 200; 40 mm: 150, 200, 250 | 100, 150, 200, 250 |
| **Tapered** | 100-200, 125-225, 150-300 | 100-200, 125-225, 150-300 |
| **Flow** | 75-300 (75 shorter end, 300 longer), one button | 75-300 (75 shorter end, 300 longer), one button |
| **Length** | 1200, 2400, 2780 | 1200, 2400, 2780 |
| **Finish** | Wood Classic alone: WD-NC-07, 12, 13, 21, 22, 33, 34, 36 | Coloured HD PET alone (Solid Coloured PET) |

- **Names:** VMT by the sheet's name, its button "VMT" (`short`). The Blade
  is plain "Blade", button and all ("change the name pet blade to blade"):
  it was the sheet's "Coloured PET Blade", "PET Blade" on its button. Its
  material is still named where its colours are (Coloured HD PET). The whole
  name is in the button's title and the closed field. VMT's thicknesses are shown by their material, "20 mm HD" and
  "40 mm PET Wool" (`thicknessLabels`, `baffleThicknessLabel`).
- **VMT's HD is 20 mm** ("in vmt baffles , the thickness would be 20mm
  instead of 25mm"; it was 25), with the same heights, 100, 150 and 200.
  - **Saved designs:** a VMT saved at 25 mm opens at 20, the first thickness
    offered (`reconcile`), keeping its height, length and finish.
  - **Presets and walkthrough:** the three VMT presets and the walkthrough's
    example are 20 mm too. (The walkthrough said "20 mm HD" until its ten
    cards, which name no thickness.)
  - **On screen:** the fins are drawn 20 mm thick, since a model fin is
    scaled to the chosen size. Blade's 12 and 25 mm are unchanged.
- **Heights:** the listed heights only, as buttons with no "Other — typed
  below". **Flow is one button, 75-300:** its one profile, 75 mm at the
  shorter end and 300 mm at the longer, written `'75-300'` as a taper's are.
  It was a stepper over 75–300 (`depthRange`, which no shape has now). Its
  button is a third of the panel wide, like a taper's, and its help says what
  the two ends are. A set saved at a height no longer offered (a typed 175, a
  VMT at 80 mm, a Flow at a typed 200) opens at the nearest listed one, by its
  deepest end; for a Flow that is 75-300, built 300 deep as before.
- **Lengths:** 1800 is gone from both, so a saved 1800 opens at a length they
  come in. A new set, and an imported model, open at 2400 now
  (`OPENING_LENGTH`; it was 1800).
- **Finishes:**
  - VMT's Wood Classic is the sheet's eight codes, in ASCENDING order:
    WD-NC-07, 12, 13, 21, 22, 33, 34, 36 ("put the swatches for wooden in
    baffles in ascending order"; they were in the sheet's order, 12, 34, 36,
    21 …). Any baffle's wood is listed ascending (`woodAscending` in
    `baffleSwatches`). A VMT saved in another wood opens in the first of them
    (WD-NC-07 now), and the Paint tool won't put another on one and says
    why. The "Perimeter band" preset wears WD-NC-21 (it wore WD-NC-15).
  - The Blade's Solid Coloured PET reads "Coloured HD PET" on the Blade alone
    (`familyLabels`, `baffleFamilyLabel`). Pebble wears the same family under
    its own name.
  - **Each type has its one series.** VMT is Wood Classic alone (Designer
    Textiles and Concrete went) and the Blade Coloured PET alone (Colour Core
    Fabric and Ombre went); the Series question still shows, with its one
    answer. **On its own model file too:** the form puts a Blade on its file
    (`blade-standard` and so on) the moment its shape is picked, and a model
    set wears its TYPE's finishes (`modelFinFamilies`), not the longer list
    an imported model had (`MODEL_FIN_FAMILIES`, kept only for a model of no
    type) — which had offered all five on a Blade. A set saved in a finish that went opens in the type's series, at
    its first colour, and a single fin's own finish in one is taken off that
    fin, its other edits kept (`reconcile`). Paint's Custom list no longer
    names them for baffles.
  - **The Ombre run preset is a Flow run now** (same key, so a saved ceiling
    still finds it): Coloured PET Flow blades at 75-300 in Blue Fog, alternate
    mirrored so the wave reverses, as the fade did. Hidden from the bar since,
    with the rest of the baffles' presets.
- **Box and Embossed are withdrawn** (`withdrawn: true` in `BAFFLE_TYPES`):
  defined as they were, every part of them, and one flag away from coming
  back, but not offered. The type field lists only VMT and the Coloured PET
  Blade (`baffleTypesOffered`), and a set saved as either opens as a Coloured
  PET Blade, Box's model file let go (`reconcile`).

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

**Edge to edge only.** Spacing is asked as the clear gap the workbook quotes.
A second box for centre to centre (the pitch a setting-out drawing quotes) sat
under it for a while, and was taken out as asked: "Remove centre to centre
spacing input field in baffles". Only the gap is stored. The pitch, the gap
plus what one object measures across the run (`acrossUnitMm`, the fin's
thickness or the model's measured width), is still worked out where the
geometry needs it (`pitchOf`, `gapOf`, `baffleExtent`).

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

  **The camera stays where it is** when the Width, Length or Ceiling height
  changes, when the zone is reset to the room's, and when a zone change is
  undone or redone: "dont let the camera move from wherever it is". The
  ceiling changes under the view, and Home frames it again when you want.
  - **What moved it:** the camera rig re-framed to Home on every new
    ceiling, and the orbit's centre was a live prop at 80% of the ceiling's
    height, so a new Height also put the centre back on the middle of the
    room.
  - **Now:** the store asks the rig to hold the view (`viewHeld`, read once)
    from `_applyZone` and, on undo and redo, from `roomFor` when only the zone
    changed. The orbit's centre is taken once, at start (`orbitStart` in
    `three/Scene.jsx`).
  - **Choosing another room** still frames the view, and so does undoing one.

  **The room's geometry never follows the zone.** A zone is an area on the
  ceiling, not a resize of the building. Following it would shrink a procedural
  room's walls while its furniture stayed where it was authored — measured at
  2.72 m of desks standing outside the room — and would move a GLB room's slab
  away from the mesh it was measured from. Shrinking a zone drops sets and
  obstructions that no longer fit, reports how many, and one Ctrl+Z restores
  them; the zone is cleared when you change room, because a 15 m zone is not a
  boardroom.

  **Or drag an edge.** Asked for: "we should be able to increase decrease the
  size of the ceiling through arrows on the edge of the ceiling. it shouldnt
  decrease further if it there is a model in ur decreasing path".
  - **The arrows:** a small, flat red two-headed arrow (an arrow outline with
    a little thickness, not a round barrel) sits just outside the middle of
    each of the ceiling's four edges, 22 px on screen whatever the zoom. Its
    grab area is wider than it, so it is easy to catch. Hover one and it gives
    the width or length and "drag to resize".
  - **Dragging:** the edge follows the pointer in 100 mm steps, with the new
    size beside it. The strip it adds is shaded green, the strip it takes
    away red. Letting go resizes the ceiling in one undo step.
  - **Whole tiles for the left and front edges while tiles are up** ("we
    dont want this to happen"). Those two edges move every set with them, so
    a part-tile step would take the tiles off the line a dragged tile snaps
    to, and a piece dragged later would be put back. With tiles on the
    ceiling they step 600 mm; the right and back edges keep 100 mm
    (`edgeStepOf` in the store).
  - **It stops at a set.** Coming in, the edge goes no further than the
    nearest set's footprint on that side, to the 100 mm step short of it. It
    says "stopped at a product" rather than dropping anything, as the boxes
    above would. Nor does it go past 3–30 m.
  - **Nothing you didn't drag moves on screen.** The zone stays centred, so
    the camera moves by the half it re-centres. Dragging the left or front
    edge also moves every set and obstruction mark by the same distance, so
    each stays where it was on the ceiling. The camera rig doesn't re-frame
    after a drag, nor after a change in the boxes.
  - **Where they show:** hidden in Preview and from the downloaded plan. In
    the opening view the far two edges are off-screen; turn or zoom out, or
    use the cube's Bottom view, to reach them.
  - **Code:** `ceilingEdgeRange` and `resizeCeilingEdge` in the store;
    `three/CeilingEdgeHandles.jsx`.
- **Pick baffle parameters**, in this order, below the ceiling zone and X × Y,
  which stay at the top. Asked for as "the order of fields for baffles will be
  — type, shape, thickness, length, height, alternate direction option, and
  everything after that":
  1. **What the run is:** type (VMT / Blade / Box / Embossed) and shape.
  2. **The fin:** thickness, length and height (Baffle height, its face
     depth).
  3. **Pattern:** all straight, or alternate mirrored, above the finish.
     - **On the left panel** it shows for a **Flow (wave) or Tapered** run
       whatever its finish, and for a finish that fades: where mirroring does
       something you can see. Asked for: "Alternate Mirrored Option needs to
       be activated and placed in the side bar for the wave and the tapered".
     - **On a wave or taper it turns every other fin half round**, so the
       wave or taper runs one way, then the other (`shapeMirrors` in
       `lib/catalog.js`). It does this on runs drawn from the model files, as
       every VMT and Blade set is, and on the catalogue's own geometry, for
       VMT as well as Blade.
     - **Elsewhere it mirrors the finish only.** That covers a Standard fin,
       which looks the same either way round, and an imported model, whose
       own profile may be curved.
     - **Why it looked dead before:** on the model files it only ever flipped
       the finish, so on a plain-coloured wave it did nothing you could see.
  4. **Which way it lies:** direction.
  5. **How it is set out:** fins in the set, and spacing. The spacing still
     comes after the fin's thickness and length, as asked before: "thickness
     and length of the baffle needs to be asked before baffle spacing
     distance".
  6. **Its finish:** series and colour.
  7. **Suspension height**, last, because it is optional.

  It was direction first, then thickness and length, the set-out, the height,
  and the finish with the pattern; the rule below still holds. It began as the
  6 September meeting's rule for ceiling tiles ("that finishes all of your
  technical stuff. Now it comes to the product"), agreed with the user, with
  the spacing set against the fin it separates:
  - **Spacing** is set against the fin it separates, so it waits for the
    thickness. (It used to show a centre-to-centre figure as well, which
    needed the thickness; that box has been taken out.)
  - **The ceiling-fit limits on count and spacing** depend on the fin and on
    each other. On the left panel, a count or spacing that no longer fits
    (the count raised after the spacing, or the fin changed afterwards) is
    brought down to what does, in step with the "Limited by the ceiling"
    warning, so Place never silently refuses.

  The set editor keeps its finish at the top. Its "Dimensions & run" panel
  follows the order above. (A fin picker and a fin's own suspension height
  were here too, until single-fin editing was removed: see **No single fin**.)

  **Baffle height has a default**, given in its turn: it stays locked until
  shape, thickness and length are chosen, and then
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
  (`modelsFrom: 'blade'` in `BAFFLE_TYPES.vmt`). It is finished on every side.
  It was called "VMT Baffles (all sides VMT)"; it is "VMT Baffles (with edge
  band)" now, as the baffle collection sheet names it, a rename only (see
  *Baffles mapped to the collection sheet*).
  - **Shapes:** the same three as Blade: Standard, Tapered and Flow.
  - **Sizes and finishes are VMT's own:**
    - 20 mm HD and 40 mm PET Wool (was 25 / 50 / 80 mm, then 25 mm HD);
    - Standard's heights by thickness (100/150/200 and 150/200/250);
    - Tapered and Flow take Blade's profiles, because VMT publishes none;
    - Wood Classic alone, the sheet's eight codes (Designer Textiles and
      Concrete went too, and Signature Ombré before them; see below);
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
    - **Signature Ombré: no longer offered.** Asked for: "remove signature
      ombre finish from baffles". VMT was the only type that offered it, and
      its finish list no longer does (`BAFFLE_TYPES.vmt.families`), so
      neither the Series dropdown nor the paint panel shows it. The family
      and the code that draws it are kept, as described below.
      - **A saved VMT set in it** opens in VMT's first finish, Wood Classic,
        in a real wood colour and with no blend (`reconcile`). This is the
        same fallback a withdrawn finish has on an imported model.
      - **The Ombre run preset**, which was a Signature Ombré VMT, became a
        Colour Core Ombre Blade (Blue Fog), and is a Coloured PET Flow run
        now, since the Blade is Coloured PET alone (see *Baffles mapped to the
        collection sheet*).
    - **Signature Ombré** (as it was) is the 55 colours (BL-01 … YL-05), drawn with the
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
  - **Named and ordered as VMT,** for example *VMT Baffles (with edge band) ·
    Standard*, never as the Blade file it is drawn with.

  **Box is drawn on its own model**, on the same footing as VMT
  (`modelsFrom: 'box'`): Box's sizes, finishes, run and order line, with the
  shape from the file. (Box is withdrawn now, not offered, but kept whole: see
  *Baffles mapped to the collection sheet*.)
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
    - **Isolate:** a single fin was shown without the rails (Isolate no
      longer offers a single fin: see **No single fin**).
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
    applies to a box-mapped panel (`BOX_MAPPED`, `BoxPanel…`) and to a fin
    whose edges `matchEdgeUVs` mapped (below).
  - **A Blade's edge band and ends, mapped as a Box's** (`matchEdgeUVs`, on
    load). Reported, with the bottom edges of Wood Classic VMT fins circled:
    "on the edge band of the baffles, the textures appear distorted". Blade's
    file maps its edges with the fin's length running ACROSS the sheet and
    almost no u, so the veneer was drawn sideways across the edge and
    squashed. Now the front face's own mapping is fitted (u per unit along,
    v per unit down). An edge takes u along the fin as the face does, so the
    grain runs along it, and a v slice across its thickness. An end takes v
    down as the face does, and a u slice across. `trueScaleEdges` then
    re-slices them at the drawn size. A Box, mapped at build, is left alone.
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
    44 px they had wrapped four and one. For clouds they are three to a row
    now, about twice the size (see *Cloud Designer Textiles by colour
    family*).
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
  - **No map of the block's tiles in the editor** any more: "remove these
    icons, in the tiles pic". It was a chip per tile, laid out as seen from
    below, to pick one from — 70 for a 14 × 5 block. In its place one line:
    "14 × 5 tiles · 28 edited" (or "Tile 7 of 70" with one open, or "1 tile"),
    with **whole block** and **reset all** as before. A tile is picked in the
    3D view, and the editor's note says so: "To give one tile its own, Zoom
    into view and pick it there".
  - **Not changed:**
    - the tiny swatch on a bill-of-materials chip and the paint-in-hand
      swatch, which are labels, not pickers;
    - Colour Core's Structure pictures and the cloud Design pictures, already
      larger;
    - the old `TextilePicker`, which nothing uses.
- **Reset settings,** at the right of the product panel's header (Cloud,
  Ceiling tiles, Fly, Pebble, or Defaults for new sets): "Add an option to
  reset settings, like reset to nothing, but DOESNOT clears up the ceiling".
  - **What it does:** it blanks every answer in the form, as the product
    starts (`resetBrush` in the store, `emptyParamsFor`), and the form starts
    again from its first question.
  - **What it leaves:** everything placed, the ceiling zone, the selection,
    the undo history and the view. Clear all, in the top bar, is still what
    empties the ceiling.
  - **Undo:** the form's answers aren't in the undo history, so the reset
    leaves a note, "Settings reset. The ceiling is unchanged. Undo", which
    puts them back (`restoreBrush`). It goes after ten seconds, on another
    product, or once an answer is given, since Undo would then overwrite it.
  - **Off** while nothing is chosen yet.
  - **A batch of single flies part-placed** asks first, as changing product
    does.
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
    - **Under the form**, the shortcuts appear only once every answer is
      given, decided with the user ("everything below"). The Tool panel no
      longer waits (see *The Tool panel*), and Background sits under Ceiling
      zone.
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
  - **Always there, greyed until the form is answered** ("dont vanish the
    place and drag button even if its not available, just keep it greyed out
    in that case"). Until every answer is given, Place and Drag to select are
    greyed out and unlit, and one very small line under them says what is
    left, such as *4 still to choose — Grid type next*. The whole list is its
    tooltip. The panel used to be hidden until then.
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
  - **Changing the sidebar's form turns Place on,** as asked: "ON the place
    mode automatically whenever u change something on the sidebar".
    - Any answer in the product's form, the X × Y included, puts the tool on
      Place. It lets the selection go (as Place does) and closes an editor
      left open on a placed set.
    - Not the ceiling tiles' form: answering it tiles the ceiling (see *The
      ceiling tiled whole, once the form is answered*), and a fill puts
      Place down.
    - Opening or closing a section doesn't count. Only a change does.
    - `answer` in `ui/LeftPanel.jsx`.
- **Move** by dragging, or nudge one cell at a time with the arrow keys. A drag
  is one undo step, not one per cell crossed.
  - **Several selected move together:** "if multiple are selected, they will
    move together". Select them (Shift-click, or drag a box), then drag any
    one of them, and the lot moves by one distance, grouped or not.
  - **How:** a press on one of several selected keeps them all (`select`'s
    `press`, which every product's set passes on pointer-down). The drag then
    takes everything selected (`dragSet`, moved by `moveItems`, on the
    coarsest snap step among them, the ceiling edge holding).
  - **Let go somewhere taken** by a set not selected, the lot goes back
    together.
  - **A click, not a drag,** on one of them still picks it out alone when it
    is let go.
  - **Alt-click** singles one out at once, as before.
- **The product view is supersampled.** "these pixels are getting distorted":
  on a 1x or 125% screen the sidebar's product view was drawn at about the
  screen's own pixels (`dpr` [1, 2]), and its suspension wires — under a
  pixel wide at that size — broke into dashes, the fins' edges into steps. It
  draws at twice the screen's pixels at least, three at most (`PREVIEW_DPR`
  in `three/BuildPreviewView.jsx`), shrunk to fit: 638 × 598 behind a
  319 × 299 card. Still antialiased. Cheap at that size; the main view is
  unchanged.
- **A zoomed-in pop on a swatch.** "when we hover over colors or prints a
  zoomed in pop on hover should appear on it". Rest the pointer on any colour
  or print — a baffle's wood or PET, a Colour Core colour, a Designer Textile,
  a cloud's colour or design picture, a tile's veneer, perforation or print, a
  Fly's or a Pebble's colour, a Statement Solution design — and after a moment
  (140 ms, so passing over a row shows nothing) a 184 px copy of it appears
  beside it (twice as wide for a 2:1 swatch), with its name under it. To the
  swatch's right where there is room, else its left, level with it, kept on
  screen. Where a sharper picture exists than the swatch's thumbnail — a tile
  face's built preview, a Cloud Series design's 480 px picture (fitted, a
  shape on white) — it is laid over the copy once loaded.
  - **One for the whole app** (`ui/SwatchZoom.jsx`, mounted once in `App`): a
    swatch is zoomable by the class `swatch-zoom`, which the shared swatch
    classes carry (`SWATCH`, `WIDE_SWATCH`), so every picker built on them has
    it; a tile set's four panels and a cloud's design pictures carry it
    themselves. A swatch may name a sharper picture (`data-zoom-src`), a label
    (`data-zoom-label`) and `data-zoom-fit="contain"`.
  - **The copy** is the swatch's own element, cloned with no ids, data or
    aria attributes (so nothing looking for the swatch finds the copy) and no
    ring.
  - **Never in the way:** no pointer events; gone on the next press, key,
    scroll or wheel; not for a touch; the browser's own tooltip is held back
    while it shows (the title is set aside and put back); an unnamed
    placeholder (a field still waiting) does not zoom.
- **Designer Textile swatches show the weave, close.** Asked for: "can wee
  have designer textile textures thumbnails a bit more zoomed in, same for
  when we hover over them". Then, on how: "instead of thumbs we just import
  the panels and u show the zoomed in thing for the 5 panels at a time", at
  300 mm.
  - **Why not the thumbnails:** the catalogue's are 200 px pictures of the
    whole 1200 × 2800 mm panel, about 1 KB each. The weave isn't in them, so
    zooming them only enlarges the blur.
  - **What a swatch shows now:** the centre 300 mm of its panel, at 368 px
    (sharp in the 184 px hover pop at 2×). The thumbnail shows until the
    close-up is ready, and stays if one can't be made.
  - **How:** a swatch carries `data-textile-close={key}` and the style
    `textileSwatchStyle` gives it (`lib/textileClose.js`). One helper,
    mounted once beside the hover pop (`ui/TextileCloseups.jsx`), watches
    them:
    - only swatches on screen ask for their panel (a "View in detail" of
      275 panels fetches only what is scrolled to);
    - at most **5 panels** are fetched at once (`CLOSE_AT_ONCE`);
    - each is decoded shrunk, as the 3D sheets are, so the full 27 megapixels
      never exist; the centre is cut out and the panel let go;
    - the close-up goes on as the CSS variable `--textile-close`, so the hover
      pop, which copies the swatch, shows it too;
    - a swatch given another fabric in place (the colour-first picker's shade
      buttons) is followed.
  - **Kept between visits** in the browser's Cache Storage (about 30 KB
    each), so a panel (1–22 MB) is fetched once per browser, not per visit.
  - **Where:** the colour-first Designer Textile picker (baffles, clouds,
    tiles) — its shades, its fabrics, its "View in detail" — and the Fly's
    and the Pebble's "View in detail". The Fly's and Pebble's sidebar
    swatches are plain colours and stay so.
- **Edit from the hover.** Hover over a placed set and an **Edit** button
  appears on it, and nothing else: "only edit should be seen when hovering
  over model, and make that button a lil bigger". It was a chip: a small
  pencil saying Edit, with the set's name and design code beside it (*Hexagon
  cloud 1200 · CL-04 Blue*). The name and code are gone from it (a screen
  reader still hears them, and the editor's header shows them). The button is
  28 px high with 12 px type, where it was 20 and 10 (`three/EditChip.jsx`).
  Click it and the editor opens **as a modal** at the **far right** of the
  workspace, wherever the set is ("when opening the edit modal, the edit
  modal will open on the far right by default"; it stood beside the set
  before), so every change is visible as it is made. **And the camera comes
  in on the set:** "when i click on edit on hovering them, it should
  automatically zoom into the view". That is the editor's own **Zoom into
  view**, pressed for you once the editor stands where it will, so the set is
  framed in the space it leaves free (`openEditor(id, anchor, { zoom: true })`
  sets `editZoom`; `EditDialog` spends it). Only that button zooms: the E key,
  Duplicate and the group panel open the editor where the camera is. The
  button is centred on the middle of the set, which is always inside its
  outline on screen, so it can be reached
  without the pointer ever leaving the model. Escape, the close button
  or a click on the scrim closes it; it closes by itself if the set is deleted
  or undone away.

  **Not while Shift is held:** "when we are holding shift, the edit button is
  not visible on hovering, cause then it get accidently clicked while trying
  to select the panels". Shift-click adds a set to the selection, and the
  button sits on the set's middle, where that click lands. With Shift down
  the button isn't there, so the click selects; let go and it's back.
  `lib/shiftHeld.js` knows whether Shift is down from its keys and from every
  pointer move and press, so a Shift pressed while another window had focus
  still counts. It is let go on blur and when the tab is hidden. If the
  button disappears from under the pointer, it releases the hover it was
  holding, and the set beneath takes it back as the pointer moves.

  **Drag it by its header** to move it anywhere over the workspace, like a
  floating panel in Photoshop. It stays whole on screen: dragged at an edge it
  stops 16 px short, a window resize pulls it back in, and if it grows while
  low down (another tab, a field that opens more) it slides up rather than out
  of the window. A tab as tall as the workspace can only move across. A press
  that moves less than 3 px is a click, and the close button stays a button.
  Each opening starts at the far right again (`placement` in
  `ui/EditModal.jsx`).

  **Zoom into view**, in its header beside the close button, as asked: "add a
  button that says zoom into view, which zooms into the model we are editing".
  - **What it frames:** the set being edited, or every set of the selection or
    group being edited.
  - **How:** the camera keeps the direction it looks from and comes in until
    they fill most of the view (`frameView` in `lib/views.js`). It measures
    the sets as drawn, rods and all.
  - **Beside the editor, not under it:** the set is framed in the part of
    the view the editor leaves free, to its left now that it opens at the far
    right.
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

  **There is no right panel.** Everything it held is in the modal, in two tabs.
  **Which one you're in is plain to see**, as asked: "improve UI so as to
  users can determine better if they are in edit mode or BOM". The tabs are a
  two-part switch across the editor, the chosen half in red with its icon (a
  pencil, a list). The header's small heading says *Editing* (*Editing 2
  together* for several) over the set's name, or *Bill of materials* over
  *This ceiling*. A line under the switch says what the tab does: changes show
  on the ceiling as you make them, or a read-only count of the whole ceiling.
  - **Isolate is hidden for now** ("have we hid isolate options from
    everywhere?" — it wasn't, and then it was asked to be). The editor shows
    no Isolate button, and a double-click on a baffle run or a tile block opens
    nothing. `ISOLATE_OFFERED` in `lib/store.js` is the switch: the views,
    the chooser and the store's `askFocus` / `openFocus` are all still there,
    and true brings them back. The Paint panel no longer sends anyone to
    Isolate to paint one tile. What follows describes it as it was.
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
    own fields. **A ceiling tile's editor shows its print and nothing else**
    — "users should only be able to edit the print in a ceiling tile, nothing
    else, in editing modal": the pattern, or the veneer and perforation, or the
    fabric, and its print rotation; not the size, grid, thickness, VMT Print Series or
    Arte collection (`printOnly` on `TileFields`, `TileEditor` and the group's
    tile fields), and one tile has no print series of its own there. Rotate,
    Duplicate and Delete stay (decided with the user). **They look as Isolate
    showed them** — "make the edit view ui
    mimic to the isolate view ui (if there are some fields present in edit
    view and not isolate view, keep them too, we are just focused on UI
    here), like buttons and all wherever applicable": every field open, its
    options as buttons (type, shape, thickness, length, height, size, grid
    colour…), its help under it, section headings over them. Lists that are
    dropdowns in Isolate too (Series, Grid type, Range) stay dropdowns, and
    colour and fabric swatches stay swatches. The editor's own fields that
    Isolate leaves out — a baffle's type, shape, direction and pattern, the
    actions above — are kept. It is closed by **Done**, as Isolate is, where
    the × was. It had been every choice a dropdown ("if there are multiple
    options to choose, just use dropdown", `DropdownChoices` in
    `ui/bits.jsx`) in folded sections ("collapse the fields in edit modal by
    default for better UI", `Folds`); the editor uses neither now, and a
    group's shared fields still fold. A greyed option
    says why on its row ("no model yet", "600 × 600 only"); a typed spacing or
    height that is none of the presets reads *Other — typed below*. If the
    pencil is on a set that is one of several selected (a group, a marquee,
    shift-clicks), Edit holds the group tools instead (group, rename,
    ungroup), plus the fields applied to all of them at once. The chip
    says so (*· 2 selected*).
    - **Fields for all at once** only when they share a form (`specKey` in
      `lib/store.js`). **Tile blocks of one size share one**, whatever their
      range or grid ("this should not happen", with a Wood Classics block and
      a Wood Perforations one refused as "not all the same product"): the
      form is the print series, the face and the grid; where they differ it
      shows the first one's, and choosing makes them agree. Blocks of two
      sizes do not, since a print series is not made in every size, and the
      panel says it is the size that differs.
  - **Schedule / BOM**: the bill of materials **of what is being edited** —
    this set, or the several together — not the whole ceiling: "bom should
    only show the bom of the module in the edit modal" (`Schedule`'s `only`).
    Its units, its area ("This set takes 1.26 m² of the 52.5 m² ceiling —
    2.4%") and its lines; the line under the switch reads "Read only: this set,
    counted". It was the whole ceiling, with what the selection takes of it.

  **E** opens the editor on the current selection without hovering, for a
  keyboard or a marquee pick. While the editor is open the item shortcuts
  (arrows, R, D, Delete) are off, so Backspace on a focused button cannot delete
  the set being edited.

  It holds the hover while the pointer is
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
      always did. So does a click on the space round the ceiling (below).
- **A click on the space round the ceiling lets the selection go,** as asked:
  "if model selected, deselect it even if click outside on the space around
  ceiling grid".
  - **Before:** only a click on bare ceiling deselected; past the ceiling's
    edge nothing took the click.
  - **Now:** a click that hits nothing at all deselects and closes an open
    editor, as bare ceiling does. That covers the background, and the floor
    and walls when Walls is on.
  - **What doesn't:** a drag there still just turns the camera (r3f counts
    a miss only within 2 px), and neither does a right-click or a click
    while Space is held to pan.
  - `onPointerMissed` on the view's Canvas in `three/Scene.jsx`.
- **Hold Space to pan** — left-drag translates the camera instead of orbiting,
  and the cursor changes so the mode is visible. While Space is held the ceiling
  and the placed sets ignore the pointer entirely, so a pan cannot place a set
  or drag one out of position. Right-drag still pans as well. Releasing Space,
  or the window losing focus, restores orbiting — the blur case matters because
  alt-tabbing away never delivers the keyup.
- **A person on the floor, for scale** ("Add a person at the floor for scale
  just to see how it looks"; then "I have put a human model in models/human ,
  can you please look at it and try to use it"), `three/ScaleFigure.jsx`.
  - **Who:** the scan in `assets/models/human/rp_mei_posed_001_30k.fbx`
    (`FIGURE_MODEL`), RenderPeople's "Mei": a woman walking with a folder,
    one mesh of 30,004 triangles, 2.6 MB, its 2048 px colour texture inside
    the file. The file is in centimetres, so it is scaled by 0.01 to 1.70 m,
    its feet set on the floor; it already faces +z (`FIGURE_MODEL_TURN = 0`).
  - **Loading:** fetched once the scene is up, once for the page, so the first
    picture doesn't wait for it; no one stands there until it has come.
  - **If it can't be had** (a missing file, a failed fetch): a plain grey
    mannequin of capsules, 1.75 m, stands in, and the console says why.
  - **On the site:** the catalogue doesn't list it, so the upload names it on
    its own (`wantedFiles`, `scripts/upload-files.mjs`).
  - **Where:** a metre in from the corner of the ceiling zone that Home looks
    toward (`figurePlace` in `lib/scaleFigure.js`), facing the middle.
  - **Why that corner:** Home stands at eye level by the opposite corner,
    looking up across the ceiling. A person by the camera's own corner, or a
    side one, falls below the frame.
  - **Never in the way:** it takes no click, is left out of the plan picture
    (`planHide`), and is in no document. `SHOW_SCALE_FIGURE` takes it away.
  - **On and off** ("add a button for human to be on and off"): the person
    icon under Pan, in the view controls on the right of the 3D view
    (`PersonButton` in `three/Scene.jsx`, the `showPerson` view flag). Lit
    while she's shown, which is how the app opens. Not saved with the ceiling,
    like Walls.
  - **Hovered, it says its height** and nothing else ("on hovering the model,
    just show its height"): a label over the head, **1700 mm** — measured on
    the file (1697 mm) and said to the nearest 10 mm, as `figureHeightLabel`
    does; the mannequin says 1750 mm.
    - Found by a ray of its own on the canvas (`useHovered`), at most once a
      frame, not by the scene's pointer events. So it still takes no click:
      a click on it selects nothing.
    - Not while a button is down (a drag or an orbit passing over it), nor
      while it is hidden for the plan picture.
- **The Pan button**, under Ortho on the right (a hand; under the paint
  bucket while that was shown): "pan tool
  add to the side as well — so either u can pan by holding right click,
  holding space, or toggling with the button". Click it and pan stays on,
  the button lit and the canvas saying "Pan is on — dragging pans the view
  … Turn off", until it is clicked again, Esc is pressed, or a tool (Place,
  Paint) is taken up. Space held and the button are kept apart
  (`spaceHeld`, `panLock`; `spacePan` is either), so letting Space go leaves
  a locked pan on.
- **Only the left button acts** (`three/pointer.js`). Selecting and moving a
  set, placing one, Drag to select, painting, clearing the selection on bare
  ceiling, and picking a fin or tile in Isolate all take the left button. The
  right and middle buttons are the camera's everywhere, over a set too:
  right-drag pans, and the middle button or the wheel zooms.
  - **The wheel zooms to the pointer,** not the middle of the screen: "when
    zooming in, zoom into where the arrow is, not the centre of the screen".
    What is under the pointer stays under it as the view closes in or backs
    off, and the point the view turns about moves with it, so the next turn
    is about where you zoomed. The same in Ortho (the zoom is about the
    pointer) and in the focus editors. The build preview has no zoom, so it is
    unchanged.
  - **All the way to what you point at.** Asked again: "zoom where the arrow
    is, not to the centre of the ceiling". Each notch used to be a share of
    the camera's distance to the orbit's centre (the middle of the ceiling),
    not to the spot under the pointer. Aimed at a far corner, the zoom stalled
    metres short; aimed near, it went on through the ceiling.
    - **Now it measures what is under the pointer:** the first thing shown
      that the pointer's ray meets (`depthUnder`). Before each step, the
      orbit's centre slides to that depth along the line the view looks down,
      so nothing on screen moves.
    - **So each notch takes the same share of the way to that spot** (about
      6%). It slows as it nears it, stops 0.4 m short, and never passes
      through. On a 7.5 × 7 m ceiling, forty notches at the far corner bring
      the camera from 8.1 m to 0.7 m, with the corner under the pointer to
      the pixel.
    - **Over nothing** (past the ceiling's edge), it zooms as before.
  - **A two-finger pinch on a touch screen zooms toward the fingers.** It
    used to zoom toward the middle: three-stdlib's controls never read where
    the fingers were.
  - **The controls are three.js's own now** (`three/pointerOrbit.js`,
    `PointerOrbitControls`), given to each canvas by `three/OrbitControls.jsx`
    in place of drei's three-stdlib copy, in `three/Scene.jsx` and the four
    `*FocusView.jsx`. That file also fixes a slip in three.js r183: a
    middle-button zoom read the pointer's x for both coordinates.
  - Before this a right-drag on a set moved it, and a right-click in Place put
    a set down.
  - Each handler asks first and does not stop the event, so the camera still
    gets the press.
- **Rotate** in place (a cloud 45°, anything else 90°), **duplicate** into the
  nearest free slot, **delete**, and **undo** (see below). Rotate works on
  several selected at once too: see the selection bar.
- **Ctrl/Cmd+C copies the selection and starts placing it,** as asked:
  "ctrl/command C copies the current selection and start the placing
  functionality for them, so they don't have to ctrl/command V".
  - **How it works:** select one set, several or a group, then press
    Ctrl/Cmd+C. A green or red ghost of the copy follows the pointer over
    the ceiling, like Place's. Each click lays a copy there, as one undo step,
    and you can keep clicking. Esc (or Stop on the notice) ends it, and
    Ctrl/Cmd+V starts placing the same copy again.
  - **Duplicate's rules:** the copies keep their layout and move in whole
    snap steps. A group copied whole comes as a group of its own (*Group 1
    copy*). Single flies go in batches and aren't copied.
  - **What it leaves alone:** text chosen on the page is still copied as
    text, and nothing is copied while Isolate is open.
  - **The sidebar's Shortcuts list** names it (*Ctrl+C copy, then click to
    place it*).
  - `copySelected`, `pasteAt`, `pastedItems` and `pasteDelta` in
    `lib/store.js`; `PasteGhost` in `three/CeilingGrid.jsx`.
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
- **No single fin.** A baffle run is edited as one, as asked: "remove single
  fin edit functionality altogether in baffles". There was a way to pick one
  fin (a click on it in the 3D view, or its number in the editor) and give it
  a suspension height of its own. Removed:
  - **On the ceiling:** a click on a fin selects the run, never the fin.
  - **In the editor:** no fin picker (All, 1, 2, 3 …) and no fin panel. The
    set's finish and its "Dimensions & run" are always there.
  - **In Isolate:** a run opens whole, with no *Whole baffle / Single fin*
    question and no *Single fin* switch. A click in its view picks nothing.
    Tile blocks keep their *Single tile*.
  - **Older ceilings and presets:** a fin with a height (or finish) of its
    own still renders that way. Changing the run's type clears the heights
    (below).
  - `ui/FinEditor.jsx` is kept, but nothing imports it, so single-fin editing
    can come back quickly if wanted.
  - **The set's suspension height is a slider** in the editor and in Isolate
    ("make the suspension height in the modal a slider"). The sidebar has it
    too (see *Suspension height has a slider in the editor*).
  - **No painting a fin:** the Paint tool paints whole sets. Isolate's Paint
    toggle is for tile blocks only.
  - **A new baffle type hangs afresh,** as asked: "reset suspension height for
    all the fins in the baffle when the type of baffle is changed". Changing
    a placed run's type puts the run back to the standard 450 mm and takes
    every fin's own height away. A fin keeps anything else it has, and one
    left with nothing is cleared. A change that names a height itself keeps
    that height. It's one undo step (`withoutFinDrops` in `lib/store.js`).
- **Obstruction mask** — paint cells blocked by lights, sprinklers, HVAC or
  beams. Nothing places on them and auto-fill skips them.
- **Univic Strip — WITHDRAWN.** "Vic Strip is no longer an option for ceiling
  tiles" (the "big strip" the 23 November meeting said would be removed).
  - **Not offered anywhere a range is chosen:** the Range list, the range
    viewer and the Paint tool (`TILE_RANGES_WITHDRAWN` in `lib/tiles.js`).
  - **Its folder stays on disk.** A ceiling saved with it still draws it, and
    that block's Range field shows it greyed as "no longer offered".
  - **As it was, for those saved blocks:** a ceiling-tile range on the same
    600 × 600 lay-in tile the CT ranges use. It asks for a **Style**, then a
    **Colour**.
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
  Then, as asked: "the order should be, size, quantity, type, color, and
  everything after that. ceiling zone will remain as it is":
  2. **Tile size** — 600 × 600 or 600 × 1200. The long one is still keyed
     `1200x600` in files; only the label changed. A fresh tile brush opens on
     this alone.
  3–4. **No Quantity, no Tiles X × Y.** These two asked how many tiles of
     the size to put on and in what block a click laid them. They were held
     to count rules (the ceiling's 600 × 600 tiles 8 at least, in eights;
     600 × 1200 8 at least, in fours), and a reminder over the canvas said
     "place X more to continue" when a delete left the total short. All of
     it went with "remove the quantity and xy thing from ceiling tiles, and
     when all the fields are filled just populate the whole cieling with the
     selection". Decided with the user, the count rules and the reminder went
     too ("Drop them"): the materials list gives the exact count. See *The
     ceiling tiled whole, once the form is answered*, below.
  5. **Grid type** — one dropdown: **15 mm Exposed T Grid, 24 mm Exposed T
     Grid, 15 mm Shadow Line Grid**. They were Tegular 15 mm, Tegular 24 mm
     and Silhouette 15 mm: "tegular name change to 15/25mm exposed t grid"
     (decided with the user: the widths stay 15 and 24) and "silhouette name
     change to 15mm shadow line grid" (`gridLabel` in `lib/tiles.js`). Names
     only; the keys and models are as they were.
  6. **Grid colour** — black or white, with "The grid is for visualisation
     only and is not supplied." under it. **A Silhouette grid is white
     only,** as asked: "in ceiling tiles, there should only be white grid
     option when silhouette". The field offers White alone there, and a
     Silhouette set black is put right (`gridColoursFor` in `lib/tiles.js`).
     The Silhouette preset is white too. The same line is printed under the
     BOM on the downloaded sheet whenever there are tiles. The grid is never
     on the schedule.
  7. **Tile thickness** (it was "Thickness": "thickness field name needs to
     changed to tile thickness") — 25 or 40 mm. There was a 12 mm board too, until "remove
     12mm tile thickness option"; a block saved at 12 mm comes back with its
     thickness to choose again.
  8. **VMT Print Series** (it was "Range": "the input field range name's will
     be changed to vmt print series"; its lists read "Choose a print series…",
     and the viewer View in detail opens is titled so) — **four main ranges: Arte, Wood Classics, Wood Perforations
     and Nest**. Asked: "four main categories in ceiling tiles are arte, wood
     classics, wood perforations, and nest (herraboard name change) — all the
     other textures come under arte". **Arte** is every printed range but
     Nest — Paisley, Ornate, Aster, Sculpt (Ornamental's prints are listed
     under Ornate and Arabic's under Sculpt: "they are not different
     categories") — and choosing it asks a ninth question, **Arte collection**, in a field of its
     own under Range (decided with the user). The other three are ranges, so
     choosing one chooses its range. Then the range's own options (base
     colour, perforation, artwork, sets) directly under it.
     - **How it is kept:** a param of its own, `category` — `'arte'` or the
       range's id — written by `reconcileTile` off the range whenever there is
       one. With none, Arte is kept while its collection is still to choose
       (chosen in the field, or left when a size drops the collection
       chosen), and nothing else is. `tileCategoryOf`, `tileCategoriesOffered`,
       `arteFamiliesOffered`, `tileCategoryMisfit` in `lib/tiles.js`. Arte is
       greyed out only where none of its collections is made in the size or
       board. Choosing Arte again keeps the collection already chosen.
     - **Names:** Wood Classic and Perforation are called **Wood Classics** and
       **Wood Perforations** now, and HeraBoard is Nest (see below).
     - **One tile's own Range** (in the editor's map) is still one list, every
       range grouped: an "— Arte —" caption over Arte's six, then Wood
       Classics, Wood Perforations and Nest. The range viewer (View in detail)
       lists them in the same order, under "Arte" and "Other ranges".

  9. **Print rotation**, in the tiles' editor only: "add one more option for
     rotation of print too ceiling tiles", then "donot put print rotation
     field in the sidebar". Every range's face turns, a print's artwork and a
     veneer's grain alike (decided with the user: "Every range,
     0/90/180/270°"), each tile about its own middle, the tile staying where
     it is in the grid.
     - **Which turns:** any quarter of a 600 × 600 tile. A 600 × 1200 turns
       end for end only (0° and 180°): a quarter turn would lay its long
       picture across the short side, squashed or cut, and the tile cannot
       turn in a grid whose modules run the other way. A 90° on a tile that
       is then made 600 × 1200 is dropped, and the tile lies unturned
       (`TILE_FACE_TURNS`, `tileFaceTurnsFor`, `reconcileTile`).
     - **Not in the sidebar:** the sidebar's form ends at the face, and
       answering that is what tiles the ceiling, every tile unturned. The
       editor turns them: click a tile (a fill is one group, so all of it is
       picked), then the pencil, and Print rotation turns every tile of the
       fill; one tile's own editor turns that tile alone. A tile with none (a
       fill's, a preset's, one saved before) wears its face unturned
       (`tileFaceTurn`). The sidebar's chain is a placed block's
       (`tileRequired`); the brush's own, with the turn on the end, is gone.
     - **Shown turned:** four pictures, each the print, veneer or fabric chosen
       above turned that way, with an arrow over it so a print that looks the
       same turned still shows which way (`FaceTurnField` in
       `ui/TileFields.jsx`).
     - **Clockwise as the room sees it**, as the pictures turn. Measured in the
       browser, looking up at a Floral quarter: a positive texture rotation
       turned the picture anticlockwise, so the angle goes in negated
       (`turnFace` in `lib/tiles.js`).
     - **Drawn on a texture of the tile's own** (`useTileFinishes`): a grain cut
       is one already; a shared texture is cloned (its picture is not), and the
       clone is let go with the tile.
     - **On the materials list:** a turned tile's line says "turned 90°", and
       turned and unturned tiles are lines of their own, since they go in
       differently.

  Because the range comes last, a range not made in the chosen size or board
  is greyed out in the list with the reason: Floral "600 × 600 only".
  Changing the size or board under a range that no
  longer fits drops the range and its artwork, not the size. Grid type and
  colour are per block, like every other answer. The edit modal asks the same questions in the same order.
  **A tile group's editor offers its Grid type too** ("when ceiling tiles are
  in a group, have the option to change the grid type too"): above its range
  and print (`TileFields` `gridToo`, from `GroupPanel`), applied to every tile
  of the group at once; Shadow Line takes white, as everywhere. One tile's
  editor still offers only its range and print.
- **The ceiling tiled whole, once the form is answered.** Asked: "remove the
  quantity and xy thing from ceiling tiles, and when all the fields are filled
  just populate the whole cieling with the selection". Decided with the user:
  - **Around the other products:** every tile on the ceiling goes ("old tiles
    are replaced"), and every module free of the other products and the
    obstructions takes one. Nothing else moves.
  - **Fill once, then leave it:** the answer that completes the form tiles the
    ceiling. A later change to the complete form changes the form, not the
    ceiling, and the form says so: "Changed since the ceiling was tiled".
    It is tiled again by **Fill the ceiling again** under the form, or by an
    answer that completes the form afresh (a new range asks its face again,
    and answering that tiles it).
  - **How it is laid:** one tile a module, on the lattice a placed tile snaps
    to, from the ceiling's corner, so a tile placed by hand later lines up.
    A strip narrower than a tile along two walls stays bare: the app has no
    cut tiles. Each tile is its own piece, and all of one fill are ONE SET in
    one tile group, "Ceiling tiles": each tile edited alone, Ungroup frees
    them to move, and a delete takes the set, as a placed block's tiles do.
    Each tile carries its place in the fill (`tileAt`), so no two neighbours
    are cut from the same grain, and a Floral set is quartered across the
    whole fill as it would be across one block. One undo step.
  - **Where:** `tileCeilingPlacements` (pure), `tileCeiling` and `answerBrush`
    in `lib/store.js`; `TileFillBar` in `ui/TileFields.jsx`. The sidebar's
    `answer` calls `answerBrush`. `setBrush` never tiles: the store's own
    callers set brushes up with it.
  - **Place is not taken up by the tile form,** as every other product's form
    takes it up: the fill is how the ceiling gets its tiles. Place, picked by
    hand, lays one tile a click where one is missing, any number.
  - **Speed:** the largest room, 14 × 10 m, is 368 tiles, worked out in about
    2 ms and drawn at about 44 frames a second in a headless browser.
- **Three grids: the 15 and 24 mm Exposed T Grids and the 15 mm Shadow Line
  Grid** (Tegular and Silhouette before the rename above), each at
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
    - **Black on a white grid, white on a black one:** first "The border has
      a thin line running in middle of it, its slightly dark, we have to make
      it darker, make it black", then "now if the grid color is black, it
      will be white lines, silhoutte only". The colour is
      `revealColourFor(gridColour)`: the white is the white grid's own, and
      an unanswered grid counts as black, so its reveal is white. Each block
      has its own reveal material (`revealMat` in `useTileBlock`), set with
      the grid's colour, so changing the grid colour repaints it. The strips (about 3 mm, in the slot down each rail)
      were drawn in the grid's colour with the tees, so on a white grid the
      reveal showed only as a faint grey line.
    - **How:** the loader finds them by shape (`revealStrips` in
      `lib/tiles.js`): a grid piece no wider across than 6 mm, inside a wider
      rail on the same edge. It untags them as grid, so the grid's colour
      doesn't paint them; the block gives them the reveal colour instead
      (`REVEAL_COLOUR`, #050505, on a white grid). Each
      keeps its rail's edge, so a field drops it with its rail.
    - **The Tegular grids** have no such piece and are unchanged.
    - **The corners don't overextend:** "the corners dont overextend". Each
      strip runs the whole length of its rail, out to the far edge of the
      rail across it, so at a block's outer corner and edges it stood about
      6 mm proud of the strip it meets.
      - **Measured at load:** `revealTrim` (`lib/tiles.js`) measures how far
        each strip runs past the one across it.
      - **Cut on each tile:** `useRevealTrim` (`three/useTileBlock.js`) cuts
        that end back to the other strip's outer edge, but only where the
        line ends. Each placed tile asks the ceiling (`revealEnds`,
        `lib/tileReveal.js`) whether another tile on the same grid abuts that
        side; across one on another grid, or nothing, the line ends.
      - **The result:** outer corners meet as a clean L, edges as a T, and
        inner crossings still cross as a +.
  - **The rod** is 828 mm on an 11.8 × 12.8 mm section, modelled standing, and
    scaled to the block's hanging height. It replaces `Grid Support.fbx`,
    which stays on disk.
- **Wood Classic and Perforation are two ranges** (named **Wood Classics**
  and **Wood Perforations** since, two of the four main ranges). They are the same lay-in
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

  **The perforations: 17 at 600 × 600, 12 at 1200 × 600.** They are read off
  `assets/textures/ceiling-tiles/wood-classic/Perforation/<size>/` by
  `npm run manifest`, so adding one is adding its file, rebuilding the
  catalogue, and `python scripts/build-tile-previews.py` for the picture in
  View in detail. PF-NC-35 to 39 were added to the 600 × 600 folder only
  (29 Dec 2026). A tile given one of them keeps it at 600 × 600; changed to
  1200 × 600, it loses the perforation and the form asks for one again, the
  veneer kept.

  The files are prepress sheets, with crop marks and a caption round the
  panel, so each is cropped to its panel before it goes on a tile
  (`PERF_BLEED`, 87 px of 7205; the new sheets are the same layout at 3602 px).
  **PF-NC-38 came as the panel alone**, 3514 px, which is a 3602 sheet less its
  two margins. It is drawn whole (`PERF_UNCROPPED`); cropped like the others it
  would lose 7 mm off every edge and wear its holes 2.4% too big.

- **Printed tile families** — CT1 Paisley, CT3 Ornate, CT5 Aster, CT6 Sculpt
  and CT7 Nest; the CT2 and CT4 folders are prints of two of these (below).
  (CT7 was HeraBoard:
  "Change heraboard name to nest in ceiling tiles" — a rename only, the codes
  and files are CT7's as before).
  **The Arte grid tiles' names** are the catalogue page's ("these will be the
  names for arte grid tiles", on a photo of it): Paisley (CT1, was Artwork),
  Aster (CT5-NC-01 under it; was Floral), Ornate (CT3-NC-01; was Heritage)
  and Sculpt (CT6-NC-01; was Embossed) — names only, in `PATTERN_LABELS`; the
  folders, codes and files stay, and a saved CT5 tile reads back as Aster.
  **Arabic and Ornamental are not collections**: "in ceiling tiles, the
  ornamental comes under ornate only and arabic comes under sculpt. they are
  not different categories". `PATTERN_MERGED` in `lib/tiles.js` folds CT4
  into Ornate (CT3) and CT2 into Sculpt (CT6) when the listing is read
  (`applyPatterns`), each after the collection's own prints. So Arte lists
  four collections everywhere: the sidebar, the editor, the range viewer, the
  paint tool, the schedule. The folders, codes and files stay: CT2-NC-03 is
  still the code ordered and its picture is still in `CT2/`. A ceiling saved
  with CT2 or CT4 opens as Sculpt or Ornate with its prints kept
  (`reconcileTile`), and `tileTypeOf` and `patternsFor` answer for the old
  ids the same way. Where this
  file says Floral, Heritage or Embossed of a tile, read Aster, Ornate and
  Sculpt. Each is a Type of its
  own beside Wood Classic. A printed tile's face is ONE image, so the range
  asks for a Pattern and nothing else: no base colour under it, no perforation
  over it. 595 mm square, one size.

  **The families are read off the folders**, not listed in code:
  `assets/textures/ceiling-tiles/CT<n>/CODE_595x595.jpg`, scanned into
  `patterns.json` by the API's catalogue builder. Drop a family's artwork in and
  it is a range with no code written — and no restart — which is how CT6 and CT7 arrived. An empty
  folder is not a range. Only their selling names live in code, because a
  folder called CT6 does not know it is the Sculpt range.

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
  - **One tile in another range.** Asked: "in ceiling editing modal, we
    should be able to change the range too not just the textures of the
    tiles". A tile picked in the editor's map (or in Isolate) has a **Range**
    above its textures, with the same list as the block's
    (`tileRangeOptions` in `TileFields.jsx`, shared). The store's
    `setTileRange` does the change:
    - **A tile placed by hand** is its own piece already, so it takes the
      range.
    - **A tile of a block** (a Fill's, a preset's, or one saved before
      blocks went down as their tiles) is not. The block first goes down as
      its tiles, each keeping its finish, in the block's group or a new one,
      as placing a block does. Then that one tile takes the range, centred
      where it was.
    - **The new range's first face goes on at once** (`tileFirstFace`), so
      the tile is never blank. The prints are straight under the Range to
      change it.
    - **One undo step.** The editor and Isolate follow the tile onto its
      piece.
    - **Refused, nothing changed,** if the range isn't made in the tile's
      board or the tile wouldn't fit beside its neighbours. A file that is
      a block already (Univic Strip) is one model, so its tiles aren't
      offered a range.

  Sets are read off the codes (`<design>_1` … `_4`), so any family supplied
  that way gets the same treatment. The edges of a set do not wrap perfectly
  in the artwork itself (`_2` to `_1` and `_4` to `_2`), so a repeated
  pattern shows a soft join every two tiles. That is in the files.

  **Which way up.** A tile's u runs along +x and its v along +z (measured on
  placed faces), and the artwork is flipped at decode so the top of each image
  is at the block's +z edge, which the Below view shows at the top. So the
  set's A B row is the +z row. (The editor drew its tile chips the same way,
  +z row on top, until the chips went.)

  **Printed artwork used to render as a mirror image.** three.js ignores
  `flipY` for an ImageBitmap, so every printed tile showed its file turned over
  top to bottom. That was invisible on a symmetric medallion, and it was why a
  Floral set would not meet. The fix is the one Cloud Series already had: flip
  at decode, `flipY` off. Wood Classic goes through a canvas, which three.js
  does flip, so it was always right and is not flipped twice.

  **Arte only at 600 × 600; Nest at both sizes** ("nest is available in
  600x1200 ceiling tiles as well, all arte tiles are only available in
  600x600"; before it, "remove arte series in ceiling tiles from 600x1200
  size").
  - **`PATTERN_SIZES` gives Nest (CT7) the long panel,** and no Arte
    collection. Sculpt (CT6, once Embossed) was the one Arte collection also
    pressed as a 600 x 1200 board.
  - **At 600 × 1200,** the Range list greys Arte out, "600 × 600 only", and
    offers Nest.
  - **An Arte block at 600 × 1200,** saved or with its size changed, loses
    its collection, and the print series is asked again rather than "Arte
    collection", every answer to which would be greyed.
  - **Nest's artwork on the long panel:** it is a 595 square, so it repeats
    along the panel at the size it is printed, never stretched. Measured, the
    images do not tile seamlessly (the edges differ about three times as much
    as neighbouring pixels). In wood wool this busy the join is a few cut
    fibres, hard to find even close up. Mirroring the second copy was tried
    and was worse: a kaleidoscope down the middle of every tile.

  **A range may still be pressed in more than the square panel**, given an
  entry in `PATTERN_SIZES`: the catalogue calls it 1200 x 600, because
  `applyTileModels` keys every grid file LONG EDGE FIRST and carries the other
  orientation as a quarter turn. `Grid_600x1200` and `Grid_1200x600` are the
  same panel; a placed tile is turned rather than being a different size.

  **The artwork is laid at true scale, never stretched.** Every file supplied
  is drawn for a 595 square, and there is no 2:1 artwork. On a longer panel it
  repeats along it at the size it is printed, so a 1200 x 600 printed tile
  carries two medallions rather than one stretched into an oval. The texture
  cache keys on the panel as well as the code, because the same artwork is two
  different textures on two different boards.

  **A range may be made in fewer boards than the catalogue sells**
  (`PATTERN_THICKNESSES`). None is now: Embossed was held to 40 mm, as the
  Embossed baffle is, until "embossed tiles are not only for 40mm its for
  every thickness". Embossed tiles come in 25 and 40 mm like every range.
  The rule stays for a family made in fewer. `thicknessesForType` is read by
  the panel and by `reconcileTile` both, so a board the range is not made in
  cannot survive by being set from somewhere else, and switching to it drops
  one that does not apply. A range that narrows nothing is offered every
  board.

  **The range is a dropdown**, not a grid of buttons. Three ranges fitted two
  columns; ten do not, and seven of those ten arrived by dropping folders in,
  so the list grows again whenever artwork does. It lists the four main ranges
  now, Arte's collections in a field of their own (see **Range** above); it was
  every range, the printed ones under a `— printed —` caption.

  **View in detail** sits under the list, beside the range's hint ("veneer
  lay-in tile"). It opens the range viewer (`ui/TileRangeViewer.jsx`), a big
  modal with every range and every print in it, as asked.
  - **Every range, with its own faces:** Wood Classic's 8 veneers,
    Perforation's veneers and its perforations (17 at 600 × 600, 12 at
    1200 × 600), Univic Strip's 32 colours under
    their two styles, and each printed design. Floral shows as its sets of
    four, with Use all 4 as in the sidebar.
  - **One scroll.** The ranges run one after another, listed down the left;
    click one to jump to it. It opens at the range already chosen.
  - **A click picks at once.** The range and that face change in one go,
    through the field's own `onChange`, so the sidebar (or the editor of a
    placed block) shows it behind.
  - **The chosen card is a little bigger,** as asked: "enlarge the selected
    textures a lil". It is 6% up, above its neighbours, and grows into the
    gap so nothing else moves. A new pick takes it over, eased. A set chosen
    whole grows as one; a single panel picked out of a set grows 8%. The
    Cloud Series viewer's chosen colourway does the same (`CHOSEN_CARD` in
    `ui/viewerCards.js`).
  - **Stays open until Done, ✕, Escape or a click outside**, so several
    prints can be tried in turn. Escape closes only the viewer, not the editor
    behind it. When it closes after a pick, the sidebar's form moves on to the
    face chosen.
  - **A range not made in the chosen size or board is greyed,** with why
    ("600 × 600 only" for Floral on a 1200 × 600 tile). Its prints can be looked at but not
    picked.
  - **Its pictures are web copies** from `scripts/build-tile-previews.py` (see
    Assets). A face with no copy falls back to the sidebar's small thumbnail.
  - **Downloads,** as asked: "have a download functionality for single or
    multiple textures ... when a texture is selected a download button comes
    in the same panel as where the close button is, and every sub category
    should have a download all button which downloads the zip".
    - **Download, beside the ×,** once something is chosen. It saves that
      texture's full-size file, the one the 3D view is drawn from (not the
      web copy), under its own name: *WD-NC-21_595x595.jpg*. When the choice
      is several files — a set chosen whole, or a veneer with its
      perforation — it saves them as one zip.
    - **Download all on every sub-category:** Base colour, Perforation, each
      Univic Strip style, a printed range's sets and its single panels. A
      range that is one group has it by its title instead. It saves a zip of
      every file in it, at the size shown: *Wood Classic - Base colour - 600 ×
      600.zip*. A greyed range still downloads.
    - **How:** the files are fetched from the asset folder and zipped in the
      browser (`lib/download.js`), stored rather than compressed, since JPEGs
      don't compress further. No library, no server step, and it works the
      same once the assets are on their own bucket. The button counts the
      files in ("Zipping 3 / 8…"), then says Saved, or Failed — retry, naming
      the file that couldn't be fetched; one failure saves nothing, rather
      than a zip short of what it says. Its tooltip gives the weight
      ("26 MB").

  **One texture per artwork, not per block.** A printed block is a single tile,
  so a field of them asks for the same picture once per block; the cache that
  Wood Classic has had since it was twelve tiles sharing one panel matters more
  here, not less. A printed face is also matter than a veneer — at the veneer's
  sheen the nearest, most directly lit tile blew out to white with its artwork
  on it.

- **Fill rest of the ceiling / Fill whole ceiling — HIDDEN:** "remove fill the
  rest and whole ceilign buttons". `SHOW_FILL = false` in `ui/FillButtons.jsx`
  takes them off everywhere they stood; the fill itself (`fillCeiling`) is kept,
  and one word brings them back. As they were:
  two buttons under every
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
    rest fill share the same grid. Each place is tested as the set it would
    be, with the placement check's own footprint, so it skips only what
    placing by hand would refuse (a round or hexagon cloud's real outline,
    not its box).
  - **The grid** is the most that fit, centred on the ceiling, on the 100 mm
    step a dropped set snaps to.
  - **Tiles** are laid as modules on the ceiling's module lattice (the one a
    placed block snaps to, so filled and placed tiles share their tees). The
    free modules are gathered into blocks of at most 16 a side, split evenly,
    so a 33-module run is three of 11 (`fillPlacements`).
  - **What you get:** one undo step; the new sets land ungrouped (see
    *Placed ungrouped* below), tile blocks too, and are selected; a
    line under the buttons says what was done ("Filled the rest: 24 runs",
    "No room left for another run").
  - **Faded until the product is fully chosen,** like Place, with the next
    question in the tooltip.
  - **A known fault, not from this:** a Fly or a Pebble turned a quarter
    already had its footprint the wrong way round (its own size and the grid
    both turn it). The X × Y and these fills inherit that; it's flagged to be
    fixed separately.
- **Clouds X × Y** — the first field in the cloud panel: a table picker in a
  modal, the same as the tiles' Tiles X × Y, from 1 to 12 each way (first two
  typed boxes). A click then places X × Y clouds at once.
  - **Separate clouds, one group.** Each is its own cloud: its own BOM unit
    and its own DXF outline. They land as one group, so they move, turn and
    delete together. Ungroup to move or edit one on its own.
  - **Edge to edge, with no gap.** Each cloud is a footprint from the next. A
    cloud turned 45° is stepped by the box it takes once turned, so turned
    clouds never overlap.

**Layered clouds** (`lib/layers.js`). Asked for with the Sunburst cluster's
picture, and decided as "layered, as drawn": two clouds may overlap in plan
when one hangs clear above the other. Before this, no two sets could overlap
in plan whatever their heights, because every placement check compared flat
rectangles. Two clouds may share plan space when both hold:
- **100 mm of air between them** (`LAYER_GAP_M`): the upper one's underside
  is at least that far above the lower one's top. A cloud is taken as 50 mm
  deep, panel and backing disc.
- **The upper one clears the lower one's wire.** A cloud hangs from a bridle:
  legs from feet near its rim (349 mm from the centre on the 900 circle) up
  to a point over its centre at the ceiling. They pass up through whatever
  hangs above, so the upper cloud has to stay outside the cone they make at
  its underside, with 30 mm to spare. The legs were measured off every
  supplied file (`scripts/probe-cloud-wires.mjs`, at the models' measured
  sizes: a "1200" circle is 1149 mm).

Also:
- **Round clouds are measured as circles**, discs included (590, 869 and
  1186 mm across), so two side by side touch only where their discs do, not
  where the squares around them would. Diagonal neighbours that used to be
  refused now fit.
- **Hexagon clouds are measured as hexagons** (`hexOutline`), for the Green
  hive's picture. The files are regular (1046 × 1208 mm for the "1200",
  corners along the long side), so the footprint's box gives the outline.
  - **Nested hexagons may hang side by side** at one height: honeycombed
    50 mm apart, their boxes overlap by 498 × 259 mm and they no longer clash.
  - **The wire is measured from the hexagon too,** so a lower cloud's legs
    can pass close to an upper hexagon's slanted edge where its box corner
    would have been in the way.
  - **Turned a quarter,** its corners lie across. **At any turn** it is
    measured as itself turned (`bx`, `bz`, its own half-extents before the
    turn), inside the footprint's box around it.
- **Triangle clouds are measured as triangles** (`triOutline`), for the Blue
  triangles' picture. The panel is an equilateral triangle rounded at its
  corners (113 mm on the 1200, 89 on the 900, worked out from its box). Its
  outline is the triangle its straight sides make, clipped by the box: it
  holds the whole panel, and is no more than the rounding off it at a corner.
  - **Which way it points** (`tri`) follows the file and the turn: the 1200
    file points to +z, the 900 to -z (`TRIANGLE_BRIDLE.apex`). At 45° it is
    measured as a triangle turned 45°, not the 1.2 m box around a 900.
  - **Nested point to flat,** two may hang side by side at one height: a
    1200 up and a 1200 down, 780 mm apart, have their straight sides 43 mm
    clear though their boxes overlap by 386 mm.
- **A triangle's wire is measured from where its legs meet.** It hangs from a
  bridle of four legs that meet over a point toward its flat side: 189 mm
  from the box's centre on the 1200 and 46 mm on the 900. The legs spread
  36-39 mm there and 394-428 mm at the feet (`TRIANGLE_BRIDLE`, measured off
  the suspension's vertices). `CLOUD_WIRES` had it as a cone round the
  centre, 213 mm wide even at the ceiling, which no layered triangle could
  clear. The meeting point turns with the cloud.
- **Everything else is as it was:** two clouds at about one height, a cloud
  and a baffle, two tiles all clash as rectangles; squares are measured as
  their boxes.
- **It is one rule in one place.** A cloud's footprint carries its layer
  (`grid.js footprint`), and `overlaps` asks it, so placing, dragging,
  moving a group, presets, clean-up and align all follow it. So does a height
  changed in the editor: lowering a layered cloud into the one below is
  refused, like any clash.

**Soft white edges, and only the edges.** First: "the edge lining and edges
of all the clouds and pebble are to be soft white". One finish, `EDGE_FINISH`
in `lib/catalog.js` (`#f1eee8`, a warm white, matte), shared with the
Pebble's edge band. Every cloud panel is a cushion: a flat face, a rim
rolling up to the board behind, and on the hexagon and triangle a flat lip at
the top, facing down. The circles and squares sit on a backing disc that
overhangs the panel by 9-19 mm. Then, on a screenshot of a cloud's band — A,
the slope next to the face, and C, past it — "a should be filled with
pattern, c should be white": the rim printed, the lip and the disc white.
From below that was a white ring round every cloud. Then "the clouds product
(all of them) won't have a white border, only white edge". So everything seen
from below wears the panel's finish — the print, the colour, the fabric or the
Colour Core crop — and only the sides are soft white:
- **The rim** is the slope that runs up from the face: every edge triangle
  (turned more than 20°, `CLOUD_EDGE_TILT_DEG`) reached from the face without
  crossing a LIP — a band flat at the top, at least 2% of the face in plan
  (`CLOUD_LIP_MIN_SHARE`):
  - On the circles and squares this is the whole roll, the last 6-21 mm, up
    to the backing disc (a sliver flat at its top is part of it).
  - On the hexagons it is the bevel from its 25° facet out, about 33-68 mm,
    up to the lip's crease.
  - On the triangles it is the slope up to the lip.

  Cut first by height (the top tenth white), the bevel's upper slice stayed
  white and stepped at each corner — "its looking weird now"; cut by facing
  alone, the triangle printed a red line round the outside of its lip.
- **The lip** on the hexagons and triangles, 8-30 mm out to the panel's
  outline, role `lip`.

  The picture is mapped across the whole panel before it is split, so it runs
  on over the rim and the lip to the panel's outline at its true scale.
- **The backing disc's underside** on the circles and squares, role
  `underside`, tagged `cloudFinish` (not `cloudPanel`, so the DXF outline and
  the parts list still read the panel, not its backing):
  - It is the disc's top, turned over and laid at its bottom
    (`splitUnderside`). The squares' files model the underside as a frame
    with square inner corners round a panel with rounded ones, so the
    ceiling showed through at each corner.
  - It is mapped by the panel's own plan (`cloudUVFrame`), so a print runs on
    to it; a square's print takes its edge pixel past the outline, a cloth
    carries on.
  - On a circle it is pulled in to the panel's outline (`pullUVIntoCircle`,
    `CIRCLE_UV_REACH`): a Cloud Series circle is a disc of artwork on a paler
    square, so past the outline it read pale, with a dotted light line.
- **Soft white:** what is past the lip (the triangle's roll down over its
  outer edge), the cap's sides, and the disc's side and top. From straight
  below that is nothing on a circle, square or hexagon, and under 1% of a
  triangle.
- **The Cloud Series pictures are cropped 1.5% at every edge**
  (`SERIES_EDGE_CROP`, the texture's repeat and offset). Each carries its
  artboard's outline at the shape's edge: a light one-pixel line round the
  hexagons and triangles, a light ring round the circles. With the lip
  printed, that would have been a thin light border.

The wire and the triangle's ceiling fixture stay steel. `splitCloudEdge` in
`lib/clouds.js` gives the face, the `rim`, the `lip` and what is `past` it;
the loader paints the rim and the lip with the face and what is past soft
white (`cloudEdge`). All of the panel stays tagged as panel, so the DXF
outline and the parts list still read the whole panel. The build preview's
"no colour yet" grey takes the rim, the lip and the disc's underside with the
face, and leaves the soft white alone.

**Colour Core on a cloud — removed since.** "colour core fabric is not in
clouds" — asked where it was missing, "we have to remove it". A cloud's
Series is Cloud Series and Designer Textiles (`CLOUD_FAMILIES`); one saved in
Colour Core opens in the Cloud Series, in its default colour.

**The Cloud Series is called Geometric Clouds on screen:** "just change
cloud series to geometric clouds . dont mess with anything else". The Series
field, the View in detail window's title and close button, the two
"artwork has not loaded" notes and the tip say Geometric Clouds. The label is
in `COLOUR_FAMILIES['cloud-series']` (`lib/catalog.js`). The key
`cloud-series`, the CL codes, the files, the build script and the folder keep
their names, so saved ceilings are unchanged. Elsewhere in this file, Cloud
Series means Geometric Clouds. The presets
from pictures that wore it wear the nearest Designer Textile (FB1) by colour:
Oat → Neutral 11, Straw → Neutral 10, Arabian Spice → Rust 5, Coral Haze →
Rust 3, Smoke Blue → Blue 3, Mushroom → Grey 7. The crop and the picker below
stay, unused, for a range that may come back. As it was:

**A cloud hangs 1500 mm at the most.** "1500 is the maximum suspension
height for clouds" — 50 to 1500 mm from the slab to the top of the panel,
480 to start (`CLOUD_DROP`; it went to 2000). The field's slider stops there,
and a cloud saved hanging lower comes back at 1500. No cloud preset hangs
below a metre. The Fly and the Pebble keep their 2000.

**A cloud's colour, chosen for it.** "add a default colour for clouds when
none is selected" — decided with the user, pre-chosen: a new cloud brush is
Cloud Series CL-01 Blue, so a cloud may go up as soon as its shape and size
are; the Colour field changes it. Whenever a cloud has no colour — a series
changed (which clears it), a colour the series does not have, a file from
before — it takes its series' default: CL-01 Blue (or, in a shape it is not
drawn in, the first design that is), or Designer Textiles' first panel
(`CLOUD_DEFAULT_COLOUR`, `defaultCloudColour` in `lib/clouds.js`).

Colour Core Fabric was a cloud finish, third
after Cloud Series and Designer Textile, because the Sunburst cluster's
picture has two clouds in it.
- **It is cropped true to size**, as the fabric is: a cloud shows as much of
  the 1200 × 2800 mm panel as it measures (1149 mm of it on the "1200"
  circle), centred (`colourCore.js cloudCoreTexture`).
- **Each cloud has its own clone of the shared panel,** for its own crop. A
  clone shares the source, so it is still one upload.
- **Loading:** the thumbnail shows first and the panel when it lands, on both
  faces.
- **Picking:** it uses the baffles' own Colour Core picker, colour first,
  then the weave.
- **Colour Core Ombre is still not offered on clouds.**
  - **The preview shows each cloud.** The placement preview draws a patch per
    cloud, from the same helper the click uses (`brushBlock` in the store), so
    what you see is what lands.
  - **All or none, one undo.** If any of the block would not fit, nothing is
    placed. One Ctrl+Z takes back the whole block and its group.
  - **On the brush only.** A placed cloud has no count of its own, so the
    pencil's editor and group editing do not show X × Y.
- **No X × Y now but the tiles'.** First asked for as "the xy thing needs
  to be added for all products": the clouds, Fly (**Fly X × Y**), Pebble
  (**Pebble X × Y**) and baffles (**Runs X × Y**) each had one.
  - **The baffles' went first:** "remove x y thing from baffle altogether".
    Their two Fill buttons stay where the X × Y was, under Direction.
  - **Then the rest:** "remove x y thing from fly, pebble and clouds too".
    No product offers the count (`XY_OFFERED`, empty, in `lib/xy.js`). A
    click lays one cloud, Fly or Pebble, whatever count an old saved brush
    holds. Each form now opens on its first real question (Shape, Size or
    Series).
  - **Their Fill buttons stay,** last, under the form: everything they fill
    with has been chosen by then. They are faded until it has, and still lay
    the pieces edge to edge. A single Fly still has none, being placed one
    per click by its own "How many".
  - **What is kept:** `XYField` is not rendered but stays, one list away
    from coming back, and its words still name what the Fill buttons lay.
  - **A ceiling tile keeps its X × Y.** It is the tile's own block, not a
    count.
  - Everything below about the X × Y describes it as it was.
  - **Open to start with, and collapsible.** First asked for as "the x y
    thing is collapsed by default in all the products, we don't want that",
    then "make the X Y section collapsible too".
    - **Opening:** it is pinned, so it opens open, with its two counts
      showing.
    - **Collapsing like the other inputs:** "the x y also has to collapse
      automatically like other inputs". It is open beside the first question
      as a form starts. It shuts as soon as anything else opens: another
      section's header, or a choice moving the form on. After that it is one
      of the one-at-a-time sections. Its header opens it and shuts the rest,
      and a Fill button inside it moves the form on like any section. Folding the open question by its own header
      leaves it as it is; only opening something shuts it. This is
      `startOpen` in `Steps` (`ui/bits.jsx`). Folded, the header says what it
      holds ("1 run", "4 clouds").
    - **Shut as soon as it is set:** "The XY quantity option has to collapse
      immediately after selection". Its counts are typed, so there is no
      click to take as the choice:
      - **Enter in Y** (the last box) is the choice. The count is set, the
        section shuts, and the next question opens, as a click on an option
        does.
      - **Enter in X** sets X and leaves the section open for Y. It doesn't
        jump the cursor to Y: a click into Y would then unselect its number,
        and a typed digit would be added to it ("4" then "1" makes 41).
      - **Focus leaving the section** shuts it, opening nothing: a click on
        the ceiling, anywhere else in the sidebar, or Tab past the last box.
        Tab from X to Y keeps it open.
      - **A press inside it** (its own header, a Fill button) doesn't count
        as leaving.
    - **The form moving on** never stops at it: it always holds an answer
      (1 × 1 to start), so it goes on to the next real question.
    - The same goes for a tile block's **Tiles X × Y**. The baffles' sits
      under their Direction now (see *Baffles: Fins in the baffle*).
  - **The same rules:** separate sets in one group; all or none; one undo;
    the preview a patch per set; on the brush only.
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
  - **An ⓘ beside the picker,** by its first line, in every product's X × Y
    (the tiles' too, until their X × Y went):
    "add info button in X Y section". The label's tooltip shows only to a
    mouse resting on it; the ⓘ is pressed, by mouse, touch or keyboard (Tab
    to it, then Enter).
    - **What it opens:** a short list under the boxes. It says what X and Y
      are with an example, the limits, how the pieces sit (edge to edge; a
      baffle run's fin spacing; a tile block's true module), that each lands
      on its own and Group makes several one, how the grid is used (a click
      sets the count and moves on; the arrow keys and Enter too), and what
      the two Fill buttons do. (For tiles it added the count rules and the
      Quantity; both went with the tiles' X × Y.)
    - **It chooses nothing,** so pressing it leaves the X × Y open; pressed
      again it shuts.
    - **Code:** `InfoToggle` in `ui/bits.jsx` (its button is
      `data-info-button`, which the Steps form doesn't take as a choice), and
      the words in `xyInfo` in `lib/xy.js`.
- **The X × Y as a table picker, in a modal:** first "instead of X Y thing,
  can we have something like a table selector? like in word?", then "make it
  a modal … make the default ones fixed, the rows and columns would be the
  same as the quantity … green cells, and red cells if not in real time",
  then "the modal will have two tabs, one is like custom and the other will
  have options for presets" and "there should be a confirm button".
  - **In the form,** every product's X × Y (the tiles' included) is one
    button: a small grid with the count lit, "3 × 2 · 6 clouds" and
    Change…. A click opens the modal. Opening it isn't an answer, so the
    section stays open behind it. **Bigger** since "improve xy ui, the input
    xy field, the grid selector needs to be bigger": a 44 px grid (30), the
    count in 16 px (13), 12 px type (11), at least 68 px tall. With nothing
    chosen yet (the tiles' brush) it says "Not chosen · Pick a block" and
    Choose…, no square lit; the modal then selects nothing, and Confirm is off,
    until a block is picked.
  - **The modal is bigger too,** 420 px wide (360), its picture of the block
    260 px tall (220). **No cell is cut off:** "when we get inside it, some
    cells were being cutt of from edges". A tall block — 12 × 10 — was drawn
    for more height than its frame had, because the caption under it was not
    all taken off, and the frame squeezed it, clipping its bottom row. The
    height is reckoned with the caption and its gap now
    (`PREVIEW_H − 2 × PREVIEW_PAD − CAPTION_H − CAPTION_GAP`), and the picture
    never shrinks (`shrink-0`) and would scale rather than clip (a `viewBox`).
  - **The grid is fixed,** the same size from the moment it opens: 12 × 12
    for clouds, Flys and Pebbles. The tiles' was their Quantity each way
    ("the rows and columns will be the same as the quantity i told u") until
    the Quantity and their X × Y went. `pickerSpan` in `lib/xy.js` still
    takes a quantity for whoever has one.
  - **Drawn as a pattern; the modal grows with it:** the grid is one SVG,
    the squares a repeating pattern and the lit block one rect over its
    corner, so a 200 × 200 grid is as light as a 4 × 4 one. The squares are
    as big as fit 360 px, down to 15 px. A grid bigger than that widens and
    heightens the modal to show it whole ("make the modal expand if the rows
    are more"): 24 × 24 shows all of itself in a modal about 470 px wide. Only
    a grid bigger than the screen scrolls, in what the screen leaves of the
    modal once the rest is drawn, and the line under it says so ("40 × 40 ·
    scroll for the rest"). A grid only too tall scrolls down, not sideways
    as well (the window is widened by its scrollbar). Scrolling under a still
    pointer moves the lit block with it, and the arrow keys scroll their
    block into view.
  - **Green or red, as the pointer moves:** the block from the top-left corner
    to the square under the pointer is green when that count can be placed
    and red when it can't. The line above the grid reads the count ("4 × 3 ·
    12 clouds") and "Click to select", "Selected" or "Can't be placed", with
    the reason under it.
  - **The modal doesn't move.** It's centred on the screen, so a reason line
    appearing used to make it taller and shift it up and down as the pointer
    moved ("the modal is kinda shaking"). Now it is one width (360 px inside),
    and the tab's tools, the count line and the reason each have a fixed
    height, the reason cut to two lines.
  - **Presets only, for now — with a picture of the block.** "dont show
    custom for now": the Custom tab and its grid are switched off
    (`CUSTOM_TAB` in `ui/TablePicker.jsx`), so the modal is the Presets alone,
    with no tab bar. And "in presets, we dont have to show all cells, just
    show a visual representation of what it might look like": instead of the
    block lit on the whole grid, the modal draws the block itself — its
    c × r squares, as big as a 220 px-high frame lets the whole of it be (up to
    36 px), the gaps narrowing as they shrink and gone once the squares are
    too small to draw apart (a 2000 × 1 is a line) — green, or red when it
    can't be placed, the one moved over or else the one selected. Under it:
    "4 across · 4 down", and for the tiles what it measures off their module
    ("2400 × 2400 mm"). The modal is one size again, whatever the Quantity;
    only Custom's grid made it grow (below, kept for when it comes back).
    **In the tile's own shape:** a 600 × 1200 tile is drawn twice as wide as
    deep (the `aspect` prop, `tileAspect` off the module), so a 4 × 1 is a
    long strip and a 2 × 4 a square, as their 4800 × 600 and 2400 × 2400 mm
    say. They were drawn as squares whatever the size.
  - **Each preset over its turned twin:** "place the 1x80, and 80x1 under or
    over each other, same for others". The presets are laid in columns of
    two, 1 × 80 over 80 × 1, 2 × 40 over 40 × 2, and a square one (4 × 4)
    alone (`pairsOf`). The rows of pairs sit further apart than a pair's two
    buttons, so the pairs read as pairs; the area holds two rows of them (120's
    eight pairs), and scrolls past that (2000's ten, with their wider
    labels).
  - **The two tabs, when Custom is on:** Presets on the left and Custom on the
    right, opening on Presets ("default mode is preset in this"; "keep
    presets tab on the left and custom on right"):
    - **Custom:** move over the squares, click a green one to select it. It
      starts empty and shows only what is done in it: the block under the
      pointer, or its own pick once one is made. The count set before, or a
      preset picked in the other tab, isn't lit there ("remove the
      suggestion cells from custom").
    - **Presets:** a count and every block of exactly that many that fits
      the grid. For the tiles the count starts at what's left of the
      Quantity, so at 16 it lists 1 × 16, 2 × 8, 4 × 4, 8 × 2 and 16 × 1. −
      and + step only through counts that may go down (8, 16 …); the count
      can be typed too. For the other products it starts at the count set
      and goes 1 to 144. Moving over a preset shows it on the grid; a click
      selects it. The grid in this tab only shows.
  - **Select, then Confirm:** a selection stays until another is made, and
    switching tabs keeps it (named under the grid, "Selected: 4 × 4 · 16
    tiles"); only one block is ever lit on the grid. Nothing
    is set until **Confirm**: then the count is set, the modal closes and the
    form moves on to its next question. Confirm is off while the selection
    is red (it can be, when the count set before can't go down any more). A
    click on a red square selects nothing. Cancel, Escape or a click on the
    dimmed page close it without setting anything. **Cancel and Confirm are
    at the top**, beside the title, where the × was ("have the confirm cancel
    button on top of modal"); what Confirm will set is under the grid
    ("Selected: 4 × 4 · 16 tiles").
  - **What's green:** every square, now. Only the tiles had a rule (a block no
    bigger than what was left of the Quantity, keeping the ceiling's total in
    its multiples), and it went with their X × Y. The picker still takes an
    `eligible` and a `why` for whoever brings one.
  - **Touch and keys:** a tap selects the square tapped. The arrow keys move
    the lit block, Home goes to 1 × 1, Space selects it, Enter confirms (the
    lit block if it's green, else the selection). Tab stays inside.
  - **Code:** `ui/TablePicker.jsx` (`blocksOf` lists a count's blocks), used
    by `XYField` (and by `TileFields` until the tiles' X × Y went). The modal is a portal; it stops every
    press, click and focus change at its edge, so the form's section doesn't
    read a click in it as its answer. Confirm calls `steps.chose` itself.
- **Placed ungrouped; presets grouped.** First asked for as "whenever we
  are placing models as a group, they should be grouped on placing (they can
  be ungrouped later on)", then changed: "when placing models, make them
  ungrouped by default".
  - **Ungrouped:** an X × Y of any product and both Fill buttons land as
    separate sets (`landLoose`). They're all selected once down, so a drag
    straight away still moves them together, and one undo takes the lot
    back. A click afterwards takes one, to edit or move alone. Select several
    and **Group** makes them one.
  - **A tile block is a TILE GROUP:** "when putting multiple tiles, put them
    as a group, and u cannot delete any individual tile from it, but yes u
    can still edit the individual tiles". Laid as its tiles, each its own
    piece, in one group named for the block ("Tiles 2 × 4"), marked
    `tiles: true` (`isTileGroup` in the store; kept when saved).
    - **It ungroups, but is deleted as a SET** ("we need to be able to
      ungroup tiles, move them around, but not delete them, the whole set can
      be deleted not individual"). Every tile of one placing carries its set
      (`tileSet`, given in `splitTileBlock`), which outlives the group:
      - **Ungroup** in the bar and the group panel, and **Take out of …**,
        work on a tile group as on any other. Ungrouped, a click takes one
        tile, which drags on its own. Tiles can be grouped again.
      - **Whatever deletes one tile of a set deletes the whole set,** in one
        undo step, as a batch of single flies goes. The trash button's
        tooltip says "Delete the whole set of 8 tiles", the editor's button
        reads **Delete set**, and afterwards a word over the view says
        "Tiles placed together are deleted together — removed the whole set
        of 8. Undo brings them back."
      - **Copies are sets of their own** (`freshTileSets`): Duplicate, a
        copied group and a paste. A copy of one tile is a set of one.
      - **Saved with the ceiling.** A file from before sets: a tile in a tile
        group takes that group as its set; a loose one has none and is
        deleted alone, as before.
    - **Each tile is still edited alone:** Alt-click it (or Edit on it) for
      its own editor (finish, range, turn).
    - A single tile is no group.
  - **Presets stay grouped:** a layout preset lands as one group named for
    it ("Green hive", "Blade field"), with nothing selected
    (`landAsGroup`). **Ungroup** in the selection bar frees its sets.
  - **One alone is no group:** a tile preset's single block.
  - **A click on any of a group picks up the whole group.**
  - **A second click on one picks it alone,** as asked: "make users be able
    to edit individual clouds in presets too (or move them too)". It works
    as groups do in a drawing program:
    - **With the whole group selected,** a press on one of it keeps the
      group, so a drag still moves the whole preset. Let go without moving,
      and that one is selected alone, to edit with its pencil (*One of …*)
      or to drag on its own.
    - **With one of a group selected,** a click on another of the same group
      picks that one alone too.
    - **Clicking off and back** starts again from the whole group. Alt-click
      still singles one out at once.
    - **The hint:** while a whole group is selected, a line under the
      selection bar says *Click one again to edit or move it on its own*.
    - `select`'s `press` and `pressHeld: 'one'`, with `endDrag`, in
      `lib/store.js`.
    **Clean up and Auto align** move a group whole.
  - **Two helpers:** `landLoose` in `lib/store.js`, called by `placeAt`
    (an X × Y and a tile block), `fillCeiling` and a tile changing range;
    `landAsGroup`, called by `applyPreset`.
  - **The Grouped | Ungrouped buttons are gone.** They sat under the X × Y
    counts ("we want to give user either the option to keep them grouped or
    in ungrouped manner"); grouping on placing replaced them, and the setting
    this browser kept (`univ.xyGrouped`) is no longer read.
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
  is Cloud Series. Designer Textiles has its own colour-first picker, and
  its own View in detail (below).
- **View in detail on every product.** Asked for: "we want a view in detail
  modal for every product". The tiles' print series, the Cloud Series and
  Statement Solution already had one. Everything else now has the same thing,
  `FinishViewer` (`ui/FinishViewer.jsx`): a button beside the swatches that
  opens a big modal of every finish.
  - **Baffles:** every finish of the series chosen, so VMT's eight Wood
    Classics and the Blade's Coloured HD PET.
  - **Designer Textiles,** wherever it is offered (a cloud, a fabric tile):
    all 275 panels under their colour families, every colour in every weave.
    It is offered under the Colour family dropdown until a family is chosen,
    then under the colours.
  - **The Fly and the Pebble:** their ten shades, beside the Statement
    Solution viewer they already had.
  - **How it works:** as the other viewers do. A click picks at once, so the
    form and the ceiling behind show it, and the viewer stays open with the
    card ticked. Done, the ×, Escape or a press outside closes it. It opens
    scrolled to the finish chosen, which the footer names. It works in the
    editor too, where Escape closes the viewer and leaves the editor open.
- **The Cloud Series colour chips show the print's own colour,** as asked:
  "make the thumbnails' colors not-faded in color section". They were the
  average of each print. A print is mostly white cloth, so the averages were
  pastels, and the Red chip read pink. Now each chip is the print's **ink**,
  the most coloured quarter of its pixels (for example CL-04 Red is
  `#9e4123`, where its average was `#be755c`).
  - **Which design's ink:** the design in hand's. Before one is chosen, the
    strongest ink that colour is printed in.
  - **Where it's measured:** off the built images by
    `build-cloud-series.py` (`ink_hex`). `--ink-only` measures it into the
    manifest without rebuilding anything.
  - **What still uses the average:** a placed panel while its image loads,
    and the plan pictures.
  - `seriesInk`, `seriesChip` in `lib/cloudSeries.js`.
- **Cloud Designer Textiles by colour family,** as asked: "designer textiles
  -> color -> family -> choose fabric … a dropdown to select color and only
  those color thumbnails will be shown … also make the fabric options thumb
  larger".
  - A **Colour family** dropdown comes first, with the map's eight groups
    (Blue, Green, Grey, Neutral, Yellow, Rust, Brown, Pink).
  - **Colour** then shows that family's shades alone.
  - **Fabric** then shows the five weaves of the picked shade, three to a
    row, about twice the size they were. Each zooms on hover, as the colours
    do ("the fabric in designer textile also needs to have the zoomed
    popup"), named "FB1 · Green_5".
  - **Baffles and tiles** keep every colour on screen. The family is the
    picker's own state, read off the chosen colour, so nothing is saved
    with it (`byFamily` in `ui/TextileColourPicker.jsx`).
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
  - **Downloads, as the tiles' viewer has them:** Download beside the × saves
    the chosen design's full-size artwork in the cloud's shape, named for all
    three (*CL-04_hexagon_Blue.jpg*, since the files themselves are each just
    *Blue.jpg* in their design's folder). Download all by each design's title
    saves a zip of its colourways in that shape (*CL-01 - Hexagon.zip*).
- **Pebble** — a product placed like the Fly: one fixed assembly, chosen
  under Add product.
  - **No Solid PET**: "in pebble, no solid pet". Its Series is Designer
    Textiles (the Fly's ten FB3 shades) and Statement Solution
    (`PEBBLE_FAMILIES`). A new Pebble is in Designer Textiles; one saved in PET,
    or mixed by hand in Statement Solution, opens in the default fabric, the
    first of the ten (`PEBBLE_RESET_FINISH`; it was PET Dune), its pebbles'
    own colours gone. Paint refuses PET on a Pebble. What follows of PET is
    how it was.
  - **Statement Solution in its editor**: "in pebble edit modal, there is no
    statement solution, it should be there". The editor offers the series as
    the sidebar does. Chosen there, it shows the presets and writes nothing
    until one is picked, so a placed Pebble is never bare; a preset Pebble
    shows its series and its preset, which can be changed (it was a locked
    view of the design alone). Leaving Statement Solution in the editor gives
    the Pebble the new series' first colour.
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
  - **View in detail, each design seen from below.** Asked for: "Statement
    solutions need a view in detail where each has a pictorial reference of
    it shown of what the statement solution would look like in the bottom
    view".
    - **Where:** the Preset field (the Fly's and the Pebble's) has a "View in
      detail" button, as the Cloud Series and the tiles' Range have
      (`StatementDetailButton`).
    - **What it opens:** `ui/StatementViewer.jsx`, every design as a card.
      Each card's picture is one Fly or Pebble in that design, rendered from
      straight below as the room sees it, with its name, its size or pebbles,
      and how many textures.
    - **How it works:**
      - A click chooses the design, as a swatch does. The form and the ceiling
        behind show it.
      - The viewer stays open until Done, the ×, Escape or a click outside.
    - **Saved once, not drawn in the browser.** Asked for: "in fly and
      pebble, instead of drawing in real time for statement solutions just
      take pics. save in device in appropriate folder and use it."
      - **Before:** every card was drawn as the viewer opened. That meant a
        spinner each for a few seconds, every texture file fetched, and the
        graphics card busy.
      - **Taking them:** `node scripts/shoot-statements.mjs` takes them once,
        with the same renderer described below, and saves them as
        `assets/previews/statement/fly/<design>.webp` and
        `…/pebble/<design>.webp`. That is 14 + 13 pictures, 480 px wide,
        363 KB in all.
      - **Showing them:** the viewer only loads them (`lib/statementPictures.js`,
        `statementPictureUrl`). They are served at `/assets/` like every
        asset, uploaded with `previews/` by `upload-files`, and kept out of
        the repo with the rest of `assets/`.
      - **What each shows:** the design itself, on a fresh brush, unturned,
        at the default ceiling colour (`statementPictureParams`), not
        whatever the brush holds.
      - **Run it again** when a design is added or changed. One offered
        with no picture saved shows its textures and says "Picture not
        available". `verify.mjs` names any that are missing.
      - **Running it:** against the dev server (`npm run dev`). The camera
        is put on the page there only (`window.__statementShots`, from
        `main.jsx`), so a build carries no renderer for these at all. It
        needs `puppeteer-core`, which is deliberately not one of the app's
        dependencies: install it anywhere and point `PUPPETEER_CORE_DIR` at
        it. Give Chrome as `--chrome` or `CHROME`, and the app as `--app`
        (default `http://localhost:5190/ceiling/`).
      - **What it leaves alone:** the picture of a design no longer offered
        is reported, never deleted. A design it could not picture fails the
        run.
    - **The renderer** (`lib/statementShots.js`), which the script drives, is
      the layout presets' own shooter (`shootOnce`), untouched.
      - **The room:** a ceiling cut to the one assembly with 120 mm round it,
        so the design fills its picture.
      - **Long ways:** a design longer than it is wide, a Fly 8, is turned a
        quarter for its picture, so it fills the landscape card.
      - **Pace:** three are shot at a time, and one that comes back empty is
        tried once more. All fourteen of the Fly's at once had the shooter
        lose one.
      - **Brightened** ("can u please brighten the thumbnails"): each picture
        is lifted once as it comes back, by a gamma curve (`STATEMENT_GAMMA`
        0.72). The darks and middles rise most; white stays white, so nothing
        washes out. The shooter's lighting, shared with the layout cards, is
        untouched.
      - **Its textures held:** a design's textures are loaded before its
        picture and held until it is taken (`holdStatement` in
        `lib/pebbleStatement.js`). The ceiling's clean-up (`retainStatement`)
        doesn't free them mid-picture. They're let go after, so the viewer
        doesn't leave every design's 22 MB sheets loaded.
      - **Never black:** a picture with more than 3% pure black is a design
        drawn without its textures. It isn't kept, and is taken again.
        Lit cloth is never pure black; a dark ceiling behind is let be.
      - **Kept in the browser** (IndexedDB, `univicoustic-statement-shots`),
        so a second opening is instant, a reload included.
        - The key covers all that shapes the picture: the scene, each
          texture's file, the ceiling colour and `STATEMENT_SHOT_VERSION`.
          It leaves out the ceiling height, which doesn't change the view
          from below.
        - Past 120 pictures kept, the store is emptied.
      - **While one is taken,** its card is a pulsing tile with a spinner,
        and the footer counts "N of M ready". It had been the swatch, which
        read as the old thumbnails.
      - **No picture after its tries:** the card shows the swatch, saying
        so, and the next opening tries it again.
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
      change series, as painting one tile can't change its range; painting it
      with the other series says so, and paint the whole Pebble to change it.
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
          card it lays one, and it leaves the brush alone (`adopts: false`,
          now true of every preset): the sidebar cannot specify a design.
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
  - **A soft white edge.** Each pebble is six parts stacked: a domed shell, a
    thin sheet, two 2.5 mm boards, another sheet and a deeper domed shell. Seen
    side on, it is a lens. The one surface facing sideways is the boards' side
    wall, a 5 mm band round the middle that stands about 9 mm proud of the
    shells. That band is always soft white (`EDGE_FINISH`, `#f1eee8`, the same
    as every cloud's edges), whatever colour is picked. It was pure white
    until the edges were asked for in soft white. It is found by which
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
- **Baffles: Fins in the baffle, the X × Y under Direction, and the
  suspension as a ruler.** Asked for: "baffles in the set name change to
  fins in the baffle. the x y thing will shifted below baffle direction. the
  suspension will be represented visually, like a visual ruler will be there
  in the product view in both of the extreme fins (one only if there is only
  1 fin ofcourse)".
  - **A baffle set, not a run** ("do not say 'runs' in the baffle section,
    call it a 'baffle set'"). On screen a baffle is a **baffle set** wherever
    it was a run: the tour ("Place a baffle set", "The baffle set editor"),
    the tips, the form's help and its limits ("this baffle set holds 8
    baffles"), the product view's note ("Vertical baffle set"), Isolate, the
    editor's "Dimensions & layout" panel, and the baffle presets. The total
    length of baffle, which was "Baffle run", is **Total baffle length** in the
    totals, the Schedule tab and the sheet. Where "run" was a verb it is put
    another way ("which way the fins lie"). Code names and comments keep the
    word.
  - **The straight fin is "Linear"** (it was "Standard"), on Blade and VMT,
    in the form, its help, the product view and the BOM's names
    ("VMT Baffles (with edge band) · Linear"). Its key stays `standard`, so
    saved designs and links open as they were. Renamed with the tour's new
    copy for steps 1, 6, 12 and 17 ("Linear fins are straight …").
  - **The tour says baffle, never fin** ("in the walkthrough writeups, we
    wont use fins, we will just use baffles instead of using fins word").
    Nine steps changed: "Linear baffles are straight", "Each baffle’s
    length", "How deep each baffle is", "which way the baffles lie", "The
    gap between baffles", "the top of the baffles", "every baffle in this
    baffle set", "size, number of baffles, spacing" and "baffle count". Only
    the tour: the tips, the form and the editor keep their wording. The
    step's id `fins` is not on screen and stays.
  - **The baffle type is the user's to choose** ("when selecting baffle
    product, the baffle type is coming preselected, we want the user to be
    able to select it himself"). The brush opened on Blade
    (`emptyBrushParams`), and at a fresh start `main.jsx` set it to the first
    model's type. Now it opens with none: Baffle type heads the required list
    (`REQUIRED` in `catalog.js`), so it is the first question, every field
    under it waits on it, and Place stays faded. The product view says
    "Nothing to show yet" until it is chosen, as a cloud's does before its
    shape. A placed set, a preset and a saved design keep their type.
  - **Fins in the baffle:** the count of fins in a run, which was "Baffles
    in the set". Since: **No. of baffles** ("change 'no. of fins' to 'no. of
    baffles' without changing its actual functionality") — the label, its
    unit ("8 baffles") and the tour's step; the count underneath is the
    same.
  - **The X × Y** (Runs X × Y) moved from first on the Baffles form to right
    under Direction, and then went altogether: "remove x y thing from baffle
    altogether". A click lays one run. The two Fill buttons that sat in it
    stay where it was, under Direction and above Fins in the baffle
    (`LeftPanel` hands them to `BaffleFields` as `fill`), faded until the run
    is fully chosen; a fill still lays runs a fin's spacing apart. Fly and
    Pebble keep their X × Y first.
  - **The ruler** in the product view (`BuildPreviewView`). It was first one
    beside each end fin. Then: "keep the ruler on just one fin? and improve
    its ui a lil".
    - **Where:** now **one**, beside the **front fin**, which is the run's last.
      That fin is the nearest to the view a baffle is first seen from (front
      and to the right).
    - **Turned a quarter:** "rotate this arrow 90 degrees on the horizontal
      plane, like it would be on the other side of the baffle". It stood off
      the fin's end, with its lines running along the fin. Now it stands in
      front of the fin's **face**, and its lines run out from the face toward
      the eye. Nothing is in front of it. From the starting angle it is seen
      partly edge-on; turned toward the side, it reads flat.
    - **Just outside the baffle:** "keep the ruler slightly outside of the
      baffle", so it stands just past that right-hand end, not over the fin.
    - **What it measures:** from the ceiling to the top of that fin, which is
      what Suspension height measures. If that fin has a height of its own,
      the ruler reads it.
    - **How it looks:** "change the color back to the first variation of
      the ruler and thin it a lil bit". It is a dimension line in the first
      ruler's dark ink (`#2b3340`), 1.25 px wide (drei's `Line`). An
      arrowhead at each end meets a line out from the fin's face, at the
      ceiling and at the fin's top. Light ticks mark every 100 mm, with a
      longer one every 500 mm.
    - **The label:** "u don't have to highlight the suspension number with a
      solid background". "SUSPENSION / 350 mm" is plain dark text with a pale
      halo. It sits above the ruler's top arrow, because nothing hangs above
      the ceiling to cross it. Beside the ruler, the rods ran through it from
      one angle or another. The framing keeps room for it.
    - **Short rulers:** an arrowhead never takes more than a third of one.
    - **The sums** are `suspensionRuler` and `rulerSegments` in
      `lib/buildPreview.js`. They floor the height as the field does
      (`baffleMinDropMm`).
- **A Fly 8's wings turned at random as it is placed.** Asked for: "when
  placing fly 8 module, the xyz tilt (should be valid) will be randomized for
  each fly each time u place it".
  - **What happens:** every Fly 8 placed — by a click, an X × Y, or a fill —
    has its eight wings turned (spin, tilt and Tilt Z, as the turn handles set
    them). Each Fly 8 gets its own set, picked at random, so no two need hang
    alike. They are ordinary turns afterwards: the turn handles and angle
    boxes change or level them. A Fly 4 and a single fly are placed level, as
    before.
  - **Valid:** no wing touches anything — the rail, a rod or clamp, another
    wing — by the same clash test the turn handles use. Every wing also stays
    inside the Fly 8's outline, so a Fly 8 beside it in an X × Y, edge to
    edge, can't be touched either.
  - **How:** that test needs the model's geometry, so it was run once, in a
    browser, to build sixty sets of turns that pass (`FLY8_TURN_SETS` in
    `lib/flyTurns.js`). A placement picks one (`placedFlyTurns`).
    - **Made stronger:** "can u intesify the randomisatino of xyz rotation
      in fly". The sets are drawn large and repaired rather than thrown out:
      a wing that touches is drawn again, then turned less until clear.
      Then the clash test was fixed to test each wing as its real shape (see
      the turn handles). That left far more room, so the sets were made again
      with that test, from spin ±45°, tilt ±16° and Tilt Z ±30° (a tilt's
      limit now: "blue and red line can only tilt 30 degrees").

      | On average, a wing | Spin | Tilt | Tilt Z |
      |---|---|---|---|
      | First | 6.7° | 0.9° | 4.2° |
      | Drawn large | 13.7° | 2.7° | 9.7° |
      | Now: true test, face within 30° of the ceiling | 22.6° | 9.4° | 17.5° |

      The steepest face is 29.9° from the ceiling, its 6.4° lean counted, and
      no wing is left level.
    - **Checked:** in the browser, every set beside another Fly 8 edge to
      edge (960 wings), and placed Fly 8s; none touching. The real gap was
      also measured wing by wing on 10 of the sets (80 wings): at least
      2.9 mm.
    - **Why not further:** wider ranges (±50°, ±20°, ±45°) had more wings
      turned back, and ended up no stronger.
    - **If the Fly 8 model changes,** the sets need making again (see ISSUES).

- **The single fly is hidden for now.** Asked: "hide the single fly option
  for now". The Size step offers Fly 4 and Fly 8 only (`flySizesOffered`,
  `FLY_SIZES_HIDDEN` in `lib/fly.js`), and the build preview's typical Fly is
  a Fly 4.
  - **Hidden, not gone:** a brush taken from an opened ceiling, a saved
    layout or a preset drops the single fly and asks the size again (the
    store's `brushable`). Single flies already on a ceiling open, draw, edit,
    schedule and delete as before. The custom single-fly designs in the
    Fly's bar still place theirs.
  - **To bring it back,** take `1` out of `FLY_SIZES_HIDDEN`. Everything
    below still applies when it is shown.

- **Single flies, placed one by one, in batches of 6, 8, 10 …** Asked for:
  "the user will choose the single fly in the multiples of 6 and then he will
  place the fly one by one. if they doesnt place them in the number they have
  decided, nothing would be applied". Then: "the fly model quantity should be
  minimum 6 and then it can increase by 2. so 6 8 10 12 ... are allowed".
  - **The model:** `Fly/1 single fly.fbx`, one wing on its own fitting, is
    built as `Fly/simplified/Fly-1.glb` (`node scripts/build-fly.mjs
    --single`). The build stands it the right way up (it is modelled lying on
    its side), tags its wing, re-maps the wing's UVs to true scale so cloth
    goes on at real size, and flags its 50 mm ceiling plate. The manifest
    then lists it as the Fly of size 1, **Single fly**: 633 × 505 mm, one
    wing.
  - **Choosing:** Size offers Single fly beside Fly 4 and Fly 8, then **How
    many**, a stepper in twos up to 48 (`SINGLE_FLY_MIN`, `SINGLE_FLY_INC`,
    `SINGLE_FLY_MAX`). A typed count goes to the nearest allowed one (11 to
    12, 60 to 48; `singleFlyCount`). Every count is even, so it halves. There
    is no X × Y for it.
  - **At least 6 on the ceiling, then top up in twos.** Asked for: "lets say i
    have put 6 and want to put 2 more, i dont want to remove the previous
    ones ... the total on the ceiling should be minimum 6 (fly single) and if
    they are six or more, u can put them in multiples of 2 starting from 2".
    - **The first batch** is 6, 8, 10 …
    - **With 6 or more already up,** a batch can be 2, 4, 6 …
      (`singleFlyBatchMin`, counting `singleFliesOn` the ceiling: whole
      batches, not the one being placed). How many's − stops at that minimum.
      Its note says how many are up already and the total with these. A
      batch asked as 2 on an empty ceiling is placed as 6.
    - **On finishing,** a top-up's note adds the total ("8 on the ceiling").
    - **Deleting:** one deleted still takes its batch. A delete that would
      leave 1 to 5 is refused, and says so: "removing those would leave 2.
      Remove them all together, or the newer batch first". Anything else in
      the same delete still goes.
  - **Placing:** each click places one, all in the brush's finish. The Place
    notice counts them: "Single flies: 3 of 6 placed". After the last, the
    batch is one undo step, with a note "All 6 single flies placed".
  - **Stopping part-way** (Esc, Stop, another product, Clear all, a preset,
    or a new size, count or finish) asks: "You've placed 3 of 6 … leaving now
    removes the 3 placed".
    - **Keep placing** carries on.
    - **Remove them and leave** takes them off, with every step they took,
      and then does what was asked.
    - An undo part-way takes back just the last one.
  - **Placed, they are separate flies:** each is moved, turned, hung and
    finished on its own. They stay a batch for deleting, though: one deleted
    takes its whole batch and says so. A single fly can't be copied, as that
    would leave a batch one over.
  - **Hanging:** the ceiling plate stays on the ceiling, and a **thin wire**
    (2 mm, `SINGLE_FLY_WIRE_M`) runs from it to the fly at its suspension
    height (`canopy` and `hangGap` in `loadFlyModel`). Fly sets keep their
    rods.
  - **Half of every batch is mirrored.** Asked for: "if someone has chose 6
    fly quantity, 3 of them would be mirrored, and 3 of them would be non
    mirrored". A batch of 8 is 4 and 4, of 10 is 5 and 5.
    - **The model:** the build also writes `Fly-1-mirrored.glb`, the same
      fly mirrored across its length. The manifest lists it as a variant of
      size 1 (`fly-1-mirrored`), not a size of its own.
    - **Placing:** by default the flies come in turn, plain then mirrored.
      The Place notice has **Normal n/3** and **Mirrored n/3** buttons (n/4
      for a batch of 8, and so on) to choose the next one. A kind whose half
      is down is greyed out, and the rest are the other kind.
    - **Placed:** a mirrored fly is labelled "Single fly · mirrored" and has
      its own line in the parts list. Its editor doesn't offer a different
      size or side, as that would unbalance the batch.
  - The `1 set of pebbles.fbx` beside it isn't used yet.
- **The Fly in Statement Solution, a wing at a time**, as asked: "have we
  applied statement solutions to fly too?", then "ok same like pebble".
  - **Two series.** A Fly's finish is now a **Series**, then a face of it:
    - **Designer Textiles**, its ten FB3 shades, where every Fly starts; or
    - **Statement Solution** — *now the presets, see the Pebble's
      "Statement Solution is the presets"*. It first offered the same 14
      collections and 63 textures as the Pebble, as image swatches asked as
      the **Texture**; that is withdrawn for now. A placed ordinary Fly was
      left one series, with no Series row in its editor. Now its editor has
      one (see *A placed Fly's series, in the editor*).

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
    - **Its wings locked once placed,** as the Pebble's: its plan of the
      wings offers no colour to give one, the paint tool refuses it ("Sage &
      Slate is a preset — its wings keep their textures"), and a group edit
      can't reach its finish. Moving, turning, the height, copying and
      removing all work. The whole design can be changed in the editor,
      though:
    - **A placed Fly's series, in the editor:** "add options to change series
      in edit modal". The editor has the Series row now, for an ordinary Fly
      and a preset alike: Designer Textiles or Statement Solution.
      - **It's a view until something is picked.** Choosing a series shows
        its fabrics or its presets, with "Pick a preset below to change this
        Fly to Statement Solution". The Fly changes only when a fabric or a
        preset is chosen, so it's never left half-finished.
      - **A fabric picked** takes a preset Fly out of its design, into
        Designer Textiles. Its wings' own colours go with it (the store's
        `update`). **A preset picked** replaces what the Fly wore, at the
        preset's size.
      - **Not for a placed single fly,** which keeps its batch's finish and
        size.
      - `seriesView`, `pickFabric` and `pickPreset` in `ui/FlyFields.jsx`.
    - **The turn tip:** "add a disclaimer saying u can double click on
      individual fly and rotate it". "Tip: double-click any single fly of a
      placed Fly to rotate it on its own. Handles appear on it to turn it."
      That's what a double-click on a wing does (`FlySet`, `TurnHandles`).
      - **Over the ceiling, where it's seen:** under the selection bar at the
        top right whenever a Fly is selected, which includes straight after
        one is placed. It's gone while a wing has the turn handles on it,
        since the tip is done then. `data-fly-turn-hint` in
        `ui/SelectionBar.jsx`.
      - **In the editor,** first in the Fly's fields (`TurnTip` in
        `ui/FlyFields.jsx`).
      - **How it got there:** first at the end of the sidebar's Fly form, then
        "i cannot see the tip" (the form hides everything after its first
        unanswered question), so it moved to the top. Then "the tip is on
        sidebar, very few people could see it, put it somewhere else", so it
        moved out of the sidebar onto the view.
    - **Direction, on the Fly and the Pebble** ("pebble and fly also needs
      to have direction buttons"). Vertical or Horizontal, as the baffles
      have. `ui/DirectionField.jsx`, `lib/direction.js`.
      - **What it names:** which way the long side runs on the plan, up and
        down the screen or across it, seen from below and in the opening
        view. Fixed per product rather than per model, because a Fly 4 is
        almost square and most Pebble presets are round:
        - a Fly is drawn long along Z (Fly 8, 1099 × 2366 mm), so unturned
          it is **Vertical**;
        - a Pebble is drawn long along X (2207 × 1100 mm, rails across), so
          unturned it is **Horizontal**.
      - **It is the set's `rot`.** The brush already carried it (`placeAt`
        and the placing ghost turn by it), and Rotate turns a placed set by
        it. Picking the other direction moves a quarter turn; picking back
        undoes it (0 ↔ 90, 180 ↔ 270), so a Fly is never left upside down and
        a half turn from Rotate is kept.
      - **Where:** the Fly asks it right after Size and waits for it; the
        Pebble asks it first. It is also in a placed one's editor (buttons)
        and a group's, where the store's `update` and `updateGroup` turn the
        set and refuse a turn that won't fit.
      - **Not a question you must answer:** it opens as the product is drawn,
        as Suspension height opens at its default, so Place doesn't wait on
        it. The baffles' Direction, by contrast, must be chosen.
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
  - **Scaled to the screen:** "it should not appear very small on big
    screen sizes, it should scale according to screen sizes".
    - **How much:** the whole strip (cards, header, arrows, dots) is drawn
      larger on a bigger canvas, by its tighter side (`presetScale` in
      `lib/dial.js`). It is 1 up to a 1060 × 600 canvas, then grows to at
      most 1.8, and is never smaller. On a 1920 × 1080 window it is 1.51, so
      the middle card is 158 px wide rather than 105; on 2560 × 1440 it is 1.8.
    - **How:** it is drawn on a box of its own inside the strip, scaled from
      its foot, so nothing in it moves relative to the rest. That box has no
      transition, or the slide's would ease every resize in.
      - It is laid out 1/k as wide, so drawn it still fits the canvas less
        12 px a side.
      - In Preview it is sent down by its height as drawn.
      - It is measured as drawn for `presetStrip`, so the bill of materials,
        the hardware note, the tiles' minimum and the single-Fly notes keep
        clear of it.
    - **A drag** turns the dial one card per card's width as drawn, so the
      card stays under the pointer.
  - **The hovered card enlarged, alone.** First "layout presets needs to
    enlarge on hovering" (twice its size); then "like the dock of the mac"
    (every card near the pointer, by how near); then "only the one which is
    being hovered will be enlarged, make it a little more less enlarged".
    - **Size:** the card under the mouse grows to 1.35× (`HOVER_SCALE` in
      `lib/dial.js`), up from its foot over the canvas. It comes in front of
      its neighbours, solid even when faded on the drum. The other cards
      stay as they are.
    - **Which card:** the one under the pointer, the topmost there
      (`elementFromPoint`). So while the pointer is anywhere on the enlarged
      card it stays enlarged, with no flicker at its edge.
    - **How it is drawn:** written onto the card by the carousel (`magnify` in
      its Dial), on its inner box (`[data-preset-zoom]`), because the dial
      writes the outer wrap every frame it turns. A turn under a still pointer
      enlarges the card it brings there.
    - **Turning it off:** a mouse only, not touch, and not while a drag
      turns the drum. Leaving the strip puts it back.
    - **The strip** lets it grow above (its clip `inset(-200px 0 -8px 0)`).
    - **Clicking:** a click on an enlarged card applies it as before.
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
    red, once it has run (a question cancelled rings nothing). A product's
    dial opens on that card if it is one of its own, and otherwise on its
    first. A saved layout asks, in the preset popup below, before it replaces
    a ceiling with sets on it, and warns while the pointer or keyboard is on
    it, and in the popup, if it was saved on a bigger ceiling.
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
- **Layout presets** — five one-click layouts for every product (thirteen
  for the clouds, all from pictures),
  in the carousel while that product is the current one:
  - **Baffles — three new ones:** "add better baffle presets, make 3
    aesthetic ones be creative". The bar is still a hidden one
    (`PRESET_BARS_HIDDEN`), but a hidden bar now shows the presets marked
    `offered`, and only these three are:
    - **Ripple canopy** (`baffle-ripple`). Coloured PET Blades in Smoke Blue,
      225 mm apart. Each run's fins hang at one full wave of drops, 0.23 to
      0.67 m, and each row's wave is a little further on, so the crests run
      diagonally over the room (per-fin drops, `finOverrides`).
    - **Sunset gradient** (`baffle-sunset`). Rows of 200 mm Blades graded
      across the room through Straw, Old Gold, Marigold, Latte, Marmalade,
      Arabian Spice, Pomegranate and Plum. The row's place picks its colour,
      so the whole gradient fits any number of rows (`fieldRowOf`).
    - **Woven parquet** (`baffle-parquet`). Near-square blocks of Wood
      Classic VMT (1200 long, six fins: 1150 across) on a grid of squares
      (`squares`). Every other block is turned a quarter, in a second veneer
      (WD-NC-22 against WD-NC-13), a basketweave overhead. A preset's `turn`
      is given the cell as well as the index for it (`squareParity`).
    - **The five before them** stay defined and are not offered: VMT field,
      Blade field (two alternating PET colours), Tapered wave, Flow run (key
      `ombre-run`: an ombré run until the Blade became Coloured PET alone),
      Perimeter band. A ceiling with one placed still opens. They were taken
      off as "remove the current presets from baffles".
  - **Clouds:** thirteen from pictures — the five plain layouts that came
    first (Hexagon field, Circle drift, Chequer, Centre cluster, Perimeter
    ring) are gone: "remove cloud presets until perimeter ring". The
    **Sunburst cluster**, the
    **Green trio**, the **Rust steps**, the **Green hive**, the **Blue
    triangles**, the **Rust pinwheel**, the **Amber trio**, the **Blue
    cascade**, the **Blue rings**, the **Rose hexagons**, the **Blue
    arrows**, the **Teal sunburst** and the **Moss circles** (below).
  - **Replace the ceiling, or add to it:** "in clouds presets, when they are
    clicking a preset, it should ask if you want to replace the enitre
    ceiling with it or u just want to add it as another set with the
    existing ceiling". With sets up, a clouds card asks **Cancel**, **Add**
    or **Replace**. On an empty ceiling it places straight away.
  - **The question is a popup** ("have it like when u select a preset it
    poopus up with those options rather than those buttons just being there
    where they are right now"). It was a row of small buttons over the bar.
    - **A dialog over the view:** the preset's picture, its name, how many
      sets are up ("There are 5 sets on the ceiling. Replace them with this
      preset, or add it beside them?"), and "Ctrl+Z undoes either".
    - **Add is focused,** so Enter adds. Replace is in the soft red: in the
      light theme the accent is the brand red, and two solid reds read as one
      button twice. A saved layout's popup has Replace alone, focused.
    - **Escape, Cancel or a click outside** leave the ceiling as it was, and
      focus goes back to the card.
    - **While it is up the page behind is inert:** Tab stays in it, and no
      key reaches the ceiling's shortcuts. A Delete on a focused button
      would have deleted the selection behind it.
    - **Drawn on the page itself** (`PresetQuestion`, a portal to
      `document.body`): the strip is scaled by a transform, which would pin a
      fixed box to the strip rather than the window.
    - **Add** keeps what is up and lands the preset as a group of its own.
      Every composition is drawn for the middle of the ceiling, so it is
      moved whole, as designed, to the nearest place it fits clear of the
      sets up and the obstructions, in 100 mm steps outward
      (`presetBeside`). With no room for all of it, what fits where it was
      drawn goes up and the rest is counted.
    - Only the clouds' bar asks; the others still replace (`applyPreset(key,
      { add })` in the store).
  - **The Sunburst cluster** is from a picture of five round clouds, asked
    for as "we want it to go in the presets for the cloud ... make it similar
    to in the picture and then use the given textures on it":
    - **The five, finished as the picture labels them:**
      - 1200, Cloud Series CL-05 Red;
      - 900, Designer Textile FB4 Yellow 5;
      - 1200, Colour Core Arabian Spice (FB-CC-01);
      - 600, Colour Core Coral Haze (FB-CC-01);
      - 900, CL-05 Yellow.
    - **Laid out as drawn:** the picture's 1200 mm circles are 235 px, so each
      centre is measured off it at 5.1 mm a pixel. They are placed as one
      group in the middle of the ceiling, so they move, turn and delete
      together, and Ungroup frees them.
    - **Read from below,** as the presets are shot. The picture is mirrored
      onto the plan, so from the room the red print is on the left. The cloud
      drawn on top hangs lower.
    - **Layered:** two pairs overlap in plan, the yellow fabric under the red
      print and the yellow print under Arabian Spice. That is allowed because
      they hang apart in height (see **Layered clouds** below). The heights
      are 300 mm for the two 1200s, 500 mm for the Coral Haze, 650 mm for the
      yellow fabric and 850 mm for the yellow print. Arabian Spice is high and
      the yellow print low because the print's wire legs would otherwise pass
      through it.
    - **The models are the supplied round clouds**, 600, 900 and 1200; nothing
      had to be modelled. Two of the finishes needed Colour Core on a cloud,
      which is new (see **Colour Core on a cloud** below).
  - **The Green trio** is from a second picture, asked for as "now make this
    preset":
    - **The three, finished as the picture labels them:**
      - 600, Designer Textile FB3 Green 5;
      - 900, Cloud Series CL-05 Green (the picture's "Green-CL-R-05");
      - 1200, Designer Textile FB1 Green 6.
    - **Laid out as drawn,** measured the same way as the Sunburst: circles
      fitted to the picture's edges, 4.56 mm a pixel, mirrored onto the plan,
      placed as one group in the middle of the ceiling.
    - **Layered:** the picture draws the 600 under both others, so from below
      it is the top layer. It hangs at 300 mm, the print at 500 mm and the
      1200 at 650 mm. The 1200 overlaps the 600 by about 180 mm, well inside
      its own wire legs at the panel; it clears them only because the 600
      hangs high, where the legs are still close together.
    - **Built from one helper** (`composition()` in `lib/presets.js`), shared
      with the Sunburst cluster and the Rust steps. A new picture needs only
      a list of clouds, each with a shape (round unless it says), size,
      finish, height and place.
  - **The Rust steps** is from a third picture, three SQUARE clouds, asked
    for as "this now?":
    - **The three, finished as the picture labels them:**
      - 600, Cloud Series CL-05 Red, square (the picture's "Red-CL-S-05");
      - 900, Designer Textile FB2 Rust 4;
      - 600, Colour Core Oat (FB-CC-01).
    - **Laid out as drawn,** at 4.55 mm a pixel (off the 900 and the Oat; the
      print is drawn a little smaller but labelled 600, so it is placed at
      600 by its centre). Mirrored onto the plan, one group, centred.
    - **Stacked:** the Oat is drawn over the print's lower corner and the 900
      over the Oat's upper one. So the print hangs highest at 250 mm, the Oat
      at 550 mm and the 900 lowest at 750 mm. Squares are measured as their
      boxes. The print clears the Oat's wire legs only because it hangs high;
      the Oat clears the 900's with the 100 mm of air the rule asks for.
  - **The Green hive** is from a fourth picture, five HEXAGONS, asked for as
    "make this preset in clouds":
    - **The five, finished as the picture labels them:**
      - 600 and 1200, Cloud Series CL-04 Green, hexagon (the picture's
        "Green-CL-H-04");
      - 600, 900 and 1200, Designer Textile FB5 Green 5.
    - **Unturned:** the picture draws them corners up and down, which is how
      the hexagon files lie on the plan.
    - **Laid out as drawn,** at 6.8 mm a pixel: the two 1200s are 176-178 px
      corner to corner, and the file's "1200" is 1208 mm that way. Mirrored
      onto the plan, one group, centred.
    - **One overlap:** the 900 is drawn over the 600 print's lower corner,
      so the print hangs highest at 250 mm and the 900 at 650 mm. At 500 mm
      the 900's wire legs would cut the print. The others hang free: the 600
      fabric at 300 mm, the 1200 print at 450 mm, the 1200 fabric at 550 mm.
    - **It needed hexagons measured as hexagons** (see **Layered clouds**
      below). As boxes, two more pairs overlapped where the picture has air
      between them, and the 900 would have had to hang 1.85 m down.
  - **The Blue triangles** is from a fifth picture, four TRIANGLES, asked for
    as "now this":
    - **The four, finished as the picture labels them:**
      - two 1200s, Cloud Series CL-05 Blue, triangle (the picture's
        "Blue-CL-T-05"), top right and bottom left;
      - two 900s, Designer Textile FB5 Blue 6, one pointing down on the left
        and one bottom right.
    - **Turned half round where needed.** The two triangle files point
      opposite ways (the 1200 at +z, the 900 at -z), so both prints and the
      900 that points down are turned 180°. A preset from a picture turns a
      cloud as drawn, in the 45° steps a cloud has, and centres it by its
      footprint as turned.
    - **Laid out as drawn,** at 6.7 mm a pixel, mirrored onto the plan, one
      group, centred. **Except where it cannot be hung as drawn:**
      - **The bottom print hangs lowest** (850 mm), though the picture draws
        both 900s over it. Hung under it, either 900's wire legs would start
        over the print's point or inside it.
      - **The top print and the 900 pointing down are 110 mm further apart
        each** than drawn. Where drawn, each one's legs meet at the other's
        edge, so neither could hang under the other. The print hangs under
        the 900 (800 mm against 250), as drawn.
      - The other 900 hangs at 350 mm.
    - **It needed triangles measured as triangles,** and their wires measured
      from where their legs meet (see **Layered clouds** below).
  - **The Rust pinwheel, the Amber trio and the Blue cascade** are from three
    more pictures, asked for as "the previous one and these two". The
    heights were found by trying every combination against the wire rule,
    keeping the drawn front-to-back order wherever it can be.
    - **Rust pinwheel**, five triangles turned about a centre, none touching:
      - two 1200s in Cloud Series CL-04 Red (the picture's "Red-CL-T-04"),
        pointing right (top) and down (bottom left);
      - two 900s in Designer Textile FB2 Rust 4, pointing left (top left)
        and down-left (bottom right);
      - a 900 in Colour Core Coral Haze (FB-CC-01), pointing left (right).
      - **One is drawn turned 45°,** and 45° is one of the eight turns a
        cloud has (its corners sit at 105°, 225° and 345°), so it is built
        turned. It needed hexagons and triangles measured as themselves at
        any turn (see **Layered clouds** below).
      - Heights 300-500 mm.
    - **Amber trio**, three hexagons:
      - a 600 in Colour Core Straw, FB-CC-02 (`FB-GY-28_CC-04`);
      - a 900 in Cloud Series CL-05 Yellow ("Yellow-CL-H-05");
      - a 900 in Colour Core Coral Haze, FB-CC-01.
      - **As drawn:** the print over Coral Haze's corner, so it hangs under
        it, at 700 mm to Coral Haze's 300. At 550 mm its wire would cut
        Coral Haze.
      - Straw hangs at 350 mm, about 100 mm clear of the print.
    - **Blue cascade**, seven squares: three Colour Core Mushroom 600s, the
      CL-04 Blue print at 1200 and at 900, and Colour Core Smoke Blue at 900
      and 600.
      - **Two labels disagree with the drawing, and it is built as drawn,**
        as the user decided ("go with the drawing").
        The Smoke Blue labelled 600 is drawn at 900 size. The 900 labelled
        "Color Core - Mushroom" is drawn as the blue nested-frames print.
      - **One pair is the other way round from the picture.** The 1200
        print hangs under the Smoke Blue 900 (800 mm to its 350). The Smoke
        Blue's centre is 75 mm from the print's edge, so its legs would rise
        through the print from any height.
      - **Two squares are moved 100 mm.** The Smoke Blue 900 goes further
        left, so the print need not hang about 900 mm down. The bottom Smoke
        Blue goes lower, so it can hang under the 900 print as drawn (850 mm
        to 400).
      - The rest hang as drawn, with the Mushrooms high (200-300 mm).
  - **The Blue rings and the Rose hexagons** are from two more pictures,
    asked for as "now these". A third sent with them was the Sunburst
    cluster's own picture: re-measured, every centre is within 11 mm of the
    preset, so it was not added twice. Both are built exactly as drawn.
    - **Blue rings**, three circles:
      - a 1200 and a 900 in Cloud Series CL-04 Blue ("Blue-CL-R-04");
      - a 900 in Designer Textile FB2 Blue 6.
      - **Stacking:** the fabric is drawn over the 1200 print, so it hangs
        under it, at 650 mm to the print's 300. It clears the print's wire
        from about 500 mm. The 900 print hangs at 450 mm.
    - **Rose hexagons**, four hexagons:
      - two 1200s in Cloud Series CL-01 Red ("Red-CL-01");
      - two 600s in Designer Textile FB4 Brown 4.
      - **Stacking:** the lower print is drawn over the middle Brown, so it
        hangs under it, at 800 mm to the Brown's 250. It clears the Brown's
        wire from about 720 mm.
      - The top Brown and the upper print nest about 50 mm apart.
      - The 600s are drawn at half the 1200s, where the files' 600 is 56%
        of their 1200, so they come out a little bigger than drawn.
  - **The Blue arrows, the Teal sunburst and the Moss circles** are from three
    more pictures, sent with no words. Where a label and the drawing
    disagree, the drawing wins (the user's rule from the Blue cascade).
    - **Blue arrows**, four triangles:
      - two 900s in Colour Core Smoke Blue (FB-CC-01), the top one pointing
        down and the middle one left;
      - two 1200s in Cloud Series CL-01 Blue ("Blue-CL-01"), both pointing
        right.
      - **Each Smoke Blue is drawn over a print,** so it hangs under it: the
        top one at 650 mm to its print's 200.
      - **The middle Smoke Blue and the bottom print are 75 mm further apart
        each** than drawn. Where drawn, each one's legs meet within about
        60 mm of the other's edge, so neither could hang under the other.
        The Smoke Blue hangs at 800 mm to the print's 200.
    - **Teal sunburst**, four squares: a 1200 Cloud Series CL-05 Blue
      ("Blue-CL-S-05") with Designer Textile FB2 Blue 6 at 600 (left), 900
      (right) and 600 (below).
      - The print is drawn over the left and right squares, so it hangs
        under them (400 mm to their 200 and 250).
      - **The bottom 600 is drawn over the print** and hangs under it, at
        800 mm. It is 75 mm lower than drawn: where drawn, it would have had
        to hang about a metre down to clear the print's wire.
    - **Moss circles**, four circles:
      - a 900 in Cloud Series CL-01 Green ("Green-CL-01");
      - 600s in Designer Textile Green 5, FB2 (top right) and FB1 (left);
      - **a 900 in FB2 Green 5, bottom right, labelled 600 but drawn at the
        print's size**, so built as a 900.
      - **The left 600 is drawn over the print,** so it hangs under it, at
        500 mm to the print's 250. Nothing else touches.
  - **Ceiling tiles,** as asked: "can you make some presets for the products
    that don't have them yet":
    - Wood ceiling (Wood Classic oak, WD-NC-37, Tegular 15 black);
    - Wood chequer (pale ash WD-NC-24 and walnut WD-NC-35, Tegular 24 white);
    - Perforated ceiling (WD-NC-21 with PF-NC-07, Silhouette grid);
    - Aster feature (Aster Pattern 2 in whole sets, a 4 × 4 island over
      the middle);
    - Nest bands (Oat and Latte by row, Tegular 24 white; it was HeraBoard
      bands, and keeps its key, `tile-heraboard`).

    All but the Floral feature are wall to wall: blocks of up to 16 a side,
    split evenly, edge to edge, so every whole 600 mm module that fits is
    laid. A chequer or a band is counted over the whole ceiling, so it
    carries on across the joins between blocks.
  - **Ceiling tiles: three designed ceilings in the bar, of six made.** Asked for:
    "can u make some good aesthetic preset for ceiling tiles". Chosen from
    flat mock-ups of the real faces on the default 12 × 11 ceiling (14 tried,
    the weakest dropped):

    | Preset | What it is | Grid |
    |---|---|---|
    | Gallery frame | pale ash (WD-NC-24), walnut (WD-NC-35) round the walls, a line of oak (WD-NC-21) two tiles in | 15 mm Shadow Line, white |
    | Ornate rug | terracotta Ornate (CT3-NC-02) in the middle, two tiles of Nest Oat round it | 24 mm, white |
    | Sculpt coffers | white Sculpt (CT6-NC-04), framed in warm-grey Sculpt (CT6-NC-01) | 15 mm Shadow Line, white |
    | Oak & sage | oak (WD-NC-21) bordered in Nest Gleam | 15 mm, black |
    | Teal bands | pale ash with rows of Nest Mirage, every fourth from each wall, mirrored | 15 mm, white |
    | Arabic rings | Sculpt's Arabic prints, slate (CT2-NC-01) and pale blue (CT2-NC-05), ring within ring | 24 mm, white |

    - **Drawn tile by tile** (`tileDesign` in `lib/presets.js`): a design
      says which face goes on the tile in column c, row r of an N × M
      ceiling, so a frame stays a frame and the rug stays in the middle on
      any ceiling.
    - **From the corner, not centred** ("place tiles normally without
      trying anything to place evenly"): laid from the ceiling's corner, as
      Fill and the ceiling tiled whole are, with the spare a strip along the
      far walls. Every block is then on the lattice a dragged tile snaps to,
      so a piece dragged out after Ungroup moves in whole tiles and stays.
      Centred, it sat part of a tile off that lattice: the snap pulled it
      sideways into its neighbours, and it was put back.
    - **Ranges mixed where a design wants:** a block is one range, so the
      ceiling is cut into rectangles of one range each, then split evenly to
      at most 16 a side. Faces of one range differ tile by tile through
      `tileOverrides`.
    - **One module:** every 600 × 600 range is laid on the same 600 mm
      module, taken from the tile size as `tileFill` does (not a one-tile
      block's own 595 mm), so the joins between ranges are joins between
      tiles. Every block has the design's grid, so it runs unbroken.
    - **The five before them are hidden** ("just remove the last 5
      presets"): Wood ceiling, Wood chequer, Perforated ceiling, Aster
      feature and Nest bands. The same way as the baffles', Fly's and
      Pebble's: `'tiles'` is in `PRESET_BARS_HIDDEN`, the six are
      `offered`, and the five are still defined, so a ceiling with one placed
      still opens.
    - **Three of the six hidden too** ("from ceiling tiles, remove gallery
      frame, teal bands and arabic rings"): `offered: false` on Gallery
      frame, Teal bands and Arabic rings, still defined. The tiles' bar shows
      Ornate rug, Sculpt coffers and Oak & sage, and saved layouts.
  - **Fly — hidden for now.** Asked for: "remove all the presets currently
    in the fly", then "just hide them all for now, or save them somewhere in
    the local directory, statement solutions colors should not go". **And then
    none at all**: "there will be no presets in fly and pebble" — its three
    custom ones are hidden too, so a hidden bar shows none of its shipped
    presets (`presetsShownFor`). Saved layouts still show.
    - **Hidden:** the Fly's bar shows none of the 18 below (five
      arrangements, thirteen designs). Instead it says "No presets for this
      product yet — Save as preset keeps one here".
    - **Still there:** every one is still defined in `lib/presets.js`.
      `PRESET_BARS_HIDDEN` (`['fly', 'baffles']` now) is the switch. The bar reads
      `presetsShownFor`, which leaves out a hidden bar's presets.
      `presetsFor`, `getPreset` and `buildPreset` still have all of them. To
      bring them back, take `'fly'` out of that list.
    - **Unchanged:** a saved ceiling with one placed opens and draws as
      before. Saved layouts still show in the Fly's bar. The **Statement
      Solution colours** (Series › Statement Solution › Preset, 14 of them,
      `lib/flyPresets.js`) are not layout presets and stay.

    - **Except the custom designs of single flies** (three now), which the bar does show.
      Asked for, with three pictures: "make 2 custom preset for now in fly
      ... half of them would be mirrored and half non mirrored, minimum
      number would be 6 fly models and they will be even models". The user
      chose two of the three pictures:
      - **Zigzag · Blue**, six single flies on a diagonal, each flipped from
        its neighbour so the points run up and down. Navy FB5_Blue_2 at the
        ends, the SR-NC-04 streak print (cut B) next in, grey-blue FB-BL-17 in
        the middle. The lower three are plain and the upper three mirrored.
      - **Two flowers · Blue**, two five-petal flowers, petals pointing in.
        The pale TP-BL-03 flower is plain and the deeper TP-BL-01 flower is
        mirrored.
      - **Ring · Green**, added after: "make one more", the third picture.
        Eighteen single flies round a ring, dark FB3_Green_4 and pale
        TP-GR-03 by turns, each laid along the ring; the nine dark ones plain,
        the nine pale ones mirrored. 2.11 m from the middle to each wing, the
        least at which no two of the eighteen rectangles overlap, so about 4.9
        m across. It fits every test room.
      - **What each wing is:** a single fly (`Fly-1` or `Fly-1-mirrored`) in
        its Statement Solution texture, turned by its spin (`pieceTurns`) to
        the picture's angle. A single fly may wear a Statement Solution
        texture now (`reconcileFly`); a Fly 4 or 8 still may not, outside its
        colour presets.
      - **Placed** as one group and one batch: they move together, deleting
        one takes the design, and they count toward the ceiling's six. A
        design is placed whole or not at all, and the brush is left as it
        was.
      - **Not as tight as the pictures.** No two sets may overlap their
        rectangles (633 × 505 mm for a single fly), so the zigzag's wings are
        790 mm apart along it and each flower's petals 700 mm from its middle.
      - **Where:** `SINGLE_FLY_DESIGNS` in `lib/presets.js` (`custom: true`;
        `presetsShownFor` keeps a hidden bar's custom ones).

    What the bar offered:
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
  - **Pebble — hidden for now**, all of them: "there will be no presets in fly
    and pebble" (`PRESET_BARS_HIDDEN`). Still defined, in the Fly's cloth since
    the Pebble has no PET:
    - Pebble field (FB3 Neutral 11; it was PET Dune);
    - Pebble drift (staggered, three heights, FB3 Green 7 and Neutral 11 by
      row; it was teal and sand);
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
  overlapping or off-grid layout. A preset replaces the layout; Ctrl+Z
  restores what was there.
  - **It leaves the sidebar alone,** as asked: "when we click on some layout
    preset, the fields get filled right, we dont want that". A preset used
    to hand its sets' answers to the sidebar, so placing more by hand
    continued its look. Now the sidebar's fields stay as they were, blank or
    half answered, and the preset's sets are changed in the editor like any
    others. A saved layout in the same bar does the same.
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
- **A note on the hardware,** over the bottom-right of the canvas, once
  something is placed: "Show info box of how the hardware will be different
  in reality", "it will be on the right bottom" (`ui/HardwareNote.jsx`).
  - **Folded:** a chip, "ⓘ Hardware shown is indicative".
  - **Pressed open,** the explanation shows above it. The suspension drawn
    (wires, rods, rails, grids, fixings) is a guide, not the exact hardware
    supplied. The real hardware's type, length, finish and fixing points
    depend on the product, the ceiling and the site, so confirm the
    specification with UniVicoustic before ordering or installing. The words
    are in `HARDWARE_NOTE`.
  - **Where:** in the corner beside the presets where they leave it room,
    else lifted above them (`notePlace` in `lib/bom.js`), as the bill of
    materials is in the other corner. It shows in Preview too.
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
  - **Nothing to edit behind it,** as asked: "remove wall EDITING
    functionality (keep walls button)". Walls had a pencil on its end while
    the walls were on, opening a **Room** panel with Outline and TEMPORARY
    floor and wall colour pickers. The pencil, the panel and the pickers are
    gone. The room is always outlined, in the default colours below, and a
    colour picked earlier and kept in the browser is no longer read.
  - **The floor** always shows. It is one-sided, so from below (the Bottom
    view) it is not drawn and never hides the ceiling. It opens in light oak,
    `#c9a97c`.
  - **Outline**, always on (its button went with the Room panel). It draws a
    dark slate line (`#4b5563`) round the floor and round every standing
    wall.
    - Each surface carries its own edges, so a wall that has turned its back
      to you takes its outline away with it.
    - The floor's outline is not drawn from below, where the floor is not.
    - The surfaces are pushed back a hair (`polygonOffset`), so the line on
      their edge does not flicker against them.
  - **The walls** are light grey, `#dfe2e6`, ghosts included. The floor and
    wall colours are `DEFAULT_FLOOR_COLOUR` and `DEFAULT_WALL_COLOUR` in
    `store.js`. Their temporary pickers went with the Room panel.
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
    - **A turned square is measured as a square** — "some presets are not
      rotating, i checked in clouds". Turned 45° it was the box round its
      turned box, √2 its side, so in the layered presets (Rust steps, Blue
      cascade, Teal sunburst) a square read as covering its neighbour's wire
      and would not turn. It is measured by its outline now, as a hexagon and
      a triangle already were (`squareOutline` in `lib/layers.js`): every
      piece of Rust steps, the chequer and Amber trio turns. What still will
      not is a real clash — a turned piece over the wire of a cloud hung
      under it, or the chequer's squares all turned at once, tip to tip.
    - **A refused turn says why**: the editor's Rotate, under its buttons, and
      R, in the bar — "No room to turn it here — it would hit a neighbour,
      the wall, or another cloud's wire" (`turnRefusedText`). The selection
      bar's own Rotate already said so; those two said nothing.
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
  - **Hidden for now** ("remove paint functionality"), as the Fill buttons
    and Isolate are. `PAINT_OFFERED` in `lib/catalog.js` is the switch:
    - no bucket under Ortho (the Pan button moves up under it) and no Paint
      in Isolate;
    - the store won't take the tool up (`setTool('paint')`,
      `setFocusPaint`), whatever asks;
    - nothing sends anyone to it: the bucket tip is left out, the Fly's wing
      tip, the tour's "Move around" and the Fly's and Pebble's fabric notes
      say only "in the pencil's editor".

    The tool itself, its panel and bar, and the store's paint actions are
    untouched, so true brings it all back. What follows describes it as it
    was.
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
    open Isolate, and it paints just the set clicked, not its group. The
    panel's note says "Paint goes on whole sets." while Isolate is hidden.
    - **In Isolate**, the header's **Paint** toggle paints one tile per click.
      With nothing in hand, the first click picks one up. A baffle run has no
      toggle: one fin takes no paint of its own, only its suspension height.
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
- **Walkthrough,** a button in the top bar (a play icon, with "Walkthrough"
  beside it from 1600 px), starts a guided tour. It also starts by itself
  once, for a new account (see below).
  - **What was asked:** first "make a walkthrough, there will be a button and
    then on clicking on that button walkthrough will start". Then: "use a
    product, lets say baffle and use that for walkthrough, go through its
    fields and all the options and stuff, then edit modal too and all."
  - **What it does:** it builds an example VMT baffle set in front of you,
    in TEN CARDS, from the walkthrough review ("Ceiling Configurator -
    walkthrough content.docx", 24 December 2026). The review proposed two
    versions; decided with the user ("both combined"): its short tour as the
    walkthrough, and its other wording as hover help on the controls.
    - **Welcome — Let's get started,** in the middle.
    - **Step 1 of 8, Choose product:** the product picker (Baffles for the
      tour).
    - **Step 2, Set your ceiling zone:** the zone's width and length.
    - **Step 3, Choose the baffle type:** the question opened, VMT given.
    - **Step 4, Complete all the options:** every other answer given at
      once, the whole form lit.
    - **Step 5, Place the baffle set:** Place on.
    - **Step 6, Edit:** the set placed in the middle, its Edit chip showing.
    - **Step 7, Review BOM:** its editor open on Schedule / BOM.
    - **Step 8, Save and download:** Save draft, Copy link, Download.
    - **You're ready:** the Walkthrough button, to replay it.
  - **The words** are the review's, with three corrections where it had the
    app otherwise:
    - **Step 3** names the types as the list does ("VMT Baffles", "Blade";
      the review says "VMT Wrap" and "Color Core").
    - **Step 8** offers a 3ds Max model, not SketchUp, which is not offered
      (`SHOW_SKETCHUP`).
    - **"Step 1:" … "Step 8:"** is said by the card's count ("Step 3 of 8"),
      not repeated in the title.
  - **What the other cards said is now hover help** (the review's proposed
    copy and its TOOL TIP lines), on the thing itself:
    - **Baffle form fields:** Shape, Thickness ("Thickness options appear
      after the type and shape are selected"), Baffle height, Baffle spacing,
      Series and Suspension height ("Slab to top of baffle, 50–1200 mm …
      Hardware is indicative"), each on its name.
    - **Sidebar:** Reset settings, Place and Drag to select.
    - **Top bar:** Walls, Preview, Measure, Arrange, Undo, Redo, Clear all,
      Save draft and Copy link.
    - **3D view:** Home and Ortho. The column between them lets the pointer
      through to the 3D view, so a tooltip there would never show.
    - **Elsewhere:** the Layout presets toggle, the BOM button, the product
      view and the editor's header.
    - **Measure:** the review's tooltip line says "shows gaps between sets",
      which is what Measure did before. Its proposed copy says what it does
      now ("their overall length and width"), and that is used.
  - **Before the review** the tour had 33 cards, a card for every baffle
    question and every corner of the screen, in the words of "Ceiling
    Configurator - Revised Content.docx". That document's two tips, the
    hardware note and the View in detail line stay.
  - **The steps:** `WALKTHROUGH_STEPS` in `lib/walkthrough.js`. Each step
    says its `stage`: how many of `BAFFLE_ANSWERS` are given, the question
    open, whether the run is placed, selected, hovered or in its editor.
    `lib/walkthroughStage.js` puts the app there (`stageTo`, then
    `stageDom` for what only the page can do), so Back and Next reach a step
    looking the same.
  - **Your work is kept safe.** As the tour opens, `setAside` takes the
    ceiling, the form, the selection, the tool, the undo history, an open
    editor, Isolate and Preview out of the way. `putBack` restores them
    exactly when it ends, however it ends: Finish, ×, Esc. The camera too
    (`lib/viewKeep.js`, registered by the scene). The browser's saved session
    is held meanwhile (`holdSession`), so a reload mid-tour brings back your
    ceiling, not the example.
  - **A ceiling of its own** ("create a false ceiling and use it for
    walkthrough and whenever we are out of walkthrough that ceiling also is
    gone"). The tour runs on the ceiling a fresh session opens on: 7500 ×
    7000 mm at the room's height, nothing marked on it (`showTourCeiling`
    in the store), framed by the camera. Your zone is set aside with the
    rest (`ceilingOverride`, `_room`, `_roomKey`, and the marks), and comes
    back when the tour ends, the camera where you had it, not re-framed.
  - **The product view's step was never passed over** (it had one before
    the review, and a step's stage can still ask for it). Out of use the
    product view tucks itself into the sidebar after 3 s. During the tour
    the pointer is on the tour's card, so it tucked away, and coming back to
    its step the tour found nothing there and skipped it: "i go at point 16,
    then i go to 17 and 18 … then i go back at 16 and try to go forward it
    jumps directly on 18". Now its step holds it out (`productView` in the
    step's stage → `previewHold` in the store, read by `BuildPreview`), and
    lets it go on the next.
  - **The card:** "Step n of 8" (Welcome and the last card say
    "Walkthrough"), a title, a line or two, a progress bar,
    Back and Next (Finish on the last). It sits beside what it lights, on the
    side asked for if it fits, and always in the window (`placeCard`).
  - **Keys:** → / Enter next, ← back, Esc ends it. They reach nothing behind
    it. A press outside the card does nothing.
  - **Markers:** the parts it lights carry `data-tour`: the ceiling, form and
    Tool panels, the 3D view, the view buttons, and the editor's actions,
    finish and size-and-run panels. The rest use their existing markers.
- **Technical sheet,** a button in the top bar beside Walkthrough, opens the
  sheet for the product being built, in a new tab. Asked for: "we also have
  to put techincal sheet in the top right in the toolbar … the buttons will
  be according to the product". The links are the ones given
  (`lib/techSheets.js`).
  - **Baffles, Clouds, Fly, Pebble:** their Dropbox sheets (Baffles' is a
    folder).
  - **Ceiling tiles:** the chosen VMT Print Series' catalogue page: Arte,
    Wood Perforations or Nest. Wood Classics has no sheet given, so with it,
    or with no series yet, the button opens a short list of the three. The
    list hangs outside the bar, which would otherwise clip it.
  - **Width:** its word shows from 1600 px wide, as Walkthrough's does;
    below that it is an icon named in its tooltip.
- **Sign in or sign up to use it.** Asked for: "make it like u HAVE to sign
  in / sign up to access the configurator ... and then open walkthrough for
  new users automatically". It had been open to anybody, an account asked for
  only to save a draft.
  - **The door:** until the server says somebody is signed in, all of the
    configurator is behind the sign-in box ("Sign in to use the Ceiling
    Configurator", with "Create an account"). It has no ×, and neither Esc
    nor a click beside it closes it. Everything behind it is inert and gets
    no keys.
  - **Before the server answers:** a plain page with a spinner
    (`DoorWait`), so the configurator is never seen first.
  - **Server unreachable:** the box says so.
  - **Signing out** brings the door back. Signed in, Save draft's box works
    as before.
  - **A new account is shown round:** making one marks the walkthrough due
    for it, in this browser (`markTourDue` in `lib/walkthrough.js`). Once
    the configurator is in front of them (past the product screen, no box
    up) the walkthrough starts by itself, once. An existing account signing
    in doesn't get it; its button still starts it.
  - **Tips** wait behind the door too.
  - **What the door guards:** the configurator's screen. The asset files
    and the catalogue are still served to anyone who asks for them directly.
- **No 1 × N in the ceiling tiles' X × Y.** Asked for: "remove the 1*X
  variant from X Y thing in ceiling tiles". The Presets tab leaves out the
  single lines, 1 × n and its twin n × 1 (`withoutLines` in
  `ui/TablePicker.jsx`; the tiles pass `lines={false}`). For 16 tiles it now
  offers 2 × 8 / 8 × 2 and 4 × 4. A count with no other way to lay it would
  keep its line; a tile count is always a multiple of 4 or 8, so none does.
- **The tile editor changes the range too.** Asked for: "we should be able
  to change the range too here" (it had been the print alone). The editor
  modal now shows the VMT Print Series (with View in detail) and Arte's
  collection above the print, for the whole block. With one tile picked, it
  shows that tile's own VMT Print Series as well. The size, quantity, X × Y,
  grid and thickness stay the sidebar's.
- **Tips, now and then.** Asked for: "when we are using the app, their
  should also be tips popping up on random. There will be two types of tips,
  one will be general tips, second will be product specific tips which will
  show according to what products are they on."
  - **Where:** a small card over the 3D view's bottom-right corner, above
    the hardware note: a light bulb, "Tip" or the product's own heading
    ("Baffles tip", "Ceiling tiles tip", "Clouds tip", "Fly tip", "Pebble
    tip"), a line or two, and Next tip, ×, Turn tips off.
  - **The tips** (`lib/tips.js`): 22 general ones (keys, the view, Measure,
    Preview, Walls, Clean up, Copy link, Download, Save draft, the ceiling's
    edge arrows, swatch zoom, Edit, paint, Reset settings, the
    walkthrough, Background), plus 31 for the five products. Each says
    something the app really does; `verify.mjs` checks their numbers against
    the catalogue.
  - **Which one** (`pickTip`): the product's own 60% of the time (where it
    has any), else a general one. One not seen yet comes first; a pool
    starts again once all of it has been seen. What has been seen is kept in
    the browser.
  - **When:** the first 40–75 s after arriving, then one every 2½–4½
    minutes, each wait drawn at random. It goes by itself after 22 s ("keep
    the tips for longer, like 7 seconds longer"; it was 15 s), but not while
    it is pointed at or has the keyboard.
  - **Never in the way** (`tipsBusy`): not while the product screen, the
    sign-in box, an editor, Isolate, Preview, the walkthrough or any modal
    viewer is up, nor during a drag or with the tab out of sight. A tip due
    then waits and looks again every 10 s.
  - **On and off:** a light bulb in the top bar, lit while tips are on.
    Turning them on shows one at once. Turn tips off (on the card, or the
    bulb) is kept in the browser.
  - **Room in the top bar:** the Walkthrough button shows its word only from
    1600 px wide. Below that the bar's message, beside the view buttons, had
    been left almost no room; a message cut short shows whole on hover.
- **Ortho**, a button under Home beside the view cube, switches the camera
  between perspective (the default, a 55° field of view) and orthographic,
  where there is no perspective and sizes stay true at any distance. It is
  lit while orthographic.
  - **The view holds through the switch.** The camera keeps the same line of
    sight, the same direction and the same point looked at. The point being
    looked at stays the same size on screen, because the orthographic zoom is
    set from the perspective camera's distance to it, and back
    (`orthoZoomFor` / `distanceForZoom`).
  - **The orthographic camera stands 60 m back** (`ORTHO_STANDOFF`, in
    `lib/views.js`), on that same line of sight. Shown in a video: tilted and
    zoomed out in Ortho, the ceiling ended in a straight edge part way across,
    and every cable stopped short of it, each at a different height.
    - **Why:** the orthographic camera had stood where the perspective one
      had, a few metres off. It zooms by its zoom, not by moving, so zoomed
      out it showed far more than the few metres in front of it. Everything
      nearer than its own plane was then cut away by that plane, which sliced
      the ceiling and each cable at its own depth.
    - **The fix:** its distance changes nothing it shows, so it now stands
      further back than any ceiling reaches. It is put there when Ortho comes
      on, and kept there after anything moves it. Home, the cube, Zoom into
      view and the quarter turns land it there too, framing by zoom. The
      orbit lets it stand that far (`maxDistance` is the standoff in ortho,
      40 otherwise).
  - **Everything else works orthographic too.** The cube and Home frame the
    ceiling the way perspective would, by easing the zoom; the wheel zooms
    within the same reach, about the pointer; and orbiting, picking and the
    download all work.
- **A cable never breaks up into pieces** (`lib/hairline.js`,
  `three/Hairline.jsx`). Every cable is drawn at its true section, about 2 mm
  across. From an ordinary distance that is a third of a pixel, and the GPU
  then draws only the stretches that happen to cross a pixel's centre. So a
  cable came and went in pieces that moved as the view turned, in perspective
  as well as in Ortho.
  - **The hairline:** each cable now also carries a line down its axis, which
    WebGL draws one pixel wide at any distance. Close up the cable is wider
    than a pixel and hides it; from further off the line is what you see,
    unbroken from fixing to slab.
  - **Its colour** is the cable's own, lifted 45% toward white. An unlit line
    in the baffle rods' near-black #2b2e31 read as a black stroke.
  - **What it doesn't change:** the cable's section, its shading, the BOM and
    the DXF. It takes no clicks.
  - **Where:** a baffle run's rods, a catalogue baffle's wires, a cloud's
    wires, a tile field's rods, and the Fly's and the Pebble's.
  - **A cloud's wires** come as one mesh holding every wire, slanting, each
    with a 100 mm fitting at its foot. Each wire is found as its own piece of
    the mesh, and its axis is taken through its middle, so the fitting
    neither stops it counting as a cable nor pulls the line off the wire.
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
    one over the cube's top right turns the view ROUND (horizontally); the one
    down its right side TILTS it (vertically): "the upper arrow should rotate
    horizontally and the bottom arrow should rotate vertically". The accent
    colour fills them under the pointer.
    - **The side arrow** (`tiltTurn` in `lib/views.js`) tilts the view a
      quarter down as seen, each press: from eye level to straight below,
      then on under and up to eye level from the far side, then below again,
      and back. As seen, because the camera keeps its up. A turn carried on
      round one fixed axis was tried: past the pole the controls turn the view
      back over, so it went over the top on one press and under on the next.
      Squared to the eighth first; nudged off the pole as Top and Bottom are.
      (It used to turn round the vertical the other way.)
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
- **3ds Max (.fbx)** — in the Download menu after the DXF, the last item
  while SketchUp is hidden ("can u also have a 3ds max file there"). The ceiling as a **3D model in
  millimetres, in one file** (`lib/fbx.js`).
  - **Why .fbx and not .max.** A .max can only be saved by 3ds Max itself.
    FBX is Autodesk's own exchange format. 3ds Max brings it in with
    **File › Import** (File › Open takes only .max), which the menu and the
    message after the download both say.
  - **The same content as the SketchUp file.** It is built from
    `sketchupModel`, so it holds every placed set as the 3D view draws it,
    hardware included. The ceiling zone's outline is left out, because FBX has
    no plain lines that 3ds Max reads.
  - **How it is organised.** Each set is a parent node, named as its hover chip
    names it, with its parts under it. Parts of one shape share one mesh, so
    they come into 3ds Max as instances. Two materials on one mesh stay two.
  - **Where.** Millimetres (`UnitScaleFactor` 0.1), Z up, Y the plan's depth:
    3ds Max's own axes, so nothing turns on import. The origin is the zone's
    corner on the floor, as in the DXF and the .dae, so all three line up.
  - **A mirrored or sheared part** can't be a move, turn and scale without a
    negative scale, which 3ds Max shows inside out. It is written already in
    place, in a mesh of its own, re-wound.
  - **Pictures** go inside the file as the same JPEGs the .dae uses (tints
    baked in). 3ds Max unpacks them beside the file on import, so there is
    nothing to unzip.
  - **The file.** Binary FBX 7.4 (3ds Max 2015 onwards), with big arrays
    zlib-compressed. Its header, file id and footer are the ones Blender
    writes, held byte for byte to Blender's own `box.fbx` in the assets.
  - **Size and time,** measured in the browser:
    - 12 sets of tiles, clouds and baffles: 549k triangles, 22 MB, 3.5 s;
    - five Fly: 1.8M triangles, 7.7 MB, 1.9 s;
    - five Pebble: 2.6M triangles, 12.6 MB, 1.9 s.
  - **The file** is named `office-realistic-ceiling-2026-12-18-3dsmax.fbx`.
- **SketchUp (.dae)** — **hidden for now** ("remove the sketchup thing for
  now"): `SHOW_SKETCHUP = false` in `lib/sketchup.js` takes it out of the
  Download menu, the download tip and the walkthrough. The code stays, since
  the 3ds Max file is built on it; set the switch to true, and name SketchUp
  in the tip and walkthrough again, to bring it back. When shown, it is the
  last item in the Download menu. It saves the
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
- **Measure: a dotted box round what is selected, with its length and
  breadth** ("we are gonna remove the current measure functionality and the
  new one will be like, we will select single or multiple models and then
  click on measure and it will construct a kind of box around it with dotted
  line and that box will have length and breadth"). `three/MeasureBox.jsx`,
  `selectionBox` in `lib/measure.js`.
  - **Select one or more models, then Measure:** a dotted box goes round all
    of them. Its top is the ceiling and its bottom the lowest thing selected,
    as drawn, so hanging clouds sit inside it rather than under a rectangle on
    the ceiling (tried first, it looked like a line through them).
  - **Length and Breadth** on its bottom edges, "Length 2400 mm" and "Breadth
    1200 mm": the longer side is the length. Each set by its true size, not
    the cells it reserves; the box square to the ceiling whatever the sets in
    it are turned to.
  - **On, it follows the selection:** select something else and the box goes
    round that. With nothing selected the button is greyed ("Select one or
    more models, then Measure …"). Off when the app opens; Preview hides it
    and greys the button; it steps aside while a piece is turned with the
    handles. A view flag like Grid and Room: not in the document, the share
    link or the session.
  - **What went:** the clear distances from the selected set to its
    neighbours within 3 m (`gapBetween`, `neighbourGaps`, `MEASURE_RANGE_M`,
    `MEASURED_KINDS`, `MEASURE_PRODUCTS`, `three/Dimensions.jsx`).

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

  **Every product.** It began as baffles only; it now covers every product,
  each by its own size (see *Measure works for every product*, above).
- **The page is the window; the top bar fits it.** Asked, on a screenshot of
  white under the view in Preview: "check the horizontal and vertical overflow
  and fix".
  - **Vertical:** everything under the top bar is clipped (`overflow-hidden`
    on the row in `App.jsx`). In Preview the layout presets slide down below
    the canvas and the sidebar off to the left. Unclipped, the presets made
    the page taller than the window, 1314 px in a 1080 window, and it
    scrolled.
  - **Horizontal:** the bar's buttons needed about 1400 px, so on narrower
    windows the bar scrolled sideways and its last buttons were cut off. Now
    its labels fold (`MID_LABEL` and `MID_ONLY` in `ui/TopBar.jsx`):
    - **Below 1440 px:** Measure, Preview and Walls keep their words, small,
      under the icon (`VIEW_STACK`) — "have text too with these icons". They
      showed their icons alone; beside the icon the words cost about 150 px
      and set a 1366 bar scrolling, under it a few pixels. From 1440 px the
      word sits beside the icon as before.
    - **Below 1200 px:** the view buttons' padding and gaps tighten
      (`VIEW_PAD`), and "Clear all" is "Clear", which keeps 1024 whole.
    - **Below 1320 px:** "Wall configurator" is "Wall", as before.
    - **Below 1200 px:** the models-placed count goes (the bill of materials
      shows Units), Save draft becomes "Save", and Copy link "Link".
  - **Measured:** the bar fits at 1024, 1280, 1366, 1440, 1600, 1920 and
    2560 px, and the page never scrolls, in Preview or out.
- **No Spin, no Dark button,** as asked: "remove spin button", "remove dark
  mode button". Spin was a turntable toggle that orbited the camera round the
  room on its own. The camera now turns only when you turn it (a drag, the
  view cube). Dark was a TEMPORARY button for comparing the old dark theme
  with the house theme. It was never remembered, so the app always opens in
  the house theme, and nothing switches it now.
- **"x models placed"** in the top bar, as asked: "enhance 'x' placed text on
  the top bar, maybe do 'x models placed'". It was "3 placed" in small grey
  text. Now it's a pill with the number in bold: *1 model placed*, *6 models
  placed*, or *No models placed yet*. A model is one placed set, as the
  editor and the selection count them. It still goes below 1200 px, where the
  bill of materials' Units says the same.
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

- **Background.** Just under Ceiling zone in the sidebar, shown before
  anything is chosen ("background color option should show just under the
  ceiling dimensions"; it was after the product's fields, once they were all
  answered). White or Grey, and nothing else, as asked: "keep only grey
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
  Undoing a zone change keeps the view too, as changing the zone by hand
  does; only another room coming back frames it.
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
- **A veneer's grain varies fin to fin; other panels don't.** Every
  photographed panel is cut to scale: 150 mm of fin shows 150 mm of panel.
  - **Wood Classic:** each fin is cut from its own place on the sheet, a
    strip across it and a shift along it (`finGrainCut` in `lib/baffle.js`).
    Asked for: "their grain looks all the same right now … randomize the
    grain … try wrapping it differently each time, the direction of the
    grains or the angle should not change".
    - Only the offsets change. The grain's direction, angle and scale are
      the sheet's, and no fin straddles the sheet's edge.
    - Seeded by the set's id (`grainSeed`) and the fin's number, so a fin
      keeps its grain when the set is redrawn, the same in Isolate, and two
      sets differ.
  - **Everything else** (Univic Strip, Concrete, a Designer Textile strip)
    still takes the same middle strip on every fin. `FIN_CUT = 'successive'`
    would step one strip per fin instead.
- **A wood tile's grain varies tile to tile too** ("we have to randomize
  wooden textures for tiles too"). Wood Classics and Wood Perforations, both
  sizes. Fabric and printed tiles are unchanged.
  - **No spare veneer to cut from.** A fin is cut from a sheet longer than
    itself; every tile photo is exactly one panel, edge to edge.
  - **So each photo is made to wrap across its grain** (`wrapAcrossGrain` in
    `lib/tiles.js`):
    - the last 15% of its width across the grain is laid over the first;
    - each line along the grain switches from one to the other where the
      two agree best, on a path that follows the grain;
    - the result repeats across the grain with no join to be seen.

    Which way the grain runs is read off the photo (`grainAxis`): down the
    600 x 600 photos, along the 1200 x 600 ones.
  - **Each tile is cut from its own place** across that endless width, about
    half of them turned end for end (`tileGrainCuts`).
    - True scale, the grain along the same edge, never mirrored.
    - No tile is cut like the one beside it or above it: the same way round
      and within 20% of the width counts as alike, and is drawn again.
  - **Not along the grain as well.** Tried: every photo is lighter at one end
    than the other, so a join across the grain showed as a step on every
    tile.
  - **The field is the placing.** Tiles laid from the brush come down one
    item a tile, so the cuts are worked out over the whole placing
    (`tileGrainKey`): seeded by its set (`tileSet`), each tile by the place
    it was laid at in the block (`tileAt`). Ungrouping, moving or turning
    tiles keeps their grain. A block on its own is its own field; a file from
    before sets works it out from positions. The focus editor shows the same
    cuts.
  - **Plain wood** is one picture per veneer; each tile wears its own clone
    with its own offset (`grainCutTexture`), so 100 tiles are one upload.
    The 3ds Max file bakes each tile's offset into its UVs, with the picture
    in it once.
  - **Perforated wood** can't move that way: the holes are in the same
    picture and must stay put (several patterns aren't symmetric under a
    half turn). So the wood is drawn into the face at one of four cuts
    (`PERF_GRAIN_CUTS`) before the holes go on, and no tile wears the same
    face as the one beside it or above it. Four textures per finish where
    there was one.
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
- **No `vertical: "ceiling"` events** (BRIEF §3.2–3.3). Accounts and analytics
  came later (see Accounts and Analytics); ceiling events are told apart by
  `app: "ceiling"`.
  The seams are there; the wiring is not.
- **`InstancedMesh` is not used.** At a few hundred sets it should be.
- Layout presets and the inspiration gallery from the old build are not ported.
- Fin materials are not shared between sets, so N identical sets build N
  material sets. Caching by finish is the obvious win when it starts to matter.
