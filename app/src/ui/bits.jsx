// Shared UI primitives, so the panels stay readable and consistent.
// No product knowledge lives here — these are presentation only.

import { useState, useRef, useEffect, useLayoutEffect, useId, createContext, useContext } from 'react'
import { createPortal } from 'react-dom'
import { beginGesture, endGesture, pointerGesture } from '../lib/gesture.js'

// ---------------------------------------------------------------------------
// STEPS: one question at a time, each a collapsible section
// ---------------------------------------------------------------------------
//
// Asked for: "make further sections invisible until u select one option from
// current selection, make sections collapsible, collapse a section after
// something is selected on it". Decided with the user:
//   - a SECTION is one question of a product's form (Type, Shape, Thickness,
//     Series, Colour …), for a NEW set — the sidebar's form only. The editors
//     of a placed set, every answer already given, keep their forms as they
//     were: they are not inside <Steps>;
//   - a NUMBER section collapses when you move on — open or answer another —
//     rather than on a click, because typing has no moment of "chosen".
//
// So, inside <Steps>, a Field:
//   - is NOT SHOWN while it is locked: waiting on an answer above it;
//   - is a header — its label and its value, "Shape · Standard" — that opens
//     and closes it;
//   - is OPEN when it is the current question. One at a time: opening one
//     closes the one that was open;
//   - CLOSES after a choice inside it (a button, a swatch, a list option, a
//     picture, a preset), and the next question opens as it appears. Typing a
//     number, or stepping it with − and +, is not a choice: that section
//     closes when another opens.
// Where it starts: the first question still to answer — `frontier`, the label
// the Place note already names ("Shape next") — or, with nothing left to
// answer, every section closed. Started again whenever `resetKey` changes: a
// different product is a different form.
//
// The DOM is the order: the next question after a choice is whichever
// [data-step] follows it once the choice has rendered, so a question that only
// exists after the choice (Structure after a Colour Core colour, a range's face
// after the range) is the one that opens.
export const StepsContext = createContext(null)

/**
 * A form whose Fields are steps — see the note above.
 *
 * `chain` and `cut` are the sidebar's: a choice opens the next question, and
 * nothing shows below the first unanswered one. Without them (Folds, the
 * editor's) a choice only closes its section, and every section shows.
 */
export function Steps({ frontier = null, resetKey = null, chain = true, cut = true, pinnedOpen = true, className = 'space-y-1.5', children }) {
  const box = useRef(null)
  const [active, setActive] = useState(null)
  // NOTHING BELOW AN UNANSWERED QUESTION. Asked for as "there has to be
  // nothing below that section if that section's option is not chosen": the
  // first section without an answer is the cut-off, and everything after it in
  // the form — later questions, the notes printed between them — is hidden by
  // the [data-step-cutoff] rule in index.css. What lies below the form (the
  // panels under it) the sidebar hides itself; see LeftPanel.
  const [cutoff, setCutoff] = useState(null)
  const [, setTick] = useState(0)
  // A choice was made in this section: once the form has re-rendered with it,
  // open the section after it.
  const advance = useRef(null)
  // The section just opened by a choice or its header, to scroll into view
  // once it has rendered open. Asked for as "a new input field opens up below
  // it right, scroll to that field so we dont have to scroll down". Not the
  // section a form starts at: that follows a product switch, up by Product.
  const reveal = useRef(null)
  // THE X × Y, OPEN AS A FORM STARTS — "the x y thing is collapsed by default
  // in all the products, we don't want that" — and then shut like any other
  // section: "the x y also has to collapse automatically like other inputs".
  // So the PINNED section (the X × Y) is open beside the first question while
  // this holds, and it stops holding the moment anything else opens — a
  // header, a choice moving the form on — or its own header folds it. After
  // that it is one of the one-at-a-time sections like the rest.
  // Not in the editor's Folds, where every section starts closed.
  const [startOpen, setStartOpen] = useState(pinnedOpen)
  const steps = () => [...(box.current?.querySelectorAll('[data-step]') ?? [])].map((e) => e.dataset.step)
  // The sections with something in them to answer. A section that only states
  // a fact — a cloud's Thickness, "40 mm" — is passed over when the form moves
  // on: opened, it would be a step with nothing to do. So is the PINNED one
  // (the X × Y): it always holds an answer (1 × 1 to start), so moving on stops
  // at the next real question instead.
  const answerable = (label) => !box.current?.querySelector(`[data-step="${CSS.escape(label)}"][data-step-pinned]`)
    && !!box.current?.querySelector(
      `[data-step="${CSS.escape(label)}"] [data-step-body] :is(button, input, [role="combobox"])`)

  // Where a form starts: its first unanswered question, else all closed.
  useLayoutEffect(() => {
    const list = steps()
    setStartOpen(pinnedOpen)
    if (!frontier) setActive(null)
    else if (list.includes(frontier)) setActive(frontier)
    // a question still to answer under a label of its own: the last one shown
    // is the furthest the form has got
    else setActive(list.at(-1) ?? null)
  }, [resetKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // After every render: where the cut-off is now.
  useLayoutEffect(() => {
    const first = cut ? box.current?.querySelector('[data-step][data-step-answered="false"]')?.dataset.step ?? null : null
    if (first !== cutoff) setCutoff(first)
  })

  // After every render: carry out a pending advance.
  useLayoutEffect(() => {
    if (advance.current == null) return
    const from = advance.current
    advance.current = null
    const list = steps()
    const i = list.indexOf(from)
    // Without `chain`, a choice closes its own section and opens nothing.
    const next = chain && i >= 0 ? list.slice(i + 1).find(answerable) ?? null : null
    reveal.current = next
    setActive(next)
    // the form moved on: the X × Y shuts, as every section behind it does
    setStartOpen(false)
  })

  // After every render: once the section opened is open, bring all of it into
  // the sidebar's view. 'nearest' scrolls only as far as it must, and not at
  // all when it is already in view.
  useLayoutEffect(() => {
    if (reveal.current == null || reveal.current !== active) return
    reveal.current = null
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current?.querySelector(`[data-step="${CSS.escape(active)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  })

  const api = {
    cutoff,
    isOpen: (label, pinned = false) => active === label || (pinned && startOpen),
    toggle: (label, pinned = false) => {
      const open = active === label || (pinned && startOpen)
      // opening any section shuts the X × Y; so does folding the X × Y itself
      if (!open || pinned) setStartOpen(false)
      reveal.current = open ? null : label
      setActive((a) => (open ? (a === label ? null : a) : label))
    },
    open: (label) => { setStartOpen(false); setActive(label) },
    // shut this one, opening nothing: the X × Y once focus has left it
    close: (label) => { setStartOpen(false); setActive((a) => (a === label ? null : a)) },
    chose: (label) => { advance.current = label; setTick((t) => t + 1) },
  }
  return (
    <StepsContext.Provider value={api}>
      <div ref={box} data-steps className={className}>{children}</div>
    </StepsContext.Provider>
  )
}

/**
 * THE EDITOR'S FIELDS, FOLDED — "collapse the fields in edit modal by default
 * for better UI". The sidebar's sections (Steps), every one closed as the
 * editor opens: a header with its value, "Thickness · 25 mm", that opens it.
 * One open at a time; a choice inside closes it again and opens nothing — a
 * placed set has answered every question, so there is no next one to walk to
 * — and every section shows. The X × Y, which the sidebar keeps open as a form
 * starts, starts closed here like the rest. Started closed again for each set
 * (`resetKey`).
 */
export function Folds({ resetKey = null, children }) {
  return <Steps resetKey={resetKey} chain={false} cut={false} pinnedOpen={false} className="">{children}</Steps>
}

/** Was this click a CHOICE — a button, a swatch, an option — and not an opener? */
function isChoice(e) {
  const t = e.target?.closest?.('button, [role="option"]')
  if (!t) return false
  if (t.getAttribute('role') === 'combobox') return false
  // An ⓘ only shows something; it chooses nothing, so its section stays open.
  if (t.hasAttribute('data-info-button')) return false
  if (t.disabled || t.getAttribute('aria-disabled') === 'true') return false
  return true
}

/** A Field inside <Steps>: a header, and its control when open. */
function StepField({ label, hint, summary, help, locked, pinned, children, steps }) {
  // A press inside the section, for the X × Y's leaving — see onLeave. Before
  // the return below: a hook runs on every render or none.
  const pressed = useRef(false)
  const pressedEnd = useRef(null)
  const entering = useRef(false)
  // Not shown until the answers above it exist.
  if (locked) return null
  // PINNED: the X × Y — open as the form starts, then one section among the
  // rest; see `startOpen` in Steps.
  const open = steps.isOpen(label, pinned)
  // What the closed header says: the field's own `summary` where it gives one
  // (null meaning nothing chosen yet), else its hint — which for most fields
  // already IS the value. Nothing chosen reads "Choose…".
  const value = summary !== undefined ? summary : hint
  const unanswered = value == null || value === '—'
  const onBody = (e) => {
    if (!isChoice(e)) return
    // A NUMBER is not chosen by a click: the steppers' − and + set it a step at
    // a time, like typing does, and its section closes when another opens. A
    // preset beside the number box — Baffle spacing's 50 / 100 / 150 / 200 —
    // IS a choice, and closes it.
    const b = e.target.closest('button')
    if (b && /^(Increase|Decrease)$/.test(b.getAttribute('aria-label') ?? '')) return
    steps.chose(label)
  }
  // THE X × Y SHUTS AS SOON AS IT IS SET: "The XY quantity option has to
  // collapse immediately after selection". It is a table picker in a modal
  // now (ui/TablePicker): its button only opens the modal (it stops its own
  // click, so isChoice never sees it), and a count picked in the modal calls
  // steps.chose itself, which shuts this and opens the next question — nothing
  // needed here. Where a pinned section's count
  // is TYPED, there is no click to take as the choice — instead:
  //   - ENTER in Y, the last box, is the choice: the count is set (the box
  //     commits it first), the section shuts and the next question opens, as
  //     a click on an option does. Enter in X sets X and leaves it open for
  //     Y — not moving the cursor there, which a click into Y would then
  //     undo, unselecting its number so a typed digit is added to it;
  //   - FOCUS LEAVING the section — a click on the ceiling, anywhere else in
  //     the sidebar, or Tab past the last box — shuts it, opening nothing.
  //     From X to Y it stays open: both are typed before it goes.
  // A press anywhere in the section (its own header, Fill) is not leaving it:
  // Safari does not focus a button it clicks, so the blur says nowhere, and
  // shutting then would hide the button under the click.
  // The box blurs itself on Enter (Stepper), between these two: that blur is
  // not leaving.
  const onKeysFirst = pinned ? (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') entering.current = true
  } : undefined
  const onKeys = pinned ? (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return
    entering.current = false
    const boxes = [...e.currentTarget.querySelectorAll('input')]
    if (e.target === boxes.at(-1)) steps.chose(label)
  } : undefined
  const onLeave = pinned ? (e) => {
    if (pressed.current || entering.current) return
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return
    steps.close(label)
  } : undefined
  return (
    <div
      data-step={label}
      // held until the press is a click — a mouse's blur comes as it goes down,
      // a finger's as it lifts, both before the click — or, a press that never
      // becomes one (dragged off), a moment later
      onPointerDownCapture={pinned ? () => { pressed.current = true; clearTimeout(pressedEnd.current); pressedEnd.current = setTimeout(() => { pressed.current = false }, 1500) } : undefined}
      onClickCapture={pinned ? () => { clearTimeout(pressedEnd.current); pressedEnd.current = setTimeout(() => { pressed.current = false }, 0) } : undefined}
      data-step-open={open ? 'true' : 'false'}
      data-step-pinned={pinned ? '' : undefined}
      data-step-answered={unanswered ? 'false' : 'true'}
      data-step-cutoff={steps.cutoff === label ? '' : undefined}
      className="scroll-my-3 rounded-lg border border-line-soft"
    >
      <button
        type="button"
        data-step-header
        aria-expanded={open}
        title={help || undefined}
        onClick={() => steps.toggle(label, pinned)}
        className={`flex w-full items-baseline justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-fill ${
          open ? 'bg-fill/60' : ''}`}
      >
        <span className="text-[11px] font-medium text-txt-2">{label}</span>
        <span className="flex min-w-0 items-baseline gap-1.5">
          {!open && (unanswered
            ? <span data-step-choose className="text-[11px] font-medium text-accent">Choose…</span>
            : <span data-step-value className="truncate text-[11px] tabular-nums text-txt">{value}</span>)}
          <span aria-hidden="true" className={`shrink-0 text-[9px] text-txt-3 transition-transform ${open ? 'rotate-180' : ''}`}>&#9660;</span>
        </span>
      </button>
      {/* Kept mounted when closed, so what a control holds of its own — a style
          picked before its colour — survives closing it. */}
      <div data-step-body hidden={!open} onClick={onBody} onKeyDownCapture={onKeysFirst} onKeyDown={onKeys} onBlur={onLeave} className="px-2.5 pb-2.5 pt-1">
        {open && hint && <div className="mb-1.5 text-right text-[11px] tabular-nums text-txt-3">{hint}</div>}
        {children}
      </div>
    </div>
  )
}

/** The edit pencil: on the hover chip over a set, and on the panel's Edit button. */
export function PencilIcon({ className = '' }) {
  return (
    <svg
      viewBox="0 0 16 16" className={className} aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
    >
      <path d="M11.3 2.2a1.7 1.7 0 0 1 2.5 2.5L5.4 13.1l-3.3.8.8-3.3z" />
      <path d="M10 3.6l2.4 2.4" />
    </svg>
  )
}

/** Undo's arrow, curling back; `redo` turns it to curl forward. */
export function UndoIcon({ redo = false, className = '' }) {
  return (
    <svg
      viewBox="0 0 16 16" className={className} aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      style={redo ? { transform: 'scaleX(-1)' } : undefined}
    >
      <path d="M5.5 3.5 2.5 6.5l3 3" />
      <path d="M2.5 6.5h7a3.5 3.5 0 0 1 0 7H7" />
    </svg>
  )
}

// `dense` trims the panel's own padding, for the sticky Tool panel, which is on
// screen all the time and was asked to take less of it. `tour` names it for the
// walkthrough, which lights it (lib/walkthrough).
export function Panel({ title, right, children, className = '', dense = false, tour }) {
  return (
    <section className={`border-b border-line-soft ${className}`} data-tour={tour}>
      {title && (
        <header className={`flex items-center justify-between px-4 ${dense ? 'pt-3 pb-1.5' : 'pt-4 pb-2'}`}>
          <h2 className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-txt-3">
            {title}
          </h2>
          {right}
        </header>
      )}
      <div className={dense ? 'px-4 pb-3' : 'px-4 pb-4'}>{children}</div>
    </section>
  )
}

export function Button({ active, variant = 'ghost', className = '', ...p }) {
  // Corners belong to the variant, not the base: `highlight` is square, and a
  // `rounded-none` bolted on through className would lose to the base rule —
  // both are border-radius at the same specificity, and Tailwind emits
  // rounded-none first.
  // `shrink-0`: in a flex toolbar the default is for items to shrink until
  // their labels wrap, so a crowded bar turns every two-word button into two
  // lines. Refusing to shrink keeps each one at its natural width and lets the
  // bar overflow — which scrolls — instead of silently reflowing the labels.
  //
  // Deliberately NOT whitespace-nowrap, which is the blunt way to do the same
  // thing and breaks every button whose content is a block of text rather than
  // a label: the layout presets are a title over a description, and nowrap sent
  // those descriptions off the side of the panel.
  const base =
    'inline-flex shrink-0 items-center justify-center gap-1.5 text-[12px] ' +
    'font-medium transition-colors disabled:opacity-35 disabled:cursor-not-allowed select-none'
  const styles = {
    ghost: 'rounded-md ' + (active
      ? 'bg-accent text-on-accent'
      : 'bg-fill text-txt hover:bg-fill-2 hover:text-txt'),
    solid: 'rounded-md bg-accent hover:bg-accent-600 text-on-accent',
    outline: 'rounded-md border border-line text-txt-2 hover:bg-fill hover:text-txt',
    danger: 'rounded-md bg-danger/15 text-danger hover:bg-danger/25',
    // the one call to action in a panel of grey controls — square, so it does
    // not read as just another pill
    highlight: 'bg-amber-400 text-ink-900 hover:bg-amber-300 font-semibold',
  }
  return <button type="button" className={`${base} ${styles[variant]} ${className}`} {...p} />
}

/**
 * A run of controls locked as ONE thing.
 *
 * Some answers are not a single Field. A cloud's finish is a family, a colour
 * grid and sometimes a weave, and those components bring their own Fields along
 * — so the block is made inert as a unit rather than each one gated.
 *
 * IT HAS TO BE ABLE TO SPEAK. `locked` is the label of the answer it waits on
 * when this is the topmost locked thing on the panel, and `true` when something
 * above it is already explaining. A block that could only ever be silent left a
 * greyed-out run of pickers with no line anywhere saying what they were waiting
 * for — a form that looks broken rather than one that is guiding you. Found by
 * walking the panel and counting the explanations: exactly one, and on the
 * topmost locked thing.
 */
export function LockedBlock({ locked = null, className = 'space-y-3', children }) {
  // Inside <Steps> a locked block is not shown at all, like a locked Field.
  const steps = useContext(StepsContext)
  if (steps && locked) return null
  return (
    <>
      {typeof locked === 'string' && (
        <div className="text-[11px] text-txt-3">Choose {locked.toLowerCase()} first</div>
      )}
      <div
        inert={locked ? true : undefined}
        className={locked ? `pointer-events-none opacity-40 ${className}` : className}
      >
        {children}
      </div>
    </>
  )
}

// COLOUR SWATCHES, FIVE TO A ROW. Asked for as "making color thumbs larger in
// size, only 5 could come up in one row". They were fixed 24 or 28 px squares
// wrapping as many to a line as fitted — nine or ten in the sidebar. Now a
// five-column grid, each swatch a square filling its column: about 47 px in
// the 320 px sidebar, and five to a row in a narrower panel too. The 8 px gap
// leaves room for the chosen swatch's ring and its 2 px offset.
export const SWATCHES = 'grid grid-cols-5 gap-2'
// `swatch-zoom`: zoomed in on hover — "when we hover over colors or prints a
// zoomed in pop on hover should appear on it". See SwatchZoom; the class is
// its marker, styling nothing.
export const SWATCH = 'swatch-zoom aspect-square w-full rounded-md ring-offset-2 ring-offset-surface transition'

// AND THE WIDE ONES, three to a row at 2:1 — a 1200 x 600 tile's face, a
// printed 2:1 panel, an ombre's fade. Then: "there are remaining thumbs where
// they are still small, we have make all of them larger". They were 74 x 36 or
// 40 x 24 px; a third of the row at 2:1 is about 83 x 42 in the sidebar, the
// height of a square swatch, so the two kinds sit at one scale.
export const WIDE_SWATCHES = 'grid grid-cols-3 gap-2'
export const WIDE_SWATCH = 'swatch-zoom aspect-[2/1] w-full rounded-md ring-offset-2 ring-offset-surface transition'

/**
 * A labelled control, optionally LOCKED until an earlier answer exists.
 *
 * `locked` is the LABEL of the answer being waited for, or null when the field
 * is free — see lib/gate.js. A label rather than a boolean so the field can say
 * what it wants, which is the difference between a form that is guiding you and
 * one that looks broken.
 *
 * Locked means dimmed AND `inert`: pointer-events alone would still leave the
 * control in the tab order, so a keyboard could fill in a field the mouse
 * cannot reach. inert takes it out of the tab order, out of the accessibility
 * tree and out of reach of a click, in one attribute.
 *
 * The hint is replaced rather than joined. A locked field has nothing useful to
 * say about its own value yet, and "mm" beside "Choose a shape first" is noise.
 */
export function Field({ label, hint, help, locked = null, summary, pinned = false, children }) {
  // Inside <Steps> — the sidebar's form for a new set — it is a step instead.
  // `summary` is what its closed header says, and is only read there; so is
  // `pinned`, a step that stays open (see StepField).
  const steps = useContext(StepsContext)
  if (steps) return <StepField label={label} hint={hint} summary={summary} help={help} locked={locked} pinned={pinned} steps={steps}>{children}</StepField>
  return (
    <label
      className="block"
      title={help || undefined}
      /* THE LABEL HAS TO REFUSE THE CLICK ITSELF.
         inert and pointer-events:none are both on the box below, and both work
         — but a <button> is a LABELABLE element, so a click landing on this
         <label> is forwarded to the nested control as the label's DEFAULT
         ACTION. It never travels through the inert box, so neither guard sees
         it. Measured: elementFromPoint at a locked dropdown's centre returns
         this label, and a real mouse click opened the list with inert and
         pointer-events both confirmed active. A synthetic .click() on the
         button was blocked, which is how it hid — the bug only appears under a
         click that does hit-testing. */
      onClick={locked ? (e) => e.preventDefault() : undefined}
    >
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className={`text-[11px] font-medium ${locked ? 'text-txt-3' : 'text-txt-2'} ${help ? 'cursor-help underline decoration-dotted underline-offset-2' : ''}`}>
          {label}
        </span>
        {/* A STRING says what it is waiting for; `true` just dims. Only the
            first locked field in a panel carries the message — five fields all
            saying "Choose shape first" is noise, and the one at the top of the
            staircase is the one being read. */}
        {locked
          ? (typeof locked === 'string'
              ? <span className="shrink-0 text-[11px] text-txt-3">Choose {locked.toLowerCase()} first</span>
              : null)
          : hint && <span className="shrink-0 text-[11px] tabular-nums text-txt-3">{hint}</span>}
      </div>
      <div inert={locked ? true : undefined} className={locked ? 'pointer-events-none opacity-40' : ''}>
        {children}
      </div>
    </label>
  )
}

/**
 * A caption for one control inside a Field, where the Field holds more than one.
 *
 * NOT A <label>. Field is already a <label>, and labels do not nest — a nested
 * one is invalid, and it would also give the inner control a second labelable
 * ancestor, which is the exact mechanism that forwarded clicks into locked
 * fields. A span says what it says and forwards nothing.
 */
export function SubLabel({ children, className = '' }) {
  return (
    <span className={`mb-1 block text-[10px] font-medium uppercase tracking-wide text-txt-3 ${className}`}>
      {children}
    </span>
  )
}

/**
 * An axis, drawn: a double-headed arrow across for X, down for Y — and the
 * letter beside it, so the icon is never the only thing saying which is which.
 */
export function AxisIcon({ axis }) {
  const down = axis === 'y'
  return (
    <span className="inline-flex items-center gap-0.5" data-axis={axis}>
      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor"
        strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        style={down ? { transform: 'rotate(90deg)' } : undefined}>
        <path d="M1.5 6h9M3.5 4 1.5 6l2 2M8.5 4l2 2-2 2" />
      </svg>
      <span>{down ? 'Y' : 'X'}</span>
    </span>
  )
}

/** A row of mutually exclusive options. `cols` keeps long lists from wrapping oddly. */
/**
 * Choices as DROPDOWNS, where this says so: the editor's — "like in the left
 * side panel, make the edit modal's input sections dropdowns too … if there
 * are multiple options to choose, just use dropdown". The same fields draw
 * their option buttons as one Select inside the editor, and as buttons
 * everywhere else, the sidebar as it was. Colour and fabric swatches stay
 * swatches: they are judged by eye. See EditModal.
 */
export const DropdownChoices = createContext(false)

/**
 * `custom`: what the dropdown says when the value is none of the options — a
 * number typed in the box beside a field's presets. Buttons just light none.
 */
export function Choice({ options, value, onChange, cols = 3, custom = null }) {
  const dropdown = useContext(DropdownChoices)
  if (dropdown) {
    return (
      <Select
        value={value ?? ''}
        options={[
          // Named on the button when nothing — or nothing listed — is chosen.
          { value: '', label: value == null ? 'Choose…' : custom ?? String(value), disabled: true },
          ...options.map((o) => ({
            value: o.value,
            label: o.label,
            disabled: !!o.disabled,
            // a greyed option says why, as its button's tooltip did
            note: o.disabled ? o.note ?? o.help ?? undefined : o.note,
          })),
        ]}
        onChange={onChange}
      />
    )
  }
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <Button
          key={String(o.value)}
          active={value === o.value}
          disabled={!!o.disabled}
          onClick={() => onChange(o.value)}
          className="h-7 px-0"
          title={o.help || undefined}
        >
          {o.label}
        </Button>
      ))}
    </div>
  )
}

/**
 * A number you can step or type.
 *
 * This replaced the sliders in the parameter panels. A slider is a good way to
 * sweep a value and a poor way to set one, and every number in these forms is a
 * product dimension somebody already knows: 1800 mm, 13 fins, 155 mm. Dragging
 * to land on those is work, and on a 100–30000 range it is barely possible.
 *
 * While the field has focus it holds the typed text rather than the committed
 * number, so a half-typed "1" on the way to "1800" is not clamped to the
 * minimum under the cursor. Enter and blur commit; Escape and anything
 * unparseable put the real value back.
 *
 * `unit` is a suffix only — the caller does any conversion, so a drop stored in
 * metres is passed and returned here in millimetres and never renders as
 * "0.45" beside a label that says mm.
 *
 * `prefix` names the field IN FRONT of the number, for an axis: "X 2". A
 * suffix would put it after — "2 x" — which reads as two times. `ariaLabel`
 * is the input's own name, because one Field label over two steppers names
 * neither of them.
 *
 * `arrows={false}` leaves the − and + off: a box you type into and nothing
 * else, for a count that is quicker typed than stepped. The arrow keys still
 * nudge it.
 */
export function Stepper({
  value, onChange, min = -Infinity, max = Infinity, step = 1,
  unit, decimals = 0, disabled = false,
  // where an unset field lands on its first nudge; the minimum unless told
  startAt,
  prefix, ariaLabel, arrows = true,
}) {
  const [draft, setDraft] = useState(null)
  // Set by Escape, read by the blur it causes. The blur fires BEFORE React has
  // re-rendered the cleared draft, so the input still holds what was typed —
  // and without this, Escape committed it, the opposite of what it is for.
  const cancelled = useRef(false)

  const clamp = (v) => Math.min(max, Math.max(min, v))
  // Round to the shown precision rather than snapping to multiples of the step.
  // Snapping looks tidy and is wrong: a 14.0 m width with a 0.3 m step is not
  // on that grid, so + would take it to 14.4 and - to 13.8, and the number it
  // started on would be unreachable. Stepping moves BY the step from wherever
  // you are; rounding here only keeps the stored value and the displayed one
  // from disagreeing in the sixth decimal.
  const tidy = (v) => +v.toFixed(decimals)
  const shown = (v) => (Number.isFinite(v) ? v.toFixed(decimals) : '')

  const commit = (text) => {
    setDraft(null)
    const n = parseFloat(text)
    if (Number.isNaN(n)) return // Escape-like: the real value is re-rendered
    const next = clamp(tidy(n))
    if (next !== value) onChange(next)
  }

  const bump = (dir) => {
    setDraft(null)
    // An UNSET field shows blank and has no number to step from. The first
    // press commits the starting point rather than adding to nothing — without
    // this, null + step is NaN and the field would commit that.
    if (!Number.isFinite(value)) { onChange(clamp(tidy(startAt ?? min))); return }
    const next = clamp(tidy(value + dir * step))
    if (next !== value) onChange(next)
  }

  const arrow =
    'flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-fill text-[14px] ' +
    'leading-none text-txt-2 transition-colors hover:bg-fill-2 hover:text-txt ' +
    'disabled:opacity-30 disabled:hover:bg-fill disabled:hover:text-txt-2'

  return (
    <div className="flex items-center gap-1.5">
      {arrows && <button
        type="button" className={arrow} aria-label="Decrease"
        /* the arrows are not tab stops: tabbing through a form should land on
           the value you type into, not on two buttons either side of it */
        tabIndex={-1}
        disabled={disabled || value <= min}
        onClick={() => bump(-1)}
      >
        −
      </button>}

      <div className="flex h-7 min-w-0 flex-1 items-center rounded-md border border-line bg-surface-2 px-2 focus-within:border-accent/60">
        {prefix && (
          <span aria-hidden="true" className="mr-1 shrink-0 text-[11px] font-semibold text-txt-3">{prefix}</span>
        )}
        <input
          type="text"
          inputMode="decimal"
          aria-label={ariaLabel}
          disabled={disabled}
          value={draft ?? shown(value)}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            // focus gone mid-hold: the key-up will land somewhere else
            endGesture()
            if (cancelled.current) { cancelled.current = false; return }
            commit(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit(e.currentTarget.value); e.currentTarget.blur() }
            else if (e.key === 'Escape') { e.preventDefault(); cancelled.current = true; setDraft(null); e.currentTarget.blur() }
            // HELD, the arrows repeat: one gesture, one undo step for the
            // lot — see lib/gesture.js. Each separate press is still its own.
            else if (e.key === 'ArrowUp') { e.preventDefault(); beginGesture(); bump(1) }
            else if (e.key === 'ArrowDown') { e.preventDefault(); beginGesture(); bump(-1) }
          }}
          onKeyUp={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') endGesture() }}
          className="w-full min-w-0 bg-transparent text-center text-[12px] tabular-nums text-txt outline-none"
        />
        {unit && <span className="ml-1 shrink-0 text-[11px] text-txt-3">{unit}</span>}
      </div>

      {arrows && <button
        type="button" className={arrow} aria-label="Increase" tabIndex={-1}
        disabled={disabled || value >= max}
        onClick={() => bump(1)}
      >
        +
      </button>}
    </div>
  )
}

/**
 * A slider over a Stepper: sweep it, or type the number.
 *
 * Two controls over one value because they are good at different things. A
 * slider finds "about there" in one gesture and cannot be precise across a
 * range this wide — 50 to 2000 mm is two millimetres a pixel — and a typed box
 * is exact but makes you know the number before you start. Having both means
 * neither has to be the only way in.
 *
 * The Stepper underneath already accepts typed entry and nudges by the step, so
 * this adds the sweep and nothing else.
 */
export function SliderStepper({
  value, onChange, min, max, step = 1, unit, decimals = 0, startAt,
}) {
  const safe = Number.isFinite(value) ? value : (startAt ?? min)
  return (
    <div className="space-y-1.5">
      <Slider min={min} max={max} step={step} value={safe} onChange={onChange} />
      <Stepper
        value={value} onChange={onChange}
        min={min} max={max} step={step}
        unit={unit} decimals={decimals} startAt={startAt}
      />
    </div>
  )
}

/**
 * Suspension height's control: a SLIDER over the box, everywhere. First in the
 * editor only — "in the edit mode, can u add a slider for suspension height" —
 * with the sidebar keeping the box; then "make the suspension on the sidebar a
 * slider", so the sidebar has it too. Sweeping a height and watching the set
 * (or the product view's ruler) rise and fall is the quick way to judge it;
 * the box under the slider still takes an exact number.
 *
 * The Pebble's, the Fly's and a baffle set's. The cloud's height was a
 * SliderStepper everywhere before any of this and still is.
 */
export function HeightStepper(props) {
  return <SliderStepper {...props} />
}

/**
 * Kept for the fabric tile size, where sweeping against a live preview is the point.
 *
 * ONE DRAG, ONE UNDO STEP: it changes the value for every pixel it moves, and
 * on a placed set each change was its own step — 61 for one drag. The drag,
 * and an arrow key held on it, are each one gesture; see lib/gesture.js.
 */
export function Slider({ min, max, step, value, onChange }) {
  return (
    <input
      type="range"
      min={min} max={max} step={step} value={value}
      onChange={(e) => onChange(+e.target.value)}
      {...pointerGesture()}
      onKeyDown={() => beginGesture()}
      onKeyUp={() => endGesture()}
      onBlur={() => endGesture()}
      className="w-full accent-accent"
    />
  )
}

/**
 * A dropdown, built rather than borrowed.
 *
 * WHY NOT A <select>. A native select's popup is drawn by the operating system,
 * not by the page: its width, corners, background and spacing cannot be styled
 * at all. So the closed control looked like the rest of the app and the open
 * list looked like Windows — different width, square corners, system blue.
 * There is no CSS that fixes that. Chrome 135+ can opt in with
 * `appearance: base-select`, but Firefox and Safari cannot, and a fix that only
 * lands for some people is a fix that has to be explained forever.
 *
 * WHAT IT COSTS. Everything the native element did for free has to be done
 * here: arrow keys, Home and End, type-ahead, Enter and Escape, focus that
 * comes back to the button, closing on an outside click, skipping disabled
 * rows, and the ARIA that tells a screen reader any of this is happening. That
 * list is the honest price of the look, and it is written out below so nobody
 * has to wonder whether a case was considered or missed.
 *
 * ATTACHED, NOT FLOATING. While open the button's bottom corners square off,
 * the list's top corners square off, the list takes the button's exact width,
 * and it is pulled up a pixel so the two borders land on each other instead of
 * stacking into a double line. One shape.
 *
 * IT IS PORTALLED, AND THAT IS NOT OPTIONAL. Both side panels are
 * `overflow-y-auto`, so a list positioned inside one would be clipped by the
 * scroll container the moment it was longer than the space left below the
 * button. So it renders into document.body at fixed coordinates taken from the
 * button, and follows it on scroll and resize.
 *
 * The value handed to onChange is the OPTION'S OWN VALUE, not a string — the
 * bargain `Choice` made and a native select could not. A size stays the number
 * 1200 rather than arriving as "1200" and failing a strict lookup.
 *
 * An option with an empty value is a PLACEHOLDER: it names the unanswered state
 * on the button and is not offered as a row, because "Choose a shape…" is not
 * a shape. An option may carry `group` to print a heading above it, which is
 * what <optgroup> used to do for the room list.
 */
export function Select({ options, value, onChange, onHighlight, className = '' }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [box, setBox] = useState(null)
  const btn = useRef(null)
  const list = useRef(null)
  const typed = useRef({ text: '', at: 0 })
  const id = useId()
  // Held in a ref so the effect below can depend on the HIGHLIGHT MOVING rather
  // than on the callback's identity — an inline arrow is a new function every
  // render, and depending on it would fire the effect every render instead of
  // when something changed.
  const highlight = useRef(onHighlight)
  highlight.current = onHighlight

  const rows = options.filter((o) => o.value !== '')
  const placeholder = options.find((o) => o.value === '')
  const chosen = options.find((o) => o.value === value)
  const label = chosen?.label ?? placeholder?.label ?? ''
  const pickable = rows.reduce((a, o, i) => (o.disabled ? a : [...a, i]), [])

  /** Where the list goes: the button's own box, flipped up if it will not fit. */
  const place = () => {
    const b = btn.current?.getBoundingClientRect()
    if (!b) return
    const wanted = Math.min(rows.length * 30 + 8, 260)
    const below = window.innerHeight - b.bottom
    const up = below < wanted && b.top > below
    setBox({
      left: b.left, width: b.width, up,
      // A pixel of overlap, so the button's bottom border and the list's top
      // border are the same line rather than two touching ones.
      top: up ? null : b.bottom - 1,
      bottom: up ? window.innerHeight - b.top - 1 : null,
    })
  }

  useLayoutEffect(() => { if (open) place() }, [open, rows.length])

  useEffect(() => {
    if (!open) return undefined
    // Capture, so it also hears the side panels scrolling — they are the
    // reason the list is portalled in the first place.
    const follow = () => place()
    const away = (e) => {
      if (btn.current?.contains(e.target) || list.current?.contains(e.target)) return
      setOpen(false)
    }
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    document.addEventListener('pointerdown', away, true)
    return () => {
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
      document.removeEventListener('pointerdown', away, true)
    }
  })

  // Keep the highlighted row on screen when the arrows walk past the edge.
  useEffect(() => {
    if (!open) return
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  /**
   * Tell the caller which row is under the cursor, and null when the list
   * shuts.
   *
   * Optional, and only one caller wants it: the preset panel shows the
   * highlighted layout's description under the control, so it can be read
   * BEFORE committing to a layout that replaces the whole ceiling. Reported
   * from here rather than guessed at from hover handlers outside, because the
   * keyboard moves this highlight too and a hint that only followed the mouse
   * would be missing exactly when it was most needed.
   */
  useEffect(() => {
    highlight.current?.(open && active >= 0 ? rows[active]?.value ?? null : null)
  }, [open, active])

  const commit = (i) => {
    const o = rows[i]
    if (!o || o.disabled) return
    onChange(o.value)
    setOpen(false)
    btn.current?.focus()
  }

  const step = (dir) => {
    if (!pickable.length) return
    const at = pickable.indexOf(active)
    const next = at < 0
      ? (dir > 0 ? pickable[0] : pickable[pickable.length - 1])
      : pickable[(at + dir + pickable.length) % pickable.length]
    setActive(next)
  }

  const show = () => {
    const at = rows.findIndex((o) => o.value === value)
    setActive(at >= 0 && !rows[at].disabled ? at : (pickable[0] ?? -1))
    setOpen(true)
  }

  const onKey = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() }
      return
    }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btn.current?.focus(); return }
    if (e.key === 'Tab') { setOpen(false); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); return step(1) }
    if (e.key === 'ArrowUp') { e.preventDefault(); return step(-1) }
    if (e.key === 'Home') { e.preventDefault(); return setActive(pickable[0] ?? -1) }
    if (e.key === 'End') { e.preventDefault(); return setActive(pickable[pickable.length - 1] ?? -1) }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return commit(active) }
    // Type-ahead, the one native behaviour people use without noticing. The
    // run resets after three quarters of a second, so "s" then later "q" is two
    // searches rather than a search for "sq".
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now()
      typed.current.text = now - typed.current.at > 750 ? e.key : typed.current.text + e.key
      typed.current.at = now
      const want = typed.current.text.toLowerCase()
      const hit = pickable.find((i) => String(rows[i].label).toLowerCase().startsWith(want))
      if (hit !== undefined) setActive(hit)
    }
  }

  const square = open ? (box?.up ? 'rounded-t-none' : 'rounded-b-none') : ''

  return (
    <>
      <button
        ref={btn}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border
                    bg-surface-2 px-3 py-2 text-left text-[12px] text-txt outline-none transition-colors
                    ${open ? 'border-accent/60' : 'border-line hover:border-line-strong focus:border-accent/60'}
                    ${square} ${className}`}
      >
        <span className={`truncate ${chosen ? '' : 'text-txt-3'}`}>{label}</span>
        <span className={`shrink-0 text-[9px] leading-none text-txt-3 transition-transform
                          ${open ? 'rotate-180' : ''}`}>&#9660;</span>
      </button>

      {open && box && createPortal(
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          style={{
            position: 'fixed', left: box.left, width: box.width,
            ...(box.up ? { bottom: box.bottom } : { top: box.top }),
          }}
          className={`z-50 max-h-[260px] overflow-y-auto border border-accent/60 bg-surface-2 py-1
                      shadow-[0_12px_28px_-8px_rgba(0,0,0,0.75)]
                      ${box.up ? 'rounded-t-lg rounded-b-none' : 'rounded-b-lg rounded-t-none'}`}
        >
          {rows.map((o, i) => (
            <div key={String(o.value)}>
              {/* A heading when the group changes. What <optgroup> did, and the
                  reason the room list could move off the native element. */}
              {o.group && o.group !== rows[i - 1]?.group && (
                <div className="px-3 pb-0.5 pt-1.5 text-[10px] font-medium uppercase
                                tracking-wider text-txt-3">{o.group}</div>
              )}
              <div
                id={`${id}-o${i}`}
                role="option"
                aria-selected={o.value === value}
                aria-disabled={!!o.disabled || undefined}
                data-active={active === i}
                // The list is exactly as wide as the button, which is the whole
                // point, so a long label truncates -- "Statement Solution
                // (Horizon) - coming soon" does. The full text on hover costs
                // nothing and means the ellipsis never hides something needed.
                title={o.note ? `${o.label} — ${o.note}` : String(o.label)}
                onPointerEnter={() => !o.disabled && setActive(i)}
                onClick={() => commit(i)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-[12px]
                  ${o.disabled
                    ? 'cursor-not-allowed text-txt-3'
                    : active === i ? 'bg-fill-2 text-txt' : 'text-txt'}`}
              >
                <span className="truncate">{o.label}</span>
                {/* Why a row cannot be picked — "600 × 600 only" — said on the
                    row itself rather than left for somebody to guess. */}
                {o.note && <span data-option-note className="shrink-0 text-[10px] text-txt-3">{o.note}</span>}
                {o.value === value && <span className="shrink-0 text-[10px] text-accent">&#10003;</span>}
              </div>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}

export function Stat({ label, value, unit }) {
  return (
    <div className="rounded-lg bg-fill px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-[0.1em] text-txt-3">{label}</div>
      <div className="mt-0.5 font-display text-[17px] font-bold tabular-nums text-txt">
        {value}
        {unit && <span className="ml-1 text-[11px] font-medium text-txt-3">{unit}</span>}
      </div>
    </div>
  )
}

export function Empty({ children }) {
  return (
    <p className="rounded-lg border border-dashed border-line px-3 py-5 text-center text-[12px] leading-relaxed text-txt-3">
      {children}
    </p>
  )
}

// `small` is for a note that sits in the always-visible Tool panel and can run
// to a list: 10 px, set close.
/**
 * An ⓘ that opens a short explanation under its row, and closes it again.
 *
 * Asked for as "add info button in X Y section". The section's label already
 * carried the same words as a tooltip, which shows only to a mouse resting on
 * it — not on a tablet, and not to anyone who does not think to hover. This is
 * pressed, works by touch and keyboard, and stays open while it is read.
 *
 * `lines` are the explanation, one short sentence each. Used in every
 * product's X × Y (XYField, and the tiles' own in TileFields).
 */
export function InfoToggle({ label, lines, top = false, children }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      {/* `top`: beside something tall (the X × Y's table picker), the ⓘ sits
          by its first line, not halfway down it */}
      <div className={`flex ${top ? 'items-start' : 'items-center'} gap-1.5`}>
        <div className="min-w-0 flex-1">{children}</div>
        <button
          type="button"
          data-info-button
          aria-label={label}
          title={label}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold italic leading-none transition-colors ${
            open ? 'border-accent bg-accent text-on-accent' : 'border-line text-txt-2 hover:bg-fill hover:text-txt'}`}
        >
          <span aria-hidden="true" className="font-serif">i</span>
        </button>
      </div>
      {open && (
        <ul id={id} data-info-panel className="mt-2 space-y-1 rounded-md bg-fill/70 px-2.5 py-2 text-[11px] leading-relaxed text-txt-2">
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
    </>
  )
}

export function Note({ children, tone = 'dim', small = false }) {
  const tones = { dim: 'text-txt-3', warn: 'text-amber-400/80', bad: 'text-danger' }
  const size = small ? 'text-[10px] leading-snug' : 'text-[11px] leading-relaxed'
  return <p className={`${size} ${tones[tone]}`}>{children}</p>
}
