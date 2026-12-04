// Scenery props for the lobby: cars, trees, pines, palms, street lamps, benches,
// crates, umbrellas. Everything shares a handful of cached materials so the whole
// static set bakes (bake.js) down to a few draw calls. Builders take a parent
// group and add colliders where the player could bump into them.
import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
} from 'three'
import { put, solidBox, solidPole } from '../propkit.js'
import { paintCrate } from '../textures.js'

const mats = new Map()
// One cached standard material per (colour, options) pair.
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts)
  let m = mats.get(key)
  if (!m) mats.set(key, (m = new MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, ...opts })))
  return m
}

// Unit geometries, scaled per use through the mesh scale (bake applies it).
export const GEO = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(1, 1, 1, 14),
  cyl8: new CylinderGeometry(1, 1, 1, 8),
  ico: new IcosahedronGeometry(1, 1),
  ico2: new IcosahedronGeometry(1, 2),
  sphere: new SphereGeometry(1, 16, 12),
  cone: new ConeGeometry(1, 1, 12),
}

export function box(parent, w, h, d, material, x, y, z, ry = 0) {
  const m = put(parent, GEO.box, material, x, y, z)
  m.scale.set(w, h, d)
  m.rotation.y = ry
  return m
}
export function cyl(parent, r, h, material, x, y, z, geo = GEO.cyl) {
  const m = put(parent, geo, material, x, y, z)
  m.scale.set(r, h, r)
  return m
}

// --- Cars: boxy cartoon sedans --------------------------------------------------
const glass = () => mat('#22324f', { roughness: 0.15, metalness: 0.3 })
export function buildCar(color, { collide = true } = {}) {
  const g = new Group()
  const body = mat(color, { roughness: 0.35, metalness: 0.15 })
  const dark = mat('#20232b', { roughness: 0.8 })
  box(g, 2.1, 0.62, 4.4, body, 0, 0.62, 0) // lower body
  box(g, 2.14, 0.16, 4.46, dark, 0, 0.34, 0) // bumper line
  box(g, 1.86, 0.62, 2.2, glass(), 0, 1.22, -0.15) // cabin glass
  box(g, 1.9, 0.1, 2.0, body, 0, 1.56, -0.15) // roof
  box(g, 0.12, 0.6, 0.12, body, 0.88, 1.22, -1.2) // pillars
  box(g, 0.12, 0.6, 0.12, body, -0.88, 1.22, -1.2)
  box(g, 0.12, 0.6, 0.12, body, 0.88, 1.22, 0.9)
  box(g, 0.12, 0.6, 0.12, body, -0.88, 1.22, 0.9)
  const tyre = mat('#18191d', { roughness: 0.9 })
  const hub = mat('#c9ced8', { roughness: 0.3, metalness: 0.6 })
  for (const [x, z] of [[1, 1.4], [-1, 1.4], [1, -1.4], [-1, -1.4]]) {
    const w = cyl(g, 0.4, 0.34, tyre, x, 0.4, z)
    w.rotation.z = Math.PI / 2
    const h = cyl(g, 0.22, 0.36, hub, x * 1.01, 0.4, z, GEO.cyl8)
    h.rotation.z = Math.PI / 2
  }
  const head = mat('#fff7d6', { emissive: '#fff2b0', emissiveIntensity: 0.6 })
  const tail = mat('#ff2a2a', { emissive: '#ff1010', emissiveIntensity: 0.5 })
  box(g, 0.5, 0.18, 0.06, head, 0.65, 0.72, -2.21)
  box(g, 0.5, 0.18, 0.06, head, -0.65, 0.72, -2.21)
  box(g, 0.5, 0.16, 0.06, tail, 0.65, 0.74, 2.21)
  box(g, 0.5, 0.16, 0.06, tail, -0.65, 0.74, 2.21)
  g.userData.collide = collide
  return g
}
// Parked car with a collider (world position + yaw).
export function parkCar(parent, color, x, z, yaw) {
  const car = buildCar(color)
  car.position.set(x, 0, z)
  car.rotation.y = yaw
  parent.add(car)
  solidBox(1.1, 0.9, 2.25, x, 0.9, z, yaw)
  return car
}

// --- Trees ------------------------------------------------------------------------
// Round cartoon tree: tapered trunk, a cluster of lumpy foliage balls.
export function buildTree(parent, x, z, s = 1, rand = Math.random) {
  const g = new Group()
  const bark = mat('#7a4a2a', { roughness: 0.9, flatShading: true })
  const leafA = mat('#4f9a3a', { roughness: 0.85, flatShading: true })
  const leafB = mat('#5fae44', { roughness: 0.85, flatShading: true })
  const trunk = put(g, new CylinderGeometry(0.28, 0.42, 1, 7), bark, 0, 1.6 * s, 0)
  trunk.scale.set(s, 3.2 * s, s)
  const balls = [[0, 4.4, 0, 1.9], [1.1, 4.0, 0.4, 1.4], [-1.0, 4.1, -0.3, 1.5], [0.2, 5.4, 0.2, 1.4], [-0.3, 4.0, 1.0, 1.3], [0.4, 4.2, -1.0, 1.3]]
  for (const [bx, by, bz, br] of balls) {
    const r = br * (0.85 + rand() * 0.3) * s
    const b = put(g, GEO.ico, rand() < 0.5 ? leafA : leafB, bx * s, by * s, bz * s)
    b.scale.set(r, r * 0.9, r)
    b.rotation.set(rand() * 3, rand() * 3, 0)
  }
  g.position.set(x, 0, z)
  parent.add(g)
  solidPole(0.45 * s, 3 * s, x, z)
  return g
}

// Blocky voxel pine (the far hills).
export function buildPine(parent, x, z, s = 1) {
  const g = new Group()
  const bark = mat('#5d3b22', { roughness: 0.9 })
  const dark = mat('#2f6b3a', { roughness: 0.9 })
  const light = mat('#3c8046', { roughness: 0.9 })
  box(g, 0.6 * s, 1.6 * s, 0.6 * s, bark, 0, 0.8 * s, 0)
  const tiers = [[3.4, 1.4, 2.2], [2.6, 1.3, 3.4], [1.8, 1.2, 4.5], [1.0, 1.0, 5.5]]
  tiers.forEach(([w, h, y], i) => box(g, w * s, h * s, w * s, i % 2 ? light : dark, 0, y * s, 0))
  g.position.set(x, 0, z)
  g.rotation.y = Math.random() * Math.PI
  parent.add(g)
  solidPole(0.5 * s, 3 * s, x, z)
}

// Palm: a leaning segmented trunk and drooping fronds.
export function buildPalm(parent, x, z, s = 1, yaw = 0) {
  const g = new Group()
  const bark = mat('#9b7448', { roughness: 0.9, flatShading: true })
  const ring = mat('#7d5a35', { roughness: 0.9, flatShading: true })
  const frond = mat('#3f9a3c', { roughness: 0.8, flatShading: true, side: 2 })
  let px = 0
  let py = 0
  for (let i = 0; i < 7; i++) {
    const seg = put(g, GEO.cyl8, i % 2 ? ring : bark, px, py + 0.5 * s, 0)
    seg.scale.set((0.3 - i * 0.02) * s, 1.05 * s, (0.3 - i * 0.02) * s)
    seg.rotation.z = -0.06 * i
    px += 0.06 * i * s
    py += 1 * s
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const f = new Group()
    f.position.set(px, py, 0)
    f.rotation.y = a
    const leaf = box(f, 0.9 * s, 0.06 * s, 3.2 * s, frond, 0, -0.5 * s, 1.5 * s)
    leaf.rotation.x = 0.45
    g.add(f)
  }
  const nut = mat('#5a3d1f')
  for (let i = 0; i < 3; i++) put(g, GEO.sphere, nut, px + Math.cos(i * 2) * 0.3 * s, py - 0.3 * s, Math.sin(i * 2) * 0.3 * s).scale.setScalar(0.22 * s)
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  parent.add(g)
  solidPole(0.4 * s, 4 * s, x, z)
}

// --- Street lamp: dark pole, arm and a lamp head whose underside glows at night ---------
export const lampBulb = new MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffd890', emissiveIntensity: 0.4, roughness: 0.4 })
export function buildLamp(parent, x, z, yaw) {
  const g = new Group()
  const metal = mat('#3a3f4c', { roughness: 0.5, metalness: 0.5 })
  cyl(g, 0.16, 7, metal, 0, 3.5, 0, GEO.cyl8)
  cyl(g, 0.3, 0.5, metal, 0, 0.25, 0, GEO.cyl8)
  box(g, 0.16, 0.16, 2.2, metal, 0, 6.9, 1.0)
  box(g, 0.9, 0.3, 1.5, metal, 0, 6.85, 2.1)
  box(g, 0.75, 0.06, 1.3, lampBulb, 0, 6.68, 2.1)
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  parent.add(g)
  solidPole(0.25, 7, x, z)
}

// --- Bench, crate, beach umbrella -----------------------------------------------------
export function buildBench(parent, x, z, yaw) {
  const g = new Group()
  const wood = mat('#b5793f', { roughness: 0.8 })
  const iron = mat('#2d3038', { roughness: 0.5, metalness: 0.4 })
  for (let i = 0; i < 3; i++) box(g, 2.4, 0.08, 0.22, wood, 0, 0.55, -0.25 + i * 0.25)
  for (let i = 0; i < 2; i++) box(g, 2.4, 0.22, 0.06, wood, 0, 0.85 + i * 0.28, 0.38).rotation.x = -0.15
  for (const sx of [-1, 1]) box(g, 0.08, 0.6, 0.7, iron, sx * 1.05, 0.3, 0.05)
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  parent.add(g)
  solidBox(1.25, 0.5, 0.45, x, 0.5, z, yaw)
}

let crateMat = null
export function buildCrate(parent, x, y, z, s = 1.4, yaw = 0, collide = true) {
  if (!crateMat) {
    const t = new CanvasTexture(paintCrate(256).color)
    t.colorSpace = SRGBColorSpace
    crateMat = new MeshStandardMaterial({ map: t, roughness: 0.85 })
  }
  box(parent, s, s, s, crateMat, x, y + s / 2, z, yaw)
  if (collide) solidBox(s / 2, s / 2, s / 2, x, y + s / 2, z, yaw)
}

export function buildUmbrella(parent, x, z, color) {
  const g = new Group()
  cyl(g, 0.06, 3, mat('#eeeeee'), 0, 1.5, 0, GEO.cyl8)
  const top = put(g, new ConeGeometry(1.8, 0.7, 8, 1, true), mat(color, { side: 2, flatShading: true }), 0, 3.0, 0)
  top.rotation.y = Math.PI / 8
  g.position.set(x, 0, z)
  parent.add(g)
}

// --- Traffic barrier / bollard ------------------------------------------------------
export function buildBollard(parent, x, z) {
  cyl(parent, 0.18, 0.9, mat('#ffcd1c'), x, 0.45, z, GEO.cyl8)
  cyl(parent, 0.19, 0.12, mat('#1b1b22'), x, 0.6, z, GEO.cyl8)
}
