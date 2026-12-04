// Small shared models for the shop, each merged into ONE vertex-coloured mesh (one draw
// call; geometry + material can also feed an InstancedMesh): an ice cream tub, a waffle
// cone with 0-3 scoops, a blender head and the hand scoop tool.
import { ConeGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry } from 'three'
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
    const s = put(g, new SphereGeometry(0.15 - i * 0.012, 14, 10), CREAM, 0, 0.5 + i * 0.17, 0)
    s.scale.y = 0.85
  }
  return colouredMesh(g)
}
// One scoop ball (for the scoop tool and flights), radius 1.
export function scoopBall() {
  const g = new Group()
  put(g, new SphereGeometry(1, 16, 12), CREAM, 0, 0, 0)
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

// The hand scoop: black handle, silver neck and bowl. Origin at the bowl, handle along +Z.
export function scoopTool() {
  const g = new Group()
  put(g, new SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#d7dbe2', 0, 0.1, 0, 1, 1, 1, { metalness: 0.6, roughness: 0.25 })
  const neck = put(g, new CylinderGeometry(0.03, 0.035, 0.32, 8), '#d7dbe2', 0, 0.16, 0.22, 1, 1, 1, { metalness: 0.6, roughness: 0.25 })
  neck.rotation.x = Math.PI / 2 - 0.35
  const handle = put(g, GEO.box, '#1b1d24', 0, 0.3, 0.62, 0.1, 0.1, 0.55)
  handle.rotation.x = -0.35
  return colouredMesh(g)
}
// (Customers and anomalies are rigged models in anomalies.js.)
