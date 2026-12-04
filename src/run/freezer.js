// The Vault Freezer: a big insulated warehouse with a wide open front, an icy floor,
// a ceiling of light panels, wall-mounted cooling fans (spinning) and a mountain of ice
// cubes (one InstancedMesh, shrinking as the vault empties). Beside it the ice silo
// with the live ICE CUBES LEFT counter and fill gauge, a snow patch where the penguin
// and polar bear helpers work, and the purchase pads in front.
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3 } from 'three'
import { colouredMesh } from './bakeTown.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RUN } from '../config.js'
import { mulberry32 } from '../textures.js'
import { fontReady } from '../propkit.js'
import { makeArrow } from '../lobby/world.js'
import { makeCanvas, outlined, paintChevron, roundRect } from '../lobby/paint.js'
import { GEO, OX, OZ, blk, cyl, decal, decalMat, mat, pole, sign, slab, solid, tbox, tex } from './kit.js'
import { paintCheckBanner, paintIce, paintPadDecal, paintPanels, paintStockPanel } from './paint.js'

export const PLAZA_TOP = 0.15
export const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`
const FLOOR_TOP = 0.19 // the freezer's icy floor, 4 cm above the plaza
export const PILE = { x: 0, z: -38, rx: 9.5, rz: 7.5, h: 6.2 }
export const SILO = { x: 31, z: -33, r: 5.2, h: 13 }

let iceMat = null
export function iceMaterial() {
  if (!iceMat) iceMat = new MeshStandardMaterial({ map: tex(paintIce()), color: '#ffffff', roughness: 0.12, metalness: 0, emissive: '#4fa8e0', emissiveIntensity: 0.18 })
  return iceMat
}

// --- Price billboards: a name pill over a price pill, repainted when bought ----------------
export function billboard(title, price, { top = '#8fd8ff', bottom = '#3a8fe8', rim = '#1d4c8f', height = 2.6 } = {}) {
  const w = 512
  const h = 256
  const c = makeCanvas(w, h)
  let state = { title, price, done: false }
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    const pill = (y, ph, pw, t, b, r, text, px) => {
      const x = (w - pw) / 2
      roundRect(ctx, x, y, pw, ph, ph / 2)
      ctx.fillStyle = r
      ctx.fill()
      roundRect(ctx, x + 7, y + 6, pw - 14, ph - 16, (ph - 16) / 2)
      const g = ctx.createLinearGradient(0, y, 0, y + ph)
      g.addColorStop(0, t)
      g.addColorStop(1, b)
      ctx.fillStyle = g
      ctx.fill()
      outlined(ctx, text, w / 2, y + ph / 2 - 3, px, { stroke: '#12254d', maxW: pw - 40 })
    }
    pill(8, 112, 492, top, bottom, rim, state.title, 64)
    if (state.done) pill(132, 100, 300, '#ffe766', '#ffb800', '#a86a00', state.price, 54)
    else pill(132, 100, 300, '#7cf05c', '#2bb02a', '#136b16', state.price, 58)
  }
  draw()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  fontReady.then(() => {
    draw()
    t.needsUpdate = true
  })
  const sprite = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }))
  sprite.scale.set((height * w) / h, height, 1)
  sprite.renderOrder = 5
  sprite.userData.set = (next) => {
    state = { ...state, ...next }
    draw()
    t.needsUpdate = true
  }
  return sprite
}

// --- Helpers (penguin + polar bear), built from spheres; they bob and wave when hired ----
export function buildPenguin(s = 1) {
  const g = new Group()
  const black = mat('#25283a', { roughness: 0.55 })
  const white = mat('#f7f9ff', { roughness: 0.6 })
  const orange = mat('#ffb321', { roughness: 0.5 })
  const blush = mat('#ff9fb8', { roughness: 0.6 })
  const put = (geo, m, x, y, z, sx, sy, sz) => {
    const o = new Mesh(geo, m)
    o.position.set(x * s, y * s, z * s)
    o.scale.set(sx * s, sy * s, sz * s)
    o.castShadow = true
    g.add(o)
    return o
  }
  const body = new Group()
  g.add(body)
  const add = (...a) => {
    const o = put(...a)
    body.add(o)
    return o
  }
  add(GEO.sphere, black, 0, 0.95, 0, 0.78, 0.92, 0.72)
  add(GEO.sphere, white, 0, 0.88, 0.2, 0.62, 0.76, 0.58)
  add(GEO.sphere, black, 0, 1.95, 0, 0.62, 0.58, 0.6)
  add(GEO.sphere, white, 0, 1.9, 0.22, 0.48, 0.42, 0.42)
  for (const sx of [-1, 1]) {
    add(GEO.sphere, black, sx * 0.17, 2.0, 0.6, 0.07, 0.09, 0.05).name = sx < 0 ? 'eyeL' : 'eyeR'
    add(GEO.sphere, blush, sx * 0.3, 1.82, 0.55, 0.09, 0.06, 0.04)
    const flip = add(GEO.sphere, black, sx * 0.78, 1.0, 0, 0.16, 0.5, 0.3)
    flip.rotation.z = sx * 0.35
    flip.name = sx < 0 ? 'flipL' : 'flipR'
    add(GEO.sphere, orange, sx * 0.28, 0.06, 0.28, 0.24, 0.08, 0.32).name = sx < 0 ? 'footL' : 'footR'
  }
  const beak = add(GEO.cone, orange, 0, 1.86, 0.7, 0.13, 0.28, 0.13)
  beak.rotation.x = Math.PI / 2
  // Chef hat.
  add(GEO.cyl, white, 0, 2.5, 0, 0.36, 0.3, 0.36)
  add(GEO.sphere, white, 0, 2.78, 0, 0.46, 0.3, 0.46)
  g.userData.body = body
  return g
}

export function buildBear(s = 1) {
  const g = new Group()
  const fur = mat('#f2f6ff', { roughness: 0.75 })
  const shade = mat('#dde6f6', { roughness: 0.8 })
  const ink = mat('#25283a', { roughness: 0.4 })
  const scarf = mat('#3a8fe8', { roughness: 0.6 })
  const blush = mat('#ff9fb8', { roughness: 0.6 })
  const body = new Group()
  g.add(body)
  const add = (geo, m, x, y, z, sx, sy, sz) => {
    const o = new Mesh(geo, m)
    o.position.set(x * s, y * s, z * s)
    o.scale.set(sx * s, sy * s, sz * s)
    o.castShadow = true
    body.add(o)
    return o
  }
  add(GEO.sphere, fur, 0, 1.15, 0, 1.15, 1.1, 1.0) // sitting body
  add(GEO.sphere, shade, 0, 1.0, 0.55, 0.8, 0.8, 0.5) // belly
  for (const sx of [-1, 1]) {
    add(GEO.sphere, fur, sx * 0.7, 0.35, 0.65, 0.42, 0.34, 0.52) // feet
    add(GEO.sphere, shade, sx * 0.7, 0.38, 1.05, 0.22, 0.2, 0.08)
    const arm = add(GEO.sphere, fur, sx * 1.12, 1.35, 0.25, 0.34, 0.62, 0.36)
    arm.rotation.z = sx * 0.5
    arm.name = sx < 0 ? 'flipL' : 'flipR'
    add(GEO.sphere, fur, sx * 0.55, 3.18, 0, 0.26, 0.26, 0.18) // ears
    add(GEO.sphere, shade, sx * 0.55, 3.18, 0.1, 0.14, 0.14, 0.1)
    add(GEO.sphere, ink, sx * 0.3, 2.68, 0.72, 0.09, 0.11, 0.06) // eyes
    add(GEO.sphere, blush, sx * 0.55, 2.45, 0.66, 0.12, 0.07, 0.05)
  }
  add(GEO.sphere, fur, 0, 2.6, 0, 0.85, 0.78, 0.78) // head
  add(GEO.sphere, mat('#ffffff'), 0, 2.42, 0.62, 0.34, 0.26, 0.24) // muzzle
  add(GEO.sphere, ink, 0, 2.52, 0.86, 0.12, 0.09, 0.07) // nose
  const ring = new Mesh(new TorusGeometry(0.78 * s, 0.17 * s, 8, 20), scarf)
  ring.rotation.x = Math.PI / 2
  ring.position.y = 1.95 * s
  ring.castShadow = true
  body.add(ring)
  add(GEO.box, scarf, 0.45, 1.6, 0.72, 0.26, 0.6, 0.1).rotation.z = 0.2
  // Chef hat.
  add(GEO.cyl, mat('#ffffff'), 0, 3.35, -0.05, 0.42, 0.34, 0.42)
  add(GEO.sphere, mat('#ffffff'), 0, 3.66, -0.05, 0.55, 0.34, 0.55)
  g.userData.body = body
  return g
}

// A helper model as one vertex-coloured mesh inside a group (one draw call; it bobs and
// wiggles as a whole when hired).
function asOneMesh(model) {
  const g = new Group()
  const body = new Group()
  body.add(colouredMesh(model))
  g.add(body)
  g.userData.body = body
  return g
}

// --- The ice pile ------------------------------------------------------------------------------
// ~280 rounded cubes heaped in a mound. The group scales down (from its base) as the vault
// empties, never below a third, so there is always something to grab until the very end.
function buildPile(scene) {
  const rand = mulberry32(77)
  const geo = new BoxGeometry(1, 1, 1) // the ice texture's bright rim reads as a bevel
  const count = 280
  const mesh = new InstancedMesh(geo, iceMaterial(), count)
  const o = new Object3D()
  const col = new Color()
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) // 0..1 across the footprint
    const lx = Math.cos(a) * r * PILE.rx
    const lz = Math.sin(a) * r * PILE.rz
    const surface = PILE.h * (1 - Math.pow(r, 1.6))
    const sz = 1.1 + rand() * 0.9
    o.position.set(lx, Math.max(sz * 0.4, surface - rand() * 1.6), lz)
    o.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    o.scale.setScalar(sz)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    col.setHSL(0.55 + rand() * 0.03, 0.6, 0.86 + rand() * 0.1)
    mesh.setColorAt(i, col)
  }
  mesh.castShadow = true
  mesh.receiveShadow = true
  const g = new Group()
  g.position.set(OX + PILE.x, FLOOR_TOP, OZ + PILE.z)
  g.add(mesh)
  scene.add(g)
  let shown = 1
  return {
    setLevel(pct) {
      const k = 0.33 + 0.67 * Math.max(0, Math.min(1, pct))
      if (Math.abs(k - shown) < 0.004) return
      shown = k
      g.scale.set(0.85 + 0.15 * k, k, 0.85 + 0.15 * k)
    },
    top: () => FLOOR_TOP + PILE.h * shown,
  }
}

// --- Cooling fan: housing on a wall + two grills whose blades spin -----------------------------
function buildFanUnit(root, scene, x, y, z, ry, spinners) {
  const housing = mat('#e9f1fb', { roughness: 0.5 })
  const trim = mat('#9fb4cf', { roughness: 0.5 })
  const grill = mat('#3c4a63', { roughness: 0.6 })
  const c = Math.cos(ry)
  const s = Math.sin(ry)
  // Local frame: unit faces +Z rotated by ry; (x, z) is ON the wall face.
  const at = (u, v, w) => [x + c * u + s * w, y + v, z - s * u + c * w]
  const [hx, hy, hz] = at(0, 0, 0.5)
  blk(root, 4.4, 1.9, 1.0, housing, hx, hy, hz, { ry })
  const [tx, ty, tz] = at(0, 1.02, 0.5)
  blk(root, 4.5, 0.16, 1.06, trim, tx, ty, tz, { ry })
  const [bx, by, bz] = at(0, -0.3, -0.6) // bracket down to the wall
  blk(root, 0.3, 1.2, 0.3, trim, bx, by - 0.9, bz + 0, { ry })
  for (const u of [-1.05, 1.05]) {
    const [gx, gy, gz] = at(u, 0, 1.03)
    const ring = new Mesh(new TorusGeometry(0.72, 0.09, 6, 20), grill)
    ring.position.set(OX + gx, gy, OZ + gz)
    ring.rotation.y = ry
    root.add(ring)
    const back = new Mesh(new CylinderGeometry(0.7, 0.7, 0.06, 20), mat('#1b2232', { roughness: 0.8 }))
    const [kx, ky, kz] = at(u, 0, 1.0)
    back.position.set(OX + kx, ky, OZ + kz)
    back.rotation.set(Math.PI / 2, 0, 0)
    back.rotation.order = 'YXZ'
    back.rotation.y = ry
    root.add(back)
    // Blades: one instance per fan of a shared merged blade mesh (spun in update).
    const [px, py, pz] = at(u, 0, 1.07)
    spinners.push({ p: new Vector3(OX + px, py, OZ + pz), ry })
  }
}

// Three blades + hub merged into one geometry, drawn for every fan with one InstancedMesh.
function bladeGeometry() {
  const parts = []
  for (let i = 0; i < 3; i++) {
    const b = new BoxGeometry(0.24, 0.62, 0.04)
    b.rotateZ(-(i * Math.PI * 2) / 3)
    b.translate(Math.sin((i * Math.PI * 2) / 3) * 0.32, Math.cos((i * Math.PI * 2) / 3) * 0.32, 0)
    parts.push(b)
  }
  const hub = new CylinderGeometry(0.14, 0.14, 0.08, 8)
  hub.rotateX(Math.PI / 2)
  parts.push(hub.toNonIndexed())
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
}
function fanInstances(scene, spinners) {
  const mesh = new InstancedMesh(bladeGeometry(), mat('#5aa7f5', { roughness: 0.4 }), spinners.length)
  mesh.frustumCulled = false // few instances, all inside the freezer
  scene.add(mesh)
  const q = new Quaternion()
  const spin = new Quaternion()
  const one = new Vector3(1, 1, 1)
  const zAxis = new Vector3(0, 0, 1)
  const yAxis = new Vector3(0, 1, 0)
  const m = new Matrix4()
  return (angle) => {
    spin.setFromAxisAngle(zAxis, angle)
    spinners.forEach((f, i) => {
      q.setFromAxisAngle(yAxis, f.ry).multiply(spin)
      m.compose(f.p, q, one)
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}


// --- Entry ---------------------------------------------------------------------------------------
// root = the static group (baked later); scene = for moving things. Returns the live parts.
export function buildFreezer(root, scene, updates) {
  const panels = new MeshStandardMaterial({ map: tex(paintPanels()), roughness: 0.55 })
  const navy = mat('#1d3f8f', { roughness: 0.5 })
  const white = mat('#f2f7ff', { roughness: 0.5 })
  const ceil = mat('#dceeff', { roughness: 0.7 })
  const icyFloor = new MeshStandardMaterial({ map: tex(paintPanels('#9cc8ee', 2, 256, 5)), roughness: 0.25, color: '#e6f4ff' })
  const lamp = mat('#ffffff', { emissive: '#e8f6ff', emissiveIntensity: 1.1, roughness: 0.3 })
  const H = 11
  const y = (a, b) => [(a + b) / 2, b - a] // centre, height

  // Walls (overlap at the corners so no end face is ever exposed).
  const [wy, wh] = y(PLAZA_TOP - 0.05, H)
  tbox(root, 44, wh, 1, panels, 0, wy, -49.5, { tile: 4, solid: true })
  tbox(root, 1, wh, 27.2, panels, -21.5, wy, -35.9, { tile: 4, solid: true })
  tbox(root, 1, wh, 27.2, panels, 21.5, wy, -35.9, { tile: 4, solid: true })
  tbox(root, 12, wh, 1, panels, -16, wy, -22.5, { tile: 4, solid: true })
  tbox(root, 12, wh, 1, panels, 16, wy, -22.5, { tile: 4, solid: true })
  const [ly, lh] = y(8.2, H)
  tbox(root, 20.1, lh, 0.98, panels, 0, ly, -22.5, { tile: 4, solid: true })
  // Navy base skirting along the front, either side of the door (proud of the wall).
  for (const sx of [-1, 1]) blk(root, 11.2, 0.6, 0.1, navy, sx * 16.4, PLAZA_TOP + 0.28, -21.93)
  // Roof slab with a white lip all round.
  blk(root, 45.4, 0.8, 29.4, white, 0, 11.3, -36)
  blk(root, 45.8, 0.3, 29.8, mat('#c9dcf2'), 0, 11.75, -36)
  // Interior: icy floor, ceiling, light panels.
  slab(root, -21.05, 21.05, -49.05, -22.6, FLOOR_TOP, icyFloor, { tile: 6, depth: 0.2 })
  blk(root, 42.2, 0.3, 26.6, ceil, 0, 9.55, -35.9)
  for (let r = 0; r < 3; r++) {
    for (let k = -2; k <= 2; k++) {
      const m = blk(root, 3.2, 0.12, 1.3, lamp, k * 7.6, 9.38, -27.5 - r * 7.6, { shadow: false })
      m.rotation.y = 0.35
    }
  }
  // Door frame (header slightly larger than the jambs so no face is shared).
  blk(root, 1.2, 9.05, 1.85, navy, -10.4, (PLAZA_TOP + 9.2) / 2, -22.4)
  blk(root, 1.2, 9.05, 1.85, navy, 10.4, (PLAZA_TOP + 9.2) / 2, -22.4)
  blk(root, 22.1, 1.25, 1.95, navy, 0, 8.63, -22.4)
  blk(root, 20.4, 0.06, 1.7, mat('#8a9bb8', { roughness: 0.6, metalness: 0.3 }), 0, 0.2, -22.4) // threshold
  // Hazard strip on the header's underside edge and yellow corner guards.
  for (const sx of [-1, 1]) blk(root, 0.5, 1.4, 0.5, mat('#ffcd1c', { roughness: 0.5 }), sx * 9.5, PLAZA_TOP + 0.7, -21.7, { solid: true })
  // Banner.
  sign(root, paintCheckBanner('VAULT FREEZER'), 15.5, 2.3, 0, 10.15, -21.475, { edge: '#123f8a', depth: 0.16 })

  // Inside dressing: fan units on both side walls and the back wall, ice pallets.
  const spinners = []
  for (const z of [-30, -42]) {
    buildFanUnit(root, scene, -21, 6.6, z, Math.PI / 2, spinners)
    buildFanUnit(root, scene, 21, 6.6, z, -Math.PI / 2, spinners)
  }
  buildFanUnit(root, scene, -9, 6.9, -49, 0, spinners)
  buildFanUnit(root, scene, 9, 6.9, -49, 0, spinners)
  const ice = iceMaterial()
  const wood = mat('#b98a52', { roughness: 0.85 })
  for (const [px, pz] of [[-17, -46], [17, -46], [-17, -27], [17.5, -27.5]]) {
    blk(root, 3.2, 0.3, 2.6, wood, px, FLOOR_TOP + 0.15, pz, { solid: true })
    for (let i = 0; i < 4; i++) blk(root, 1.4, 1.4, 1.2, ice, px + (i % 2 ? 0.75 : -0.75), FLOOR_TOP + 1.0, pz + (i < 2 ? 0.62 : -0.62))
    blk(root, 1.3, 1.3, 1.2, ice, px, FLOOR_TOP + 2.35, pz, { ry: 0.3 })
    solid(1.6, 1.5, 1.3, px, FLOOR_TOP + 1.5, pz)
  }
  const pile = buildPile(scene)
  // The mound is solid (you grab from its edge, you don't climb it).
  for (const [dx, dz, r] of [[0, 0, 7], [-4, 1, 5.5], [4, 1, 5.5]]) pole(r, 5, PILE.x + dx, PILE.z + dz)

  // Bobbing yellow arrow over the pile (moved to whatever the quest points at).
  const arrow = makeArrow('#ffd21f')
  arrow.scale.setScalar(1.3)
  scene.add(arrow)

  // --- Silo with the live counter ---
  const S = SILO
  const siloMat = mat('#eef4ff', { roughness: 0.4, metalness: 0.1 })
  const band = mat('#2f6fe8', { roughness: 0.45 })
  const siloGeo = new CylinderGeometry(S.r, S.r, 1, 28)
  const body = new Mesh(siloGeo, siloMat)
  body.scale.set(1, S.h, 1)
  body.position.set(OX + S.x, PLAZA_TOP + S.h / 2 - 0.02, OZ + S.z)
  body.castShadow = body.receiveShadow = true
  root.add(body)
  for (const by of [1.2, 6.2, 11.6]) {
    const b = new Mesh(new CylinderGeometry(S.r + 0.12, S.r + 0.12, 1, 28), band)
    b.scale.y = 0.8
    b.position.set(OX + S.x, by, OZ + S.z)
    b.castShadow = true
    root.add(b)
  }
  const dome = new Mesh(new SphereGeometry(S.r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), siloMat)
  dome.scale.y = 0.45
  dome.position.set(OX + S.x, PLAZA_TOP + S.h - 0.05, OZ + S.z)
  dome.castShadow = true
  root.add(dome)
  cyl(root, 0.9, 0.9, band, S.x, PLAZA_TOP + S.h + 2.5, S.z)
  pole(S.r, S.h, S.x, S.z)
  // Pipe from the silo into the freezer roof.
  const pipe = mat('#c9d6ea', { roughness: 0.35, metalness: 0.5 })
  const p1 = cyl(root, 0.55, 6.4, pipe, 23.6, 12.6, S.z)
  p1.rotation.z = Math.PI / 2
  cyl(root, 0.62, 2.2, pipe, 20.6, 12.0, S.z)
  // Ladder up the east side.
  const rail = mat('#7d8aa3', { roughness: 0.4, metalness: 0.5 })
  for (const dz of [-0.45, 0.45]) blk(root, 0.1, 11, 0.1, rail, S.x + S.r + 0.35, PLAZA_TOP + 5.6, S.z + dz)
  for (let i = 0; i < 18; i++) blk(root, 0.08, 0.08, 1.0, rail, S.x + S.r + 0.35, 0.9 + i * 0.6, S.z)
  // Counter panel on the front, on brackets.
  blk(root, 0.4, 0.4, 1.6, navy, S.x - 2, 9.2, S.z + S.r + 0.3)
  blk(root, 0.4, 0.4, 1.6, navy, S.x + 2, 9.2, S.z + S.r + 0.3)
  const stockPaint = paintStockPanel()
  const stockSign = sign(root, stockPaint, 6.6, 2.5, S.x, 9.2, S.z + S.r + 0.95, { edge: '#1d4c8f', depth: 0.2 })
  // Fill gauge under it: navy frame, glass tube, blue fill that drops with the stock.
  blk(root, 2.0, 5.8, 0.4, navy, S.x, 4.4, S.z + S.r + 0.3)
  const glassTube = new Mesh(new CylinderGeometry(0.6, 0.6, 5.2, 16), new MeshStandardMaterial({ color: '#dff3ff', roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false }))
  glassTube.position.set(OX + S.x, 4.4, OZ + S.z + S.r + 1.15)
  scene.add(glassTube)
  const fill = new Mesh(new CylinderGeometry(0.48, 0.48, 1, 16), mat('#3fb8ff', { emissive: '#1f8fe0', emissiveIntensity: 0.4 }))
  fill.position.set(OX + S.x, 1.9, OZ + S.z + S.r + 1.15)
  scene.add(fill)

  // --- Snow patch with the helpers ---
  const snow = mat('#ffffff', { roughness: 0.85 })
  const snowShade = mat('#e6f0fb', { roughness: 0.9 })
  const patch = new Mesh(new CylinderGeometry(1, 1, 1, 32), snow)
  patch.scale.set(11, 0.14, 6.5)
  patch.position.set(OX + 21, PLAZA_TOP + 0.05, OZ - 13.5)
  patch.receiveShadow = true
  patch.userData.noShadow = true
  root.add(patch)
  const rand = mulberry32(9)
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    const r = 0.9 + rand() * 0.1
    const m = new Mesh(GEO.ico, i % 3 ? snow : snowShade)
    const s = 0.5 + rand() * 0.7
    m.scale.set(s * 1.4, s * 0.55, s)
    m.position.set(OX + 21 + Math.cos(a) * 11 * r, PLAZA_TOP + 0.1, OZ - 13.5 + Math.sin(a) * 6.5 * r)
    m.rotation.y = rand() * 3
    m.castShadow = true
    root.add(m)
  }
  // Ice blocks the helpers are "working" on.
  for (const [bx, bz, s] of [[14.5, -10.5, 1.1], [15.8, -10.0, 0.8], [27.5, -10.2, 1.2], [29, -11.5, 0.9], [28.4, -9.4, 0.7]]) {
    blk(root, s, s, s, ice, bx, PLAZA_TOP + s / 2 + 0.12, bz, { ry: bx })
  }
  const penguin = asOneMesh(buildPenguin(1.1))
  penguin.position.set(OX + 16.5, PLAZA_TOP + 0.18, OZ - 12)
  penguin.rotation.y = 0.5
  const penguin2 = asOneMesh(buildPenguin(0.85))
  penguin2.position.set(OX + 19.5, PLAZA_TOP + 0.18, OZ - 15.5)
  penguin2.rotation.y = 0.1
  const bear = asOneMesh(buildBear(1.15))
  bear.position.set(OX + 25.5, PLAZA_TOP + 0.18, OZ - 13.5)
  bear.rotation.y = -0.35
  scene.add(penguin, penguin2, bear)
  pole(1.2, 3, 16.5, -12)
  pole(1.6, 4, 25.5, -13.5)

  // --- Purchase pads -------------------------------------------------------------------------
  const pads = []
  const rimMat = mat('#ffffff', { roughness: 0.4 })
  function pad(id, x, z, kind, disc, title, price, colors) {
    cyl(root, 2.5, 0.16, rimMat, x, PLAZA_TOP + 0.06, z)
    const m = decalMat({ map: tex(paintPadDecal(kind, { disc })), transparent: true })
    decal(root, 4.7, 4.7, m, x, PLAZA_TOP + 0.16, z)
    const bb = billboard(title, price, colors)
    bb.position.set(OX + x, 4.6, OZ + z)
    scene.add(bb)
    const p = { id, x, z, r: 2.7, billboard: bb, baseY: 4.6 }
    pads.push(p)
    return p
  }
  const HL = RUN.helpers
  pad('penguin', -13, -9, 'penguin', '#ff5b6e', HL.penguin.name, money(HL.penguin.price), { top: '#7cf05c', bottom: '#2bb02a', rim: '#136b16' })
  pad('hands', 12, -6, 'hand', '#ffb321', 'Bigger Hands', money(RUN.hands[1].price), { top: '#ffe766', bottom: '#ffb800', rim: '#a86a00' })
  pad('bear', 30, -4, 'bear', '#3a8fe8', HL.bear.name, money(HL.bear.price))

  // --- Guide chevrons from the spawn to the door: one strip whose texture scrolls ---
  const chev = tex(paintChevron())
  chev.repeat.set(1, 10)
  const chevMat = decalMat({ map: chev, color: '#ffd21f', emissive: '#a87400', emissiveIntensity: 0.35, transparent: true, depthWrite: false })
  decal(root, 2.4, 22, chevMat, 0, PLAZA_TOP + 0.025, -10.5)
  const spinFans = fanInstances(scene, spinners)
  let fanAngle = 0
  updates.push((dt, t) => {
    fanAngle -= dt * 9
    chev.offset.y = -t * 0.6
    spinFans(fanAngle)
    const k = (Math.sin(t * 2.4) + 1) / 2
    lamp.emissiveIntensity = 1.0 + k * 0.08
  })

  return {
    pile,
    arrow,
    pads,
    helpers: { penguin: [penguin, penguin2], bear: [bear] },
    setStock(n, pct) {
      stockPaint.set(n)
      stockSign.userData.texture.needsUpdate = true
      const f = Math.max(0.02, Math.min(1, pct))
      fill.scale.y = 5.0 * f
      fill.position.y = 1.9 + (5.0 * f) / 2
      pile.setLevel(pct)
    },
  }
}

