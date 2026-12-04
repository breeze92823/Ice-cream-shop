// The penguin crew and its upgrade station (outside, by the Vault Freezer).
//
// Crew: the walking Penguin Helpers (penguin.js). The first is hired on its pad; the
// station's "Penguins" upgrade adds more (they waddle out from the station). Every
// penguin naps now and then and has to be woken with a few E presses / taps.
//
// Station: a green spiral pad with an "Upgrade!" sign and the Penguin Coffee cart beside
// it. Stepping on the pad opens the Penguins panel: Speed, Carry and Penguins levels and
// Coffee (+50% speed, no naps for a while). All bought with run money and kept for the
// run (the reference sells Coffee for premium currency; here it costs run money).
import { CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import './penguinStation.css'
import { RUN } from '../config.js'
import { sfx } from '../audio.js'
import { h, openWindow, tap, isTouch } from '../ui/hud.js'
import { makeCanvas, outlined, roundRect } from '../lobby/paint.js'
import { fontReady } from '../propkit.js'
import { colouredMesh } from './bakeTown.js'
import { GEO, OX, OZ, decalMat, mat, tex } from './kit.js'
import { drawFace, paintIce } from './paint.js'
import { PLAZA_TOP, billboard, buildPenguin, money } from './freezer.js'
import { createPenguinHelper } from './penguin.js'

const fmt = (n) => Math.round(n).toLocaleString('en-US')
const U = RUN.penguinUpgrades
const MAX_CREW = U.count.values[U.count.values.length - 1]

// --- Canvas painters ----------------------------------------------------------------------------
// Green spiral pad decal (as in the reference).
function paintSpiral(size = 256) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const m = size / 2
  ctx.beginPath()
  ctx.arc(m, m, m - 2, 0, Math.PI * 2)
  ctx.fillStyle = '#2bb02a'
  ctx.fill()
  ctx.strokeStyle = '#8af06a'
  ctx.lineWidth = size * 0.045
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let a = 0; a < Math.PI * 7; a += 0.05) {
    const r = 6 + a * (m * 0.88 - 6) / (Math.PI * 7)
    const x = m + Math.cos(a) * r
    const y = m + Math.sin(a) * r
    if (a === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(m, m, m - size * 0.03, 0, Math.PI * 2)
  ctx.lineWidth = size * 0.035
  ctx.strokeStyle = '#136b16'
  ctx.stroke()
  return c
}

// Green checker board with a penguin face and "Upgrade!".
function paintUpgradeSign(w = 512, hgt = 160) {
  const c = makeCanvas(w, hgt)
  const ctx = c.getContext('2d')
  const draw = () => {
    ctx.fillStyle = '#136b16'
    ctx.fillRect(0, 0, w, hgt)
    const g = ctx.createLinearGradient(0, 0, 0, hgt)
    g.addColorStop(0, '#8af06a')
    g.addColorStop(1, '#2bb02a')
    ctx.fillStyle = g
    ctx.fillRect(10, 10, w - 20, hgt - 20)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    for (let y = 10, r = 0; y < hgt - 10; y += 20, r++) for (let x = 10 + (r % 2) * 20; x < w - 10; x += 40) ctx.fillRect(x, y, 20, 20)
    drawFace(ctx, 'penguin', 86, hgt / 2 + 4, 118)
    // Chef hat on the face.
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(86, 30, 34, 20, 0, 0, Math.PI * 2)
    ctx.fill()
    outlined(ctx, 'Upgrade!', 318, hgt / 2 + 2, 84, { stroke: '#0f3d12', maxW: 330 })
  }
  draw()
  return { c, draw }
}

// Brown menu board: +50% SPEED / NO NAPS / time.
function paintMenu(w = 256, hgt = 200) {
  const c = makeCanvas(w, hgt)
  const ctx = c.getContext('2d')
  const draw = () => {
    ctx.fillStyle = '#f1e3c8'
    roundRect(ctx, 0, 0, w, hgt, 18)
    ctx.fill()
    ctx.fillStyle = '#4a2e1c'
    roundRect(ctx, 8, 8, w - 16, hgt - 16, 12)
    ctx.fill()
    const lines = [['⚡', `+${Math.round((U.coffee.speed - 1) * 100)}% SPEED`], ['💤', 'NO NAPS'], ['⏱', `${Math.round(U.coffee.duration / 60)} MINUTES`]]
    lines.forEach(([ico, t], i) => {
      const y = 46 + i * 56
      ctx.font = '30px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(ico, 36, y)
      outlined(ctx, t, 148, y, 32, { stroke: '#2a160b', maxW: 180 })
    })
  }
  draw()
  return { c, draw }
}

function canvasTex(p) {
  const t = new CanvasTexture(p.c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  fontReady.then(() => {
    p.draw()
    t.needsUpdate = true
  })
  return t
}

// Card art (data URLs, made once).
const art = {}
function cardArt(kind) {
  if (art[kind]) return art[kind]
  const s = 160
  const c = makeCanvas(s, s)
  const ctx = c.getContext('2d')
  const face = (x, y, k) => {
    drawFace(ctx, 'penguin', x, y, k)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(x, y - k * 0.44, k * 0.3, k * 0.17, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  if (kind === 'speed') {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = 7
    ctx.lineCap = 'round'
    for (const [y, l] of [[60, 40], [86, 54], [112, 36]]) {
      ctx.beginPath()
      ctx.moveTo(12, y)
      ctx.lineTo(12 + l, y)
      ctx.stroke()
    }
    face(96, 88, 104)
  } else if (kind === 'carry') {
    face(70, 92, 100)
    const ice = paintIce(64)
    for (let i = 0; i < 3; i++) ctx.drawImage(ice, 92, 104 - i * 34, 40, 40)
  } else if (kind === 'count') {
    face(42, 96, 74)
    face(118, 96, 74)
    face(80, 84, 88)
  } else {
    // Coffee cup with steam and a little penguin.
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(34, 56)
    ctx.lineTo(102, 56)
    ctx.lineTo(94, 146)
    ctx.lineTo(42, 146)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#8a5a3a'
    ctx.fillRect(38, 86, 60, 30)
    ctx.fillStyle = '#ffd21f'
    ctx.beginPath()
    ctx.moveTo(72, 90)
    ctx.lineTo(60, 104)
    ctx.lineTo(70, 104)
    ctx.lineTo(64, 114)
    ctx.lineTo(78, 99)
    ctx.lineTo(68, 99)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#5b3a26'
    ctx.fillRect(28, 46, 80, 14)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 5
    for (const x of [50, 68, 86]) {
      ctx.beginPath()
      ctx.moveTo(x, 40)
      ctx.bezierCurveTo(x - 10, 30, x + 10, 20, x, 8)
      ctx.stroke()
    }
    face(124, 112, 62)
  }
  return (art[kind] = c.toDataURL())
}

// --- 3D station --------------------------------------------------------------------------------
function buildStation(scene) {
  const g = new Group()
  scene.add(g)
  const { x, z } = U.pos
  const at = (o, lx, y, lz) => {
    o.position.set(OX + lx, y, OZ + lz)
    g.add(o)
    return o
  }
  const box = (m, sx, sy, sz, lx, y, lz, ry = 0) => {
    const o = new Mesh(GEO.box, m)
    o.scale.set(sx, sy, sz)
    o.rotation.y = ry
    o.castShadow = true
    o.receiveShadow = true
    return at(o, lx, y, lz)
  }
  const cyl = (m, r, hh, lx, y, lz) => {
    const o = new Mesh(GEO.cyl, m)
    o.scale.set(r, hh, r)
    o.castShadow = true
    return at(o, lx, y, lz)
  }
  // Pad: white rim + spiral decal.
  const rim = cyl(mat('#ffffff', { roughness: 0.4 }), 2.5, 0.16, x, PLAZA_TOP + 0.06, z)
  rim.castShadow = false
  rim.receiveShadow = true
  const disc = new Mesh(new PlaneGeometry(4.7, 4.7), decalMat({ map: tex(paintSpiral()), transparent: true }))
  disc.rotation.x = -Math.PI / 2
  disc.receiveShadow = true
  at(disc, x, PLAZA_TOP + 0.16, z)

  // "Upgrade!" sign on a blue pole, behind the pad, turned toward the plaza.
  const sx = x - 1.2
  const sz = z - 3.4
  const blue = mat('#2f6fd6', { roughness: 0.45, metalness: 0.2 })
  cyl(blue, 0.16, 4.6, sx, PLAZA_TOP + 2.3, sz)
  cyl(mat('#1d3f8f'), 0.42, 0.2, sx, PLAZA_TOP + 0.1, sz)
  const signRy = 0.35
  box(mat('#136b16'), 4.9, 1.65, 0.22, sx, PLAZA_TOP + 4.9, sz, signRy)
  const face = new Mesh(new PlaneGeometry(4.7, 1.47), new MeshStandardMaterial({ map: canvasTex(paintUpgradeSign()), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }))
  face.rotation.y = signRy
  at(face, sx + Math.sin(signRy) * 0.12, PLAZA_TOP + 4.9, sz + Math.cos(signRy) * 0.12)

  // Penguin Coffee cart to the left of the pad.
  const cx = x - 5.4
  const cz = z - 0.6
  const wood = mat('#9a6a3e', { roughness: 0.8 })
  const red = mat('#d8323b', { roughness: 0.45, metalness: 0.2 })
  const chrome = mat('#d9e1ec', { roughness: 0.2, metalness: 0.8 })
  const dark = mat('#2a2f45', { roughness: 0.6 })
  box(wood, 2.6, 1.0, 1.4, cx, PLAZA_TOP + 0.75, cz)
  box(mat('#c98d55', { roughness: 0.7 }), 2.75, 0.12, 1.55, cx, PLAZA_TOP + 1.3, cz)
  for (const wx of [-0.9, 0.9]) {
    const wheel = new Mesh(GEO.cyl, dark)
    wheel.scale.set(0.34, 0.12, 0.34)
    wheel.rotation.x = Math.PI / 2
    at(wheel, cx + wx, PLAZA_TOP + 0.34, cz + 0.74)
  }
  // Espresso machine: red body, chrome top, dial, spouts, two cups.
  box(red, 1.5, 1.1, 0.9, cx - 0.3, PLAZA_TOP + 1.91, cz - 0.15)
  box(chrome, 1.56, 0.14, 0.96, cx - 0.3, PLAZA_TOP + 2.52, cz - 0.15)
  const dial = new Mesh(GEO.cyl, chrome)
  dial.scale.set(0.2, 0.06, 0.2)
  dial.rotation.x = Math.PI / 2
  at(dial, cx - 0.3, PLAZA_TOP + 2.15, cz + 0.32)
  for (const dx of [-0.6, 0]) box(chrome, 0.12, 0.3, 0.12, cx - 0.3 + dx, PLAZA_TOP + 1.55, cz + 0.36)
  for (const dx of [-0.6, 0]) cyl(mat('#ffffff'), 0.1, 0.18, cx - 0.3 + dx, PLAZA_TOP + 1.45, cz + 0.4)
  // Tall cup on the counter.
  cyl(mat('#ffffff'), 0.16, 0.42, cx + 0.85, PLAZA_TOP + 1.57, cz + 0.25)
  cyl(mat('#5b3a26'), 0.17, 0.08, cx + 0.85, PLAZA_TOP + 1.8, cz + 0.25)
  // Barista penguin behind the cart.
  const barista = new Group()
  barista.add(colouredMesh(buildPenguin(0.62)))
  barista.position.set(OX + cx + 1.75, PLAZA_TOP, OZ + cz - 0.4)
  barista.rotation.y = 0.2
  g.add(barista)
  // Menu board on a little easel.
  const menu = new Mesh(new PlaneGeometry(1.5, 1.17), new MeshStandardMaterial({ map: canvasTex(paintMenu()), roughness: 0.7 }))
  menu.rotation.y = 0.15
  at(menu, cx + 2.2, PLAZA_TOP + 1.25, cz + 0.85)
  box(wood, 0.08, 1.4, 0.08, cx + 1.7, PLAZA_TOP + 0.7, cz + 0.7)
  box(wood, 0.08, 1.4, 0.08, cx + 2.7, PLAZA_TOP + 0.7, cz + 0.78)
  // Name + price billboard over the cart.
  const bb = billboard('PENGUIN COFFEE', money(U.coffee.price), { top: '#d9a37a', bottom: '#8a5a3a', rim: '#4a2e1c', height: 1.8 })
  at(bb, cx, PLAZA_TOP + 4.3, cz)

  // Steam puffs over the machine.
  const puffMat = []
  const puffs = [0, 1, 2].map(() => {
    const c = makeCanvas(64, 64)
    const ctx = c.getContext('2d')
    const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
    gr.addColorStop(0, 'rgba(255,255,255,0.9)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gr
    ctx.fillRect(0, 0, 64, 64)
    const m = new SpriteMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false })
    puffMat.push(m)
    const s = new Sprite(m)
    g.add(s)
    return s
  })

  return {
    billboard: bb,
    barista,
    update(t, coffeeOn) {
      puffs.forEach((p, i) => {
        const f = (t * (coffeeOn ? 0.9 : 0.45) + i / 3) % 1
        p.position.set(OX + cx - 0.3 + Math.sin(f * 6 + i) * 0.15, PLAZA_TOP + 2.7 + f * 1.4, OZ + cz - 0.15)
        const s = 0.35 + f * 0.6
        p.scale.set(s, s, 1)
        p.material.opacity = (1 - f) * 0.8
      })
      barista.position.y = PLAZA_TOP + Math.abs(Math.sin(t * (coffeeOn ? 6 : 2))) * 0.08
      barista.rotation.z = Math.sin(t * 2) * 0.05
    },
  }
}

// --- The crew ----------------------------------------------------------------------------------
// deps: { scene, conveyor, takeIce, onDrop, playerPos, pay, getMoney, hud, floatWorld }
export function createPenguinCrew(deps) {
  const { scene, hud, floatWorld } = deps
  const station = buildStation(scene)
  const lv = { speed: 0, carry: 0, count: 0 }
  let coffeeUntil = 0
  let time = 0
  let onSleep = null
  const coffeeOn = () => time < coffeeUntil
  const stats = () => ({
    speed: RUN.helpers.penguin.speed * U.speed.values[lv.speed] * (coffeeOn() ? U.coffee.speed : 1),
    cubes: U.carry.values[lv.carry],
    naps: !coffeeOn(),
  })
  const crew = []
  for (let i = 0; i < MAX_CREW; i++) {
    const p = createPenguinHelper(deps.scene, { ...deps, stats, index: i })
    p.onSleep(() => onSleep?.())
    crew.push(p)
  }
  const hired = () => crew.filter((p) => p.hired)
  const sleepers = () => crew.filter((p) => p.asleep)

  // Nearest sleeping penguin to the player (town coordinates), or null.
  function nearestSleeper(lx, lz) {
    let best = null
    let bd = Infinity
    for (const p of crew) {
      if (!p.asleep) continue
      const d = p.distanceTo(lx, lz)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    return best ? { p: best, d: bd } : null
  }

  function wake(p) {
    if (deps.coop.forward('wake', { i: crew.indexOf(p) })) return
    if (!p.poke()) return
    const [x, y, z] = p.markerTarget
    floatWorld(x, y - 3, z, 'Back to work!')
    if (!sleepers().length) hud.toast(hired().length > 1 ? 'All your penguins are working!' : 'Your Penguin Helper is back to work!', 'good')
  }

  // --- Panel ---
  let win = null
  function openPanel() {
    if (win) return
    win = openWindow(hud.root, { title: 'Penguins', color: 'btn-green', onClose: () => (win = null) })
    win.el.classList.add('pwin')
    const sub = h('div', 'psub chk btn-green ol', 'Upgrade your penguin crew!')
    const grid = h('div', 'pgrid')
    win.body.append(sub, grid)
    const cards = {}
    const defs = [
      { id: 'speed', name: 'Speed', color: 'btn-blue', val: (i) => `x${U.speed.values[i]}` },
      { id: 'carry', name: 'Carry', color: 'btn-orange', val: (i) => `${U.carry.values[i]}` },
      { id: 'count', name: 'Penguins', color: 'btn-green', val: (i) => `${U.count.values[i]}` },
      { id: 'coffee', name: 'Coffee', color: 'btn-coffee' },
    ]
    for (const d of defs) {
      const card = h('div', `card pcard chk ${d.color}`)
      card.innerHTML = `<span class="nm ol">${d.name}</span><div class="art"><img src="${cardArt(d.id)}" alt=""></div>`
      const info = h('div', 'pinfo')
      const btn = h('button', 'cbtn chk btn-green price')
      tap(btn, () => buy(d.id))
      card.append(info, btn)
      grid.append(card)
      cards[d.id] = { d, card, info, btn }
    }
    const draw = () => {
      if (!win) return
      const money = deps.getMoney()
      for (const id of ['speed', 'carry', 'count']) {
        const { d, info, btn } = cards[id]
        const u = U[id]
        const max = u.prices.length
        const l = lv[id]
        const maxed = l >= max
        const html = `<div class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div><span class="chg ol">${maxed ? `${d.val(l)} MAX` : `${d.val(l)} → ${d.val(l + 1)}`}</span>`
        if (info.innerHTML !== html) info.innerHTML = html
        const price = maxed ? 0 : u.prices[l]
        const label = maxed ? '<span class="ol">MAXED</span>' : `<span class="ol">$${fmt(price)}</span>`
        if (btn.innerHTML !== label) btn.innerHTML = label
        btn.disabled = maxed
        btn.classList.toggle('btn-green', !maxed && money >= price)
        btn.classList.toggle('btn-grey', maxed || money < price)
      }
      const c = cards.coffee
      const left = Math.max(0, coffeeUntil - time)
      const html = `<span class="ds ol">+${Math.round((U.coffee.speed - 1) * 100)}% speed, no naps</span><span class="chg gold ol">${left > 0 ? `${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')} LEFT` : `${Math.round(U.coffee.duration / 60)} MINUTES`}</span>`
      if (c.info.innerHTML !== html) c.info.innerHTML = html
      const label = left > 0 ? `<span class="ol">+TIME $${fmt(U.coffee.price)}</span>` : `<span class="ol">$${fmt(U.coffee.price)}</span>`
      if (c.btn.innerHTML !== label) c.btn.innerHTML = label
      c.btn.classList.toggle('btn-green', money >= U.coffee.price)
      c.btn.classList.toggle('btn-grey', money < U.coffee.price)
    }
    win.draw = draw
    draw()
  }

  function buy(id) {
    if (deps.coop.forward('crew', { id })) return
    if (!hired().length) {
      sfx.error()
      hud.toast('Hire a Penguin Helper first!', 'bad')
      return
    }
    if (id === 'coffee') {
      if (!deps.pay(U.coffee.price)) return
      coffeeUntil = Math.max(time, coffeeUntil) + U.coffee.duration
      for (const p of crew) p.wakeNow()
      sfx.coffee()
      hud.toast(`Penguin Coffee! +${Math.round((U.coffee.speed - 1) * 100)}% speed, no naps`, 'good')
      station.billboard.userData.set({ price: 'BREWING!', done: true })
      win?.draw()
      return
    }
    const u = U[id]
    const l = lv[id]
    if (l >= u.prices.length || !deps.pay(u.prices[l])) return
    lv[id]++
    sfx.buy()
    if (id === 'count') {
      // A new penguin waddles out from the station pad.
      const p = crew.find((k) => !k.hired)
      p?.hire(U.pos.x, U.pos.z)
      hud.toast(`New penguin! ${U.count.values[lv.count]} penguins on the crew`, 'good')
    } else if (id === 'speed') hud.toast(`Penguins walk x${U.speed.values[lv.speed]} faster!`, 'good')
    else hud.toast(`Penguins carry ${U.carry.values[lv.carry]} ice now!`, 'good')
    win?.draw()
  }

  let onPad = false
  let coffeeWas = false
  let drawT = 0
  return {
    // Co-op (coop.js).
    snapshot: () => ({ lv, coffee: Math.max(0, coffeeUntil - time), crew: crew.map((p) => p.snapshot()) }),
    apply(s) {
      Object.assign(lv, s.lv)
      coffeeUntil = s.coffee > 0 ? time + s.coffee : 0
      crew.forEach((p, i) => p.apply(s.crew[i]))
    },
    setRemote(on) {
      for (const p of crew) p.setRemote(on)
    },
    remoteWake(i) {
      if (crew[i]) wake(crew[i])
    },
    remoteBuy(id) {
      if (['speed', 'carry', 'count', 'coffee'].includes(id)) buy(id)
    },
    reset() {
      for (const p of crew) p.reset()
      lv.speed = lv.carry = lv.count = 0
      coffeeUntil = 0
      coffeeWas = false
      onPad = false
      station.billboard.userData.set({ price: money(U.coffee.price), done: false })
      win?.close(true)
    },
    // The first penguin, from its pad.
    hire(x, z) {
      crew[0].hire(x, z)
    },
    onSleep(fn) {
      onSleep = fn
    },
    get asleep() {
      return crew.some((p) => p.asleep)
    },
    // Over the sleeping penguin nearest the player (for the quest arrow).
    markerTargetFrom(lx, lz) {
      return nearestSleeper(lx, lz)?.p.markerTarget ?? null
    },
    // Wake the sleeping penguin nearest the player, if one is within reach.
    wakeAction(lx, lz) {
      const s = nearestSleeper(lx, lz)
      if (!s || s.d > 4.2) return null
      const n = RUN.helpers.penguin.wakeTaps
      return { id: 'wake', text: `${isTouch() ? 'Tap' : 'Press'} to wake up! ${s.p.taps}/${n}`, color: 'btn-yellow', run: () => wake(s.p) }
    },
    // The prompt action where the player stands: wake a sleeping penguin, or the station.
    findAction(lx, lz) {
      const wa = this.wakeAction(lx, lz)
      if (wa) return wa
      const here = Math.hypot(lx - U.pos.x, lz - U.pos.z) <= 2.7
      if (here && !onPad) openPanel() // step on the pad: the panel opens (like the lobby's)
      onPad = here
      if (here) return { id: 'penguins', text: 'Penguin Upgrades', color: 'btn-green', run: openPanel }
      return null
    },
    update(dt, t, working) {
      time = t
      for (const p of crew) p.update(dt, t, working)
      station.update(t, coffeeOn())
      if (coffeeWas && !coffeeOn()) {
        hud.toast('Penguin Coffee wore off', 'info')
        station.billboard.userData.set({ price: money(U.coffee.price), done: false })
      }
      coffeeWas = coffeeOn()
      drawT -= dt
      if (win && drawT <= 0) {
        drawT = 0.25
        win.draw?.()
      }
    },
  }
}
