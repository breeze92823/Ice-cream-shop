// Live parts of the shop's back room (the static room is interior.js):
//   manual blender   bowl, cage, column + arm, a striped head that dips and spins while
//                    blending, cream rising in the bowl, an LED display (x3 / 2.1s /
//                    DONE), a status lamp, cubes hopping in, chips flying, Ready! xN
//   scoop station    the tray (cream surface whose canvas gets dug as you scoop, its level
//                    showing how much is left), the cone holder with the cone being filled
//   star board       rating stars + progress + the cash multiplier, above the window
//   emergency        the red button (presses in), steel roller shutters over the doorway,
//                    the serving window, the front windows and the exit (colliders while
//                    down), red alarm beacons on the ceiling
//   exit door        swings open when you come near (not while the shutters are down)
import { BufferAttribute, CanvasTexture, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Sprite, SpriteMaterial, TorusGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RUN } from '../config.js'
import { RAPIER, addFixed } from '../physics.js'
import { bake } from '../bake.js'
import { fontReady } from '../propkit.js'
import { makeCanvas, outlined, paintWaffle, roundRect } from '../lobby/paint.js'
import { GEO, OX, OZ, mat, tex } from './kit.js'
import { iceMaterial } from './freezer.js'
import { CEIL, COUNTER_TOP, EXIT, FLOOR, IN, ST } from './interior.js'
import { DOOR, SHOP, WINDOW } from './shop.js'
import { blenderHead, coneModel, lumpyBallGeometry } from './models.js'

const W = (x, y, z) => new Vector3(OX + x, y, OZ + z)

// LED screen texture with a repaint-on-change draw(text, lights 0..3, color).
function ledScreen(w = 256, h = 128) {
  const c = makeCanvas(w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let last = ''
  const draw = (text, lights = 0, color = '#5dff9a') => {
    const key = text + lights + color
    if (key === last) return
    last = key
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#0d0f16'
    ctx.fillRect(0, 0, w, h)
    ctx.font = '700 64px Fredoka, "Arial Black", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = 14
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
  fontReady.then(() => {
    const k = last
    last = ''
    if (k) draw(k.slice(0, -8 - 1), +k.at(-8), k.slice(-7))
  })
  draw('x0')
  return { t, draw }
}

// Green "Ready! x3" style pill sprite.
export function labelSprite(h = 0.8, { top = '#7cf05c', bottom = '#2bb02a', rim = '#136b16' } = {}) {
  const Wd = 512
  const Hd = 160
  const c = makeCanvas(Wd, Hd)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let text = ''
  let cols = { top, bottom, rim }
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, Wd, Hd)
    roundRect(ctx, 6, 6, Wd - 12, Hd - 12, (Hd - 12) / 2)
    ctx.fillStyle = cols.rim
    ctx.fill()
    roundRect(ctx, 14, 12, Wd - 28, Hd - 30, (Hd - 30) / 2)
    const g = ctx.createLinearGradient(0, 12, 0, Hd - 18)
    g.addColorStop(0, cols.top)
    g.addColorStop(1, cols.bottom)
    ctx.fillStyle = g
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = 0.14
    ctx.fillStyle = '#fff'
    for (let y = 0; y < Hd; y += 26) for (let x = (y / 26) % 2 ? 26 : 0; x < Wd; x += 52) ctx.fillRect(x, y, 26, 26)
    ctx.restore()
    outlined(ctx, text, Wd / 2, Hd / 2 - 4, Hd * 0.48, { stroke: '#13254d', maxW: Wd - 60 })
    t.needsUpdate = true
  }
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  s.scale.set((h * Wd) / Hd, h, 1)
  s.renderOrder = 6
  s.userData.set = (next, c2) => {
    if (next === text && !c2) return
    text = next
    if (c2) cols = { ...cols, ...c2 }
    draw()
  }
  fontReady.then(draw)
  return s
}

// Ice cream surface (cream with soft swirls), repainted + dug into while scooping.
function paintCream(ctx, w, h, color = '#f6efe0') {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  ctx.lineCap = 'round'
  const k = w / 256
  // Soft swirls of lighter and slightly warmer cream.
  for (let i = 0; i < 46; i++) {
    const x = (i * 97 * k) % w
    const y = (i * 53 * k + i * i * 3) % h
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(150,120,80,0.08)' : 'rgba(255,255,255,0.5)'
    ctx.lineWidth = (5 + (i % 4) * 3) * k
    ctx.beginPath()
    ctx.arc(x, y, (16 + (i % 5) * 8) * k, i, i + 2.2)
    ctx.stroke()
  }
  // Frost speckle + tiny ice crystals: the grain of frozen cream.
  for (let i = 0; i < 2600; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1
    const y = (Math.sin(i * 78.233) * 12543.123 % 1 + 1) % 1
    const big = i % 7 === 0
    ctx.fillStyle = i % 2 ? `rgba(255,255,255,${big ? 0.7 : 0.4})` : `rgba(160,130,95,${big ? 0.12 : 0.07})`
    ctx.beginPath()
    ctx.arc(x * w, y * h, (big ? 1.8 : 0.9) * k, 0, Math.PI * 2)
    ctx.fill()
  }
}

// Ribbed steel roller shutter texture.
function paintShutter(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#9aa3b2'
  ctx.fillRect(0, 0, size, size)
  for (let y = 0; y < size; y += 16) {
    ctx.fillStyle = '#c2c9d4'
    ctx.fillRect(0, y, size, 6)
    ctx.fillStyle = '#6d7686'
    ctx.fillRect(0, y + 13, size, 3)
  }
  return c
}

// Star board: five stars, a bar for the progress to the next star, the cash multiplier.
function paintStars(w = 512, h = 220) {
  const c = makeCanvas(w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let last = ''
  const star = (ctx, x, y, r, fill) => {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.45 : r
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#1b1f3a'
    ctx.stroke()
  }
  const draw = (stars, frac, mult) => {
    const key = `${stars}|${frac.toFixed(2)}|${mult}`
    if (key === last) return
    last = key
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    roundRect(ctx, 6, 6, w - 12, 150, 22)
    ctx.fillStyle = '#1b2040'
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#0d1022'
    ctx.stroke()
    for (let i = 0; i < 5; i++) star(ctx, 70 + i * 93, 66, 36, i < stars ? '#ffd21f' : '#33395a')
    roundRect(ctx, 40, 112, w - 80, 24, 12)
    ctx.fillStyle = '#0d1022'
    ctx.fill()
    if (frac > 0) {
      roundRect(ctx, 44, 115, Math.max(18, (w - 88) * frac), 18, 9)
      ctx.fillStyle = '#ffb800'
      ctx.fill()
    }
    outlined(ctx, `x${mult} cash`, w / 2, 186, 44, { stroke: '#1b1f3a' })
    t.needsUpdate = true
  }
  draw(3, 0, 1)
  fontReady.then(() => {
    const k = last.split('|')
    last = ''
    draw(+k[0], +k[1], k[2])
  })
  return { t, draw }
}

export function buildStations(scene, updates, { fx, sfx, getPlayer }) {
  const F = FLOOR
  const white = mat('#f2f2f0', { roughness: 0.45 })
  const dark = mat('#2a2d38', { roughness: 0.6 })
  const grey = mat('#d9d6cf', { roughness: 0.5 })
  const steel = mat('#c7d0de', { roughness: 0.35, metalness: 0.5 })

  // =========================== Manual blender ===========================
  const BL = ST.blender
  const top = F + 1.52
  const bg = new Group()
  const add = (geo, m, x, y, z, sx, sy, sz) => {
    const o = new Mesh(geo, m)
    o.position.set(OX + x, y, OZ + z)
    o.scale.set(sx, sy, sz)
    bg.add(o)
    return o
  }
  add(GEO.cyl, dark, BL.x, top + 0.07, BL.z, 1.0, 0.14, 1.0)
  add(GEO.cyl, grey, BL.x, top + 0.17, BL.z, 0.95, 0.06, 0.95)
  add(new CylinderGeometry(0.72, 0.62, 0.5, 22, 1, true), white, BL.x, top + 0.45, BL.z, 1, 1, 1)
  add(GEO.cyl, white, BL.x, top + 0.21, BL.z, 0.63, 0.02, 0.63)
  add(new CylinderGeometry(0.73, 0.73, 0.08, 22, 1, true), dark, BL.x, top + 0.66, BL.z, 1, 1, 1)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    add(GEO.cyl8, steel, BL.x + Math.cos(a) * 0.86, top + 0.55, BL.z + Math.sin(a) * 0.86, 0.025, 0.9, 0.025)
  }
  const ring = add(new TorusGeometry(0.86, 0.03, 6, 28), steel, BL.x, top + 1.0, BL.z, 1, 1, 1)
  ring.rotation.x = Math.PI / 2
  add(GEO.box, grey, BL.x - 0.85, top + 1.35, BL.z - 0.15, 0.4, 2.7, 0.5) // column
  add(GEO.box, grey, BL.x - 0.4, top + 2.6, BL.z - 0.15, 1.3, 0.38, 0.5) // arm
  add(GEO.cyl8, dark, BL.x - 0.85, top + 2.75, BL.z - 0.15, 0.12, 0.08, 0.12)
  const blBaked = bake(bg, true)
  scene.add(blBaked)
  const head = blenderHead(0.72)
  const headRest = new Vector3(OX + BL.x, top + 2.0, OZ + BL.z)
  head.position.copy(headRest)
  scene.add(head)
  const lampMat = mat('#9cffb8', { emissive: '#2bff7a', emissiveIntensity: 0.2, roughness: 0.3 })
  const lamp = new Mesh(GEO.sphere, lampMat)
  lamp.scale.setScalar(0.12)
  lamp.position.set(OX + BL.x - 0.85, top + 2.85, OZ + BL.z - 0.15)
  scene.add(lamp)
  // Cream in the bowl (rises with the load; ice-blue -> cream while blending).
  const contentMat = mat('#dff3ff', { roughness: 0.6 })
  const content = new Mesh(new CylinderGeometry(0.66, 0.6, 1, 22), contentMat)
  content.position.set(OX + BL.x, top + 0.22, OZ + BL.z)
  content.scale.y = 0.01
  content.visible = false
  scene.add(content)
  const screen = ledScreen()
  const scr = new Mesh(new PlaneGeometry(0.9, 0.45), new MeshStandardMaterial({ map: screen.t, emissive: '#ffffff', emissiveMap: screen.t, emissiveIntensity: 0.9, roughness: 0.3 }))
  scr.position.set(OX + BL.x + 1.205, F + 0.95, OZ + BL.z + 0.3)
  scr.rotation.y = Math.PI / 2
  scene.add(scr)
  const ready = labelSprite(0.85)
  ready.position.set(OX + BL.x, top + 3.55, OZ + BL.z)
  ready.visible = false
  scene.add(ready)
  // Cubes hopping into the bowl.
  const hopMesh = new InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.14), iceMaterial(), 16)
  hopMesh.count = 0
  hopMesh.frustumCulled = false
  scene.add(hopMesh)
  const hops = [] // { from, t, delay, i }
  const bowl = new Vector3(OX + BL.x, top + 0.5, OZ + BL.z)

  const blState = { load: 0, blending: false, k: 0, left: 0, ready: 0 }
  let readyPop = 0
  const blender = {
    set(s) {
      Object.assign(blState, s)
    },
    // n cubes hop from `from` (world) into the bowl, one after another.
    feed(n, from) {
      for (let i = 0; i < Math.min(n, 16); i++) hops.push({ from: from.clone(), t: 0, delay: i * 0.09, i })
    },
    done() {
      readyPop = 1
      fx.burst(bowl.x, bowl.y + 0.6, bowl.z, 34, { colors: ['#ff5fa8', '#ffd21f', '#3fb8ff', '#7cf05c', '#ffffff'], speed: 3.2, up: 4.5, size: 0.08, life: 1.0 })
    },
    bowl,
    target: [OX + BL.x, top + 3.0, OZ + BL.z],
  }

  // =========================== Scoop station ===========================
  const SC = ST.scoop
  const trayC = W(SC.x, COUNTER_TOP, SC.z - 0.75)
  const TRAY = { w: 1.05, d: 1.5, h: 0.42 } // x, z, height
  const tg = new Group()
  const tAdd = (geo, m, x, y, z, sx, sy, sz) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    o.scale.set(sx, sy, sz)
    tg.add(o)
    return o
  }
  tAdd(GEO.box, grey, trayC.x, trayC.y + 0.04, trayC.z, TRAY.w + 0.3, 0.08, TRAY.d + 0.3) // base plate
  const tw = 0.07
  const pinkM = mat('#ff6fa0', { roughness: 0.5 })
  for (const [w, d, dx, dz] of [[TRAY.w + tw, tw, 0, TRAY.d / 2], [TRAY.w + tw, tw, 0, -TRAY.d / 2], [tw, TRAY.d + tw, TRAY.w / 2, 0], [tw, TRAY.d + tw, -TRAY.w / 2, 0]]) {
    tAdd(GEO.box, mat('#cfccc4', { roughness: 0.5 }), trayC.x + dx, trayC.y + 0.08 + TRAY.h / 2, trayC.z + dz, w, TRAY.h, d)
    tAdd(GEO.box, pinkM, trayC.x + dx * 1.02, trayC.y + 0.08 + TRAY.h * 0.45, trayC.z + dz * 1.02, w + 0.02, 0.1, d + 0.02)
  }
  tAdd(GEO.box, mat('#bdbab2', { roughness: 0.5 }), trayC.x, trayC.y + 0.1, trayC.z, TRAY.w, 0.04, TRAY.d)
  // Cone holder: a post and ring by the tray, plus a rack of spare cones.
  const holder = W(SC.x, COUNTER_TOP, SC.z + 0.85)
  tAdd(GEO.cyl, dark, holder.x, holder.y + 0.02, holder.z, 0.28, 0.04, 0.28)
  tAdd(GEO.cyl8, white, holder.x + 0.18, holder.y + 0.25, holder.z, 0.035, 0.5, 0.035)
  const hr = tAdd(new TorusGeometry(0.15, 0.03, 6, 18), dark, holder.x, holder.y + 0.46, holder.z, 1, 1, 1)
  hr.rotation.x = Math.PI / 2
  const waffle = new MeshStandardMaterial({ map: tex(paintWaffle()), roughness: 0.8 })
  tAdd(GEO.box, dark, SC.x - 0.2, COUNTER_TOP + 0.03, SC.z + 1.5, 0.5, 0.05, 0.55)
  for (let i = 0; i < 4; i++) {
    const c = tAdd(new CylinderGeometry(0.13, 0.0, 0.42, 12), waffle, SC.x - 0.2, COUNTER_TOP + 0.26 + i * 0.07, SC.z + 1.5, 1, 1, 1)
    void c
  }
  scene.add(bake(tg, true))
  // The cream: a subdivided heightfield (not a flat plane) so scooping carves real trenches
  // with pushed-up ridges along their sides. `rest` is the untouched, softly lumpy surface;
  // `hgt` the live height offset; dug parts shade darker / warmer through vertex colours.
  const surfC = makeCanvas(512, 768)
  const surfX = surfC.getContext('2d')
  paintCream(surfX, 512, 768)
  const surfT = new CanvasTexture(surfC)
  surfT.colorSpace = SRGBColorSpace
  const surfMat = new MeshStandardMaterial({ map: surfT, roughness: 0.62, vertexColors: true })
  const SW = TRAY.w - 0.02
  const SD = TRAY.d - 0.02
  const NX = 56
  const NZ = 80
  const surfGeo = new PlaneGeometry(SW, SD, NX, NZ).rotateX(-Math.PI / 2)
  const sPos = surfGeo.attributes.position
  const VN = sPos.count
  const rest = new Float32Array(VN)
  const hgt = new Float32Array(VN)
  const sCol = new Float32Array(VN * 3).fill(1)
  surfGeo.setAttribute('color', new BufferAttribute(sCol, 3))
  for (let i = 0; i < VN; i++) {
    const x = sPos.getX(i)
    const z = sPos.getZ(i)
    // Soft scalloped swirls (scoop marks of whoever filled the tray) + a meniscus at the walls.
    const swirl = Math.sin(x * 17 + Math.sin(z * 9) * 2.2) * Math.sin(z * 14 + Math.cos(x * 11) * 1.8)
    const edge = Math.max(0, 1 - Math.min(SW / 2 - Math.abs(x), SD / 2 - Math.abs(z)) / 0.06)
    rest[i] = swirl * 0.006 + Math.sin(x * 41 + z * 37) * 0.0015 + edge * edge * 0.018
    hgt[i] = rest[i]
    sPos.setY(i, rest[i])
  }
  surfGeo.computeVertexNormals()
  const surface = new Mesh(surfGeo, surfMat)
  surface.position.set(trayC.x, trayC.y + 0.14, trayC.z)
  surface.receiveShadow = true
  surface.visible = false
  scene.add(surface)
  let surfDirty = false
  let relaxT = 0 // > 0 while the tray levels itself out again
  let fillK = 0
  const vIndex = (ix, iz) => iz * (NX + 1) + ix
  function commitSurface() {
    for (let i = 0; i < VN; i++) {
      sPos.setY(i, hgt[i])
      const dug = Math.max(0, Math.min(1, (rest[i] - hgt[i]) / 0.07))
      const ridge = Math.max(0, Math.min(1, (hgt[i] - rest[i]) / 0.03))
      const k = 1 - dug * 0.16 + ridge * 0.04
      sCol[i * 3] = Math.min(1, k)
      sCol[i * 3 + 1] = Math.min(1, k - dug * 0.035)
      sCol[i * 3 + 2] = Math.min(1, k - dug * 0.09)
    }
    sPos.needsUpdate = true
    surfGeo.attributes.color.needsUpdate = true
    surfGeo.computeVertexNormals()
    surfDirty = false
  }
  // The cone being filled (0-3 scoops shown as separate balls so each lands with a bounce).
  const activeCone = coneModel(0)
  activeCone.position.set(holder.x, holder.y + 0.1, holder.z)
  scene.add(activeCone)
  const balls = []
  for (let i = 0; i < 3; i++) {
    const b = new Mesh(lumpyBallGeometry(3, i + 2), new MeshStandardMaterial({ color: '#f6ecd6', roughness: 0.55, vertexColors: true }))
    b.visible = false
    b.castShadow = true
    scene.add(b)
    balls.push({ m: b, pop: 0, spin: i * 2.1 })
  }
  let coneWob = 0
  const ballPos = (i) => W(SC.x, COUNTER_TOP + 0.1 + 0.5 + i * 0.17, SC.z + 0.85)
  let coneFly = 0
  const coneFrom = new Vector3()
  const coneTo = new Vector3()
  const scoop = {
    tray: { c: trayC, w: TRAY.w, d: TRAY.d },
    surfaceY: () => surface.position.y,
    // units 0..max: the cream level in the tray.
    setUnits(n, max) {
      surface.visible = n > 0
      fillK = Math.min(1, n / max)
      surface.position.y = trayC.y + 0.14 + 0.32 * fillK
    },
    setColor(hex) {
      surfMat.color.set(hex === '#f6ecd6' ? '#ffffff' : hex)
    },
    // World height of the cream at world (x, z).
    heightAt(x, z) {
      const fx = Math.max(0, Math.min(NX, ((x - trayC.x + SW / 2) / SW) * NX))
      const fz = Math.max(0, Math.min(NZ, ((z - trayC.z + SD / 2) / SD) * NZ))
      const ix = Math.min(NX - 1, Math.floor(fx))
      const iz = Math.min(NZ - 1, Math.floor(fz))
      const tx = fx - ix
      const tz = fz - iz
      const h0 = hgt[vIndex(ix, iz)] * (1 - tx) + hgt[vIndex(ix + 1, iz)] * tx
      const h1 = hgt[vIndex(ix, iz + 1)] * (1 - tx) + hgt[vIndex(ix + 1, iz + 1)] * tx
      return surface.position.y + h0 * (1 - tz) + h1 * tz
    },
    // Carves a round-bottomed groove at world (x, z), radius r (m), up to `depth` below the
    // untouched surface, and heaps what it pushes aside into a ridge around it. Returns how
    // much cream was actually removed in m^3 (0 along an already dug trench floor).
    digAt(x, z, r = 0.1, depth = 0.07, strength = 1) {
      const maxDepth = Math.min(depth, 0.035 + 0.3 * fillK)
      const R = r * 1.7
      const ix0 = Math.max(0, Math.floor(((x - trayC.x + SW / 2 - R) / SW) * NX))
      const ix1 = Math.min(NX, Math.ceil(((x - trayC.x + SW / 2 + R) / SW) * NX))
      const iz0 = Math.max(0, Math.floor(((z - trayC.z + SD / 2 - R) / SD) * NZ))
      const iz1 = Math.min(NZ, Math.ceil(((z - trayC.z + SD / 2 + R) / SD) * NZ))
      let removed = 0
      const lx = x - trayC.x
      const lz = z - trayC.z
      for (let iz = iz0; iz <= iz1; iz++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          const i = vIndex(ix, iz)
          const d = Math.hypot(sPos.getX(i) - lx, sPos.getZ(i) - lz)
          if (d < r) {
            const q = d / r
            const target = rest[i] - maxDepth * Math.sqrt(1 - q * q)
            if (hgt[i] > target) {
              const cut = (hgt[i] - target) * Math.min(1, 0.55 * strength)
              hgt[i] -= cut
              removed += cut
            }
          } else if (d < R) {
            // Ridge: cream shoved to the sides, highest just outside the groove.
            const q = (d - r) / (R - r)
            const lift = Math.sin(q * Math.PI) * 0.0045 * strength
            hgt[i] = Math.min(rest[i] + 0.03, hgt[i] + lift)
          }
        }
      }
      if (removed > 0) surfDirty = true
      return removed * (SW / NX) * (SD / NZ) // m^3
    },
    // Old canvas API (tray-local u, v in 0..1).
    dig(u, v, r = 0.09, depth = 0.5) {
      return this.digAt(trayC.x + (u - 0.5) * SW, trayC.z + (v - 0.5) * SD, r * SW, 0.07 * depth)
    },
    // The tray levels itself out again (new cream for the next cone).
    smooth() {
      relaxT = 1.2
    },
    // World point on the cream for tray-local (u, v).
    at(u, v, out) {
      return out.set(trayC.x + (u - 0.5) * TRAY.w, surface.position.y, trayC.z + (v - 0.5) * TRAY.d)
    },
    // The cone in the holder wobbles (a scoop just landed on it).
    bumpCone(k = 1) {
      coneWob = Math.max(coneWob, k)
    },
    ballPos,
    // Show i scoops on the cone (the newest pops in).
    setScoops(n, flavorCream = '#f6ecd6') {
      balls.forEach((b, i) => {
        const was = b.m.visible
        b.m.visible = i < n
        b.m.material.color.set(flavorCream)
        if (i < n && !was) b.pop = 1
      })
    },
    // The finished cone lifts off toward the player.
    flyCone(to) {
      coneFly = 1
      coneFrom.copy(activeCone.position)
      coneTo.copy(to)
    },
    holder,
    target: [trayC.x, COUNTER_TOP + 2.4, trayC.z + 0.5],
  }

  // =========================== Star board ===========================
  const stars = paintStars()
  const starMesh = new Mesh(new PlaneGeometry(2.2, 0.95), new MeshStandardMaterial({ map: stars.t, transparent: true, roughness: 0.5, emissive: '#ffffff', emissiveMap: stars.t, emissiveIntensity: 0.25 }))
  starMesh.position.set(OX + IN.x0 + 0.1, WINDOW.y1 + 1.25, OZ + WINDOW.z)
  starMesh.rotation.y = Math.PI / 2
  scene.add(starMesh)

  // =========================== Emergency + shutters ===========================
  const E = ST.emergency
  const button = new Mesh(new CylinderGeometry(0.2, 0.22, 0.16, 20), mat('#e3262e', { roughness: 0.3, emissive: '#600000', emissiveIntensity: 0.3 }))
  button.rotation.z = Math.PI / 2
  const btnRest = OX + IN.x0 + 0.06 + 0.28
  button.position.set(btnRest, 2.0, OZ + E.z)
  scene.add(button)
  const lid = new Mesh(GEO.box, new MeshStandardMaterial({ color: '#dff3ff', transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }))
  lid.scale.set(0.38, 0.06, 0.74)
  const lidPivot = new Group()
  lidPivot.position.set(OX + IN.x0 + 0.26, 2.36, OZ + E.z)
  lid.position.set(0.17, 0, 0)
  lidPivot.add(lid)
  scene.add(lidPivot)
  let pressT = 0

  const shutTex = tex(paintShutter())
  const shutters = []
  // A shutter covering a w x h opening whose top centre is (x, yTop, z), facing along ry.
  function shutter(w, h, x, yTop, z, ry, collide) {
    const t = shutTex.clone()
    t.needsUpdate = true
    t.repeat.set(w / 1.2, h / 1.2)
    const m = new Mesh(GEO.box, new MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.4 }))
    m.scale.set(0.06, h, w)
    m.position.y = -h / 2
    const g = new Group()
    g.position.set(OX + x, yTop, OZ + z)
    g.rotation.y = ry
    g.add(m)
    const box = new Mesh(GEO.box, dark)
    box.scale.set(0.3, 0.3, w + 0.2)
    box.position.y = 0.12
    g.add(box)
    const bar = new Mesh(GEO.box, mat('#3c4250', { roughness: 0.5 }))
    bar.scale.set(0.12, 0.08, w)
    g.add(bar)
    scene.add(g)
    let col = null
    if (collide) {
      const s = Math.abs(Math.sin(ry))
      col = addFixed(RAPIER.ColliderDesc.cuboid(s > 0.5 ? w / 2 : 0.15, h / 2, s > 0.5 ? 0.15 : w / 2), { x: OX + x, y: yTop - h / 2, z: OZ + z })
      col.setEnabled(false)
    }
    const sh = { g, m, bar, h, col, k: 0, want: 0 }
    shutters.push(sh)
    return sh
  }
  const wallX1 = IN.x1 - 0.06
  shutter(DOOR.w + 0.1, DOOR.h, wallX1 - 0.2, F + DOOR.h, DOOR.z, 0, true)
  shutter(WINDOW.w + 0.1, WINDOW.y1 - WINDOW.y0 + 0.05, IN.x0 + 0.5, WINDOW.y1, WINDOW.z, 0, true)
  shutter(4.6, 2.6, wallX1 - 0.25, 2.35 + 1.3, 6.9, 0, false)
  shutter(3.6, 2.6, wallX1 - 0.25, 2.35 + 1.3, -3.4, 0, false)
  shutter(EXIT.w + 0.1, EXIT.h, EXIT.x, F + EXIT.h, IN.z1 - 0.3, Math.PI / 2, true)
  for (const sh of shutters) {
    sh.m.scale.y = 0.001
    sh.m.position.y = 0
    sh.bar.position.y = 0
  }
  // Alarm beacons: red domes on the ceiling with a spinning light blade.
  const beacons = []
  for (const [x, z] of [[-44, -2], [-38, 4]]) {
    const domeMat = mat('#ff3030', { emissive: '#ff0000', emissiveIntensity: 0.1, roughness: 0.3 })
    const dome = new Mesh(GEO.sphere, domeMat)
    dome.scale.set(0.3, 0.22, 0.3)
    dome.position.set(OX + x, CEIL - 0.08, OZ + z)
    scene.add(dome)
    const bladeMat = new MeshStandardMaterial({ color: '#ff2020', emissive: '#ff0000', emissiveIntensity: 1.2, transparent: true, opacity: 0, depthWrite: false })
    const blade = new Mesh(new PlaneGeometry(6, 0.9), bladeMat)
    blade.position.copy(dome.position).add(new Vector3(0, -0.3, 0))
    blade.rotation.x = -Math.PI / 2
    scene.add(blade)
    beacons.push({ domeMat, bladeMat, blade })
  }
  let alarm = false
  const emergency = {
    press() {
      pressT = 1
    },
    setShutters(down) {
      for (const sh of shutters) sh.want = down ? 1 : 0
      alarm = down
    },
    get closed() {
      return shutters[0].k > 0.95
    },
    target: [btnRest, 2.9, OZ + E.z],
  }

  // =========================== Exit door ===========================
  const doorPivot = new Group()
  doorPivot.position.set(OX + EXIT.x - EXIT.w / 2, F, OZ + IN.z1 + 0.25)
  const leaf = new Mesh(GEO.box, mat('#8c97a8', { roughness: 0.5 }))
  leaf.scale.set(EXIT.w - 0.04, EXIT.h - 0.04, 0.08)
  leaf.position.set(EXIT.w / 2, EXIT.h / 2, 0)
  const win = new Mesh(GEO.box, mat('#1b2a55', { roughness: 0.2 }))
  win.scale.set(0.45, 0.6, 0.1)
  win.position.set(EXIT.w / 2 - 0.15, EXIT.h * 0.68, 0)
  const kick = new Mesh(GEO.box, mat('#5f6a7c', { roughness: 0.4, metalness: 0.4 }))
  kick.scale.set(EXIT.w - 0.1, 0.42, 0.1)
  kick.position.set(EXIT.w / 2, 0.25, 0)
  const bar = new Mesh(GEO.box, dark)
  bar.scale.set(0.6, 0.06, 0.16)
  bar.position.set(EXIT.w * 0.62, 1.1, 0)
  doorPivot.add(leaf, win, kick, bar)
  for (const o of [leaf, win, kick, bar]) o.castShadow = true
  scene.add(doorPivot)
  const doorCol = addFixed(RAPIER.ColliderDesc.cuboid(EXIT.w / 2, EXIT.h / 2, 0.1), { x: OX + EXIT.x, y: F + EXIT.h / 2, z: OZ + IN.z1 + 0.25 })
  let doorA = 0
  let doorOpen = false

  // =========================== Update ===========================
  const m4 = new Matrix4()
  const q = new Quaternion()
  const v = new Vector3()
  const s = new Vector3()
  const ivory = '#f6ecd6'
  updates.push((dt, t) => {
    // Blender: head dips + spins + shakes while blending; cream rises; display; lamp.
    if (blState.blending) {
      head.rotation.y += dt * 26
      head.position.set(headRest.x + (Math.random() - 0.5) * 0.02, headRest.y - 0.3 + Math.sin(t * 35) * 0.015, headRest.z + (Math.random() - 0.5) * 0.02)
      if (Math.random() < dt * 22) fx.spawn(bowl.x + (Math.random() - 0.5) * 0.8, bowl.y + 0.15, bowl.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 2.4, 2.4 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4, { color: Math.random() < 0.6 ? '#dff3ff' : ivory, size: 0.06, life: 0.55 })
      contentMat.color.lerpColors(CREAM_ICE, CREAM_DONE, blState.k)
      screen.draw(`${Math.max(0, blState.left).toFixed(1)}s`, 1 + Math.floor(blState.k * 2.99))
      lampMat.color.set('#ffcf6a')
      lampMat.emissive.set('#ff9f2e')
      lampMat.emissiveIntensity = 0.6 + Math.sin(t * 14) * 0.4
    } else {
      head.position.lerp(headRest, Math.min(1, dt * 6))
      head.rotation.y += dt * (blState.ready ? 0.6 : 0)
      if (blState.ready > 0) {
        screen.draw('DONE', 3)
        contentMat.color.copy(CREAM_DONE)
        lampMat.color.set('#9cffb8')
        lampMat.emissive.set('#2bff7a')
        lampMat.emissiveIntensity = 0.7 + Math.sin(t * 5) * 0.3
      } else {
        screen.draw(`x${blState.load}`, 0)
        contentMat.color.copy(CREAM_ICE)
        lampMat.emissiveIntensity = 0.15
      }
    }
    const fill = blState.blending ? blState.load : blState.ready || blState.load
    content.visible = fill > 0
    const lvl = Math.min(1, fill / RUN.shop.bowlMax)
    content.scale.y = 0.06 + 0.34 * lvl
    content.position.y = top + 0.21 + content.scale.y / 2
    ready.visible = blState.ready > 0
    if (ready.visible) {
      ready.userData.set(`Ready! x${blState.ready}`)
      const k = readyPop > 0 ? 1 + Math.sin(readyPop * Math.PI) * 0.35 : 1 + Math.sin(t * 3) * 0.04
      ready.scale.set(0.85 * 3.2 * k, 0.85 * k, 1)
      ready.position.y = top + 3.55 + Math.sin(t * 2.4) * 0.06
    }
    readyPop = Math.max(0, readyPop - dt * 2.5)
    // Cubes hopping into the bowl.
    let n = 0
    for (let i = hops.length - 1; i >= 0; i--) {
      const h = hops[i]
      if (h.delay > 0) {
        h.delay -= dt
        continue
      }
      h.t = Math.min(1, h.t + dt / 0.35)
      v.lerpVectors(h.from, bowl, h.t)
      v.y += Math.sin(h.t * Math.PI) * 1.2
      if (h.t >= 1) {
        hops.splice(i, 1)
        sfx.plop(h.i)
        fx.burst(bowl.x, bowl.y + 0.15, bowl.z, 4, { colors: ['#dff3ff', '#ffffff'], speed: 1.2, up: 2, size: 0.05, life: 0.35 })
        continue
      }
      q.setFromAxisAngle(UP, h.t * 6)
      m4.compose(v, q, s.setScalar(0.4))
      hopMesh.setMatrixAt(n++, m4)
    }
    hopMesh.count = n
    if (n) hopMesh.instanceMatrix.needsUpdate = true

    // The cream heightfield: level out after a cone, rebuild normals when dug.
    if (relaxT > 0) {
      relaxT = Math.max(0, relaxT - dt)
      const k = Math.min(1, dt * 4)
      for (let i = 0; i < VN; i++) hgt[i] += (rest[i] - hgt[i]) * k
      if (relaxT === 0) hgt.set(rest)
      surfDirty = true
    }
    if (surfDirty && surface.visible) commitSurface()

    // Scoops popping onto the cone (squash and stretch); the cone wobbles; the finished
    // cone flies off.
    coneWob = Math.max(0, coneWob - dt * 1.6)
    const wob = Math.sin(t * 26) * coneWob * coneWob * 0.12
    if (coneFly === 0) activeCone.rotation.set(wob, 0, wob * 0.6)
    balls.forEach((b, i) => {
      if (!b.m.visible) return
      const p = ballPos(i)
      b.pop = Math.max(0, b.pop - dt * 2.6)
      const e = b.pop
      // Lands squashed, springs tall, settles.
      const k = 1 + Math.sin(e * Math.PI * 2.5) * e * 0.4
      b.m.position.copy(p)
      b.m.position.x += wob * 0.6 * (i + 1) * 0.3
      b.m.scale.set(0.15 * k, (0.135 / k) * (1 - e * 0.1), 0.15 * k)
      b.m.rotation.set(wob * (1 + i * 0.4), b.spin, wob * 0.6 * (1 + i * 0.4))
      if (coneFly > 0) b.m.position.add(v.copy(activeCone.position).sub(holder).sub(new Vector3(0, 0.1, 0)))
    })
    if (coneFly > 0) {
      coneFly = Math.max(0, coneFly - dt / 0.45)
      const k = 1 - coneFly
      activeCone.position.lerpVectors(coneFrom, coneTo, k)
      activeCone.position.y += Math.sin(k * Math.PI) * 0.8
      activeCone.scale.setScalar(1 - k * 0.6)
      if (coneFly === 0) {
        // A new empty cone pops into the holder.
        activeCone.position.set(holder.x, holder.y + 0.1, holder.z)
        activeCone.scale.setScalar(0.01)
        for (const b of balls) b.m.visible = false
      }
    } else if (activeCone.scale.x < 1) activeCone.scale.setScalar(Math.min(1, activeCone.scale.x + dt * 4))

    // Star board drawn by setRating (below). Emergency button press + lid.
    if (pressT > 0) {
      pressT = Math.max(0, pressT - dt * 2.5)
      button.position.x = btnRest - Math.sin(pressT * Math.PI) * 0.1
      lidPivot.rotation.z = Math.min(1.6, lidPivot.rotation.z + dt * 8)
    } else lidPivot.rotation.z = Math.max(0, lidPivot.rotation.z - dt * 1.2)

    // Shutters: roll down fast with a bounce at the bottom, roll up slower.
    for (const sh of shutters) {
      const before = sh.k
      if (sh.want > sh.k) sh.k = Math.min(1, sh.k + dt * 1.6 * (0.4 + sh.k * 1.6))
      else if (sh.want < sh.k) sh.k = Math.max(0, sh.k - dt * 0.8)
      const bounce = sh.want === 1 && sh.k === 1 && before < 1 ? 1 : 0
      if (bounce) sfx.shutter(true)
      const k = Math.max(0.001, sh.k)
      sh.m.scale.y = sh.h * k
      sh.m.position.y = (-sh.h * k) / 2
      sh.bar.position.y = -sh.h * k
      sh.col?.setEnabled(sh.k > 0.5)
    }
    for (const b of beacons) {
      b.domeMat.emissiveIntensity = alarm ? 1.4 + Math.sin(t * 16) * 0.6 : 0.1
      b.bladeMat.opacity = alarm ? 0.32 : 0
      b.blade.rotation.z = t * 7
    }

    // Exit door: swings open when someone's near (not while sealed).
    const p = getPlayer()
    const near = Math.hypot(p.x - (OX + EXIT.x), p.z - (OZ + IN.z1 + 0.25)) < 2.9 && shutters[4].k < 0.05
    if (near !== doorOpen) {
      doorOpen = near
      sfx.door(near)
    }
    doorA += ((near ? -1.45 : 0) - doorA) * Math.min(1, dt * (near ? 6 : 3))
    doorPivot.rotation.y = doorA
    doorCol.setEnabled(Math.abs(doorA) < 0.25)
  })

  return {
    blender,
    scoop,
    emergency,
    setRating(starsN, frac, mult) {
      stars.draw(starsN, frac, mult)
    },
    starTarget: [starMesh.position.x, starMesh.position.y, starMesh.position.z],
  }
}
const UP = new Vector3(0, 1, 0)
const CREAM_ICE = new MeshStandardMaterial({ color: '#dff3ff' }).color
const CREAM_DONE = new MeshStandardMaterial({ color: '#f6ecd6' }).color
void SHOP
