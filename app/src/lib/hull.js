// Plan geometry with no dependencies: a convex hull and a ring tidied of its
// near-straight points.
//
// Moved out of lib/dxf.js, which still exports both, when the Pebble needed
// them too — the outline of each pebble, to tell which one is under the
// pointer and to draw them in the editor. pebble.js cannot import dxf.js:
// dxf imports the store, and the store imports pebble.

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/**
 * The convex hull of 2D points, anticlockwise, without collinear points.
 * Andrew's monotone chain.
 */
export function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const lower = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop()
    lower.push(q)
  }
  const upper = []
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop()
    upper.push(q)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

/**
 * A closed ring without the points that are nearly on the line between their
 * neighbours — the bevels of a tile's edge, the tessellation of a straight
 * side — so a rectangle comes out as four corners and not forty.
 */
export function simplifyRing(ring, tol) {
  let pts = ring
  for (let changed = true; changed && pts.length > 3;) {
    changed = false
    for (let i = 0; i < pts.length && pts.length > 3; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length]
      const b = pts[i]
      const c = pts[(i + 1) % pts.length]
      const len = Math.hypot(c[0] - a[0], c[1] - a[1])
      const off = len > 0 ? Math.abs(cross(a, c, b)) / len : Math.hypot(b[0] - a[0], b[1] - a[1])
      if (off < tol) {
        pts = pts.filter((_, k) => k !== i)
        changed = true
        i--
      }
    }
  }
  return pts
}

/**
 * Is a point inside a convex ring (either winding)? On the edge counts as in.
 */
export function insideConvex(ring, x, z) {
  if (ring.length < 3) return false
  let sign = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    const c = cross(a, b, [x, z])
    if (c === 0) continue
    const s = c > 0 ? 1 : -1
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}
