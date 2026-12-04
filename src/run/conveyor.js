// The Ice Conveyor: a waist-high belt from beside the Vault Freezer through the Scoop
// Shop's ICE BELT hatch, then a short inside belt that drops the ice through onto a floor
// grate. It has to be bought (run money, on the round pad by the loading plate); until
// then a see-through blue ghost shows where it will stand. Once built, players stand on
// the yellow-edged loading plate and press E / tap "Put on belt": the ice they carry hops
// onto the belt, rides it (scrolling chevrons) into the shop and tumbles onto the grate,
// where it waits to be picked up and carried to the blender. Once the Auto-Blender is
// bought (line.js) the inside belt hands the ice to it instead (handoff), holding it at
// the end while the machine is full.
// Built on the first run and kept in the scene; each run starts with it unbuilt.
//
// Draw calls: each segment's frame is merged per material (bake), each belt top is one
// plane whose texture scrolls, the cubes riding / lying on the floor are two
// InstancedMeshes. Colliders are created once and only enabled while built.
import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3, Euler } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RUN } from '../config.js'
import { RAPIER, addFixed } from '../physics.js'
import { bake } from '../bake.js'
import { makeCanvas } from '../lobby/paint.js'
import { mulberry32 } from '../textures.js'
import { GEO, OX, OZ, decalMat, mat, tex } from './kit.js'
import { paintPadDecal } from './paint.js'
import { PLAZA_TOP, billboard, iceMaterial, money } from './freezer.js'

// Town coordinates. The outside belt runs along -X at z = BELT.z, from x0 (loading end, by
// the freezer) to x1 (the shop's front wall at x = -34).
export const BELT = {
  x0: -16.6,
  x1: -33.96,
  z: -14.4,
  top: PLAZA_TOP + 1.0, // belt surface
  width: 1.6,
  plate: { x: -19, z: -18, w: 4.6, d: 3.6 }, // loading plate (freezer side of the belt)
  // Inside: from the inner wall face to the drop end over the floor grate.
  inX0: -34.62,
  inX1: -37.4,
  pile: { x: -38.4, z: -12.5, r: 1.3 }, // where dropped ice lands (pick it up here)
}
BELT.length = BELT.x0 - BELT.x1
// Where a player can buy / load: the plate plus a margin, up to the belt's edge.
export function inLoadZone(lx, lz) {
  const p = BELT.plate
  return lx > p.x - p.w / 2 - 1 && lx < p.x + p.w / 2 + 1.6 && lz > p.z - p.d / 2 - 1 && lz < BELT.z - 0.9
}

// Belt surface: dark rubber with a seam and a yellow chevron pointing toward -U (the way
// it moves). Repeats every belt-width along the belt.
function paintBelt(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#232637'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = '#1b1d2b'
  ctx.fillRect(0, 0, size * 0.03, size)
  ctx.fillStyle = 'rgba(255,255,255,0.04)'
  for (let i = 0; i < 6; i++) ctx.fillRect(0, size * (0.1 + i * 0.16), size, 2)
  ctx.lineJoin = 'miter'
  ctx.lineCap = 'butt'
  ctx.strokeStyle = '#ffd21f'
  ctx.lineWidth = size * 0.15
  ctx.beginPath()
  ctx.moveTo(size * 0.68, size * 0.16)
  ctx.lineTo(size * 0.34, size * 0.5)
  ctx.lineTo(size * 0.68, size * 0.84)
  ctx.stroke()
  return c
}

// Loading plate: dark diamond-tread steel with a yellow hazard border.
function paintPlate(w = 460, h = 360) {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffd21f'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#c99a00'
  ctx.fillRect(0, 0, w, 6)
  ctx.fillRect(0, h - 6, w, 6)
  ctx.fillRect(0, 0, 6, h)
  ctx.fillRect(w - 6, 0, 6, h)
  const b = 30
  ctx.fillStyle = '#2b2f3f'
  ctx.fillRect(b, b, w - b * 2, h - b * 2)
  ctx.save()
  ctx.beginPath()
  ctx.rect(b, b, w - b * 2, h - b * 2)
  ctx.clip()
  const step = 22
  for (let y = 0, row = 0; y < h + step; y += step, row++) {
    for (let x = row % 2 ? step / 2 : 0; x < w + step; x += step) {
      const k = (Math.floor(x / step) + row) % 2 ? 0.6 : -0.6
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(k)
      ctx.fillStyle = '#41475c'
      ctx.fillRect(-7, -2.5, 14, 5)
      ctx.fillStyle = '#1e2130'
      ctx.fillRect(-7, 1.5, 14, 1.5)
      ctx.restore()
    }
  }
  ctx.restore()
  return c
}

const MAX_CUBES = 48
const HOP = 0.28 // s for a cube to hop from your hands onto the belt

const MAX_FLOOR = 30 // cubes drawn on the grate (the count can be higher)

// One belt segment in its own space: it runs from local x = 0 to x = -L along the top
// (y = 0), width w. Legs only when `legs` (their foot height below the top). Returns
// { group, tex } with the frame baked.
export function segment(L, w, { legs = 0, startCap = true, endRoller = false } = {}) {
  const parts = new Group()
  const add = (geo, m, x, y, z, sx, sy, sz, rx = 0, rz = 0) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    o.scale.set(sx, sy, sz)
    o.rotation.set(rx, 0, rz)
    parts.add(o)
    return o
  }
  const steel = mat('#c7d0de', { roughness: 0.35, metalness: 0.55 })
  const navy = mat('#33405c', { roughness: 0.55, metalness: 0.2 })
  const dark = mat('#1a1d29', { roughness: 0.8 })
  const collar = mat('#e4e9f2', { roughness: 0.4, metalness: 0.3 })
  const bolt = mat('#59627a', { roughness: 0.4, metalness: 0.6 })
  const hw = w / 2
  const cx = -L / 2
  add(GEO.box, dark, cx, -0.1, 0, L, 0.2, w)
  for (const s of [-1, 1]) {
    const rz = s * (hw + 0.07)
    add(GEO.box, steel, cx, -0.02, rz, L, 0.34, 0.14)
    add(GEO.cyl8, steel, cx, 0.15, rz, 0.085, L, 0.085, 0, Math.PI / 2)
    if (startCap) add(GEO.cyl, steel, 0, -0.02, rz, 0.07, 0.34, 0.07)
    for (let x = -0.6; x > -L + 0.3; x -= 1.3) add(GEO.box, bolt, x, -0.04, rz + s * 0.075, 0.07, 0.07, 0.03)
  }
  if (startCap) add(GEO.cyl, steel, 0.02, -0.1, 0, 0.12, w + 0.1, 0.12, Math.PI / 2)
  if (endRoller) add(GEO.cyl, steel, -L - 0.02, -0.1, 0, 0.12, w + 0.1, 0.12, Math.PI / 2)
  if (legs > 0) {
    const n = Math.max(1, Math.round(L / 3.2))
    const legH = legs - 0.2
    for (let i = 0; i <= n; i++) {
      const x = -0.5 - ((L - 1.0) * i) / n
      for (const s of [-1, 1]) {
        const z = s * (hw - 0.12)
        add(GEO.box, navy, x, -0.2 - legH / 2, z, 0.16, legH, 0.16)
        add(GEO.box, collar, x, -0.32, z, 0.24, 0.16, 0.24)
        add(GEO.box, dark, x, -legs + 0.03, z, 0.38, 0.06, 0.38)
      }
      add(GEO.box, navy, x, -legs + legH * 0.4, 0, 0.1, 0.1, w - 0.24)
    }
  }
  const frame = bake(parts, true)
  frame.traverse((o) => o.isMesh && (o.receiveShadow = true))
  const t = tex(paintBelt())
  t.repeat.set(L / w, 1)
  const belt = new Mesh(new PlaneGeometry(L, w), new MeshStandardMaterial({ map: t, roughness: 0.75 }))
  belt.rotation.x = -Math.PI / 2
  belt.position.set(cx, 0.002, 0)
  belt.receiveShadow = true
  const group = new Group()
  group.add(frame, belt)
  return { group, tex: t }
}

// A path of straight pieces through world points; at(u) -> point u metres along it.
function makePath(points) {
  const segs = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const len = a.distanceTo(b)
    segs.push({ a, b, len, from: total })
    total += len
  }
  return {
    length: total,
    at(u, out) {
      for (const s of segs) {
        if (u <= s.from + s.len || s === segs[segs.length - 1]) return out.lerpVectors(s.a, s.b, Math.max(0, Math.min(1, (u - s.from) / s.len)))
      }
      return out
    },
  }
}

// A purchase pad: white ring + decal disc + billboard. Returns { group, bb }.
export function buyPad(scene, x, z, y0, kind, title, price, colors, r = 2.3) {
  const group = new Group()
  const ring = new Mesh(GEO.cyl, mat('#ffffff', { roughness: 0.4 }))
  ring.scale.set(r, 0.16, r)
  ring.position.set(OX + x, y0 + 0.06, OZ + z)
  ring.receiveShadow = true
  const disc = new Mesh(new PlaneGeometry(r * 1.87, r * 1.87), decalMat({ map: tex(paintPadDecal(kind, { disc: colors.disc })), transparent: true }))
  disc.rotation.x = -Math.PI / 2
  disc.position.set(OX + x, y0 + 0.16, OZ + z)
  group.add(ring, disc)
  scene.add(group)
  const bb = billboard(title, price, colors)
  bb.position.set(OX + x, y0 + 4.2, OZ + z)
  scene.add(bb)
  return { group, bb }
}

export function buildConveyor(scene, updates, fx) {
  const B = BELT
  const L = B.length
  const cx = (B.x0 + B.x1) / 2
  const top = B.top
  const hw = B.width / 2
  const FLOOR = PLAZA_TOP + 0.04

  // --- Outside belt -------------------------------------------------------------------------
  const out = segment(L, B.width, { legs: top - PLAZA_TOP })
  out.group.position.set(OX + B.x0, top, OZ + B.z)
  // --- Inside belt (from the hatch to the drop end over the grate) ---
  const inL = B.inX0 - B.inX1
  const inside = segment(inL, B.width, { legs: top - FLOOR, startCap: false, endRoller: true })
  inside.group.position.set(OX + B.inX0, top, OZ + B.z)
  const built = new Group()
  built.add(out.group, inside.group)
  built.visible = false
  scene.add(built)

  // Loading plate (shown once built).
  const plateMat = decalMat({ map: tex(paintPlate()), roughness: 0.6, metalness: 0.2 })
  const plate = new Mesh(new PlaneGeometry(B.plate.w, B.plate.d), plateMat)
  plate.rotation.x = -Math.PI / 2
  plate.position.set(OX + B.plate.x, PLAZA_TOP + 0.03, OZ + B.plate.z)
  plate.receiveShadow = true
  plate.visible = false
  scene.add(plate)

  // --- Before purchase: pulsing ghosts + buy pads ---------------------------------------------
  const ghostMat = new MeshBasicMaterial({ color: '#6fd0ff', transparent: true, opacity: 0.22, depthWrite: false })
  const ghost = new Mesh(GEO.box, ghostMat)
  ghost.scale.set(L, top + 0.15 - PLAZA_TOP, B.width + 0.3)
  ghost.position.set(OX + cx, (top + 0.15 + PLAZA_TOP) / 2, OZ + B.z)
  scene.add(ghost)
  const pad = buyPad(scene, B.plate.x, B.plate.z, PLAZA_TOP, 'belt', 'Ice Conveyor', money(RUN.conveyor.price), { top: '#ffe766', bottom: '#ffb800', rim: '#a86a00', disc: '#ffb321' })

  // Colliders (solid once built; you walk round the outside belt or jump it).
  const collider = addFixed(RAPIER.ColliderDesc.cuboid(L / 2, (top + 0.2 - PLAZA_TOP) / 2, hw + 0.16), { x: OX + cx, y: (top + 0.2 + PLAZA_TOP) / 2, z: OZ + B.z })
  const inCollider = addFixed(RAPIER.ColliderDesc.cuboid(inL / 2 + 0.1, (top + 0.2 - FLOOR) / 2, hw + 0.16), { x: OX + (B.inX0 + B.inX1) / 2, y: (top + 0.2 + FLOOR) / 2, z: OZ + B.z })
  collider.setEnabled(false)
  inCollider.setEnabled(false)

  // --- Cubes: riding the belts, falling, and lying on the grate ------------------------------
  const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.14)
  const cubes = new InstancedMesh(geo, iceMaterial(), MAX_CUBES)
  cubes.count = 0
  cubes.castShadow = true
  cubes.frustumCulled = false
  scene.add(cubes)
  const floorCubes = new InstancedMesh(geo, iceMaterial(), MAX_FLOOR)
  floorCubes.count = 0
  floorCubes.castShadow = true
  floorCubes.frustumCulled = false
  scene.add(floorCubes)
  // Resting spots on the grate (a loose heap), precomputed.
  const rest = []
  const rand = mulberry32(404)
  const m4 = new Matrix4()
  const q = new Quaternion()
  const eul = new Euler()
  const pos = new Vector3()
  const scl = new Vector3(0.55, 0.55, 0.55)
  for (let i = 0; i < MAX_FLOOR; i++) {
    const layer = i < 14 ? 0 : i < 24 ? 1 : 2
    const k = 1 - layer * 0.3
    const p = new Vector3(OX + B.pile.x + (rand() - 0.5) * 2 * B.pile.r * k, FLOOR + 0.27 + layer * 0.42, OZ + B.pile.z + (rand() - 0.5) * 1.5 * k)
    eul.set(rand() * 0.5, rand() * 3, rand() * 0.5)
    q.setFromEuler(eul)
    rest.push(new Matrix4().compose(p, q, scl))
  }
  let floorShown = 0
  function setFloor(n) {
    const k = Math.min(MAX_FLOOR, n)
    if (k === floorShown) return
    for (let i = floorShown; i < k; i++) floorCubes.setMatrixAt(i, rest[i])
    floorShown = k
    floorCubes.count = k
    floorCubes.instanceMatrix.needsUpdate = true
  }

  // Paths: outside (loading end -> hatch), inside (inner face -> drop end [-> blender]).
  const outPath = makePath([new Vector3(OX + B.x0, top + 0.28, OZ + B.z), new Vector3(OX + B.x1, top + 0.28, OZ + B.z)])
  const inPath = makePath([new Vector3(OX + B.inX0, top + 0.28, OZ + B.z), new Vector3(OX + B.inX1, top + 0.28, OZ + B.z)])
  const items = [] // { stage 0 out / 1 in, u, hop, from, spin, fall }
  const falls = [] // { t, from, to, spin, into: 'floor' | 'blender' }
  const pending = []
  const START = 0.35
  const sp = () => RUN.conveyor.spacing

  let owned = false
  let handoff = null // (line.js) () => true if the Auto-Blender took the cube
  let popT = 1
  let hideBbAt = 0
  let time = 0
  let floor = 0
  let onFloor = null
  const tmp = new Vector3()

  function moveItems(dt) {
    // Per stage: front-most first, keep a gap behind the cube ahead.
    let aheadOut = Infinity
    let aheadIn = Infinity
    let w = 0
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      if (it.hop < 1) {
        it.hop = Math.min(1, it.hop + dt / HOP)
        outPath.at(it.u, tmp)
        pos.lerpVectors(it.from, tmp, it.hop)
        pos.y += Math.sin(it.hop * Math.PI) * 0.9
        aheadOut = it.u
      } else if (it.stage === 0) {
        const nu = Math.min(it.u + dt * RUN.conveyor.speed, aheadOut - sp(), outPath.length)
        if (nu > it.u) it.u = nu
        aheadOut = it.u
        if (it.u >= outPath.length - 0.35) {
          // Through the hatch: comes out on the inside belt (if it has room).
          if (aheadIn - sp() >= 0.2) {
            it.stage = 1
            it.u = 0.2
            aheadIn = it.u
          }
          if (it.stage === 0) {
            outPath.at(it.u, pos)
          } else inPath.at(it.u, pos)
        } else outPath.at(it.u, pos)
      } else {
        const path = inPath
        const nu = Math.min(it.u + dt * RUN.conveyor.speed, aheadIn - sp(), path.length)
        if (nu > it.u) it.u = nu
        aheadIn = it.u
        path.at(it.u, pos)
        if (it.u >= path.length - 0.05) {
          if (handoff) {
            // The Auto-Blender's hatch swallows it (or it waits here while the machine is full).
            if (handoff()) {
              aheadIn = Infinity
              continue
            }
          } else {
            // Off the end: tumble onto the grate.
            const to = rest[Math.min(floor + falls.length, MAX_FLOOR - 1)].elements
            falls.push({ t: 0, from: pos.clone(), to: new Vector3(to[12], to[13], to[14]), spin: it.spin })
            aheadIn = Infinity
            continue
          }
        }
      }
      items[w++] = it
      q.setFromAxisAngle(GEO_Y, it.spin)
      m4.compose(pos, q, scl)
      cubes.setMatrixAt(w - 1, m4)
    }
    items.length = w
    // Falling cubes (drawn after the riding ones).
    let fw = 0
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i]
      f.t = Math.min(1, f.t + dt / 0.38)
      pos.lerpVectors(f.from, f.to, f.t)
      pos.y += Math.sin(f.t * Math.PI) * 0.35 - f.t * f.t * 0.1
      if (f.t >= 1) {
        floor++
        setFloor(floor)
        fx?.burst(f.to.x, f.to.y, f.to.z, 5, { colors: ['#dff3ff', '#bfe6ff'], speed: 1.4, up: 1.6, size: 0.06, life: 0.4 })
        onFloor?.(floor)
        continue
      }
      falls[fw++] = f
      eul.set(f.t * 5, f.spin + f.t * 3, 0)
      q.setFromEuler(eul)
      m4.compose(pos, q, scl)
      if (w + fw - 1 < MAX_CUBES) cubes.setMatrixAt(w + fw - 1, m4)
    }
    falls.length = fw
    cubes.count = Math.min(MAX_CUBES, w + fw)
    cubes.instanceMatrix.needsUpdate = true
  }

  updates.push((dt, t) => {
    time = t
    if (!owned) {
      ghostMat.opacity = 0.14 + (Math.sin(t * 3) + 1) * 0.07
      return
    }
    if (hideBbAt && t >= hideBbAt) {
      pad.bb.visible = false
      hideBbAt = 0
    }
    if (popT < 1) {
      popT = Math.min(1, popT + dt / 0.55)
      const k = popT < 1 ? 1 + Math.sin(popT * Math.PI) * 0.12 - (1 - popT) * (1 - popT) : 1
      built.scale.set(1, Math.max(0.01, k), 1)
    }
    const scroll = (dt * RUN.conveyor.speed) / B.width
    out.tex.offset.x += scroll
    inside.tex.offset.x += scroll
    const tail = items[items.length - 1]
    if (pending.length && items.length < MAX_CUBES - 6 && (!tail || tail.stage === 1 || tail.u >= START + sp())) {
      items.push({ stage: 0, u: START, hop: 0, from: pending.shift(), spin: Math.random() * 0.8 - 0.4 })
    }
    moveItems(dt)
  })

  function setOwned(on, animate = false) {
    owned = on
    built.visible = on
    plate.visible = on
    ghost.visible = !on
    pad.group.visible = !on
    collider.setEnabled(on)
    inCollider.setEnabled(on)
    if (on && animate) {
      popT = 0
      built.scale.set(1, 0.01, 1)
      pad.bb.userData.set({ price: 'BUILT!', done: true })
      hideBbAt = time + 2.2
    } else {
      popT = 1
      built.scale.set(1, 1, 1)
      pad.bb.visible = !on
      if (!on) pad.bb.userData.set({ price: money(RUN.conveyor.price), done: false })
    }
  }
  setOwned(false)

  return {
    get owned() {
      return owned
    },
    reset() {
      items.length = 0
      falls.length = 0
      pending.length = 0
      cubes.count = 0
      floor = 0
      setFloor(0)
      handoff = null
      setOwned(false)
    },
    build() {
      setOwned(true, true)
    },
    // Co-op: the cubes riding the belts and lying on the grate.
    snapshot() {
      return { owned, floor, items: items.map((it) => [it.stage, Math.round(it.u * 100) / 100, Math.round(it.spin * 100) / 100]) }
    },
    apply(s) {
      if (s.owned && !owned) setOwned(true, true)
      if (floor !== s.floor) setFloor((floor = s.floor))
      falls.length = 0
      pending.length = 0
      items.length = 0
      for (const [stage, u, spin] of s.items) items.push({ stage, u, spin, hop: 1, from: null })
    },
    setHandoff(fn) {
      handoff = fn
    },
    // Puts `n` cubes on the belt, hopping from (x, y, z) (world).
    load(n, x, y, z) {
      const tail = items[items.length - 1]
      let u = Math.max(START, Math.min(4, B.x0 - (x - OX)))
      if (tail && tail.stage === 0) u = Math.min(u, tail.u - sp())
      for (let i = 0; i < n; i++) {
        const from = new Vector3(x + (Math.random() - 0.5) * 0.3, y + i * 0.15, z)
        if (u >= START && items.length < MAX_CUBES - 6) {
          items.push({ stage: 0, u, hop: 0, from, spin: Math.random() * 0.8 - 0.4 })
          u -= sp()
        } else pending.push(from)
      }
    },
    // Ice lying on the grate.
    get floor() {
      return floor
    },
    takeFloor(n) {
      const k = Math.min(n, floor)
      floor -= k
      setFloor(floor)
      return k
    },
    onFloor(fn) {
      onFloor = fn
    },
    get onBelt() {
      return items.length + pending.length + falls.length
    },
    pileTarget: [OX + B.pile.x, FLOOR + 2.4, OZ + B.pile.z],
    loadTarget: [OX + B.plate.x, 4.4, OZ + B.plate.z],
  }
}
const GEO_Y = new Vector3(0, 1, 0)
