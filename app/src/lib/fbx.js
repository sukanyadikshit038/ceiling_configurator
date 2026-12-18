// The ceiling for 3ds Max: one binary FBX file, its pictures inside it.
//
// Asked for as "can u also have a 3ds max file there". A real .max can only be
// saved by 3ds Max itself, as a .skp only by SketchUp, so: FBX, Autodesk's own
// exchange format, which 3ds Max brings in with File › Import (File › Open
// takes only .max). It keeps what a designer needs: each set a parent node,
// its parts under it, parts of one shape one mesh placed many times (instances
// in Max), materials and their pictures.
//
// WHAT GOES IN is what the SketchUp export takes: every placed set, read off
// the scene's own meshes (sketchupModel, lib/sketchup.js), in millimetres, Z
// up, from the ceiling zone's corner on the floor, so the FBX, the .dae and
// the DXF drop onto each other. Not the zone's outline: FBX has no plain
// lines that 3ds Max reads as such.
//
// THE FILE. Binary FBX 7.4, the version 3ds Max 2015 onwards reads, as the
// FBX SDK, Blender and three.js write and read it: a header, nested records,
// a null record and a fixed footer. Big arrays are zlib-compressed, as the
// format allows. Each picture is a JPEG inside its Video record (`Content`),
// which 3ds Max unpacks beside the file on import (a .fbm folder) — so the
// download is one file, nothing to unzip.
//
// A part goes in as a move, turn and scale of a shared mesh. One whose matrix
// is not that — a mirror, or a shear from a stretched parent — is written
// already in place in a mesh of its own, so no face comes in inside out.
//
// The top of this file is pure — the records and the bytes — and is checked
// without a browser. Only `downloadMaxFbx` needs the page.

import * as THREE from 'three'
import { zlibSync } from 'three/examples/jsm/libs/fflate.module.js'
import { useStore } from './store.js'
import { sheetFilename } from './sheet.js'
import { setRoots, currentPlanScene } from './dxf.js'
import { sketchupModel, fileUV, jpegOf, ncName } from './sketchup.js'

export const FBX_VERSION = 7400

// The FBX SDK ties a file's id and its footer to its creation time. Every
// writer outside Autodesk (Blender, assimp) writes this one time with this id
// and footer, which the SDK accepts; so does this one.
export const HEAD_MAGIC = Uint8Array.from([...'Kaydara FBX Binary  '].map((c) => c.charCodeAt(0)).concat([0x00, 0x1a, 0x00]))
const TIME_ID = '1970-01-01 10:00:00:000'
const FILE_ID = Uint8Array.from([0x28, 0xb3, 0x2a, 0xeb, 0xb6, 0x24, 0xcc, 0xc2, 0xbf, 0xc8, 0xb0, 0x2a, 0xa9, 0x2b, 0xfc, 0xf1])
const FOOT_ID = Uint8Array.from([0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e])
const FOOT_MAGIC = Uint8Array.from([0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b])
/** A record's head before 7.5: end offset, property count, property bytes (u32 each), name length (u8). */
const HEAD = 13

// ---------------------------------------------------------------------------
// records
// ---------------------------------------------------------------------------

const utf8 = new TextEncoder()

/** A record: a name, typed properties, records inside it. */
export const rec = (name, props = [], children = []) => ({ name, props, children })
// The typed properties.
export const I = (v) => ({ t: 'I', v })
export const L = (v) => ({ t: 'L', v })
export const D = (v) => ({ t: 'D', v })
export const C = (v) => ({ t: 'C', v })
export const S = (v) => ({ t: 'S', v })
export const R = (v) => ({ t: 'R', v })
export const ad = (v) => ({ t: 'd', v })
export const ai = (v) => ({ t: 'i', v })

/** An object's name as the binary format writes it: the name, 0x00 0x01, its class. */
export const objName = (name, cls) => `${name}\x00\x01${cls}`

/** A Properties70 entry. */
export const P = (name, type1, type2, flag, ...values) => rec('P', [S(name), S(type1), S(type2), S(flag), ...values])

// Arrays over this many bytes go in zlib-compressed (encoding 1).
const COMPRESS_OVER = 128

/** One property's bytes. */
function propBytes(p) {
  switch (p.t) {
    case 'I': { const b = new Uint8Array(5); b[0] = 0x49; new DataView(b.buffer).setInt32(1, p.v, true); return b }
    case 'L': { const b = new Uint8Array(9); b[0] = 0x4c; new DataView(b.buffer).setBigInt64(1, BigInt(p.v), true); return b }
    case 'D': { const b = new Uint8Array(9); b[0] = 0x44; new DataView(b.buffer).setFloat64(1, p.v, true); return b }
    case 'C': return Uint8Array.of(0x43, p.v ? 1 : 0)
    case 'S':
    case 'R': {
      const body = p.t === 'S' ? utf8.encode(p.v) : p.v
      const b = new Uint8Array(5 + body.length)
      b[0] = p.t.charCodeAt(0)
      new DataView(b.buffer).setUint32(1, body.length, true)
      b.set(body, 5)
      return b
    }
    case 'd':
    case 'i': {
      const typed = p.t === 'd' ? Float64Array.from(p.v) : Int32Array.from(p.v)
      let body = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength)
      let encoding = 0
      if (body.length > COMPRESS_OVER) { body = zlibSync(body, { level: 4 }); encoding = 1 }
      const b = new Uint8Array(13 + body.length)
      b[0] = p.t.charCodeAt(0)
      const dv = new DataView(b.buffer)
      dv.setUint32(1, typed.length, true)
      dv.setUint32(5, encoding, true)
      dv.setUint32(9, body.length, true)
      b.set(body, 13)
      return b
    }
    default: throw new Error(`no FBX property type ${p.t}`)
  }
}

// Each record's property bytes, made once: the sizes are needed before the
// bytes are written, for the end offsets.
function prepare(r) {
  r.bytes = r.props.map(propBytes)
  r.propLen = r.bytes.reduce((a, b) => a + b.length, 0)
  r.nameBytes = utf8.encode(r.name)
  for (const c of r.children) prepare(c)
  r.size = HEAD + r.nameBytes.length + r.propLen + r.children.reduce((a, c) => a + c.size, 0) + (r.children.length ? HEAD : 0)
  return r
}

function write(r, buf, dv, at) {
  const end = at + r.size
  dv.setUint32(at, end, true)
  dv.setUint32(at + 4, r.props.length, true)
  dv.setUint32(at + 8, r.propLen, true)
  buf[at + 12] = r.nameBytes.length
  let o = at + HEAD
  buf.set(r.nameBytes, o); o += r.nameBytes.length
  for (const b of r.bytes) { buf.set(b, o); o += b.length }
  for (const c of r.children) o = write(c, buf, dv, o)
  if (r.children.length) o += HEAD // the null record that closes the children
  return o
}

/** The whole file's bytes, from its top-level records. */
export function fbxFile(top) {
  for (const r of top) prepare(r)
  const body = top.reduce((a, r) => a + r.size, 0)
  const afterNull = HEAD_MAGIC.length + 4 + body + HEAD
  const id = afterNull + FOOT_ID.length + 4
  const pad = ((id + 15) & ~15) - id || 16
  const size = id + pad + 4 + 120 + FOOT_MAGIC.length
  const buf = new Uint8Array(size)
  const dv = new DataView(buf.buffer)
  buf.set(HEAD_MAGIC, 0)
  dv.setUint32(HEAD_MAGIC.length, FBX_VERSION, true)
  let o = HEAD_MAGIC.length + 4
  for (const r of top) o = write(r, buf, dv, o)
  o += HEAD // the null record that closes the top level
  buf.set(FOOT_ID, o)
  o = id + pad
  dv.setUint32(o, FBX_VERSION, true)
  buf.set(FOOT_MAGIC, size - FOOT_MAGIC.length)
  return buf
}

// ---------------------------------------------------------------------------
// the ceiling as records
// ---------------------------------------------------------------------------

/**
 * A part's matrix as FBX's translation, rotation (degrees, X then Y then Z —
 * FBX's default order, three's 'ZYX') and scale, or null when it is not one:
 * a mirror (which a move, turn and scale can only give by a negative scale,
 * which 3ds Max shows inside out) or a shear.
 */
export function trsOf(m) {
  if (m.determinant() <= 0) return null
  const t = new THREE.Vector3(); const q = new THREE.Quaternion(); const s = new THREE.Vector3()
  m.decompose(t, q, s)
  const back = new THREE.Matrix4().compose(t, q, s)
  const a = m.elements; const b = back.elements
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-6 * Math.max(1, Math.abs(a[i]))) return null
  const e = new THREE.Euler().setFromQuaternion(q, 'ZYX')
  const deg = THREE.MathUtils.RAD2DEG
  return { t: t.toArray(), r: [e.x * deg, e.y * deg, e.z * deg], s: s.toArray() }
}

/**
 * One mesh's Geometry record: its points ×1000 (millimetres for the metre
 * parts) — or, for a part written in place, through that part's matrix — the
 * triangles a group at a time, normals per point, the pictures' UVs baked
 * through each map's offset and repeat, a material slot per group.
 */
export function geometryRecord(id, name, geo, place = null) {
  const g = geo.geometry
  const pos = g.attributes.position
  const nrm = g.attributes.normal
  const index = g.index ? g.index.array : null
  const total = index ? index.length : pos.count
  const flip = !!place && place.determinant() < 0
  const normalM = place ? new THREE.Matrix3().getNormalMatrix(place) : null

  const V = new Float64Array(pos.count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i) * 1000, pos.getY(i) * 1000, pos.getZ(i) * 1000)
    if (place) v.applyMatrix4(place)
    V[i * 3] = v.x; V[i * 3 + 1] = v.y; V[i * 3 + 2] = v.z
  }

  const polys = []
  const slots = []
  geo.groups.forEach((gr, k) => {
    const start = Math.max(0, gr.start)
    const end = Math.min(total, gr.count === Infinity ? total : start + gr.count)
    const tris = Math.floor((end - start) / 3)
    for (let i = start; i < start + tris * 3; i += 3) {
      const a = index ? index[i] : i
      const b = index ? index[i + 1] : i + 1
      const c = index ? index[i + 2] : i + 2
      // a mirror turns a face inside out unless it is wound the other way
      if (flip) polys.push(a, c, ~b)
      else polys.push(a, b, ~c)
      slots.push(k)
    }
  })

  const kids = [
    rec('GeometryVersion', [I(124)]),
    rec('Vertices', [ad(V)]),
    rec('PolygonVertexIndex', [ai(polys)]),
  ]
  const layer = []
  if (nrm) {
    const N = new Float64Array(nrm.count * 3)
    for (let i = 0; i < nrm.count; i++) {
      v.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i))
      if (normalM) v.applyMatrix3(normalM).normalize()
      N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z
    }
    kids.push(rec('LayerElementNormal', [I(0)], [
      rec('Version', [I(101)]), rec('Name', [S('')]),
      rec('MappingInformationType', [S('ByVertice')]), rec('ReferenceInformationType', [S('Direct')]),
      rec('Normals', [ad(N)]),
    ]))
    layer.push('LayerElementNormal')
  }
  // One picture laid per mesh, the first group's, as the .dae does.
  const mapped = geo.groups.find((gr) => gr.material.map)?.material.map ?? null
  const uv = mapped ? g.attributes[mapped.channel ? `uv${mapped.channel}` : 'uv'] : null
  if (uv) {
    const T = new Float64Array(uv.count * 2)
    for (let i = 0; i < uv.count; i++) {
      const [s, t] = fileUV(uv.getX(i), uv.getY(i), mapped)
      T[i * 2] = s; T[i * 2 + 1] = t
    }
    kids.push(rec('LayerElementUV', [I(0)], [
      rec('Version', [I(101)]), rec('Name', [S('UVChannel_1')]),
      rec('MappingInformationType', [S('ByPolygonVertex')]), rec('ReferenceInformationType', [S('IndexToDirect')]),
      rec('UV', [ad(T)]),
      rec('UVIndex', [ai(polys.map((p) => (p < 0 ? ~p : p)))]),
    ]))
    layer.push('LayerElementUV')
  }
  const one = geo.groups.length === 1
  kids.push(rec('LayerElementMaterial', [I(0)], [
    rec('Version', [I(101)]), rec('Name', [S('')]),
    rec('MappingInformationType', [S(one ? 'AllSame' : 'ByPolygon')]), rec('ReferenceInformationType', [S('IndexToDirect')]),
    rec('Materials', [ai(one ? [0] : slots)]),
  ]))
  layer.push('LayerElementMaterial')
  kids.push(rec('Layer', [I(0)], [
    rec('Version', [I(100)]),
    ...layer.map((type) => rec('LayerElement', [], [rec('Type', [S(type)]), rec('TypedIndex', [I(0)])])),
  ]))
  return rec('Geometry', [L(id), S(objName(name, 'Geometry')), S('Mesh')], kids)
}

const modelRecord = (id, name, kind, trs) => rec('Model', [L(id), S(objName(name, 'Model')), S(kind)], [
  rec('Version', [I(232)]),
  rec('Properties70', [], [
    P('RotationActive', 'bool', '', '', I(1)),
    P('InheritType', 'enum', '', '', I(1)),
    P('DefaultAttributeIndex', 'int', 'Integer', '', I(0)),
    P('Lcl Translation', 'Lcl Translation', '', 'A', ...trs.t.map(D)),
    P('Lcl Rotation', 'Lcl Rotation', '', 'A', ...trs.r.map(D)),
    P('Lcl Scaling', 'Lcl Scaling', '', 'A', ...trs.s.map(D)),
  ]),
  rec('Shading', [C(true)]),
  rec('Culling', [S('CullingOff')]),
])

const IDENTITY = { t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] }

/**
 * The whole file as records: the header, the settings (millimetres, Z up, as
 * 3ds Max works), the objects and how they connect. `pictures` holds each
 * image's JPEG bytes by its id; `now` is a Date.
 */
export function fbxRecords(model, { now = new Date(), title = 'Ceiling', pictures = new Map() } = {}) {
  let next = 1000000
  const id = () => next++
  const objects = []
  const links = [] // [kind, child, parent, property?]
  const count = { Model: 0, Geometry: 0, Material: 0, Texture: 0, Video: 0, NodeAttribute: 0 }

  // the pictures: a Video holding the JPEG, a Texture laying it on
  const texOf = new Map()
  for (const im of model.images) {
    const file = im.file.split('/').pop()
    const name = file.replace(/\.jpg$/, '')
    const vid = id(); const tid = id()
    const bytes = pictures.get(im.id) ?? new Uint8Array(0)
    objects.push(rec('Video', [L(vid), S(objName(name, 'Video')), S('Clip')], [
      rec('Type', [S('Clip')]),
      rec('Properties70', [], [P('Path', 'KString', 'XRefUrl', '', S(file))]),
      rec('UseMipMap', [I(0)]),
      rec('Filename', [S(file)]),
      rec('RelativeFilename', [S(file)]),
      rec('Content', [R(bytes)]),
    ]))
    objects.push(rec('Texture', [L(tid), S(objName(name, 'Texture')), S('')], [
      rec('Type', [S('TextureVideoClip')]),
      rec('Version', [I(202)]),
      rec('TextureName', [S(objName(name, 'Texture'))]),
      rec('Properties70', [], [
        P('CurrentTextureBlendMode', 'enum', '', '', I(0)),
        P('UVSet', 'KString', '', '', S('UVChannel_1')),
        P('UseMaterial', 'bool', '', '', I(1)),
      ]),
      rec('Media', [S(objName(name, 'Video'))]),
      rec('FileName', [S(file)]),
      rec('RelativeFilename', [S(file)]),
      rec('ModelUVTranslation', [D(0), D(0)]),
      rec('ModelUVScaling', [D(1), D(1)]),
      rec('Texture_Alpha_Source', [S('None')]),
      rec('Cropping', [I(0), I(0), I(0), I(0)]),
    ]))
    links.push(['OO', vid, tid])
    texOf.set(im.id, tid)
    count.Video++; count.Texture++
  }

  // the materials: a colour, or white under a picture (any tint is in the JPEG)
  const matOf = new Map()
  for (const m of model.materials) {
    const s = m.spec
    const mid = id()
    const rgb = m.image ? [1, 1, 1] : s.rgb
    objects.push(rec('Material', [L(mid), S(objName(ncName(s.name, 'material'), 'Material')), S('')], [
      rec('Version', [I(102)]),
      rec('ShadingModel', [S('lambert')]),
      rec('MultiLayer', [I(0)]),
      rec('Properties70', [], [
        P('DiffuseColor', 'Color', '', 'A', ...rgb.map(D)),
        P('DiffuseFactor', 'Number', '', 'A', D(1)),
        P('TransparentColor', 'Color', '', 'A', D(1), D(1), D(1)),
        P('TransparencyFactor', 'Number', '', 'A', D(1 - s.opacity)),
        P('Opacity', 'double', 'Number', '', D(s.opacity)),
      ]),
    ]))
    if (m.image) links.push(['OP', texOf.get(m.image.id), mid, 'DiffuseColor'])
    matOf.set(m.id, mid)
    count.Material++
  }

  // the shared meshes, written as they are needed
  const geoOf = new Map()
  const sharedGeometry = (geo) => {
    let gid = geoOf.get(geo.id)
    if (!gid) {
      gid = id()
      objects.push(geometryRecord(gid, geo.id, geo))
      geoOf.set(geo.id, gid)
      count.Geometry++
    }
    return gid
  }

  // the sets, each a parent node over its parts
  for (const set of model.sets) {
    const sid = id(); const aid = id()
    objects.push(rec('NodeAttribute', [L(aid), S(objName(set.name, 'NodeAttribute')), S('Null')], [rec('TypeFlags', [S('Null')])]))
    objects.push(modelRecord(sid, set.name, 'Null', IDENTITY))
    links.push(['OO', aid, sid], ['OO', sid, 0])
    count.Model++; count.NodeAttribute++
    set.parts.forEach((part, k) => {
      const pid = id()
      const trs = trsOf(part.matrix)
      let gid
      if (trs) gid = sharedGeometry(part.geo)
      else {
        // in place, a mesh of its own
        gid = id()
        objects.push(geometryRecord(gid, `${part.geo.id}-${set.name}-${k}`, { ...part.geo, mirrored: false }, part.matrix))
        count.Geometry++
      }
      objects.push(modelRecord(pid, part.name, 'Mesh', trs ?? IDENTITY))
      links.push(['OO', pid, sid], ['OO', gid, pid])
      // a model's materials in slot order: a mesh's slot k is the kth linked
      for (const m of part.materials) links.push(['OO', matOf.get(m.id), pid])
      count.Model++
    })
  }

  const ts = now
  const types = Object.entries(count).filter(([, n]) => n > 0)
  return [
    rec('FBXHeaderExtension', [], [
      rec('FBXHeaderVersion', [I(1003)]),
      rec('FBXVersion', [I(FBX_VERSION)]),
      rec('EncryptionType', [I(0)]),
      rec('CreationTimeStamp', [], [
        rec('Version', [I(1000)]),
        rec('Year', [I(ts.getFullYear())]), rec('Month', [I(ts.getMonth() + 1)]), rec('Day', [I(ts.getDate())]),
        rec('Hour', [I(ts.getHours())]), rec('Minute', [I(ts.getMinutes())]), rec('Second', [I(ts.getSeconds())]),
        rec('Millisecond', [I(ts.getMilliseconds())]),
      ]),
      rec('Creator', [S('UniVicoustic Ceiling Configurator')]),
    ]),
    rec('FileId', [R(FILE_ID)]),
    rec('CreationTime', [S(TIME_ID)]),
    rec('Creator', [S('UniVicoustic Ceiling Configurator')]),
    rec('GlobalSettings', [], [
      rec('Version', [I(1000)]),
      rec('Properties70', [], [
        // Z up, Y the plan's depth, X across, right-handed: 3ds Max's own axes
        P('UpAxis', 'int', 'Integer', '', I(2)),
        P('UpAxisSign', 'int', 'Integer', '', I(1)),
        P('FrontAxis', 'int', 'Integer', '', I(1)),
        P('FrontAxisSign', 'int', 'Integer', '', I(-1)),
        P('CoordAxis', 'int', 'Integer', '', I(0)),
        P('CoordAxisSign', 'int', 'Integer', '', I(1)),
        P('OriginalUpAxis', 'int', 'Integer', '', I(2)),
        P('OriginalUpAxisSign', 'int', 'Integer', '', I(1)),
        // centimetres per unit: a unit is a millimetre
        P('UnitScaleFactor', 'double', 'Number', '', D(0.1)),
        P('OriginalUnitScaleFactor', 'double', 'Number', '', D(0.1)),
        P('AmbientColor', 'ColorRGB', 'Color', '', D(0), D(0), D(0)),
        P('DefaultCamera', 'KString', '', '', S('Producer Perspective')),
        P('TimeMode', 'enum', '', '', I(11)),
        P('TimeSpanStart', 'KTime', 'Time', '', L(0)),
        P('TimeSpanStop', 'KTime', 'Time', '', L(46186158000)),
        P('CustomFrameRate', 'double', 'Number', '', D(-1)),
      ]),
    ]),
    rec('Documents', [], [
      rec('Count', [I(1)]),
      rec('Document', [L(999999), S(ncName(title, 'Scene')), S('Scene')], [
        rec('Properties70', [], [
          P('SourceObject', 'object', '', ''),
          P('ActiveAnimStackName', 'KString', '', '', S('')),
        ]),
        rec('RootNode', [L(0)]),
      ]),
    ]),
    rec('Definitions', [], [
      rec('Version', [I(100)]),
      rec('Count', [I(1 + types.reduce((a, [, n]) => a + n, 0))]),
      rec('ObjectType', [S('GlobalSettings')], [rec('Count', [I(1)])]),
      ...types.map(([type, n]) => rec('ObjectType', [S(type)], [rec('Count', [I(n)])])),
    ]),
    rec('Objects', [], objects),
    rec('Connections', [], links.map(([kind, child, parent, prop]) => rec('C', [S(kind), L(child), L(parent), ...(prop ? [S(prop)] : [])]))),
    rec('Takes', [], [rec('Current', [S('')])]),
  ]
}

/** The ceiling's FBX bytes. */
export const fbxBytes = (model, opts) => fbxFile(fbxRecords(model, opts))

// ---------------------------------------------------------------------------
// the download
// ---------------------------------------------------------------------------

/**
 * Walk the scene, write the file with its pictures inside, hand it to the
 * browser. Resolves to the filename and how many sets were left out because
 * their model had not loaded yet.
 */
export async function downloadMaxFbx() {
  const scene = currentPlanScene()
  if (!scene) throw new Error('the 3D view is not ready yet')
  const s = useStore.getState()
  if (!s.items.length) throw new Error('nothing placed yet')
  // A frame for the menu's "Preparing…" to be drawn before the work starts.
  await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)))
  const room = s.room()
  const model = sketchupModel(s.items, room, setRoots(scene))
  if (!model.sets.length) throw new Error('the models are still loading')
  const pictures = new Map()
  for (const im of model.images) pictures.set(im.id, await jpegOf(im))
  const base = sheetFilename(room, new Date(), 'fbx').replace(/\.fbx$/, '')
  const bytes = fbxBytes(model, { now: new Date(), title: base, pictures })
  const name = `${base}-3dsmax.fbx`
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return { name, left: model.left, sets: model.sets.length }
}
