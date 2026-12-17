// The product screen: five cards, one per product, before the configurator.
//
// Asked for: "when someone logs in, they get a whole new screen first. It will
// have 5 cards which will ask the user to select any product and then they
// will click on that and that product will be selected on the configurator.
// the cards will have a default room view and when u hover over them, they
// will lift up slightly and the pic will change to that of focused view".
//
// Decided with the user:
//   - it comes up RIGHT AFTER SIGNING IN (SignIn opens it), not on a reload;
//   - the LOGO opens it again;
//   - there is NO SKIP — a product is picked. Picking is harmless: it is the
//     Product list's own choice (chooseProduct -> setProduct), and the ceiling
//     is left as it was;
//   - Baffle's card shows its long run (focused-1) of the two close-ups.
//
// Over the configurator rather than instead of it, so the 3D view behind loads
// while somebody chooses and keeps its camera when the logo brings this back.
// The App's keyboard shortcuts stand down while it is up.
//
// THE ACCOUNT BUTTON top right, as in the bar: "landing page should have the
// user icon on the top right too, so that they can access their drafts from
// there". Its Drafts comes back here, not to the ceiling (see openDrafts).
//
// The pictures are web-sized copies of the supplied ones — see
// scripts/build-landing.py. A card whose picture is missing keeps its name and
// its colour, and still works.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useStore } from '../lib/store.js'
import { auth, subscribe as subscribeAuth, authVersion } from '../lib/auth.js'
import { Who } from './TopBar.jsx'
import { PRODUCT_TYPES } from '../lib/catalog.js'
import { assetUrl } from '../lib/assets.js'
import { greetingFor } from '../lib/greeting.js'
import DraftsScreen from './DraftsScreen.jsx'

/** The products with a card: every one offered, in the Product list's order. */
export const LANDING_PRODUCTS = ['baffles', 'tiles', 'clouds', 'fly', 'pebble']
  .filter((id) => PRODUCT_TYPES[id] && !PRODUCT_TYPES[id].comingSoon)

/** A card's picture: the room view, or the product on its own. */
export const landingPicture = (id, kind) => assetUrl(`landing_selectors/web/${id}/${kind}.webp`)

function Card({ type, current, onPick }) {
  // A picture that will not load is hidden rather than shown broken.
  const [gone, setGone] = useState({})
  const hide = (kind) => () => setGone((g) => ({ ...g, [kind]: true }))
  return (
    <button
      type="button"
      data-landing-card={type.id}
      onClick={onPick}
      // LIFTS on hover — and on keyboard focus, so the card that Enter would
      // pick is the one that looks picked.
      // A third of the row less its share of the two 20 px gaps (half and
      // the gap's half on a narrow window, all of it on a phone).
      className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-sm
                 sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]
                 transition-[transform,box-shadow,border-color] duration-300 ease-out
                 hover:-translate-y-2 hover:border-accent/60 hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.35)]
                 focus-visible:-translate-y-2 focus-visible:border-accent focus-visible:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.35)]
                 focus-visible:outline-none"
    >
      {/* The room view, and the product on its own over it, faded in on hover.
          White behind both: the close-ups are cut-outs (and the tile's is on
          white), so they read as photographs in either theme. 16:9, so the
          card is a landscape RECTANGLE, as asked; it was 4:3, which with the
          name under it made a card about as tall as it was wide. The room
          views are 3:2 to 16:9 and are cropped to fill. */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-white">
        {!gone.room && (
          <img
            data-landing-room
            src={landingPicture(type.id, 'room')}
            alt={`${type.label} in a room`}
            onError={hide('room')}
            draggable={false}
            className="absolute inset-0 h-full w-full select-none object-cover transition-[opacity,transform] duration-500 ease-out
                       group-hover:scale-[1.03] group-hover:opacity-0 group-focus-visible:opacity-0"
          />
        )}
        {!gone.focused && (
          <img
            data-landing-focused
            src={landingPicture(type.id, 'focused')}
            alt={`${type.label}, close up`}
            onError={hide('focused')}
            draggable={false}
            className="absolute inset-0 h-full w-full select-none object-contain p-3 opacity-0 transition-opacity duration-500 ease-out
                       group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        )}
        {current && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent shadow-sm">
            Current
          </span>
        )}
      </div>
      <div className="flex items-end justify-between gap-2 px-4 pb-3.5 pt-3">
        <div className="min-w-0">
          <div className="font-display text-[15px] font-semibold text-txt">{type.label}</div>
          <div className="mt-0.5 truncate text-[11px] text-txt-3">{type.hint}</div>
        </div>
        <span aria-hidden="true" className="shrink-0 text-[15px] text-txt-3 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-accent">
          &rarr;
        </span>
      </div>
    </button>
  )
}

export default function ProductLanding() {
  const landing = useStore((s) => s.landing)
  const product = useStore((s) => s.brush.type)
  const chooseProduct = useStore((s) => s.chooseProduct)
  const theme = useStore((s) => s.theme)
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const session = auth()
  // The time the greeting is for — read again every minute while the screen is
  // up, so one left open across noon does not go on saying good morning.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!landing) return undefined
    setNow(new Date())
    const tick = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(tick)
  }, [landing])
  if (!landing) return null
  // The same screen with your drafts for cards, opened from the account menu.
  if (landing === 'drafts') return <DraftsScreen />

  return (
    <div
      data-landing={landing}
      role="dialog"
      aria-modal="true"
      aria-labelledby="landing-title"
      className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-bg"
    >
      <header className="flex h-14 shrink-0 items-center border-b border-line-soft px-4">
        {/* The same lockup as the bar behind: wordmark over the product name. */}
        <div className="flex flex-col justify-center gap-[3px]">
          <img
            src={`${import.meta.env.BASE_URL}brand/wordmark${theme === 'dark' ? '-reversed' : ''}.png`}
            alt="UniVicoustic"
            className="h-[16px] w-auto select-none"
            draggable={false}
          />
          <span className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.15em] text-txt-3">
            Ceiling Configurator
          </span>
        </div>
        {/* Who you are, and your drafts — the bar's own button. */}
        {/* Signed out: Sign in, for saving — the configurator needs no account. */}
        <div data-landing-account className="ml-auto"><Who session={session} /></div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-10">
        {/* A GREETING BY THE TIME OF DAY, in place of "What are you
            designing?" — see lib/greeting.js. */}
        <h1 id="landing-title" data-landing-greeting className="text-center font-display text-[26px] font-semibold text-txt">
          {greetingFor(now)}, where would you like to start from today?
        </h1>
        <p className="mt-1.5 max-w-[520px] text-center text-[13px] text-txt-3">
          Choose a product to start with. You can switch at any time from Add product,
          or come back here from the logo.
        </p>
        {/* THREE BY TWO, asked for as "make the cards 3x2 and rectangular":
            three to a row, so five cards are a row of three and a row of two,
            the two centred under the three. Wrapped rather than a grid, which
            would leave the second row's empty place on its right. Two to a row
            on a narrow window, one on a phone. */}
        <div data-landing-cards className="mt-9 flex w-full max-w-[1180px] flex-wrap justify-center gap-5">
          {LANDING_PRODUCTS.map((id) => (
            <Card
              key={id}
              type={PRODUCT_TYPES[id]}
              // Only when it was opened again from the logo: right after signing
              // in, the brush's product is a default nobody chose.
              current={landing === 'logo' && product === id}
              onPick={() => chooseProduct(id)}
            />
          ))}
        </div>
      </main>
    </div>
  )
}
