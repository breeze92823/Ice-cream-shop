// The night shift. At 6 PM the run carries on into the night (index.js calls dusk() and,
// at 6 AM, dawn()). At night:
//   - the sky goes dark, fog closes in, the music ducks under an eerie bed (wind + drone)
//   - the shop's lights and the street lamps come on
//   - incidents happen every half a minute or so:
//       NO POWER!     the shop goes dark; fix the power box on the shop's south wall
//                     (breakers or wires minigame)
//       LIGHTS OUT!   the street lamps die; tape the cut cable in the car park (tape minigame)
//       RUN INSIDE!   the Stalker comes for you while you're outside: it chases, it hits
//       DON'T LOOK!   the Watcher stands and stares: looking at it hurts, it creeps closer
//                     while you look away
//   - you are only safe inside the shop. Health regenerates there. At 0 health the shift
//     is over (onDeath -> index.js -> SHIFT OVER -> lobby).
// Broken things get a red see-through highlight and a "!" pin, like the reference.
// Nothing here is bought; fixing things pays run money.
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three'
import { FOG, RUN } from '../config.js'
import { player } from '../player.js'
import { segmentClear } from '../physics.js'
import { setInputBlocked } from '../input.js'
import { closeWindow } from '../ui/hud.js'
import { OX, OZ } from './kit.js'
import { SHOP, DOOR } from './shop.js'
import { CEIL_LAMP, EXIT, IN } from './interior.js'
import { PLAZA_TOP } from './freezer.js'
import { createFx } from './fx.js'
import { openMinigame } from './minigames.js'
import { createNightHud } from './nightHud.js'

const N = RUN.night
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// Where things are (town coordinates).
const BOX = { x: -49.5, z: SHOP.z0 - 0.42, y: PLAZA_TOP } // power box on the shop's south wall, facing -Z
const BOX_FRONT = { x: BOX.x, z: BOX.z - 1.8, r: 3.6 }
const CABLE_PTS = [[-8.6, 46.6], [-9.8, 42.5], [-7.6, 38.2], [-9.4, 34.2], [-8.4, 30.6]] // car park, lamp island -> junction box
const CABLE_Y = 0.13
// Entrances, for the "get inside" arrow.
const ENTRANCES = [
  [SHOP.x1 + 1.4, DOOR.z],
  [EXIT.x, SHOP.z1 + 1.4],
]
const insideShop = (lx, lz) => lx > IN.x0 && lx < IN.x1 && lz > IN.z0 && lz < IN.z1

// --- Small canvas textures ---------------------------------------------------------------------
function canvasTex(w, hgt, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = hgt
  draw(c.getContext('2d'), w, hgt)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
// The red "!" pin with its stem (sprite, anchored at the bottom of the stem).
const pinTex = () =>
  canvasTex(128, 320, (ctx) => {
    ctx.fillStyle = '#e8202a'
    ctx.fillRect(56, 110, 16, 180)
    ctx.beginPath()
    ctx.arc(64, 296, 16, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(64, 296, 10, 0, Math.PI * 2)
    ctx.fillStyle = '#e8202a'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(64, 62, 58, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    const g = ctx.createRadialGradient(50, 44, 6, 64, 62, 52)
    g.addColorStop(0, '#ff7a7a')
    g.addColorStop(1, '#c8101c')
    ctx.beginPath()
    ctx.arc(64, 62, 50, 0, Math.PI * 2)
    ctx.fillStyle = g
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#7a0b12'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.roundRect(54, 26, 20, 50, 8)
    ctx.stroke()
    ctx.fill()
    ctx.beginPath()
    ctx.arc(64, 92, 11, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fill()
  })
const hazardTex = () =>
  canvasTex(128, 128, (ctx) => {
    ctx.beginPath()
    ctx.moveTo(64, 8)
    ctx.lineTo(122, 116)
    ctx.lineTo(6, 116)
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.lineWidth = 10
    ctx.strokeStyle = '#1b1f3a'
    ctx.stroke()
    ctx.fillStyle = '#ffd21f'
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(72, 38)
    ctx.lineTo(46, 80)
    ctx.lineTo(62, 80)
    ctx.lineTo(54, 106)
    ctx.lineTo(84, 64)
    ctx.lineTo(68, 64)
    ctx.closePath()
    ctx.fillStyle = '#1b1f3a'
    ctx.fill()
  })
const stripeTex = () =>
  canvasTex(256, 32, (ctx) => {
    ctx.fillStyle = '#ffd21f'
    ctx.fillRect(0, 0, 256, 32)
    ctx.fillStyle = '#1b1f3a'
    for (let x = -32; x < 256; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 32)
      ctx.lineTo(x + 16, 32)
      ctx.lineTo(x + 32, 0)
      ctx.lineTo(x + 16, 0)
      ctx.fill()
    }
  })
const blobTex = (inner, outer) =>
  canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31)
    g.addColorStop(0, inner)
    g.addColorStop(1, outer)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })

const highlightMat = () =>
  new MeshBasicMaterial({ color: '#ff1e2a', transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, fog: false })
// Glowing eyes: HDR colour so they bloom where bloom is on; plain bright red elsewhere.
const eyeMat = (r = 6, g = 0.25, b = 0.25) => new MeshBasicMaterial({ color: new Color(r, g, b), toneMapped: false, fog: false })

function makePin(scene) {
  const s = new Sprite(new SpriteMaterial({ map: pinTex(), depthTest: false, depthWrite: false, fog: false, transparent: true }))
  s.center.set(0.5, 0)
  s.scale.set(0.85, 2.1, 1)
  s.renderOrder = 20
  s.visible = false
  scene.add(s)
  return s
}

// --- The power box -----------------------------------------------------------------------------
function buildPowerBox(scene) {
  const g = new Group()
  g.position.set(OX + BOX.x, BOX.y, OZ + BOX.z)
  g.rotation.y = Math.PI // front faces -Z (away from the shop wall)
  scene.add(g)
  const metal = new MeshStandardMaterial({ color: '#7d8aa3', metalness: 0.55, roughness: 0.42 })
  const dark = new MeshStandardMaterial({ color: '#2a3142', metalness: 0.4, roughness: 0.6 })
  const pipe = new MeshStandardMaterial({ color: '#5e6878', metalness: 0.6, roughness: 0.4 })
  const add = (geo, m, x, y, z, parent = g) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    o.castShadow = true
    o.receiveShadow = true
    parent.add(o)
    return o
  }
  // Wall plate, body, plinth pipe.
  add(new BoxGeometry(2.0, 2.6, 0.08), dark, 0, 1.75, -0.3)
  add(new BoxGeometry(1.6, 2.1, 0.55), metal, 0, 1.75, 0)
  add(new BoxGeometry(1.8, 0.14, 0.7), metal, 0, 2.86, 0) // rain lip
  add(new CylinderGeometry(0.11, 0.11, 0.7, 10), pipe, 0, 0.35, 0)
  add(new BoxGeometry(0.7, 0.08, 0.5), dark, 0, 0.04, 0)
  // Conduits up the wall to the roof line.
  for (const x of [-0.5, 0, 0.5]) add(new CylinderGeometry(0.07, 0.07, 3.6, 8), pipe, x, 4.6, -0.18)
  // Interior (seen when the door is open): red back panel and rows of breakers.
  const inner = new MeshStandardMaterial({ color: '#7a1420', roughness: 0.7 })
  add(new BoxGeometry(1.44, 1.94, 0.04), inner, 0, 1.75, 0.27)
  const brk = [new MeshStandardMaterial({ color: '#e05a6a', roughness: 0.5 }), new MeshStandardMaterial({ color: '#f3d0d4', roughness: 0.5 })]
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) add(new BoxGeometry(0.16, 0.3, 0.08), brk[(r + c) % 4 === 0 ? 0 : 1], -0.5 + c * 0.2, 2.35 - r * 0.45, 0.25)
  // Door on a hinge at its left edge (as seen from the front: +X local after the flip).
  const hinge = new Group()
  hinge.position.set(0.8, 0, 0.29)
  g.add(hinge)
  const door = add(new BoxGeometry(1.6, 2.06, 0.05), metal, -0.8, 1.75, 0.02, hinge)
  const hz = new Mesh(new PlaneGeometry(0.62, 0.62), new MeshStandardMaterial({ map: hazardTex(), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }))
  hz.position.set(-0.62, 2.25, 0.055)
  hinge.add(hz)
  const stripe = new Mesh(new PlaneGeometry(1.5, 0.22), new MeshStandardMaterial({ map: stripeTex(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }))
  stripe.position.set(-0.8, 0.86, 0.055)
  hinge.add(stripe)
  for (let i = 0; i < 5; i++) {
    const s = add(new BoxGeometry(0.62, 0.05, 0.02), dark, -0.8 - 0.32, 1.55 - i * 0.12, 0.055, hinge)
    s.castShadow = false
  }
  add(new BoxGeometry(0.1, 0.32, 0.08), dark, -1.45, 1.7, 0.08, hinge) // handle
  // Status light on top: red while broken, green when fixed.
  const bulbMat = new MeshBasicMaterial({ color: new Color(3, 0.2, 0.2), toneMapped: false })
  const bulb = new Mesh(new SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), bulbMat)
  bulb.position.set(-0.45, 2.93, 0)
  g.add(bulb)
  // Cables from the wall into the box's side (one black, one red).
  for (const [col, y, k] of [['#15161b', 2.3, 1], ['#a51622', 1.4, 1.4]]) {
    const c = new CatmullRomCurve3([new Vector3(-3.2 * k, y + 1.3, -0.3), new Vector3(-2.2 * k, y - 0.4, -0.25), new Vector3(-1.2, y - 0.2, -0.1), new Vector3(-0.8, y, 0)])
    const t = new Mesh(new TubeGeometry(c, 24, 0.07, 8), new MeshStandardMaterial({ color: col, roughness: 0.6 }))
    t.castShadow = true
    g.add(t)
  }
  // Red see-through highlight while broken.
  const hl = new Mesh(new BoxGeometry(1.72, 2.24, 0.68), highlightMat())
  hl.position.set(0, 1.75, 0.02)
  hl.renderOrder = 15
  hl.visible = false
  g.add(hl)
  const pin = makePin(scene)
  pin.position.set(OX + BOX.x, BOX.y + 3.3, OZ + BOX.z - 0.2)
  return { g, hinge, bulbMat, hl, pin, door: 0, doorTarget: 0 }
}

// --- The lot cable (car park) ------------------------------------------------------------------
function buildCable(scene) {
  const pts = CABLE_PTS.map(([x, z]) => new Vector3(OX + x, CABLE_Y, OZ + z))
  const curve = new CatmullRomCurve3(pts)
  const geo = new TubeGeometry(curve, 90, 0.09, 8)
  const mat = new MeshStandardMaterial({ color: '#15161b', roughness: 0.6 })
  const tube = new Mesh(geo, mat)
  tube.receiveShadow = true
  scene.add(tube)
  const hl = new Mesh(new TubeGeometry(curve, 90, 0.16, 8), highlightMat())
  hl.renderOrder = 15
  hl.visible = false
  scene.add(hl)
  // Junction box at the end.
  const jb = new Mesh(new BoxGeometry(0.8, 0.9, 0.5), new MeshStandardMaterial({ color: '#6d7a92', metalness: 0.5, roughness: 0.45 }))
  const end = pts[pts.length - 1]
  jb.position.set(end.x, 0.5, end.z - 0.45)
  jb.castShadow = true
  scene.add(jb)
  const jbSign = new Mesh(new PlaneGeometry(0.4, 0.4), new MeshStandardMaterial({ map: hazardTex(), transparent: true }))
  jbSign.position.set(end.x, 0.6, end.z - 0.19)
  scene.add(jbSign)
  // Three cuts: copper frays (shown while cut) and black tape (shown when fixed).
  const copper = new MeshStandardMaterial({ color: '#ff9a3a', emissive: '#ff6a00', emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.3 })
  const tapeMat = new MeshStandardMaterial({ color: '#222226', roughness: 0.9 })
  const frayGeo = new ConeGeometry(0.035, 0.22, 5)
  const tapeGeo = new CylinderGeometry(0.13, 0.13, 0.42, 12)
  const cuts = [0.25, 0.5, 0.75].map((u) => {
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    const fray = new Group()
    fray.position.copy(p)
    for (let i = 0; i < 8; i++) {
      const f = new Mesh(frayGeo, copper)
      const a = (i / 8) * Math.PI * 2
      f.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05 + 0.02, 0)
      f.rotation.set(Math.random() * 1.4 - 0.7, 0, Math.random() * 3)
      fray.add(f)
    }
    scene.add(fray)
    const tape = new Mesh(tapeGeo, tapeMat)
    tape.position.copy(p)
    tape.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), t)
    tape.visible = false
    scene.add(tape)
    return { p, fray, tape }
  })
  const mid = curve.getPointAt(0.5)
  const pin = makePin(scene)
  pin.position.set(mid.x, 1.6, mid.z)
  return { curve, tube, hl, cuts, pin, pts: CABLE_PTS }
}

// --- Monsters ----------------------------------------------------------------------------------
function limb(parent, len, r, m, x, y, z) {
  const pivot = new Group()
  pivot.position.set(x, y, z)
  parent.add(pivot)
  const seg = new Mesh(new CylinderGeometry(r, r * 0.7, len, 6), m)
  seg.position.y = -len / 2
  seg.castShadow = true
  pivot.add(seg)
  const joint = new Group()
  joint.position.y = -len
  pivot.add(joint)
  return { pivot, joint }
}
function buildStalker(scene) {
  const root = new Group()
  root.visible = false
  scene.add(root)
  const skin = new MeshStandardMaterial({ color: '#08070c', roughness: 0.95, emissive: '#3a0016', emissiveIntensity: 0.6 })
  const body = new Group()
  body.scale.setScalar(1.3) // ~4 m tall
  root.add(body)
  const hips = new Group()
  hips.position.y = 1.55
  body.add(hips)
  const legs = [-1, 1].map((s) => {
    const thigh = limb(hips, 0.82, 0.075, skin, s * 0.17, 0, 0)
    const shin = limb(thigh.joint, 0.8, 0.06, skin, 0, 0, 0)
    const foot = new Mesh(new ConeGeometry(0.06, 0.4, 5), skin)
    foot.rotation.x = Math.PI / 2
    foot.position.set(0, 0, 0.16)
    shin.joint.add(foot)
    return { thigh, shin }
  })
  const torso = new Group()
  hips.add(torso)
  const chest = new Mesh(new BoxGeometry(0.52, 1.15, 0.28), skin)
  chest.position.y = 0.58
  chest.castShadow = true
  torso.add(chest)
  // Ribs: thin glowing slits.
  const rib = eyeMat(1.6, 0.05, 0.12)
  for (let i = 0; i < 4; i++) {
    const r = new Mesh(new BoxGeometry(0.34, 0.025, 0.01), rib)
    r.position.set(0, 0.55 + i * 0.13, 0.145)
    torso.add(r)
  }
  const neck = new Group()
  neck.position.y = 1.18
  torso.add(neck)
  const head = new Mesh(new BoxGeometry(0.34, 0.58, 0.34), skin)
  head.position.y = 0.32
  head.castShadow = true
  neck.add(head)
  const eyes = eyeMat()
  for (const s of [-1, 1]) {
    const e = new Mesh(new SphereGeometry(0.07, 8, 6), eyes)
    e.position.set(s * 0.085, 0.42, 0.17)
    neck.add(e)
  }
  const mouth = new Mesh(new BoxGeometry(0.24, 0.035, 0.02), eyeMat(3, 0.1, 0.1))
  mouth.position.set(0, 0.2, 0.172)
  neck.add(mouth)
  const arms = [-1, 1].map((s) => {
    const up = limb(torso, 0.95, 0.06, skin, s * 0.32, 1.08, 0)
    up.pivot.rotation.z = s * 0.18
    const fore = limb(up.joint, 0.95, 0.05, skin, 0, 0, 0)
    for (let i = 0; i < 3; i++) {
      const c = new Mesh(new ConeGeometry(0.025, 0.34, 4), skin)
      c.position.set((i - 1) * 0.045, -0.15, 0.02)
      c.rotation.x = Math.PI
      fore.joint.add(c)
    }
    return { up, fore, s }
  })
  const shadow = new Mesh(new PlaneGeometry(2.2, 2.2), new MeshBasicMaterial({ map: blobTex('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.03
  root.add(shadow)
  return { root, body, hips, torso, neck, legs, arms, eyes, mouth }
}
function buildWatcher(scene) {
  const root = new Group()
  root.visible = false
  scene.add(root)
  const cloth = new MeshStandardMaterial({ color: '#0b0a10', roughness: 1, emissive: '#0a0010', emissiveIntensity: 0.4 })
  const mask = new MeshStandardMaterial({ color: '#e9e3d6', roughness: 0.5, emissive: '#3a3630', emissiveIntensity: 0.35 })
  const robe = new Mesh(new ConeGeometry(0.95, 3.3, 9, 1, true), cloth)
  robe.position.y = 1.65
  robe.castShadow = true
  root.add(robe)
  const shoulders = new Mesh(new BoxGeometry(1.1, 0.25, 0.4), cloth)
  shoulders.position.y = 3.25
  root.add(shoulders)
  const neck = new Group()
  neck.position.y = 3.35
  root.add(neck)
  const neckBone = new Mesh(new CylinderGeometry(0.06, 0.08, 0.5, 6), cloth)
  neckBone.position.y = 0.25
  neck.add(neckBone)
  const headG = new Group()
  headG.position.y = 0.72
  neck.add(headG)
  const head = new Mesh(new SphereGeometry(0.36, 16, 12), mask)
  head.scale.set(1, 1.35, 0.95)
  head.castShadow = true
  headG.add(head)
  const hole = new MeshBasicMaterial({ color: '#000000' })
  const pupils = eyeMat(7, 0.3, 0.2)
  const pupilMeshes = []
  for (const s of [-1, 1]) {
    const e = new Mesh(new SphereGeometry(0.1, 10, 8), hole)
    e.scale.set(1, 1.5, 0.45)
    e.position.set(s * 0.14, 0.1, 0.31)
    headG.add(e)
    const p = new Mesh(new SphereGeometry(0.035, 8, 6), pupils)
    p.position.set(s * 0.14, 0.1, 0.36)
    headG.add(p)
    pupilMeshes.push(p)
  }
  const grin = new Mesh(new BoxGeometry(0.4, 0.05, 0.02), hole)
  grin.position.set(0, -0.2, 0.33)
  headG.add(grin)
  for (let i = 0; i < 7; i++) {
    const t = new Mesh(new BoxGeometry(0.025, 0.045, 0.02), mask)
    t.position.set(-0.15 + i * 0.05, -0.19, 0.345)
    headG.add(t)
  }
  // Long arms hanging to the ground, long fingers.
  const arms = [-1, 1].map((s) => {
    const up = limb(root, 1.6, 0.06, cloth, s * 0.56, 3.2, 0)
    const fore = limb(up.joint, 1.5, 0.05, cloth, 0, 0, 0)
    const fingers = []
    for (let i = 0; i < 4; i++) {
      const f = new Mesh(new CylinderGeometry(0.018, 0.008, 0.5, 4), mask)
      const pv = new Group()
      pv.position.set((i - 1.5) * 0.04, 0, 0)
      f.position.y = -0.25
      pv.add(f)
      fore.joint.add(pv)
      fingers.push(pv)
    }
    return { up, fore, fingers, s }
  })
  const ring = new Mesh(new PlaneGeometry(5, 5), new MeshBasicMaterial({ map: blobTex('rgba(255,20,40,0.55)', 'rgba(255,0,0,0)'), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.05
  root.add(ring)
  return { root, neck, headG, arms, pupils: pupilMeshes, ring, robe }
}

// --- The night ---------------------------------------------------------------------------------
// ctx: { scene, town, hud, camera, sfx, lighting, run: { earn(n, x, y, z), toast, time() },
//        onDeath(), onFixed(kind) }
export function createNight(ctx) {
  const { scene, hud, camera, sfx, lighting, run } = ctx
  const nhud = createNightHud(hud)
  const fx = createFx(scene)
  const box = buildPowerBox(scene)
  const cable = buildCable(scene)
  const stalker = buildStalker(scene)
  const watcher = buildWatcher(scene)
  const shopLights = [-50, -40].map((x) => {
    const l = new PointLight('#ffe9c8', 0, 22, 1.6)
    l.position.set(OX + x, 5.6, OZ - 3)
    scene.add(l)
    return l
  })
  const lampBulb = ctx.town.lampBulb
  const BULB_DAY = lampBulb.emissiveIntensity
  const LAMP_DAY = CEIL_LAMP.emissiveIntensity

  const S = {}
  function reset() {
    Object.assign(S, {
      night: false,
      nights: 0,
      hp: N.health,
      dead: false,
      deathT: 0,
      power: true,
      lights: true,
      powerKind: 'breakers',
      nextAt: 0,
      first: true,
      monster: null, // { kind, state, t, ... }
      lastMonsterEnd: -1e9,
      pendingAt: 0,
      wasInside: true,
      shake: 0,
      flick: 0, // power-cut flicker timer
      lightsLevel: 1, // 0..1 shop lights (eased)
      lampLevel: 0, // street bulbs, eased
      game: null, // open minigame
      sparkT: 0,
      fogK: 0,
      dangerK: 0,
      safeToastAt: 0,
    })
    for (const c of cable.cuts) c.wasCut = false
    setPowerVisual(true)
    setLightsVisual(true)
    hideMonster(stalker)
    hideMonster(watcher)
    nhud.hide()
    lighting?.setNight(false, true)
    applyFog(0)
    CEIL_LAMP.emissiveIntensity = LAMP_DAY
    lampBulb.emissiveIntensity = BULB_DAY
    for (const l of shopLights) l.intensity = 0
    sfx.night(0)
    sfx.danger(0)
  }

  function applyFog(k) {
    if (!scene.fog) return
    // k 0 = day fog, 1 = night, 2 = dark night (lights out / danger).
    const near = k <= 1 ? FOG.near + (42 - FOG.near) * k : 42 + (24 - 42) * (k - 1)
    const far = k <= 1 ? FOG.far + (200 - FOG.far) * k : 200 + (120 - 200) * (k - 1)
    scene.fog.near = near
    scene.fog.far = far
  }

  function setPowerVisual(on) {
    box.hl.visible = !on
    box.pin.visible = !on
    box.bulbMat.color.setRGB(on ? 0.2 : 3, on ? 2.6 : 0.2, 0.2)
  }
  function setLightsVisual(on) {
    cable.hl.visible = !on
    cable.pin.visible = !on
    for (const c of cable.cuts) {
      c.fray.visible = !on
      c.tape.visible = on && c.wasCut === true
    }
  }

  // --- Incidents ---------------------------------------------------------------------------
  function cutPower() {
    if (!S.power) return
    S.power = false
    S.powerKind = Math.random() < 0.5 ? 'breakers' : 'wires'
    S.flick = 1.4
    setPowerVisual(false)
    sfx.powerDown()
    ctx.setPower?.(false)
    hud.toast('The power went out!', 'bad')
  }
  function cutLights() {
    if (!S.lights) return
    S.lights = false
    for (const c of cable.cuts) c.wasCut = true
    setLightsVisual(false)
    sfx.flicker()
    setTimeout(() => sfx.flicker(), 160)
    setTimeout(() => sfx.flicker(), 420)
    hud.toast('The street lights went out!', 'bad')
  }
  function fixPower() {
    if (ctx.coop.forward('fix', { kind: 'power' })) return
    S.power = true
    setPowerVisual(true)
    ctx.setPower?.(true)
    const x = OX + BOX.x
    const z = OZ + BOX.z
    run.earn(N.power.reward, x, BOX.y + 3, z)
    fx.burst(x, BOX.y + 2.9, z - 0.3, 26, { colors: ['#7cf05c', '#ffffff', '#ffe14a'], speed: 3, up: 3.5, size: 0.07, life: 0.9 })
    hud.toast(`Power's back on! +$${N.power.reward}`, 'good')
    S.flick = -0.7 // flicker back on
  }
  function fixLights() {
    if (ctx.coop.forward('fix', { kind: 'lights' })) return
    S.lights = true
    setLightsVisual(true)
    const m = cable.cuts[1].p
    run.earn(N.lights.reward, m.x, 1.5, m.z)
    for (const c of cable.cuts) fx.burst(c.p.x, 0.3, c.p.z, 10, { colors: ['#ffe14a', '#ffffff'], speed: 2, up: 3, size: 0.06, life: 0.7 })
    hud.toast(`Lot lights back on! +$${N.lights.reward}`, 'good')
  }

  function openGame(kind) {
    if (S.game) return
    if (kind !== 'tape') box.doorTarget = 1
    S.game = openMinigame(kind, {
      root: hud.root,
      sfx,
      onDone: () => (kind === 'tape' ? fixLights() : fixPower()),
      onClose: () => {
        S.game = null
        box.doorTarget = 0
      },
    })
  }

  // --- Monsters -----------------------------------------------------------------------------
  function hideMonster(m) {
    m.root.visible = false
  }
  const v = new Vector3()
  const fwd = new Vector3()
  function spawnMonster(kind) {
    if (S.monster || S.dead) return
    camera.getWorldDirection(fwd)
    fwd.y = 0
    fwd.normalize()
    const p = player.renderPosition
    let a
    let d
    if (kind === 'stalker') {
      a = Math.atan2(-fwd.x, -fwd.z) + rnd(-0.7, 0.7) // behind you
      d = rnd(...N.stalker.spawn)
    } else {
      a = Math.atan2(fwd.x, fwd.z) + rnd(-0.45, 0.45) // somewhere you'll see it
      d = rnd(...N.watcher.spawn)
    }
    const m = { kind, state: 'hunt', t: 0, x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, hitAt: 0, phase: 0, twitch: 0, stepT: 0, look: 0, glitchT: 0.6, gone: 0 }
    // Never inside the shop.
    if (insideShop(m.x - OX, m.z - OZ)) m.x = OX + SHOP.x1 + 6
    S.monster = m
    const obj = kind === 'stalker' ? stalker : watcher
    obj.root.visible = true
    obj.root.position.set(m.x, 0.1, m.z)
    sfx.screech()
    sfx.glitch(1)
    nhud.hitFlash(0.35)
    nhud.clearAnnounce()
    smoke(m.x, m.z, 30)
    if (S.game) S.game.close()
    nhud.setEye(kind === 'watcher')
  }
  function endMonster(silent = false) {
    const m = S.monster
    if (!m) return
    const obj = m.kind === 'stalker' ? stalker : watcher
    if (!silent) {
      smoke(m.x, m.z, 34)
      sfx.glitch(1)
    }
    obj.root.visible = false
    S.monster = null
    S.lastMonsterEnd = run.time()
    nhud.setEye(false)
  }
  function smoke(x, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.random() * 0.8
      fx.spawn(x + Math.cos(a) * r, 0.3 + Math.random() * 3, z + Math.sin(a) * r, Math.cos(a) * 0.8, rnd(0.5, 2), Math.sin(a) * 0.8, {
        color: i % 3 ? '#0c0a12' : '#3a0010',
        life: 1.1,
        size: 0.32,
        gravity: 1.2,
        drag: 1.4,
      })
    }
  }
  // soft: a steady drain (the watcher's stare): no flash or thud every frame.
  function hurt(n, soft = false) {
    if (S.dead) return
    S.hp = Math.max(0, S.hp - n)
    if (!soft) {
      S.shake = Math.min(1.2, S.shake + n / 40)
      nhud.hitFlash(Math.min(1, 0.4 + n / 60))
      sfx.hurt()
      if (S.game) S.game.close()
    }
    if (S.hp <= 0) die()
  }
  function die() {
    if (S.dead) return
    S.dead = true
    S.deathT = 0
    closeWindow()
    setInputBlocked(true)
    sfx.death()
    sfx.danger(0)
    nhud.setDanger(1, '', '', 0)
    nhud.announce('YOU WERE CAUGHT!', 'Your shift is over...', 'dead', 2600)
    setTimeout(() => {
      endMonster(true)
      ctx.onDeath?.()
    }, 2300)
  }

  // --- Per-frame monster logic ---------------------------------------------------------------
  function updateStalker(m, dt, time, inside, px, pz) {
    const o = stalker
    const C = N.stalker
    m.t += dt
    let dx = px - m.x
    let dz = pz - m.z
    const d = Math.hypot(dx, dz) || 1
    let speed = 0
    if (m.state === 'hunt') {
      if (inside) {
        m.state = 'lost'
        m.t = 0
      } else if (m.t > C.life) {
        m.state = 'lost'
        m.t = 0
      } else {
        // A burst of speed now and then, slower just after spawning.
        const surge = 1 + Math.max(0, Math.sin(m.t * 1.3)) * 0.25
        speed = C.speed * Math.min(1, 0.4 + m.t * 0.5) * surge
        if (d > 1.2) {
          m.x += (dx / d) * speed * dt
          m.z += (dz / d) * speed * dt
        }
        if (d < 1.7 && time >= m.hitAt) {
          m.hitAt = time + C.hitEvery
          hurt(C.hit)
          sfx.growl(1.2)
          o.arms.forEach((a) => (a.slash = 1))
        }
        if (d < 14) sfx.growl(1 - d / 14)
      }
    } else if (m.state === 'lost') {
      // Stares from where it is, then glitches away.
      if (m.t > 2.6) {
        endMonster()
        return
      }
    }
    // Keep out of the shop.
    const lx = m.x - OX
    const lz = m.z - OZ
    if (lx > SHOP.x0 - 0.6 && lx < SHOP.x1 + 0.6 && lz > SHOP.z0 - 0.6 && lz < SHOP.z1 + 0.6 && inside) {
      const ex = Math.min(lx - (SHOP.x0 - 0.6), SHOP.x1 + 0.6 - lx)
      const ez = Math.min(lz - (SHOP.z0 - 0.6), SHOP.z1 + 0.6 - lz)
      if (ex < ez) m.x = OX + (lx - SHOP.x0 < SHOP.x1 - lx ? SHOP.x0 - 0.6 : SHOP.x1 + 0.6)
      else m.z = OZ + (lz - SHOP.z0 < SHOP.z1 - lz ? SHOP.z0 - 0.6 : SHOP.z1 + 0.6)
    }
    // Pose: face you, lean into the run, swing limbs, twitch the head.
    o.root.position.set(m.x, 0.1, m.z)
    o.root.rotation.y = Math.atan2(dx, dz)
    const run01 = clamp(speed / C.speed, 0, 1)
    m.phase += dt * (3 + speed * 0.9)
    const sw = Math.sin(m.phase)
    o.hips.position.y = 1.55 + Math.abs(Math.cos(m.phase)) * 0.12 * run01
    o.torso.rotation.x = 0.25 + run01 * 0.35
    o.legs.forEach((l, i) => {
      const s = i ? -sw : sw
      l.thigh.pivot.rotation.x = s * 0.9 * run01
      l.shin.pivot.rotation.x = Math.max(0, -s) * 1.3 * run01 + 0.1
    })
    o.arms.forEach((a, i) => {
      a.slash = Math.max(0, (a.slash || 0) - dt * 3)
      const s = i ? sw : -sw
      a.up.pivot.rotation.x = s * 0.8 * run01 - 0.3 - a.slash * 2.2
      a.fore.pivot.rotation.x = -0.5 - run01 * 0.6 - a.slash * 0.8
      a.up.pivot.rotation.z = a.s * (0.18 + Math.sin(time * 9 + i) * 0.04)
    })
    m.twitch -= dt
    if (m.twitch <= 0) {
      m.twitch = rnd(0.08, 0.5)
      o.neck.rotation.set(rnd(-0.3, 0.3), rnd(-0.4, 0.4), rnd(-0.6, 0.6))
      if (Math.random() < 0.25) sfx.glitch(0.25)
    }
    // Spawn-in glitch: flickers for a moment.
    if (m.glitchT > 0) {
      m.glitchT -= dt
      o.root.visible = Math.random() < 0.6
    } else if (m.state === 'lost') o.root.visible = m.t < 1.8 || Math.random() < 0.5
    else o.root.visible = true
    // Smoke trail.
    if (Math.random() < dt * 22) fx.spawn(m.x + rnd(-0.3, 0.3), rnd(0.2, 2.6), m.z + rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(0.4, 1.2), rnd(-0.3, 0.3), { color: Math.random() < 0.7 ? '#08060c' : '#40000f', life: 0.9, size: 0.26, gravity: 1, drag: 1.5 })
    // Eyes pulse.
    o.eyes.color.setRGB(4 + Math.sin(time * 14) * 2, 0.2, 0.2)
    return { d, look: false }
  }

  const camDir = new Vector3()
  function updateWatcher(m, dt, time, inside, px, pz) {
    const o = watcher
    const C = N.watcher
    m.t += dt
    const dx = px - m.x
    const dz = pz - m.z
    const d = Math.hypot(dx, dz) || 1
    // Are you looking at it? (in the middle of the view, nothing in between)
    camera.getWorldDirection(camDir)
    v.set(m.x - camera.position.x, 3.9 - camera.position.y, m.z - camera.position.z)
    const dist3 = v.length()
    v.divideScalar(dist3)
    let look = camDir.dot(v) > C.cone && dist3 < 80 && m.state === 'hunt' && o.root.visible
    if (look && segmentClear(camera.position.x, camera.position.y, camera.position.z, m.x, 3.9, m.z) < 0.97) look = false
    m.look = look
    if (m.state === 'hunt') {
      if (inside || m.t > C.life) {
        m.state = 'lost'
        m.t = 0
      } else if (look) {
        hurt(C.dps * dt, true)
        S.shake = Math.max(S.shake, 0.25)
        if (Math.random() < dt * 8) sfx.glitch(0.6)
        m.stepT = 0
      } else {
        m.stepT += dt
        if (m.stepT >= C.step) {
          m.stepT = 0
          // Blink closer, a little to the side.
          smoke(m.x, m.z, 10)
          const k = C.close
          const side = rnd(-0.35, 0.35)
          const nx = m.x + dx * k
          const nz = m.z + dz * k
          m.x = nx + (-dz / d) * side * d * 0.25
          m.z = nz + (dx / d) * side * d * 0.25
          if (insideShop(m.x - OX, m.z - OZ)) {
            m.x = nx
            m.z = nz
          }
          sfx.creep()
          m.glitchT = 0.25
        }
        if (d < 2.6) {
          hurt(C.hit)
          sfx.screech()
          m.state = 'lost'
          m.t = 1.5
        }
      }
    } else if (m.t > 2.2) {
      endMonster()
      return null
    }
    o.root.position.set(m.x, 0.1, m.z)
    o.root.rotation.y = Math.atan2(dx, dz)
    // Head tilts, slowly, toward you; pupils shake while you look; fingers twitch.
    o.headG.rotation.z = Math.sin(time * 0.7) * 0.35 + (look ? Math.sin(time * 40) * 0.05 : 0)
    o.headG.rotation.x = -0.15 + Math.sin(time * 0.5) * 0.08
    o.neck.rotation.y = Math.sin(time * 0.3) * 0.15
    for (const p of o.pupils) p.scale.setScalar(look ? 1.6 + Math.sin(time * 30) * 0.3 : 1)
    o.arms.forEach((a, i) => {
      a.up.pivot.rotation.z = a.s * (0.08 + Math.sin(time * 0.8 + i) * 0.04)
      a.up.pivot.rotation.x = Math.sin(time * 0.6 + i * 2) * 0.06
      a.fore.pivot.rotation.x = -0.05
      a.fingers.forEach((f, j) => (f.rotation.x = Math.sin(time * 6 + j + i * 3) * 0.4 - 0.3))
    })
    o.ring.material.opacity = 0.6 + Math.sin(time * 3) * 0.3
    if (m.glitchT > 0) {
      m.glitchT -= dt
      o.root.visible = Math.random() < 0.5
    } else if (m.state === 'lost') o.root.visible = Math.random() < 0.6
    else o.root.visible = true
    if (Math.random() < dt * 6) fx.spawn(m.x + rnd(-0.6, 0.6), rnd(0.1, 0.6), m.z + rnd(-0.6, 0.6), 0, rnd(0.2, 0.6), 0, { color: '#14000a', life: 1.2, size: 0.3, gravity: 0.6, drag: 1.2 })
    return { d, look }
  }

  // --- Public ------------------------------------------------------------------------------
  let remote = false // co-op guest
  const api = {
    reset,
    setRemote(on) {
      remote = on
    },
    snapshot: () => ({ night: S.night, nights: S.nights, power: S.power, lights: S.lights, powerKind: S.powerKind }),
    apply(s) {
      if (s.night && !S.night) api.dusk()
      else if (!s.night && S.night) api.dawn()
      S.nights = s.nights
      if (!s.power && S.power) {
        cutPower()
        S.powerKind = s.powerKind
      } else if (s.power && !S.power) {
        S.power = true
        setPowerVisual(true)
        ctx.setPower?.(true)
        if (S.game) S.game.close()
        S.flick = -0.7
      }
      if (!s.lights && S.lights) cutLights()
      else if (s.lights && !S.lights) {
        S.lights = true
        setLightsVisual(true)
      }
    },
    remoteFix(kind) {
      if (kind === 'power' && !S.power) fixPower()
      else if (kind === 'lights' && !S.lights) fixLights()
    },
    hud: nhud,
    isInside: (lx, lz) => insideShop(lx, lz),
    get isNight() {
      return S.night
    },
    get nights() {
      return S.nights
    },
    get dead() {
      return S.dead
    },
    get power() {
      return S.power
    },
    get health() {
      return S.hp
    },
    dusk() {
      if (S.night) return
      S.night = true
      S.first = true
      S.nextAt = run.time() + N.first
      lighting?.setNight(true)
      nhud.setNight(true)
      sfx.dusk()
      nhud.announce(`NIGHT ${S.nights + 1}`, 'Stay inside the shop when it gets dark!', 'night', 3600)
    },
    dawn() {
      if (!S.night) return
      S.night = false
      S.nights++
      endMonster(true)
      if (S.game) S.game.close()
      if (!S.power) {
        S.power = true
        setPowerVisual(true)
        ctx.setPower?.(true)
      }
      if (!S.lights) {
        S.lights = true
        setLightsVisual(true)
      }
      S.hp = N.health
      lighting?.setNight(false)
      nhud.setNight(false)
      nhud.setBanner(null)
      sfx.dawn()
      sfx.danger(0)
      nhud.announce(`YOU SURVIVED NIGHT ${S.nights}!`, `+${N.nightBonus} Cash when your shift ends`, 'dawn', 3600)
    },
    // Something to do where you stand (fix the box / tape the cable), or null.
    findAction(lx, lz) {
      if (S.dead) return null
      if (!S.power && Math.hypot(lx - BOX_FRONT.x, lz - BOX_FRONT.z) < BOX_FRONT.r) {
        return { id: 'fixpower', text: 'Fix power', color: 'btn-yellow', run: () => openGame(S.powerKind) }
      }
      if (!S.lights) {
        for (const c of cable.cuts) {
          if (Math.hypot(lx - (c.p.x - OX), lz - (c.p.z - OZ)) < 3.2) return { id: 'tape', text: 'Tape the cable', color: 'btn-yellow', run: () => openGame('tape') }
        }
      }
      return null
    },
    // Where the quest arrow should point instead of the quest (or null).
    target(lx, lz, inside) {
      if (S.monster && S.monster.state === 'hunt' && !inside) {
        let best = ENTRANCES[0]
        for (const e of ENTRANCES) if (Math.hypot(e[0] - lx, e[1] - lz) < Math.hypot(best[0] - lx, best[1] - lz)) best = e
        return [OX + best[0], 2.2, OZ + best[1]]
      }
      if (!S.power) return [OX + BOX.x, BOX.y + 6.6, OZ + BOX.z - 0.3]
      if (!S.lights) {
        const m = cable.cuts[1].p
        return [m.x, 4.6, m.z]
      }
      return null
    },
    // A text for the quest card while something needs doing (or null).
    banner() {
      if (!S.night) return null
      if (!S.power) return { title: 'NO POWER!', sub: 'Fix the power box outside', icon: 'power' }
      if (!S.lights) return { title: 'LIGHTS OUT!', sub: 'Tape the cable in the car park', icon: 'lights' }
      return null
    },
    update(dt, time, lx, lz) {
      const inside = insideShop(lx, lz)
      const p = player.renderPosition

      // --- Schedule incidents ---
      if (S.night && !S.dead) {
        if (time >= S.nextAt) {
          S.nextAt = time + rnd(...N.gap)
          const repairs = []
          if (S.power) repairs.push('power')
          if (S.lights) repairs.push('lights')
          let pick
          // A co-op guest only meets its own monsters: what breaks is the host's.
          if (remote) pick = !inside && !S.monster && Math.random() < N.dangerChance ? (Math.random() < 0.58 ? 'stalker' : 'watcher') : null
          else if (S.first) pick = 'power'
          else if (!inside && !S.monster && (Math.random() < N.dangerChance || !repairs.length)) pick = Math.random() < 0.58 ? 'stalker' : 'watcher'
          else pick = repairs[Math.floor(Math.random() * repairs.length)]
          S.first = false
          if (pick === 'power') cutPower()
          else if (pick === 'lights') cutLights()
          else if (pick) spawnMonster(pick)
        }
        // Stepping outside at night can draw something out.
        const od = N.outsideDanger
        if (S.wasInside && !inside && !S.monster && time - S.lastMonsterEnd > od.cooldown && Math.random() < od.chance) S.pendingAt = time + od.after + Math.random() * 4
        if (S.pendingAt && time >= S.pendingAt) {
          S.pendingAt = 0
          if (!inside && !S.monster) spawnMonster(Math.random() < 0.6 ? 'stalker' : 'watcher')
        }
        if (inside && !S.wasInside && S.monster) {
          sfx.safe()
          if (time > S.safeToastAt) {
            S.safeToastAt = time + 6
            hud.toast("You're safe inside... for now", 'info')
          }
        }
      }
      S.wasInside = inside

      // --- Monsters ---
      let danger = 0
      let title = ''
      let sub = ''
      let glitch = 0.15
      const m = S.monster
      if (m && !S.dead) {
        const r = m.kind === 'stalker' ? updateStalker(m, dt, time, inside, p.x, p.z) : updateWatcher(m, dt, time, inside, p.x, p.z)
        if (r && S.monster && S.monster.state === 'hunt' && !inside) {
          if (m.kind === 'stalker') {
            danger = 0.35 + 0.65 * clamp(1 - r.d / 38, 0, 1)
            title = 'RUN INSIDE!'
            sub = 'Get to the kitchen!'
            glitch = 0.1 + danger * 0.35
          } else {
            danger = r.look ? 0.95 : 0.4 + 0.4 * clamp(1 - r.d / 30, 0, 1)
            title = "DON'T LOOK AT IT!"
            sub = 'Look away and get inside!'
            glitch = r.look ? 0.32 : 0.12
          }
        }
      }
      if (S.dead) {
        danger = 1
        S.deathT += dt
      }
      S.dangerK += (danger - S.dangerK) * Math.min(1, dt * 5)
      nhud.setDanger(S.dangerK, S.dead ? '' : title, sub, glitch)
      sfx.danger(S.dead ? 0 : danger)

      // --- Health ---
      if (!S.dead && inside) S.hp = Math.min(N.health, S.hp + N.regen * dt)
      nhud.setHealth(S.hp, N.health, S.night && (S.hp < N.health || danger > 0))

      // --- Lights: shop (power + night), street lamps (lights + night) ---
      let shopTarget = S.night ? 1 : 0
      if (!S.power) shopTarget = 0
      // Flicker while the power dies / comes back.
      if (S.flick > 0) {
        S.flick -= dt
        shopTarget = Math.random() < 0.5 ? 1 : 0.1
        if (Math.random() < dt * 10) sfx.flicker()
      } else if (S.flick < 0) {
        S.flick = Math.min(0, S.flick + dt)
        shopTarget = Math.random() < 0.6 ? 1 : 0.2
      }
      S.lightsLevel += (shopTarget - S.lightsLevel) * Math.min(1, dt * (S.flick ? 30 : 4))
      for (const l of shopLights) l.intensity = S.lightsLevel * 26
      CEIL_LAMP.emissiveIntensity = S.power ? (S.night ? 0.4 + S.lightsLevel * 1.4 : LAMP_DAY) : S.lightsLevel * 1.4
      const lampTarget = S.night ? (S.lights ? 1 : Math.random() < 0.04 ? 0.5 : 0) : 0
      S.lampLevel += (lampTarget - S.lampLevel) * Math.min(1, dt * 6)
      lampBulb.emissiveIntensity = BULB_DAY + S.lampLevel * 3.2

      // --- Fog + grain ---
      const fogWant = (S.night ? 1 : 0) + (S.night && (!S.lights || danger > 0) ? 0.6 : 0) + (S.dead ? 0.4 : 0)
      S.fogK += (fogWant - S.fogK) * Math.min(1, dt * 0.8)
      applyFog(S.fogK)
      nhud.setNightGrain(S.night ? 0.05 + (S.power ? 0 : 0.04) : 0)
      sfx.night(S.night ? 1 : 0)

      // --- Broken things: highlight pulse, pins bob, sparks ---
      const pulse = 0.16 + (Math.sin(time * 5) * 0.5 + 0.5) * 0.22
      box.hl.material.opacity = pulse
      cable.hl.material.opacity = pulse
      box.pin.position.y = BOX.y + 3.3 + Math.sin(time * 3) * 0.15
      cable.pin.position.y = 1.6 + Math.sin(time * 3 + 1) * 0.15
      S.sparkT -= dt
      if (S.sparkT <= 0) {
        S.sparkT = rnd(0.25, 0.9)
        const sparkAt = (x, y, z, n) => {
          fx.burst(x, y, z, n, { colors: ['#fff6a0', '#ffd21f', '#ffffff', '#ff9a1f'], speed: 2.6, up: 2.4, size: 0.045, life: 0.35, gravity: -12 })
          const d = Math.hypot(x - p.x, z - p.z)
          if (d < 16) sfx.spark(1 - d / 16)
        }
        if (!S.power) sparkAt(OX + BOX.x + rnd(-0.6, 0.6), BOX.y + rnd(1, 2.6), OZ + BOX.z - 0.35, 8)
        if (!S.lights) {
          const c = cable.cuts[Math.floor(Math.random() * 3)]
          sparkAt(c.p.x, 0.2, c.p.z, 7)
        }
      }
      for (const c of cable.cuts) if (c.fray.visible) c.fray.rotation.y += dt * 0.5
      // Power box door swings open while you work on it.
      box.door += (box.doorTarget - box.door) * Math.min(1, dt * 7)
      box.hinge.rotation.y = box.door * 1.9

      // --- Camera shake / death fall (camera.update has already run this frame) ---
      S.shake = Math.max(0, S.shake - dt * 2.2)
      const sh = S.shake + (S.monster?.look ? 0.08 : 0)
      if (sh > 0.001) {
        camera.position.x += (Math.random() - 0.5) * sh * 0.22
        camera.position.y += (Math.random() - 0.5) * sh * 0.22
        camera.rotateZ((Math.random() - 0.5) * sh * 0.06)
      }
      if (S.dead) {
        const k = Math.min(1, S.deathT / 1.2)
        camera.position.y -= k * k * 1.25
        camera.rotateZ(k * 0.9)
        camera.rotateX(k * 0.35)
      }

      fx.update(dt)
      nhud.update(dt, time)
      // Banner over the quest card.
      if (!S.dead) nhud.setBanner(api.banner())
    },
    // The run ended: lights, fog and sounds back to day; input back.
    end() {
      if (S.game) S.game.close()
      endMonster(true)
      setInputBlocked(false)
      ctx.setPower?.(true)
      reset()
    },
    // Dev: __game.run.night.debug.trigger('stalker')
    debug: {
      trigger: (k) => (k === 'power' ? cutPower() : k === 'lights' ? cutLights() : spawnMonster(k)),
      hurt: (n) => hurt(n),
      state: S,
    },
  }
  reset()
  return api
}
