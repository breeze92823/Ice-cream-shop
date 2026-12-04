// The town the run takes place in: ground layers (grass, plaza, road, car park, sidewalks,
// boardwalk, sand sloping into the sea), the road with markings and a crosswalk, the car
// park with painted bays and parked cars, a row of shops (Secondhand Market, Surf Shop,
// Burger Bay, Sweet Bakery), apartment blocks with window facades, a park with hedges,
// trees and a hill, the beach with palms, umbrellas and a lifeguard tower, the sea and
// clouds. The Vault Freezer (freezer.js) and the Scoop Shop (shop.js) sit on the plaza.
//
// Ground heights (top surfaces; every layer differs by >= 2 cm, see kit.js):
//   grass/sand 0 | road 0.04 | car park 0.06 | plaza & sidewalks 0.15 | island 0.2 | boardwalk 0.25
import { ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three'
import { RAPIER, addFixed } from '../physics.js'
import { mulberry32, paintFacade, paintGrass, paintPavement, paintPlanks, paintSand, paintWaterNormal, toTexture } from '../textures.js'
import { paintAsphalt, paintStripes } from '../lobby/paint.js'
import { buildBench, buildCar, buildLamp, buildPalm, buildPine, buildTree, buildUmbrella, lampBulb } from '../lobby/props.js'
import { bakeTown, shadowChunks, SHADOW_LAYER } from './bakeTown.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GEO, OX, OZ, blk, cyl, decal, decalMat, mat, pane, pole, rotatedSolid, sign, slab, solid, tbox, tex, uvBox } from './kit.js'
import { paintNotice, paintParking, paintShopSign } from './paint.js'
import { buildFreezer, PLAZA_TOP } from './freezer.js'
import { buildShop } from './shop.js'
import { buildConveyor } from './conveyor.js'
import { buildInterior } from './interior.js'
import { createFx } from './fx.js'
import { PIER, SHORE, buildPatio, buildSeaside } from './seaside.js'

const TAU = Math.PI * 2
const ROAD_TOP = 0.04
const LOT_TOP = 0.06
const WALK_TOP = PLAZA_TOP
const BOARD_TOP = 0.25
const SEA_Y = -0.6

// Runs a lobby prop builder (which places at world x, z on y = 0) inside a group raised to
// `y`, for props standing on the plaza, sidewalks or boardwalk.
function lift(root, y, build) {
  const g = new Group()
  g.position.y = y
  build(g)
  root.add(g)
}

// --- Ground ------------------------------------------------------------------------------------
function buildGround(root, scene, updates) {
  const grass = paintGrass(512)
  const grassMat = new MeshStandardMaterial({ map: tex(grass.color), roughness: 0.95 })
  const sand = paintSand(256)
  const sandMat = new MeshStandardMaterial({ map: tex(sand.color), normalMap: tex(sand.normal, { srgb: false }), normalScale: new Vector2(0.5, 0.5), roughness: 1 })
  const conc = paintPavement({ base: '#d3d8e0', alt: '#c2c8d2', joint: '#9aa1ad' }, 512, 4, 505)
  const concMat = new MeshStandardMaterial({ map: tex(conc.color), normalMap: tex(conc.normal, { srgb: false }), normalScale: new Vector2(0.5, 0.5), roughness: 0.9 })
  const roadMat = new MeshStandardMaterial({ map: tex(paintAsphalt([70, 76, 96], 512, 77, false)), roughness: 0.95 })
  const lotMat = new MeshStandardMaterial({ map: tex(paintAsphalt([92, 98, 118], 512, 78, true)), roughness: 0.95 })
  const planks = paintPlanks(512, 8, 12)
  const boardMat = new MeshStandardMaterial({ map: tex(planks.color), normalMap: tex(planks.normal, { srgb: false }), roughness: 0.85, color: '#ffe2c0' })

  // Land: one big grass slab, then the beach sand WEST of the boardwalk (the Scoop Shop's
  // serving window looks out over the patio, the boardwalk and the beach to the sea).
  slab(root, SHORE.sand1, 150, -150, 130, 0, grassMat, { tile: 8, depth: 3 })
  slab(root, SHORE.sand0, SHORE.sand1, -150, 130, -0.001, sandMat, { tile: 6, depth: 3 }) // 1 mm lower: the seam never fights
  // Sand sloping under the sea: a tilted slab (visual + collider).
  const run = 18
  const drop = 1.8
  const th = Math.atan2(drop, run)
  const L = Math.hypot(run, drop)
  const slope = new Mesh(uvBox(L, 1, 280, 6), sandMat)
  const slopeX = SHORE.sand0 - run / 2 - 0.5 * Math.sin(th)
  slope.rotation.z = th
  slope.position.set(OX + slopeX, -drop / 2 - 0.5 * Math.cos(th), OZ - 10)
  slope.receiveShadow = true
  slope.userData.noShadow = true
  root.add(slope)
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), th)
  rotatedSolid(L / 2, 0.5, 140, slopeX, -drop / 2 - 0.5 * Math.cos(th), -10, q)

  // Plaza, road, sidewalk, car park, shops sidewalk, boardwalk.
  slab(root, SHORE.board1, 48, -62, 13, PLAZA_TOP, concMat, { tile: 6 }) // reaches west to the boardwalk: the seaside patio
  slab(root, SHORE.board1, 150, 13.02, 25, ROAD_TOP, roadMat, { tile: 10, depth: 0.5 })
  slab(root, SHORE.board1, 150, 25.02, 28, WALK_TOP, concMat, { tile: 6 })
  slab(root, -46, 48, 28.02, 68, LOT_TOP, lotMat, { tile: 12, depth: 0.5 })
  slab(root, -50, 50, 68.02, 98, WALK_TOP, concMat, { tile: 6 })
  slab(root, SHORE.sand1, SHORE.board1 - 0.02, -148, 128, BOARD_TOP, boardMat, { tile: 3, depth: 0.7 })
  // Boardwalk posts down into the sand + a rail on the beach side with a gap every 30 m.
  const post = mat('#9b7448', { roughness: 0.9 })
  for (let z = -144; z <= 124; z += 6) {
    if (((z + 144) / 6) % 5 === 2) continue // openings down to the sand
    const rx = SHORE.sand1 + 0.3
    blk(root, 0.22, 1.1, 0.22, post, rx, BOARD_TOP + 0.55, z)
    blk(root, 0.12, 0.12, 6.0, post, rx, BOARD_TOP + 1.0, z + 3)
    solid(0.15, 0.6, 3, rx, BOARD_TOP + 0.6, z + 3)
  }

  // Road markings: a dashed centre line, edge lines and a zebra crossing at x = 0.
  const paint = decalMat({ color: '#f4f6fb' })
  const yellow = decalMat({ color: '#ffcd1c' })
  for (let x = -74; x <= 146; x += 6) if (Math.abs(x) > 6) decal(root, 3, 0.22, yellow, x, ROAD_TOP + 0.02, 19)
  decal(root, 226, 0.18, paint, 36, ROAD_TOP + 0.02, 13.6)
  decal(root, 226, 0.18, paint, 36, ROAD_TOP + 0.02, 24.4)
  // The road ends at the boardwalk: a striped barrier and bollards.
  const barrier = tex(paintStripes('#e3262e', '#ffffff', 6))
  blk(root, 0.3, 0.5, 11.4, new MeshStandardMaterial({ map: barrier, roughness: 0.6 }), SHORE.board1 + 1.2, ROAD_TOP + 0.9, 19, { solid: true })
  for (const z of [14, 19, 24]) cyl(root, 0.1, 0.8, mat('#3a3f4c'), SHORE.board1 + 1.2, ROAD_TOP + 0.4, z, { geo: GEO.cyl8 })
  for (let i = 0; i < 8; i++) decal(root, 0.62, 10.2, paint, -3.85 + i * 1.1, ROAD_TOP + 0.03, 19)

  // Car park bays: four rows of white lines.
  const rows = [
    { z0: 28.6, z1: 33.6 },
    { z0: 42.6, z1: 47.6 },
    { z0: 48.4, z1: 53.4 },
    { z0: 62.4, z1: 67.4 },
  ]
  for (const r of rows) {
    for (let i = 0; i <= 27; i++) decal(root, 0.14, r.z1 - r.z0, paint, -42 + i * 3.2, LOT_TOP + 0.02, (r.z0 + r.z1) / 2)
  }
  // Aisle arrows.
  for (const x of [-30, -6, 18, 38]) {
    decal(root, 0.5, 3, paint, x, LOT_TOP + 0.02, 38.3, 0)
    decal(root, 0.5, 3, paint, x, LOT_TOP + 0.02, 57.8, 0)
  }
  // Middle island (raised kerb) between the back-to-back rows.
  slab(root, -41, 45, 47.62, 48.38, 0.2, concMat, { tile: 6, depth: 0.4 })

  // Sea: a big plane with two scrolling ripple layers and a foam line at the shore.
  const ripples = paintWaterNormal()
  const nA = toTexture(ripples, { repeat: 1600 / 14 })
  const seaMat = new MeshStandardMaterial({ color: '#12a9e6', roughness: 0.18, metalness: 0.1, normalMap: nA, normalScale: new Vector2(0.35, 0.35), transparent: true, opacity: 0.93 })
  const sea = new Mesh(new PlaneGeometry(1600, 1600), seaMat)
  sea.rotation.x = -Math.PI / 2
  sea.position.set(OX, SEA_Y, OZ) // round the whole town: the town is an island
  sea.receiveShadow = true
  scene.add(sea)
  const foamMat = new MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })
  const foam = new Mesh(new PlaneGeometry(2.4, 280), foamMat)
  foam.rotation.x = -Math.PI / 2
  foam.position.set(OX + SHORE.foam, SEA_Y + 0.04, OZ - 10)
  scene.add(foam)
  updates.push((dt, t) => {
    nA.offset.set(t * 0.012, t * 0.02)
    foam.position.x = OX + SHORE.foam + Math.sin(t * 0.7) * 0.8
    foamMat.opacity = 0.35 + Math.sin(t * 0.7 + 1) * 0.15
  })

  // Fence: nobody walks into the sea or off the edge of the land.
  // The pier (seaside.js) goes out through a gap in the shore fence; its own rails fence it.
  const fx = SHORE.fence
  const p0 = PIER.z - PIER.w / 2
  const p1 = PIER.z + PIER.w / 2
  for (const [x, z, hx, hz] of [[fx, (-150 + p0) / 2, 0.5, (p0 + 150) / 2], [fx, (p1 + 130) / 2, 0.5, (130 - p1) / 2], [148.5, -10, 0.5, 140], [14, -148, 136, 0.5], [14, 128, 136, 0.5]]) {
    addFixed(RAPIER.ColliderDesc.cuboid(hx, 5, hz), { x: OX + x, y: 4, z: OZ + z })
  }
  return { grassMat, concMat, sandMat }
}

// --- Buildings with window facades -----------------------------------------------------------
const facades = new Map()
function facadeMat(color, glass = '#2b4f7e') {
  const key = color + glass
  if (!facades.has(key)) {
    const f = paintFacade(glass, 512, 8, 4, 606 + facades.size)
    facades.set(key, new MeshStandardMaterial({ map: tex(f.color), color, roughness: 0.75 }))
  }
  return facades.get(key)
}
// A block of flats: facade box, darker base band, parapet cap and rooftop clutter.
function building(root, x0, x1, z0, z1, h, color, { trim = '#e9eef6', glass, base = '#3a3f4c', clutter = true, rand = Math.random } = {}) {
  const w = x1 - x0
  const d = z1 - z0
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  tbox(root, w, h, d, facadeMat(color, glass), cx, h / 2 - 0.1, cz, { tile: 16, tileV: 12, solid: true })
  blk(root, w + 0.3, 1.4, d + 0.3, mat(base, { roughness: 0.8 }), cx, 0.6, cz) // base band
  blk(root, w + 0.5, 0.9, d + 0.5, mat(trim, { roughness: 0.6 }), cx, h + 0.3, cz) // parapet (hides the roof face)
  for (let k = 3; k < h - 2; k += 6) blk(root, w + 0.16, 0.25, d + 0.16, mat(trim, { roughness: 0.6 }), cx, k, cz) // floor bands
  if (!clutter) return
  const grey = mat('#b9c2d1', { roughness: 0.6, metalness: 0.2 })
  for (let i = 0; i < 3; i++) blk(root, 2 + rand() * 2, 1.2, 1.6 + rand(), grey, cx + (rand() - 0.5) * (w - 5), h + 1.3, cz + (rand() - 0.5) * (d - 5))
  cyl(root, 1.2, 2.4, mat('#7d8aa3', { roughness: 0.5 }), cx + w * 0.25, h + 2.0, cz - d * 0.2) // water tank
}

// --- Shops row along the car park (fronts face north, -Z) ---------------------------------------
function buildShopsRow(root, rand) {
  const front = 72
  const FACE = Math.PI
  const shops = [
    { x0: -42, x1: -24, name: 'SECONDHAND MARKET', wall: '#b5524a', sign: '#ff5b7a', ink: '#ffffff', awning: ['#ff5b7a', '#ffffff'], closed: true },
    { x0: -21, x1: -3, name: 'SURF SHOP', wall: '#ffd21f', sign: '#2f7fe8', ink: '#ffffff', awning: ['#2f7fe8', '#ffffff'] },
    { x0: 0, x1: 18, name: 'BURGER BAY', wall: '#f4f6fb', sign: '#e3262e', ink: '#ffd21f', awning: ['#e3262e', '#ffffff'] },
    { x0: 21, x1: 39, name: 'SWEET BAKERY', wall: '#ffb3d1', sign: '#8d3fe0', ink: '#ffffff', awning: ['#8d3fe0', '#ffe7f2'] },
  ]
  for (const s of shops) {
    const w = s.x1 - s.x0
    const cx = (s.x0 + s.x1) / 2
    const h = 9 + Math.floor(rand() * 3)
    tbox(root, w, h, 14, facadeMat(s.wall, '#35587f'), cx, h / 2 - 0.1, front + 7, { tile: 16, tileV: 12, solid: true })
    blk(root, w + 0.5, 0.8, 14.5, mat('#ffffff', { roughness: 0.6 }), cx, h + 0.25, front + 7) // parapet
    // Ground-floor storefront (proud of the facade) with windows, a door, an awning and a sign.
    blk(root, w - 0.4, 4.2, 0.42, mat(s.wall, { roughness: 0.6 }), cx, 2.0 + WALK_TOP, front - 0.17)
    const sf = front - 0.38
    pane(root, w * 0.32, 2.4, cx - w * 0.27, WALK_TOP + 1.7, sf, { ry: FACE, frame: '#ffffff', glass: '#35587f' })
    pane(root, w * 0.32, 2.4, cx + w * 0.27, WALK_TOP + 1.7, sf, { ry: FACE, frame: '#ffffff', glass: '#35587f' })
    if (s.closed) {
      // Roller shutter over the door + a CLOSED notice.
      blk(root, 2.8, 3.0, 0.1, mat('#aab3c2', { roughness: 0.5, metalness: 0.3 }), cx, WALK_TOP + 1.5, sf - 0.06)
      for (let k = 0; k < 10; k++) blk(root, 2.8, 0.04, 0.04, mat('#7d8799'), cx, WALK_TOP + 0.2 + k * 0.3, sf - 0.13)
      sign(root, paintNotice('CLOSED\nopens 10:15', { bg: '#ff9fc0', w: 256, h: 128 }), 1.8, 0.9, cx - w * 0.27, WALK_TOP + 3.4, sf, { ry: FACE, depth: 0.05 })
    } else {
      pane(root, 2.0, 3.0, cx, WALK_TOP + 1.5, sf, { ry: FACE, frame: s.awning[0], glass: '#2b4366' })
      sign(root, paintNotice('OPEN', { bg: '#36c24a', ink: '#ffffff', w: 192, h: 80 }), 1.1, 0.46, cx, WALK_TOP + 3.3, sf, { ry: FACE, depth: 0.04 })
    }
    // Awning: striped, tilted out over the pavement.
    const st = tex(paintStripes(s.awning[0], s.awning[1], 3))
    st.repeat.set(w / 3, 1)
    st.rotation = Math.PI / 2
    const aw = new Mesh(GEO.box, new MeshStandardMaterial({ map: st, roughness: 0.7 }))
    aw.scale.set(w - 1.2, 0.1, 2.0)
    aw.position.set(OX + cx, WALK_TOP + 4.05, OZ + front - 1.1)
    aw.rotation.x = -0.38
    aw.castShadow = aw.receiveShadow = true
    root.add(aw)
    sign(root, paintShopSign(s.name, { bg: s.sign, ink: s.ink, stroke: '#1b1f3a', w: 1024, h: 180 }), w - 3, 1.7, cx, WALK_TOP + 5.6, front, { ry: FACE, edge: '#ffffff', depth: 0.16 })
  }
  // Surfboards leaning by the surf shop, a dumpster in the gap, a bike rack.
  const boardCols = ['#ff5b7a', '#3fb8ff', '#ffd21f', '#36c24a']
  boardCols.forEach((c, i) => {
    const b = new Mesh(GEO.sphere, mat(c, { roughness: 0.4 }))
    b.scale.set(0.32, 1.25, 0.06)
    b.position.set(OX - 18.8 + i * 0.75, WALK_TOP + 1.2, OZ + front - 0.75)
    b.rotation.x = 0.18
    b.castShadow = true
    root.add(b)
  })
  solid(1.6, 1.2, 0.3, -17.7, WALK_TOP + 1.2, front - 0.75)
  blk(root, 2.0, 1.4, 1.2, mat('#2f8f4a', { roughness: 0.6 }), -22.5, WALK_TOP + 0.7, front + 1.2, { solid: true })
  blk(root, 2.1, 0.12, 1.3, mat('#246f39'), -22.5, WALK_TOP + 1.45, front + 1.2)
  for (let i = 0; i < 4; i++) {
    const r = new Mesh(GEO.cyl8, mat('#c9ced8', { metalness: 0.6, roughness: 0.3 }))
    r.scale.set(0.05, 0.9, 0.05)
    r.position.set(OX + 13 + i * 0.25, WALK_TOP + 0.45, OZ + front - 1.2)
    root.add(r)
  }
  // Street trees and lamps along the shops' pavement.
  for (const x of [-46, 19.5, 41]) lift(root, WALK_TOP, (g) => buildTree(g, OX + x, OZ + 70, 0.75, rand))
  for (const x of [-34, -12, 10, 30]) lift(root, WALK_TOP, (g) => buildLamp(g, OX + x, OZ + 69.2, Math.PI))
}

// --- Car park: parked cars, lamps on the island, a P sign ---------------------------------------
function buildCarPark(root, rand) {
  const cols = ['#2fb5c9', '#d94fb8', '#f2762e', '#e8e8ee', '#2f5fe8', '#1b2a4a', '#e3262e', '#ffcd1c', '#36c24a', '#9b45e0', '#e8e8ee', '#2f5fe8']
  const rows = [
    { z: 31.1, yaw: 0, fill: 0.55 }, // nose north... any way round
    { z: 45.1, yaw: Math.PI, fill: 0.6 },
    { z: 50.9, yaw: 0, fill: 0.5 },
    { z: 64.9, yaw: Math.PI, fill: 0.55 },
  ]
  for (const r of rows) {
    for (let i = 0; i < 27; i++) {
      const x = -42 + 1.6 + i * 3.2
      if (r.z < 34 && Math.abs(x - 2) < 6) continue // keep the walkway from the crossing clear
      if (rand() > r.fill) continue
      const car = buildCar(cols[Math.floor(rand() * cols.length)])
      car.position.set(OX + x, LOT_TOP, OZ + r.z)
      car.rotation.y = r.yaw + (rand() - 0.5) * 0.06
      root.add(car)
      solid(1.1, 0.9, 2.25, x, LOT_TOP + 0.9, r.z, car.rotation.y)
    }
  }
  for (const x of [-30, -8, 14, 36]) lift(root, 0.2, (g) => buildLamp(g, OX + x, OZ + 48, Math.PI))
  // P sign on a pole by the entrance.
  cyl(root, 0.1, 3.6, mat('#7d8aa3', { metalness: 0.5, roughness: 0.4 }), 44.5, WALK_TOP + 1.8, 26.5, { geo: GEO.cyl8, solid: true })
  sign(root, paintParking(), 1.4, 1.4, 44.5, WALK_TOP + 3.9, 26.6, { ry: Math.PI, edge: '#ffffff', depth: 0.06 })
  sign(root, paintParking(), 1.4, 1.4, 44.5, WALK_TOP + 3.9, 26.4, { ry: 0, edge: '#ffffff', depth: 0.06 })
  // Low hedge round the west side of the car park.
  const hedge = mat('#3f8a3a', { roughness: 0.9, flatShading: true })
  blk(root, 1.2, 1.1, 39, hedge, -45.4, LOT_TOP + 0.55, 48, { solid: true })
}

// --- Park (east, past the plaza): hedges with a gap, a stone path, trees, benches, lamps, a hill,
// flower beds -------------------------------------------------------------------------------------
function buildPark(root, scene, grassMat, rand) {
  const hedge = mat('#3f8a3a', { roughness: 0.9, flatShading: true })
  const hedgeTop = mat('#4f9a3a', { roughness: 0.9, flatShading: true })
  const H = 2.6
  for (const [z0, z1] of [[-62, -32], [-26, 12]]) {
    const len = z1 - z0
    blk(root, 2.2, H, len, hedge, 51, H / 2, (z0 + z1) / 2, { solid: true })
    for (let z = z0 + 1.5; z < z1; z += 3) {
      const b = new Mesh(GEO.ico, hedgeTop)
      b.scale.set(1.3, 0.6, 1.8)
      b.position.set(OX + 51, H - 0.05, OZ + z)
      b.castShadow = true
      root.add(b)
    }
  }
  // Hedge along the north edge of the plaza (and the patio).
  blk(root, 124, H, 2.2, hedge, -16, H / 2, -64.5, { solid: true })
  const pathMat = new MeshStandardMaterial({ map: tex(paintPavement({ base: '#e8e1d2', alt: '#d6ccb8', joint: '#a89d86' }, 256, 2, 909).color), roughness: 0.9 })
  slab(root, 50, 146, -31, -27, 0.03, pathMat, { tile: 3, depth: 0.3, collide: false })
  slab(root, 66, 70, -100, -31.02, 0.03, pathMat, { tile: 3, depth: 0.3, collide: false })
  for (const x of [62, 86, 110, 134]) buildLamp(root, OX + x, OZ - 25.5, Math.PI)
  for (const x of [74, 98, 122]) buildBench(root, OX + x, OZ - 32.8, 0)
  // Flower beds along the path: low kerbed beds of round flower clumps.
  const kerb = mat('#e9e3d6', { roughness: 0.8 })
  const soil = mat('#5a3d1f', { roughness: 1 })
  const petals = ['#ff5fa8', '#ffd21f', '#ff7a2e', '#ffffff', '#9b45e0', '#e3262e']
  const leaf = mat('#4f9a3a', { roughness: 0.9, flatShading: true })
  for (const x of [80, 104, 128]) {
    for (const z of [-24.6, -33.4]) {
      blk(root, 8, 0.3, 1.8, kerb, x, 0.15, z)
      blk(root, 7.6, 0.06, 1.4, soil, x, 0.31, z)
      for (let i = 0; i < 9; i++) {
        const f = new Mesh(GEO.ico, i % 3 === 0 ? leaf : mat(petals[Math.floor(rand() * petals.length)], { roughness: 0.7, flatShading: true }))
        f.scale.setScalar(0.28 + rand() * 0.14)
        f.position.set(OX + x - 3.4 + i * 0.85, 0.5 + rand() * 0.12, OZ + z + (rand() - 0.5) * 0.7)
        f.castShadow = i % 2 === 0
        root.add(f)
      }
    }
  }
  // Trees: round ones in the park, pines on the far edges.
  for (let i = 0; i < 46; i++) {
    const x = 56 + rand() * 86
    const z = -140 + rand() * 146
    if (Math.abs(z + 29) < 6 || (Math.abs(x - 68) < 5 && z < -26)) continue // off the paths and beds
    if (Math.hypot(x - 102, z + 72) < 26) continue // the hill
    buildTree(root, OX + x, OZ + z, 0.9 + rand() * 0.5, rand)
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2
    const x = side ? -60 + rand() * 200 : 136 + rand() * 8
    const z = side ? -146 + rand() * 6 : -140 + rand() * 260
    if (!side && z > 10 && z < 30) continue // the road
    buildPine(root, OX + x, OZ + z, 1 + rand() * 0.8)
  }
  // The hill: a sphere cap (visual + matching ball collider), with a few pines on top.
  const R = 44
  const capH = 9
  const HX = 102
  const hillGrass = grassMat.clone()
  hillGrass.map = grassMat.map.clone()
  hillGrass.map.repeat.set(10, 5)
  const hill = new Mesh(new SphereGeometry(R, 40, 20, 0, TAU, 0, Math.acos((R - capH - 0.5) / R)), hillGrass)
  hill.position.set(OX + HX, capH - R, OZ - 72)
  hill.receiveShadow = true
  hill.userData.noShadow = true
  root.add(hill)
  addFixed(RAPIER.ColliderDesc.ball(R), { x: OX + HX, y: capH - R, z: OZ - 72 })
  for (const [x, z] of [[HX, -72], [HX - 8, -66], [HX + 6, -80]]) {
    // Builders place at world (x, z) and add their pole collider there (buried in the hill).
    lift(root, capH - R + Math.sqrt(R * R - (x - HX) ** 2 - (z + 72) ** 2) - 0.1, (g) => buildPine(g, OX + x, OZ + z, 1.3))
  }
  // Rows of trees north of the plaza (behind the freezer) and along the road's east end;
  // a few more round the flats south of the road.
  for (let x = -74; x <= 44; x += 9) buildTree(root, OX + x + rand() * 2, OZ - 70 - rand() * 3, 0.9 + rand() * 0.3, rand)
  for (let x = 56; x <= 136; x += 10) buildTree(root, OX + x, OZ + 31 + rand() * 3, 0.9 + rand() * 0.3, rand)
  for (const [x, z] of [[58, 70], [92, 72], [126, 74], [100, 108], [132, 110], [58, 112]]) buildTree(root, OX + x, OZ + z, 1 + rand() * 0.4, rand)
}

// --- Beach (west, in view of the serving window): palms, umbrellas, towels, a lifeguard tower,
// a volleyball net, rocks, beach huts, sandcastles, surfboards ------------------------------------
function buildBeach(root, rand) {
  const B0 = SHORE.sand1 // land edge of the sand (boardwalk side)
  for (let z = -136; z <= 120; z += 14) buildPalm(root, OX + B0 - 4 - rand() * 4, OZ + z + rand() * 3, 0.9 + rand() * 0.4, rand() * TAU)
  const umbr = ['#ff4f6a', '#ffcd1c', '#3fb8ff', '#36c24a', '#ff7fb0']
  const towelCols = ['#ff4f6a', '#3fb8ff', '#ffcd1c', '#9b45e0', '#36c24a']
  const towels = new Map() // one material per colour (shared by every towel of that colour)
  const towelMat = (c) => {
    if (!towels.has(c)) towels.set(c, decalMat({ map: tex(paintStripes(c, '#ffffff', 2)) }))
    return towels.get(c)
  }
  for (let z = -120; z <= 110; z += 13) {
    if (rand() < 0.25 || (z > 30 && z < 50) || z > 58) continue // volleyball court, beach huts
    const x = B0 - 12 - rand() * 8
    buildUmbrella(root, OX + x, OZ + z, umbr[Math.floor(rand() * umbr.length)])
    const t = new Mesh(new PlaneGeometry(1.4, 2.6), towelMat(towelCols[Math.floor(rand() * towelCols.length)]))
    t.rotation.set(-Math.PI / 2, 0, rand() - 0.5)
    t.position.set(OX + x - 1.6, 0.03, OZ + z + 0.8)
    t.receiveShadow = true
    t.userData.noShadow = true
    root.add(t)
  }
  // Lifeguard tower (faces the sea; ladder on the land side).
  const red = mat('#e3262e', { roughness: 0.5 })
  const wood = mat('#f2e2c4', { roughness: 0.8 })
  const tx = B0 - 16
  const tz = -14
  for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
    const leg = blk(root, 0.22, 3.4, 0.22, wood, tx + dx, 1.7, tz + dz)
    leg.rotation.set(dz * 0.06, 0, -dx * 0.06)
  }
  pole(1.4, 3.2, tx, tz)
  blk(root, 3.0, 0.2, 3.0, wood, tx, 3.4, tz)
  blk(root, 2.8, 1.6, 2.6, mat('#ffffff', { roughness: 0.6 }), tx, 4.3, tz)
  blk(root, 3.3, 0.18, 3.1, red, tx, 5.2, tz)
  blk(root, 0.08, 0.7, 1.8, mat('#2b4366', { roughness: 0.1 }), tx - 1.42, 4.5, tz)
  sign(root, paintNotice('LIFEGUARD', { bg: '#e3262e', ink: '#ffffff', border: '#ffffff', w: 256, h: 64 }), 2.2, 0.55, tx + 1.4, 3.8, tz, { ry: Math.PI / 2, depth: 0.04 })
  sign(root, paintNotice('LIFEGUARD', { bg: '#e3262e', ink: '#ffffff', border: '#ffffff', w: 256, h: 64 }), 2.2, 0.55, tx - 1.4, 3.8, tz, { ry: -Math.PI / 2, depth: 0.04 })
  blk(root, 4.6, 0.12, 1.0, wood, tx + 2.9, 1.7, tz).rotation.z = -0.78 // ladder ramp
  // Red / white flag on the roof and a rescue buoy on the rail.
  cyl(root, 0.04, 2.2, mat('#ffffff'), tx, 6.4, tz, { geo: GEO.cyl8 })
  blk(root, 0.04, 0.6, 1.0, red, tx, 7.1, tz + 0.52, { shadow: false })
  const ring = new Mesh(new TorusGeometry(0.42, 0.12, 6, 14), mat('#ff5a1f', { roughness: 0.6 }))
  ring.position.set(OX + tx + 1.45, 4.0, OZ + tz + 0.7)
  ring.rotation.y = Math.PI / 2
  root.add(ring)
  // Surfboards stuck in the sand by the tower.
  const boardCols = ['#3fb8ff', '#ffcd1c', '#ff5fa8', '#36c24a']
  boardCols.forEach((c, i) => {
    const b = new Mesh(GEO.sphere, mat(c, { roughness: 0.45 }))
    b.scale.set(0.32, 1.2, 0.06)
    b.position.set(OX + tx + 3.2, 0.95, OZ + tz + 3.2 + i * 0.8)
    b.rotation.set(0, Math.PI / 2, 0.08 * (i - 1.5))
    b.castShadow = true
    root.add(b)
  })
  // Volleyball net.
  for (const z of [36, 46]) cyl(root, 0.09, 2.6, mat('#ffffff'), B0 - 15, 1.3, z, { geo: GEO.cyl8, solid: true })
  blk(root, 0.04, 0.9, 10, new MeshStandardMaterial({ color: '#1b1f3a', transparent: true, opacity: 0.55, roughness: 0.8 }), B0 - 15, 2.1, 41, { shadow: false })
  blk(root, 0.06, 0.12, 10, mat('#ffffff'), B0 - 15, 2.58, 41)
  const ball = new Mesh(GEO.sphere, mat('#ffcd1c', { roughness: 0.5 }))
  ball.scale.setScalar(0.22)
  ball.position.set(OX + B0 - 12, 0.22, OZ + 39)
  root.add(ball)
  // Beach huts: a row of striped cabins facing the sea.
  const hutCols = [['#ff7fb0', '#ffffff'], ['#3fb8ff', '#ffffff'], ['#ffd21f', '#ffffff'], ['#36c24a', '#ffffff'], ['#9b45e0', '#ffffff'], ['#ff7a2e', '#ffffff']]
  const hutWall = new Map()
  hutCols.forEach(([a, b], i) => {
    const z = 62 + i * 9.5
    const x = B0 - 6
    if (!hutWall.has(a)) {
      const t = tex(paintStripes(a, b, 4))
      t.repeat.set(1, 1)
      hutWall.set(a, new MeshStandardMaterial({ map: t, roughness: 0.7 }))
    }
    tbox(root, 3.4, 3.0, 3.6, hutWall.get(a), x, 1.5 + 0.02, z, { tile: 3.6, tileV: 6, solid: true })
    const roofL = blk(root, 4.2, 0.18, 2.3, mat('#ffffff', { roughness: 0.6 }), x, 3.55, z - 0.85)
    roofL.rotation.x = 0.55
    const roofR = blk(root, 4.2, 0.18, 2.3, mat('#ffffff', { roughness: 0.6 }), x, 3.55, z + 0.85)
    roofR.rotation.x = -0.55
    blk(root, 0.06, 2.1, 1.3, mat('#2d3038', { roughness: 0.7 }), x - 1.73, 1.07, z) // door (sea side)
    blk(root, 1.2, 0.12, 3.8, mat('#c69a64', { roughness: 0.8 }), x - 2.2, 0.08, z) // little deck
  })
  // Sandcastles: a keep with corner towers and cone roofs.
  const sandy = mat('#e9cf98', { roughness: 1, flatShading: true })
  const flag = mat('#e3262e')
  for (const [x, z] of [[B0 - 22, -40], [B0 - 9, 18], [B0 - 24, 86]]) {
    blk(root, 1.4, 0.7, 1.4, sandy, x, 0.35, z)
    for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
      cyl(root, 0.3, 1.0, sandy, x + dx, 0.5, z + dz, { geo: GEO.cyl8 })
      const c = new Mesh(new ConeGeometry(0.34, 0.45, 8), sandy)
      c.position.set(OX + x + dx, 1.22, OZ + z + dz)
      root.add(c)
    }
    blk(root, 0.03, 0.5, 0.03, mat('#3a3f4c'), x, 0.95, z)
    blk(root, 0.02, 0.18, 0.3, flag, x, 1.1, z + 0.16, { shadow: false })
    const bucket = cyl(root, 0.22, 0.35, mat(umbr[Math.floor(rand() * umbr.length)], { roughness: 0.5 }), x + 1.6, 0.18, z - 0.4, { geo: GEO.cyl8 })
    bucket.castShadow = false
  }
  // Shells and starfish dotted on the sand.
  const shellCols = ['#ffe7d6', '#ffb38a', '#ff8a6a', '#fff4e0']
  for (let i = 0; i < 40; i++) {
    const m = new Mesh(GEO.ico, mat(shellCols[i % shellCols.length], { roughness: 0.7, flatShading: true }))
    m.scale.set(0.16, 0.06, 0.12)
    m.position.set(OX + SHORE.sand0 + 2 + rand() * (B0 - SHORE.sand0 - 4), 0.03, OZ - 140 + rand() * 260)
    m.rotation.y = rand() * TAU
    m.castShadow = false
    root.add(m)
  }
  // Rocks at the water's edge.
  const rock = mat('#8d8a86', { roughness: 0.9, flatShading: true })
  for (let i = 0; i < 18; i++) {
    const m = new Mesh(new IcosahedronGeometry(1, 0), rock)
    const s = 0.6 + rand() * 1.4
    m.scale.set(s * 1.3, s * 0.7, s)
    const z = -130 + rand() * 250
    if (Math.abs(z - PIER.z) < 5) continue
    m.position.set(OX + SHORE.sand0 - rand() * 4, -0.4 + rand() * 0.3 - rand() * 0.2, OZ + z)
    m.rotation.set(rand(), rand() * 3, rand())
    m.castShadow = true
    root.add(m)
  }
  // Benches (facing the sea) and lamps along the boardwalk.
  lift(root, BOARD_TOP, (g) => {
    for (let z = -100; z <= 100; z += 25) buildBench(g, OX + B0 + 3, OZ + z + 6, Math.PI / 2)
    for (let z = -110; z <= 110; z += 30) buildLamp(g, OX + SHORE.board1 - 1, OZ + z, -Math.PI / 2)
  })
}

// --- Street furniture along the road and plaza --------------------------------------------------
function buildStreet(root, rand) {
  for (const x of [-48, -24, 24, 44]) lift(root, PLAZA_TOP, (g) => buildLamp(g, OX + x, OZ + 11.6, 0))
  for (const x of [-60, -36, -12, 12, 36, 70, 100, 130]) lift(root, WALK_TOP, (g) => buildLamp(g, OX + x, OZ + 26.5, Math.PI))
  for (const x of [70, 100, 130]) buildLamp(root, OX + x, OZ + 11.6, 0)
  // Bollards at the crossing.
  const yellow = mat('#ffcd1c')
  const black = mat('#1b1b22')
  for (const z of [12.3, 25.9]) {
    for (const x of [-5, 5]) {
      cyl(root, 0.18, 0.9, yellow, x, (z < 20 ? PLAZA_TOP : WALK_TOP) + 0.45, z, { geo: GEO.cyl8, solid: true })
      cyl(root, 0.19, 0.12, black, x, (z < 20 ? PLAZA_TOP : WALK_TOP) + 0.62, z, { geo: GEO.cyl8 })
    }
  }
  // Benches and planters round the plaza edges; bins.
  lift(root, PLAZA_TOP, (g) => {
    buildBench(g, OX + 36, OZ + 9.8, Math.PI)
    buildBench(g, OX - 18, OZ + 9.8, Math.PI)
  })
  const bin = mat('#2f7fe8', { roughness: 0.5 })
  for (const [x, z] of [[-8, 10.4], [8, 10.4], [40, -20]]) {
    cyl(root, 0.4, 1.0, bin, x, PLAZA_TOP + 0.5, z, { geo: GEO.cyl8, solid: true })
    cyl(root, 0.44, 0.1, mat('#1d3f8f'), x, PLAZA_TOP + 1.02, z, { geo: GEO.cyl8 })
  }
  for (const [x, z] of [[44, -10], [44, 4], [-24, -56], [24, -56]]) {
    blk(root, 2.2, 0.8, 2.2, mat('#e9eef6', { roughness: 0.6 }), x, PLAZA_TOP + 0.4, z, { solid: true })
    lift(root, PLAZA_TOP + 0.8, (g) => buildTree(g, OX + x, OZ + z, 0.6, rand))
  }
}

// --- Apartment blocks round the town (the skyline) -----------------------------------------------
function buildSkyline(root, rand) {
  const blue = '#3f6fe0'
  building(root, 24, 46, -96, -76, 27, blue, { trim: '#cfe0ff', rand })
  building(root, -46, -20, -98, -78, 20, '#e9eef6', { trim: '#ffffff', base: '#7d8aa3', rand })
  building(root, -12, 14, -118, -96, 33, '#2f5fd0', { trim: '#cfe0ff', rand })
  building(root, 18, 44, -124, -104, 24, '#6f8fe8', { trim: '#ffffff', rand })
  building(root, -40, -12, 102, 122, 22, '#b5524a', { trim: '#f2e2c4', base: '#5a3d1f', rand })
  building(root, -6, 20, 104, 124, 17, '#3f6fe0', { trim: '#cfe0ff', rand })
  building(root, 24, 46, 102, 120, 25, '#e9eef6', { trim: '#ffffff', base: '#7d8aa3', rand })
  building(root, 62, 88, 40, 60, 18, '#ffb3d1', { trim: '#ffffff', rand })
  building(root, 96, 122, 44, 66, 26, '#3f6fe0', { trim: '#cfe0ff', rand })
  building(root, 66, 90, 80, 102, 30, '#2f5fd0', { trim: '#cfe0ff', rand })
}

// --- Clouds (the lobby's are round the lobby, far away) -------------------------------------------
function makeClouds(scene) {
  const rand = mulberry32(4048)
  const geo = new IcosahedronGeometry(1, 1)
  const m = new MeshLambertMaterial({ color: '#ffffff', emissive: '#dcebff', emissiveIntensity: 0.62, fog: false })
  const group = new Group()
  for (let i = 0; i < 18; i++) {
    const ang = rand() * TAU
    const dist = 230 + rand() * 160
    const cloud = new Group()
    const puffs = 5 + Math.floor(rand() * 4)
    const len = 22 + rand() * 26
    for (let p = 0; p < puffs; p++) {
      const t = p / (puffs - 1) - 0.5
      const r = (1 - Math.abs(t) * 1.1) * (9 + rand() * 6)
      const puff = new Mesh(geo, m)
      puff.scale.set(r, r * 0.82, r)
      puff.position.set(t * len, r * 0.25 + rand() * 3, (rand() - 0.5) * 8)
      cloud.add(puff)
    }
    cloud.position.set(OX + Math.cos(ang) * dist, 40 + rand() * 60, OZ + Math.sin(ang) * dist)
    cloud.lookAt(OX, cloud.position.y, OZ)
    group.add(cloud)
  }
  // All puffs as one mesh: one draw call for the whole sky.
  group.updateMatrixWorld(true)
  const geos = []
  group.traverse((o) => {
    if (o.isMesh) geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
  })
  const sky = new Mesh(mergeGeometries(geos), m)
  for (const g of geos) g.dispose()
  scene.add(sky)
}

// --- Entry point ---------------------------------------------------------------------------------
// Builds the whole town into `scene`. Static pieces are baked to one mesh per material and
// cast their shadows through one merged invisible proxy (like the lobby).
export function buildTown(scene, { sun } = {}) {
  const updates = []
  const rand = mulberry32(2026)
  const staticRoot = new Group()
  const ground = buildGround(staticRoot, scene, updates)
  const freezer = buildFreezer(staticRoot, scene, updates)
  const shop = buildShop(staticRoot, scene, updates)
  buildInterior(staticRoot) // the shop's back room (static; baked with the rest)
  const fx = createFx(scene) // one particle pool for every shop effect
  updates.push((dt) => fx.update(dt))
  const conveyor = buildConveyor(scene, updates, fx)
  buildStreet(staticRoot, rand)
  buildCarPark(staticRoot, rand)
  buildShopsRow(staticRoot, rand)
  buildPark(staticRoot, scene, ground.grassMat, rand)
  buildBeach(staticRoot, rand)
  buildPatio(staticRoot, rand)
  const seaside = buildSeaside(staticRoot, scene, updates)
  buildSkyline(staticRoot, rand)
  makeClouds(scene)

  // Shadows first (it reads every mesh), then the visual bake (which takes the plain ones out).
  const shadows = shadowChunks(staticRoot)
  sun?.shadow.camera.layers.enable(SHADOW_LAYER)
  const baked = bakeTown(staticRoot)
  scene.add(baked, shadows)

  return {
    freezer,
    shop,
    conveyor,
    fx,
    updates, // later-built live pieces (the shop's stations) add their per-frame fns here
    lampBulb,
    update(dt, t) {
      for (const fn of updates) fn(dt, t)
    },
  }
}
