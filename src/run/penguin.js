// The Penguin Helper: hired on its pad (run money), it waddles into the Vault Freezer,
// scoops ice from the pile, carries it out and tosses it onto the Ice Conveyor (or takes
// it to the ICE DROP while the belt isn't built). After a while on the job it gets
// sleepy: it sits down at the belt, snores, turns red and a "!" pin pops up over it. The
// player has to stand next to it and press E / tap "Wake up" a few times to get it back
// to work (the taps slowly wear off if you stop).
//
// Draw calls: the still parts of the model are one vertex-coloured mesh; the flippers,
// feet and eyes are separate meshes so they can move (7 in all), plus a few sprites.
import { CanvasTexture, Color, Group, Mesh, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RUN } from '../config.js'
import { sfx } from '../audio.js'
import { makeCanvas, outlined, roundRect } from '../lobby/paint.js'
import { fontReady } from '../propkit.js'
import { colouredMesh } from './bakeTown.js'
import { OX, OZ } from './kit.js'
import { PLAZA_TOP, buildPenguin, iceMaterial } from './freezer.js'
import { DROP } from './shop.js'

const S = 0.78 // model scale (about the player's height with the chef hat)
const FREEZER_Z = -22.3 // inside the freezer the floor is 4 cm higher
// Town-coordinate route. The belt runs along z = -14.4 from x = -16.6 toward the shop,
// so the way to the ICE DROP goes round its loading end (VIA).
const P = {
  pile: [-4.6, -30.4],
  doorIn: [-5, -24.6],
  doorOut: [-7, -20.4],
  belt: [-18.2, -16.9], // on the loading plate, facing the belt
  via: [-14.6, -12],
  drop: [DROP.x + 2.6, DROP.z - 1.8],
}
// Each extra penguin (index i) gets its own spot at the pile, on the plate and at the
// drop, so a crew doesn't stand inside each other.
function spots(i) {
  const a = [-2.2, -1.3, -1.75, -0.85, -2.55, -0.5][i % 6] // round the front of the pile
  const pile = [Math.cos(a) * 10.6, -38 - Math.sin(a) * 8.4]
  const belt = [P.belt[0] - (i % 3) * 1.25, P.belt[1] - Math.floor(i / 3) * 1.2]
  const drop = [P.drop[0] + (i % 3) * 0.9, P.drop[1] - Math.floor(i / 3) * 0.9]
  const lane = ((i % 3) - 1) * 0.8 // side-by-side through the door
  const doorIn = [P.doorIn[0] + lane, P.doorIn[1]]
  const doorOut = [P.doorOut[0] + lane, P.doorOut[1]]
  const via = [P.via[0] + lane * 0.5, P.via[1] + lane * 0.5]
  return {
    pile,
    belt,
    fromPad: [doorOut, doorIn, pile],
    pileFromBelt: [doorOut, doorIn, pile],
    pileFromDrop: [via, doorOut, doorIn, pile],
    toBelt: [doorIn, doorOut, belt],
    toDrop: [doorIn, doorOut, via, drop],
  }
}
const RED = new Color('#ff2a3a')

// "!" pin: a red disc with a white "!" on a stem ending in a dot (as in the reference).
function paintPin() {
  const w = 160
  const h = 320
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  const draw = () => {
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(w / 2 - 11, 120, 22, 160)
    ctx.fillStyle = '#e0202f'
    ctx.fillRect(w / 2 - 7, 120, 14, 160)
    ctx.beginPath()
    ctx.arc(w / 2, 290, 18, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(w / 2, 290, 12, 0, Math.PI * 2)
    ctx.fillStyle = '#e0202f'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(w / 2, 76, 70, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(w / 2, 76, 62, 0, Math.PI * 2)
    const g = ctx.createLinearGradient(0, 14, 0, 140)
    g.addColorStop(0, '#ff5a64')
    g.addColorStop(1, '#c8121f')
    ctx.fillStyle = g
    ctx.fill()
    outlined(ctx, '!', w / 2, 80, 104, { stroke: '#7a0a14', width: 12, weight: 700 })
  }
  draw()
  return { c, draw }
}

function paintZ() {
  const c = makeCanvas(96, 96)
  const ctx = c.getContext('2d')
  const draw = () => {
    ctx.clearRect(0, 0, 96, 96)
    outlined(ctx, 'Z', 48, 50, 72, { fill: '#dff3ff', stroke: '#1d4c8f', width: 10 })
  }
  draw()
  return { c, draw }
}

// "Wake up" progress pips over the penguin while you tap it.
function paintPips() {
  const c = makeCanvas(256, 64)
  const ctx = c.getContext('2d')
  let n = 0
  let of = 5
  const draw = () => {
    ctx.clearRect(0, 0, 256, 64)
    roundRect(ctx, 4, 8, 248, 48, 24)
    ctx.fillStyle = 'rgba(18,37,77,0.85)'
    ctx.fill()
    const gap = 232 / of
    for (let i = 0; i < of; i++) {
      roundRect(ctx, 14 + i * gap, 18, gap - 8, 28, 10)
      ctx.fillStyle = i < n ? '#ffd21f' : 'rgba(255,255,255,0.22)'
      ctx.fill()
    }
  }
  draw()
  return {
    c,
    set(k, total) {
      n = k
      of = total
      draw()
    },
  }
}

function spriteOf(painter, w, h, opts = {}) {
  const t = new CanvasTexture(painter.c)
  t.colorSpace = SRGBColorSpace
  if (painter.draw) {
    fontReady.then(() => {
      painter.draw()
      t.needsUpdate = true
    })
  }
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, ...opts }))
  s.scale.set(w, h, 1)
  s.renderOrder = 6
  s.userData.tex = t
  return s
}

// The model, split so its limbs can move. Returns { root, body, flips, feet, eyes, mats }.
function buildModel() {
  const src = buildPenguin(S)
  const srcBody = src.userData.body
  src.updateMatrixWorld(true)
  const root = new Group()
  const body = new Group()
  root.add(body)
  const mats = []
  const own = (m) => {
    const c = m.clone()
    c.userData.base = c.color.clone()
    mats.push(c)
    return c
  }
  const take = (name) => {
    const o = srcBody.getObjectByName(name)
    srcBody.remove(o)
    o.material = own(o.material)
    o.castShadow = true
    return o
  }
  const flips = []
  for (const name of ['flipL', 'flipR']) {
    const o = take(name)
    const sx = name === 'flipL' ? -1 : 1
    // Pivot at the shoulder, so the flipper swings from its top.
    const pivot = new Group()
    pivot.position.set(o.position.x - sx * 0.06 * S, o.position.y + 0.38 * S, o.position.z)
    pivot.rotation.z = o.rotation.z
    o.position.set(sx * 0.06 * S, -0.38 * S, 0)
    o.rotation.set(0, 0, 0)
    pivot.add(o)
    pivot.userData.sx = sx
    body.add(pivot)
    flips.push(pivot)
  }
  const feet = ['footL', 'footR'].map((n) => {
    const o = take(n)
    o.userData.base = o.position.clone()
    root.add(o) // feet stay on the ground while the body bobs
    return o
  })
  const eyes = ['eyeL', 'eyeR'].map((n) => {
    const o = take(n)
    o.userData.sy = o.scale.y
    body.add(o)
    return o
  })
  const rest = colouredMesh(srcBody)
  rest.material.userData.base = rest.material.color.clone()
  mats.push(rest.material)
  body.add(rest)
  return { root, body, flips, feet, eyes, mats }
}

// stats() -> { speed (m/s), cubes, naps (bool) }: read every frame, so upgrades and coffee
// apply at once.
export function createPenguinHelper(scene, { conveyor, takeIce, onDrop, playerPos, stats, index = 0 }) {
  const spec = RUN.helpers.penguin
  const R = spots(index)
  const m = buildModel()
  const { root, body, flips, feet, eyes, mats } = m
  root.visible = false
  scene.add(root)

  // Ice it carries: a small stack against its chest.
  const cubeGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.14)
  const stack = []
  for (let i = 0; i < 10; i++) {
    const c = new Mesh(cubeGeo, iceMaterial())
    c.scale.setScalar(0.42)
    c.position.set((i % 2 ? 0.2 : -0.2) * S, (1.0 + Math.floor(i / 2) * 0.42) * S, 0.85 * S)
    c.rotation.y = i * 0.5
    c.castShadow = true
    c.visible = false
    body.add(c)
    stack.push(c)
  }

  // Sleep / wake markers.
  const pin = spriteOf(paintPin(), 1.1, 2.2)
  pin.center.set(0.5, 0)
  pin.visible = false
  root.add(pin)
  const zs = [0, 1, 2].map(() => {
    const z = spriteOf(paintZ(), 0.6, 0.6)
    z.visible = false
    root.add(z)
    return z
  })
  const pips = paintPips()
  const pipSprite = spriteOf(pips, 1.6, 0.4, { depthTest: false })
  pipSprite.visible = false
  root.add(pipSprite)

  // --- State ---
  let state = 'hidden' // hidden | arrive | walk | grab | load | idle | sleep | wake
  let path = []
  let then = null // what to do when the path ends
  let stateT = 0
  let carry = 0
  let workT = 0 // s worked since the last nap
  let napAt = 0
  let phase = 0 // walk cycle
  let heading = 0
  let shake = 0
  let taps = 0
  let lastTap = -1e9
  let snoreAt = 0
  let stepSide = false
  let viaDrop = false
  let time = 0
  const pos = new Vector3() // town coordinates (x, -, z)
  const world = new Vector3()

  const rollNap = () => (napAt = spec.napAfter[0] + Math.random() * (spec.napAfter[1] - spec.napAfter[0]))
  const groundY = () => PLAZA_TOP + (pos.z < FREEZER_Z ? 0.04 : 0)
  // Loudness for sounds by distance to the player (0 when far away).
  const near = () => {
    const p = playerPos()
    return Math.max(0, 1 - Math.hypot(p.x - root.position.x, p.z - root.position.z) / 34)
  }

  function setTint(k) {
    for (const mt of mats) {
      mt.color.lerpColors(mt.userData.base, RED, k * 0.8)
      mt.emissive.copy(RED)
      mt.emissiveIntensity = k * 0.45
    }
  }

  function go(points, next) {
    path = points.map(([x, z]) => [x, z])
    then = next
    state = 'walk'
  }
  function toPile() {
    go(viaDrop ? R.pileFromDrop : R.pileFromBelt, startGrab)
  }
  function startGrab() {
    state = 'grab'
    stateT = 0
    carry = 0
    face(0, -38)
  }
  function face(x, z) {
    heading = Math.atan2(x - pos.x, z - pos.z)
  }
  function startLoad() {
    state = 'load'
    stateT = 0
    if (!viaDrop) face(R.belt[0], -14.4)
    else face(DROP.x, DROP.z)
  }
  function sleep() {
    state = 'sleep'
    stateT = 0
    taps = 0
    snoreAt = 1.2
    pin.visible = true
    sfx.yawn(Math.max(0.35, near()))
    onSleep?.()
  }
  let onSleep = null
  function wake() {
    state = 'wake'
    stateT = 0
    workT = 0
    rollNap()
    pin.visible = false
    pipSprite.visible = false
    for (const z of zs) z.visible = false
    sfx.penguinHappy()
  }

  function deliverNow() {
    if (carry <= 0) return
    root.updateMatrixWorld()
    stack[0].getWorldPosition(world)
    if (!viaDrop && conveyor.owned) conveyor.load(carry, world.x, world.y, world.z)
    else onDrop(carry, world.x, world.y + 1.6, world.z)
    sfx.toss(Math.max(0.25, near()))
    carry = 0
  }

  // --- Animation helpers ---
  function pose({ bob = 0, roll = 0, pitch = 0, sink = 0, flipX = 0, flipOut = 0.35, eyesOpen = 1, breathe = 0 }) {
    body.position.y = bob - sink
    body.rotation.set(pitch, 0, roll + (shake > 0 ? Math.sin(time * 60) * 0.12 * shake : 0))
    const b = 1 + breathe
    body.scale.set(b, 1 + breathe * 0.4, b)
    for (const f of flips) {
      f.rotation.x = flipX
      f.rotation.z = f.userData.sx * flipOut
    }
    for (const e of eyes) e.scale.y = e.userData.sy * Math.max(0.12, eyesOpen)
  }
  function feetStill() {
    for (const f of feet) f.position.copy(f.userData.base)
  }

  function step(dt) {
    switch (state) {
      case 'arrive': {
        stateT += dt
        const k = Math.min(1, stateT / 0.7)
        pose({ bob: Math.sin(k * Math.PI) * 1.2, flipOut: 0.35 + Math.sin(k * Math.PI) * 1.2 })
        root.scale.setScalar(Math.min(1, 0.3 + k * 0.9))
        if (k >= 1) {
          root.scale.setScalar(1)
          // From the pad, head into the freezer.
          go(R.fromPad, startGrab)
        }
        break
      }
      case 'walk': {
        const [tx, tz] = path[0]
        const dx = tx - pos.x
        const dz = tz - pos.z
        const d = Math.hypot(dx, dz)
        const sp = stats().speed * dt
        if (d <= sp) {
          pos.x = tx
          pos.z = tz
          path.shift()
          if (!path.length) {
            feetStill()
            then?.()
            break
          }
        } else {
          pos.x += (dx / d) * sp
          pos.z += (dz / d) * sp
          heading = Math.atan2(dx, dz)
        }
        phase += dt * stats().speed * 3.1
        const s = Math.sin(phase)
        pose({
          bob: Math.abs(s) * 0.1,
          roll: s * 0.16,
          pitch: carry ? -0.05 : 0.08,
          flipX: carry ? -1.25 : Math.sin(phase) * 0.25,
          flipOut: carry ? 0.15 : 0.55 + Math.abs(s) * 0.25,
        })
        feet[0].position.set(feet[0].userData.base.x, feet[0].userData.base.y + Math.max(0, s) * 0.12, feet[0].userData.base.z + s * 0.18)
        feet[1].position.set(feet[1].userData.base.x, feet[1].userData.base.y + Math.max(0, -s) * 0.12, feet[1].userData.base.z - s * 0.18)
        // A soft pat on each footfall.
        const side = s > 0
        if (side !== stepSide) {
          stepSide = side
          const g = near()
          if (g > 0.05) sfx.waddle(g)
        }
        break
      }
      case 'grab': {
        stateT += dt
        // Scoop: lean in, flippers reach, a cube pops into the stack every 0.3 s.
        const reach = Math.sin(stateT * 10) * 0.5
        pose({ pitch: 0.45, flipX: -1.1 + reach, flipOut: 0.2 })
        const want = Math.min(stats().cubes, Math.floor(stateT / 0.22))
        if (want > carry) {
          const got = takeIce(1)
          if (got) {
            carry++
            sfx.plop(carry)
          } else if (carry === 0) {
            state = 'idle' // the vault is empty: wait here
            stateT = 0
            break
          } else stateT = 99 // leave with what we have
        }
        if (carry >= stats().cubes || stateT > 4) {
          viaDrop = !conveyor.owned
          go(viaDrop ? R.toDrop : R.toBelt, startLoad)
        }
        break
      }
      case 'load': {
        stateT += dt
        // Wind up, toss, then stand back.
        const k = stateT / 0.9
        const up = k < 0.4 ? -1.25 - k * 2.5 : -2.2 + (k - 0.4) * 3
        pose({ pitch: k < 0.4 ? -0.12 : 0.25, flipX: up, flipOut: 0.2 })
        if (k >= 0.4 && carry) deliverNow()
        if (k >= 1) {
          if (workT >= napAt && stats().naps) sleep()
          else toPile()
        }
        break
      }
      case 'idle': {
        stateT += dt
        pose({ roll: Math.sin(time * 1.5) * 0.05, flipOut: 0.35 + Math.sin(time * 3) * 0.1 })
        heading += Math.sin(time * 0.7) * dt * 0.5
        if (stateT > 2) startGrab() // check the pile again
        break
      }
      case 'sleep': {
        stateT += dt
        const k = Math.min(1, stateT / 0.8) // sit down
        pose({
          sink: 0.28 * k,
          pitch: -0.16 * k,
          roll: Math.sin(time * 0.9) * 0.06 * k,
          flipX: 0,
          flipOut: 0.35 - 0.2 * k,
          eyesOpen: 1 - k,
          breathe: Math.sin(time * 2.4) * 0.035 * k,
        })
        // Snores while the player can hear it.
        snoreAt -= dt
        if (snoreAt <= 0) {
          snoreAt = 2.6
          const g = near()
          if (g > 0.05) sfx.snore(g)
        }
        // Taps wear off after a moment without one.
        if (taps > 0 && time - lastTap > 1.6) {
          taps = Math.max(0, taps - dt * 1.5)
          pips.set(Math.floor(taps), spec.wakeTaps)
          pipSprite.userData.tex.needsUpdate = true
          if (taps <= 0) pipSprite.visible = false
        }
        break
      }
      case 'wake': {
        stateT += dt
        const k = Math.min(1, stateT / 0.8)
        // Jumps up with a happy flap and a spin.
        pose({ bob: Math.sin(k * Math.PI) * 1.0, flipOut: 0.4 + Math.sin(k * Math.PI * 4) * 0.8, eyesOpen: 1 })
        heading += dt * 9 * (1 - k)
        if (k >= 1) toPile()
        break
      }
    }
  }

  function syncMarkers() {
    // Red flush while asleep (pulsing), fading out when it wakes.
    if (state === 'sleep') setTint(0.65 + Math.sin(time * 4) * 0.2)
    else if (state === 'wake') setTint(Math.max(0, 0.6 * (1 - stateT / 0.5)))
    else setTint(0)
    if (state === 'sleep') {
      const pop = Math.max(0, 1 - (time - lastTap) * 4)
      pin.position.set(0, 3.0 + Math.sin(time * 3) * 0.12, 0)
      pin.scale.set(1.1 * (1 + pop * 0.25), 2.2 * (1 + pop * 0.25), 1)
      pipSprite.position.set(0, 2.75, 0)
      zs.forEach((z, i) => {
        const f = (time * 0.45 + i / 3) % 1
        z.visible = stateT > 0.8
        z.position.set(0.45 + f * 0.55, 2.0 + f * 1.3, 0.2)
        const s = 0.3 + f * 0.45
        z.scale.set(s, s, 1)
        z.material.opacity = Math.min(1, f * 4) * (1 - f)
      })
    }
  }

  let remote = false // co-op guest: moved by the host's snapshots
  return {
    snapshot: () => (state === 'hidden' ? null : [state, Math.round(pos.x * 100) / 100, Math.round(pos.z * 100) / 100, Math.round(heading * 100) / 100, carry, Math.floor(taps)]),
    apply(s) {
      if (!s) {
        if (state !== 'hidden') this.reset()
        return
      }
      const [next, x, z, h, k, n] = s
      if (state === 'hidden') {
        root.visible = true
        root.scale.setScalar(1)
      }
      if (next !== state) stateT = 0
      state = next
      pos.set(x, 0, z)
      heading = h
      carry = k
      taps = n
    },
    setRemote(on) {
      if (remote && !on && state !== 'hidden' && state !== 'sleep') toPile() // taking over: start a fresh round
      remote = on
    },
    // Spawns the penguin on its pad (town coordinates).
    hire(x, z) {
      pos.set(x, 0, z)
      heading = Math.PI
      state = 'arrive'
      stateT = 0
      carry = 0
      workT = 0
      rollNap()
      root.visible = true
      root.scale.setScalar(0.3)
      sfx.penguinHappy()
    },
    reset() {
      state = 'hidden'
      root.visible = false
      pin.visible = false
      pipSprite.visible = false
      for (const z of zs) z.visible = false
      for (const c of stack) c.visible = false
      carry = 0
      setTint(0)
    },
    onSleep(fn) {
      onSleep = fn
    },
    get hired() {
      return state !== 'hidden'
    },
    get asleep() {
      return state === 'sleep'
    },
    get taps() {
      return Math.floor(taps)
    },
    // Town-coordinate distance check for the wake prompt.
    distanceTo(lx, lz) {
      return Math.hypot(lx - pos.x, lz - pos.z)
    },
    // World position over its head (quest arrow target).
    get markerTarget() {
      return [OX + pos.x, groundY() + 6.1, OZ + pos.z]
    },
    // Coffee: wakes it straight away.
    wakeNow() {
      if (state === 'sleep') wake()
    },
    // One wake-up tap; returns true when that tap woke it.
    poke() {
      if (state !== 'sleep') return false
      taps = Math.floor(taps) + 1
      lastTap = time
      shake = 1
      pipSprite.visible = true
      pips.set(taps, spec.wakeTaps)
      pipSprite.userData.tex.needsUpdate = true
      if (taps >= spec.wakeTaps) {
        wake()
        return true
      }
      sfx.poke(taps / spec.wakeTaps)
      return false
    },
    update(dt, t, working) {
      time = t
      if (state === 'hidden') return
      if (remote) {
        stateT += dt
        body.position.y = state === 'walk' ? Math.abs(Math.sin(t * 9 + index)) * 0.15 : 0
      }
      if (working && !remote && stats().naps && state !== 'sleep' && state !== 'wake' && state !== 'arrive') workT += dt
      shake = Math.max(0, shake - dt * 4)
      if (!remote && (working || state === 'sleep' || state === 'wake')) step(dt)
      // Turn smoothly toward the heading.
      let dh = heading - root.rotation.y
      dh = Math.atan2(Math.sin(dh), Math.cos(dh))
      root.rotation.y += dh * Math.min(1, dt * 10)
      root.position.set(OX + pos.x, groundY(), OZ + pos.z)
      stack.forEach((c, i) => (c.visible = i < carry))
      syncMarkers()
    },
  }
}
