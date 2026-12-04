// Customers at the serving window. They walk up outside the back wall, queue (one at the
// window, one behind), order 1-3 cones ("One ice cream cone, please." / "Hi! Three cones
// for me."), wait while their patience counts down, and leave happy ("Bye! Have a nice
// day!") or upset. Inside, in front of the window: a speech bubble, the patience panel
// (seconds left + bar) and the order pill ("x3 cones: $236").
//
// Some customers are anomalies (anomalies.js, the BOUNTIES board). Pressing EMERGENCY while
// one is at the window earns its bounty; reporting a normal customer is a false alarm. Only
// the first anomaly of a run (always The Shadow) is pointed out (red arrow + HUD alert); the
// rest the player has to spot. Serve one, or let its patience run out, and it reaches through
// the window, grabs the cones, empties the till and runs off laughing.
import { CanvasTexture, Group, Mesh, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three'
import { RUN } from '../config.js'
import { fontReady } from '../propkit.js'
import { makeCanvas, outlined, roundRect } from '../lobby/paint.js'
import { OX, OZ } from './kit.js'
import { coneModel } from './models.js'
import { ANOMALIES, ANOMALY_IDS, arrowSprite, disposeRig, normalCustomer } from './anomalies.js'
import { CASH } from './fx.js'
import { PLAZA_TOP } from './freezer.js'
import { SHOP, WINDOW } from './shop.js'
import { labelSprite } from './stations.js'

const WORDS = ['One', 'Two', 'Three']
const ORDER_LINES = (n) => (n === 1 ? ['One ice cream cone, please.', 'Hi! One cone for me.'] : [`Hi! ${WORDS[n - 1]} cones for me.`, `${WORDS[n - 1]} cones, please!`])

// Speech bubble sprite: white checkered rounded box with a tail, outlined text (2 lines).
function bubble() {
  const W = 512
  const H = 220
  const c = makeCanvas(W, H)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let text = ''
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    roundRect(ctx, 8, 8, W - 16, H - 60, 50)
    ctx.fillStyle = '#1b1f3a'
    ctx.fill()
    roundRect(ctx, 16, 16, W - 32, H - 76, 44)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = '#eceff4'
    for (let y = 16; y < H; y += 22) for (let x = (y / 22) % 2 ? 22 : 0; x < W; x += 44) ctx.fillRect(x, y, 22, 22)
    ctx.restore()
    ctx.beginPath()
    ctx.moveTo(W / 2 - 22, H - 56)
    ctx.lineTo(W / 2, H - 22)
    ctx.lineTo(W / 2 + 22, H - 56)
    ctx.fillStyle = '#1b1f3a'
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(W / 2 - 13, H - 62)
    ctx.lineTo(W / 2, H - 36)
    ctx.lineTo(W / 2 + 13, H - 62)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    // Two lines max.
    const words = text.split(' ')
    let a = ''
    let b = ''
    for (const w of words) {
      if (!b && (a + ' ' + w).trim().length <= 15) a = (a + ' ' + w).trim()
      else b = (b + ' ' + w).trim()
    }
    const px = 50
    if (b) {
      outlined(ctx, a, W / 2, 62, px, { fill: '#ffffff', stroke: '#1b1f3a', maxW: W - 70 })
      outlined(ctx, b, W / 2, 116, px, { fill: '#ffffff', stroke: '#1b1f3a', maxW: W - 70 })
    } else outlined(ctx, a, W / 2, 88, px, { fill: '#ffffff', stroke: '#1b1f3a', maxW: W - 70 })
    t.needsUpdate = true
  }
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  s.scale.set(1.75, 0.75, 1)
  s.renderOrder = 7
  s.userData.say = (next) => {
    if (next === text) return
    text = next
    draw()
  }
  fontReady.then(draw)
  return s
}
// Patience panel: dark rounded box, the seconds left, a green -> red bar.
function patiencePanel() {
  const W = 384
  const H = 128
  const c = makeCanvas(W, H)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  let key = ''
  const draw = (left, frac) => {
    const k = `${left}|${frac.toFixed(2)}`
    if (k === key) return
    key = k
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    roundRect(ctx, 6, 6, W - 12, H - 12, 22)
    ctx.fillStyle = '#20253f'
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#0d1022'
    ctx.stroke()
    outlined(ctx, String(left), W / 2, 40, 40, { stroke: null, fill: '#ffffff' })
    roundRect(ctx, 26, 74, W - 52, 32, 16)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    roundRect(ctx, 30, 78, W - 60, 24, 12)
    ctx.fillStyle = '#0d1022'
    ctx.fill()
    if (frac > 0) {
      roundRect(ctx, 30, 78, Math.max(24, (W - 60) * frac), 24, 12)
      ctx.fillStyle = frac > 0.5 ? '#36d24a' : frac > 0.25 ? '#ffb800' : '#ff3b3b'
      ctx.fill()
    }
    t.needsUpdate = true
  }
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  s.scale.set(1.3, 0.43, 1)
  s.renderOrder = 7
  s.userData.draw = draw
  fontReady.then(() => {
    const [l, f] = key.split('|')
    key = ''
    if (l) draw(l, +f)
  })
  return s
}

const STEAL_LINES = ['Hehehe... mine now!', 'Thanks for the free food!', 'And the cash too!', 'Yoink!']
const BREAK_LINES = ['Too slow... I will take it!', 'Hehehe... your till!', 'My turn to shop!']
const pick = (a) => a[Math.floor(Math.random() * a.length)]

export function createCustomers(scene, updates, { fx, sfx, getPlayer = null }) {
  const outX = SHOP.x0 - 1.1 // where the front customer stands (outside the window)
  const spots = [new Vector3(OX + outX, PLAZA_TOP, OZ + WINDOW.z), new Vector3(OX + outX - 0.7, PLAZA_TOP, OZ + WINDOW.z + 1.6)]
  const enter = new Vector3(OX + outX - 0.6, PLAZA_TOP, OZ + 11.5)
  const exit = new Vector3(OX + outX - 0.6, PLAZA_TOP, OZ - 19)
  const inX = OX + SHOP.x0 + 0.95 // the panels float just inside the window
  const till = new Vector3(OX + SHOP.x0 + 1.05, WINDOW.y0 + 0.45, OZ + WINDOW.z + WINDOW.w / 2 - 0.35) // the cash register
  const bub = bubble()
  bub.position.set(inX, WINDOW.y1 - 0.15, OZ + WINDOW.z)
  const pat = patiencePanel()
  pat.position.set(inX, WINDOW.y0 + 0.62, OZ + WINDOW.z)
  const order = labelSprite(0.42)
  order.position.set(inX, WINDOW.y0 + 0.22, OZ + WINDOW.z)
  for (const s of [bub, pat, order]) {
    s.visible = false
    scene.add(s)
  }
  // Tutorial pointer over the first anomaly of a run.
  const marker = arrowSprite(0.55)
  marker.visible = false
  scene.add(marker)
  // Stolen cones carried off in the anomaly's hands.
  const loot = coneModel(3)

  const queue = []
  let seed = 7
  let spawnIn = 2
  let customers = 0
  let patienceMult = 1
  let anomaliesOn = true
  let seenAnomaly = false
  let lastKind = ''
  const listeners = { angry: null }
  let remote = false // co-op guest: the queue is the host's (apply)
  let nextId = 0

  function spawn(force = null) {
    seed = (seed * 16807) % 2147483647
    customers++
    const r = (seed % 1000) / 1000
    let kind = 'normal'
    let tutorial = false
    if (force) {
      kind = force === 'tutorial' ? 'shadow' : force
      tutorial = force === 'tutorial'
    } else if (anomaliesOn && customers > 3) {
      if (!seenAnomaly && (r < RUN.shop.anomalyChance || customers >= RUN.shop.firstAnomalyBy)) {
        kind = 'shadow' // the first one of a run is always The Shadow, and the HUD points at it
        tutorial = true
      } else if (seenAnomaly && r < RUN.shop.anomalyChance) {
        const ids = ANOMALY_IDS.filter((id) => id !== lastKind)
        kind = ids[(seed >> 9) % ids.length]
      }
    }
    if (kind !== 'normal') {
      seenAnomaly = true
      lastKind = kind
    }
    const A = ANOMALIES[kind]
    const n = 1 + Math.floor((((seed >> 3) % 1000) / 1000) * (customers < 3 ? 1.6 : 3))
    const g = A ? A.build(seed % 9999) : normalCustomer(seed % 9999)
    g.position.copy(enter)
    g.rotation.y = Math.PI
    scene.add(g)
    const per = RUN.shop.coneValue + ((seed >> 5) % (RUN.shop.coneJitter + 1))
    const max = tutorial ? RUN.shop.tutorialPatience : (RUN.shop.patience + RUN.shop.patiencePer * (n - 1)) * patienceMult
    // Subtle anomalies mostly order like anyone else; you have to watch them.
    const lines = !A || (A.subtle && (seed >> 11) % 3) ? ORDER_LINES(n) : A.lines
    queue.push({ id: ++nextId, look: seed, g, A, kind, tutorial, n, given: 0, per, patience: max, max, phase: 'walk', say: lines[(seed >> 7) % lines.length], grow: 1, bob: Math.random() * 6, stealT: 0 })
  }

  // --- The steal: reach through the window, grab the cones, empty the till, run off laughing. ---
  function startSteal(c, cones, lines) {
    c.phase = 'steal'
    c.stealT = 0
    c.loot = cones
    c.grabbed = false
    c.robbed = false
    c.say = pick(lines)
    sfx.alarm(true)
    setTimeout(() => sfx.alarm(false), 1400)
  }
  const tmp = new Vector3()
  function stealStep(c, dt, t) {
    const ud = c.g.userData
    const T = (c.stealT += dt)
    const reach = Math.min(1, T / 0.4)
    if (c.phase === 'steal') {
      ud.pose.armLx = ud.pose.armRx = -1.55 * reach
      ud.armL.scale.y = ud.armR.scale.y = 1 + 0.9 * reach * (T < 1.3 ? 1 : Math.max(0, 1 - (T - 1.3) * 5))
      ud.head.rotation.x = 0.25 * reach
      ud.anim(0, t)
      c.g.position.x = spots[0].x + 0.25 * reach // leans in
    }
    if (T >= 0.45 && !c.grabbed) {
      c.grabbed = true
      if (c.loot > 0) {
        for (const [A, i] of [[ud.armL, 0], [ud.armR, 1]]) {
          if (i >= c.loot) continue
          const m = new Mesh(loot.geometry, loot.material)
          m.position.set(0, -0.95, 0.05)
          m.rotation.x = Math.PI
          A.add(m)
        }
        fx.burst(inX, WINDOW.y0 + 0.5, OZ + WINDOW.z, 18, { colors: ['#f6ecd6', '#ff7fb0', '#d99a4e'], speed: 2.2, up: 2.4, size: 0.08, life: 0.7 })
      }
      sfx.snatch()
    }
    // Bills fly from the till into its arms.
    if (T >= 0.6 && T < 1.35) {
      if (!c.robbed) {
        c.robbed = true
        sfx.steal()
      }
      c.billT = (c.billT ?? 0) - dt
      if (c.billT <= 0) {
        c.billT = 0.035
        const p = c.g.position
        tmp.set(p.x + 0.4, p.y + 1.6 * c.grow, p.z)
        const fl = 0.45
        fx.spawn(till.x, till.y, till.z, (tmp.x - till.x) / fl + (Math.random() - 0.5), (tmp.y - till.y) / fl + 4.5 * fl, (tmp.z - till.z) / fl + (Math.random() - 0.5), { color: CASH[Math.floor(Math.random() * CASH.length)], life: fl, size: 0.11, gravity: -9, drag: 0, shrink: false })
      }
    }
    if (T >= 1.45 && c.phase === 'steal') {
      c.phase = 'leave'
      c.thief = true
      c.angry = true
      ud.head.rotation.x = 0
      ud.armL.scale.y = ud.armR.scale.y = 1
      ud.pose.armLx = ud.pose.armRx = -2.7 // loot held high
      ud.pose.swing = 0.3
      sfx.laugh()
    }
  }

  const v = new Vector3()
  const pp = new Vector3()
  updates.push((dt, t) => {
    if (!active) return
    if (!remote && queue.length < 2) {
      spawnIn -= dt
      if (spawnIn <= 0) {
        spawn()
        const [a, b] = RUN.shop.customerGap
        spawnIn = a + Math.random() * (b - a)
      }
    }
    if (getPlayer) pp.copy(getPlayer())
    queue.forEach((c, i) => {
      const ud = c.g.userData
      if (c.phase === 'steal') {
        stealStep(c, dt, t)
        return
      }
      const target = c.phase === 'leave' ? exit : spots[Math.min(i, 1)]
      v.copy(target).sub(c.g.position)
      v.y = 0
      const d = v.length()
      const walking = d > 0.05
      if (walking) {
        const speed = c.thief ? 6.5 : c.phase === 'leave' && c.angry ? 3.6 : 2.6
        const step = Math.min(d, dt * speed)
        c.g.position.addScaledVector(v.normalize(), step)
        c.g.rotation.y = Math.atan2(v.x, v.z)
        c.g.position.y = PLAZA_TOP + Math.abs(Math.sin(t * 9 + c.bob)) * (c.thief ? 0.2 : 0.08)
        if (c.thief) {
          c.trail = (c.trail ?? 0) - dt
          if (c.trail <= 0) {
            c.trail = 0.1
            const p = c.g.position
            fx.spawn(p.x, p.y + 2.2 * c.grow, p.z, (Math.random() - 0.5) * 1.5, 1.5, (Math.random() - 0.5) * 1.5, { color: CASH[Math.floor(Math.random() * CASH.length)], life: 0.9, size: 0.09, gravity: -6 })
          }
        }
      } else {
        c.g.position.y = PLAZA_TOP
        c.g.rotation.y += (Math.PI / 2 - c.g.rotation.y) * Math.min(1, dt * 6) // face the window (+X)
        if (c.phase === 'walk' && i === 0) {
          c.phase = 'wait'
          if (c.tutorial) sfx.anomaly()
          else sfx.happy()
        }
      }
      ud.anim(walking ? 1 : 0, t + c.bob)
      // Anomaly behaviours.
      if (c.A && !c.thief) {
        const waiting = c.phase === 'wait' && i === 0
        const g = getPlayer ? Math.max(0, 1 - c.g.position.distanceTo(pp) / 16) : 0.5
        c.A.tick(c, c.g, dt, t, { walking, waiting, frac: waiting ? 1 - c.patience / c.max : 0, g, sfx, fx })
      }
      if (c.phase === 'wait' && i === 0) {
        c.patience -= dt
        if (c.patience <= 0 && !remote) {
          c.angry = true
          if (c.A) {
            startSteal(c, 0, BREAK_LINES) // it was never reported: it robs the till
            sfx.sad()
          } else {
            c.phase = 'leave'
            c.say = 'Too slow! Bye.'
            sfx.sad()
          }
          listeners.angry?.(c)
        }
      }
    })
    // Off the end of the street: gone.
    for (let i = queue.length - 1; i >= 0; i--) {
      const c = queue[i]
      if (c.phase === 'leave' && c.g.position.distanceTo(exit) < 0.3) remove(i)
    }
    // Tutorial arrow over the first anomaly.
    const tc = queue.find((c) => c.tutorial && (c.phase === 'walk' || c.phase === 'wait'))
    marker.visible = !!tc
    if (tc) {
      const p = tc.g.position
      marker.position.set(p.x, p.y + 2.75 * tc.g.scale.y + Math.sin(t * 5) * 0.12, p.z)
    }
    // Panels for whoever is at the window.
    const c = front()
    const show = !!c
    bub.visible = pat.visible = order.visible = show
    const q0 = queue[0]
    const leaving = q0 && (q0.phase === 'steal' || (q0.phase === 'leave' && q0.g.position.distanceTo(spots[0]) < 2.5))
    if (leaving) {
      bub.visible = true
      bub.userData.say(q0.say)
    }
    if (!show) return
    bub.userData.say(c.say)
    bub.position.y = WINDOW.y1 - 0.15 + Math.sin(t * 2.2) * 0.03
    pat.userData.draw(Math.ceil(c.patience), c.patience / c.max)
    const left = c.n - c.given
    order.userData.set(`x${left} cone${left > 1 ? 's' : ''}: $${left * c.per}`)
  })

  function remove(i) {
    const c = queue[i]
    scene.remove(c.g)
    disposeRig(c.g)
    queue.splice(i, 1)
  }
  function front() {
    const c = queue[0]
    return c && c.phase === 'wait' ? c : null
  }
  let active = false
  // Dev: __anomalies.spawn('smiler' | 'tutorial' | 'normal'), __anomalies.queue.
  function clear() {
    while (queue.length) remove(0)
    spawnIn = 2
    customers = 0
    seenAnomaly = false
    lastKind = ''
    marker.visible = false
  }
  // Co-op. A customer is rebuilt from its seed; positions then walk on their own.
  function snapshot() {
    return {
      seed,
      count: customers,
      seen: seenAnomaly,
      list: queue.map((c) => ({ id: c.id, look: c.look, kind: c.kind, tutorial: c.tutorial, n: c.n, given: c.given, per: c.per, patience: c.patience, max: c.max, phase: c.phase, say: c.say, angry: !!c.angry, loot: c.loot || 0, x: c.g.position.x, z: c.g.position.z })),
    }
  }
  function build(d) {
    const A = ANOMALIES[d.kind]
    const g = A ? A.build(d.look % 9999) : normalCustomer(d.look % 9999)
    g.position.set(d.x, PLAZA_TOP, d.z)
    g.rotation.y = Math.PI
    scene.add(g)
    return { id: d.id, look: d.look, g, A, kind: d.kind, grow: 1, bob: Math.random() * 6, stealT: 0, phase: 'walk' }
  }
  function apply(s) {
    seed = s.seed
    customers = s.count
    seenAnomaly = s.seen
    const have = new Map(queue.map((c) => [c.id, c]))
    const next = s.list.map((d) => {
      const c = have.get(d.id) ?? build(d)
      have.delete(d.id)
      Object.assign(c, { tutorial: d.tutorial, n: d.n, given: d.given, per: d.per, patience: d.patience, max: d.max, angry: d.angry })
      if (d.phase === 'steal' && c.phase !== 'steal' && !c.thief) startSteal(c, d.loot, STEAL_LINES)
      else if (d.phase === 'leave' && c.phase !== 'leave') c.phase = 'leave'
      if (c.phase !== 'steal') c.say = d.say
      nextId = Math.max(nextId, d.id)
      return c
    })
    for (const c of have.values()) {
      scene.remove(c.g)
      disposeRig(c.g)
    }
    queue.splice(0, queue.length, ...next)
  }
  const api = {
    front,
    snapshot,
    apply,
    setRemote(on) {
      remote = on
    },
    setActive(on) {
      active = on
      if (!on) bub.visible = pat.visible = order.visible = marker.visible = false
    },
    reset() {
      clear()
    },
    setPatienceMult(m) {
      patienceMult = m
    },
    setAnomalies(on) {
      anomaliesOn = on
    },
    // The HUD alert for the tutorial anomaly at the window: { name, left, frac } or null.
    alert() {
      const c = front()
      return c && c.tutorial ? { name: c.A.name, left: Math.ceil(c.patience), frac: c.patience / c.max } : null
    },
    // Hands over up to `cones` cones; returns { given, done, customer }. An anomaly grabs
    // them without paying and robs the till on its way out.
    give(cones) {
      const c = front()
      if (!c) return null
      const k = Math.min(cones, c.n - c.given)
      if (c.A) {
        c.given += k
        startSteal(c, k, STEAL_LINES)
        return { given: k, done: true, customer: c }
      }
      c.given += k
      const done = c.given >= c.n
      if (done) {
        c.phase = 'leave'
        c.say = 'Bye! Have a nice day!'
        sfx.happy()
        c.g.position.y += 0.4 // a little hop
      } else c.say = 'Yum! More please!'
      return { given: k, done, customer: c }
    },
    // EMERGENCY pressed: the front customer (an anomaly vanishes in a poof; a normal one
    // leaves upset). Returns the customer reported, or null.
    report() {
      const c = queue[0]
      if (!c || c.phase === 'leave' || c.phase === 'steal') return null
      if (c.A) {
        const p = c.g.position
        const h = 1.4 * c.g.scale.y
        fx.burst(p.x, p.y + h, p.z, 46, { colors: ['#9b45e0', '#3fc6c2', '#1b1f3a', '#ffffff'], speed: 3, up: 3, size: 0.12, life: 0.9 })
        fx.burst(p.x, p.y + h * 1.4, p.z, 20, { colors: ['#ffd21f', '#ffffff'], speed: 1.6, up: 4, size: 0.07, life: 1.1, gravity: -2 })
        sfx.poof()
        remove(0)
      } else {
        c.phase = 'leave'
        c.angry = true
        c.say = 'Hey! I just wanted ice cream!'
      }
      return c
    },
    onAngry(fn) {
      listeners.angry = fn
    },
    target: () => [inX + 0.5, WINDOW.y1 + 0.6, OZ + WINDOW.z],
    group: new Group(),
  }
  // Dev: __anomalies.spawn('smiler' | 'tutorial' | 'normal'), .queue, .api.give(2), .api.report().
  if (import.meta.env.DEV) window.__anomalies = { queue, spawn, clear, api }
  return api
}
