// The production line inside the Scoop Shop: the conveyor's inside belt (conveyor.js)
// carries on along the south wall through machines the player buys in turn (run money):
//   Auto-Blender   ice in -> ice cream tubs out (twin striped heads spin, timer display)
//   Auto-Scooper   tubs in -> 3-scoop cones out (yellow robot arm, glass cone tube),
//                  onto the cone table at the end of the line ("xN", Take cones)
//   Flavor Machine between the two: turns the tubs into the selected flavour (pink
//                  FLAVORS sign, arm + nozzle); flavours sell for more
// Until the scooper exists, the blender's tubs collect on a side tray (Take ice cream).
// Cones still have to be picked up and handed over at the window by the player.
//
// Items riding the belts are InstancedMeshes per (kind, flavour); machines are baked
// groups with a few live parts (heads, arm, display canvas, lamp). Nothing allocates per
// frame except when an item is created.
import { CanvasTexture, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three'
import { RUN } from '../config.js'
import { RAPIER, addFixed } from '../physics.js'
import { bake } from '../bake.js'
import { fontReady } from '../propkit.js'
import { makeCanvas, outlined, paintWaffle, roundRect } from '../lobby/paint.js'
import { GEO, OX, OZ, decal, decalMat, mat, tex } from './kit.js'
import { drawFace } from './paint.js'
import { money } from './freezer.js'
import { BELT, buyPad, segment } from './conveyor.js'
import { blenderHead, coneModel, tubModel } from './models.js'
import { FLOOR } from './interior.js'

export const FLAVORS = {
  vanilla: { name: 'Vanilla', cream: '#f6ecd6', mult: 1, price: 0, bg: ['#ffe9b8', '#f5c46a'] },
  strawberry: { name: 'Strawberry', cream: '#ffadc9', mult: 1.5, price: RUN.line.flavorPrices.strawberry, bg: ['#ffb3d1', '#ff5f9e'] },
  chocolate: { name: 'Chocolate', cream: '#7a4a2a', mult: 2, price: RUN.line.flavorPrices.chocolate, bg: ['#a8714a', '#6b3d1f'] },
  mint: { name: 'Mint', cream: '#a6efcf', mult: 3, price: RUN.line.flavorPrices.mint, bg: ['#9ff0c8', '#2bb07a'] },
}
export const FLAVOR_IDS = Object.keys(FLAVORS)

const Z = BELT.z
const TOP = BELT.top
export const LINE = {
  blender: { cx: -41.5, len: 3.4, pad: { x: -41.5, z: -11.4, r: 1.4 } },
  flavor: { cx: -46.3, len: 3.0, pad: { x: -46.3, z: -11.4, r: 1.4 } },
  scooper: { cx: -51.0, len: 2.8, pad: { x: -51.0, z: -11.4, r: 1.4 } },
  tray: { x: -45.0, z: -12.4, r: 1.3 }, // tubs collect here until the scooper is built
  table: { x0: -53.0, x1: -55.15, z: Z, take: { x: -54.0, z: -12.5, r: 1.7 } },
}
const end = (m, s) => m.cx + (s * m.len) / 2 // s = +1 input end (east), -1 output end
const SEG_A = [BELT.inX1, end(LINE.flavor, 1) + 0.2] // blender section (through the blender)
const SEG_B = [SEG_A[1], end(LINE.scooper, 1)] // to the scooper (through the flavour machine)
const SEG_C = [end(LINE.scooper, -1), LINE.table.x0 + 0.05] // scooper -> table

// --- Painters --------------------------------------------------------------------------------
function paintBadge(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2 - 3, 0, Math.PI * 2)
  ctx.fillStyle = '#2a2d38'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2 - 14, 0, Math.PI * 2)
  ctx.fillStyle = '#f2efe8'
  ctx.fill()
  drawFace(ctx, 'cone', size / 2, size / 2, size * 0.6)
  return c
}
function paintHazard(w = 256, h = 32) {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffcd1c'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#1b1f3a'
  for (let x = -h; x < w + h; x += h) {
    ctx.beginPath()
    ctx.moveTo(x, h)
    ctx.lineTo(x + h / 2, 0)
    ctx.lineTo(x + h, 0)
    ctx.lineTo(x + h / 2, h)
    ctx.fill()
  }
  return c
}
// A live LED display: dark glass, green digits, three status lights under it.
function display() {
  const w = 256
  const h = 128
  const c = makeCanvas(w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let last = ''
  const draw = (text, lights = 0) => {
    const key = text + lights
    if (key === last) return
    last = key
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#0d0f16'
    ctx.fillRect(0, 0, w, h)
    ctx.font = '700 62px Fredoka, "Arial Black", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#5dff9a'
    ctx.shadowColor = '#2bff7a'
    ctx.shadowBlur = 12
    ctx.fillText(text, w / 2, h * 0.42)
    ctx.shadowBlur = 0
    const cols = ['#ffffff', '#ff9f2e', '#3bff7a']
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(w / 2 - 36 + i * 36, h * 0.84, 7, 0, Math.PI * 2)
      ctx.fillStyle = i < lights ? cols[i] : '#2a2d38'
      ctx.fill()
    }
    t.needsUpdate = true
  }
  draw('0:00')
  fontReady.then(() => {
    const k = last
    last = ''
    draw(k.slice(0, -1), +k.slice(-1))
  })
  const m = new Mesh(new PlaneGeometry(1.0, 0.5), new MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.3 }))
  m.userData.draw = draw
  return m
}
// Rounded pill sprite with a big "xN" (the cone table counter) / a word (FLAVORS).
function pillSprite(text, colors, h = 0.9) {
  const W = 384
  const H = 160
  const c = makeCanvas(W, H)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let state = { text, colors }
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    roundRect(ctx, 6, 6, W - 12, H - 12, (H - 12) / 2)
    ctx.fillStyle = '#1b1f3a'
    ctx.fill()
    roundRect(ctx, 14, 12, W - 28, H - 28, (H - 28) / 2)
    const g = ctx.createLinearGradient(0, 12, 0, H - 16)
    g.addColorStop(0, state.colors[0])
    g.addColorStop(1, state.colors[1])
    ctx.fillStyle = g
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = 0.14
    ctx.fillStyle = '#fff'
    for (let y = 0; y < H; y += 24) for (let x = (y / 24) % 2 ? 24 : 0; x < W; x += 48) ctx.fillRect(x, y, 24, 24)
    ctx.restore()
    outlined(ctx, state.text, W / 2, H / 2 - 2, H * 0.52, { stroke: '#1b1f3a', maxW: W - 50 })
    t.needsUpdate = true
  }
  draw()
  fontReady.then(draw)
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  s.scale.set((h * W) / H, h, 1)
  s.userData.set = (text, colors = state.colors) => {
    if (text === state.text && colors === state.colors) return
    state = { text, colors }
    draw()
  }
  return s
}

// --- A path along the belt (straight, along -X at z = Z) ---------------------------------------
const along = (x0, x1, y = TOP + 0.05) => ({ x0, x1, y, length: x0 - x1, at: (u, out) => out.set(OX + x0 - u, y, OZ + Z) })

// Generic machine body centred on the belt: grey cabinet the belt runs through (dark
// hatches both ends), dark band and top plate, control panel with an LED display, a lamp
// and a cone badge on the front (+Z) face, hazard stripe over the intake.
function machineBody(len, { badge = true } = {}) {
  const g = new Group()
  const add = (geo, m, x, y, z, sx, sy, sz) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    o.scale.set(sx, sy, sz)
    g.add(o)
    return o
  }
  const grey = mat('#dcd8cf', { roughness: 0.5 })
  const dark = mat('#2a2d38', { roughness: 0.6 })
  const D = 2.0
  const H = 1.5
  add(GEO.box, grey, 0, FLOOR + H / 2 + 0.06, 0, len, H, D)
  add(GEO.box, dark, 0, FLOOR + 0.06, 0, len - 0.1, 0.12, D - 0.1)
  add(GEO.box, dark, 0, FLOOR + H + 0.1, 0, len + 0.1, 0.12, D + 0.1)
  add(GEO.box, grey, 0, FLOOR + H + 0.19, 0, len + 0.16, 0.07, D + 0.16)
  for (const s of [-1, 1]) add(GEO.box, mat('#0d0f16', { roughness: 0.9 }), (s * len) / 2 + s * 0.02, TOP + 0.25, 0, 0.04, 0.6, 1.7)
  add(GEO.box, dark, len * 0.12, FLOOR + 0.85, D / 2 + 0.02, len * 0.5, 0.7, 0.04) // panel
  for (let i = 0; i < 4; i++) add(GEO.box, mat('#11131a'), len * 0.12, FLOOR + 0.3 + i * 0.07, D / 2 + 0.03, len * 0.5, 0.035, 0.02)
  const hz = new Mesh(new PlaneGeometry(1.7, 0.16), new MeshStandardMaterial({ map: tex(paintHazard()), roughness: 0.5 }))
  hz.position.set(len / 2 + 0.05, TOP + 0.66, 0)
  hz.rotation.y = Math.PI / 2
  g.add(hz)
  const frame = bake(g, true)
  frame.traverse((o) => o.isMesh && (o.receiveShadow = true))
  const out = new Group()
  out.add(frame)
  const disp = display()
  disp.position.set(len * 0.2, FLOOR + 0.9, D / 2 + 0.05)
  out.add(disp)
  const lampMat = mat('#fff3a0', { emissive: '#ffd21f', emissiveIntensity: 0.2, roughness: 0.3 })
  const lamp = new Mesh(GEO.sphere, lampMat)
  lamp.scale.set(0.13, 0.13, 0.06)
  lamp.position.set(-len * 0.15, FLOOR + 0.9, D / 2 + 0.05)
  out.add(lamp)
  if (badge) {
    const b = new Mesh(new PlaneGeometry(0.62, 0.62), new MeshStandardMaterial({ map: tex(paintBadge()), transparent: true, roughness: 0.5 }))
    b.position.set(-len * 0.35, FLOOR + 0.75, D / 2 + 0.05)
    out.add(b)
  }
  return { group: out, disp, lampMat, topY: FLOOR + H + 0.23 }
}

// Pop-in animation for something just bought: y-scale overshoot over ~0.55 s.
function popper() {
  let t = 1
  let target = null
  return {
    start(obj) {
      target = obj
      t = 0
      obj.scale.set(1, 0.01, 1)
    },
    update(dt) {
      if (t >= 1 || !target) return
      t = Math.min(1, t + dt / 0.55)
      const k = t < 1 ? 1 + Math.sin(t * Math.PI) * 0.14 - (1 - t) * (1 - t) : 1
      target.scale.set(1 + (1 - k) * 0.2, Math.max(0.01, k), 1 + (1 - k) * 0.2)
    },
  }
}

export function buildLine(scene, updates, { fx, sfx, conveyor, getPlayer, stats }) {
  const v = new Vector3()
  const m4 = new Matrix4()
  const q = new Quaternion()
  const one = new Vector3(1, 1, 1)

  // --- Belts (each shown when its machine is built) ---------------------------------------
  const belt = (x0, x1) => {
    const s = segment(x0 - x1, BELT.width, { legs: TOP - FLOOR, startCap: false, endRoller: true })
    s.group.position.set(OX + x0, TOP, OZ + Z)
    s.group.visible = false
    scene.add(s.group)
    return s
  }
  const segA = belt(...SEG_A)
  const segB = belt(...SEG_B)
  const segC = belt(...SEG_C)
  const collide = (x0, x1) => {
    const c = addFixed(RAPIER.ColliderDesc.cuboid((x0 - x1) / 2, (TOP + 0.2 - FLOOR) / 2, 1.0), { x: OX + (x0 + x1) / 2, y: (TOP + 0.2 + FLOOR) / 2, z: OZ + Z })
    c.setEnabled(false)
    return c
  }
  const colA = collide(...SEG_A)
  const colB = collide(...SEG_B)
  const colC = collide(SEG_C[0], LINE.table.x1)

  // --- Machines ---------------------------------------------------------------------------------
  // Auto-Blender: twin bowls under two striped heads on an arm from a back column.
  const BLm = LINE.blender
  const bl = machineBody(BLm.len)
  bl.group.position.set(OX + BLm.cx, 0, OZ + Z)
  const blTop = new Group()
  const steel = mat('#c7d0de', { roughness: 0.35, metalness: 0.5 })
  const white = mat('#f2f2f0', { roughness: 0.45 })
  const dark = mat('#2a2d38', { roughness: 0.6 })
  const bowlX = [0.55, -0.6]
  for (const x of bowlX) {
    const b = new Mesh(new CylinderGeometry(0.5, 0.45, 0.55, 18), white)
    b.position.set(x, bl.topY + 0.28, 0.05)
    const band = new Mesh(new CylinderGeometry(0.505, 0.5, 0.1, 18), dark)
    band.position.set(x, bl.topY + 0.22, 0.05)
    blTop.add(b, band)
  }
  const col = new Mesh(GEO.box, steel)
  col.scale.set(0.35, 2.2, 0.4)
  col.position.set(1.3, bl.topY + 1.1, -0.7)
  const arm = new Mesh(GEO.box, steel)
  arm.scale.set(2.6, 0.32, 0.4)
  arm.position.set(0.1, bl.topY + 2.1, -0.7)
  const arm2 = new Mesh(GEO.box, steel)
  arm2.scale.set(2.2, 0.22, 0.3)
  arm2.position.set(0, bl.topY + 1.95, -0.25)
  blTop.add(col, arm, arm2)
  const blBaked = bake(blTop, true)
  bl.group.add(blBaked)
  const heads = bowlX.map((x) => {
    const hd = blenderHead(0.62)
    hd.position.set(x, bl.topY + 1.55, 0.05)
    bl.group.add(hd)
    return hd
  })
  scene.add(bl.group)

  // Flavor Machine: flavour tanks on top, a yellow arm with a nozzle, a pink badge, a sign.
  const FLm = LINE.flavor
  const fl = machineBody(FLm.len)
  fl.group.position.set(OX + FLm.cx, 0, OZ + Z)
  const flTop = new Group()
  const yellow = mat('#ffcd1c', { roughness: 0.4 })
  const tanks = []
  FLAVOR_IDS.forEach((id, i) => {
    const tk = new Mesh(new CylinderGeometry(0.2, 0.2, 0.5, 12), mat(FLAVORS[id].cream, { roughness: 0.4 }))
    tk.position.set(0.9 - i * 0.5, fl.topY + 0.25, -0.6)
    flTop.add(tk)
    const cap = new Mesh(new CylinderGeometry(0.22, 0.22, 0.08, 12), white)
    cap.position.set(0.9 - i * 0.5, fl.topY + 0.54, -0.6)
    flTop.add(cap)
    tanks.push(tk)
  })
  const fcol = new Mesh(GEO.box, yellow)
  fcol.scale.set(0.3, 1.6, 0.3)
  fcol.position.set(-1.0, fl.topY + 0.8, 0.5)
  const farm = new Mesh(GEO.box, yellow)
  farm.scale.set(1.5, 0.26, 0.3)
  farm.position.set(-0.35, fl.topY + 1.55, 0.5)
  const nozzle = new Mesh(new ConeGeometry(0.12, 0.3, 10), dark)
  nozzle.rotation.x = Math.PI
  nozzle.position.set(0.3, fl.topY + 1.3, 0.5)
  flTop.add(fcol, farm, nozzle)
  const flBaked = bake(flTop, true)
  fl.group.add(flBaked)
  const fBadge = new Mesh(new PlaneGeometry(0.7, 0.7), new MeshStandardMaterial({ map: tex(paintBadge()), transparent: true, roughness: 0.5, color: '#ffc0d8' }))
  fBadge.position.set(0.3, fl.topY + 0.75, 1.0)
  fl.group.add(fBadge)
  const flSign = pillSprite('FLAVORS', ['#ff9fc0', '#ff5fa8'], 0.75)
  flSign.position.set(0, fl.topY + 2.3, 0)
  fl.group.add(flSign)
  scene.add(fl.group)

  // Auto-Scooper: a tub of ice cream with a pink band, a yellow robot arm with a scoop, a
  // glass tube full of stacked cones at the output end.
  const SCm = LINE.scooper
  const sc = machineBody(SCm.len)
  sc.group.position.set(OX + SCm.cx, 0, OZ + Z)
  const scTop = new Group()
  const tub = new Mesh(GEO.box, white)
  tub.scale.set(1.1, 0.5, 1.1)
  tub.position.set(0.55, sc.topY + 0.25, 0.1)
  const tubBand = new Mesh(GEO.box, mat('#ff7fb0', { roughness: 0.5 }))
  tubBand.scale.set(1.12, 0.12, 1.12)
  tubBand.position.set(0.55, sc.topY + 0.22, 0.1)
  const creamTop = new Mesh(GEO.box, mat('#f6ecd6', { roughness: 0.8 }))
  creamTop.scale.set(0.98, 0.04, 0.98)
  creamTop.position.set(0.55, sc.topY + 0.5, 0.1)
  scTop.add(tub, tubBand)
  const tubeBase = new Mesh(new CylinderGeometry(0.42, 0.42, 0.12, 18), dark)
  tubeBase.position.set(-0.85, sc.topY + 0.06, 0.1)
  const tubeCap = new Mesh(new CylinderGeometry(0.42, 0.42, 0.12, 18), dark)
  tubeCap.position.set(-0.85, sc.topY + 1.75, 0.1)
  scTop.add(tubeBase, tubeCap)
  const waffle = new MeshStandardMaterial({ map: tex(paintWaffle()), roughness: 0.8 })
  const cg = new ConeGeometry(0.2, 0.5, 12)
  for (let i = 0; i < 9; i++) {
    const c = new Mesh(cg, waffle)
    c.rotation.x = Math.PI
    c.position.set(-0.85, sc.topY + 0.38 + i * 0.13, 0.1)
    scTop.add(c)
  }
  const scBaked = bake(scTop, true)
  sc.group.add(scBaked, creamTop)
  const glassTube = new Mesh(new CylinderGeometry(0.38, 0.38, 1.6, 18, 1, true), new MeshStandardMaterial({ color: '#dff3ff', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false }))
  glassTube.position.set(-0.85, sc.topY + 0.9, 0.1)
  sc.group.add(glassTube)
  // Robot arm: base on the machine's back, shoulder (yaw), upper arm, forearm, scoop.
  const armBase = new Mesh(new CylinderGeometry(0.22, 0.26, 0.3, 14), yellow)
  armBase.position.set(0.0, sc.topY + 0.15, -0.65)
  sc.group.add(armBase)
  const shoulder = new Group()
  shoulder.position.set(0.0, sc.topY + 0.3, -0.65)
  sc.group.add(shoulder)
  const upper = new Mesh(GEO.box, yellow)
  upper.scale.set(0.2, 0.9, 0.2)
  upper.position.y = 0.45
  shoulder.add(upper)
  const elbow = new Group()
  elbow.position.y = 0.9
  shoulder.add(elbow)
  const fore = new Mesh(GEO.box, yellow)
  fore.scale.set(0.18, 0.18, 0.9)
  fore.position.z = 0.45
  elbow.add(fore)
  const scoopHead = new Mesh(new CylinderGeometry(0.12, 0.08, 0.14, 12), mat('#c9ccd3', { metalness: 0.6, roughness: 0.25 }))
  scoopHead.position.set(0, -0.12, 0.9)
  elbow.add(scoopHead)
  const armBall = new Mesh(GEO.sphere, mat('#f6ecd6', { roughness: 0.7 }))
  armBall.scale.setScalar(0.12)
  armBall.position.set(0, -0.2, 0.9)
  armBall.visible = false
  elbow.add(armBall)
  scene.add(sc.group)

  // Side tray for tubs (before the scooper) and the cone table at the end of the line.
  const trayG = new Group()
  const T = LINE.tray
  const trayTop = new Mesh(GEO.box, steel)
  trayTop.scale.set(1.3, 0.08, 1.0)
  trayTop.position.set(OX + T.x, FLOOR + 0.9, OZ + T.z)
  trayG.add(trayTop)
  for (const [dx, dz] of [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4]]) {
    const l = new Mesh(GEO.box, dark)
    l.scale.set(0.08, 0.86, 0.08)
    l.position.set(OX + T.x + dx, FLOOR + 0.45, OZ + T.z + dz)
    trayG.add(l)
  }
  const trayBaked = bake(trayG, true)
  trayBaked.visible = false
  scene.add(trayBaked)
  const TB = LINE.table
  const tableG = new Group()
  const tlen = TB.x0 - TB.x1
  const ttop = new Mesh(GEO.box, mat('#e4e6ea', { roughness: 0.4 }))
  ttop.scale.set(tlen, 0.1, 1.9)
  ttop.position.set(OX + (TB.x0 + TB.x1) / 2, TOP - 0.05, OZ + Z)
  tableG.add(ttop)
  for (const s of [-1, 1]) {
    const rail = new Mesh(GEO.cyl8, mat('#dfe2e8', { roughness: 0.3, metalness: 0.3 }))
    rail.scale.set(0.05, tlen, 0.05)
    rail.rotation.z = Math.PI / 2
    rail.position.set(OX + (TB.x0 + TB.x1) / 2, TOP + 0.35, OZ + Z + s * 0.9)
    tableG.add(rail)
    for (const x of [TB.x0 - 0.15, TB.x1 + 0.15]) {
      const p = new Mesh(GEO.cyl8, mat('#dfe2e8', { roughness: 0.3, metalness: 0.3 }))
      p.scale.set(0.04, 0.35, 0.04)
      p.position.set(OX + x, TOP + 0.17, OZ + Z + s * 0.9)
      tableG.add(p)
      const leg = new Mesh(GEO.box, dark)
      leg.scale.set(0.12, TOP - FLOOR - 0.1, 0.12)
      leg.position.set(OX + x, (TOP + FLOOR - 0.1) / 2, OZ + Z + s * 0.8)
      tableG.add(leg)
    }
  }
  const tableBaked = bake(tableG, true)
  tableBaked.visible = false
  scene.add(tableBaked)
  const coneCount = pillSprite('x0', [FLAVORS.vanilla.bg[0], FLAVORS.vanilla.bg[1]], 0.8)
  coneCount.position.set(OX + (TB.x0 + TB.x1) / 2, TOP + 1.9, OZ + Z)
  coneCount.visible = false
  scene.add(coneCount)
  const trayCount = pillSprite('x0', ['#ffffff', '#d8d8d8'], 0.6)
  trayCount.position.set(OX + T.x, FLOOR + 2.2, OZ + T.z)
  trayCount.visible = false
  scene.add(trayCount)
  // Yellow floor boxes round each machine.
  const boxMat = decalMat({ map: tex(paintOutlineBox()), transparent: true })
  const boxes = [BLm, FLm, SCm].map((m) => {
    const d = decal(scene, m.len + 1.0, 3.0, boxMat, m.cx, FLOOR + 0.013, Z + 0.4)
    d.visible = false
    return d
  })

  // Buy pads.
  const pads = {
    blender: buyPad(scene, BLm.pad.x, BLm.pad.z, FLOOR, 'blender', 'Auto-Blender', money(RUN.line.blenderPrice), { top: '#7cf05c', bottom: '#2bb02a', rim: '#136b16', disc: '#e3262e', height: 2.0 }, 1.4),
    scooper: buyPad(scene, SCm.pad.x, SCm.pad.z, FLOOR, 'scooper', 'Auto-Scooper', money(RUN.line.scooperPrice), { top: '#7cf05c', bottom: '#2bb02a', rim: '#136b16', disc: '#e3262e', height: 2.0 }, 1.4),
    flavor: buyPad(scene, FLm.pad.x, FLm.pad.z, FLOOR, 'cone', 'Flavor Machine', money(RUN.line.flavorPrice), { top: '#7cf05c', bottom: '#2bb02a', rim: '#136b16', disc: '#ff5fa8', height: 2.0 }, 1.4),
  }
  for (const p of Object.values(pads)) p.bb.position.y = FLOOR + 3.3

  // --- Items: instanced tubs and cones per flavour -------------------------------------------
  const MAXI = 24
  const inst = {}
  for (const id of FLAVOR_IDS) {
    for (const kind of ['tub', 'cone']) {
      const model = kind === 'tub' ? tubModel() : coneModel(3)
      // Tint only the cream by baking the flavour colour into the vertex colours.
      tintCream(model.geometry, FLAVORS[id].cream)
      const im = new InstancedMesh(model.geometry, model.material, MAXI)
      im.count = 0
      im.castShadow = true
      im.frustumCulled = false
      scene.add(im)
      inst[kind + id] = { im, n: 0 }
    }
  }
  const draw = (kind, flavor, p, yaw = 0, s = 1) => {
    const e = inst[kind + flavor]
    if (e.n >= MAXI) return
    q.setFromAxisAngle(UP, yaw)
    m4.compose(p, q, one.set(s, s, s))
    e.im.setMatrixAt(e.n++, m4)
  }

  // Lanes: items ride a straight piece and call onEnd at its end (true = taken).
  function lane(path, kind, onEnd) {
    return { path, kind, items: [], onEnd }
  }
  const tubLane = lane(null, 'tub', null)
  const tub2Lane = lane(along(end(FLm, -1), end(SCm, 1)), 'tub', null)
  const coneLane = lane(along(end(SCm, -1), TB.x0 - 0.1, TOP + 0.02), 'cone', null)
  function moveLane(L, dt) {
    let ahead = Infinity
    let w = 0
    for (const it of L.items) {
      const nu = Math.min(it.u + dt * RUN.conveyor.speed * 0.8, ahead - 0.75, L.path.length)
      if (nu > it.u) it.u = nu
      if (it.u >= L.path.length - 0.02 && L.onEnd(it)) continue
      ahead = it.u
      L.items[w++] = it
      L.path.at(it.u, v)
      draw(L.kind, it.flavor, v, it.spin)
    }
    L.items.length = w
  }
  const laneFree = (L) => !L.items.length || L.items[L.items.length - 1].u > 0.8

  // --- State ------------------------------------------------------------------------------------
  const st = {}
  function resetState() {
    Object.assign(st, {
      blender: false,
      scooper: false,
      flavor: false,
      flavorSel: 'vanilla',
      flavorsOwned: { vanilla: true, strawberry: false, chocolate: false, mint: false },
      blQ: 0, // ice waiting inside the blender
      blT: -1, // processing time (s), -1 idle
      blHeld: false, // a finished tub waiting for room on the belt
      flQ: [], // tubs inside the flavour machine (their flavours)
      flT: -1,
      scQ: [], // tubs waiting in the scooper
      scT: -1,
      tray: 0,
      table: {}, // cones on the table by flavour
      tableN: 0,
      spray: 0,
    })
  }
  resetState()
  const blendTime = () => stats.autoBlendTime()
  const scoopTime = () => stats.autoScoopTime()

  // Ice from the inside belt (conveyor handoff): the blender's hatch takes it if not full.
  function feed() {
    if (!st.blender || st.blQ >= RUN.line.blenderQueue) return false
    st.blQ++
    const p = conveyor
    void p
    return true
  }

  // Routing of tubs coming off the blender lane.
  function setRoutes() {
    const x0 = end(BLm, -1)
    const x1 = st.flavor ? end(FLm, 1) : st.scooper ? end(SCm, 1) : SEG_A[1]
    tubLane.path = along(x0, x1)
    tubLane.onEnd = (it) => {
      if (st.flavor) {
        if (st.flQ.length >= 2) return false
        st.flQ.push(it.flavor)
        return true
      }
      if (st.scooper) return toScooper(it)
      if (st.tray >= RUN.line.trayMax) return false
      st.tray++
      fx?.burst(OX + T.x, FLOOR + 1.1, OZ + T.z, 4, { colors: ['#ffffff', '#f6ecd6'], speed: 1, up: 1.5, size: 0.05, life: 0.35 })
      sfx.plop(st.tray)
      return true
    }
    tub2Lane.onEnd = toScooper
    coneLane.onEnd = (it) => {
      if (st.tableN >= RUN.line.tableMax) return false
      st.table[it.flavor] = (st.table[it.flavor] || 0) + 1
      st.tableN++
      sfx.pop()
      fx?.burst(OX + TB.x0 - 0.6, TOP + 0.6, OZ + Z, 6, { colors: ['#ffffff', FLAVORS[it.flavor].cream], speed: 1.2, up: 2, size: 0.05, life: 0.4 })
      return true
    }
  }
  function toScooper(it) {
    if (st.scQ.length >= 2) return false
    st.scQ.push(it.flavor)
    return true
  }
  setRoutes()

  // --- Purchases ---------------------------------------------------------------------------------
  const pop = { blender: popper(), flavor: popper(), scooper: popper() }
  function refresh(animate) {
    const owned = conveyor.owned
    bl.group.visible = st.blender
    fl.group.visible = st.flavor
    sc.group.visible = st.scooper
    segA.group.visible = st.blender
    segB.group.visible = st.scooper
    segC.group.visible = st.scooper
    tableBaked.visible = st.scooper
    coneCount.visible = st.scooper
    trayBaked.visible = st.blender && !st.scooper
    trayCount.visible = st.blender && !st.scooper && st.tray > 0
    colA.setEnabled(st.blender)
    colB.setEnabled(st.scooper)
    colC.setEnabled(st.scooper)
    boxes[0].visible = st.blender
    boxes[1].visible = st.flavor
    boxes[2].visible = st.scooper
    const show = (p, on) => (p.group.visible = p.bb.visible = on)
    show(pads.blender, owned && !st.blender)
    show(pads.scooper, st.blender && !st.scooper)
    show(pads.flavor, st.scooper && !st.flavor)
    conveyor.setHandoff(st.blender ? feed : null)
    setRoutes()
    void animate
  }
  function celebrate(group, x) {
    fx?.burst(OX + x, FLOOR + 2.2, OZ + Z, 36, { colors: ['#ffd21f', '#ffffff', '#ff5fa8', '#3fb8ff', '#7cf05c'], speed: 3.5, up: 4, size: 0.09, life: 1.1 })
    sfx.buy()
    sfx.win()
    void group
  }

  // --- Update --------------------------------------------------------------------------------------
  let time = 0
  let humLevel = 0
  let convOwned = false
  updates.push((dt, t) => {
    time = t
    for (const k in pop) pop[k].update(dt)
    if (conveyor.owned !== convOwned) {
      convOwned = conveyor.owned
      refresh(false) // the Auto-Blender pad appears once the belt exists
    }
    if (!conveyor.owned) return
    for (const k in inst) inst[k].n = 0
    const scroll = (dt * RUN.conveyor.speed * 0.8) / BELT.width
    if (st.blender) segA.tex.offset.x += scroll
    if (st.scooper) {
      segB.tex.offset.x += scroll
      segC.tex.offset.x += scroll
    }
    const pp = getPlayer()
    const near = (x) => Math.max(0, 1 - Math.hypot(pp.x - (OX + x), pp.z - (OZ + Z)) / 14)

    // Auto-Blender.
    humLevel = 0
    if (st.blender) {
      if (st.blT < 0 && !st.blHeld && st.blQ > 0) {
        st.blQ--
        st.blT = 0
        sfx.plop(0)
      }
      if (st.blT >= 0) {
        st.blT += dt
        const k = st.blT / blendTime()
        for (const hd of heads) {
          hd.rotation.y += dt * 22
          hd.position.y = bl.topY + 1.55 - Math.min(1, k * 4) * 0.22 + Math.sin(t * 40) * 0.01
          hd.position.x += (Math.random() - 0.5) * 0.004
        }
        if (Math.random() < dt * 14) {
          const bx = bowlX[Math.random() < 0.5 ? 0 : 1]
          fx?.spawn(OX + BLm.cx + bx, bl.topY + 0.6, OZ + Z + 0.05, (Math.random() - 0.5) * 2, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2, { color: Math.random() < 0.5 ? '#dff3ff' : '#f6ecd6', size: 0.06, life: 0.5 })
        }
        humLevel = Math.max(humLevel, near(BLm.cx))
        bl.disp.userData.draw(`0:${String(Math.max(0, Math.ceil(blendTime() - st.blT))).padStart(2, '0')}`, 1 + Math.floor(k * 2.99))
        bl.lampMat.emissiveIntensity = 0.6 + Math.sin(t * 12) * 0.4
        if (st.blT >= blendTime()) {
          st.blT = -1
          st.blHeld = true
        }
      } else {
        for (const hd of heads) hd.position.y += (bl.topY + 1.55 - hd.position.y) * Math.min(1, dt * 6)
        bl.disp.userData.draw(st.blHeld ? 'FULL' : '0:00', st.blHeld ? 3 : 0)
        bl.lampMat.emissiveIntensity = 0.15
      }
      if (st.blHeld && laneFree(tubLane)) {
        st.blHeld = false
        tubLane.items.push({ u: 0, flavor: 'vanilla', spin: Math.random() * 3 })
        sfx.ding()
        fx?.burst(OX + end(BLm, -1), TOP + 0.4, OZ + Z, 8, { colors: ['#ffffff', '#f6ecd6', '#ffd21f'], speed: 1.4, up: 2, size: 0.06, life: 0.5 })
      }
      moveLane(tubLane, dt)
    }

    // Flavor Machine.
    if (st.flavor) {
      if (st.flT < 0 && st.flQ.length) {
        st.flT = 0
        sfx.squirt()
      }
      const sel = FLAVORS[st.flavorSel]
      if (st.flT >= 0) {
        st.flT += dt
        if (Math.random() < dt * 30) fx?.spawn(OX + FLm.cx + 0.3, fl.topY + 1.1, OZ + Z + 0.5, (Math.random() - 0.5) * 0.4, -1.5, (Math.random() - 0.5) * 0.4, { color: sel.cream, size: 0.05, life: 0.45, gravity: -6 })
        fl.disp.userData.draw(sel.name.slice(0, 5).toUpperCase(), 2)
        fl.lampMat.emissiveIntensity = 0.6 + Math.sin(t * 10) * 0.4
        humLevel = Math.max(humLevel, near(FLm.cx) * 0.6)
        if (st.flT >= RUN.line.flavorTime && laneFree(tub2Lane)) {
          st.flQ.shift()
          st.flT = -1
          tub2Lane.items.push({ u: 0, flavor: st.flavorSel, spin: Math.random() * 3 })
          sfx.squirt()
        }
      } else {
        fl.disp.userData.draw(sel.name.slice(0, 5).toUpperCase(), 0)
        fl.lampMat.emissiveIntensity = 0.15
      }
      tanks.forEach((tk, i) => (tk.scale.y = FLAVOR_IDS[i] === st.flavorSel ? 1 + Math.sin(t * 6) * 0.05 : 1))
      moveLane(tub2Lane, dt)
    }

    // Auto-Scooper: the arm dips into the tub three times, then drops the cone out.
    if (st.scooper) {
      if (st.scT < 0 && st.scQ.length && laneFree(coneLane)) st.scT = 0
      if (st.scT >= 0) {
        st.scT += dt
        const k = st.scT / scoopTime()
        const phase = (k * 3) % 1 // three scoops
        const dip = Math.sin(Math.min(1, phase / 0.45) * Math.PI)
        shoulder.rotation.y = phase < 0.5 ? 0.9 : 0.9 - ((phase - 0.5) / 0.5) * 2.4
        elbow.rotation.x = 0.4 + dip * 0.7
        armBall.visible = phase > 0.4 && phase < 0.92
        if (phase < 0.08 && !st.spray) {
          st.spray = 1
          sfx.scrape(0.6)
          fx?.burst(OX + SCm.cx + 0.55, sc.topY + 0.55, OZ + Z + 0.1, 5, { colors: [FLAVORS[st.scQ[0]]?.cream ?? '#f6ecd6'], speed: 0.8, up: 1.5, size: 0.05, life: 0.4 })
        }
        if (phase > 0.9 && st.spray) {
          st.spray = 0
          sfx.pop()
        }
        sc.disp.userData.draw(`${Math.min(3, Math.floor(k * 3) + 1)}/3`, 1 + Math.floor(k * 2.99))
        sc.lampMat.emissiveIntensity = 0.6 + Math.sin(t * 12) * 0.4
        humLevel = Math.max(humLevel, near(SCm.cx) * 0.5)
        if (st.scT >= scoopTime()) {
          st.scT = -1
          const fla = st.scQ.shift()
          coneLane.items.push({ u: 0, flavor: fla, spin: 0 })
          sfx.ding()
          fx?.burst(OX + end(SCm, -1), TOP + 0.7, OZ + Z, 10, { colors: ['#ffd21f', '#ffffff', FLAVORS[fla].cream], speed: 1.6, up: 2.4, size: 0.06, life: 0.6 })
        }
      } else {
        shoulder.rotation.y += (0.3 - shoulder.rotation.y) * Math.min(1, dt * 3)
        elbow.rotation.x += (0.4 - elbow.rotation.x) * Math.min(1, dt * 3)
        armBall.visible = false
        sc.disp.userData.draw(st.tableN >= RUN.line.tableMax ? 'FULL' : '0/3', 0)
        sc.lampMat.emissiveIntensity = 0.15
      }
      creamTop.material.color.set(FLAVORS[st.scQ[0] ?? 'vanilla'].cream)
      moveLane(coneLane, dt)
      // Cones on the table, in rows of three.
      let i = 0
      for (const id of FLAVOR_IDS) {
        for (let k = 0; k < (st.table[id] || 0) && i < 12; k++, i++) {
          v.set(OX + TB.x0 - 0.35 - Math.floor(i / 3) * 0.5, TOP + 0.02, OZ + Z + ((i % 3) - 1) * 0.5)
          draw('cone', id, v, 0)
        }
      }
      const top = FLAVOR_IDS.slice().reverse().find((id) => st.table[id]) ?? 'vanilla'
      coneCount.userData.set(`x${st.tableN}`, FLAVORS[top].bg)
    }
    // Tubs on the tray.
    if (st.blender && !st.scooper) {
      for (let i = 0; i < Math.min(st.tray, 8); i++) {
        v.set(OX + T.x - 0.35 + (i % 3) * 0.35, FLOOR + 0.94 + Math.floor(i / 6) * 0.32, OZ + T.z - 0.25 + (Math.floor(i / 3) % 2) * 0.5)
        draw('tub', 'vanilla', v, i)
      }
      trayCount.visible = st.tray > 0
      trayCount.userData.set(`x${st.tray}`)
    }
    for (const k in inst) {
      const e = inst[k]
      e.im.count = e.n
      e.im.visible = e.n > 0
      if (e.n) e.im.instanceMatrix.needsUpdate = true
    }
  })

  return {
    get state() {
      return st
    },
    get hum() {
      return humLevel
    },
    reset() {
      resetState()
      for (const L of [tubLane, tub2Lane, coneLane]) L.items.length = 0
      for (const k in inst) {
        inst[k].im.count = 0
        inst[k].im.visible = false
      }
      refresh(false)
    },
    refresh,
    // Co-op guest: the host's machines.
    apply(next) {
      const built = ['blender', 'scooper', 'flavor'].filter((id) => next[id] && !st[id])
      const had = `${st.blender}${st.scooper}${st.flavor}`
      Object.assign(st, next)
      if (had === `${st.blender}${st.scooper}${st.flavor}`) return
      refresh(true)
      for (const id of built) pop[id].start(id === 'blender' ? bl.group : id === 'flavor' ? fl.group : sc.group)
    },
    buy(id) {
      st[id] = true
      refresh(true)
      const m = LINE[id]
      pop[id].start(id === 'blender' ? bl.group : id === 'flavor' ? fl.group : sc.group)
      celebrate(null, m.cx)
    },
    pads,
    // Pick-ups.
    takeTray(n) {
      const k = Math.min(n, st.tray)
      st.tray -= k
      return k
    },
    // Takes up to n cones, best flavour first; returns { flavourId: count }.
    takeCones(n) {
      const got = {}
      for (const id of FLAVOR_IDS.slice().reverse()) {
        while (n > 0 && st.table[id] > 0) {
          st.table[id]--
          st.tableN--
          got[id] = (got[id] || 0) + 1
          n--
        }
      }
      return got
    },
    setFlavor(id) {
      st.flavorSel = id
    },
    targets: {
      blenderPad: [OX + BLm.pad.x, FLOOR + 3.2, OZ + BLm.pad.z],
      scooperPad: [OX + SCm.pad.x, FLOOR + 3.2, OZ + SCm.pad.z],
      flavorPad: [OX + FLm.pad.x, FLOOR + 3.2, OZ + FLm.pad.z],
      tray: [OX + T.x, FLOOR + 2.6, OZ + T.z],
      table: [OX + (TB.x0 + TB.x1) / 2, TOP + 2.6, OZ + Z],
      flavor: [OX + FLm.cx, FLOOR + 4.2, OZ + Z],
    },
    zones: { tray: T, table: TB.take, flavor: { x: FLm.cx, z: Z + 1.9, r: 1.6 } },
  }
}
const UP = new Vector3(0, 1, 0)

// Recolours the cream-coloured vertices of a merged model (colour #f6ecd6) to `hex`.
const CREAM_KEY = [0xf6 / 255, 0xec / 255, 0xd6 / 255]
export function tintCream(geo, hex) {
  const c = geo.attributes.color
  const want = new MeshStandardMaterial({ color: hex }).color
  for (let i = 0; i < c.count; i++) {
    // Vertex colours are linear; compare against the linear cream colour.
    if (Math.abs(c.getX(i) - CREAM_LIN[0]) < 0.02 && Math.abs(c.getY(i) - CREAM_LIN[1]) < 0.02 && Math.abs(c.getZ(i) - CREAM_LIN[2]) < 0.02) c.setXYZ(i, want.r, want.g, want.b)
  }
  c.needsUpdate = true
}
const CREAM_LIN = new MeshStandardMaterial({ color: '#f6ecd6' }).color.toArray()
void CREAM_KEY

function paintOutlineBox(w = 256, h = 192, line = 12) {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  ctx.strokeStyle = '#ffcd1c'
  ctx.lineWidth = line
  ctx.strokeRect(line / 2, line / 2, w - line, h - line)
  return c
}
