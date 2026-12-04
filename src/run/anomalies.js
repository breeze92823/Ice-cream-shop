// Blocky, rigged customers and the ANOMALIES that hide among them.
//
// buildRig(o) makes one customer, origin at the feet, facing +Z: legs and arms on hip /
// shoulder pivots (they swing while walking), a static torso, and a head on a neck pivot.
// Each limb is ONE merged vertex-coloured mesh (+ an optional gold inverted-hull outline);
// glowing bits (eyes, wisps) are small separate meshes so they can animate.
//
// ANOMALIES: id -> { name, short, bounty, lines, subtle, build(seed), tick(c, rig, dt, t, s),
// portrait(ctx, w, h) }. tick gets s = { walking, waiting, frac (0..1 of patience used),
// g (0..1 loudness by distance to the player), sfx, fx }. Only the first anomaly of a run is
// pointed out by the HUD; the rest the player has to spot by these behaviours.
import { BackSide, BoxGeometry, CanvasTexture, Color, Group, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { colouredMesh } from './bakeTown.js'
import { GEO, mat } from './kit.js'
import { makeCanvas } from '../lobby/paint.js'

// --- Materials ---------------------------------------------------------------------------
const cache = new Map()
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)
}
// HDR colour (k > 1) so the bloom pass picks it up.
export const glowMat = (color, k = 2.4) => cached(`g${color}${k}`, () => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k) }))
const hullMat = (color) => cached(`h${color}`, () => new MeshBasicMaterial({ color, side: BackSide }))
const ghostMat = (color) => cached(`x${color}`, () => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(1.6), transparent: true, opacity: 0.45, depthWrite: false }))

// --- Part builder --------------------------------------------------------------------------
// Collects boxes for one limb, then merges them into one mesh (and an outline hull).
class Part {
  constructor() {
    this.g = new Group()
    this.hull = []
  }
  box(color, x, y, z, sx, sy, sz, { rx = 0, ry = 0, rz = 0, hull = true } = {}) {
    const m = new Mesh(GEO.box, mat(color))
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    m.rotation.set(rx, ry, rz)
    this.g.add(m)
    if (hull) this.hull.push(m)
    return m
  }
  build(outline) {
    const pivot = new Group()
    if (this.g.children.length) {
      const m = colouredMesh(this.g)
      m.userData.own = true
      pivot.add(m)
      pivot.userData.mesh = m
    }
    if (outline && this.hull.length) {
      const pad = outline.pad ?? 0.07
      const one = new Vector3(1, 1, 1)
      const geos = this.hull.map((m) => {
        m.updateMatrix()
        const b = new BoxGeometry(m.scale.x + pad, m.scale.y + pad, m.scale.z + pad)
        b.applyMatrix4(new Matrix4().compose(m.position, m.quaternion, one))
        return b
      })
      const h = new Mesh(mergeGeometries(geos), hullMat(outline.color))
      for (const g of geos) g.dispose()
      h.userData.own = 'geo'
      pivot.add(h)
    }
    return pivot
  }
}
// A small glowing box on a pivot.
export function glowBox(parent, color, x, y, z, sx, sy, sz, k = 2.4) {
  const m = new Mesh(GEO.box, glowMat(color, k))
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  m.castShadow = false
  parent.add(m)
  return m
}
const plainBox = (parent, color, x, y, z, sx, sy, sz) => {
  const m = new Mesh(GEO.box, mat(color))
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  m.castShadow = true
  parent.add(m)
  return m
}

// Frees the per-customer geometry / materials (the shared unit box and cached materials stay).
export function disposeRig(g) {
  g.traverse((o) => {
    if (!o.isMesh || !o.userData.own) return
    o.geometry.dispose()
    if (o.userData.own === true) o.material.dispose()
  })
}

// --- The rig -------------------------------------------------------------------------------
// o: { skin, shirt, pants, shoes, hair, hairStyle, hat, outline: { color, pad }, face(P.head, o),
//      decorate(P, o) } -- face / decorate add boxes to the parts before they are merged.
export const HEAD_Y = 0.32 // head centre above the neck pivot (1.7 m)
export function buildRig(o) {
  const P = { torso: new Part(), head: new Part(), armL: new Part(), armR: new Part(), legL: new Part(), legR: new Part() }
  const { skin, shirt, pants, shoes = '#22242c' } = o
  // Legs (pivot at the hip, 0.9 m).
  for (const L of [P.legL, P.legR]) {
    L.box(pants, 0, -0.38, 0, 0.36, 0.76, 0.36)
    L.box(shoes, 0, -0.82, 0.05, 0.38, 0.16, 0.46)
    L.box(o.sole ?? '#f2f2f2', 0, -0.885, 0.05, 0.39, 0.04, 0.47, { hull: false })
  }
  // Torso (in the root): shirt, belt, collar.
  P.torso.box(shirt, 0, 1.32, 0, 0.82, 0.76, 0.42)
  P.torso.box(o.belt ?? pants, 0, 0.96, 0, 0.84, 0.1, 0.44)
  P.torso.box(o.collar ?? shirt, 0, 1.69, 0, 0.5, 0.05, 0.3, { hull: false })
  // Arms (pivot at the shoulder, 1.66 m): sleeve, forearm, hand.
  for (const A of [P.armL, P.armR]) {
    A.box(o.sleeve ?? shirt, 0, -0.14, 0, 0.36, 0.34, 0.38)
    A.box(o.arm ?? skin, 0, -0.5, 0, 0.3, 0.42, 0.3)
    A.box(o.hand ?? skin, 0, -0.77, 0.01, 0.32, 0.16, 0.32)
  }
  // Head (pivot at the neck, 1.7 m).
  if (o.neck !== false) P.head.box(skin, 0, 0.03, 0, 0.24, 0.1, 0.24, { hull: false })
  P.head.box(o.headColor ?? skin, 0, HEAD_Y, 0, 0.56, 0.56, 0.56)
  hair(P.head, o)
  o.face?.(P.head, o)
  o.decorate?.(P, o)

  const root = new Group()
  const ol = o.outline
  const torso = P.torso.build(ol)
  root.add(torso)
  const mk = (part, x, y) => {
    const p = part.build(ol)
    p.position.set(x, y, 0)
    root.add(p)
    return p
  }
  const legL = mk(P.legL, -0.2, 0.9)
  const legR = mk(P.legR, 0.2, 0.9)
  const armL = mk(P.armL, -0.6, 1.66)
  const armR = mk(P.armR, 0.6, 1.66)
  const head = mk(P.head, 0, 1.7)
  const pose = { armLx: 0, armRx: 0, armLz: 0, armRz: 0, swing: 1 }
  root.userData = { head, torso, armL, armR, legL, legR, pose, st: {} }
  // walk 0..1: legs and arms swing; pose adds a held arm angle on top.
  root.userData.anim = (walk, t) => {
    const s = Math.sin(t * 9) * walk * pose.swing
    legL.rotation.x = s * 0.6
    legR.rotation.x = -s * 0.6
    armL.rotation.x = pose.armLx - s * 0.5
    armR.rotation.x = pose.armRx + s * 0.5
    armL.rotation.z = pose.armLz
    armR.rotation.z = pose.armRz
  }
  return root
}

function hair(H, o) {
  const c = o.hair
  const y = HEAD_Y
  switch (o.hairStyle) {
    case 'flat':
      H.box(c, 0, y + 0.3, -0.03, 0.6, 0.14, 0.64)
      H.box(c, 0, y + 0.18, -0.26, 0.6, 0.3, 0.1)
      break
    case 'cap':
      H.box(o.hat ?? c, 0, y + 0.3, 0, 0.62, 0.14, 0.62)
      H.box(o.hat ?? c, 0, y + 0.25, 0.36, 0.52, 0.05, 0.22) // peak
      H.box('#ffffff', 0, y + 0.31, 0.27, 0.14, 0.08, 0.04, { hull: false }) // logo
      H.box(c, 0, y + 0.12, -0.27, 0.58, 0.18, 0.06)
      break
    case 'long':
      H.box(c, 0, y + 0.3, 0, 0.62, 0.12, 0.62)
      H.box(c, 0, y + 0.02, -0.25, 0.62, 0.62, 0.14)
      for (const sx of [-1, 1]) H.box(c, sx * 0.3, y + 0.05, -0.02, 0.06, 0.5, 0.5)
      break
    case 'spiky':
      H.box(c, 0, y + 0.3, 0, 0.6, 0.1, 0.6)
      for (let i = 0; i < 4; i++) H.box(c, -0.21 + i * 0.14, y + 0.4, -0.05 + (i % 2) * 0.1, 0.12, 0.14, 0.12, { rz: (i - 1.5) * 0.25 })
      break
    case 'bun':
      H.box(c, 0, y + 0.3, -0.02, 0.6, 0.12, 0.62)
      H.box(c, 0, y + 0.44, -0.12, 0.24, 0.18, 0.24)
      H.box(c, 0, y + 0.12, -0.27, 0.6, 0.3, 0.08)
      break
    case 'beanie':
      H.box(o.hat ?? c, 0, y + 0.28, 0, 0.62, 0.2, 0.62)
      H.box(o.hat ?? c, 0, y + 0.42, 0, 0.16, 0.1, 0.16)
      H.box('#ffffff', 0, y + 0.2, 0, 0.64, 0.06, 0.64, { hull: false })
      break
    default:
      break // bald
  }
}

// Standard face (eyes with a highlight, optional brows, smile with corners, blush).
export function normalFace(H, o) {
  const y = HEAD_Y
  const z = 0.285
  const ink = '#1b1f3a'
  for (const sx of [-1, 1]) {
    H.box(ink, sx * 0.12, y + 0.04, z, 0.08, 0.12, 0.02, { hull: false })
    H.box('#ffffff', sx * 0.12 + 0.015, y + 0.07, z + 0.006, 0.03, 0.03, 0.02, { hull: false })
    if (o.brows) H.box(o.hair, sx * 0.12, y + 0.15, z, 0.12, 0.03, 0.02, { hull: false, rz: sx * o.brows })
    if (o.blush) H.box('#ff8fa8', sx * 0.19, y - 0.06, z, 0.08, 0.04, 0.02, { hull: false })
  }
  H.box(ink, 0, y - 0.12, z, 0.14, 0.035, 0.02, { hull: false })
  for (const sx of [-1, 1]) H.box(ink, sx * 0.085, y - 0.1, z, 0.04, 0.04, 0.02, { hull: false })
  if (o.glasses) {
    for (const sx of [-1, 1]) {
      H.box(o.glasses, sx * 0.12, y + 0.04, z + 0.02, 0.17, 0.03, 0.02, { hull: false })
      H.box(o.glasses, sx * 0.12, y - 0.04, z + 0.02, 0.17, 0.03, 0.02, { hull: false })
      H.box(o.glasses, sx * 0.2, y, z + 0.02, 0.03, 0.1, 0.02, { hull: false })
      H.box(o.glasses, sx * 0.04, y, z + 0.02, 0.03, 0.1, 0.02, { hull: false })
    }
  }
}

// Random everyday look from a seed.
const SKIN = ['#ffd17a', '#e8b07a', '#c98b5a', '#8a5a3c', '#ffe0b0', '#f3c39a']
const SHIRT = ['#3fc6c2', '#ff5fa8', '#3f9a3a', '#ffcd1c', '#2f7fe8', '#e3262e', '#9b45e0', '#ffffff', '#ff8a2a']
const PANTS = ['#2b3550', '#3a3f4c', '#5a3d1f', '#1d3f8f', '#4a4f5c', '#6b6f7a']
const HAIR = ['#2a1d12', '#5a3d1f', '#ffd26b', '#1b1f3a', '#c0392b', '#e8e0d0']
const SHOES = ['#22242c', '#e3262e', '#2f7fe8', '#ffffff', '#5a3d1f']
const STYLES = ['flat', 'cap', 'long', 'spiky', 'bun', 'beanie', 'bald']
export function randomLook(seed) {
  const r = (n) => {
    seed = (seed * 9301 + 49297) % 233280
    return Math.floor((seed / 233280) * n)
  }
  const pick = (a) => a[r(a.length)]
  return {
    skin: pick(SKIN),
    shirt: pick(SHIRT),
    pants: pick(PANTS),
    shoes: pick(SHOES),
    hair: pick(HAIR),
    hat: pick(SHIRT),
    hairStyle: pick(STYLES),
    brows: r(2) ? (r(2) ? 0.15 : -0.1) : 0,
    blush: r(3) === 0,
    glasses: r(5) === 0 ? '#1b1f3a' : null,
    print: r(2) ? pick(['#ffffff', '#ffd21f', '#1b1f3a']) : null,
    backpack: r(4) === 0 ? pick(SHIRT) : null,
    height: 0.92 + r(13) / 100,
    r,
  }
}
// Shirt print / backpack shared by normals and the disguised anomalies.
function everyday(P, o) {
  if (o.print) {
    P.torso.box(o.print, 0, 1.42, 0.215, 0.44, 0.12, 0.02, { hull: false })
    P.torso.box(o.print, 0, 1.3, 0.215, 0.24, 0.06, 0.02, { hull: false })
  }
  if (o.backpack) {
    P.torso.box(o.backpack, 0, 1.3, -0.32, 0.6, 0.62, 0.24)
    P.torso.box('#1b1f3a', 0, 1.2, -0.45, 0.4, 0.2, 0.04, { hull: false })
  }
}
export function normalCustomer(seed) {
  const o = randomLook(seed)
  const g = buildRig({ ...o, face: normalFace, decorate: everyday })
  g.scale.setScalar(o.height)
  return g
}

// --- Red "here" arrow sprite (the tutorial pointer over the anomaly and the button) -----------
export function arrowSprite(size = 0.5) {
  const c = makeCanvas(128, 128)
  const ctx = c.getContext('2d')
  ctx.beginPath()
  ctx.moveTo(40, 10)
  ctx.lineTo(88, 10)
  ctx.lineTo(88, 62)
  ctx.lineTo(116, 62)
  ctx.lineTo(64, 120)
  ctx.lineTo(12, 62)
  ctx.lineTo(40, 62)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 14
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.fillStyle = '#ff2b2b'
  ctx.fill()
  ctx.lineWidth = 5
  ctx.strokeStyle = '#7a0a0a'
  ctx.stroke()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }))
  s.scale.set(size, size, 1)
  s.renderOrder = 9
  return s
}

// --- Wanted-poster portraits (2D, front view) -------------------------------------------------
// Draws a blocky figure in a w x h frame. o: colours plus scale, headDy, neck, face(ctx, hx, hy, hs).
function figure(ctx, w, h, o) {
  const k = (o.scale ?? 1) * h / 170
  const cx = w / 2
  const foot = h + (o.scale > 1.2 ? 40 : -4)
  const rect = (col, x, y, ww, hh) => {
    ctx.fillStyle = col
    ctx.fillRect(x, y, ww, hh)
    if (o.outline) {
      ctx.lineWidth = 3
      ctx.strokeStyle = o.outline
      ctx.strokeRect(x, y, ww, hh)
    }
  }
  const legH = 60 * k
  const bodyH = 52 * k
  const bodyW = 56 * k
  const headS = 40 * k
  const by = foot - legH - bodyH
  rect(o.pants, cx - bodyW / 2 + 2, foot - legH, bodyW / 2 - 3, legH)
  rect(o.pants, cx + 1, foot - legH, bodyW / 2 - 3, legH)
  rect(o.shirt, cx - bodyW / 2, by, bodyW, bodyH)
  const armL = (o.armLen ?? 1) * 50 * k
  rect(o.shirt, cx - bodyW / 2 - 22 * k, by, 20 * k, 22 * k)
  rect(o.shirt, cx + bodyW / 2 + 2 * k, by, 20 * k, 22 * k)
  rect(o.skin, cx - bodyW / 2 - 21 * k, by + 22 * k, 18 * k, armL - 22 * k)
  rect(o.skin, cx + bodyW / 2 + 3 * k, by + 22 * k, 18 * k, armL - 22 * k)
  const neck = (o.neck ?? 0) * k
  if (neck) rect(o.skin, cx - 7 * k, by - neck, 14 * k, neck)
  const hy = by - neck - headS - (o.headDy ?? 0) * k
  rect(o.headColor ?? o.skin, cx - headS / 2, hy, headS, headS)
  if (o.hair) rect(o.hair, cx - headS / 2 - 1, hy - 3 * k, headS + 2, 10 * k)
  o.face?.(ctx, cx, hy + headS / 2, headS, k)
  o.extra?.(ctx, { cx, by, hy, headS, k, bodyW, bodyH, foot })
}
const eyes = (ctx, cx, cy, s, col = '#1b1f3a', ew = 0.13, eh = 0.2) => {
  ctx.fillStyle = col
  for (const sx of [-1, 1]) ctx.fillRect(cx + sx * s * 0.22 - (s * ew) / 2, cy - s * 0.12, s * ew, s * eh)
}
const glowDot = (ctx, x, y, r, col) => {
  ctx.save()
  ctx.shadowColor = col
  ctx.shadowBlur = r * 3
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// --- The anomalies --------------------------------------------------------------------------
const lerp = (a, b, k) => a + (b - a) * k
const damp = (a, b, rate, dt) => a + (b - a) * Math.min(1, rate * dt)

export const ANOMALIES = {
  // The Shadow: a pitch-black silhouette with a gold rim and glowing white eyes. It sways, its
  // fingers drag and its eyes flicker. (The first anomaly of every run: the HUD points at it.)
  shadow: {
    name: 'The Shadow',
    short: 'Pitch black. Glowing eyes.',
    lines: ['...', 'One... cone...', 'I... am... hungry...', 'Ice... cream...'],
    build() {
      const ink = '#07070b'
      const g = buildRig({
        skin: ink, shirt: ink, pants: ink, shoes: ink, sole: ink, hair: ink, hairStyle: 'bald',
        outline: { color: '#f1d36a', pad: 0.06 },
        decorate(P) {
          // Long, thin fingers and a ragged hem.
          for (const A of [P.armL, P.armR]) for (let i = 0; i < 3; i++) A.box(ink, -0.1 + i * 0.1, -0.98, 0.05, 0.06, 0.3, 0.06, { rx: 0.1 })
          for (let i = 0; i < 5; i++) P.torso.box(ink, -0.32 + i * 0.16, 0.88 - (i % 2) * 0.06, 0.02, 0.14, 0.16, 0.44)
          // Lumpy head.
          P.head.box(ink, -0.12, HEAD_Y + 0.3, -0.02, 0.26, 0.12, 0.4)
          P.head.box(ink, 0.15, HEAD_Y + 0.27, 0.05, 0.2, 0.1, 0.3)
        },
      })
      const ud = g.userData
      ud.eyes = [-1, 1].map((sx) => glowBox(ud.head, '#ffffff', sx * 0.13, HEAD_Y + 0.06, 0.29, 0.14, 0.14, 0.02, 3))
      ud.pupils = [-1, 1].map((sx) => glowBox(ud.head, '#ff2b2b', sx * 0.13, HEAD_Y + 0.06, 0.302, 0.05, 0.05, 0.01, 3))
      for (const p of ud.pupils) p.visible = false
      ud.pose.swing = 0.5
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const st = ud.st
      const k = s.waiting ? 1 : 0.3
      ud.head.rotation.z = Math.sin(t * 0.9 + c.bob) * 0.22 * k
      ud.head.rotation.x = Math.sin(t * 0.6) * 0.08 * k
      g.scale.y = lerp(1, 1.12, s.frac)
      // Arms hang forward, reaching for the window as it waits.
      ud.pose.armLx = ud.pose.armRx = -0.35 * s.frac - 0.1
      // Flickering eyes; the pupils turn red near the end.
      st.blink = (st.blink ?? 2) - dt
      const off = st.blink < 0.12
      if (st.blink < 0) st.blink = 1.5 + Math.random() * 3
      ud.eyes.forEach((e, i) => {
        e.visible = !off
        e.scale.y = 0.14 * (0.85 + Math.sin(t * 14 + i) * 0.15)
      })
      ud.pupils.forEach((p) => (p.visible = !off && s.frac > 0.55))
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#07070b', shirt: '#07070b', pants: '#07070b', outline: '#f1d36a',
        face: (ctx, cx, cy, s) => {
          for (const sx of [-1, 1]) glowDot(ctx, cx + sx * s * 0.24, cy - s * 0.06, s * 0.12, '#ffffff')
        },
      })
    },
  },

  // The Drifter: pale, sunken eyes; its head is not attached and drifts higher and higher,
  // trailing cyan wisps.
  drifter: {
    name: 'The Drifter',
    short: 'Its head floats off.',
    lines: ['I am... floating... fine.', 'One cone. For my head.', 'Do not look up.', 'Hello... from up here.'],
    build(seed) {
      const o = randomLook(seed)
      const g = buildRig({
        ...o, skin: '#cfe3e6', shirt: '#3fc6c2', hairStyle: 'flat', hair: '#3a4a52', neck: false,
        face(H) {
          const y = HEAD_Y
          for (const sx of [-1, 1]) {
            H.box('#7b8f99', sx * 0.12, y + 0.02, 0.285, 0.16, 0.16, 0.02, { hull: false }) // sunken
            H.box('#1b1f3a', sx * 0.12, y - 0.12, 0.29, 0.06, 0.03, 0.02, { hull: false })
          }
          H.box('#1b1f3a', 0, y - 0.16, 0.285, 0.12, 0.05, 0.02, { hull: false })
        },
        decorate(P) {
          P.torso.box('#1b2a30', 0, 1.72, 0, 0.24, 0.04, 0.24, { hull: false }) // the stump
        },
      })
      const ud = g.userData
      for (const sx of [-1, 1]) glowBox(ud.head, '#7ff6ff', sx * 0.12, HEAD_Y + 0.03, 0.296, 0.05, 0.05, 0.01, 2.6)
      ud.wisps = []
      for (let i = 0; i < 6; i++) {
        const w = glowBox(g, '#7ff6ff', 0, 1.8, 0, 0.06, 0.06, 0.06, 2)
        ud.wisps.push(w)
      }
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const lift = s.waiting ? 0.45 + s.frac * 0.6 + Math.sin(t * 1.7 + c.bob) * 0.3 : 0.12 + Math.sin(t * 3) * 0.04
      ud.st.lift = damp(ud.st.lift ?? 0, lift, 3, dt)
      ud.head.position.y = 1.7 + ud.st.lift
      ud.head.rotation.y = s.waiting ? Math.sin(t * 0.7) * 0.5 : 0
      ud.head.rotation.z = Math.sin(t * 1.3 + c.bob) * 0.15
      ud.wisps.forEach((w, i) => {
        const a = t * 2.2 + (i * Math.PI * 2) / ud.wisps.length
        const y = 1.72 + ((t * 0.5 + i / ud.wisps.length) % 1) * ud.st.lift
        w.position.set(Math.cos(a) * 0.22, y, Math.sin(a) * 0.22)
        w.scale.setScalar(0.03 + 0.04 * Math.abs(Math.sin(a * 1.3)))
      })
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#cfe3e6', shirt: '#3fc6c2', pants: '#2b3550', hair: '#3a4a52', headDy: 24,
        face: (ctx, cx, cy, s) => {
          eyes(ctx, cx, cy, s, '#7b8f99', 0.22, 0.24)
          for (const sx of [-1, 1]) glowDot(ctx, cx + sx * s * 0.22, cy - s * 0.02, s * 0.05, '#7ff6ff')
        },
        extra: (ctx, f) => {
          for (let i = 0; i < 5; i++) glowDot(ctx, f.cx + Math.sin(i * 2.1) * 12 * f.k, f.by - 6 - i * 5 * f.k, 2.5, '#7ff6ff')
        },
      })
    },
  },

  // The Giant: overalls, huge hands, tiny eyes. Big from the start and grows the longer it
  // waits; its steps thump.
  giant: {
    name: 'The Giant',
    short: 'Gets bigger the longer it waits.',
    lines: ['ONE. CONE.', 'SMALL SHOP.', 'ME HUNGRY.', 'Hello tiny.'],
    build(seed) {
      const o = randomLook(seed)
      const g = buildRig({
        ...o, skin: '#d9a970', shirt: '#f2efe6', pants: '#3f9a3a', shoes: '#5a3d1f', hair: '#5a3d1f', hairStyle: 'flat',
        face(H) {
          const y = HEAD_Y
          H.box('#5a3d1f', 0, y + 0.13, 0.285, 0.44, 0.07, 0.03, { hull: false }) // one big brow
          for (const sx of [-1, 1]) H.box('#1b1f3a', sx * 0.11, y + 0.04, 0.285, 0.05, 0.05, 0.02, { hull: false })
          H.box('#c08550', 0, y - 0.02, 0.31, 0.12, 0.12, 0.06) // nose
          H.box('#1b1f3a', 0, y - 0.15, 0.285, 0.26, 0.05, 0.02, { hull: false })
          H.box('#ffffff', 0.06, y - 0.12, 0.29, 0.05, 0.05, 0.02, { hull: false }) // tooth
        },
        decorate(P) {
          // Overall bib + straps + buttons, oversized hands.
          P.torso.box('#3f9a3a', 0, 1.25, 0.215, 0.56, 0.5, 0.02)
          for (const sx of [-1, 1]) {
            P.torso.box('#3f9a3a', sx * 0.22, 1.56, 0.215, 0.1, 0.22, 0.02, { hull: false })
            P.torso.box('#ffd21f', sx * 0.22, 1.47, 0.23, 0.06, 0.06, 0.02, { hull: false })
          }
          P.torso.box('#2f7a2c', 0, 1.2, 0.23, 0.24, 0.16, 0.02, { hull: false }) // pocket
          for (const A of [P.armL, P.armR]) A.box('#d9a970', 0, -0.84, 0.02, 0.46, 0.3, 0.46)
        },
      })
      g.userData.base = 1.15
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      c.grow = ud.base * (1 + 0.75 * s.frac)
      g.scale.setScalar(damp(g.scale.x, c.grow, 2, dt))
      ud.pose.swing = 0.7
      // Thump on every step while walking; a low rumble as it grows at the window.
      if (s.walking) {
        const ph = Math.floor((t * 9) / Math.PI)
        if (ph !== ud.st.ph) {
          ud.st.ph = ph
          s.sfx.stomp?.(s.g * 0.8)
        }
      }
      ud.torso.scale.x = 1 + Math.sin(t * 2) * 0.02 // heavy breathing
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#d9a970', shirt: '#3f9a3a', pants: '#3f9a3a', hair: '#5a3d1f', scale: 1.5,
        face: (ctx, cx, cy, s) => {
          ctx.fillStyle = '#5a3d1f'
          ctx.fillRect(cx - s * 0.4, cy - s * 0.24, s * 0.8, s * 0.1)
          eyes(ctx, cx, cy, s, '#1b1f3a', 0.08, 0.08)
          ctx.fillRect(cx - s * 0.25, cy + s * 0.2, s * 0.5, s * 0.08)
        },
      })
    },
  },

  // The Smiler: looks normal from the street, but at the window its grin keeps widening past
  // its face, full of teeth, and its wide eyes never blink.
  smiler: {
    name: 'The Smiler',
    short: 'Its grin never stops growing.',
    subtle: true,
    lines: ['Hi! :)', 'I love ice cream :)', 'Smile with me!', 'So happy to be here.'],
    build(seed) {
      const o = randomLook(seed)
      const g = buildRig({
        ...o,
        face(H) {
          const y = HEAD_Y
          for (const sx of [-1, 1]) {
            H.box('#ffffff', sx * 0.12, y + 0.06, 0.285, 0.15, 0.15, 0.02, { hull: false })
            H.box('#1b1f3a', sx * 0.12, y + 0.16, 0.285, 0.15, 0.03, 0.02, { hull: false, rz: sx * -0.3 })
          }
        },
        decorate: everyday,
      })
      const ud = g.userData
      ud.pupils = [-1, 1].map((sx) => plainBox(ud.head, '#1b1f3a', sx * 0.12, HEAD_Y + 0.06, 0.3, 0.035, 0.035, 0.01))
      // The mouth: a black slot with a row of teeth top and bottom, scaled as one.
      const m = new Group()
      m.position.set(0, HEAD_Y - 0.13, 0.292)
      plainBox(m, '#3a0d14', 0, 0, 0, 1, 1, 0.01)
      for (let i = 0; i < 8; i++) {
        plainBox(m, '#ffffff', -0.42 + i * 0.12, 0.33, 0.006, 0.09, 0.3, 0.01)
        plainBox(m, '#ffffff', -0.42 + i * 0.12, -0.33, 0.006, 0.09, 0.3, 0.01)
      }
      ud.head.add(m)
      ud.mouth = m
      m.scale.set(0.2, 0.05, 1)
      g.scale.setScalar(o.height)
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const k = s.waiting ? Math.min(1, 0.35 + s.frac * 1.2) : 0
      ud.mouth.scale.x = damp(ud.mouth.scale.x, lerp(0.2, 0.7, k), 2, dt)
      ud.mouth.scale.y = damp(ud.mouth.scale.y, lerp(0.05, 0.2, k), 2, dt)
      // Tiny pupils that tremble.
      ud.pupils.forEach((p, i) => {
        p.position.x = (i ? 0.12 : -0.12) + (s.waiting ? Math.sin(t * 31 + i) * 0.012 : 0)
        p.position.y = HEAD_Y + 0.06 + (s.waiting ? Math.cos(t * 27) * 0.01 : 0)
      })
      ud.head.rotation.z = s.waiting ? Math.sin(t * 0.5) * 0.18 * k : 0
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#ffd17a', shirt: '#ff5fa8', pants: '#2b3550', hair: '#2a1d12',
        face: (ctx, cx, cy, s) => {
          eyes(ctx, cx, cy, s, '#ffffff', 0.24, 0.24)
          ctx.fillStyle = '#1b1f3a'
          for (const sx of [-1, 1]) ctx.fillRect(cx + sx * s * 0.22 - 1.5, cy - s * 0.02, 3, 3)
          ctx.fillStyle = '#3a0d14'
          ctx.fillRect(cx - s * 0.62, cy + s * 0.14, s * 1.24, s * 0.26)
          ctx.fillStyle = '#ffffff'
          for (let i = 0; i < 9; i++) {
            ctx.fillRect(cx - s * 0.58 + i * s * 0.135, cy + s * 0.14, s * 0.09, s * 0.08)
            ctx.fillRect(cx - s * 0.58 + i * s * 0.135, cy + s * 0.32, s * 0.09, s * 0.08)
          }
        },
      })
    },
  },

  // The Turner: a normal-looking customer whose head turns all the way round in sharp,
  // creaking jerks; there is a second face, red-eyed, on the back.
  turner: {
    name: 'The Turner',
    short: 'Its head turns all the way round.',
    subtle: true,
    lines: ['I see everything.', 'Behind you.', 'Nice shop.', 'Look at me.'],
    build(seed) {
      const o = randomLook(seed)
      const g = buildRig({
        ...o, hairStyle: o.hairStyle === 'long' || o.hairStyle === 'bun' ? 'flat' : o.hairStyle,
        face: normalFace,
        decorate(P) {
          everyday(P, o)
          P.head.box('#1b1f3a', 0, HEAD_Y - 0.13, -0.29, 0.22, 0.06, 0.02, { hull: false }) // back mouth
        },
      })
      const ud = g.userData
      ud.backEyes = [-1, 1].map((sx) => glowBox(ud.head, '#ff2b2b', sx * 0.12, HEAD_Y + 0.03, -0.292, 0.08, 0.1, 0.01, 2.6))
      g.scale.setScalar(o.height)
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const st = ud.st
      st.goal ??= 0
      if (s.waiting) {
        st.next = (st.next ?? 1.5) - dt * (1 + s.frac * 1.5)
        if (st.next <= 0) {
          st.next = 0.8 + Math.random() * 1.4
          st.goal += (Math.PI / 2) * (Math.random() < 0.8 ? 1 : 2)
          s.sfx.crack?.(s.g)
        }
      } else if (s.walking) st.goal = Math.round(st.goal / (Math.PI * 2)) * Math.PI * 2
      ud.head.rotation.y = damp(ud.head.rotation.y, st.goal, 14, dt)
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#e8b07a', shirt: '#2f7fe8', pants: '#3a3f4c', headColor: '#2a1d12',
        face: (ctx, cx, cy, s) => {
          for (const sx of [-1, 1]) glowDot(ctx, cx + sx * s * 0.22, cy, s * 0.08, '#ff2b2b')
          ctx.fillStyle = '#1b1f3a'
          ctx.fillRect(cx - s * 0.2, cy + s * 0.22, s * 0.4, s * 0.08)
        },
        extra: (ctx, f) => {
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.arc(f.cx, f.hy + f.headS / 2, f.headS * 0.85, -2.6, -0.4)
          ctx.stroke()
          ctx.fillStyle = '#ffffff'
          const ax = f.cx + Math.cos(-0.4) * f.headS * 0.85
          const ay = f.hy + f.headS / 2 + Math.sin(-0.4) * f.headS * 0.85
          ctx.beginPath()
          ctx.moveTo(ax + 7, ay - 2)
          ctx.lineTo(ax - 3, ay - 8)
          ctx.lineTo(ax - 1, ay + 6)
          ctx.fill()
        },
      })
    },
  },

  // The Stretcher: a pale figure in a suit. At the window its neck stretches up and up and
  // its arms sag down to the ground.
  stretcher: {
    name: 'The Stretcher',
    short: 'Its neck keeps getting longer.',
    subtle: true,
    lines: ['Good evening.', 'Lovely night for a cone.', 'Just one, thank you.', 'I can see over the roof.'],
    build(seed) {
      const o = randomLook(seed)
      const skin = '#e6d6c0'
      const g = buildRig({
        ...o, skin, shirt: '#2b2f3a', pants: '#2b2f3a', shoes: '#111216', sole: '#111216', hair: '#111216', hairStyle: 'flat', collar: '#ffffff', neck: false,
        face(H) {
          const y = HEAD_Y
          for (const sx of [-1, 1]) H.box('#1b1f3a', sx * 0.12, y + 0.04, 0.285, 0.1, 0.05, 0.02, { hull: false })
          H.box('#1b1f3a', 0, y - 0.13, 0.285, 0.16, 0.03, 0.02, { hull: false })
        },
        decorate(P) {
          P.torso.box('#ffffff', 0, 1.5, 0.215, 0.2, 0.36, 0.02, { hull: false }) // shirt front
          P.torso.box('#c0392b', 0, 1.46, 0.225, 0.07, 0.3, 0.02, { hull: false }) // tie
        },
      })
      const ud = g.userData
      ud.neck = plainBox(g, skin, 0, 1.72, 0, 0.22, 0.04, 0.22)
      g.scale.setScalar(1.04)
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const n = s.waiting ? 0.08 + s.frac * 1.6 + Math.sin(t * 1.1) * 0.05 : 0.06
      ud.st.n = damp(ud.st.n ?? 0.06, n, 1.5, dt)
      const len = ud.st.n
      const sway = Math.sin(t * 0.8 + c.bob) * 0.06 * len
      ud.head.position.set(sway, 1.7 + len, 0)
      ud.neck.position.set(sway / 2, 1.7 + len / 2, 0)
      ud.neck.scale.y = len + 0.04
      ud.neck.rotation.z = -Math.atan2(sway, len) * 0.9
      ud.head.rotation.z = -sway * 0.5
      const arms = s.waiting ? 1 + s.frac * 0.75 : 1
      ud.armL.scale.y = ud.armR.scale.y = damp(ud.armL.scale.y, arms, 1.5, dt)
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#e6d6c0', shirt: '#2b2f3a', pants: '#2b2f3a', hair: '#111216', neck: 44, scale: 0.9, armLen: 1.6,
        face: (ctx, cx, cy, s) => eyes(ctx, cx, cy, s, '#1b1f3a', 0.18, 0.09),
      })
    },
  },

  // The Glitch: an ordinary-looking customer with a "missing texture" patch somewhere. It
  // stutters: limbs jump out of place, cyan / magenta copies flash beside it, it skips sideways.
  glitch: {
    name: 'The Glitch',
    short: 'Flickers and skips around.',
    subtle: true,
    lines: ['One c-c-cone please.', 'Hi! Hi! Hi!', 'ERROR: hungry', 'Two co--nes.'],
    build(seed) {
      const o = randomLook(seed)
      const where = o.r(3)
      const checker = (A, x, y, z, w, h) => {
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) A.box((i + j) % 2 ? '#ff00ff' : '#000000', x + (i - 0.5) * (w / 2), y + (j - 0.5) * (h / 2), z, w / 2, h / 2, 0.02, { hull: false })
      }
      const g = buildRig({
        ...o,
        face: normalFace,
        decorate(P) {
          everyday(P, o)
          if (where === 0) checker(P.torso, 0.18, 1.2, 0.215, 0.28, 0.28)
          else if (where === 1) checker(P.head, -0.1, HEAD_Y + 0.12, 0.29, 0.22, 0.22)
          else checker(P.legL, 0, -0.35, 0.185, 0.3, 0.3)
        },
      })
      const ud = g.userData
      ud.ghosts = []
      for (const col of ['#00ffff', '#ff00ff']) {
        const gh = new Group()
        for (const p of [ud.torso, ud.head]) {
          const m = new Mesh(p.userData.mesh.geometry, ghostMat(col))
          m.position.copy(p.position)
          gh.add(m)
        }
        gh.visible = false
        g.add(gh)
        ud.ghosts.push(gh)
      }
      g.scale.setScalar(o.height)
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const st = ud.st
      st.next = (st.next ?? 1) - dt
      st.on = Math.max(0, (st.on ?? 0) - dt)
      const rate = s.waiting ? 0.25 + s.frac * 0.75 : 0.12
      if (st.next <= 0) {
        st.next = (0.3 + Math.random() * 1.4) / (rate * 3)
        st.on = 0.08 + Math.random() * 0.14 * (1 + s.frac)
        st.dx = (Math.random() - 0.5) * 0.4
        st.hy = Math.random() < 0.5 ? (Math.random() - 0.5) * 1.2 : 0
        st.arm = (Math.random() - 0.5) * 2
        s.sfx.glitch?.(s.g)
      }
      const on = st.on > 0
      ud.ghosts.forEach((gh, i) => {
        gh.visible = on
        gh.position.set((i ? 1 : -1) * 0.1, 0, 0)
      })
      ud.head.position.x = on ? st.dx * 0.5 : 0
      ud.head.rotation.y = on ? st.hy : 0
      ud.armL.rotation.z = on ? st.arm : ud.pose.armLz
      ud.torso.position.x = on ? st.dx * 0.3 : 0
      ud.legR.position.x = 0.2 + (on ? -st.dx * 0.2 : 0)
    },
    portrait(ctx, w, h) {
      const o = { skin: '#ffd17a', shirt: '#ffcd1c', pants: '#1d3f8f', hair: '#5a3d1f', face: (ctx, cx, cy, s) => eyes(ctx, cx, cy, s) }
      ctx.save()
      ctx.globalAlpha = 0.5
      ctx.translate(-8, 0)
      figure(ctx, w, h, { ...o, skin: '#00ffff', shirt: '#00ffff', pants: '#00ffff', hair: '#00ffff' })
      ctx.translate(16, 0)
      figure(ctx, w, h, { ...o, skin: '#ff00ff', shirt: '#ff00ff', pants: '#ff00ff', hair: '#ff00ff' })
      ctx.restore()
      figure(ctx, w, h, {
        ...o,
        extra: (ctx, f) => {
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
            ctx.fillStyle = (i + j) % 2 ? '#ff00ff' : '#000000'
            ctx.fillRect(f.cx + 4 + i * 8 * f.k, f.by + 10 * f.k + j * 8 * f.k, 8 * f.k, 8 * f.k)
          }
        },
      })
    },
  },

  // The Watcher: a hooded customer with far too many eyes. They blink out of step and dart
  // around; more open up on its hands and chest the longer it waits.
  watcher: {
    name: 'The Watcher',
    short: 'Far too many eyes.',
    lines: ['I see you.', 'We see you.', 'One cone. Each.', 'Watching... waiting...'],
    build(seed) {
      const o = randomLook(seed)
      const hood = '#5b3a8a'
      const g = buildRig({
        ...o, shirt: hood, hair: hood, hairStyle: 'long', skin: '#e8c7a8',
        decorate(P) {
          P.torso.box('#4a2f73', 0, 1.15, 0.215, 0.5, 0.22, 0.02, { hull: false }) // hoodie pocket
          for (const sx of [-1, 1]) P.torso.box('#ffffff', sx * 0.08, 1.55, 0.22, 0.03, 0.18, 0.02, { hull: false }) // strings
          P.head.box(hood, 0, HEAD_Y + 0.33, 0.05, 0.66, 0.1, 0.66) // hood rim
        },
      })
      const ud = g.userData
      const eye = (parent, x, y, z, sz, hidden = false) => {
        const e = new Group()
        e.position.set(x, y, z)
        plainBox(e, '#ffffff', 0, 0, 0, sz, sz, 0.02)
        const p = plainBox(e, '#1b1f3a', 0, 0, 0.012, sz * 0.45, sz * 0.45, 0.01)
        parent.add(e)
        e.userData = { pupil: p, sz, t: Math.random() * 4, hidden }
        if (hidden) e.scale.setScalar(0.001)
        return e
      }
      const y = HEAD_Y
      const face = [[-0.13, 0.08, 0.13], [0.13, 0.08, 0.13], [0, 0.17, 0.09], [-0.18, -0.08, 0.08], [0.17, -0.07, 0.1], [0, -0.02, 0.07], [-0.05, -0.17, 0.06], [0.08, -0.16, 0.07]]
      ud.eyes = face.map(([x, yy, sz]) => eye(ud.head, x, y + yy, 0.292, sz))
      for (const A of [ud.armL, ud.armR]) ud.eyes.push(eye(A, 0, -0.78, 0.172, 0.1, true), eye(A, 0, -0.5, 0.162, 0.08, true))
      ud.eyes.push(eye(ud.torso, -0.2, 1.45, 0.222, 0.12, true), eye(ud.torso, 0.22, 1.3, 0.222, 0.09, true), eye(ud.torso, 0, 1.6, 0.222, 0.07, true))
      g.scale.setScalar(o.height)
      return g
    },
    tick(c, g, dt, t, s) {
      const ud = g.userData
      const st = ud.st
      st.look = (st.look ?? 0) - dt
      if (st.look <= 0) {
        st.look = 0.4 + Math.random() * 1.2
        st.lx = (Math.random() - 0.5) * 0.5
        st.ly = (Math.random() - 0.5) * 0.5
      }
      ud.eyes.forEach((e, i) => {
        const u = e.userData
        u.t -= dt
        if (u.t < 0) u.t = 1.5 + Math.random() * 3.5
        const open = u.hidden ? (s.waiting ? Math.min(1, Math.max(0, s.frac * 2.2 - (i % 5) * 0.25)) : 0) : 1
        const blink = u.t < 0.12 ? 0.1 : 1
        e.scale.set(Math.max(0.001, open), Math.max(0.001, open * blink), 1)
        u.pupil.position.x = damp(u.pupil.position.x, (st.lx ?? 0) * u.sz, 10, dt)
        u.pupil.position.y = damp(u.pupil.position.y, (st.ly ?? 0) * u.sz, 10, dt)
      })
      ud.head.rotation.z = s.waiting ? Math.sin(t * 0.7) * 0.12 : 0
    },
    portrait(ctx, w, h) {
      figure(ctx, w, h, {
        skin: '#e8c7a8', shirt: '#5b3a8a', pants: '#2b3550', hair: '#5b3a8a',
        face: (ctx, cx, cy, s) => {
          const pts = [[-0.24, -0.12, 0.2], [0.24, -0.12, 0.2], [0, -0.3, 0.14], [-0.3, 0.14, 0.14], [0.28, 0.14, 0.16], [0, 0.04, 0.12], [-0.08, 0.3, 0.1], [0.14, 0.3, 0.11]]
          for (const [x, y, r] of pts) {
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(cx + x * s - (r * s) / 2, cy + y * s - (r * s) / 2, r * s, r * s)
            ctx.fillStyle = '#1b1f3a'
            ctx.fillRect(cx + x * s - (r * s) / 5, cy + y * s - (r * s) / 5, (r * s) / 2.5, (r * s) / 2.5)
          }
        },
      })
    },
  },
}
export const ANOMALY_IDS = Object.keys(ANOMALIES)
