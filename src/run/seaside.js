// The seaside behind the Scoop Shop: the serving window faces west over an open patio
// (umbrella tables, festoon lights, planters, an ice cream cart, an arch sign), then the
// boardwalk, the beach and the sea. Also the pier, and the sea life: sailboats, a moored
// rowboat, swim-zone buoys and gulls.
//
// Performance: everything static goes into the town's static root (baked: a few draw calls
// for all of it). The live pieces are cheap: each boat is one vertex-coloured mesh, the
// buoys are one InstancedMesh and the gulls are another; none of them cast shadows, and the
// per-frame update only writes a handful of matrices (no allocations).
import { BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three'
import { buildBench, buildLamp, buildPalm, buildUmbrella } from '../lobby/props.js'
import { makeCanvas, paintStripes } from '../lobby/paint.js'
import { RAPIER, addFixed } from '../physics.js'
import { colouredMesh } from './bakeTown.js'
import { GEO, OX, OZ, blk, cyl, decal, decalMat, mat, pole, sign, tex } from './kit.js'
import { paintNotice, paintShopSign } from './paint.js'
import { PLAZA_TOP } from './freezer.js'
import { SHOP, WINDOW } from './shop.js'

// West coast, in town x (metres): sea edge of the sand, land edge of the sand (= the
// boardwalk's sea edge), the boardwalk's land edge (= the patio's west edge), the foam line
// and the shore fence.
export const SHORE = { sand0: -116, sand1: -92, board1: -78, foam: -122, fence: -120.5 }
// The pier: centre line z, deck width, from the sand out to the end platform.
export const PIER = { z: -42, w: 4, x0: -108, x1: -150, end: -158, endW: 8, top: 0.4 }

const TAU = Math.PI * 2
const CONE = new ConeGeometry(1, 1, 10)
export const BOARD_TOP = 0.25

function lifted(root, y, build) {
  const g = new Group()
  g.position.y = y
  build(g)
  root.add(g)
}

// --- The patio between the serving window and the boardwalk --------------------------------
export function buildPatio(root, rand) {
  const P = PLAZA_TOP
  const W0 = SHORE.board1 // patio's west edge
  const white = mat('#ffffff', { roughness: 0.5 })
  const leg = mat('#3a3f4c', { metalness: 0.4, roughness: 0.4 })

  // A pink and white checked "rug" where the queue stands, with footprints to the window.
  const rug = decalMat({ map: tex(paintChecks()), transparent: true })
  decal(root, 5.2, WINDOW.w + 3.2, rug, SHOP.x0 - 2.7, P + 0.02, WINDOW.z)

  // Umbrella tables (white tops, pink and teal chairs).
  const top = mat('#ffffff', { roughness: 0.4 })
  const seats = [mat('#ff7fb0', { roughness: 0.5 }), mat('#4fb3b8', { roughness: 0.5 })]
  const umbr = ['#ff7fb0', '#7fd0ff', '#ffd21f', '#36c24a', '#ff7a2e']
  ;[[-70, -9], [-71, 5], [-69.5, -24], [-63.5, -37], [-72, -49], [-62, -52]].forEach(([x, z], i) => {
    cyl(root, 1.0, 0.1, top, x, P + 1.0, z)
    cyl(root, 0.08, 1.0, leg, x, P + 0.5, z, { geo: GEO.cyl8 })
    cyl(root, 0.45, 0.06, leg, x, P + 0.03, z, { geo: GEO.cyl8 })
    pole(1.05, 1.1, x, z)
    lifted(root, P, (g) => buildUmbrella(g, OX + x, OZ + z, umbr[i % umbr.length]))
    const seat = seats[i % 2]
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.4 + i
      const sx = x + Math.cos(a) * 1.55
      const sz = z + Math.sin(a) * 1.55
      cyl(root, 0.36, 0.1, seat, sx, P + 0.55, sz)
      cyl(root, 0.06, 0.55, leg, sx, P + 0.27, sz, { geo: GEO.cyl8 })
      const back = blk(root, 0.7, 0.55, 0.08, seat, sx + Math.cos(a) * 0.32, P + 0.9, sz + Math.sin(a) * 0.32)
      back.rotation.y = -a + Math.PI / 2
    }
    // A cone on some tables.
    if (i % 2 === 0) {
      const c = new Mesh(CONE, mat('#d99a4e', { roughness: 0.8 }))
      c.scale.set(0.09, 0.28, 0.09)
      c.rotation.x = Math.PI
      c.position.set(OX + x + 0.3, P + 1.2, OZ + z - 0.2)
      root.add(c)
      const s = new Mesh(GEO.sphere, mat(umbr[(i + 2) % umbr.length], { roughness: 0.5 }))
      s.scale.setScalar(0.11)
      s.position.set(OX + x + 0.3, P + 1.38, OZ + z - 0.2)
      root.add(s)
    }
  })

  // Benches along the patio edge, facing the sea.
  lifted(root, P, (g) => {
    for (const z of [-58, -42, -17, 10]) buildBench(g, OX + W0 + 1.6, OZ + z, Math.PI / 2)
  })

  // Planters with small palms and flowers, spaced along the edge (gaps = ways onto the boardwalk).
  const planter = mat('#ffffff', { roughness: 0.6 })
  const soil = mat('#5a3d1f', { roughness: 1 })
  const flowers = ['#ff5fa8', '#ffd21f', '#ff7a2e', '#ffffff', '#9b45e0']
  for (const z of [-62 + 1.4, -50, -34, -24, -5, 2.6]) {
    const x = W0 + 1.1
    cyl(root, 0.85, 0.8, planter, x, P + 0.4, z, { geo: GEO.cyl8, solid: true })
    cyl(root, 0.75, 0.06, soil, x, P + 0.81, z, { geo: GEO.cyl8 })
    if (Math.round(z) % 2 === 0) lifted(root, P + 0.8, (g) => buildPalm(g, OX + x, OZ + z, 0.45, rand() * TAU))
    else {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU
        const f = new Mesh(GEO.ico, mat(i % 2 ? '#4f9a3a' : flowers[Math.floor(rand() * flowers.length)], { flatShading: true }))
        f.scale.setScalar(0.24 + rand() * 0.08)
        f.position.set(OX + x + Math.cos(a) * 0.45, P + 1.0 + rand() * 0.15, OZ + z + Math.sin(a) * 0.45)
        root.add(f)
      }
    }
  }

  // Arch over the main way in from the boardwalk.
  const AZ = -29
  const archMat = mat('#ff7fb0', { roughness: 0.5 })
  for (const s of [-1, 1]) {
    blk(root, 0.4, 4.6, 0.4, archMat, W0 + 0.6, P + 2.3, AZ + s * 3.6, { solid: true })
    const ball = new Mesh(GEO.sphere, mat('#ffd21f', { roughness: 0.4 }))
    ball.scale.setScalar(0.36)
    ball.position.set(OX + W0 + 0.6, P + 4.9, OZ + AZ + s * 3.6)
    root.add(ball)
  }
  blk(root, 0.4, 1.4, 7.4, archMat, W0 + 0.6, P + 4.2, AZ)
  const arch = paintShopSign('SEASIDE SCOOPS', { bg: '#4fb3b8', trim: '#ffffff', stroke: '#0f3a3d', w: 1024, h: 180 })
  sign(root, arch, 7.2, 1.25, W0 + 0.6 - 0.25, P + 4.2, AZ, { ry: -Math.PI / 2, edge: '#ffffff', depth: 0.14 })
  sign(root, arch, 7.2, 1.25, W0 + 0.6 + 0.25, P + 4.2, AZ, { ry: Math.PI / 2, edge: '#ffffff', depth: 0.14 })

  // Ice cream cart (decoration): a striped box on wheels with a parasol.
  const CX = -66
  const CZ = -44.5
  const cart = new MeshStandardMaterial({ map: tex(paintStripes('#ff7fb0', '#ffffff', 6)), roughness: 0.6 })
  const cartBox = new Mesh(GEO.box, cart)
  cartBox.scale.set(2.2, 1.0, 1.1)
  cartBox.position.set(OX + CX, P + 0.95, OZ + CZ)
  cartBox.castShadow = cartBox.receiveShadow = true
  root.add(cartBox)
  blk(root, 2.3, 0.08, 1.2, white, CX, P + 1.49, CZ)
  for (const dx of [-0.75, 0.75]) {
    const w = new Mesh(new CylinderGeometry(0.4, 0.4, 0.1, 14), leg)
    w.rotation.x = Math.PI / 2
    w.position.set(OX + CX + dx, P + 0.42, OZ + CZ + 0.6)
    root.add(w)
  }
  blk(root, 0.08, 0.08, 1.4, leg, CX - 1.4, P + 1.2, CZ) // handle
  for (let i = 0; i < 3; i++) {
    const s = new Mesh(GEO.sphere, mat(['#ff8fbf', '#8ff0c8', '#fff1c4'][i], { roughness: 0.5 }))
    s.scale.setScalar(0.2)
    s.position.set(OX + CX - 0.6 + i * 0.6, P + 1.62, OZ + CZ)
    root.add(s)
  }
  lifted(root, P + 0.9, (g) => buildUmbrella(g, OX + CX, OZ + CZ, '#ffd21f'))
  addFixed(RAPIER.ColliderDesc.cuboid(1.15, 0.8, 0.7), { x: OX + CX, y: P + 0.8, z: OZ + CZ })

  // Bins and a beach shower by the boardwalk.
  const bin = mat('#2f7fe8', { roughness: 0.5 })
  for (const [x, z] of [[-60.5, -15], [-60.5, 11.2], [W0 + 1.2, -38]]) {
    cyl(root, 0.4, 1.0, bin, x, P + 0.5, z, { geo: GEO.cyl8, solid: true })
    cyl(root, 0.44, 0.1, mat('#1d3f8f'), x, P + 1.02, z, { geo: GEO.cyl8 })
  }
  const steel = mat('#b9c2cf', { roughness: 0.35, metalness: 0.6 })
  cyl(root, 0.08, 2.6, steel, W0 + 1.0, P + 1.3, -45.5, { geo: GEO.cyl8, solid: true })
  blk(root, 0.08, 0.08, 0.7, steel, W0 + 1.0, P + 2.55, -45.2)
  cyl(root, 0.18, 0.06, steel, W0 + 1.0, P + 2.48, -44.9, { geo: GEO.cyl8 })
  decal(root, 1.6, 1.6, decalMat({ color: '#7fd0ff' }), W0 + 1.0, P + 0.02, -44.9)

  // A sandwich board by the queue.
  for (const s of [-1, 1]) blk(root, 0.06, 1.2, 0.06, mat('#7a4521'), SHOP.x0 - 3.6, P + 0.6, WINDOW.z - WINDOW.w / 2 - 1.6 + s * 0.45)
  sign(root, paintNotice('TODAY:\nFRESH CONES!', { bg: '#1f3b2c', ink: '#ffffff', border: '#7a4521', w: 256, h: 192 }), 1.0, 0.75, SHOP.x0 - 3.6, P + 0.85, WINDOW.z - WINDOW.w / 2 - 1.6, { ry: -Math.PI / 2, edge: '#7a4521', depth: 0.05 })

  // Festoon lights: strings of bulbs between poles over the tables.
  const poles = [[-56.4, -16.2, 5.6], [-73, -17, 4.6], [-73, 12, 4.6], [-56.4, 10.2, 5.6]] // the poles stay clear of the customers' path (z -3..2)
  const poleMat = mat('#3a3f4c', { roughness: 0.5, metalness: 0.4 })
  for (const [x, z, h] of poles.slice(1, -1)) {
    cyl(root, 0.08, h + 0.2, poleMat, x, P + (h + 0.2) / 2, z, { geo: GEO.cyl8 })
    pole(0.12, h, x, z)
  }
  const bulbs = [
    new MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd890', emissiveIntensity: 0.9 }),
    new MeshStandardMaterial({ color: '#ffd0e6', emissive: '#ff8fbf', emissiveIntensity: 0.8 }),
    new MeshStandardMaterial({ color: '#c8f0ff', emissive: '#7fd0ff', emissiveIntensity: 0.8 }),
  ]
  const wire = mat('#22242c')
  let k = 0
  for (let i = 0; i < poles.length - 1; i++) {
    const [ax, az, ah] = poles[i]
    const [bx, bz, bh] = poles[i + 1]
    const n = Math.max(6, Math.round(Math.hypot(bx - ax, bz - az) / 1.2))
    for (let j = 0; j <= n; j++) {
      const t = j / n
      const y = P + ah + (bh - ah) * t - Math.sin(t * Math.PI) * 0.8
      const x = ax + (bx - ax) * t
      const z = az + (bz - az) * t
      if (j < n) {
        const t2 = (j + 1) / n
        const x2 = ax + (bx - ax) * t2
        const z2 = az + (bz - az) * t2
        const y2 = P + ah + (bh - ah) * t2 - Math.sin(t2 * Math.PI) * 0.8
        const seg = new Mesh(GEO.box, wire)
        const len = Math.hypot(x2 - x, y2 - y, z2 - z)
        seg.scale.set(0.025, 0.025, len)
        seg.position.set(OX + (x + x2) / 2, (y + y2) / 2, OZ + (z + z2) / 2)
        seg.lookAt(OX + x2, y2, OZ + z2)
        seg.castShadow = false
        root.add(seg)
      }
      if (j === 0 || j === n) continue
      const b = new Mesh(GEO.sphere, bulbs[k++ % bulbs.length])
      b.scale.set(0.09, 0.12, 0.09)
      b.position.set(OX + x, y - 0.1, OZ + z)
      b.castShadow = false
      root.add(b)
    }
  }
}

// Pink / white checks with a soft border (the queue rug).
function paintChecks(size = 256) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const n = 8
  const s = size / n
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    ctx.fillStyle = (i + j) % 2 ? 'rgba(255,127,176,0.85)' : 'rgba(255,255,255,0.85)'
    ctx.fillRect(i * s, j * s, s, s)
  }
  ctx.strokeStyle = 'rgba(214,63,122,0.95)'
  ctx.lineWidth = 10
  ctx.strokeRect(5, 5, size - 10, size - 10)
  return c
}

// --- Pier, boats, buoys, gulls ----------------------------------------------------------------
export function buildSeaside(root, scene, updates) {
  buildPier(root)

  // Boats: one merged vertex-coloured mesh each, bobbing and drifting on slow loops.
  const boats = [
    { m: sailboat('#ffffff', '#ff7fb0', '#ffffff'), x: -205, z: -85, rx: 22, rz: 14, speed: 0.025, phase: 0 },
    { m: sailboat('#1d3f8f', '#ffffff', '#ffd21f'), x: -240, z: 15, rx: 30, rz: 18, speed: 0.018, phase: 2 },
    { m: sailboat('#e3262e', '#ffffff', '#7fd0ff'), x: -190, z: 75, rx: 16, rz: 10, speed: 0.03, phase: 4 },
    { m: rowboat(), x: PIER.end - 3.2, z: PIER.z + PIER.endW / 2 + 1.8, rx: 0, rz: 0, speed: 0, phase: 1, moored: true },
  ]
  for (const b of boats) {
    b.m.castShadow = false
    b.m.receiveShadow = false
    scene.add(b.m)
  }

  // Swim-zone buoys: one InstancedMesh.
  const buoyG = new Group()
  const put = (geo, color, y, sx, sy = sx) => {
    const m = new Mesh(geo, mat(color, { roughness: 0.5 }))
    m.position.y = y
    m.scale.set(sx, sy, sx)
    buoyG.add(m)
  }
  put(GEO.sphere, '#ff5a1f', 0.15, 0.45, 0.4)
  put(new CylinderGeometry(1, 1, 1, 10), '#ffffff', 0.5, 0.18, 0.4)
  put(new CylinderGeometry(1, 1, 1, 10), '#ff5a1f', 0.85, 0.16, 0.3)
  const bm = colouredMesh(buoyG)
  const buoys = new InstancedMesh(bm.geometry, bm.material, 12)
  const buoyAt = []
  for (let i = 0; i < 12; i++) {
    const z = -110 + i * 20
    if (Math.abs(z - PIER.z) < 8) buoyAt.push([-142, PIER.z + 9])
    else buoyAt.push([-140 - (i % 2) * 2, z])
  }
  buoys.castShadow = false
  scene.add(buoys)

  // Gulls: a V of two wings and a body, flapping by squashing y (one InstancedMesh).
  const gullG = new Group()
  const wingGeo = new BufferGeometry()
  wingGeo.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0.18, 0, 0, -0.18, -0.95, 0.32, 0.02,
    0, 0, -0.18, 0, 0, 0.18, 0.95, 0.32, 0.02,
  ], 3))
  wingGeo.computeVertexNormals()
  const wings = new Mesh(wingGeo, mat('#f4f6fb'))
  gullG.add(wings)
  const tips = new Mesh(GEO.box, mat('#3a3f4c'))
  tips.scale.set(0.14, 0.05, 0.12)
  tips.position.set(-0.9, 0.3, 0.02)
  gullG.add(tips)
  const tips2 = tips.clone()
  tips2.position.x = 0.9
  gullG.add(tips2)
  const body = new Mesh(GEO.sphere, mat('#ffffff'))
  body.scale.set(0.11, 0.1, 0.32)
  gullG.add(body)
  const beak = new Mesh(GEO.box, mat('#ffb000'))
  beak.scale.set(0.04, 0.04, 0.12)
  beak.position.z = 0.36
  gullG.add(beak)
  const gm = colouredMesh(gullG)
  gm.material.side = DoubleSide
  const N = 9
  const gulls = new InstancedMesh(gm.geometry, gm.material, N)
  gulls.castShadow = false
  gulls.frustumCulled = false // they circle wide; the bounding sphere of instance 0 is not enough
  scene.add(gulls)
  const gullOf = Array.from({ length: N }, (_, i) => ({
    cx: -95 - (i % 3) * 18,
    cz: -60 + i * 16,
    r: 10 + (i % 4) * 4,
    y: 11 + (i % 3) * 3,
    w: (0.25 + (i % 5) * 0.05) * (i % 2 ? 1 : -1),
    a: i * 1.7,
    flap: 5 + (i % 3),
  }))

  const o = new Object3D()
  updates.push((dt, t) => {
    for (const b of boats) {
      const a = b.phase + t * b.speed
      const x = b.x + Math.cos(a) * b.rx
      const z = b.z + Math.sin(a) * b.rz
      b.m.position.set(OX + x, -0.6 + Math.sin(t * 1.1 + b.phase) * 0.08, OZ + z)
      b.m.rotation.set(Math.sin(t * 0.9 + b.phase) * 0.04, b.moored ? Math.PI / 2 + Math.sin(t * 0.3) * 0.08 : -a + (b.speed >= 0 ? 0 : Math.PI), Math.sin(t * 1.3 + b.phase) * 0.05)
    }
    for (let i = 0; i < buoyAt.length; i++) {
      const [x, z] = buoyAt[i]
      o.position.set(OX + x, -0.75 + Math.sin(t * 1.6 + i) * 0.1, OZ + z)
      o.rotation.set(Math.sin(t * 1.2 + i) * 0.12, 0, Math.cos(t * 1.4 + i) * 0.12)
      o.scale.setScalar(1)
      o.updateMatrix()
      buoys.setMatrixAt(i, o.matrix)
    }
    buoys.instanceMatrix.needsUpdate = true
    for (let i = 0; i < N; i++) {
      const g = gullOf[i]
      const a = g.a + t * g.w
      o.position.set(OX + g.cx + Math.cos(a) * g.r, g.y + Math.sin(t * 0.5 + i) * 0.8, OZ + g.cz + Math.sin(a) * g.r)
      // Face along the circle (tangent), banked into the turn.
      o.rotation.set(0, -a + (g.w > 0 ? 0 : Math.PI), g.w > 0 ? 0.25 : -0.25)
      const f = Math.sin(t * g.flap + i)
      o.scale.set(1.4, 1.4 * (0.25 + 0.75 * f), 1.4)
      o.updateMatrix()
      gulls.setMatrixAt(i, o.matrix)
    }
    gulls.instanceMatrix.needsUpdate = true
  })
  return { boats }
}

function buildPier(root) {
  const { z: Z, w: W, x0, x1, end, endW, top } = PIER
  const deck = mat('#c69a64', { roughness: 0.85 })
  const gap = mat('#8a6440', { roughness: 0.9 })
  const post = mat('#7a5a3a', { roughness: 0.9 })
  const rail = mat('#ffffff', { roughness: 0.6 })
  const T = 0.2
  // Deck + the end platform (visual), dark seams every metre, and a step up from the sand.
  blk(root, x0 - x1, T, W, deck, (x0 + x1) / 2, top - T / 2, Z)
  blk(root, x1 - end, T, endW, deck, (x1 + end) / 2, top - T / 2, Z)
  for (let x = x0 - 1; x > end; x -= 1) blk(root, 0.04, 0.01, x > x1 ? W - 0.02 : endW - 0.02, gap, x, top + 0.004, Z, { shadow: false })
  blk(root, 0.8, 0.2, W, deck, x0 + 0.4, 0.1, Z, { solid: true })
  // Colliders: the deck reaches down into the sand / sea so nobody walks under it.
  addFixed(RAPIER.ColliderDesc.cuboid((x0 - end) / 2, 2, W / 2), { x: OX + (x0 + end) / 2, y: top - 2, z: OZ + Z })
  addFixed(RAPIER.ColliderDesc.cuboid((x1 - end) / 2, 2, endW / 2), { x: OX + (x1 + end) / 2, y: top - 2, z: OZ + Z })
  // Posts down to the sea floor, rails along both sides.
  const sideRail = (xa, xb, z) => {
    const len = xa - xb
    blk(root, len, 0.1, 0.1, rail, (xa + xb) / 2, top + 1.0, z)
    blk(root, len, 0.06, 0.06, rail, (xa + xb) / 2, top + 0.55, z)
    for (let x = xa; x >= xb - 0.01; x -= 3) blk(root, 0.16, 1.1, 0.16, rail, x, top + 0.5, z)
    addFixed(RAPIER.ColliderDesc.cuboid(len / 2, 3, 0.1), { x: OX + (xa + xb) / 2, y: top + 2, z: OZ + z })
  }
  for (let x = x0 - 2; x > end; x -= 4) {
    const half = x > x1 ? W / 2 : endW / 2
    for (const s of [-1, 1]) cyl(root, 0.18, 3.6, post, x, top - 1.9, Z + s * (half - 0.15), { geo: GEO.cyl8 })
  }
  for (const s of [-1, 1]) {
    sideRail(SHORE.fence, x1, Z + s * (W / 2 - 0.08))
    sideRail(x1, end, Z + s * (endW / 2 - 0.08))
    // Short rails joining the walkway to the wider platform.
    const za = Z + s * (W / 2)
    const zb = Z + s * (endW / 2)
    blk(root, 0.1, 0.1, Math.abs(zb - za), rail, x1, top + 1.0, (za + zb) / 2)
    addFixed(RAPIER.ColliderDesc.cuboid(0.1, 3, Math.abs(zb - za) / 2), { x: OX + x1, y: top + 2, z: OZ + (za + zb) / 2 })
  }
  blk(root, 0.1, 0.1, endW, rail, end + 0.08, top + 1.0, Z)
  for (let z = Z - endW / 2; z <= Z + endW / 2 + 0.01; z += 2) blk(root, 0.16, 1.1, 0.16, rail, end + 0.08, top + 0.5, z)
  addFixed(RAPIER.ColliderDesc.cuboid(0.1, 3, endW / 2), { x: OX + end + 0.08, y: top + 2, z: OZ + Z })
  // On the platform: a bench, a coin telescope, a lamp, a life ring and a sign.
  lifted(root, top, (g) => {
    buildBench(g, OX + end + 1.8, OZ + Z + 2.2, Math.PI / 2)
    buildLamp(g, OX + x1 - 0.6, OZ + Z - endW / 2 + 0.5, 0)
  })
  const scope = mat('#2f7fe8', { roughness: 0.4, metalness: 0.3 })
  cyl(root, 0.08, 1.1, mat('#3a3f4c', { metalness: 0.5 }), end + 1.4, top + 0.55, Z - 2, { geo: GEO.cyl8, solid: true })
  const tube = new Mesh(new CylinderGeometry(0.14, 0.2, 0.8, 10), scope)
  tube.rotation.z = Math.PI / 2 + 0.25
  tube.position.set(OX + end + 1.3, top + 1.25, OZ + Z - 2)
  root.add(tube)
  const ring = new Mesh(new SphereGeometry(1, 12, 8), mat('#ff5a1f'))
  ring.scale.set(0.45, 0.45, 0.12)
  ring.position.set(OX + x1 + 2, top + 0.9, OZ + Z + W / 2 + 0.02)
  root.add(ring)
  sign(root, paintNotice('PIER', { bg: '#1d3f8f', ink: '#ffffff', border: '#ffffff', w: 256, h: 96 }), 1.6, 0.6, x0 - 1, top + 2.3, Z - W / 2 - 0.1, { ry: 0, depth: 0.05 })
  cyl(root, 0.07, 2.4, rail, x0 - 1, top + 1.2, Z - W / 2 - 0.2, { geo: GEO.cyl8 })
}

// Small sailboat, origin at the waterline. ~6 m long, mast ~7 m.
function sailboat(hullCol, sailCol, stripeCol) {
  const g = new Group()
  const hull = new Mesh(new CylinderGeometry(1.2, 0.7, 6, 10, 1, false, 0, Math.PI), mat(hullCol))
  hull.rotation.set(Math.PI / 2, 0, Math.PI)
  hull.scale.set(1, 1, 0.9)
  g.add(hull)
  const nose = new Mesh(new ConeGeometry(1.2, 1.6, 10, 1, false, 0, Math.PI), mat(hullCol))
  nose.rotation.set(Math.PI / 2, 0, Math.PI)
  nose.position.z = 3.8
  nose.scale.set(1, 1, 0.9)
  g.add(nose)
  const deck = new Mesh(GEO.box, mat('#c69a64'))
  deck.scale.set(2.1, 0.1, 6.2)
  deck.position.y = 0.05
  g.add(deck)
  const stripe = new Mesh(GEO.box, mat(stripeCol))
  stripe.scale.set(2.3, 0.14, 5.4)
  stripe.position.y = -0.25
  g.add(stripe)
  const mast = new Mesh(GEO.cyl8, mat('#e9eef6'))
  mast.scale.set(0.08, 7, 0.08)
  mast.position.set(0, 3.5, 0.4)
  g.add(mast)
  const sailGeo = new BufferGeometry()
  sailGeo.setAttribute('position', new Float32BufferAttribute([0, 0.6, 0.5, 0, 6.8, 0.5, 0, 0.6, -2.6, 0, 0.6, 0.6, 0, 0.6, 3.4, 0, 6.2, 0.6], 3))
  sailGeo.computeVertexNormals()
  g.add(new Mesh(sailGeo, mat(sailCol)))
  const m = colouredMesh(g)
  m.material.side = DoubleSide
  return m
}

function rowboat() {
  const g = new Group()
  const hull = new Mesh(new CylinderGeometry(0.75, 0.45, 3.2, 10, 1, false, 0, Math.PI), mat('#2f7fe8'))
  hull.rotation.set(Math.PI / 2, 0, Math.PI)
  g.add(hull)
  const rim = new Mesh(GEO.box, mat('#ffffff'))
  rim.scale.set(1.5, 0.08, 3.2)
  rim.position.y = 0.02
  g.add(rim)
  for (const z of [-0.6, 0.6]) {
    const seat = new Mesh(GEO.box, mat('#c69a64'))
    seat.scale.set(1.3, 0.08, 0.3)
    seat.position.set(0, -0.1, z)
    g.add(seat)
  }
  const oar = new Mesh(GEO.box, mat('#c69a64'))
  oar.scale.set(0.06, 0.06, 2.6)
  oar.position.set(0.3, 0.1, 0)
  oar.rotation.y = 0.2
  g.add(oar)
  const m = colouredMesh(g)
  m.material.side = DoubleSide
  return m
}
