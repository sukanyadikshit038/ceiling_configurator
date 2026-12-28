import { useEffect, useRef, useState } from 'react'
import { useStore, CEILING_LIMITS, roomZone, productMissing, emptyParamsFor } from '../lib/store.js'
import { toMm, fromMm } from '../lib/units.js'
import { ROOMS } from '../lib/rooms.js'
import { gridOf } from '../lib/grid.js'
import { BACKGROUNDS } from '../lib/theme.js'
import BaffleFields from './BaffleFields.jsx'
import TileFields from './TileFields.jsx'
import CloudFields from './CloudFields.jsx'
import FlyFields from './FlyFields.jsx'
import PebbleFields from './PebbleFields.jsx'
import FillButtons from './FillButtons.jsx'
import { isSingleFly } from '../lib/fly.js'
import { Panel, Button, Note, Select, Empty, Field, Stepper, Steps, SWATCHES, SWATCH } from './bits.jsx'

// Obstruct marks cells that lights, HVAC or sprinklers occupy, so auto-fill
// skips them. Hidden while there is no work on it, and while auto-fill — the
// only thing that reads obstructions — is hidden too.
const SHOW_OBSTRUCT = false

// The Tool panel's buttons. Asked for as "Place a large first button, with
// Select and Drag to select smaller beneath it", each with a short description.
//
// NO SELECT BUTTON. Then: "remove the select button from the tool section —
// for place, we just need an info tile like the preview one". Select is where
// you are whenever you are not placing, so it needed no button of its own;
// leaving Place is the notice's Exit Place, or Esc (see ui/PickNotice.jsx).
//
// TWO BUTTONS OVER TWO PIECES OF STATE. Drag to select is not a tool of its
// own: it is Select with the marquee armed, and with no Select button beside
// it to disarm it, a second click on it does. Place leaves the marquee alone.
// `hint` is the description on the button; `help` is the tooltip, for what
// does not fit in a few words.
const TOOLS = [
  {
    value: 'place', label: 'Place', hint: 'Click the ceiling to add a set',
    // the walkthrough review's words for Place
    help: 'Click to select the position and add the set. Each click places another set. Press Esc to exit Place mode.',
  },
  {
    value: 'drag', label: 'Drag to select', hint: 'Box several',
    help: 'Drag to select lets you select multiple sets: drag on bare ceiling to select everything it touches. Click again to turn the camera by dragging again.',
  },
  ...(SHOW_OBSTRUCT
    ? [{ value: 'obstruct', label: 'Obstruct', hint: 'Mark lights, HVAC, sprinklers' }]
    : []),
]

/** Which button is lit: Drag to select is Select with the marquee armed. */
function toolMode(tool, marquee) {
  return tool === 'select' && marquee ? 'drag' : tool
}

/**
 * Folds its children away to nothing and back, smoothly: a one-row grid whose
 * row runs from 1fr to 0fr. Height can't be transitioned to `auto`; a grid
 * track can, so the description's own height is what it opens to.
 */
function Fold({ open, as: Tag = 'span', children }) {
  return (
    <Tag
      className="grid transition-[grid-template-rows,opacity] duration-200 ease-out"
      style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}
      aria-hidden={open ? undefined : true}
    >
      <Tag className="min-h-0 overflow-hidden">{children}</Tag>
    </Tag>
  )
}

// NO LONGER SHRINKS ON SCROLL. It did while the Tool panel was pinned to the
// top ("if we scroll, it hides, the description hides basically"); it is the
// last section now ("place tool section at the bottom"), reached by scrolling
// to it, where folding its descriptions away would only hide them.

/**
 * A tool button: its name and a short description, lit when it is in use.
 *
 * TIGHT. Asked for as "can we shrink the tool section too": the padding is
 * smaller and the lines sit at their own height rather than the page's 1.5.
 * - Place, the big one, has its description BESIDE the name: full width,
 *   larger and bolder, on one line. It wraps under the name, as before, on a
 *   screen too narrow for both.
 * - The two small ones keep it underneath, on one line each. "Box several at
 *   once" wrapped on a screen whose text sets wider than this one, which made
 *   its button the tallest thing here.
 */
function ToolButton({ t, active, disabled, big = false, folded = false, onClick }) {
  return (
    <Button
      active={active}
      disabled={disabled}
      onClick={onClick}
      title={t.help}
      data-tool={t.value}
      aria-pressed={active}
      className={`w-full ${big ? 'px-3 py-2.5' : 'px-2 py-1'}`}
    >
      {/* A block inside the button, so the text lines up on the left without
          fighting the base's centring — see Button on why a className cannot
          override it. */}
      <span className={`flex w-full text-left ${big ? 'flex-wrap items-baseline gap-x-2 gap-y-0.5' : 'flex-col gap-0.5'}`}>
        <span className={big ? 'text-[14px] font-semibold leading-tight' : 'text-[12px] font-medium leading-tight'}>{t.label}</span>
        <Fold open={!folded}>
          {/* block, so the line is the description's own 11 px, not the
              inherited 1.5 of the button's 12 px around it */}
          <span className={`block text-[11px] font-normal leading-snug ${active ? 'text-on-accent/80' : 'text-txt-3'}`}>
            {t.hint}
          </span>
        </Fold>
      </span>
    </Button>
  )
}



// Turned off at the client's request while the sidebar is trimmed. Kept as
// constants rather than commented-out JSX so the components stay referenced,
// stay compiled, and cannot quietly rot while they are out of sight.
const SHOW_ROOM = false
const SHOW_ARRANGE = false
const SHOW_LAYOUT = false
const SHOW_DISPLAY = false

function RoomPanel() {
  const roomId = useStore((s) => s.roomId)
  const setRoom = useStore((s) => s.setRoom)
  const items = useStore((s) => s.items)
  const room = useStore((s) => s.room())
  const g = gridOf(room)

  const groups = [
    { label: 'Furnished sets (built in)', rooms: ROOMS.filter((r) => r.kind === 'procedural') },
    { label: 'Imported 3D scenes', rooms: ROOMS.filter((r) => r.kind === 'glb') },
  ].filter((grp) => grp.rooms.length)

  return (
    <Panel title="Room">
      {/* The same dropdown as everything else. It was the last native
          <select> in the app, and leaving it would have put an operating-system
          popup directly above a styled one in the same sidebar. <optgroup>
          becomes a `group` on each option; see Select. */}
      <Select
        value={roomId ?? ''}
        options={groups.flatMap((grp) =>
          grp.rooms.map((r) => ({ value: r.id, label: r.name, group: grp.label })))}
        onChange={(next) => {
          if (items.length && !confirm(`Switching room clears ${items.length} placed set(s). Continue?`)) return
          setRoom(next)
        }}
        className="font-display text-[13px] font-semibold"
      />

      <div className="mt-1.5 space-y-1">
        {room.kind === 'glb' && !room.ceilingDetected && (
          <Note tone="warn">No flat ceiling quad found in this file — the top face is being used instead.</Note>
        )}
      </div>

    </Panel>
  )
}

/**
 * The ceiling zone — the area products may be placed on.
 *
 * It is part of the document, not a view setting: it defines the grid, so it
 * defines what every saved cell coordinate means (BRIEF §6). For a GLB room the
 * starting values are the ones measured from the file; changing them moves the
 * working zone without touching the mesh, which is the point of authoring the
 * ceiling as a zone rather than as geometry.
 *
 * A panel in its own right, not a section of the room chooser. It used to sit
 * inside it, which meant hiding the chooser took the ceiling's dimensions away
 * with it — and those are the thing people reach for most.
 */
function CeilingZone() {
  const room = useStore((s) => s.room())
  const override = useStore((s) => s.ceilingOverride)
  const setCeiling = useStore((s) => s.setCeiling)
  const resetCeiling = useStore((s) => s.resetCeiling)
  const roomId = useStore((s) => s.roomId)
  // THE HEIGHT ONLY WITH THE WALLS — asked for as "ceiling height option
  // should only appear when walls are enabled". The walls are what show how
  // high the ceiling is; without them there is nothing on screen the number
  // moves. The height is still the zone's and still used — the ceiling plane
  // stands at it, the sets hang from there, and a saved file keeps it — it is
  // the control that goes.
  const showWalls = useStore((s) => s.showWalls)
  const [msg, setMsg] = useState(null)

  const g = gridOf(room)
  const zone = roomZone(room)
  const area = (zone.w * zone.l).toFixed(1)

  const apply = (patch) => {
    const { dropped } = setCeiling(patch)
    setMsg(dropped ? `${dropped} set${dropped === 1 ? '' : 's'} no longer fitted and were removed — Ctrl+Z restores them` : null)
    if (dropped) setTimeout(() => setMsg(null), 6000)
  }

  // IN MILLIMETRES, like every length on screen (lib/units.js). The zone is
  // still held in metres — it is part of the saved document — so the stepper
  // is converted on the way in and on the way out, limits and step included.
  //
  // ONE LINE EACH, the name beside its box rather than over it. Asked for as
  // "this section is taking much space, can u shrink it a lil": three stacked
  // Fields were half the sidebar's first screen. The − and + stay.
  //
  // A <div>, not Field's <label>: a label hands a click on its text to its
  // first labelable descendant, and here that is the − button — a click on
  // "Width" would shrink the zone. The input is named by ariaLabel instead.
  const axis = (key, label) => (
    <div key={key} className="flex items-center gap-2" data-zone-axis={key}>
      <span className="w-[84px] shrink-0 text-[11px] font-medium text-txt-2">{label}</span>
      <div className="min-w-0 flex-1">
        <Stepper
          ariaLabel={label}
          value={toMm(zone[key])}
          min={toMm(CEILING_LIMITS[key].min)}
          max={toMm(CEILING_LIMITS[key].max)}
          step={toMm(CEILING_LIMITS[key].step)}
          decimals={0}
          unit="mm"
          onChange={(v) => apply({ [key]: fromMm(v) })}
        />
      </div>
    </div>
  )

  return (
    <Panel
      title="Ceiling zone"
      tour="ceiling"
      right={override && (
        <button
          type="button"
          onClick={() => { resetCeiling(); setMsg(null) }}
          className="text-[11px] text-accent hover:underline"
        >
          reset to room
        </button>
      )}
    >
      <div className="space-y-1.5">
        {axis('w', 'Width')}
        {axis('l', 'Length')}
        {showWalls && axis('h', 'Ceiling height')}
      </div>

      {/* Shorter notes. "Matches the room" went: with no "reset to room" and
          no warning, the zone is the room's. */}
      <div className="mt-2 space-y-0.5">
        <Note>
          {area} m² · grid {g.cols} × {g.rows} cells @ {Math.round(g.pitch * 1000)} mm
        </Note>
        {override && <Note tone="warn">Custom zone — the room itself is unchanged.</Note>}
        {msg && <Note tone="warn">{msg}</Note>}
      </div>
    </Panel>
  )
}

function DisplayPanel() {
  const showGrid = useStore((s) => s.showGrid)
  const showRoom = useStore((s) => s.showRoom)
  const toggle = useStore((s) => s.toggle)

  return (
    <Panel title="Display">
      <div className="grid grid-cols-2 gap-1.5">
        <Button active={showGrid} onClick={() => toggle('showGrid')} className="h-7">Grid</Button>
        <Button active={showRoom} onClick={() => toggle('showRoom')} className="h-7">Room</Button>
      </div>
      <div className="mt-1.5">
        <Note>The room is off by default — turn it on to see the ceiling in context.</Note>
      </div>
    </Panel>
  )
}

/**
 * What the ceiling is judged against.
 *
 * Its own panel rather than part of Display, which is switched off with the
 * rest of the trimmed sidebar. The background was in there and went off with
 * it; it is asked for back, and the Grid and Room toggles are not.
 */
function BackgroundPanel() {
  const background = useStore((s) => s.background)
  const setBackground = useStore((s) => s.setBackground)

  return (
    <Panel title="Background">
      {/* WHITE AND GREY, and nothing else — asked for as "keep only grey and
          white options as background color, no need for custom colors". The
          dark grey and the colour input are gone. The same size as every other
          colour swatch (see SWATCHES). */}
      <div className={SWATCHES}>
          {BACKGROUNDS.map((b) => (
            <button
              key={b.hex}
              type="button"
              title={b.name}
              aria-label={`${b.name} background`}
              aria-pressed={background?.toLowerCase() === b.hex.toLowerCase()}
              data-background={b.name}
              onClick={() => setBackground(b.hex)}
              style={{ background: b.hex }}
              className={`${SWATCH} ${
                background?.toLowerCase() === b.hex.toLowerCase() ? 'ring-2 ring-accent' : 'ring-1 ring-line'
              }`}
            />
          ))}
      </div>
      <div className="mt-1.5">
        <Note>The setting-out grid follows it, so the lines stay readable.</Note>
      </div>
    </Panel>
  )
}

/** Repeat the selected set into a rows x columns array, spaced in grid cells. */
function ArrangePanel() {
  const selectedId = useStore((s) => s.selectedId)
  const arraySelected = useStore((s) => s.arraySelected)
  const [rows, setRows] = useState(2)
  const [cols, setCols] = useState(2)
  const [gap, setGap] = useState(1)
  const [msg, setMsg] = useState(null)

  const num = (value, set, min, max) => (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      onChange={(e) => {
        const v = parseInt(e.target.value, 10)
        set(Number.isNaN(v) ? min : Math.min(max, Math.max(min, v)))
      }}
      className="w-full rounded-md border border-line bg-surface-2 px-2 py-1 text-[12px] tabular-nums
                 text-txt outline-none focus:border-accent/60"
    />
  )

  const run = () => {
    const { placed, skipped } = arraySelected(rows, cols, gap)
    setMsg(placed
      ? `${placed} ${placed === 1 ? 'copy' : 'copies'} added${skipped ? `, ${skipped} did not fit` : ''}`
      : 'No copies fit — reduce the rows, columns or gap')
    setTimeout(() => setMsg(null), 5000)
  }

  return (
    <Panel title="Arrange as array" className={selectedId ? '' : 'opacity-50'}>
      <div className="grid grid-cols-3 gap-1.5">
        <Field label="Rows">{num(rows, setRows, 1, 15)}</Field>
        <Field label="Columns">{num(cols, setCols, 1, 15)}</Field>
        <Field label="Gap">{num(gap, setGap, 0, 20)}</Field>
      </div>
      <Button
        variant="outline"
        className="mt-2 h-8 w-full"
        disabled={!selectedId}
        onClick={run}
      >
        Duplicate as array
      </Button>
      <div className="mt-1.5 space-y-0.5">
        {msg && <Note tone="warn">{msg}</Note>}
        <Note>
          {selectedId
            ? 'Gap is in grid cells. Copies that would overlap or leave the ceiling are dropped.'
            : 'Select a set first.'}
        </Note>
      </div>
    </Panel>
  )
}

export default function LeftPanel() {
  const preview = useStore((s) => s.preview)
  const tool = useStore((s) => s.tool)
  const setTool = useStore((s) => s.setTool)
  const marquee = useStore((s) => s.marquee)
  const toggle = useStore((s) => s.toggle)
  const brush = useStore((s) => s.brush)
  // ANSWERING THE FORM TURNS PLACE ON — "ON the place mode automatically
  // whenever u change something on the sidebar". The form is for the next
  // set, so a change to it is getting ready to place one: Place goes on (the
  // selection is let go, as Place always does), and an editor left open on a
  // placed set closes, since the sidebar is not what it edits.
  //
  // NOT FOR TILES: the ceiling is tiled whole the moment their form is
  // answered (answerBrush) — "when all the fields are filled just populate
  // the whole cieling with the selection" — so Place, which lays one tile a
  // click into a gap, is theirs to pick, and a fill that is on puts it down.
  const answer = (patch) => {
    const filled = useStore.getState().answerBrush(patch)
    const s = useStore.getState()
    if (s.editId != null) s.closeEditor()
    if (s.brush.type === 'tiles') {
      if (filled && s.tool === 'place') s.setTool('select')
      return
    }
    if (s.tool !== 'place') s.setTool('place')
  }
  const autoLayout = useStore((s) => s.autoLayout)
  const clear = useStore((s) => s.clear)
  const items = useStore((s) => s.items)
  const obstructions = useStore((s) => s.obstructions)

  // A baffle is only placeable once the product has actually been specified.
  // The list is what is still outstanding, in the order the fields ask for it
  // — a tile block judged with the ceiling's tiles of its size counted.
  const missing = productMissing(brush, { items })
  const canPlaceYet = missing.length === 0

  // RESET SETTINGS — "Add an option to reset settings, like reset to nothing,
  // but DOESNOT clears up the ceiling". The form's answers back to blank, as
  // the product starts (resetBrush); what is placed stays. The form is not in
  // the undo history, so the note it leaves offers its own Undo, until an
  // answer is given, the product changes, or ten seconds pass.
  const brushResets = useStore((s) => s.brushResets)
  const blank = JSON.stringify(brush.params) === JSON.stringify(emptyParamsFor(brush.type))
  const [undoReset, setUndoReset] = useState(null)
  const resetTimer = useRef(null)
  useEffect(() => () => clearTimeout(resetTimer.current), [])
  const resetSettings = () => {
    const was = useStore.getState().resetBrush()
    if (!was) return
    setUndoReset({ type: brush.type, params: was, blank: useStore.getState().brush.params })
    clearTimeout(resetTimer.current)
    resetTimer.current = setTimeout(() => setUndoReset(null), 10000)
  }
  const undoResetSettings = () => {
    if (undoReset) useStore.getState().restoreBrush(undoReset.type, undoReset.params)
    clearTimeout(resetTimer.current)
    setUndoReset(null)
  }
  // Offered only while the form is still the blank the reset left.
  const canUndoReset = !!undoReset && undoReset.type === brush.type && undoReset.blank === brush.params

  const mode = toolMode(tool, marquee)
  const [place, ...others] = TOOLS

  // Drag to select is the select tool with the marquee armed. Clicked while
  // lit, it disarms it — plain Select, where a drag turns the camera — which
  // was the Select button's job. Place leaves the marquee as it was.
  const pickMode = (m) => {
    if (m === 'drag' && mode === 'drag') return toggle('marquee')
    setTool(m === 'drag' ? 'select' : m)
    if (m === 'drag' && !marquee) toggle('marquee')
  }

  return (
    // 320 px wide. It was 280, then 300 ("increase the width of the side panel
    // slightly"), then this ("increase the width of the sidebar a lil more").
    //
    // COLLAPSED IN PREVIEW — asked for as "in preview mode, collapse the
    // sidebar and presets". Preview is the view for showing somebody the
    // ceiling, and nothing on the sidebar is for them. It slides off to the
    // left by its own width rather than narrowing, so its fields never squash
    // on the way, and the canvas widens into the room it leaves. inert while
    // it is away, so Tab cannot walk into fields nobody can see. Back as it
    // was when Preview goes off.
    <aside
      data-sidebar={preview ? 'collapsed' : 'open'}
      inert={preview ? true : undefined}
      className={`flex w-[320px] shrink-0 flex-col overflow-y-auto border-r border-line-soft bg-surface transition-[margin-left] duration-300 ease-out motion-reduce:transition-none ${
        preview ? '-ml-[320px]' : 'ml-0'}`}
    >

      {/* THE CEILING FIRST, then the chosen product's own fields. One zone,
          shared by every product — changing it here changes it for all of
          them, which is why it is its own panel and not a copy per product. */}
      <CeilingZone />

      {/* THE BACKGROUND, JUST UNDER THE CEILING'S SIZE: "background color
          option should show just under the ceiling dimensions". It was after
          the product's fields, and only once they were all answered. */}
      <BackgroundPanel />

      {/* NO PRODUCT SECTION. The product is chosen over the canvas's top-right
          corner now, above the view cube — see ProductSwitcher, which replaced
          the Product dropdown that stood here ("the product selector button
          would be above the angle cube at top right corner"). */}

      {/* NO LAYOUT PRESETS HERE, and no Preset / Custom toggle. The presets are
          a carousel along the bottom of the canvas now — see PresetCarousel —
          asked for as "it will be removed from the left sidebar and be put
          into the bottom of the main preview screen"; the toggle that chose
          between them and these questions went with them, "for now". */}

      {/* What a new one is made of: the fields of the product chosen in the
          corner, under a title that says which product that is. */}
      <Panel
        tour="form"
        title={
          brush.type === 'tiles' ? 'Ceiling tiles'
            : brush.type === 'clouds' ? 'Cloud'
              : brush.type === 'fly' ? 'Fly'
                : brush.type === 'pebble' ? 'Pebble' : 'Defaults for new sets'
        }
        right={(
          <button
            type="button"
            data-reset-settings
            disabled={blank}
            onClick={resetSettings}
            // the walkthrough review's words for the form ("Configure new
            // sets"), here now the tour no longer has a card for it
            title={blank
              ? 'Nothing to reset: nothing is chosen yet'
              : 'Each selection opens the next question, and changing one resets the questions after it. Reset settings clears the form, not the sets already placed.'}
            className="text-[11px] text-accent hover:underline disabled:cursor-default disabled:text-txt-3 disabled:no-underline"
          >
            Reset settings
          </button>
        )}
      >
        {canUndoReset && (
          <div data-reset-settings-note role="status" className="mb-2 flex items-center justify-between gap-2 rounded-md bg-fill/70 px-2.5 py-1.5 text-[11px] text-txt-2">
            <span>Settings reset. The ceiling is unchanged.</span>
            <button type="button" data-reset-settings-undo onClick={undoResetSettings} className="shrink-0 font-medium text-accent hover:underline">
              Undo
            </button>
          </div>
        )}
        {/* ONE QUESTION AT A TIME — see Steps in bits.jsx. Starting at the
            first one still to answer, the one the Place note names; started
            again for a different product, and after Reset settings. */}
        <Steps frontier={missing[0] ?? null} resetKey={`${brush.type}:${brushResets}`}>
        {/* NO X × Y BUT THE TILES'. Every product had one ("the xy thing
            needs to be added for all products"); the baffles' went with
            "remove x y thing from baffle altogether", and the clouds', Fly's
            and Pebble's with "remove x y thing from fly, pebble and clouds
            too": a click lays one (lib/xy.js, XY_OFFERED). A tile's is its
            block, not a count, and stays inside its fields.
            THE TWO FILL BUTTONS that sat in the X × Y stay: the baffles'
            where theirs was, under the Direction (`fill`); the others' last,
            under the form, where everything they fill with has been chosen.
            Not for single flies: one is placed per click, and how many is
            the brush's own "How many" — see FlyFields. */}
        {brush.type === 'tiles' ? <TileFields params={brush.params} onChange={answer} brush />
          : (
            <div className="space-y-3">
              {brush.type === 'clouds' ? <CloudFields params={brush.params} onChange={answer} />
                : brush.type === 'fly' ? <FlyFields params={brush.params} onChange={answer} />
                  : brush.type === 'pebble' ? <PebbleFields params={brush.params} onChange={answer} />
                    : (
                      <BaffleFields
                        params={brush.params} onChange={answer} patternForOmbreOnly blank
                        fill={<FillButtons type="baffles" />}
                      />
                    )}
              {(brush.type === 'clouds' || brush.type === 'pebble' || (brush.type === 'fly' && !isSingleFly(brush.params))) && (
                <FillButtons type={brush.type} />
              )}
            </div>
          )}
        </Steps>
      </Panel>

      {/* Hidden for now, not deleted: the panels still build and are one
          constant away from coming back. Room chooses the scene; Arrange copies
          a set into a grid. */}
      {SHOW_ROOM && <RoomPanel />}

      {SHOW_ARRANGE && <ArrangePanel />}

      {SHOW_LAYOUT && (
      <Panel title="Layout">
        <div className="space-y-1.5">
          <Button variant="outline" className="h-8 w-full" onClick={() => autoLayout(600)}>
            Auto-fill ceiling
          </Button>
          <Button variant="outline" className="h-8 w-full" onClick={() => autoLayout(1200)}>
            Auto-fill · wide spacing
          </Button>
          <Button variant="danger" className="h-8 w-full" onClick={clear} disabled={!items.length}>
            Clear all sets
          </Button>
          <Note>Auto-fill uses the settings above; presets bring their own.</Note>
          {!!obstructions.length && (
            <Note>
              {obstructions.length} obstructed cell{obstructions.length === 1 ? '' : 's'} — auto-fill skips these.
            </Note>
          )}
        </div>
      </Panel>
      )}

      {SHOW_DISPLAY && <DisplayPanel />}

      {/* THE TOOL SECTION, LAST. Asked for as "place tool section at the
          bottom", and decided with the user: at the end of the list rather
          than pinned — after the questions it is the answer to. It was pinned
          to the top, and shrank as the sidebar scrolled; neither applies down
          here.

          ALWAYS THERE, GREYED UNTIL THE FORM IS ANSWERED: "dont vanish the
          place and drag button even if its not available, just keep it greyed
          out in that case". It was hidden, with everything under the form,
          until every answer was given. Now Place and Drag to select stay
          where they are, greyed and unlit, with the note under them saying
          what is still to choose. Only the shortcuts still wait. */}
      <Panel title="Tool" dense tour="tool">
        {/* Place first and large — it is what the sidebar below is filled in
            for. Drag to select is smaller, under it. */}
        <ToolButton
          t={place}
          big
          active={mode === 'place' && canPlaceYet}
          disabled={!canPlaceYet}
          onClick={() => pickMode('place')}
        />
        <div
          className="mt-1.5 grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${others.length}, minmax(0, 1fr))` }}
        >
          {others.map((t) => (
            <ToolButton key={t.value} t={t} active={mode === t.value && canPlaceYet} disabled={!canPlaceYet} onClick={() => pickMode(t.value)} />
          ))}
        </div>

        {/* Why Place cannot be pressed yet, in ONE LINE: how many answers are
            missing and which comes next — "8 still to choose — Shape next".
            The whole list is the tooltip. It was the whole list, in very small
            type, and still three lines; the fields below already say which
            one they wait for. */}
        {!canPlaceYet && (
          <Fold as="div" open>
            <div className="pt-1.5" data-place-missing title={`Still to choose: ${missing.join(', ')}`}>
              <Note tone="warn" small>
                {missing.length > 1
                  ? <><b className="font-medium text-txt">{missing.length}</b> still to choose — <b className="font-medium text-txt">{missing[0]}</b> next</>
                  : <>Still to choose: <b className="font-medium text-txt">{missing[0]}</b></>}
              </Note>
            </div>
          </Fold>
        )}
      </Panel>

      {/* NOTHING ELSE BELOW AN UNANSWERED QUESTION, decided with the user
          ("everything below"): the shortcuts wait for every answer, as the
          form's own later questions do (Steps hides what follows the open
          one). */}
      {canPlaceYet && (
      <div className="mt-auto px-4 py-4">
        <Empty>
          <span className="text-txt-2">Shortcuts</span><br />
          <b className="font-medium text-txt-2">Space</b> + drag to pan<br />
          R rotate · D duplicate · ⌫ delete<br />
          Ctrl+C copy, then click to place it<br />
          Arrows nudge · Esc deselect<br />
          Ctrl+Z undo · Ctrl+R or Ctrl+Shift+Z redo<br />
          Esc leaves Place
        </Empty>
      </div>
      )}


    </aside>
  )
}
