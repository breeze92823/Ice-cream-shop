// The run's shop side: everything that happens inside the Scoop Shop, kept out of index.js
// (which only calls the hooks below). The flow:
//   ice (pile / the conveyor's floor grate) -> Put in blender -> blending -> Take ice cream
//   (tubs) -> Add ice cream to the scoop tray -> scoop mode, 3 scoops per cone -> carry the
//   cones -> Give at the window -> paid (x flavour, x stars, x Cash Boost, x perks, x hearts)
// plus the production line (line.js) that automates blending / flavouring / scooping, the
// customers and their patience, the star rating, the EMERGENCY button + shutters for the
// anomalies (bounties), the SHOP board (Kitchen + Tools tabs, Perks) and the Flavors panel.
// All prices are run money; nothing is sold for premium currency.
import { Group, Mesh, Vector3 } from 'three'
import { RUN } from '../config.js'
import { sfx } from '../audio.js'
import { changed, save } from '../save.js'
import { isTouch } from '../ui/hud.js'
import { OX, OZ } from './kit.js'
import { BELT } from './conveyor.js'
import { ST } from './interior.js'
import { buildStations, labelSprite } from './stations.js'
import { buildShopDoors } from './shopDoors.js'
import { buildLine, FLAVORS, FLAVOR_IDS, LINE, tintCream } from './line.js'
import { createCustomers } from './customers.js'
import { ANOMALIES, arrowSprite } from './anomalies.js'
import { createScoopMode } from './scoop.js'
import { openFlavors, openPerks, openShop } from './upgrades.js'
import { coneModel, tubModel } from './models.js'
import { CASH, SPRINKLES } from './fx.js'

const fmt = (n) => Math.round(n).toLocaleString('en-US')
const money = (n) => `$${fmt(n)}`

// ctx (from index.js): { scene, town, hud, camera, canvas, player, carryGroup, run: { get carry,
//   set carry, money(), earn(n, x, y, z, label), pay(n), heartsMult(), time(), minutes(), ending() } }
export function createShopRun(ctx) {
  const { scene, town, hud, camera, canvas, player, run } = ctx
  const fx = town.fx
  const updates = town.updates
  const getPlayer = () => player.renderPosition
  const stations = buildStations(scene, updates, { fx, sfx, getPlayer })
  buildShopDoors(scene, updates, { sfx, getPlayer }) // automatic front doors (staff only)
  const sh = {}
  const line = buildLine(scene, updates, {
    fx,
    sfx,
    conveyor: town.conveyor,
    getPlayer,
    stats: {
      autoBlendTime: () => RUN.line.autoBlendTimes[sh.kitchen.blendSpeed] * blendPerkMult(),
      autoScoopTime: () => RUN.line.autoScoopTimes[sh.kitchen.multiScoop],
    },
  })
  const customers = createCustomers(scene, updates, { fx, sfx, getPlayer })
  const scoop = createScoopMode({
    scene,
    camera,
    canvas,
    stations,
    hud,
    sfx,
    fx,
    callbacks: {
      multiScoop: () => sh.kitchen.multiScoop,
      handPos: () => new Vector3(player.renderPosition.x, player.renderPosition.y + 1.4, player.renderPosition.z),
      onCone: () => {
        run.coop().tell('shop', { op: 'cone' })
        sh.tray--
        sh.cones.vanilla = (sh.cones.vanilla || 0) + 1
        sh.conesMade++
        stations.scoop.setUnits(sh.tray, RUN.shop.trayMax)
        if (sh.tray > 0) stations.scoop.smooth()
        return sh.tray > 0 && room() > 0
      },
      onExit: () => {},
      // The avatar would block the over-the-tray view.
      hideBody: (on) => {
        const body = ctx.carryGroup.parent
        if (body) body.visible = !on
      },
    },
  })
  // "!" over the SHOP board while a perk pick is waiting.
  const perkBadge = labelSprite(0.6, { top: '#ffe766', bottom: '#ffb800', rim: '#a86a00' })
  perkBadge.position.set(OX + ST.shop.x, 5.6, OZ + ST.shop.z + 0.6)
  perkBadge.visible = false
  scene.add(perkBadge)
  // Arrow on the EMERGENCY button while the first anomaly is at the window.
  const emArrow = arrowSprite(0.32)
  emArrow.position.set(OX + ST.emergency.x + 0.35, 2.05, OZ + ST.emergency.z)
  emArrow.visible = false
  scene.add(emArrow)

  // --- Things in your hands: tubs and cones (cubes are index.js's stack) ---------------------
  const handTubs = []
  const handCones = {}
  {
    const tm = tubModel()
    for (let i = 0; i < 8; i++) {
      const m = new Mesh(tm.geometry, tm.material)
      m.visible = false
      ctx.carryGroup.add(m)
      handTubs.push(m)
    }
    for (const id of FLAVOR_IDS) {
      const cm = coneModel(3)
      tintCream(cm.geometry, FLAVORS[id].cream)
      handCones[id] = []
      for (let i = 0; i < 8; i++) {
        const m = new Mesh(cm.geometry, cm.material)
        m.visible = false
        ctx.carryGroup.add(m)
        handCones[id].push(m)
      }
    }
  }

  // --- State -------------------------------------------------------------------------------------
  function reset() {
    Object.assign(sh, {
      tubs: 0,
      cones: {},
      bl: { load: 0, blending: false, t: 0, dur: 1, ready: 0 },
      tray: 0,
      rating: RUN.shop.rating.start,
      kitchen: { blendSpeed: 0, multiScoop: 0, cashBoost: 0 },
      perks: [],
      perkOffer: null,
      perkRerolled: false,
      perkTimes: 0,
      shutUntil: 0,
      blendIn: 0,
      tubsTaken: 0,
      trayAdded: 0,
      conesMade: 0,
      served: 0,
      sold: 0,
      bounties: 0,
      noPower: false, // night power cut (night.js): the blender stops
    })
    line.reset()
    customers.reset()
    scoop.reset()
    stations.scoop.setUnits(0, RUN.shop.trayMax)
    stations.scoop.smooth()
    stations.emergency.setShutters(false)
    sfx.alarm(false)
    hud.setAlarm(false)
    applyPerks()
  }

  const coneCount = () => Object.values(sh.cones).reduce((a, b) => a + b, 0)
  const held = () => run.carry + sh.tubs + coneCount()
  const room = () => Math.max(0, capacity() - held())
  const perkN = (id) => sh.perks.filter((p) => p === id).length
  const blendPerkMult = () => Math.pow(0.85, perkN('quickBlend'))
  // Carry capacity: the equipped tool, + Bigger Hands (the outdoor pad), + perks.
  function capacity() {
    if (run.ex()) return run.ex().shopCap
    const t = RUN.tools[save.tools.equipped] || RUN.tools.bucket
    const lvl = save.tools.owned[save.tools.equipped] ?? 0
    const handsBonus = RUN.hands[run.hands()].cap - RUN.hands[0].cap
    return t.levels[Math.min(lvl, t.levels.length - 1)] + handsBonus + (perkN('bigClumsy') ? 6 : 0)
  }
  const reach = () => (RUN.tools[save.tools.equipped]?.reach || 0) + perkN('longArms') * 2
  const grabSlow = () => (perkN('bigClumsy') ? 1.4 : 1)
  function applyPerks() {
    player.speedMult = 1 + perkN('walkFaster') * 0.1
    customers.setPatienceMult(Math.pow(1.2, perkN('patientFolk')))
  }
  const stars = () => Math.max(0, Math.min(5, Math.floor(sh.rating / 100)))
  const cashMult = () => RUN.shop.rating.mult[stars()] * RUN.shop.kitchen.cashBoost.mult[sh.kitchen.cashBoost] * (1 + perkN('bigTips') * 0.1) * run.heartsMult()
  function rate(d) {
    const before = stars()
    sh.rating = Math.max(0, Math.min(RUN.shop.rating.max, sh.rating + d))
    const after = stars()
    if (after > before) {
      sfx.win()
      hud.toast(`${after} stars! Cash x${RUN.shop.rating.mult[after]}`, 'good')
    } else if (after < before) hud.toast(`Down to ${after} stars`, 'bad')
  }

  // --- Actions --------------------------------------------------------------------------------
  function pickFloor() {
    if (run.coop().forward('shop', { op: 'pickFloor' })) return
    const k = town.conveyor.takeFloor(Math.min(room(), RUN.shop.bowlMax))
    if (!k) return
    run.carry += k
    sfx.select()
    const p = BELT.pile
    fx.burst(OX + p.x, 0.6, OZ + p.z, 6, { colors: ['#dff3ff', '#ffffff'], speed: 1.4, up: 2, size: 0.05, life: 0.4 })
  }
  function putInBlender() {
    if (run.coop().forward('shop', { op: 'putInBlender' })) return
    const b = sh.bl
    const k = Math.min(run.carry, RUN.shop.bowlMax - b.load)
    if (k <= 0) return
    run.carry -= k
    b.load += k
    sh.blendIn += k
    const p = run.ex()?.pos ?? player.renderPosition
    stations.blender.feed(k, new Vector3(p.x, p.y + 1.5, p.z))
    // Blending starts once the cubes are in.
    b.blending = true
    b.t = -Math.min(k, 16) * 0.09 - 0.35
    b.dur = (RUN.shop.blendTimes[sh.kitchen.blendSpeed] + RUN.shop.blendPer * (b.load - 1)) * blendPerkMult()
    sfx.whoosh()
  }
  function takeIceCream() {
    if (run.coop().forward('shop', { op: 'takeIceCream' })) return
    const b = sh.bl
    const k = Math.min(b.ready, room())
    if (k <= 0) return
    b.ready -= k
    sh.tubs += k
    sh.tubsTaken += k
    sfx.pop()
    fx.burst(stations.blender.bowl.x, stations.blender.bowl.y + 0.4, stations.blender.bowl.z, 10, { colors: ['#f6ecd6', '#ffffff', '#ffd21f'], speed: 1.6, up: 2.4, size: 0.06, life: 0.5 })
  }
  function addToTray() {
    if (run.coop().forward('shop', { op: 'addToTray' })) return
    const k = Math.min(sh.tubs, RUN.shop.trayMax - sh.tray)
    if (k <= 0) return
    sh.tubs -= k
    sh.tray += k
    sh.trayAdded += k
    stations.scoop.setUnits(sh.tray, RUN.shop.trayMax)
    sfx.plop(2)
    const c = stations.scoop.tray.c
    fx.burst(c.x, stations.scoop.surfaceY() + 0.1, c.z, 12, { colors: ['#f6ecd6', '#ffffff'], speed: 1.4, up: 2, size: 0.06, life: 0.5 })
  }
  function startScoop() {
    if (sh.tray <= 0 || room() <= 0) return
    hud.setPrompt(null)
    scoop.enter(FLAVORS.vanilla.cream)
  }
  function takeTrayTubs() {
    if (run.coop().forward('shop', { op: 'takeTrayTubs' })) return
    const k = line.takeTray(room())
    if (!k) return
    sh.tubs += k
    sh.tubsTaken += k
    sfx.pop()
  }
  function takeCones() {
    if (run.coop().forward('shop', { op: 'takeCones' })) return
    const got = line.takeCones(room())
    let n = 0
    for (const [id, k] of Object.entries(got)) {
      sh.cones[id] = (sh.cones[id] || 0) + k
      n += k
    }
    if (!n) return
    sh.conesMade += n
    sfx.cone()
    fx.burst(OX + LINE.table.x0 - 1, BELT.top + 0.8, OZ + BELT.z, 14, { colors: SPRINKLES, speed: 2, up: 2.6, size: 0.06, life: 0.6 })
  }
  function giveCones() {
    if (run.coop().forward('shop', { op: 'giveCones' })) return
    const c = customers.front()
    const have = coneCount()
    if (!c || have <= 0) return
    // Best flavours first.
    const want = Math.min(have, c.n - c.given)
    const taken = []
    for (const id of FLAVOR_IDS.slice().reverse()) {
      while (taken.length < want && sh.cones[id] > 0) {
        sh.cones[id]--
        taken.push(id)
      }
    }
    const r = customers.give(taken.length)
    if (!r) return
    const [wx, wy, wz] = customers.target()
    if (c.kind !== 'normal') {
      // Served an anomaly: it grabs the cones without paying and robs the till.
      run.lose(RUN.shop.anomalyBreakIn)
      rate(-RUN.shop.rating.leave)
      sfx.sad()
      hud.setAlarm(true)
      setTimeout(() => run.time() >= sh.shutUntil && hud.setAlarm(false), 1500)
      hud.toast(`That was ${ANOMALIES[c.kind].name}! It took ${taken.length} cone${taken.length > 1 ? 's' : ''} and ${money(RUN.shop.anomalyBreakIn)} from the till!`, 'bad')
      return
    }
    const base = taken.reduce((a, id) => a + c.per * FLAVORS[id].mult, 0)
    const gain = Math.round(base * cashMult())
    sh.sold += taken.length
    run.earn(gain, wx, wy, wz)
    sfx.register()
    sfx.cash()
    fx.burst(wx, wy - 0.8, wz, 22, { colors: CASH, speed: 2.4, up: 3, size: 0.09, life: 0.9 })
    if (r.done) {
      sh.served++
      rate(RUN.shop.rating.serve + (c.patience / c.max > 0.5 ? RUN.shop.rating.fast : 0))
      fx.burst(wx, wy, wz, 24, { colors: ['#ffd21f', '#ffffff'], speed: 2, up: 3, size: 0.07, life: 0.8 })
      hud.toast(`Order done! +${money(gain)}`, 'good')
    }
  }
  function report() {
    if (run.time() < sh.shutUntil || run.coop().forward('shop', { op: 'report' })) return
    stations.emergency.press()
    const c = customers.report()
    sh.shutUntil = run.time() + RUN.shop.shutterTime
    stations.emergency.setShutters(true)
    sfx.rattle()
    sfx.alarm(true)
    hud.setAlarm(true)
    if (c && c.kind !== 'normal') {
      const bounty = RUN.shop.bounties[c.kind] ?? 200
      sh.bounties++
      const [wx, wy, wz] = customers.target()
      run.earn(bounty, wx, wy, wz)
      rate(RUN.shop.rating.serve)
      sfx.win()
      hud.toast(`${ANOMALIES[c.kind].name} reported! +${money(bounty)} bounty`, 'good')
    } else {
      run.lose(RUN.shop.falseAlarm)
      rate(-30)
      hud.toast(c ? `False alarm! That was a real customer. -${money(RUN.shop.falseAlarm)}` : `False alarm! -${money(RUN.shop.falseAlarm)}`, 'bad')
    }
  }
  customers.onAngry((c) => {
    if (run.ending()) return
    if (c.kind !== 'normal') {
      run.lose(RUN.shop.anomalyBreakIn)
      rate(-RUN.shop.rating.leave)
      hud.toast(`${ANOMALIES[c.kind].name} robbed the till: -${money(RUN.shop.anomalyBreakIn)}! Report anomalies with EMERGENCY`, 'bad')
      hud.setAlarm(true)
      setTimeout(() => run.time() >= sh.shutUntil && hud.setAlarm(false), 1500)
    } else {
      rate(-RUN.shop.rating.leave)
      hud.toast('A customer left upset: too slow!', 'bad')
    }
  })

  function buyLine(id) {
    const price = { blender: RUN.line.blenderPrice, scooper: RUN.line.scooperPrice, flavor: RUN.line.flavorPrice }[id]
    if (run.coop().forward('shop', { op: 'buyLine', args: { id } }) || !run.pay(price)) return
    line.buy(id)
    hud.toast({ blender: 'Auto-Blender built! Belt ice blends itself now', scooper: 'Auto-Scooper built! Cones come off the line', flavor: 'Flavor Machine built! Pick a flavour' }[id], 'good')
  }

  // --- Perks --------------------------------------------------------------------------------------
  function rollPerks() {
    const ids = Object.keys(RUN.perks.list).filter((id) => perkN(id) < RUN.perks.list[id].max)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    return ids.slice(0, 3)
  }
  const panelCtx = {
    root: hud.root,
    money: () => run.money(),
    pay: (p) => run.pay(p),
    get st() {
      return sh
    },
    save,
    saveChanged: () => changed('tools'),
    sfx,
    toast: (t, k) => hud.toast(t, k),
    applyTools: () => {},
    // The Flavors panel: a guest's pick (bought or not) goes to the host too.
    line: {
      get state() {
        return line.state
      },
      setFlavor(id) {
        run.coop().tell('shop', { op: 'flavor', args: { id } })
        line.setFlavor(id)
      },
    },
    onKitchen: (id) => run.coop().tell('shop', { op: 'kitchen', args: { id } }),
    pickPerk(id) {
      run.coop().tell('shop', { op: 'perk', args: { id } })
      if (sh.perks.length >= 3) {
        hud.toast('All three perk slots are full', 'bad')
        return false
      }
      sh.perks.push(id)
      sh.perkOffer = null
      applyPerks()
      sfx.win()
      const p = RUN.perks.list[id] || RUN.perks.cursed[id]
      hud.toast(`Perk: ${p.name}!`, 'good')
      return true
    },
    rerollPerks() {
      if (run.coop().tell('shop', { op: 'reroll' })) return
      sh.perkOffer = rollPerks()
      sh.perkRerolled = true
      sfx.whoosh()
    },
  }

  // --- What you can do here ----------------------------------------------------------------------
  const near = (s, lx, lz, r = s.r) => Math.hypot(lx - s.x, lz - s.z) <= r
  function findAction(lx, lz) {
    if (scoop.active) return null
    const full = room() <= 0
    // Ice on the grate by the inside belt.
    if (town.conveyor.owned && town.conveyor.floor > 0 && near(BELT.pile, lx, lz, 2.4)) {
      return full ? { id: 'floor', text: 'Hands full!', disabled: true, run: () => {} } : { id: 'floor', text: `${isTouch() ? 'Tap' : 'Click'} to pick up ice (${town.conveyor.floor})`, color: 'btn-blue', run: pickFloor }
    }
    // Production line pads and pick-ups.
    for (const id of ['blender', 'scooper', 'flavor']) {
      const p = line.pads[id]
      if (!p.group.visible) continue
      const pos = LINE[id].pad
      if (near(pos, lx, lz)) {
        const price = { blender: RUN.line.blenderPrice, scooper: RUN.line.scooperPrice, flavor: RUN.line.flavorPrice }[id]
        const name = { blender: 'Auto-Blender', scooper: 'Auto-Scooper', flavor: 'Flavor Machine' }[id]
        return { id: 'line-' + id, text: `Buy ${name}  ${money(price)}`, color: run.money() >= price ? 'btn-green' : 'btn-dark', run: () => buyLine(id) }
      }
    }
    const ls = line.state
    if (ls.blender && !ls.scooper && ls.tray > 0 && near(line.zones.tray, lx, lz)) {
      return full ? { id: 'tray', text: 'Hands full!', disabled: true, run: () => {} } : { id: 'tray', text: `Take ice cream (${ls.tray})`, color: 'btn-yellow', run: takeTrayTubs }
    }
    if (ls.scooper && near(line.zones.table, lx, lz)) {
      if (ls.tableN <= 0) return { id: 'table', text: 'Cones come out here', disabled: true, run: () => {} }
      return full ? { id: 'table', text: 'Hands full!', disabled: true, run: () => {} } : { id: 'table', text: `Take cones (${ls.tableN})`, color: 'btn-yellow', run: takeCones }
    }
    if (ls.flavor && near(line.zones.flavor, lx, lz)) {
      return { id: 'flavors', text: `Flavors: ${FLAVORS[ls.flavorSel].name}`, color: 'btn-green', run: () => openFlavors(panelCtx) }
    }
    // Manual blender.
    if (near(ST.blender, lx, lz)) {
      const b = sh.bl
      if (b.ready > 0) return full ? { id: 'blender', text: `Ready! x${b.ready}: hands full`, disabled: true, run: () => {} } : { id: 'blender', text: 'Take ice cream', color: 'btn-yellow', run: takeIceCream }
      if (sh.noPower && b.blending) return { id: 'blender', text: 'No power! Fix the power box', disabled: true, run: () => {} }
      if (b.blending) return { id: 'blender', text: `Blending ${Math.round(Math.max(0, b.t / b.dur) * 100)}%`, disabled: true, run: () => {} }
      if (run.carry > 0) return { id: 'blender', text: 'Put in blender', color: 'btn-yellow', run: putInBlender }
      return { id: 'blender', text: 'Bring ice cubes to blend', disabled: true, run: () => {} }
    }
    // Scoop station.
    if (near(ST.scoop, lx, lz)) {
      if (sh.tubs > 0 && sh.tray < RUN.shop.trayMax) return { id: 'scoop', text: 'Add ice cream', color: 'btn-yellow', run: addToTray }
      if (sh.tray > 0) return full ? { id: 'scoop', text: 'Hands full!', disabled: true, run: () => {} } : { id: 'scoop', text: 'Scoop ice cream', color: 'btn-yellow', run: startScoop }
      return { id: 'scoop', text: 'Bring blended ice cream', disabled: true, run: () => {} }
    }
    // Emergency button (stand in front of it).
    if (Math.hypot(lx - (ST.emergency.x + 1.2), lz - ST.emergency.z) <= ST.emergency.r) {
      if (run.time() < sh.shutUntil) return { id: 'emergency', text: 'Shutters down!', disabled: true, run: () => {} }
      return { id: 'emergency', text: 'Report Emergency', color: 'btn-red', run: report }
    }
    // Serving window.
    if (near(ST.window, lx, lz)) {
      const c = customers.front()
      if (run.time() < sh.shutUntil) return { id: 'window', text: 'Shutters down!', disabled: true, run: () => {} }
      if (!c) return { id: 'window', text: 'Waiting for a customer...', disabled: true, run: () => {} }
      const have = coneCount()
      if (have <= 0) return { id: 'window', text: `Bring ${c.n - c.given} cone${c.n - c.given > 1 ? 's' : ''}`, disabled: true, run: () => {} }
      const k = Math.min(have, c.n - c.given)
      return { id: 'window', text: `Give ${k} cone${k > 1 ? 's' : ''}`, color: 'btn-yellow', run: giveCones }
    }
    // SHOP board.
    if (near(ST.shop, lx, lz)) {
      if (sh.perkOffer) return { id: 'perks', text: 'Pick a Perk!', color: 'btn-yellow', run: () => openPerks(panelCtx) }
      return { id: 'shop', text: 'Open Shop', color: 'btn-green', run: () => openShop(panelCtx) }
    }
    return null
  }

  // --- Per frame ----------------------------------------------------------------------------------
  let blendHum = 0
  function update(dt) {
    const t = run.time()
    // Manual blender.
    const b = sh.bl
    if (b.blending && !sh.noPower) {
      b.t += dt
      if (b.t >= b.dur) {
        b.blending = false
        b.ready += b.load
        b.load = 0
        stations.blender.done()
        sfx.ding()
        hud.toast('Ice cream ready!', 'good')
      }
    }
    const k = Math.max(0, Math.min(1, b.t / b.dur))
    stations.blender.set({ load: b.load, blending: b.blending && b.t > 0, k, left: b.dur - b.t, ready: b.ready })
    const p = player.renderPosition
    const bp = stations.blender.bowl
    const dBl = Math.hypot(p.x - bp.x, p.z - bp.z)
    blendHum = b.blending && b.t > 0 ? Math.max(0, 1 - dBl / 16) : 0
    sfx.blender(sh.noPower ? 0 : Math.max(blendHum, line.hum))
    // HUD progress bar: blending near the blender (scoop mode drives its own).
    if (!scoop.active) {
      if (b.blending && b.t > 0 && dBl < 7) hud.setBar(`Blending ${Math.round(k * 100)}%`, k)
      else hud.setBar(null)
    }
    scoop.update(dt)
    // The first anomaly: HUD alert + a red arrow over the EMERGENCY button.
    const al = run.time() < sh.shutUntil ? null : customers.alert()
    hud.setAnomalyAlert(al)
    emArrow.visible = !!al
    if (al) emArrow.position.y = 2.05 + Math.sin(t * 6) * 0.06
    // Shutters reopen.
    if (sh.shutUntil && t >= sh.shutUntil) {
      sh.shutUntil = 0
      stations.emergency.setShutters(false)
      sfx.alarm(false)
      sfx.shutter(false)
      hud.setAlarm(false)
    }
    // Perk offers at opening, noon and 3 PM.
    const at = RUN.perks.at
    if (!remote && sh.perkTimes < at.length && run.minutes() >= at[sh.perkTimes] && sh.perks.length < 3) {
      sh.perkTimes++
      sh.perkOffer = rollPerks()
      sh.perkRerolled = false
      if (sh.perkTimes > 1) hud.toast('New perk! Visit the SHOP board', 'good')
    }
    perkBadge.visible = !!sh.perkOffer
    if (perkBadge.visible) {
      perkBadge.userData.set('NEW PERK!')
      perkBadge.position.y = 5.6 + Math.sin(t * 3) * 0.1
    }
    stations.setRating(stars(), (sh.rating % 100) / 100, Math.round(cashMult() * 100) / 100)
    // Tubs and cones in your hands, stacked above the cubes.
    let y = Math.ceil(run.carry / 2) * 0.42
    handTubs.forEach((m, i) => {
      m.visible = i < sh.tubs
      if (m.visible) m.position.set(0, y + i * 0.32, 0.05)
    })
    y += Math.min(sh.tubs, 8) * 0.32
    let i = 0
    for (const id of FLAVOR_IDS) {
      handCones[id].forEach((m, j) => {
        m.visible = j < (sh.cones[id] || 0) && i < 8
        if (m.visible) {
          m.position.set(((i % 3) - 1) * 0.28, y + Math.floor(i / 3) * 0.55 - 0.15, 0.08)
          i++
        }
      })
    }
    const top = FLAVOR_IDS.slice().reverse().find((id) => sh.cones[id]) ?? 'strawberry'
    hud.setChips(sh.tubs, coneCount(), FLAVORS[top].cream)
  }

  // --- Quests (spliced into index.js's list) -------------------------------------------------------
  const iceTarget = () => (town.conveyor.owned && town.conveyor.floor > 0 ? town.conveyor.pileTarget : null)
  function quests(pileTarget) {
    return [
      { text: 'Press E at the blender!', kind: 'blender', done: () => sh.blendIn > 0, target: () => (run.carry > 0 ? stations.blender.target : iceTarget() || pileTarget()) },
      { text: 'Take the ice cream!', kind: 'tub', done: () => sh.tubsTaken > 0, target: () => stations.blender.target },
      { text: 'Add the ice cream to the tray!', kind: 'tub', done: () => sh.trayAdded > 0, target: () => stations.scoop.target },
      { text: 'Scoop a cone: 3 scoops!', kind: 'cone', done: () => sh.conesMade > 0, target: () => stations.scoop.target },
      { text: 'Press E at the window!', kind: 'cone', done: () => sh.served > 0 || sh.sold > 0, target: () => customers.target() },
    ]
  }

  // --- Co-op (coop.js) ------------------------------------------------------------------------------
  let remote = false // mirroring the host's shop
  const remoteOps = {
    pickFloor,
    putInBlender,
    takeIceCream,
    addToTray,
    takeTrayTubs,
    takeCones,
    giveCones,
    report,
    buyLine: ({ id }) => ['blender', 'scooper', 'flavor'].includes(id) && !line.state[id] && buyLine(id),
    cone: () => {
      if (sh.tray <= 0) return
      sh.tray--
      sh.conesMade++
      stations.scoop.setUnits(sh.tray, RUN.shop.trayMax)
    },
    kitchen: ({ id }) => Object.hasOwn(sh.kitchen, id) && sh.kitchen[id] < RUN.shop.kitchen[id].prices.length && sh.kitchen[id]++,
    perk: ({ id }) => (RUN.perks.list[id] || RUN.perks.cursed[id]) && panelCtx.pickPerk(id),
    reroll: () => panelCtx.rerollPerks(),
    flavor: ({ id }) => {
      if (!FLAVORS[id]) return
      line.state.flavorsOwned[id] = true
      line.setFlavor(id)
    },
  }
  const SHARED = ['bl', 'tray', 'rating', 'kitchen', 'perks', 'perkOffer', 'perkRerolled', 'perkTimes', 'blendIn', 'tubsTaken', 'trayAdded', 'conesMade', 'served', 'sold', 'bounties', 'noPower']
  function snapshot() {
    return {
      sh: Object.fromEntries(SHARED.map((k) => [k, sh[k]])),
      shut: sh.shutUntil ? sh.shutUntil - run.time() : 0,
      line: line.state,
      belt: town.conveyor.snapshot(),
      queue: customers.snapshot(),
    }
  }
  function apply(s) {
    const tray = sh.tray
    const perks = sh.perks.join()
    Object.assign(sh, s.sh)
    if (tray !== sh.tray && !scoop.active) {
      stations.scoop.setUnits(sh.tray, RUN.shop.trayMax)
      if (sh.tray > tray) stations.scoop.smooth()
    }
    if (perks !== sh.perks.join()) applyPerks()
    if (s.shut > 0) {
      if (!sh.shutUntil) {
        stations.emergency.setShutters(true)
        sfx.rattle()
        hud.setAlarm(true)
      }
      sh.shutUntil = run.time() + s.shut
    } else if (sh.shutUntil) sh.shutUntil = run.time() // update() reopens them
    town.conveyor.apply(s.belt)
    line.apply(s.line)
    customers.apply(s.queue)
  }

  return {
    reset,
    update,
    snapshot,
    apply,
    remoteOp(op, args) {
      if (Object.hasOwn(remoteOps, op)) remoteOps[op](args || {})
    },
    setRemote(on) {
      remote = on
      customers.setRemote(on)
    },
    // Shop goods in this player's hands.
    hands: () => ({ tubs: sh.tubs, cones: { ...sh.cones } }),
    setHands(inv) {
      sh.tubs = Math.max(0, Math.min(99, Math.floor(inv.tubs) || 0))
      sh.cones = Object.fromEntries(FLAVOR_IDS.map((id) => [id, Math.max(0, Math.min(99, Math.floor(inv.cones?.[id]) || 0))]).filter(([, n]) => n))
    },
    findAction,
    quests,
    capacity,
    reach,
    grabSlow,
    get scooping() {
      return scoop.active
    },
    // Dev: fill the tray and go straight into scoop mode.
    debug: {
      scoop() {
        sh.tray = RUN.shop.trayMax
        stations.scoop.setUnits(sh.tray, RUN.shop.trayMax)
        scoop.enter(FLAVORS.vanilla.cream)
      },
    },
    setActive(on) {
      customers.setActive(on)
      if (!on) {
        scoop.exit()
        sfx.blender(0)
        sfx.alarm(false)
        hud.setAlarm(false)
        hud.setBar(null)
        hud.setAnomalyAlert(null)
        emArrow.visible = false
      }
    },
    // Where carried stuff should go next (for the quest arrow on the goal step).
    nextTarget(pileTarget) {
      if (coneCount() > 0) return customers.target()
      if (sh.tubs > 0) return stations.scoop.target
      if (sh.bl.ready > 0) return stations.blender.target
      if (run.carry > 0) return stations.blender.target
      return iceTarget() || pileTarget()
    },
    // Night power cut: the manual blender stops until the power box is fixed.
    setPower(on) {
      sh.noPower = !on
    },
    stats: () => ({ served: sh.served, sold: sh.sold, bounties: sh.bounties, stars: stars() }),
    get perkPending() {
      return !!sh.perkOffer
    },
    drop() {
      sh.tubs = 0
      sh.cones = {}
    },
    get holdingShop() {
      return sh.tubs + coneCount()
    },
  }
}
void Group
