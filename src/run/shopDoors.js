// The Scoop Shop's front doors: a pair of automatic sliding glass doors in the front doorway
// (customers are served at the window, so only staff come in). They stay shut and solid,
// slide apart into the wall when the player comes near, and close again behind them. Also
// the STAFF ONLY sign over the back EXIT door outside (the front one is in shop.js).
import { Group, Mesh, MeshStandardMaterial } from 'three'
import { RAPIER, addFixed } from '../physics.js'
import { GEO, OX, OZ, mat, sign } from './kit.js'
import { paintShopSign } from './paint.js'
import { EXIT, FLOOR } from './interior.js'
import { PLAZA_TOP } from './freezer.js'
import { DOOR, SHOP } from './shop.js'

const NEAR = 3.2 // m from the doorway centre that opens the doors

export function buildShopDoors(scene, updates, { sfx, getPlayer }) {
  const x = SHOP.x1 - 0.25 // middle of the front wall's thickness
  const base = PLAZA_TOP - 0.05
  const lw = DOOR.w / 2
  const h = DOOR.h - 0.04
  const frame = mat('#ff7fb0', { roughness: 0.5 })
  const handle = mat('#d9dde4', { roughness: 0.3, metalness: 0.7 })
  const glass = new MeshStandardMaterial({ color: '#9fd6f5', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false })

  const part = (g, m, sx, sy, sz, px, py, pz) => {
    const o = new Mesh(GEO.box, m)
    o.scale.set(sx, sy, sz)
    o.position.set(px, py, pz)
    o.castShadow = m !== glass
    g.add(o)
  }
  // One leaf, built round its meeting edge (z 0) and extending toward `side` (-1 / +1).
  const leaf = (side) => {
    const g = new Group()
    const c = (side * lw) / 2 // leaf centre (z)
    const F = 0.1
    part(g, frame, 0.1, F, lw, 0, h - F / 2, c) // top rail
    part(g, frame, 0.1, 0.32, lw, 0, 0.16, c) // kick rail
    part(g, frame, 0.1, h, F, 0, h / 2, side * (lw - F / 2)) // hinge-side stile
    part(g, frame, 0.1, h, F, 0, h / 2, side * (F / 2)) // meeting stile
    part(g, glass, 0.03, h - F - 0.32, lw - 2 * F, 0, 0.32 + (h - F - 0.32) / 2, c)
    part(g, handle, 0.22, 1.1, 0.05, 0, 1.15, side * 0.2) // pull bar (both faces)
    g.position.set(OX + x, base, OZ + DOOR.z)
    scene.add(g)
    return g
  }
  const leaves = [leaf(-1), leaf(1)]
  const col = addFixed(RAPIER.ColliderDesc.cuboid(0.1, DOOR.h / 2, DOOR.w / 2), { x: OX + x, y: base + DOOR.h / 2, z: OZ + DOOR.z })

  // The outer wall is solid behind the EXIT frame, so its outside face gets a shut door
  // panel (grey leaf, small window, push bar) for the sign to sit over.
  const back = new Group()
  back.position.set(OX + EXIT.x, FLOOR, OZ + SHOP.z1 + 0.05)
  part(back, mat('#8c97a8', { roughness: 0.5 }), EXIT.w - 0.04, EXIT.h - 0.04, 0.06, 0, EXIT.h / 2, 0)
  part(back, mat('#1b2a55', { roughness: 0.2 }), 0.45, 0.6, 0.08, -0.15, EXIT.h * 0.68, 0)
  part(back, mat('#5f6a7c', { roughness: 0.4, metalness: 0.4 }), EXIT.w - 0.1, 0.42, 0.08, 0, 0.25, 0)
  part(back, handle, 0.6, 0.06, 0.12, 0.18, 1.1, 0.02)
  scene.add(back)
  sign(scene, paintShopSign('STAFF ONLY', { bg: '#e3262e', stroke: '#5a0a0a', w: 512, h: 128 }), 1.8, 0.45, EXIT.x, FLOOR + EXIT.h + 0.6, SHOP.z1, { ry: 0, edge: '#ffffff', depth: 0.05 })

  let k = 0 // 0 shut .. 1 open
  let open = false
  updates.push((dt) => {
    const p = getPlayer()
    const near = Math.hypot(p.x - (OX + x), p.z - (OZ + DOOR.z)) < NEAR
    if (near !== open) {
      open = near
      sfx.door(near)
    }
    k += ((near ? 1 : 0) - k) * Math.min(1, dt * (near ? 7 : 4))
    const slide = k * (lw - 0.12) // into the wall pockets either side
    leaves[0].position.z = OZ + DOOR.z - slide
    leaves[1].position.z = OZ + DOOR.z + slide
    col.setEnabled(k < 0.35)
  })
}
