// The 3D view's camera, kept and put back — for the walkthrough, which frames
// its example run and then has to leave the view where the user had it.
//
// The camera lives in the scene (three/Scene.jsx, ViewKeeper), not in the
// store, so the scene registers how to read it and how to set it, and this is
// the one place anything else asks. Nothing registered (no scene yet, or
// tests): keepView gives null and restoreView does nothing.

let keeper = null

/** The scene's: `{ get, set }`. Returns the way to take it away again. */
export function registerViewKeeper(k) {
  keeper = k
  return () => { if (keeper === k) keeper = null }
}

/** The camera as it is: `{ position, target, zoom }`, or null. */
export const keepView = () => keeper?.get() ?? null

/** Put the camera back where `keepView` found it. */
export const restoreView = (view) => { if (view && keeper) keeper.set(view) }
