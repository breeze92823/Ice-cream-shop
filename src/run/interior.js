// The Scoop Shop's back room, static parts (baked with the town): beige walls with a red
// stripe over a grey dado, a blue-grey ceiling with light panels, pipes and ducts, vents,
// the ICE CREAM PROCESSING poster, the EXIT doorway, an electrical box, a fire extinguisher,
// the pink display freezer, the in-shop SHOP counter with its bulb sign, the BOUNTIES
// board, the serving window's frame and inside counter, the emergency button's box, the
// cabinets the blender and the scoop tray stand on, and yellow floor markings.
// Moving / changing parts live in stations.js. Everything here is in town coordinates.
import { ConeGeometry, Mesh, MeshStandardMaterial } from 'three'
import { makeCanvas, outlined, paintWaffle, roundRect } from '../lobby/paint.js'
import { mulberry32 } from '../textures.js'
import { GEO, OX, OZ, blk, cyl, decal, decalMat, mat, pane, sign, slab, solid, tbox, tex } from './kit.js'
import { drawFace, paintIce } from './paint.js'
import { PLAZA_TOP } from './freezer.js'
import { ANOMALIES, ANOMALY_IDS } from './anomalies.js'
import { RUN } from '../config.js'
import { SHOP, DOOR, WINDOW } from './shop.js'

export const FLOOR = PLAZA_TOP + 0.04 // room floor top
export const CEIL = 6.5 // ceiling underside
export const IN = { x0: SHOP.x0 + 0.5, x1: SHOP.x1 - 0.5, z0: SHOP.z0 + 0.5, z1: SHOP.z1 - 0.5 } // inner wall faces
// Station spots (town coordinates; r = interaction radius).
export const ST = {
  blender: { x: -40.5, z: -6.9, r: 2.6 },
  scoop: { x: -46.6, z: -4.6, r: 2.6 }, // counter centre; tray at z -5.3, cone rack at z -3.5
  window: { x: -53.6, z: WINDOW.z, r: 2.1 },
  emergency: { x: -55.44, z: -3.6, r: 1.6 }, // button on the back wall (stand ~1.2 m in front)
  shop: { x: -50.0, z: 8.3, r: 2.4 },
}
// Back door to the outside, in the north wall next to the SHOP counter (swings open as
// you come near; stations.js animates the leaf).
export const EXIT = { x: -54.0, w: 1.5, h: 2.75 }
// The ceiling light panels' material (kept apart from kit's shared `mat` cache so night.js
// can switch the lights off in a power cut without touching anything else).
export const CEIL_LAMP = new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff8e8', emissiveIntensity: 1.0, roughness: 0.3 })
CEIL_LAMP.userData.k = 'ceilLamp'
export const COUNTER_TOP = FLOOR + 1.06 // scoop / shop counters

// --- Painters -------------------------------------------------------------------------------
// Wall lining: one canvas spanning floor to ceiling (beige, red stripe, grey dado).
function paintLining(h = 512) {
  const c = makeCanvas(64, h)
  const ctx = c.getContext('2d')
  const H = CEIL - FLOOR
  const y = (m) => h - (m / H) * h // metres above the floor -> canvas row
  ctx.fillStyle = '#ddb27a'
  ctx.fillRect(0, 0, 64, h)
  ctx.fillStyle = '#b3b0aa'
  ctx.fillRect(0, y(1.35), 64, h - y(1.35))
  ctx.fillStyle = '#c92f2f'
  ctx.fillRect(0, y(1.55), 64, y(1.35) - y(1.55))
  ctx.fillStyle = 'rgba(0,0,0,0.06)'
  for (let i = 0; i < 64; i += 4) ctx.fillRect(i, 0, 1, y(1.55))
  ctx.fillStyle = '#8f8c86'
  ctx.fillRect(0, h - 6, 64, 6)
  return c
}
// Pale concrete floor with faint tiles.
function paintFloor(size = 256) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const rand = mulberry32(55)
  ctx.fillStyle = '#d8ccb6'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '120,100,80'},${0.04 + rand() * 0.05})`
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 6, 2 + rand() * 6)
  }
  ctx.fillStyle = 'rgba(120,100,80,0.18)'
  ctx.fillRect(0, 0, size, 2)
  ctx.fillRect(0, 0, 2, size)
  return c
}
// Yellow hazard outline (transparent inside), for station footprints.
function paintOutline(w = 256, h = 256, line = 18) {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  ctx.strokeStyle = '#ffcd1c'
  ctx.lineWidth = line
  ctx.strokeRect(line / 2, line / 2, w - line, h - line)
  return c
}
function paintPoster() {
  const w = 512
  const h = 600
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#1f7a3a'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f4f1e6'
    ctx.fillRect(16, 84, w - 32, h - 100)
    outlined(ctx, 'ICE CREAM PROCESSING', w / 2, 46, 40, { fill: '#ffffff', stroke: null, maxW: w - 40 })
    const rows = ['COLLECT', 'BLEND', 'SCOOP', 'SELL', 'STAY SAFE']
    const rh = (h - 110) / rows.length
    rows.forEach((t, i) => {
      const y = 90 + i * rh
      ctx.fillStyle = '#1b1f3a'
      ctx.fillRect(16, y + rh - 3, w - 32, 3)
      ctx.fillRect(120, y + 10, 4, rh - 20)
      icon(ctx, i, 68, y + rh / 2, rh * 0.7)
      ctx.font = `800 ${Math.round(rh * 0.42)}px Fredoka, "Arial Black", sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#1f7a3a'
      ctx.fillText(t, 146, y + rh / 2 + 2)
    })
  }
  const icon = (ctx, i, x, y, s) => {
    ctx.save()
    ctx.translate(x, y)
    if (i === 0) {
      ctx.drawImage(paintIce(64), -s * 0.35, -s * 0.35, s * 0.7, s * 0.7)
    } else if (i === 1) drawFace(ctx, 'blender', 0, 0, s * 0.9)
    else if (i === 2) {
      ctx.fillStyle = '#f7efd8'
      ctx.beginPath()
      ctx.arc(0, 4, s * 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e3262e'
      ctx.fillRect(s * 0.05, -s * 0.38, s * 0.12, s * 0.3)
    } else if (i === 3) drawFace(ctx, 'cone', 0, 0, s * 0.9)
    else {
      ctx.fillStyle = '#ffcd1c'
      ctx.beginPath()
      ctx.arc(0, s * 0.08, s * 0.34, Math.PI, 0)
      ctx.fill()
      ctx.fillRect(-s * 0.42, s * 0.06, s * 0.84, s * 0.1)
      ctx.fillStyle = '#36c24a'
      ctx.beginPath()
      ctx.arc(s * 0.2, s * 0.18, s * 0.14, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  draw()
  return { canvas: c, draw }
}
// Wanted posters for every anomaly (anomalies.js draws the portraits), 4 x 2 cards.
function paintBounties() {
  const w = 1536
  const h = 768
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#6b3d1f'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#c89a62'
    ctx.fillRect(22, 22, w - 44, h - 44)
    const rand = mulberry32(8)
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = `rgba(90,50,20,${0.08 + rand() * 0.1})`
      ctx.fillRect(22 + rand() * (w - 48), 22 + rand() * (h - 48), 4, 4)
    }
    const CW = 330
    const CH = 330
    const x0 = (w - (4 * CW + 3 * 36)) / 2
    const y0 = (h - (2 * CH + 30)) / 2
    ANOMALY_IDS.forEach((id, i) => {
      const A = ANOMALIES[id]
      ctx.save()
      ctx.translate(x0 + (i % 4) * (CW + 36) + CW / 2, y0 + Math.floor(i / 4) * (CH + 30) + CH / 2)
      ctx.rotate((rand() - 0.5) * 0.06)
      ctx.translate(-CW / 2, -CH / 2)
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.fillRect(6, 8, CW, CH)
      ctx.fillStyle = '#fbf4e2'
      ctx.fillRect(0, 0, CW, CH)
      ctx.fillStyle = '#d42a2a' // pin
      ctx.beginPath()
      ctx.arc(CW / 2, 10, 9, 0, Math.PI * 2)
      ctx.fill()
      outlined(ctx, 'WANTED', CW / 2, 38, 38, { fill: '#d42a2a', stroke: null })
      // Portrait on a night sky.
      ctx.save()
      ctx.translate(24, 60)
      const g = ctx.createLinearGradient(0, 0, 0, 168)
      g.addColorStop(0, '#0e1838')
      g.addColorStop(1, '#2b3a6a')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 282, 168)
      ctx.beginPath()
      ctx.rect(0, 0, 282, 168)
      ctx.clip()
      A.portrait(ctx, 282, 168)
      ctx.restore()
      ctx.lineWidth = 5
      ctx.strokeStyle = '#1b1f3a'
      ctx.strokeRect(24, 60, 282, 168)
      outlined(ctx, A.name, CW / 2, 254, 32, { fill: '#1b1f3a', stroke: null, maxW: CW - 30 })
      outlined(ctx, A.short, CW / 2, 282, 19, { fill: '#5a5a66', stroke: null, maxW: CW - 24 })
      roundRect(ctx, 60, 296, CW - 120, 28, 14)
      ctx.fillStyle = '#2bb02a'
      ctx.fill()
      outlined(ctx, `$${RUN.shop.bounties[id] ?? 200} BOUNTY`, CW / 2, 311, 20, { fill: '#fff', stroke: '#136b16', maxW: CW - 140 })
      ctx.restore()
    })
  }
  draw()
  return { canvas: c, draw }
}
function paintWordSign(text, { bg = '#6b3d1f', ink = '#ffffff', stroke = '#3a1d0a', w = 512, h = 128 } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    outlined(ctx, text, w / 2, h / 2 + 2, h * 0.62, { fill: ink, stroke, maxW: w - 30 })
  }
  draw()
  return { canvas: c, draw }
}
function paintVent(w = 128, h = 64) {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#c9ccd3'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#2a2e3a'
  for (let i = 0; i < 6; i++) ctx.fillRect(8, 8 + i * 8.6, w - 16, 5)
  return c
}

// --- Builder -------------------------------------------------------------------------------
export function buildInterior(root) {
  const F = FLOOR
  const H = CEIL - F
  const lining = new MeshStandardMaterial({ map: tex(paintLining()), roughness: 0.85 })
  const floorMat = new MeshStandardMaterial({ map: tex(paintFloor()), roughness: 0.8 })
  const ceil = mat('#5d6f8c', { roughness: 0.8 })
  const grey = mat('#d9d6cf', { roughness: 0.5 })
  const dark = mat('#2a2d38', { roughness: 0.6 })
  const steel = mat('#b9c2cf', { roughness: 0.35, metalness: 0.5 })
  const wood = new MeshStandardMaterial({ map: tex(paintWood()), roughness: 0.6 })
  const pink = mat('#ff8fb8', { roughness: 0.5 })
  const white = mat('#f4f4f2', { roughness: 0.5 })

  // Floor (4 cm above the plaza) and ceiling.
  slab(root, IN.x0, IN.x1, IN.z0, IN.z1, F, floorMat, { tile: 3, depth: 0.1 })
  const ceiling = blk(root, IN.x1 - IN.x0, 0.3, IN.z1 - IN.z0, ceil, (IN.x0 + IN.x1) / 2, CEIL + 0.15, (IN.z0 + IN.z1) / 2, { solid: true })
  ceiling.userData.noShadow = true

  // Wall linings 6 cm proud of the inner wall faces; gaps for the doorway and the window.
  const L = 0.06
  const lin = (w, h, d, x, y, z) => tbox(root, w, h, d, lining, x, y, z, { tile: 64, tileV: H })
  const ly = F + H / 2
  const dz0 = DOOR.z - DOOR.w / 2
  const dz1 = DOOR.z + DOOR.w / 2
  lin(L, H, dz0 - IN.z0, IN.x1 - L / 2, ly, (IN.z0 + dz0) / 2)
  lin(L, H, IN.z1 - dz1, IN.x1 - L / 2, ly, (dz1 + IN.z1) / 2)
  tbox(root, L, CEIL - (F + DOOR.h - 0.04), DOOR.w, mat('#ddb27a', { roughness: 0.85 }), IN.x1 - L / 2, (CEIL + F + DOOR.h - 0.04) / 2, DOOR.z, { tile: 4 })
  const wz0 = WINDOW.z - WINDOW.w / 2
  const wz1 = WINDOW.z + WINDOW.w / 2
  lin(L, H, wz0 - IN.z0, IN.x0 + L / 2, ly, (IN.z0 + wz0) / 2)
  lin(L, H, IN.z1 - wz1, IN.x0 + L / 2, ly, (wz1 + IN.z1) / 2)
  tbox(root, L, WINDOW.y0 - F, WINDOW.w, mat('#b3b0aa', { roughness: 0.85 }), IN.x0 + L / 2, (WINDOW.y0 + F) / 2, WINDOW.z, { tile: 4 })
  tbox(root, L, CEIL - WINDOW.y1, WINDOW.w, mat('#ddb27a', { roughness: 0.85 }), IN.x0 + L / 2, (CEIL + WINDOW.y1) / 2, WINDOW.z, { tile: 4 })
  lin(IN.x1 - IN.x0, H, L, (IN.x0 + IN.x1) / 2, ly, IN.z0 + L / 2)
  const ex0 = EXIT.x - EXIT.w / 2
  const ex1 = EXIT.x + EXIT.w / 2
  lin(ex0 - IN.x0, H, L, (IN.x0 + ex0) / 2, ly, IN.z1 - L / 2)
  lin(IN.x1 - ex1, H, L, (ex1 + IN.x1) / 2, ly, IN.z1 - L / 2)
  tbox(root, EXIT.w, CEIL - (F + EXIT.h - 0.04), L, mat('#ddb27a', { roughness: 0.85 }), EXIT.x, (CEIL + F + EXIT.h - 0.04) / 2, IN.z1 - L / 2, { tile: 4 })
  const wallX1 = IN.x1 - L // front lining face
  const wallX0 = IN.x0 + L // back lining face
  const wallZ0 = IN.z0 + L
  const wallZ1 = IN.z1 - L

  // Front windows from inside (the outside panes are on the shell).
  pane(root, 4.4, 2.4, wallX1, 2.35, 6.9, { ry: -Math.PI / 2, frame: '#ffffff', glass: '#8cc8f0' })
  pane(root, 3.4, 2.4, wallX1, 2.35, -3.4, { ry: -Math.PI / 2, frame: '#ffffff', glass: '#8cc8f0' })
  pane(root, 4.0, 2.2, -45, 2.6, wallZ1, { ry: Math.PI, frame: '#ffffff', glass: '#8cc8f0' })
  pane(root, 4.0, 2.2, -45, 2.6, wallZ0, { ry: 0, frame: '#ffffff', glass: '#8cc8f0' })
  // Doorway trim inside.
  for (const z of [dz0 - 0.08, dz1 + 0.08]) blk(root, 0.1, DOOR.h + 0.1, 0.16, grey, wallX1 - 0.05, F + (DOOR.h + 0.1) / 2 - 0.04, z)

  // Ceiling light panels (emissive; no real lights, the room is sun-lit from above).
  const lamp = CEIL_LAMP // its own material, so the night shift can dim it (power cuts)
  const lampRim = mat('#e6e9ef', { roughness: 0.5 })
  for (const x of [-51, -45, -39]) {
    for (const z of [-10, -2.5, 5]) {
      blk(root, 3.0, 0.08, 0.9, lampRim, x, CEIL - 0.04, z, { shadow: false })
      blk(root, 2.8, 0.06, 0.72, lamp, x, CEIL - 0.08, z, { shadow: false })
    }
  }
  // Pipes along the long walls with brackets, a duct along the front wall with grilles.
  const pipe = mat('#8fa0bb', { roughness: 0.35, metalness: 0.45 })
  const bracket = mat('#3c4a63', { roughness: 0.5 })
  for (const [z, s] of [[wallZ0 + 0.35, 1], [wallZ1 - 0.35, -1]]) {
    for (const dy of [0, 0.32]) {
      const p = cyl(root, 0.08, IN.x1 - IN.x0 - 0.2, pipe, (IN.x0 + IN.x1) / 2, CEIL - 0.45 - dy, z, { geo: GEO.cyl8 })
      p.rotation.z = Math.PI / 2
    }
    for (let x = IN.x0 + 1.2; x < IN.x1 - 0.5; x += 2.4) blk(root, 0.1, 0.62, 0.36, bracket, x, CEIL - 0.6, z - s * 0.12)
  }
  const duct = mat('#c2c8d3', { roughness: 0.5, metalness: 0.2 })
  blk(root, 0.9, 0.7, IN.z1 - IN.z0 - 0.4, duct, wallX1 - 0.5, CEIL - 0.4, (IN.z0 + IN.z1) / 2)
  for (let z = IN.z0 + 1.5; z < IN.z1 - 1; z += 3.2) blk(root, 0.95, 0.76, 0.08, mat('#a9b0bd', { roughness: 0.5 }), wallX1 - 0.5, CEIL - 0.4, z)
  const ventTex = tex(paintVent())
  const ventMat = new MeshStandardMaterial({ map: ventTex, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 })
  for (const [x, z, ry] of [[-50, wallZ1, Math.PI], [-41, wallZ1, Math.PI], [-48, wallZ0, 0], [-37.5, wallZ0, 0]]) {
    const v = new Mesh(GEO.box, ventMat)
    v.scale.set(1.3, 0.62, 0.06)
    v.position.set(OX + x, 5.2, OZ + z + Math.cos(ry) * 0.05)
    v.rotation.y = ry
    root.add(v)
  }
  // Wall sockets.
  for (const [x, z, ry] of [[-38, wallZ1, Math.PI], [-52.5, wallZ1, Math.PI], [-44, wallZ0, 0]]) blk(root, 0.24, 0.32, 0.05, white, x, F + 0.6, z + Math.cos(ry) * 0.03)

  // --- South wall: poster, electrical box, fire extinguisher ---
  sign(root, paintPoster(), 2.6, 3.05, -47.5, 4.0, wallZ0, { ry: 0, edge: '#1f7a3a', depth: 0.06 })
  // --- EXIT doorway (north wall, by the SHOP counter): grey frame both sides, green sign ---
  const frameMat = mat('#6e7889', { roughness: 0.5 })
  for (const z of [wallZ1 - 0.06, SHOP.z1 + 0.06]) {
    for (const x of [ex0 - 0.1, ex1 + 0.1]) blk(root, 0.2, EXIT.h + 0.1, 0.12, frameMat, x, F + (EXIT.h + 0.1) / 2 - 0.02, z)
    blk(root, EXIT.w + 0.4, 0.2, 0.12, frameMat, EXIT.x, F + EXIT.h + 0.08, z)
  }
  blk(root, EXIT.w, 0.04, 1.1, mat('#8a9bb8', { roughness: 0.6, metalness: 0.3 }), EXIT.x, F - 0.01, IN.z1 + 0.5) // threshold
  sign(root, paintWordSign('EXIT', { bg: '#24e05a', ink: '#ffffff', stroke: '#0d6a2a', w: 256, h: 96 }), 1.1, 0.38, EXIT.x, F + 3.3, wallZ1, { ry: Math.PI, edge: '#0d6a2a', depth: 0.06, emissive: 0.5 })
  // Electrical box with a warning sign, a red button and conduits to the ceiling.
  blk(root, 1.0, 1.25, 0.32, mat('#dcdfe4', { roughness: 0.4, metalness: 0.2 }), -53.7, 3.2, wallZ0 + 0.16)
  sign(root, paintWarn(), 0.5, 0.42, -53.8, 3.45, wallZ0 + 0.32, { edge: '#1b1f3a', depth: 0.02 })
  blk(root, 0.26, 0.3, 0.2, mat('#ffcd1c'), -53.05, 3.3, wallZ0 + 0.12)
  cyl(root, 0.08, 0.06, mat('#e3262e', { roughness: 0.3 }), -53.05, 3.3, wallZ0 + 0.26).rotation.x = Math.PI / 2
  for (const x of [-53.9, -53.55]) cyl(root, 0.045, CEIL - 3.8, dark, x, (CEIL + 3.8) / 2, wallZ0 + 0.12, { geo: GEO.cyl8 })
  // Fire extinguisher on the front wall by the blender, with its red sign.
  cyl(root, 0.16, 0.7, mat('#d42a2a', { roughness: 0.35 }), wallX1 - 0.22, F + 0.65, -8.6)
  cyl(root, 0.05, 0.16, dark, wallX1 - 0.22, F + 1.08, -8.6, { geo: GEO.cyl8 })
  sign(root, paintWordSign('FIRE', { bg: '#d42a2a', w: 256, h: 128 }), 0.5, 0.55, wallX1, F + 1.75, -8.6, { ry: -Math.PI / 2, edge: '#ffffff', depth: 0.03 })

  // --- North wall: pink display freezer, SHOP counter + bulb sign ---
  const caseZ = wallZ1 - 0.75
  blk(root, 8, 0.95, 1.4, pink, -42, F + 0.52, caseZ, { solid: true })
  blk(root, 8.06, 0.14, 1.46, white, -42, F + 0.72, caseZ)
  blk(root, 8.1, 0.08, 1.5, dark, -42, F + 0.06, caseZ)
  blk(root, 7.9, 0.08, 1.3, mat('#dbeaf4', { roughness: 0.4 }), -42, F + 1.02, caseZ)
  const tubCols = ['#f7efd8', '#ff9fc0', '#8a5a3c', '#9ff0c8', '#ffe28a', '#f7efd8', '#c7a0ff']
  for (let i = 0; i < 7; i++) {
    cyl(root, 0.36, 0.14, mat('#c9ccd3', { roughness: 0.4, metalness: 0.4 }), -45.3 + i * 1.1, F + 1.12, caseZ + 0.05)
    const s = new Mesh(GEO.sphere, mat(tubCols[i], { roughness: 0.7 }))
    s.scale.set(0.34, 0.15, 0.34)
    s.position.set(OX - 45.3 + i * 1.1, F + 1.2, OZ + caseZ + 0.05)
    root.add(s)
  }
  const glass = blk(root, 7.9, 0.06, 1.0, mat('#bfe4ff', { roughness: 0.05, metalness: 0.3 }), -42, F + 1.55, caseZ + 0.25, { shadow: false })
  glass.rotation.x = -0.5
  blk(root, 7.9, 0.5, 0.06, mat('#bfe4ff', { roughness: 0.05, metalness: 0.3 }), -42, F + 1.3, caseZ - 0.5, { shadow: false })
  // SHOP counter: wooden top on a pink cabinet, a bulb sign on the wall, buckets on top.
  const sx = ST.shop.x
  const sz = wallZ1 - 0.75
  blk(root, 4.6, 1.0, 1.2, pink, sx, F + 0.5, sz, { solid: true })
  blk(root, 4.66, 0.16, 1.26, white, sx, F + 0.7, sz)
  blk(root, 4.8, 0.1, 1.4, wood, sx, COUNTER_TOP - 0.05, sz)
  blk(root, 4.0, 2.2, 0.1, mat('#6b3d1f', { roughness: 0.7 }), sx, 3.3, wallZ1 - 0.05)
  sign(root, paintWordSign('SHOP', { bg: '#7a4521', w: 384, h: 128 }), 2.2, 0.75, sx, 4.75, wallZ1, { ry: Math.PI, edge: '#3a1d0a', depth: 0.08 })
  const bulb = mat('#fff4c2', { emissive: '#ffe08a', emissiveIntensity: 1.2, roughness: 0.3 })
  for (let i = 0; i <= 10; i++) {
    for (const y of [4.3, 5.2]) {
      const b = new Mesh(GEO.sphere, bulb)
      b.scale.setScalar(0.07)
      b.position.set(OX + sx - 1.25 + i * 0.25, y, OZ + wallZ1 - 0.22)
      root.add(b)
    }
  }
  const bucket = mat('#b9bec7', { roughness: 0.4, metalness: 0.5 })
  for (const [dx, dy] of [[-1.6, 0], [-1.6, 0.42], [1.5, 0]]) {
    cyl(root, 0.34, 0.42, bucket, sx + dx, COUNTER_TOP + 0.21 + dy, sz)
    cyl(root, 0.35, 0.1, pink, sx + dx, COUNTER_TOP + 0.12 + dy, sz)
  }
  blk(root, 0.7, 0.3, 0.5, white, sx + 0.5, COUNTER_TOP + 0.15, sz) // till
  blk(root, 0.5, 0.06, 0.3, pink, sx + 0.5, COUNTER_TOP + 0.2, sz + 0.26)

  // --- Back wall: serving window frame + inside counter, register, emergency box, bounties ---
  const wf = mat('#3c4250', { roughness: 0.6 })
  for (const z of [wz0 - 0.12, wz1 + 0.12]) blk(root, 0.3, WINDOW.y1 - WINDOW.y0 + 0.5, 0.24, wf, wallX0 + 0.12, (WINDOW.y0 + WINDOW.y1) / 2, z)
  blk(root, 0.55, 0.42, WINDOW.w + 0.7, wf, wallX0 + 0.22, WINDOW.y1 + 0.2, WINDOW.z) // shutter box
  blk(root, 1.2, 0.1, WINDOW.w + 0.9, wood, wallX0 + 0.5, WINDOW.y0 - 0.02, WINDOW.z) // ledge
  blk(root, 0.9, WINDOW.y0 - 0.1 - F, WINDOW.w + 0.7, mat('#e9e3d6', { roughness: 0.6 }), wallX0 + 0.45, (WINDOW.y0 - 0.07 + F) / 2, WINDOW.z, { solid: true })
  blk(root, 0.92, 0.12, WINDOW.w + 0.72, pink, wallX0 + 0.45, F + 0.75, WINDOW.z)
  // Cash register on the ledge (pink base, key grid, screen on a stalk).
  const rz = wz1 - 0.35
  const regX = wallX0 + 0.55
  blk(root, 0.55, 0.22, 0.6, pink, regX, WINDOW.y0 + 0.14, rz)
  blk(root, 0.5, 0.06, 0.55, dark, regX, WINDOW.y0 + 0.27, rz)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) blk(root, 0.1, 0.04, 0.1, i === 0 && j === 0 ? mat('#e3262e') : i === 2 && j === 0 ? mat('#36c24a') : white, regX - 0.15 + i * 0.13, WINDOW.y0 + 0.31, rz - 0.18 + j * 0.12)
  blk(root, 0.06, 0.4, 0.06, dark, regX - 0.2, WINDOW.y0 + 0.5, rz)
  blk(root, 0.1, 0.28, 0.44, dark, regX - 0.2, WINDOW.y0 + 0.78, rz)
  blk(root, 0.04, 0.22, 0.38, mat('#8ff5c8', { emissive: '#5fe0a8', emissiveIntensity: 0.5 }), regX - 0.13, WINDOW.y0 + 0.78, rz)
  // Emergency button box (yellow, glass lid; the button itself is in stations.js).
  const E = ST.emergency
  blk(root, 0.2, 0.72, 0.72, mat('#ffcd1c', { roughness: 0.45 }), wallX0 + 0.1, 2.0, E.z)
  for (const [dy, dz] of [[0.27, 0.27], [0.27, -0.27], [-0.27, 0.27], [-0.27, -0.27]]) blk(root, 0.04, 0.05, 0.05, dark, wallX0 + 0.21, 2.0 + dy, E.z + dz)
  sign(root, paintWordSign('EMERGENCY', { bg: '#ffcd1c', ink: '#e3262e', stroke: '#6b1010', w: 512, h: 96 }), 0.9, 0.18, wallX0, 2.58, E.z, { ry: Math.PI / 2, edge: '#e3a800', depth: 0.05 })
  // Bounties board.
  sign(root, paintBounties(), 4.4, 2.2, wallX0, 2.85, 5.3, { ry: Math.PI / 2, edge: '#3a1d0a', depth: 0.1 })
  sign(root, paintWordSign('BOUNTIES', { bg: '#7a4521', w: 512, h: 128 }), 2.0, 0.5, wallX0, 4.25, 5.3, { ry: Math.PI / 2, edge: '#3a1d0a', depth: 0.12 })
  sign(root, paintWordSign('SPOT ONE? PRESS EMERGENCY!', { bg: '#ffe766', ink: '#d42a2a', stroke: '#6b1010', w: 1024, h: 96 }), 3.2, 0.3, wallX0, 1.52, 5.3, { ry: Math.PI / 2, edge: '#e3a800', depth: 0.06 })

  // --- Station furniture ---
  // Belt hatch from inside: a dark mouth with a navy frame; under where the inside belt
  // ends, a floor grate in a yellow box where the dropped ice lands.
  blk(root, 0.06, 1.45, 2.0, mat('#0d1a33', { roughness: 0.9 }), wallX1 - 0.02, 1.85, -14.4) // inner mouth
  decal(root, 3.6, 2.9, decalMat({ map: tex(paintGrate()), transparent: true }), -37.6, F + 0.012, -14.4)
  decal(root, 5.2, 4.0, decalMat({ map: tex(paintOutline(320, 256, 14)), transparent: true }), -37.3, F + 0.014, -14.0)
  for (const s of [-1, 1]) blk(root, 0.2, 1.7, 0.2, mat('#1d3f8f'), wallX1 - 0.08, 1.95, -14.4 + s * 1.12)
  blk(root, 0.24, 0.24, 2.44, mat('#1d3f8f'), wallX1 - 0.1, 2.85, -14.4)
  sign(root, paintWordSign('ICE IN', { bg: '#2f7fe8', stroke: '#0d2a66', w: 384, h: 128 }), 1.2, 0.4, wallX1, 3.35, -14.4, { ry: -Math.PI / 2, edge: '#0d2a66', depth: 0.05 })
  // Blender cabinet (the machine on top is stations.js).
  const BL = ST.blender
  blk(root, 2.3, 1.3, 2.3, grey, BL.x, F + 0.71, BL.z, { solid: true })
  blk(root, 2.2, 0.12, 2.2, dark, BL.x, F + 0.06, BL.z)
  blk(root, 2.4, 0.12, 2.4, dark, BL.x, F + 1.38, BL.z)
  blk(root, 2.46, 0.08, 2.46, grey, BL.x, F + 1.48, BL.z)
  blk(root, 0.04, 0.95, 1.9, dark, BL.x + 1.16, F + 0.78, BL.z) // control panel
  for (let i = 0; i < 5; i++) blk(root, 0.03, 0.04, 1.6, mat('#11131a'), BL.x + 1.19, F + 0.36 + i * 0.07, BL.z)
  const btn = new Mesh(GEO.sphere, mat('#e3262e', { roughness: 0.3 }))
  btn.scale.set(0.06, 0.13, 0.13)
  btn.position.set(OX + BL.x + 1.2, F + 0.95, OZ + BL.z - 0.6)
  root.add(btn)
  blk(root, 0.03, 0.08, 0.26, white, BL.x + 1.19, F + 0.72, BL.z - 0.6)
  for (const [dy, dz] of [[0.42, 0.85], [0.42, -0.85], [-0.42, 0.85], [-0.42, -0.85]]) blk(root, 0.05, 0.05, 0.05, dark, BL.x + 1.17, F + 0.71 + dy, BL.z + dz)
  decal(root, 4.4, 4.4, decalMat({ map: tex(paintOutline()), transparent: true }), BL.x + 0.3, F + 0.012, BL.z)
  // Scoop station: grey cabinet with doors, wooden top.
  const SC = ST.scoop
  blk(root, 1.4, 1.0, 3.6, grey, SC.x, F + 0.5, SC.z, { solid: true })
  blk(root, 1.44, 0.14, 3.64, dark, SC.x, F + 0.93, SC.z)
  blk(root, 1.7, 0.1, 3.9, wood, SC.x, COUNTER_TOP - 0.05, SC.z)
  for (const dz of [-0.9, 0.9]) {
    blk(root, 0.04, 0.7, 1.6, mat('#c9c6bf', { roughness: 0.5 }), SC.x + 0.71, F + 0.45, SC.z + dz)
    blk(root, 0.05, 0.4, 0.06, steel, SC.x + 0.74, F + 0.5, SC.z + dz * 0.12)
    const disc = new Mesh(GEO.cyl, dark)
    disc.scale.set(0.24, 0.03, 0.24)
    disc.rotation.z = Math.PI / 2
    disc.position.set(OX + SC.x + 0.73, F + 0.48, OZ + SC.z + dz * 1.4)
    root.add(disc)
  }
  decal(root, 3.0, 5.4, decalMat({ map: tex(paintOutline(256, 448, 16)), transparent: true }), SC.x + 0.4, F + 0.012, SC.z)
  // Serve-window floor box and a guide line of chevrons from the door.
  decal(root, 2.6, WINDOW.w + 0.8, decalMat({ map: tex(paintOutline(256, 384, 16)), transparent: true }), wallX0 + 1.9, F + 0.012, WINDOW.z)
  decal(root, 2.4, 2.4, decalMat({ map: tex(paintOutline()), transparent: true }), sx, F + 0.012, sz - 1.7)

  // Waffle cones on a stand by the window (decoration).
  const waffle = new MeshStandardMaterial({ map: tex(paintWaffle()), roughness: 0.8 })
  const coneGeo = new ConeGeometry(0.16, 0.5, 12)
  for (let i = 0; i < 3; i++) {
    const c = new Mesh(coneGeo, waffle)
    c.rotation.x = Math.PI
    c.position.set(OX + wallX0 + 0.55, WINDOW.y0 + 0.4, OZ + wz0 + 0.3 + i * 0.36)
    root.add(c)
  }
  blk(root, 0.3, 0.04, 1.2, dark, wallX0 + 0.55, WINDOW.y0 + 0.36, wz0 + 0.66)
  void solid
}

function paintGrate(w = 256, h = 208) {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#2b2f3c'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#11131a'
  for (let i = 0; i < 9; i++) ctx.fillRect(14 + i * 26.5, 12, 13, h - 24)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  for (let i = 0; i < 9; i++) ctx.fillRect(27 + i * 26.5, 12, 2, h - 24)
  return c
}
function paintWood(size = 256) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const rand = mulberry32(14)
  ctx.fillStyle = '#b86f34'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(${rand() < 0.5 ? '120,60,20' : '220,150,90'},${0.25 + rand() * 0.3})`
    ctx.lineWidth = 1 + rand() * 3
    ctx.beginPath()
    const y = rand() * size
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(size * 0.3, y + (rand() - 0.5) * 20, size * 0.7, y + (rand() - 0.5) * 20, size, y)
    ctx.stroke()
  }
  return c
}
function paintWarn() {
  const c = makeCanvas(128, 112)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#f4f4f2'
  ctx.fillRect(0, 0, 128, 112)
  ctx.beginPath()
  ctx.moveTo(64, 8)
  ctx.lineTo(120, 104)
  ctx.lineTo(8, 104)
  ctx.closePath()
  ctx.fillStyle = '#ffcd1c'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#1b1f3a'
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(70, 36)
  ctx.lineTo(52, 72)
  ctx.lineTo(66, 72)
  ctx.lineTo(58, 96)
  ctx.lineTo(80, 60)
  ctx.lineTo(66, 60)
  ctx.closePath()
  ctx.fillStyle = '#1b1f3a'
  ctx.fill()
  return c
}
