// The ceiling for SketchUp: a 3D model as COLLADA (.dae), zipped with its
// textures, to bring in with SketchUp's File › Import.
//
// Asked for as "add export option to .skp too". A real .skp can only be
// written by SketchUp's own C SDK — a Windows/macOS library behind a Trimble
// sign-in and licence, which no Linux server can run — so, decided with the
// user: a SketchUp-ready .dae instead. COLLADA is the 3D format SketchUp has
// always imported natively, with materials, textures and groups.
//
// WHAT GOES IN. Every placed set, exactly as the 3D view draws it — taken off
// the scene's own meshes, as the DXF's outlines are, so a hexagon is the
// hexagon on screen and a Fly's wings are where its file puts them. Each set
// is one node (one group in SketchUp), named the way its hover chip names it;
// inside, a node per part. Parts that share a geometry share it in the file
// too, so 140 tiles are one tile 140 times — components, in SketchUp. The
// rods, wires, clamps and tile grid go in: they are the real thing. What does
// not: the invisible hit boxes, outlines, labels, the room's walls and floor.
// The ceiling zone goes in as its outline, as edges at ceiling height.
//
// WHERE. Millimetres, Z up, as SketchUp works. The origin is the ceiling
// zone's corner on the FLOOR, and X and Y run the way the DXF plan's do — so
// the DXF and this model drop onto each other, and every height in it is a
// height above the floor.
//
// THE COLOURS AND PICTURES. A flat colour is a COLLADA colour. A picture —
// tile artwork, a veneer, a cloud's print, a textile — is written out as a
// JPEG in textures/, the material's colour baked into it when it tints, and
// each part's UVs carry whatever offset, repeat or crop the 3D view applies,
// so SketchUp shows the same piece of the picture in the same place.
//
// The top of this file is pure — the walk, the numbers, the XML — and is
// checked without a browser. Only `downloadSketchup` needs the page.

import * as THREE from 'three'
import { useStore } from './store.js'

/**
 * HIDDEN, NOT DELETED: "remove the sketchup thing for now". The Download
 * menu's SketchUp (.dae) entry is gone while this is false; everything here
 * stays, the 3ds Max file is built on it (lib/fbx.js), and one word brings
 * the entry back (then name SketchUp again in the download tip and the
 * walkthrough).
 */
export const SHOW_SKETCHUP = false
import { itemLabel } from './itemLabel.js'
import { sheetFilename } from './sheet.js'
import { setRoots, currentPlanScene } from './dxf.js'

// ---------------------------------------------------------------------------
// names and numbers
// ---------------------------------------------------------------------------

/**
 * A name COLLADA 1.4.1 accepts. Its `name` attributes are xs:NCName — no
 * spaces, no "·", must not start with a digit — and SketchUp checks the file
 * against that schema before it imports (its "Validate COLLADA File" option,
 * on by default). So "Hexagon cloud 1200 · CL-04 Blue" goes in as
 * "Hexagon_cloud_1200_CL-04_Blue", which is still what SketchUp shows.
 */
export function ncName(s, fallback = 'part') {
  const t = String(s ?? '').normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '')
  if (!t) return fallback
  return /^[A-Za-z_]/.test(t) ? t : `_${t}`
}

// Significant figures, not decimal places: a part's own geometry may be in
// metres, centimetres or millimetres, and 7 figures is a thousandth of a
// millimetre on anything under ten metres.
const f7 = (v) => (Math.abs(v) < 1e-9 ? '0' : String(+v.toPrecision(7)))
const f5 = (v) => (Math.abs(v) < 1e-7 ? '0' : String(+v.toPrecision(5)))
const f9 = (v) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(9)))

const xmlText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The scene's metres, Y up, to the file's millimetres, Z up, from the ceiling
 * zone's corner on the floor: X = x, Y = the DXF's plan Y, Z = height.
 * A proper rotation (no mirror), so a face keeps the side it faces.
 */
export function sceneToFile(ceiling) {
  const axes = new THREE.Matrix4().set(
    1, 0, 0, 0,
    0, 0, -1, 0,
    0, 1, 0, 0,
    0, 0, 0, 1,
  )
  return axes
    .multiply(new THREE.Matrix4().makeScale(1000, 1000, 1000))
    .multiply(new THREE.Matrix4().makeTranslation(-ceiling.minX, 0, -ceiling.maxZ))
}

// A part's geometry is written ×1000 — millimetres for the metre-sized parts
// that are nearly all of them — and its node's matrix takes that back out, so
// a part that is not scaled sits on a plain move-and-turn.
const UNSCALE = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)

/** COLLADA's <matrix> is row-major; three's elements are column-major. */
const rowMajor = (m) => {
  const e = m.elements
  const out = []
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out.push(f9(e[c * 4 + r]))
  return out.join(' ')
}

// ---------------------------------------------------------------------------
// what a part looks like
// ---------------------------------------------------------------------------

const isBitmap = (img) => typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap

/**
 * Whether row 0 of what WebGL samples is the BOTTOM of the picture as drawn.
 * flipY does that — except for an ImageBitmap, where WebGL ignores it, so the
 * three.js flag alone would say the opposite of what is on screen.
 */
export const flipsY = (tex) => !!tex?.flipY && !isBitmap(tex.image)

/** Whether a material is drawn at all. The sets' hit boxes are opacity 0. */
export const drawn = (m) => !!m && m.visible !== false && !(m.transparent && m.opacity <= 0.01)

/** The material's colour as sRGB 0–1, the way SketchUp reads a colour. */
const srgbOf = (m) => {
  const c = new THREE.Color()
  if (m.color) m.color.getRGB(c, THREE.SRGBColorSpace)
  else c.setRGB(1, 1, 1)
  return [c.r, c.g, c.b]
}

const isWhite = (rgb) => rgb.every((v) => v > 0.995)

/**
 * How one material goes in. Its key decides what is shared: two parts with the
 * same colour, or the same picture with the same tint, are one material.
 */
export function materialSpec(m) {
  const rgb = srgbOf(m)
  const map = m.map && m.map.image ? m.map : null
  const opacity = m.transparent ? Math.max(0, Math.min(1, m.opacity ?? 1)) : 1
  const tint = map && !isWhite(rgb) ? rgb : null
  return {
    map,
    tint,
    rgb,
    opacity,
    doubleSided: m.side === THREE.DoubleSide,
    key: map
      ? `map:${map.uuid}:${tint ? tint.map((v) => v.toFixed(3)).join(',') : 'white'}:${opacity}`
      : `rgb:${rgb.map((v) => v.toFixed(4)).join(',')}:${opacity}:${m.side === THREE.DoubleSide}`,
    name: m.name || (map ? textureName(map) : `colour_${new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace)}`),
  }
}

/** A picture's name, from its file when it has one. */
export function textureName(tex) {
  const src = tex?.image?.currentSrc || tex?.image?.src || tex?.name || ''
  const file = decodeURIComponent(String(src).split(/[?#]/)[0].split('/').pop() || '')
  return file.replace(/\.[a-z0-9]+$/i, '') || 'texture'
}

/**
 * A texture coordinate as COLLADA reads it — t = 0 at the bottom of the picture
 * as written — from the mesh's UV, through the map's own offset, repeat and
 * rotation (its matrix, which the 3D view's shader applies), and the flip.
 */
export function fileUV(u, v, tex) {
  const e = tex.matrix.elements
  const s = e[0] * u + e[3] * v + e[6]
  const t = e[1] * u + e[4] * v + e[7]
  return [s, flipsY(tex) ? t : 1 - t]
}

// ---------------------------------------------------------------------------
// the walk
// ---------------------------------------------------------------------------

// Drawn all the way up to the set: a part hidden for a focus view is not on
// the ceiling.
function shown(o, root) {
  for (let n = o; n && n !== root; n = n.parent) if (!n.visible) return false
  return root.visible
}

/**
 * Everything the file will say, as data: the sets, each with its parts; the
 * geometries, materials and pictures they use, each once. A set the scene has
 * not drawn yet — its model still loading — is left out and counted, so the
 * download can say so.
 */
export function sketchupModel(items, room, roots) {
  const c = room.ceiling
  const toFile = sceneToFile(c)
  const geometries = new Map() // key -> { id, geometry, groups, uvTex, flip }
  const materials = new Map()  // key -> { id, spec }
  const images = new Map()     // key -> { id, file, texture, tint }
  const sets = []
  let left = 0

  const materialId = (m) => {
    const spec = materialSpec(m)
    let entry = materials.get(spec.key)
    if (!entry) {
      let image = null
      if (spec.map) {
        // By the picture, not the texture: two textures of one picture (a
        // tile's artwork, cloned per tile to crop it) are one file.
        const ik = `${spec.map.source?.uuid ?? spec.map.uuid}|${spec.tint ? spec.tint.join(',') : ''}`
        image = images.get(ik)
        if (!image) {
          const n = images.size
          image = { id: `image-${n}`, file: `textures/${ncName(textureName(spec.map), 'texture')}-${n}.jpg`, texture: spec.map, tint: spec.tint }
          images.set(ik, image)
        }
      }
      entry = { id: `material-${materials.size}`, spec, image }
      materials.set(spec.key, entry)
    }
    return entry
  }

  for (const item of items) {
    const root = roots?.get(item.id)
    const label = itemLabel(item)
    const name = ncName([label.name, label.code].filter(Boolean).join(' '), 'set')
    if (!root) { left++; continue }
    root.updateWorldMatrix(true, true)
    const parts = []
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position || !shown(o, root)) return
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      if (!mats.some(drawn)) return
      const g = o.geometry
      const groups = g.groups?.length && Array.isArray(o.material)
        ? g.groups.map((gr) => ({ start: gr.start, count: gr.count, material: mats[gr.materialIndex ?? 0] }))
        : [{ start: 0, count: Infinity, material: mats[0] }]
      const live = groups.filter((gr) => drawn(gr.material))
      if (!live.length) return
      // The UVs are baked through the map's matrix, so a geometry is shared
      // only between parts whose pictures are laid on it the same way.
      const uvKey = live.map((gr) => {
        const map = gr.material.map
        if (!map) return '-'
        if (map.matrixAutoUpdate) map.updateMatrix()
        return `${map.matrix.elements.map((v) => v.toFixed(6)).join(',')}:${flipsY(map) ? 1 : 0}`
      }).join('|')
      const mirrored = o.matrixWorld.determinant() < 0
      const key = `${g.uuid}|${uvKey}|${mirrored ? 'm' : ''}`
      let geo = geometries.get(key)
      if (!geo) {
        geo = { id: `geometry-${geometries.size}`, geometry: g, groups: live, mirrored }
        geometries.set(key, geo)
      }
      const matIds = live.map((gr) => materialId(gr.material))
      const matrix = toFile.clone().multiply(o.matrixWorld).multiply(UNSCALE)
      parts.push({ name: ncName(o.name, 'part'), geo, materials: matIds, matrix })
    })
    if (!parts.length) { left++; continue }
    sets.push({ id: item.id, name, parts })
  }

  // The zone's outline, at ceiling height.
  const W = (c.maxX - c.minX) * 1000
  const D = (c.maxZ - c.minZ) * 1000
  const H = c.y * 1000
  const zone = [[0, 0, H], [W, 0, H], [W, D, H], [0, D, H]]

  return { sets, geometries: [...geometries.values()], materials: [...materials.values()], images: [...images.values()], zone, left }
}

// ---------------------------------------------------------------------------
// the XML
// ---------------------------------------------------------------------------

/** One geometry's <mesh>: positions ×1000, normals, UVs baked, one <triangles> per material. */
function geometryXml(geo, out) {
  const g = geo.geometry
  const pos = g.attributes.position
  const nrm = g.attributes.normal
  const index = g.index ? g.index.array : null
  const total = index ? index.length : pos.count
  const id = geo.id

  // A UV set per picture laid on it differently is more than any part here
  // needs: one map per geometry, the first group's. Groups without a map
  // ignore the UVs.
  const mapped = geo.groups.find((gr) => gr.material.map)?.material.map ?? null
  const uv = mapped ? g.attributes[mapped.channel ? `uv${mapped.channel}` : 'uv'] : null

  out.push(`<geometry id="${id}" name="${id}"><mesh>`)
  const P = []
  for (let i = 0; i < pos.count; i++) P.push(f7(pos.getX(i) * 1000), f7(pos.getY(i) * 1000), f7(pos.getZ(i) * 1000))
  out.push(`<source id="${id}-position"><float_array id="${id}-position-array" count="${pos.count * 3}">${P.join(' ')}</float_array>`
    + `<technique_common><accessor source="#${id}-position-array" count="${pos.count}" stride="3">`
    + '<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>')
  if (nrm) {
    const N = []
    for (let i = 0; i < nrm.count; i++) N.push(f5(nrm.getX(i)), f5(nrm.getY(i)), f5(nrm.getZ(i)))
    out.push(`<source id="${id}-normal"><float_array id="${id}-normal-array" count="${nrm.count * 3}">${N.join(' ')}</float_array>`
      + `<technique_common><accessor source="#${id}-normal-array" count="${nrm.count}" stride="3">`
      + '<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>')
  }
  if (uv) {
    const T = []
    for (let i = 0; i < uv.count; i++) {
      const [s, t] = fileUV(uv.getX(i), uv.getY(i), mapped)
      T.push(f7(s), f7(t))
    }
    out.push(`<source id="${id}-uv"><float_array id="${id}-uv-array" count="${uv.count * 2}">${T.join(' ')}</float_array>`
      + `<technique_common><accessor source="#${id}-uv-array" count="${uv.count}" stride="2">`
      + '<param name="S" type="float"/><param name="T" type="float"/></accessor></technique_common></source>')
  }
  out.push(`<vertices id="${id}-vertices"><input semantic="POSITION" source="#${id}-position"/></vertices>`)

  geo.groups.forEach((gr, k) => {
    const start = Math.max(0, gr.start)
    const end = Math.min(total, gr.count === Infinity ? total : start + gr.count)
    const tris = Math.floor((end - start) / 3)
    if (tris <= 0) return
    const p = []
    for (let i = start; i < start + tris * 3; i += 3) {
      const a = index ? index[i] : i
      const b = index ? index[i + 1] : i + 1
      const c = index ? index[i + 2] : i + 2
      // A mirrored part turns its faces inside out unless they are re-wound.
      if (geo.mirrored) p.push(a, c, b)
      else p.push(a, b, c)
    }
    out.push(`<triangles material="m${k}" count="${tris}">`
      + `<input semantic="VERTEX" source="#${id}-vertices" offset="0"/>`
      + (nrm ? `<input semantic="NORMAL" source="#${id}-normal" offset="0"/>` : '')
      + (uv ? `<input semantic="TEXCOORD" source="#${id}-uv" offset="0" set="0"/>` : '')
      + `<p>${p.join(' ')}</p></triangles>`)
  })
  out.push('</mesh></geometry>')
}

/** The whole COLLADA 1.4.1 document. `now` is an ISO date-time. */
export function daeText(model, { now, title = 'Ceiling' } = {}) {
  const out = []
  out.push('<?xml version="1.0" encoding="utf-8"?>')
  out.push('<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">')
  out.push('<asset><contributor><authoring_tool>UniVicoustic Ceiling Configurator</authoring_tool></contributor>'
    + `<created>${now}</created><modified>${now}</modified>`
    + `<title>${xmlText(title)}</title>`
    + '<unit name="millimeter" meter="0.001"/><up_axis>Z_UP</up_axis></asset>')

  if (model.images.length) {
    out.push('<library_images>')
    for (const im of model.images) out.push(`<image id="${im.id}" name="${im.id}"><init_from>${xmlText(im.file)}</init_from></image>`)
    out.push('</library_images>')
  }

  out.push('<library_effects>')
  for (const m of model.materials) {
    const s = m.spec
    out.push(`<effect id="${m.id}-effect" name="${m.id}-effect"><profile_COMMON>`)
    if (m.image) {
      out.push(`<newparam sid="${m.image.id}-surface"><surface type="2D"><init_from>${m.image.id}</init_from></surface></newparam>`)
      out.push(`<newparam sid="${m.image.id}-sampler"><sampler2D><source>${m.image.id}-surface</source></sampler2D></newparam>`)
    }
    out.push('<technique sid="common"><lambert>')
    out.push(m.image
      ? `<diffuse><texture texture="${m.image.id}-sampler" texcoord="UVSET0"/></diffuse>`
      : `<diffuse><color>${s.rgb.map(f5).join(' ')} 1</color></diffuse>`)
    if (s.opacity < 1) {
      out.push(`<transparent opaque="A_ONE"><color>1 1 1 ${f5(s.opacity)}</color></transparent><transparency><float>1</float></transparency>`)
    }
    out.push('</lambert></technique>')
    if (s.doubleSided) out.push('<extra><technique profile="GOOGLEEARTH"><double_sided>1</double_sided></technique></extra>')
    out.push('</profile_COMMON></effect>')
  }
  out.push('</library_effects>')

  out.push('<library_materials>')
  for (const m of model.materials) out.push(`<material id="${m.id}" name="${ncName(m.spec.name, 'material')}"><instance_effect url="#${m.id}-effect"/></material>`)
  out.push('</library_materials>')

  out.push('<library_geometries>')
  for (const geo of model.geometries) geometryXml(geo, out)
  // The zone's outline, as four edges.
  const z = model.zone
  out.push('<geometry id="zone" name="Ceiling_zone"><mesh>'
    + `<source id="zone-position"><float_array id="zone-position-array" count="${z.length * 3}">${z.flat().map(f7).join(' ')}</float_array>`
    + `<technique_common><accessor source="#zone-position-array" count="${z.length}" stride="3">`
    + '<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>'
    + '<vertices id="zone-vertices"><input semantic="POSITION" source="#zone-position"/></vertices>'
    + `<lines count="4"><input semantic="VERTEX" source="#zone-vertices" offset="0"/><p>0 1 1 2 2 3 3 0</p></lines>`
    + '</mesh></geometry>')
  out.push('</library_geometries>')

  out.push(`<library_visual_scenes><visual_scene id="ceiling" name="${ncName(title, 'Ceiling')}">`)
  out.push('<node id="zone-node" name="Ceiling_zone"><instance_geometry url="#zone"/></node>')
  model.sets.forEach((set, si) => {
    out.push(`<node id="set-${si}" name="${set.name}">`)
    set.parts.forEach((part, pi) => {
      out.push(`<node id="set-${si}-part-${pi}" name="${part.name}"><matrix>${rowMajor(part.matrix)}</matrix>`)
      out.push(`<instance_geometry url="#${part.geo.id}"><bind_material><technique_common>`)
      part.materials.forEach((m, k) => {
        out.push(`<instance_material symbol="m${k}" target="#${m.id}">`
          + (m.image ? '<bind_vertex_input semantic="UVSET0" input_semantic="TEXCOORD" input_set="0"/>' : '')
          + '</instance_material>')
      })
      out.push('</technique_common></bind_material></instance_geometry></node>')
    })
    out.push('</node>')
  })
  out.push('</visual_scene></library_visual_scenes>')
  out.push('<scene><instance_visual_scene url="#ceiling"/></scene>')
  out.push('</COLLADA>')
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// the download
// ---------------------------------------------------------------------------

/** The bytes a sRGB channel value takes through linear light and back, for tinting. */
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

/**
 * A texture's picture as JPEG bytes, the colour it is drawn with baked in —
 * multiplied in linear light, as the 3D view's shader does.
 */
export async function jpegOf(image) {
  const img = image.texture.image
  const w = img.width ?? img.videoWidth
  const h = img.height ?? img.videoHeight
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  // A canvas kept in memory, not on the GPU: there, every read back waits its
  // turn behind the 3D view's frames — measured at 3 to 13 s a picture under a
  // software renderer, against tens of milliseconds this way.
  const cx = canvas.getContext('2d', { willReadFrequently: true })
  if (img.data) cx.putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, w * h * 4), w, h), 0, 0)
  else cx.drawImage(img, 0, 0, w, h)
  if (image.tint) {
    const lut = image.tint.map((t) => {
      const lin = toLinear(t)
      return Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * toSrgb(toLinear(v / 255) * lin)))
    })
    const px = cx.getImageData(0, 0, w, h)
    const d = px.data
    for (let i = 0; i < d.length; i += 4) { d[i] = lut[0][d[i]]; d[i + 1] = lut[1][d[i + 1]]; d[i + 2] = lut[2][d[i + 2]] }
    cx.putImageData(px, 0, 0)
  }
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9))
  return new Uint8Array(await blob.arrayBuffer())
}

const README = (dae) => [
  'Ceiling for SketchUp',
  '',
  `1. Unzip this folder. Keep ${dae} and the textures folder side by side.`,
  `2. In SketchUp: File > Import, choose "COLLADA File (*.dae)", and pick ${dae}.`,
  '',
  'Units are millimetres. The origin is the corner of the ceiling zone on the floor,',
  'matching the DXF plan, so every height is a height above the floor.',
  'Each placed set is one group, named the way the configurator names it.',
  '',
].join('\r\n')

/**
 * The whole job: walk the scene, write the model and its pictures, zip them,
 * hand the zip to the browser. Resolves to the filename and how many sets were
 * left out because their model had not loaded yet.
 */
export async function downloadSketchup() {
  const scene = currentPlanScene()
  if (!scene) throw new Error('the 3D view is not ready yet')
  const s = useStore.getState()
  if (!s.items.length) throw new Error('nothing placed yet')
  // A frame for the menu's "Preparing…" to be drawn before the work starts:
  // writing a Pebble and a Fly is a million triangles, a couple of seconds.
  await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)))
  const room = s.room()
  const model = sketchupModel(s.items, room, setRoots(scene))
  if (!model.sets.length) throw new Error('the models are still loading')
  const base = sheetFilename(room, new Date(), 'dae').replace(/\.dae$/, '')
  const dae = `${base}.dae`
  const { zip: zipAsync, zipSync, strToU8 } = await import('three/examples/jsm/libs/fflate.module.js')
  const files = {
    [dae]: strToU8(daeText(model, { now: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), title: base })),
    'README.txt': strToU8(README(dae)),
  }
  for (const im of model.images) files[im.file] = [await jpegOf(im), { level: 0 }]
  // Compressed off the page's thread — sixty-odd megabytes of text is seconds
  // of deflate — and on it only if a worker cannot be had.
  const zip = await new Promise((ok) => {
    zipAsync(files, { level: 6 }, (err, out) => ok(err ? zipSync(files, { level: 6 }) : out))
  })
  const name = `${base}-sketchup.zip`
  const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return { name, left: model.left, sets: model.sets.length }
}
