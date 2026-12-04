// Small shared models for the shop, each merged into ONE vertex-coloured mesh (one draw
// call; geometry + material can also feed an InstancedMesh): an ice cream tub, a waffle
// cone with 0-3 scoops, a blender head and the hand scoop tool.
import { BufferAttribute, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { colouredMesh } from './bakeTown.js'
import { GEO, mat } from './kit.js'

const put = (g, geo, color, x, y, z, sx = 1, sy = sx, sz = sx, opts = {}) => {
  const m = new Mesh(geo, mat(color, opts))
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  g.add(m)
  return m
}
const CREAM = '#f6ecd6'

// Ice cream tub (what the blender makes): white tub, pink band, a dome of cream. ~0.5 m.
export function tubModel() {
  const g = new Group()
  put(g, new CylinderGeometry(0.24, 0.2, 0.3, 16), '#f4f4f2', 0, 0.15, 0)
  put(g, new CylinderGeometry(0.245, 0.235, 0.09, 16), '#ff7fb0', 0, 0.17, 0)
  const top = put(g, new SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), CREAM, 0, 0.29, 0)
  top.scale.y = 0.55
  return colouredMesh(g)
}

// Waffle cone with `scoops` scoops, origin at the cone's tip. ~0.75 m tall with 3 scoops.
export function coneModel(scoops = 3) {
  const g = new Group()
  const c = put(g, new ConeGeometry(0.13, 0.42, 12), '#d99a4e', 0, 0.21, 0)
  c.rotation.x = Math.PI
  put(g, new TorusGeometry(0.125, 0.025, 6, 14), '#c4823a', 0, 0.42, 0).rotation.x = Math.PI / 2
  for (let i = 0; i < scoops; i++) {
    const s = put(g, lumpyBallGeometry(2, i + 1), CREAM, 0, 0.5 + i * 0.17, 0, 0.15 - i * 0.012)
    s.scale.y *= 0.88
    s.rotation.y = i * 1.9
  }
  return colouredMesh(g)
}

// A hand-scooped ball, radius ~1: rolled folds (the curl of a real scoop) running around
// the X axis, soft lumps, a slightly flattened base with a little skirt where it was
// pressed out of the scoop. Vertex colours shade the creases (multiply the flavour colour).
// detail 2 = 320 tris (cones on the line), 4 = the hero ball in the scoop.
const lumpyCache = new Map()
export function lumpyBallGeometry(detail = 3, seed = 1) {
  const key = `${detail}:${seed}`
  if (lumpyCache.has(key)) return lumpyCache.get(key)
  let geo = new IcosahedronGeometry(1, detail)
  geo.deleteAttribute('normal')
  geo.deleteAttribute('uv')
  geo = mergeVertices(geo)
  const pos = geo.attributes.position
  const col = new Float32Array(pos.count * 3)
  const n = new Vector3()
  const a = seed * 1.37
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize()
    const roll = Math.atan2(n.y, n.z) // angle around the curl axis
    const fold = Math.sin(roll * 4 + n.x * 2.2 + a) * Math.max(0, 1 - Math.abs(n.x) * 0.9)
    const lump = Math.sin(n.x * 5.1 + a) * Math.sin(n.y * 4.3 - a * 0.7) * Math.sin(n.z * 4.7 + a * 1.3)
    const fine = Math.sin(n.x * 13 + n.y * 11 + a) * Math.sin(n.z * 12 - n.y * 9)
    let r = 1 + fold * 0.055 + lump * 0.05 + fine * 0.012
    if (n.y < -0.25) r *= 1 - (-0.25 - n.y) * 0.32 // flattened base
    r += Math.exp(-Math.pow((n.y + 0.42) / 0.09, 2)) * 0.07 // the skirt
    pos.setXYZ(i, n.x * r, n.y * r, n.z * r)
    const crease = Math.min(1, Math.max(0, -fold * 0.8 - lump * 0.4 + 0.25))
    const shade = 1 - crease * 0.16 - (n.y < 0 ? -n.y * 0.06 : 0)
    col[i * 3] = shade
    col[i * 3 + 1] = shade * 0.985
    col[i * 3 + 2] = shade * 0.96
  }
  geo.setAttribute('color', new BufferAttribute(col, 3))
  geo.computeVertexNormals()
  lumpyCache.set(key, geo)
  return geo
}

// One scoop ball (for the scoop tool and flights), radius 1.
export function scoopBall() {
  const g = new Group()
  put(g, lumpyBallGeometry(3, 1), CREAM, 0, 0, 0)
  return colouredMesh(g)
}

// Blender head: black / white striped drum, a dome, a shaft and a whisk. Origin at the
// drum centre; the whisk hangs ~1.3 m below.
export function blenderHead(s = 1) {
  const g = new Group()
  for (let i = 0; i < 6; i++) put(g, new CylinderGeometry(0.55 * s, 0.55 * s, 0.16 * s, 20), i % 2 ? '#f2f2f2' : '#22242c', 0, (-0.4 + i * 0.16) * s, 0)
  put(g, new SphereGeometry(0.5 * s, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f2f2f2', 0, 0.48 * s, 0).scale.y = 0.4
  put(g, new CylinderGeometry(0.05 * s, 0.05 * s, 1.0 * s, 8), '#c9ccd3', 0, -0.95 * s, 0)
  for (let i = 0; i < 3; i++) {
    const w = put(g, GEO.box, '#c9ccd3', 0, -1.35 * s, 0, 0.36 * s, 0.32 * s, 0.03 * s)
    w.rotation.y = (i * Math.PI) / 3
  }
  return colouredMesh(g)
}

// The hand scoop, built for close-ups (separate materials, not merged): a brushed steel
// bowl with a rolled rim and the thin release blade sweeping inside it, a swan neck, the
// thumb lever on its coil spring, a contoured rubber handle with grip rings, a pink
// shop-brand band and a steel end cap with a hanging loop. Origin at the bowl's centre
// (opening up, inner bottom at y = -0.15); the handle runs up and back along +Z.
// Returns a Group; .userData.blade / .lever are the parts the scoop animation moves.
export function scoopTool() {
  const g = new Group()
  const steel = new MeshStandardMaterial({ color: '#e6eaf0', metalness: 0.92, roughness: 0.2 })
  const steelIn = new MeshStandardMaterial({ color: '#cfd4dc', metalness: 0.85, roughness: 0.32, side: DoubleSide })
  const rubber = new MeshStandardMaterial({ color: '#1c1e25', roughness: 0.75 })
  const grip = new MeshStandardMaterial({ color: '#2e313c', roughness: 0.6 })
  const brand = new MeshStandardMaterial({ color: '#ff6fa0', roughness: 0.45 })
  const add = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    o.castShadow = true
    g.add(o)
    return o
  }
  // Bowl: outer shell + inner surface (slightly smaller, double-sided) + rolled rim.
  add(new SphereGeometry(0.16, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel)
  add(new SphereGeometry(0.152, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steelIn)
  add(new TorusGeometry(0.156, 0.008, 8, 48), steel).rotation.x = Math.PI / 2
  // Release blade: a thin arc hugging the inside of the bowl, pivoting on the Y axis.
  const blade = new Group()
  const arc = new Mesh(new TorusGeometry(0.146, 0.006, 6, 28, Math.PI), steel)
  arc.rotation.set(0, Math.PI / 2, Math.PI)
  arc.castShadow = true
  blade.add(arc)
  const hub = new Mesh(new CylinderGeometry(0.012, 0.012, 0.03, 10), steel)
  hub.position.y = -0.146
  blade.add(hub)
  g.add(blade)
  // Swan neck from the rim up to the handle.
  const neckPath = new CatmullRomCurve3([new Vector3(0, -0.005, 0.15), new Vector3(0, 0.03, 0.24), new Vector3(0, 0.09, 0.33), new Vector3(0, 0.13, 0.42)])
  add(new TubeGeometry(neckPath, 20, 0.02, 10), steel)
  add(new SphereGeometry(0.022, 12, 8), steel, 0, -0.005, 0.15)
  // Handle axis: from H0 up and back.
  const dir = new Vector3(0, Math.sin(0.4), Math.cos(0.4))
  const H0 = new Vector3(0, 0.13, 0.42)
  const along = (d) => H0.clone().addScaledVector(dir, d)
  const orient = (o) => o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir)
  // Ferrule (steel collar) where the neck enters the handle.
  orient(add(new CylinderGeometry(0.034, 0.03, 0.06, 20), steel, ...along(0.02).toArray()))
  // Contoured rubber handle (lathe profile: waist, palm bulge, flared end).
  const prof = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const r = 0.036 + Math.sin(t * Math.PI) * 0.014 - Math.exp(-Math.pow((t - 0.18) / 0.08, 2)) * 0.006 + Math.pow(t, 6) * 0.01
    prof.push(new Vector2(r, t * 0.5))
  }
  orient(add(new LatheGeometry(prof, 24), rubber, ...along(0.05).toArray()))
  for (let i = 0; i < 6; i++) {
    const t = 0.32 + i * 0.045
    const ring = add(new TorusGeometry(0.047 + Math.sin(((t - 0.05) / 0.5) * Math.PI) * 0.003, 0.0045, 6, 24), grip, ...along(t).toArray())
    ring.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir)
  }
  orient(add(new CylinderGeometry(0.042, 0.042, 0.03, 24), brand, ...along(0.12).toArray()))
  // End cap + hanging loop.
  orient(add(new SphereGeometry(0.047, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel, ...along(0.55).toArray()))
  const loop = add(new TorusGeometry(0.03, 0.006, 6, 20), steel, ...along(0.6).toArray())
  loop.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(1, 0, 0))
  // Thumb lever on top of the handle + its coil spring.
  const lever = new Group()
  lever.position.copy(along(0.06)).add(new Vector3(0, 0.045, -0.01))
  const lv = new Mesh(new CylinderGeometry(0.014, 0.018, 0.12, 10), steel)
  lv.rotation.x = Math.PI / 2 - 0.4
  lv.position.set(0, 0.0, 0.05)
  lv.castShadow = true
  lever.add(lv)
  const pad = new Mesh(new SphereGeometry(0.022, 12, 8), brand)
  pad.scale.set(1, 0.55, 1.3)
  pad.position.set(0, 0.024, 0.105)
  lever.add(pad)
  g.add(lever)
  const coil = []
  for (let i = 0; i <= 64; i++) {
    const t = i / 64
    const a = t * Math.PI * 2 * 6
    coil.push(new Vector3(Math.cos(a) * 0.016, -0.01 + Math.sin(a) * 0.016, t * 0.08))
  }
  const spring = add(new TubeGeometry(new CatmullRomCurve3(coil), 96, 0.0028, 5), steel, ...along(0.0).toArray())
  spring.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir)
  spring.position.y += 0.035
  g.userData.blade = blade
  g.userData.lever = lever
  return g
}
// (Customers and anomalies are rigged models in anomalies.js.)
