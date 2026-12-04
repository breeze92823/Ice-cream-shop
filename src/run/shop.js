// The ice cream shop's shell: teal clapboard walls (hollow: a doorway in the front, the
// serving window in the back; the room inside is interior.js), a pink trim band and white
// parapet, a striped awning over the doors and windows, the SCOOP SHOP sign, a giant cone
// on the roof, the ICE DROP hatch (sells raw ice), the ICE BELT hatch where the conveyor
// goes in, planters and an outdoor seating area. Front faces +X (the plaza).
import { ConeGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry } from 'three'
import { buildUmbrella } from '../lobby/props.js'
import { paintStripes, paintWaffle } from '../lobby/paint.js'
import { mulberry32 } from '../textures.js'
import { GEO, OX, OZ, blk, cyl, decal, decalMat, mat, pane, pole, sign, tbox, tex } from './kit.js'
import { paintNotice, paintShopSign, paintSiding } from './paint.js'
import { PLAZA_TOP } from './freezer.js'

export const SHOP = { x0: -56, x1: -34, z0: -16, z1: 10, h: 7.6 }
export const DROP = { x: -31.2, z: -8.5, r: 3.2 }
export const DOOR = { z: 1.6, w: 3.6, h: 3.5 } // front doorway (open)
export const WINDOW = { z: 0.3, w: 4.6, y0: 1.25, y1: 3.55 } // serving window in the back wall (faces the seaside patio)

export function buildShop(root, scene, updates) {
  const S = SHOP
  const cx = (S.x0 + S.x1) / 2
  const cz = (S.z0 + S.z1) / 2
  const W = S.x1 - S.x0
  const D = S.z1 - S.z0
  const front = S.x1 // wall face x
  const FACE = Math.PI / 2 // facing +X
  const siding = new MeshStandardMaterial({ map: tex(paintSiding('#4fb3b8')), roughness: 0.7 })
  const white = mat('#f7fbff', { roughness: 0.5 })
  const pink = mat('#ff7fb0', { roughness: 0.5 })
  const navy = mat('#1d3f8f', { roughness: 0.5 })

  // Body: four 0.5 m walls with a doorway in the front and the serving window in the back,
  // a roof slab, trim band, parapet and roof cap. The roof pieces cast no shadow, so the
  // sun lights the room inside (the walls still shade it).
  const base = PLAZA_TOP - 0.05
  const roofTop = base + S.h
  const wall = (w, h, d, x, y, z) => tbox(root, w, h, d, siding, x, y, z, { tile: 3, solid: true })
  const T = 0.5
  const fx = S.x1 - T / 2
  const bx = S.x0 + T / 2
  const dz0 = DOOR.z - DOOR.w / 2
  const dz1 = DOOR.z + DOOR.w / 2
  wall(T, S.h, dz0 - S.z0, fx, base + S.h / 2, (S.z0 + dz0) / 2)
  wall(T, S.h, S.z1 - dz1, fx, base + S.h / 2, (dz1 + S.z1) / 2)
  wall(T, roofTop - (base + DOOR.h), DOOR.w, fx, (roofTop + base + DOOR.h) / 2, DOOR.z)
  const wz0 = WINDOW.z - WINDOW.w / 2
  const wz1 = WINDOW.z + WINDOW.w / 2
  wall(T, S.h, wz0 - S.z0, bx, base + S.h / 2, (S.z0 + wz0) / 2)
  wall(T, S.h, S.z1 - wz1, bx, base + S.h / 2, (wz1 + S.z1) / 2)
  wall(T, WINDOW.y0 - base, WINDOW.w, bx, (WINDOW.y0 + base) / 2, WINDOW.z)
  wall(T, roofTop - WINDOW.y1, WINDOW.w, bx, (roofTop + WINDOW.y1) / 2, WINDOW.z)
  wall(W - 2 * T, S.h, T, cx, base + S.h / 2, S.z0 + T / 2)
  wall(W - 2 * T, S.h, T, cx, base + S.h / 2, S.z1 - T / 2)
  const roofPieces = [
    blk(root, W, 0.4, D, mat('#c9cfdb', { roughness: 0.9 }), cx, roofTop - 0.21, cz, { solid: true }),
    blk(root, W + 0.36, 0.55, D + 0.36, pink, cx, S.h - 0.35, cz),
    blk(root, W + 0.6, 0.5, D + 0.6, white, cx, S.h + 0.12, cz),
    blk(root, W - 0.6, 0.12, D - 0.6, mat('#9aa6bd', { roughness: 0.9 }), cx, S.h + 0.38, cz), // roof deck inside the parapet
  ]
  for (const m of roofPieces) m.userData.noShadow = true
  for (const [x, z] of [[S.x0, S.z0], [S.x1, S.z0], [S.x0, S.z1], [S.x1, S.z1]]) blk(root, 0.5, S.h, 0.5, white, x, PLAZA_TOP - 0.05 + S.h / 2, z) // corner boards
  // Base board along the front, either side of the doorway.
  blk(root, 0.14, 0.5, dz0 - S.z0 - 0.3, white, front + 0.07, PLAZA_TOP + 0.2, (S.z0 + 0.3 + dz0) / 2)
  blk(root, 0.14, 0.5, S.z1 - 0.3 - dz1, white, front + 0.07, PLAZA_TOP + 0.2, (dz1 + S.z1 - 0.3) / 2)
  // Doorway: pink frame round the opening and an OPEN sign.
  for (const z of [dz0 - 0.1, dz1 + 0.1]) blk(root, 0.22, DOOR.h + 0.1, 0.24, pink, front + 0.09, base + (DOOR.h + 0.1) / 2, z)
  blk(root, 0.22, 0.24, DOOR.w + 0.44, pink, front + 0.09, base + DOOR.h + 0.1, DOOR.z)
  blk(root, 0.52, 0.04, DOOR.w, mat('#8a9bb8', { roughness: 0.6, metalness: 0.3 }), fx, PLAZA_TOP + 0.02, DOOR.z) // threshold

  // --- Front, south to north: window, main doors, window, ice drop, ICE BELT hatch ---
  pane(root, 4.4, 2.4, front, 2.35, 6.9, { ry: FACE, frame: '#ffffff', glass: '#5d8fc4' })
  // STAFF ONLY over the doors (the EXIT door's is in shopDoors.js; customers order at the serving window round the back); the
  // OPEN! sign hangs in the big front window instead.
  const staff = paintShopSign('STAFF ONLY', { bg: '#e3262e', stroke: '#5a0a0a', w: 512, h: 128 })
  sign(root, staff, 2.0, 0.5, front + 0.04, base + DOOR.h + 0.72, DOOR.z, { ry: FACE, edge: '#ffffff', depth: 0.05 })
  sign(root, paintNotice('OPEN!', { bg: '#7cf05c', w: 256, h: 128 }), 1.2, 0.6, front + 0.22, 3.05, 6.9, { ry: FACE, depth: 0.03 })
  pane(root, 3.4, 2.4, front, 2.35, -3.4, { ry: FACE, frame: '#ffffff', glass: '#5d8fc4' })
  // ICE BELT hatch: the Ice Conveyor (conveyor.js, bought in a run) runs in through here.
  // A navy frame round a dark mouth hung with rubber flap strips, and a sign.
  const BZ = -14.4
  const beltTop = PLAZA_TOP + 1.0
  blk(root, 0.06, 1.55, 2.1, mat('#0d1a33', { roughness: 0.9 }), front + 0.03, beltTop + 0.7, BZ)
  for (const s of [-1, 1]) blk(root, 0.32, beltTop + 1.6 - PLAZA_TOP, 0.26, navy, front + 0.16, (PLAZA_TOP + beltTop + 1.6) / 2, BZ + s * 1.18)
  blk(root, 0.36, 0.32, 2.62, navy, front + 0.18, beltTop + 1.6, BZ)
  blk(root, 0.3, 0.1, 2.3, white, front + 0.17, beltTop - 0.24, BZ) // sill under the belt
  const flap = mat('#3a4157', { roughness: 0.7 })
  for (let i = 0; i < 6; i++) blk(root, 0.03, 1.3, 0.3, flap, front + 0.12, beltTop + 0.78, BZ - 0.85 + i * 0.34, { shadow: false })
  sign(root, paintShopSign('ICE BELT', { bg: '#ffb800', stroke: '#6b4100', w: 512, h: 160 }), 2.4, 0.75, front + 0.06, beltTop + 2.25, BZ, { ry: FACE, edge: '#6b4100' })

  // Ice drop: a blue hatch box on the wall with a dark mouth, a chute lip and a sign.
  const hatch = mat('#2f7fe8', { roughness: 0.45 })
  blk(root, 1.3, 2.6, 3.6, hatch, front + 0.62, PLAZA_TOP + 1.5, DROP.z, { solid: true })
  blk(root, 0.08, 1.2, 2.6, mat('#0d1a33', { roughness: 0.9 }), front + 1.31, 1.75, DROP.z)
  const lip = blk(root, 0.7, 0.12, 2.9, white, front + 1.5, 1.08, DROP.z)
  lip.rotation.z = -0.25
  blk(root, 1.45, 0.18, 3.75, navy, front + 0.62, PLAZA_TOP + 2.88, DROP.z)
  sign(root, paintShopSign('ICE DROP', { bg: '#2f7fe8', stroke: '#0d2a66', w: 512, h: 160 }), 3.2, 1.0, front + 1.27, 3.7, DROP.z, { ry: FACE, edge: '#0d2a66' })
  // Glowing drop zone on the ground (pulses).
  const ringMat = decalMat({ map: tex(paintRing()), color: '#7fd0ff', transparent: true, depthWrite: false, emissive: '#3fb8ff', emissiveIntensity: 0.6 })
  decal(root, DROP.r * 2.1, DROP.r * 2.1, ringMat, DROP.x, PLAZA_TOP + 0.03, DROP.z)

  // Awning over the doors and windows, with a scalloped valance.
  const stripes = tex(paintStripes('#ff7fb0', '#ffffff', 3))
  stripes.repeat.set(5, 1)
  const awningMat = new MeshStandardMaterial({ map: stripes, roughness: 0.7 })
  const aw = new Mesh(GEO.box, awningMat)
  aw.scale.set(2.2, 0.1, 15.6)
  aw.position.set(OX + front + 0.95, 4.35, OZ + 1.8)
  aw.rotation.z = -0.36
  aw.castShadow = aw.receiveShadow = true
  root.add(aw)
  blk(root, 0.08, 0.45, 15.6, pink, front + 2.0, 3.75, 1.8)
  for (let i = 0; i < 13; i++) {
    const sc = new Mesh(GEO.sphere, i % 2 ? pink : white)
    sc.scale.set(0.06, 0.24, 0.6)
    sc.position.set(OX + front + 2.0, 3.5, OZ + 1.8 - 7.2 + i * 1.2)
    root.add(sc)
  }
  // Big sign over the awning.
  sign(root, paintShopSign('SCOOP SHOP', { bg: '#ff5fa8', trim: '#ffffff', stroke: '#6b0f3a', w: 1024, h: 200 }), 11, 2.15, front, 6.05, -1.5, { ry: FACE, edge: '#ffffff', depth: 0.18 })
  // Wall lamps either side of the doors.
  for (const z of [-1.6, 4.8]) {
    blk(root, 0.3, 0.5, 0.3, mat('#2d3038', { metalness: 0.4 }), front + 0.2, 3.1, z)
    blk(root, 0.24, 0.3, 0.24, mat('#fff6d8', { emissive: '#ffd890', emissiveIntensity: 0.8 }), front + 0.25, 2.75, z)
  }

  // Back (x0): the serving window (customers queue outside it) under a striped awning;
  // sides: windows and a vent.
  for (const z of [wz0 - 0.12, wz1 + 0.12]) blk(root, 0.24, WINDOW.y1 - WINDOW.y0 + 0.4, 0.24, mat('#3c4250', { roughness: 0.6 }), S.x0 - 0.1, (WINDOW.y0 + WINDOW.y1) / 2, z)
  blk(root, 0.7, 0.12, WINDOW.w + 0.5, mat('#b5793f', { roughness: 0.7 }), S.x0 - 0.3, WINDOW.y0 + 0.02, WINDOW.z) // outside ledge
  // A deep striped awning over the window (shade for the queue), on two posts, with a
  // scalloped valance like the front one.
  const awT = tex(paintStripes('#e3262e', '#ffffff', 4))
  awT.repeat.set(3, 1)
  const awW = WINDOW.w + 2.6
  const backAw = new Mesh(GEO.box, new MeshStandardMaterial({ map: awT, roughness: 0.7 }))
  backAw.scale.set(2.4, 0.08, awW)
  backAw.position.set(OX + S.x0 - 1.15, WINDOW.y1 + 0.85, OZ + WINDOW.z)
  backAw.rotation.z = 0.25 // shallow and high: the sea stays in view from the counter
  backAw.castShadow = true
  root.add(backAw)
  const awEdge = S.x0 - 2.3
  const awLow = WINDOW.y1 + 0.55
  blk(root, 0.08, 0.4, awW, mat('#e3262e', { roughness: 0.5 }), awEdge, awLow - 0.1, WINDOW.z)
  for (let i = 0; i < 9; i++) {
    const sc = new Mesh(GEO.sphere, i % 2 ? mat('#e3262e', { roughness: 0.5 }) : white)
    sc.scale.set(0.06, 0.22, awW / 18)
    sc.position.set(OX + awEdge, awLow - 0.32, OZ + WINDOW.z - awW / 2 + awW / 18 + (i * awW) / 9)
    root.add(sc)
  }
  for (const s of [-1, 1]) {
    const z = WINDOW.z + s * (awW / 2 - 0.15)
    cyl(root, 0.07, awLow - PLAZA_TOP, white, awEdge + 0.08, (awLow + PLAZA_TOP) / 2, z, { geo: GEO.cyl8 })
    pole(0.1, awLow, awEdge + 0.08, z)
  }
  // Pink skirt under the counter ledge and an ORDER HERE sign on the wall beside it.
  blk(root, 0.1, WINDOW.y0 - PLAZA_TOP - 0.1, WINDOW.w + 0.3, pink, S.x0 - 0.06, (WINDOW.y0 + PLAZA_TOP) / 2 - 0.04, WINDOW.z)
  sign(root, paintShopSign('ORDER HERE', { bg: '#ffd21f', stroke: '#6b4100', w: 512, h: 128 }), 2.2, 0.55, S.x0, WINDOW.y1 + 0.5 + 0.02, WINDOW.z - WINDOW.w / 2 - 1.5, { ry: -FACE, edge: '#6b4100', depth: 0.06 })
  pane(root, 3.2, 1.6, S.x0, 2.6, 5.6, { ry: -FACE, frame: '#1d3f8f', glass: '#1b2a44' })
  pane(root, 4.0, 2.2, -45, 2.6, S.z1, { ry: 0, frame: '#ffffff', glass: '#5d8fc4' })
  pane(root, 4.0, 2.2, -45, 2.6, S.z0, { ry: Math.PI, frame: '#ffffff', glass: '#5d8fc4' })
  blk(root, 2.2, 1.2, 0.3, mat('#c9d6ea', { metalness: 0.4 }), -51, 5.3, S.z0 - 0.17) // AC vent

  // --- Giant cone on the roof ---
  const coneY = S.h + 0.45
  const waffle = tex(paintWaffle())
  waffle.repeat.set(3, 2)
  const coneMesh = new Mesh(new ConeGeometry(1.7, 4.2, 18), new MeshStandardMaterial({ map: waffle, roughness: 0.8 }))
  coneMesh.rotation.x = Math.PI
  coneMesh.position.set(OX + cx, coneY + 2.1, OZ + cz)
  coneMesh.castShadow = true
  root.add(coneMesh)
  const scoop = (r, color, y, dx = 0) => {
    const m = new Mesh(new SphereGeometry(r, 20, 14), mat(color, { roughness: 0.55 }))
    m.position.set(OX + cx + dx, y, OZ + cz)
    m.castShadow = true
    root.add(m)
    const drip = new Mesh(new TorusGeometry(r * 0.92, r * 0.16, 8, 20), mat(color, { roughness: 0.55 }))
    drip.rotation.x = Math.PI / 2
    drip.position.set(OX + cx + dx, y - r * 0.45, OZ + cz)
    root.add(drip)
  }
  scoop(1.85, '#ff8fbf', coneY + 4.6)
  scoop(1.6, '#8ff0c8', coneY + 6.6)
  scoop(1.35, '#8a5a3c', coneY + 8.3)
  const cherry = new Mesh(new SphereGeometry(0.45, 14, 10), mat('#e3262e', { roughness: 0.3 }))
  cherry.position.set(OX + cx, coneY + 9.9, OZ + cz)
  root.add(cherry)
  const stem = blk(root, 0.08, 0.7, 0.08, mat('#3f7a2e'), cx + 0.1, coneY + 10.5, cz)
  stem.rotation.z = -0.3
  // Sprinkles.
  const rand = mulberry32(3)
  const cols = ['#ffd21f', '#3fb8ff', '#ffffff', '#36c24a', '#9b45e0']
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2
    const el = rand() * 1.2 - 0.2
    const r = 1.62
    const sp = blk(root, 0.08, 0.08, 0.3, mat(cols[i % cols.length]), cx + Math.cos(a) * Math.cos(el) * r, coneY + 6.6 + Math.sin(el) * r, cz + Math.sin(a) * Math.cos(el) * r, { shadow: false })
    sp.rotation.set(rand() * 3, rand() * 3, 0)
  }

  // --- Planters by the doors ---
  const planter = mat('#ffffff', { roughness: 0.6 })
  const soil = mat('#5a3d1f', { roughness: 1 })
  const flowers = ['#ff5fa8', '#ffd21f', '#ff7a2e', '#ffffff']
  for (const z of [-0.6, 3.9, 9.3]) {
    blk(root, 1.0, 0.7, 1.6, planter, front + 0.75, PLAZA_TOP + 0.35, z, { solid: true })
    blk(root, 0.8, 0.06, 1.4, soil, front + 0.75, PLAZA_TOP + 0.71, z)
    for (let i = 0; i < 6; i++) {
      const f = new Mesh(GEO.ico, mat(i % 2 ? '#4f9a3a' : flowers[Math.floor(rand() * flowers.length)], { flatShading: true }))
      f.scale.setScalar(0.22 + rand() * 0.1)
      f.position.set(OX + front + 0.6 + rand() * 0.3, PLAZA_TOP + 0.9 + rand() * 0.2, OZ + z - 0.55 + (i / 5) * 1.1)
      f.castShadow = true
      root.add(f)
    }
  }

  // --- Outdoor seating: tables with umbrellas and chairs ---
  const top = mat('#ffffff', { roughness: 0.4 })
  const leg = mat('#3a3f4c', { metalness: 0.4, roughness: 0.4 })
  const seat = mat('#ff7fb0', { roughness: 0.5 })
  const umbr = ['#ff7fb0', '#7fd0ff', '#ffd21f']
  ;[[-27, 1.5], [-26.5, 7.5], [-21.5, 4.2]].forEach(([x, z], i) => {
    cyl(root, 1.0, 0.1, top, x, PLAZA_TOP + 1.0, z)
    cyl(root, 0.08, 1.0, leg, x, PLAZA_TOP + 0.5, z, { geo: GEO.cyl8 })
    cyl(root, 0.45, 0.06, leg, x, PLAZA_TOP + 0.03, z, { geo: GEO.cyl8 })
    pole(1.05, 1.1, x, z)
    buildUmbrella(root, OX + x, OZ + z, umbr[i])
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4
      const sx = x + Math.cos(a) * 1.55
      const sz = z + Math.sin(a) * 1.55
      cyl(root, 0.36, 0.1, seat, sx, PLAZA_TOP + 0.55, sz)
      cyl(root, 0.06, 0.55, leg, sx, PLAZA_TOP + 0.27, sz, { geo: GEO.cyl8 })
      const back = blk(root, 0.7, 0.55, 0.08, seat, sx + Math.cos(a) * 0.32, PLAZA_TOP + 0.9, sz + Math.sin(a) * 0.32)
      back.rotation.y = -a + Math.PI / 2
    }
  })
  // The umbrella builder lifts its canopy from y 0; tables stand on the plaza (0.15 up): fine.

  let pulse = 0
  updates.push((dt) => {
    pulse += dt
    ringMat.emissiveIntensity = 0.45 + Math.sin(pulse * 3) * 0.25
  })
  return { drop: DROP }
}

// Soft glowing ring (white; the material tints it).
function paintRing(size = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const m = size / 2
  const g = ctx.createRadialGradient(m, m, m * 0.5, m, m, m)
  g.addColorStop(0, 'rgba(255,255,255,0.0)')
  g.addColorStop(0.72, 'rgba(255,255,255,0.35)')
  g.addColorStop(0.8, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.9, 'rgba(255,255,255,0.5)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return c
}
