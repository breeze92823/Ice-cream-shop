// The lobby: an asphalt plaza with party pads, ringed by a hazard-striped kerb and
// a ring road, then grass with parking lots, trees and lamps, a beach and the sea.
// Set pieces: the UPGRADES building, the CLASSES stall, the spin wheel, a giant
// ice cream statue, two leaderboards and the floating CHAPTER 2 sign.
//
// Performance: everything that never moves is built into one group and baked
// (bake.js) into one mesh per material, so the whole static lobby is a few dozen
// draw calls. Animated pieces (wheel, statue, sign, moving cars) stay separate.
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from 'three'
import { ECONOMY, LOBBY } from '../config.js'
import { RAPIER, addFixed } from '../physics.js'
import { fontReady, put, solidBox, solidPole } from '../propkit.js'
import { bake, shadowProxy } from '../bake.js'
import { mulberry32, paintChecker, paintGrass, toTexture } from '../textures.js'
import { onChange, save, upgradeLevel, upgradePrice } from '../save.js'
import { net, onLeaderboard } from '../net/net.js'
import {
  paintAsphalt,
  paintBanner,
  paintBoard,
  paintClassStrip,
  paintHazard,
  paintLeaderboard,
  paintPill,
  paintStripes,
  paintUpgradeCard,
  paintWaffle,
  paintWheelFace,
} from './paint.js'
import { GEO, box, buildBench, buildBollard, buildCar, buildCrate, buildLamp, buildPalm, buildPine, buildTree, buildUmbrella, cyl, lampBulb, mat, parkCar } from './props.js'

const TAU = Math.PI * 2

function tex(canvas, { repeat = null, aniso = 8 } = {}) {
  const t = new CanvasTexture(canvas)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = aniso
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping
    t.repeat.set(repeat[0], repeat[1])
  }
  return t
}
// A paint.js { canvas, draw } as a texture that repaints once Fredoka has loaded.
function liveTex(p) {
  const t = tex(p.canvas)
  fontReady.then(() => {
    p.draw()
    t.needsUpdate = true
  })
  return t
}

// Flat plane on the ground with UVs scaled so a shared repeating texture tiles at `tile` m.
function groundPlane(parent, w, d, material, x, y, z, tileU = 0, tileV = tileU) {
  const g = new PlaneGeometry(w, d)
  if (tileU) {
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tileU, (uv.getY(i) * d) / tileV)
  }
  g.rotateX(-Math.PI / 2)
  const m = new Mesh(g, material)
  m.position.set(x, y, z)
  m.receiveShadow = true
  parent.add(m)
  return m
}

// Local (lx, lz) of a piece placed at (x, z) with yaw -> world.
function toWorld(x, z, yaw, lx, lz) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [x + lx * c + lz * s, z - lx * s + lz * c]
}
function localBox(x, z, yaw, hx, hy, hz, lx, ly, lz) {
  const [wx, wz] = toWorld(x, z, yaw, lx, lz)
  solidBox(hx, hy, hz, wx, ly, wz, yaw)
}
// Yaw that turns a piece's local +Z toward the plaza centre.
const faceCentre = (x, z) => Math.atan2(-x, -z)

// --- Ground ------------------------------------------------------------------------
function buildGroundLayers(root) {
  const { plazaHalf: P, kerb: K, kerbHeight: KH, roadWidth: R, grassHalf: G, sandHalf: S } = LOBBY
  const roadOut = P + K + R // outer edge of the road
  // Island: sand under grass, both thick slabs so the edge reads from the sea.
  box(root, S * 2, 3, S * 2, mat('#ecd49b', { roughness: 1 }), 0, -1.62, 0).userData.noShadow = true
  const grassTex = paintGrass(512)
  const grass = new MeshStandardMaterial({ map: toTexture(grassTex.color ?? grassTex, { repeat: 1, srgb: true }), color: '#d2f0b4', roughness: 1 })
  const gm = box(root, G * 2, 1, G * 2, [mat('#6d4b2f'), mat('#6d4b2f'), grass, mat('#6d4b2f'), mat('#6d4b2f'), mat('#6d4b2f')], 0, -0.5, 0)
  gm.userData.noShadow = true
  // Grass top tiles every 10 m: scale the +Y face's UVs.
  const uv = gm.geometry.clone()
  gm.geometry = uv
  const a = uv.attributes.uv
  for (let i = 8; i < 12; i++) a.setXY(i, a.getX(i) * ((G * 2) / 10), a.getY(i) * ((G * 2) / 10))

  // Road (one big plane under the plaza) and the plaza asphalt on top.
  const roadMat = new MeshStandardMaterial({ map: tex(paintAsphalt([62, 66, 82], 256, 12, false), { repeat: [1, 1] }), roughness: 0.92 })
  roadMat.map.wrapS = roadMat.map.wrapT = RepeatWrapping
  groundPlane(root, roadOut * 2, roadOut * 2, roadMat, 0, 0.01, 0, 12)
  const plazaMat = new MeshStandardMaterial({ map: tex(paintAsphalt([88, 95, 124], 512, 77, true)), roughness: 0.88 })
  plazaMat.map.wrapS = plazaMat.map.wrapT = RepeatWrapping
  groundPlane(root, P * 2, P * 2, plazaMat, 0, 0.02, 0, 16)

  // Kerb ring: raised concrete with a hazard band on the plaza side.
  const concrete = mat('#cfd3de', { roughness: 0.9 })
  const hazardMat = new MeshStandardMaterial({ map: tex(paintHazard(128)), roughness: 0.8 })
  hazardMat.map.wrapS = hazardMat.map.wrapT = RepeatWrapping
  const ring = (inner, width, h, withHazard) => {
    const mid = inner + width / 2
    const len = (inner + width) * 2
    for (const [sx, sz, w, d] of [[0, -mid, len, width], [0, mid, len, width], [-mid, 0, width, len - width * 2], [mid, 0, width, len - width * 2]]) {
      box(root, w, h, d, concrete, sx, h / 2, sz)
      solidBox(w / 2, h / 2, d / 2, sx, h / 2, sz)
    }
    if (withHazard) {
      const hw = 1.1
      const hm = inner + hw / 2
      const hl = (inner + hw) * 2
      groundPlane(root, hl, hw, hazardMat, 0, h + 0.005, -hm, 1.1, hw)
      groundPlane(root, hl, hw, hazardMat, 0, h + 0.005, hm, 1.1, hw)
      const side = groundPlane(root, hl - hw * 2, hw, hazardMat, -hm, h + 0.005, 0, 1.1, hw)
      side.rotation.y = Math.PI / 2
      const side2 = groundPlane(root, hl - hw * 2, hw, hazardMat, hm, h + 0.005, 0, 1.1, hw)
      side2.rotation.y = Math.PI / 2
    }
  }
  ring(P, K, KH, true)
  ring(roadOut, 2.4, KH, false)

  // Road markings: white edge lines, dashed yellow centre line, crosswalks.
  const white = new MeshBasicMaterial({ color: '#e9ecf3' })
  const yellow = new MeshBasicMaterial({ color: '#ffcf2e' })
  const lineAt = (o, wdt, material) => {
    const L = o * 2
    groundPlane(root, L, wdt, material, 0, 0.025, -o)
    groundPlane(root, L, wdt, material, 0, 0.025, o)
    groundPlane(root, wdt, L, material, -o, 0.025, 0)
    groundPlane(root, wdt, L, material, o, 0.025, 0)
  }
  lineAt(P + K + 0.5, 0.18, white)
  lineAt(roadOut - 0.5, 0.18, white)
  const c = P + K + R / 2
  const dashes = []
  for (let t = -c + 2; t < c - 2; t += 4) dashes.push([t, -c, 0], [t, c, 0], [-c, t, 1], [c, t, 1])
  const dashGeo = new PlaneGeometry(2, 0.22)
  dashGeo.rotateX(-Math.PI / 2)
  const dashMesh = new InstancedMesh(dashGeo, yellow, dashes.length)
  const m4 = new Matrix4()
  dashes.forEach(([x, z, rot], i) => {
    m4.makeRotationY(rot ? Math.PI / 2 : 0).setPosition(x, 0.026, z)
    dashMesh.setMatrixAt(i, m4)
  })
  dashMesh.receiveShadow = true
  // Crosswalks on each side.
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    for (let i = -3; i <= 3; i++) {
      const along = i * 1.3
      const s = groundPlane(root, dz ? 0.7 : R - 2, dz ? R - 2 : 0.7, white, dz ? along + 10 * dx : dx * c, 0.027, dz ? dz * c : along + 10 * dz)
      s.receiveShadow = true
    }
  }

  // Parking lots (north and west) with white bay lines.
  const lotMat = new MeshStandardMaterial({ map: tex(paintAsphalt([70, 75, 92], 256, 31, false)), roughness: 0.9 })
  lotMat.map.wrapS = lotMat.map.wrapT = RepeatWrapping
  const lotIn = roadOut + 2.4 + 3.5 // a planter strip between the road and the lot
  const lotDepth = 13
  groundPlane(root, 76, lotDepth, lotMat, 0, 0.012, -(lotIn + lotDepth / 2), 12)
  const westLot = groundPlane(root, 76, lotDepth, lotMat, -(lotIn + lotDepth / 2), 0.012, 0, 12)
  westLot.rotation.y = Math.PI / 2
  for (let x = -36; x <= 36; x += 4) {
    groundPlane(root, 0.15, 5.5, white, x, 0.02, -(lotIn + 3))
    groundPlane(root, 0.15, 5.5, white, x, 0.02, -(lotIn + lotDepth - 3))
    groundPlane(root, 5.5, 0.15, white, -(lotIn + 3), 0.02, x)
  }
  return { roadOut, lotIn, lotDepth, dashMesh }
}

// --- UPGRADES building ----------------------------------------------------------------
function buildUpgrades(root, dyn) {
  const { x, z, width: W, depth: D } = LOBBY.upgrades
  const front = z - D / 2
  const back = z + D / 2
  const wall = mat('#e3e7f0', { roughness: 0.8 })
  const trim = mat('#8f9abb', { roughness: 0.6 })
  const floor = mat('#d2d7e4', { roughness: 0.7 })
  const H = 7
  box(root, W, 0.3, D, floor, x, 0.15, z)
  solidBox(W / 2, 0.15, D / 2, x, 0.15, z)
  box(root, W, H, 0.6, wall, x, H / 2, back - 0.3)
  solidBox(W / 2, H / 2, 0.3, x, H / 2, back - 0.3)
  for (const sx of [-1, 1]) {
    box(root, 0.7, H, D, wall, x + sx * (W / 2 - 0.35), H / 2, z)
    solidBox(0.35, H / 2, D / 2, x + sx * (W / 2 - 0.35), H / 2, z)
    box(root, 1.0, H + 0.2, 1.0, trim, x + sx * (W / 2 - 0.3), H / 2, front + 0.3)
  }
  box(root, W + 1.4, 0.7, D + 1.6, wall, x, H + 0.35, z - 0.3) // roof
  solidBox((W + 1.4) / 2, 0.35, (D + 1.6) / 2, x, H + 0.35, z - 0.3) // (the camera's wall check needs it too)
  solidBox((W - 3) / 2, 2.3, 0.35, x, H + 3.4, front + 1.2) // the sign
  box(root, W + 1.6, 1.4, 0.5, trim, x, H + 0.3, front - 1.1) // fascia
  box(root, W - 1.5, 0.25, 0.15, mat('#ff8fb8'), x, 0.42, back - 0.66) // pink skirting
  // A light strip along the inside of the fascia.
  box(root, W - 2, 0.12, 0.3, mat('#ffffff', { emissive: '#e8f4ff', emissiveIntensity: 1.2 }), x, H - 0.1, front + 0.2)

  // The big checkered sign on the roof, with its posts and two floodlights.
  const banner = liveTex(paintBanner('UPGRADES'))
  const yellow = mat('#ffcc1a', { roughness: 0.5 })
  const signMats = [yellow, yellow, yellow, yellow, yellow, new MeshStandardMaterial({ map: banner, roughness: 0.5 })]
  const sign = new Mesh(new BoxGeometry(W - 3, 4.6, 0.7), signMats)
  sign.position.set(x, H + 3.4, front + 1.2)
  sign.castShadow = true
  root.add(sign)
  for (const sx of [-1, 1]) {
    box(root, 0.3, 1.8, 0.3, trim, x + sx * 6, H + 1, front + 1.8)
    const flood = new Group()
    cyl(flood, 0.12, 3, mat('#3a3f4c', { metalness: 0.5, roughness: 0.4 }), 0, 1.5, 0, GEO.cyl8)
    box(flood, 2.4, 0.9, 0.7, mat('#e9ecf3'), 0, 3.2, 0)
    box(flood, 2.1, 0.6, 0.05, mat('#ffffff', { emissive: '#fff7d6', emissiveIntensity: 1.5 }), 0, 3.2, -0.36)
    flood.position.set(x + sx * 9.5, H + 0.7, front + 2.8)
    flood.rotation.y = sx * 0.2
    root.add(flood)
  }
  // Crates stacked by the sides.
  buildCrate(root, x - W / 2 - 1.6, 0, front + 1.5, 1.5, 0.2)
  buildCrate(root, x - W / 2 - 1.5, 1.5, front + 1.5, 1.2, -0.3, false)
  buildCrate(root, x - W / 2 - 1.3, 0, front + 3.3, 1.4, 0.5)
  buildCrate(root, x + W / 2 + 1.6, 0, front + 1.4, 1.5, -0.2)
  buildCrate(root, x + W / 2 + 1.4, 0, front + 3.2, 1.3, 0.1)

  // The four upgrade cards on the back wall (repainted when a level changes).
  const cards = []
  ECONOMY.upgrades.forEach((u, i) => {
    const cx = x + (i - 1.5) * 5
    box(root, 4.1, 5.9, 0.25, mat('#ffffff'), cx, 3.75, back - 0.72)
    const lvl = upgradeLevel(u.id)
    const p = paintUpgradeCardLive(u, lvl)
    const card = new Mesh(new PlaneGeometry(3.7, 5.5), new MeshBasicMaterial({ map: p.texture, transparent: true }))
    card.position.set(cx, 3.75, back - 0.86)
    card.rotation.y = Math.PI
    root.add(card)
    cards.push({ u, p })
  })
  dyn.refreshCards = () => cards.forEach(({ u, p }) => p.repaint(upgradeLevel(u.id)))
  // Trigger spots for the upgrade pads (pads.js draws their rings).
  return ECONOMY.upgrades.map((u, i) => ({ x: x + (i - 1.5) * 5, z: back - 3.2, y: 0.3, color: u.color, upgrade: u }))
}

// Card canvas + texture pair that can be repainted at a new level.
function paintUpgradeCardLive(u, level) {
  let p = paintUpgradeCard(u, level, upgradePrice(u, level), level >= u.max)
  const texture = tex(p.canvas)
  const repaint = (lvl) => {
    p = paintUpgradeCard(u, lvl, upgradePrice(u, lvl), lvl >= u.max)
    texture.image = p.canvas
    texture.needsUpdate = true
  }
  fontReady.then(() => repaint(upgradeLevel(u.id)))
  return { texture, repaint }
}

// --- CLASSES stall --------------------------------------------------------------------
function buildClasses(root) {
  const { x, z } = LOBBY.classes
  const yaw = faceCentre(x, z)
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  root.add(g)
  const checker = toTexture(paintChecker('#ffd1e3', '#ffffff', 64), { repeat: 4, srgb: true })
  const floorMats = [mat('#ff9cc4'), mat('#ff9cc4'), new MeshStandardMaterial({ map: checker, roughness: 0.6 }), mat('#ff9cc4'), mat('#ff9cc4'), mat('#ff9cc4')]
  const base = new Mesh(new BoxGeometry(8.4, 0.3, 5.6), floorMats)
  base.position.y = 0.15
  base.receiveShadow = true
  g.add(base)
  localBox(x, z, yaw, 4.2, 0.15, 2.8, 0, 0.15, 0)
  const pinkWall = mat('#ffe3ee', { roughness: 0.8 })
  box(g, 8, 4.4, 0.3, pinkWall, 0, 2.5, -2.5)
  localBox(x, z, yaw, 4, 2.2, 0.15, 0, 2.5, -2.5)
  const post = mat('#ffffff', { roughness: 0.5 })
  for (const [px, pz] of [[-3.9, -2.4], [3.9, -2.4], [-3.9, 2.4], [3.9, 2.4]]) {
    cyl(g, 0.16, 4.6, post, px, 2.5, pz, GEO.cyl8)
    localBox(x, z, yaw, 0.2, 2.3, 0.2, px, 2.5, pz)
  }
  // Counter with the class strip on its front.
  const strip = liveTex(paintClassStrip(ECONOMY.classes))
  const pink = mat('#ff8fb8', { roughness: 0.6 })
  const counter = new Mesh(new BoxGeometry(7.4, 1.5, 0.9), [pink, pink, mat('#fff0f6'), pink, new MeshStandardMaterial({ map: strip, roughness: 0.6 }), pink])
  counter.position.set(0, 1.05, 1.9)
  counter.castShadow = counter.receiveShadow = true
  g.add(counter)
  localBox(x, z, yaw, 3.7, 0.9, 0.45, 0, 1.05, 1.9)
  // Clothes rack: a rail and colourful shirts.
  box(g, 6, 0.08, 0.08, mat('#c0c4cf', { metalness: 0.6, roughness: 0.3 }), 0, 3.2, -1.4)
  const shirtCols = ['#ff5f5f', '#36c24a', '#2f7fe8', '#ffb321', '#9b45e0', '#21b5c9', '#ff7fbc', '#f2762e']
  shirtCols.forEach((col, i) => {
    const sx = -2.6 + i * 0.75
    box(g, 0.6, 0.9, 0.12, mat(col), sx, 2.65, -1.4)
    box(g, 0.9, 0.22, 0.12, mat(col), sx, 3.0, -1.4)
  })
  // Striped awning sloping down to the front, with a scalloped edge.
  const stripes = toTexture(paintStripes('#ff8fb8', '#ffffff', 2), { srgb: true })
  stripes.repeat.set(6, 1)
  const awning = new Mesh(new BoxGeometry(9, 0.12, 3.6), new MeshStandardMaterial({ map: stripes, roughness: 0.7 }))
  awning.position.set(0, 4.85, 1.4)
  awning.rotation.x = 0.32
  awning.castShadow = true
  g.add(awning)
  {
    const [ax, az] = toWorld(x, z, yaw, 0, 1.4)
    solidBox(4.5, 0.5, 1.8, ax, 4.85, az, yaw) // roughly the sloped awning
    localBox(x, z, yaw, 3.1, 0.75, 0.2, 0, 6.0, -1.4) // the board
  }
  const scallop = new CylinderGeometry(0.38, 0.38, 0.1, 12, 1, false, 0, Math.PI)
  for (let i = 0; i < 12; i++) {
    const s = new Mesh(scallop, mat(i % 2 ? '#ffffff' : '#ff8fb8', { side: 2 }))
    s.position.set(-4.12 + i * 0.75, 4.25, 3.1)
    s.rotation.set(Math.PI / 2, Math.PI / 2, 0)
    s.rotation.order = 'YXZ'
    g.add(s)
  }
  // The CLASSES board on top, tilted, with gold bulbs on its corners.
  const board = liveTex(paintBoard('CLASSES'))
  const navy = mat('#1f2d6b')
  const sign = new Mesh(new BoxGeometry(6.2, 1.5, 0.3), [navy, navy, navy, navy, new MeshStandardMaterial({ map: board, roughness: 0.5 }), navy])
  sign.position.set(0, 6.0, -1.4)
  sign.rotation.x = -0.18
  sign.castShadow = true
  g.add(sign)
  const gold = mat('#ffd24a', { metalness: 0.6, roughness: 0.3, emissive: '#7a5a00', emissiveIntensity: 0.3 })
  for (const sx of [-3.3, 3.3]) put(g, GEO.ico2, gold, sx, 6.0, -1.3).scale.setScalar(0.32)
  for (const sx of [-3.9, 3.9]) put(g, GEO.ico2, gold, sx, 5.0, 2.4).scale.setScalar(0.24)
  // Trigger spot in front of the counter.
  const [tx, tz] = toWorld(x, z, yaw, 0, 4.6)
  return { x: tx, z: tz, y: 0, color: '#ff7fbc' }
}

// --- Spin wheel (animated) --------------------------------------------------------------
function buildWheel(root, scene, dyn) {
  const { x, z } = LOBBY.wheel
  const yaw = faceCentre(x, z)
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  root.add(g)
  // Static stand (baked with the rest).
  cyl(g, 3.6, 0.35, mat('#e38c6c'), 0, 0.17, 0)
  cyl(g, 3.3, 0.5, mat('#ffffff', { roughness: 0.4 }), 0, 0.3, 0)
  solidPole(3.6, 0.55, x, z)
  const wood = mat('#8a4b2a', { roughness: 0.7 })
  for (const sx of [-1, 1]) {
    const leg = box(g, 0.45, 5.4, 0.5, wood, sx * 1.4, 2.9, -0.7)
    leg.rotation.z = sx * 0.22
  }
  box(g, 3.6, 0.5, 0.6, wood, 0, 0.75, -0.7)
  localBox(x, z, yaw, 1.8, 3, 0.4, 0, 3, -0.7)
  solidBox(3.4, 3.4, 0.3, x, 5.2, z, yaw) // the wheel face

  // The wheel itself (dynamic: spins).
  const wheel = new Group()
  const hubY = 5.2
  wheel.position.set(x, hubY, z)
  wheel.rotation.y = yaw
  scene.add(wheel)
  let spinner = new Group()
  const face = paintWheelFace(ECONOMY.wheel)
  const faceTex = liveTex(face)
  const disc = new Mesh(new CylinderGeometry(3, 3, 0.35, 48), mat('#6b3a22', { roughness: 0.5 }))
  disc.rotation.x = Math.PI / 2
  disc.castShadow = true
  spinner.add(disc)
  const faceMesh = new Mesh(new CircleGeometry(2.9, 48), new MeshStandardMaterial({ map: faceTex, roughness: 0.45 }))
  faceMesh.position.z = 0.18
  spinner.add(faceMesh)
  const rim = new Mesh(new TorusGeometry(3.02, 0.2, 10, 48), mat('#8a4b2a', { roughness: 0.4 }))
  rim.castShadow = true
  spinner.add(rim)
  // Pegs between the segments.
  const n = ECONOMY.wheel.length
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * (TAU / n)
    const peg = new Mesh(GEO.cyl8, mat('#ffe9a8', { metalness: 0.5, roughness: 0.3 }))
    peg.scale.set(0.07, 0.3, 0.07)
    peg.rotation.x = Math.PI / 2
    peg.position.set(Math.sin(a) * 2.75, Math.cos(a) * 2.75, 0.3)
    spinner.add(peg)
  }
  spinner = bake(spinner, true) // disc, face, rim and pegs: a handful of draw calls
  wheel.add(spinner)
  const hub = new Mesh(new CylinderGeometry(0.45, 0.45, 0.6, 20), mat('#ffd24a', { metalness: 0.7, roughness: 0.25 }))
  hub.rotation.x = Math.PI / 2
  hub.position.z = 0.25
  wheel.add(hub)
  // Marquee bulbs round the rim (they chase while spinning).
  const BULBS = 24
  const bulbs = new InstancedMesh(new SphereGeometry(0.13, 8, 6), new MeshBasicMaterial({ color: '#ffffff' }), BULBS)
  const m4 = new Matrix4()
  for (let i = 0; i < BULBS; i++) {
    const a = (i / BULBS) * TAU
    m4.makeTranslation(Math.sin(a) * 3.3, Math.cos(a) * 3.3, 0.12)
    bulbs.setMatrixAt(i, m4)
    bulbs.setColorAt(i, new Color('#fff3b0'))
  }
  wheel.add(bulbs)
  const bulbRing = new Mesh(new TorusGeometry(3.3, 0.16, 8, 48), mat('#e38c6c'))
  wheel.add(bulbRing)
  // Pointer at the top.
  const pointer = new Mesh(new ConeGeometry(0.45, 1, 4), mat('#e8213a', { roughness: 0.4 }))
  pointer.rotation.z = Math.PI
  pointer.position.set(0, 3.55, 0.35)
  wheel.add(pointer)

  // FREE SPIN! sign + bobbing arrow above.
  const sign = pillSprite('FREE SPIN!', 1.6, {})
  sign.position.set(x, hubY + 5.6, z)
  scene.add(sign)
  const arrow = makeArrow('#ffd21f')
  arrow.position.set(x, hubY + 4.1, z)
  scene.add(arrow)

  const seg = TAU / n
  let angle = 0
  let anim = null // { from, to, t, dur, resolve }
  let lastSeg = 0
  const cOn = new Color('#fff3b0')
  const cOff = new Color('#ff7a3a')
  const cA = new Color()
  dyn.wheel = {
    x,
    z,
    yaw,
    spinning: () => !!anim,
    // Spins to land on segment `index`; resolves when it stops. onTick(speed) per peg.
    spinTo(index, onTick, duration = 4.2) {
      return new Promise((resolve) => {
        const base = angle - (angle % TAU)
        const to = base + TAU * 5 + index * seg + (Math.random() - 0.5) * seg * 0.6
        anim = { from: angle, to, t: 0, dur: duration, resolve, onTick }
      })
    },
  }
  let blink = 0
  dyn.updates.push((dt, t) => {
    if (anim) {
      anim.t += dt
      const k = Math.min(1, anim.t / anim.dur)
      const e = 1 - Math.pow(1 - k, 4) // ease out quart
      angle = anim.from + (anim.to - anim.from) * e
      const s = Math.floor((angle + seg / 2) / seg)
      if (s !== lastSeg) {
        lastSeg = s
        anim.onTick?.(1 - k)
      }
      if (k >= 1) {
        const r = anim.resolve
        anim = null
        r()
      }
    }
    spinner.rotation.z = angle
    // Bulbs: slow alternate blink at rest, a fast chase while spinning.
    blink += dt * (anim ? 14 : 2.2)
    const phase = Math.floor(blink)
    for (let i = 0; i < BULBS; i++) bulbs.setColorAt(i, (anim ? (i + phase) % 4 === 0 : (i + phase) % 2 === 0) ? cOn : cA.copy(cOff))
    bulbs.instanceColor.needsUpdate = true
    sign.position.y = hubY + 5.6 + Math.sin(t * 2) * 0.15
    arrow.position.y = hubY + 4.1 + Math.abs(Math.sin(t * 3)) * 0.5
    arrow.rotation.y = t * 1.5
  })
  const [tx, tz] = toWorld(x, z, yaw, 0, 4.4)
  return { x: tx, z: tz, y: 0, color: '#3fe05a' }
}

// --- Giant ice cream statue ------------------------------------------------------------
function buildStatue(root, scene, dyn) {
  const { x, z } = LOBBY.statue
  // Snow mound with ice chunks (static).
  const snow = mat('#f4f8ff', { roughness: 0.6 })
  const mound = put(root, GEO.ico2, snow, x, 0, z)
  mound.scale.set(3.6, 1.3, 3.6)
  const ice = mat('#bfe6ff', { roughness: 0.2, metalness: 0.1, flatShading: true })
  const rand = mulberry32(88)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rand()
    const c = put(root, GEO.ico, ice, x + Math.cos(a) * 3.3, 0.3, z + Math.sin(a) * 3.3)
    c.scale.setScalar(0.4 + rand() * 0.4)
    c.rotation.set(rand() * 3, rand() * 3, 0)
  }
  solidPole(3.4, 1.2, x, z)
  solidPole(1.2, 9, x, z)
  // The cone and scoops turn slowly.
  const g = new Group()
  g.position.set(x, 0, z)
  scene.add(g)
  const waffle = toTexture(paintWaffle(128), { repeat: 3, srgb: true })
  const cone = new Mesh(new ConeGeometry(1.35, 3.6, 24), new MeshStandardMaterial({ map: waffle, roughness: 0.8 }))
  cone.rotation.x = Math.PI
  cone.position.y = 3.1
  cone.castShadow = true
  g.add(cone)
  const scoops = [
    { y: 5.1, r: 1.45, c: '#ff8fbe' },
    { y: 6.6, r: 1.3, c: '#9ff0c8' },
    { y: 7.85, r: 1.1, c: '#7a4a2e' },
  ]
  for (const s of scoops) {
    const m = new Mesh(GEO.sphere, mat(s.c, { roughness: 0.45 }))
    m.scale.set(s.r, s.r * 0.88, s.r)
    m.position.y = s.y
    m.castShadow = true
    g.add(m)
    // Drips hanging off the scoop's rim.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + s.y
      const d = new Mesh(GEO.sphere, m.material)
      d.scale.set(0.28, 0.45 + (i % 3) * 0.15, 0.28)
      d.position.set(Math.cos(a) * s.r * 0.9, s.y - s.r * 0.55, Math.sin(a) * s.r * 0.9)
      g.add(d)
    }
  }
  // Sprinkles on the top scoop, a cherry with a stem.
  const sprinkleCols = ['#ff4f6a', '#ffd21f', '#3fb8ff', '#ffffff', '#36c24a']
  const sprGeo = new CylinderGeometry(0.05, 0.05, 0.3, 5)
  for (let i = 0; i < 26; i++) {
    const u = rand() * TAU
    const v = rand() * 1.1
    const r = 1.1
    const sp = new Mesh(sprGeo, mat(sprinkleCols[i % 5]))
    sp.position.set(Math.cos(u) * Math.sin(v) * r, 7.85 + Math.cos(v) * r * 0.88, Math.sin(u) * Math.sin(v) * r)
    sp.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    g.add(sp)
  }
  const cherry = new Mesh(GEO.sphere, mat('#e3122d', { roughness: 0.2 }))
  cherry.scale.setScalar(0.42)
  cherry.position.y = 9.25
  g.add(cherry)
  const stem = new Mesh(GEO.cyl8, mat('#4a7a2a'))
  stem.scale.set(0.04, 0.6, 0.04)
  stem.position.set(0.1, 9.75, 0)
  stem.rotation.z = -0.3
  g.add(stem)
  const spinning = bake(g, true)
  spinning.position.copy(g.position)
  scene.remove(g)
  scene.add(spinning)
  dyn.updates.push((dt, t) => {
    const g = spinning
    g.rotation.y = t * 0.25
    g.position.y = Math.sin(t * 1.2) * 0.08
  })
}

// --- Leaderboards -----------------------------------------------------------------------
const BOARD_NAMES = ['ConeZone', 'SprinkleKing', 'ScoopDog', 'FrostyFeet', 'MintyMango', 'WaffleWiz', 'ChocoChamp', 'GelatoGo', 'SundaeSam', 'BerryBlast']
// The server's board (most wins / fastest runs) with this player's own place when it is below the
// list; without a server, sample names plus this browser's own score.
function boardRows(kind, data) {
  if (data?.boards) {
    const stat = kind === 'rounds' ? 'wins' : 'bestRun'
    const rows = (data.boards[stat] || []).map((r) => ({ ...r, you: r.name === net.username }))
    const mine = data.mine?.[stat]
    if (mine && mine.rank > rows.length) rows.splice(9, 1, { name: 'You', value: mine.value, rank: mine.rank, you: true })
    return rows
  }
  const rand = mulberry32(kind === 'rounds' ? 11 : 22)
  const rows = BOARD_NAMES.map((name, i) => ({ name, value: kind === 'rounds' ? Math.round(220 - i * 18 - rand() * 10) : 240 + i * 22 + Math.round(rand() * 15) }))
  if (kind === 'rounds' && save.wins > 0) rows.push({ name: 'You', value: save.wins, you: true })
  if (kind === 'fastest' && save.bestRun > 0) rows.push({ name: 'You', value: save.bestRun, you: true })
  rows.sort((a, b) => (kind === 'rounds' ? b.value - a.value : a.value - b.value))
  return rows.slice(0, 10)
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
function buildBoards(root) {
  for (const b of LOBBY.boards) {
    const g = new Group()
    g.position.set(b.x, 0, b.z)
    g.rotation.y = b.yaw
    root.add(g)
    const navy = mat('#26315f')
    for (const sx of [-2.2, 2.2]) box(g, 0.35, 3.4, 0.35, navy, sx, 1.7, 0.2)
    box(g, 5.6, 0.3, 1.2, mat('#ffcd1c'), 0, 0.15, 0.2)
    const isRounds = b.kind === 'rounds'
    const rows = boardRows(b.kind, null)
    const p = paintLeaderboard(isRounds ? 'ROUNDS WON' : 'FASTEST RUNS', rows, { color: isRounds ? '#ff9f2e' : '#ff5f5f', fmt: isRounds ? (v) => v : fmtTime })
    const map = liveTex(p)
    // Repaint when the server's lists arrive, or this browser's own score changes.
    let data = null
    let shown = JSON.stringify(rows)
    const repaint = () => {
      const next = boardRows(b.kind, data)
      const key = JSON.stringify(next)
      if (key === shown) return
      shown = key
      rows.splice(0, rows.length, ...next)
      p.draw()
      map.needsUpdate = true
    }
    onLeaderboard((d) => {
      data = d
      repaint()
    })
    onChange(repaint)
    const panel = new Mesh(new PlaneGeometry(5.4, 6.75), new MeshBasicMaterial({ map, transparent: true }))
    panel.position.set(0, 5.4, 0.05)
    panel.rotation.x = -0.1
    g.add(panel)
    const back = box(g, 5.5, 6.85, 0.2, navy, 0, 5.4, -0.08)
    back.rotation.x = -0.1
    const [wx, wz] = toWorld(b.x, b.z, b.yaw, 0, 0.2)
    solidBox(2.8, 2, 0.6, wx, 2, wz, b.yaw)
    solidBox(2.75, 3.45, 0.2, b.x, 5.4, b.z, b.yaw) // the panel
  }
}

// --- Floating CHAPTER 2 sign ----------------------------------------------------------------
function pillSprite(text, height, style) {
  const p = paintPill(text, style)
  const t = liveTex(p)
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }))
  s.scale.set((height * p.canvas.width) / p.canvas.height, height, 1)
  return s
}
export { pillSprite }

// A chunky downward arrow (bobbing pointers over pads and the wheel).
export function makeArrow(color) {
  const s = new Shape()
  s.moveTo(-0.35, 0.9)
  s.lineTo(0.35, 0.9)
  s.lineTo(0.35, 0.1)
  s.lineTo(0.75, 0.1)
  s.lineTo(0, -0.8)
  s.lineTo(-0.75, 0.1)
  s.lineTo(-0.35, 0.1)
  s.closePath()
  const geo = new ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 })
  geo.translate(0, 0, -0.15)
  const m = new Mesh(geo, new MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.35 }))
  m.castShadow = true
  return m
}

function buildChapterSign(scene, dyn) {
  const { x, y, z } = LOBBY.chapterSign
  const g = new Group()
  g.position.set(x, y, z)
  scene.add(g)
  const a = pillSprite('CHAPTER 2', 4.2, { top: '#8fd8ff', bottom: '#3a8fe8', rim: '#1d4c8f', w: 640, stroke: '#12305e' })
  const b = pillSprite('OUT NOW!', 2.5, { top: '#9cf06a', bottom: '#36b52a', rim: '#1d6a16', w: 420 })
  const c = pillSprite('Pick it on a party pad!', 2.1, { top: '#ffe7a8', bottom: '#f2c056', rim: '#a8721e', w: 720, textColor: '#fff', stroke: '#7a4a10' })
  const bBase = b.scale.clone()
  b.position.y = -3.4
  c.position.y = -5.6
  g.add(a, b, c)
  dyn.updates.push((dt, t) => {
    g.position.y = y + Math.sin(t * 1.3) * 0.35
    b.scale.copy(bBase).multiplyScalar(1 + Math.sin(t * 2.6) * 0.04)
  })
}

// --- Scenery: trees, lamps, cars, pines, palms --------------------------------------------
function buildScenery(root, scene, dyn, { roadOut, lotIn, lotDepth }) {
  const rand = mulberry32(2025)
  const P = LOBBY.plazaHalf
  const kerbMid = P + LOBBY.kerb / 2
  // Lamps on the kerb, arms over the plaza.
  for (let t = -24; t <= 24; t += 16) {
    buildLamp(root, t, -kerbMid, 0) // north kerb, arm toward +Z
    buildLamp(root, -kerbMid, t, Math.PI / 2)
    buildLamp(root, kerbMid, t, -Math.PI / 2)
    if (Math.abs(t) > 14) buildLamp(root, t, kerbMid, Math.PI)
  }
  // Planter strips between the road and the lots: trees + lamps (north, west), trees (east, south).
  const strip = roadOut + 2.4 + 1.75
  for (let t = -40; t <= 40; t += 10) {
    buildTree(root, t + (rand() - 0.5) * 2, -strip, 0.9 + rand() * 0.3, rand)
    buildTree(root, -strip, t + (rand() - 0.5) * 2, 0.9 + rand() * 0.3, rand)
    buildTree(root, strip, t + (rand() - 0.5) * 2, 0.85 + rand() * 0.35, rand)
  }
  // Parked cars in the lots.
  const carCols = ['#2fb5c9', '#d94fb8', '#f2762e', '#e8e8ee', '#2f5fe8', '#1b2a4a', '#e3262e', '#ffcd1c', '#36c24a', '#9b45e0']
  for (let x = -34; x <= 34; x += 4) {
    if (rand() < 0.62) parkCar(root, carCols[Math.floor(rand() * carCols.length)], x, -(lotIn + 3), rand() < 0.5 ? 0 : Math.PI)
    if (rand() < 0.5) parkCar(root, carCols[Math.floor(rand() * carCols.length)], x, -(lotIn + lotDepth - 3), rand() < 0.5 ? 0 : Math.PI)
    if (rand() < 0.55) parkCar(root, carCols[Math.floor(rand() * carCols.length)], -(lotIn + 3), x, Math.PI / 2 + (rand() < 0.5 ? 0 : Math.PI))
  }
  // Far hills: blocky pines on the outer grass.
  const outer = lotIn + lotDepth + 3
  for (let i = 0; i < 70; i++) {
    const side = i % 4
    const t = -70 + rand() * 140
    const d = outer + rand() * (LOBBY.grassHalf - outer - 3)
    const [px, pz] = side === 0 ? [t, -d] : side === 1 ? [-d, t] : side === 2 ? [d, t] : [t, d]
    if (side >= 2 && rand() < 0.5) continue // east and south are beach-side: sparser
    buildPine(root, px, pz, 0.9 + rand() * 0.8)
  }
  // Beach: palms, umbrellas and benches along the south and east.
  const beach = LOBBY.grassHalf + 3
  const umbr = ['#ff4f6a', '#ffcd1c', '#3fb8ff', '#36c24a']
  for (let t = -66; t <= 66; t += 11) {
    buildPalm(root, t + rand() * 3, LOBBY.grassHalf - 3, 0.9 + rand() * 0.4, rand() * TAU)
    buildPalm(root, LOBBY.grassHalf - 3, t + rand() * 3, 0.9 + rand() * 0.4, rand() * TAU)
    if (rand() < 0.6) buildUmbrella(root, t + 4, beach, umbr[Math.floor(rand() * 4)])
    if (rand() < 0.6) buildUmbrella(root, beach, t + 4, umbr[Math.floor(rand() * 4)])
  }
  for (let t = -30; t <= 30; t += 15) {
    buildBench(root, t, strip + 2.5, Math.PI)
    buildBench(root, strip + 2.5, t + 5, -Math.PI / 2)
  }
  // Bollards at the crosswalks.
  for (const s of [-1, 1]) for (const k of [-1, 1]) buildBollard(root, k * 6, s * (roadOut + 1.2))

  // Moving traffic round the ring road (anticlockwise, in the outer lane).
  const c = P + LOBBY.kerb + LOBBY.roadWidth * 0.72
  const L = c * 2
  const perim = L * 4
  const cars = []
  for (let i = 0; i < LOBBY.movingCars; i++) {
    const car = buildCar(carCols[(i * 3 + 1) % carCols.length], { collide: false })
    car.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    const obj = bake(car, true)
    scene.add(obj)
    cars.push({ obj, s: (i / LOBBY.movingCars) * perim + rand() * 10 })
  }
  // Rounded-corner path: (s) -> x, z, heading.
  const R = 4
  const straight = L - 2 * R
  const corner = (Math.PI / 2) * R
  const seg = straight + corner
  dyn.updates.push((dt) => {
    for (const car of cars) {
      car.s = (car.s + LOBBY.carSpeed * dt) % (seg * 4)
      const side = Math.floor(car.s / seg)
      const u = car.s - side * seg
      let lx, lz, dx, dz
      if (u < straight) {
        lx = -c + R + u
        lz = c
        dx = 1
        dz = 0
      } else {
        const a = (u - straight) / R
        lx = c - R + Math.sin(a) * R
        lz = c - R + Math.cos(a) * R
        dx = Math.cos(a)
        dz = -Math.sin(a)
      }
      // Each side is the south side's frame turned 90 deg (south -> east -> north -> west).
      const r = side * (Math.PI / 2)
      const cs = Math.cos(r)
      const sn = Math.sin(r)
      car.obj.position.set(lx * cs + lz * sn, 0, -lx * sn + lz * cs)
      // The car model faces -Z: yaw so (-sin, -cos) = the travel direction.
      car.obj.rotation.y = Math.atan2(-(dx * cs + dz * sn), -(-dx * sn + dz * cs))
    }
  })
}

// --- Entry point --------------------------------------------------------------------------
// Builds the lobby into `scene`. Returns { update(dt, t), wheel, refreshCards,
// spots: { upgrades[], classes, wheel } } (trigger spots for pads.js).
export function buildLobby(scene) {
  const dyn = { updates: [] }
  const staticRoot = new Group()
  const layers = buildGroundLayers(staticRoot)
  const upgradeSpots = buildUpgrades(staticRoot, dyn)
  const classesSpot = buildClasses(staticRoot)
  const wheelSpot = buildWheel(staticRoot, scene, dyn)
  buildStatue(staticRoot, scene, dyn)
  buildBoards(staticRoot)
  buildChapterSign(scene, dyn)
  buildScenery(staticRoot, scene, dyn, layers)

  // Ground collider + invisible fence round the island.
  const F = LOBBY.fenceHalf
  addFixed(RAPIER.ColliderDesc.cuboid(LOBBY.sandHalf, 1, LOBBY.sandHalf), { x: 0, y: -1, z: 0 }, null, { friction: 0.9 })
  for (const [x, z, hx, hz] of [[0, -F, F, 0.5], [0, F, F, 0.5], [-F, 0, 0.5, F], [F, 0, 0.5, F]]) addFixed(RAPIER.ColliderDesc.cuboid(hx, 4, hz), { x, y: 4, z })

  // Bake the static set: one mesh per material. The ground layers only receive shadows.
  // One invisible merged mesh casts every static shadow (one shadow draw call).
  const proxy = shadowProxy(staticRoot, 0.25)
  const baked = bake(staticRoot, false)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  scene.add(baked, proxy, layers.dashMesh)

  return {
    update(dt, t) {
      for (const fn of dyn.updates) fn(dt, t)
    },
    get wheel() {
      return dyn.wheel
    },
    refreshCards: () => dyn.refreshCards?.(),
    spots: { upgrades: upgradeSpots, classes: classesSpot, wheel: wheelSpot },
    lampBulb,
  }
}

export const tmpVec2 = new Vector2()
