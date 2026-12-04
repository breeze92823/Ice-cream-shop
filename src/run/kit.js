// Building kit for the town. Everything is placed in TOWN coordinates (metres from
// RUN.origin); these helpers add the origin, so the town code reads like a floor plan.
//
// Z-fighting rules every builder here follows:
//  - no two surfaces share a plane: a piece mounted on a wall (sign, door, window,
//    trim) always stands proud of it by >= 4 cm, and ground layers differ in height by
//    >= 2 cm (flat decals also get a polygon offset)
//  - textured boxes get per-face UVs in metres (uvBox), so one shared texture tiles at
//    the same scale on every face: no stretched faces and no need for overlaid planes.
import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three'
import { RUN } from '../config.js'
import { RAPIER, addFixed } from '../physics.js'
import { solidBox, solidPole, yawQuat } from '../propkit.js'
import { GEO, box as lobbyBox, cyl as lobbyCyl, mat } from '../lobby/props.js'
import { fontReady } from '../propkit.js'

export const OX = RUN.origin.x
export const OZ = RUN.origin.z
export { mat, GEO }

// Box / cylinder at town (x, z); y is the centre height. `solid` adds a matching collider.
export function blk(parent, w, h, d, material, x, y, z, { ry = 0, solid = false, shadow = true } = {}) {
  const m = lobbyBox(parent, w, h, d, material, OX + x, y, OZ + z, ry)
  if (!shadow) m.castShadow = false
  if (solid) solidBox(w / 2, h / 2, d / 2, OX + x, y, OZ + z, ry)
  return m
}
export function cyl(parent, r, h, material, x, y, z, { geo = GEO.cyl, solid = false } = {}) {
  const m = lobbyCyl(parent, r, h, material, OX + x, y, OZ + z, geo)
  if (solid) solidPole(r, y + h / 2, OX + x, OZ + z)
  return m
}
export const solid = (hx, hy, hz, x, y, z, yaw = 0) => solidBox(hx, hy, hz, OX + x, y, OZ + z, yaw)
export const pole = (r, h, x, z) => solidPole(r, h, OX + x, OZ + z)
export function rotatedSolid(hx, hy, hz, x, y, z, q) {
  addFixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz), { x: OX + x, y, z: OZ + z }, q)
}
export { yawQuat }

// Repeating texture from a canvas. Colour maps are sRGB.
export function tex(canvas, { srgb = true, anisotropy = 8 } = {}) {
  const t = new CanvasTexture(canvas)
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = anisotropy
  if (srgb) t.colorSpace = SRGBColorSpace
  return t
}

// BoxGeometry whose UVs run in metres / `tile` on every face (tileV defaults to tile).
export function uvBox(w, h, d, tile, tileV = tile) {
  const g = new BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  // Faces: +x, -x, +y, -y, +z, -z (4 vertices each). Size along u / v per face.
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) {
    const [du, dv] = dims[f]
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i
      uv.setXY(k, (uv.getX(k) * du) / tile, (uv.getY(k) * dv) / tileV)
    }
  }
  return g
}

// A textured box (shared material, metre UVs) at town (x, z), y = centre.
export function tbox(parent, w, h, d, material, x, y, z, { tile = 4, tileV = tile, ry = 0, solid = false, shadow = true } = {}) {
  const m = new Mesh(uvBox(w, h, d, tile, tileV), material)
  m.position.set(OX + x, y, OZ + z)
  m.rotation.y = ry
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  if (solid) solidBox(w / 2, h / 2, d / 2, OX + x, y, OZ + z, ry)
  return m
}

// A ground layer: a slab from (x0, z0) to (x1, z1) whose top is at `top`, `depth` thick.
export function slab(parent, x0, x1, z0, z1, top, material, { tile = 4, depth = 0.6, collide = true } = {}) {
  const w = x1 - x0
  const d = z1 - z0
  const m = tbox(parent, w, depth, d, material, (x0 + x1) / 2, top - depth / 2, (z0 + z1) / 2, { tile, shadow: false })
  m.userData.noShadow = true
  if (collide) solidBox(w / 2, depth / 2, d / 2, OX + (x0 + x1) / 2, top - depth / 2, OZ + (z0 + z1) / 2)
  return m
}

// Flat decal lying on the ground (markings, chevrons): polygon-offset toward the camera.
export function decalMat(options) {
  return new MeshStandardMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...options })
}
export function decal(parent, w, d, material, x, y, z, ry = 0) {
  const m = new Mesh(new PlaneGeometry(w, d), material)
  m.rotation.set(-Math.PI / 2, 0, ry)
  m.position.set(OX + x, y, OZ + z)
  m.receiveShadow = true
  m.userData.noShadow = true
  parent.add(m)
  return m
}

// A sign: a thin board whose front face carries a canvas ({ canvas, draw } or a canvas).
// The board faces +Z rotated by `ry` (ry = PI/2 faces +X). Its front sits `depth` in
// front of (x, z), so mount it with (x, z) ON the wall face and it stands proud of it.
const signCache = new Map()
export function sign(parent, painted, w, h, x, y, z, { ry = 0, depth = 0.12, edge = '#1b1f3a', emissive = 0 } = {}) {
  const p = painted.canvas ? painted : { canvas: painted }
  const t = tex(p.canvas)
  t.wrapS = t.wrapT = 1001 // ClampToEdge
  if (p.draw) {
    fontReady.then(() => {
      p.draw()
      t.needsUpdate = true
    })
  }
  // The face is its own plane 2 cm in front of the board (plus a polygon offset), so the
  // board bakes with the rest of the static set and each sign costs one draw call.
  const face = new MeshStandardMaterial({
    map: t,
    roughness: 0.55,
    emissive: emissive ? '#ffffff' : '#000000',
    emissiveMap: emissive ? t : null,
    emissiveIntensity: emissive,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  let side = signCache.get(edge)
  if (!side) signCache.set(edge, (side = mat(edge, { roughness: 0.6 })))
  const c = Math.cos(ry)
  const s = Math.sin(ry)
  const off = depth / 2 + 0.04 // the board stands proud of the wall
  const board = new Mesh(GEO.box, side)
  board.scale.set(w + 0.12, h + 0.12, depth)
  board.position.set(OX + x + s * off, y, OZ + z + c * off)
  board.rotation.y = ry
  board.castShadow = true
  board.receiveShadow = true
  parent.add(board)
  const front = off + depth / 2 + 0.02
  const m = new Mesh(new PlaneGeometry(w, h), face)
  m.position.set(OX + x + s * front, y, OZ + z + c * front)
  m.rotation.y = ry
  m.receiveShadow = true
  m.userData.noShadow = true
  m.userData.texture = t
  m.userData.painted = p
  parent.add(m) // bakes like the rest; the material (and its live texture) is kept
  return m
}

// Window / door pane mounted on a wall face at (x, z): a frame and glass, both proud of the wall.
export function pane(parent, w, h, x, y, z, { ry = 0, frame = '#ffffff', glass = '#3d6fa8', frameW = 0.14 } = {}) {
  const c = Math.cos(ry)
  const s = Math.sin(ry)
  const at = (o) => [x + s * o, z + c * o]
  const fm = mat(frame, { roughness: 0.5 })
  const gm = mat(glass, { roughness: 0.08, metalness: 0.4 })
  const [fx, fz] = at(0.08)
  blk(parent, w + frameW * 2, h + frameW * 2, 0.12, fm, fx, y, fz, { ry })
  const [gx, gz] = at(0.16)
  blk(parent, w, h, 0.04, gm, gx, y, gz, { ry, shadow: false })
  return { fm, gm }
}
