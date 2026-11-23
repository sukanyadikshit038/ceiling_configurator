// Which mouse button was pressed.
//
// Asked for: "make it that only the left click is able to select models and
// move them" — and, decided with the user, every other click action with them:
// placing a set, Drag to select, painting, clearing the selection on bare
// ceiling, and picking a fin or tile in Isolate. The right and middle buttons
// are the camera's: right-drag pans and the middle button zooms, over a model
// as anywhere else. Before this a right-drag on a set moved it, and a
// right-click in Place put a set down.
//
// Every handler that acts on a press asks this FIRST and returns without
// stopping the event, so OrbitControls still gets the press and pans or zooms.
//
// R3F's pointer events carry the DOM event's `button`; 0 is the main button,
// which is also what a touch or a pen reports, so a tap still selects.
//
// ONE EXCEPTION, asked for with the per-pebble paint: on a Pebble, with the
// paint tool, a right CLICK — pressed and let go without moving — paints the
// whole Pebble (a left click paints one pebble). A right DRAG still pans, and
// the press still reaches the camera; see PebbleSet.

export const isLeft = (e) => (e?.button ?? e?.nativeEvent?.button ?? 0) === 0
