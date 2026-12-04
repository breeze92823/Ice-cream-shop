// The run: what happens after a party starts in the lobby. The player spawns in the
// Vault Freezer town (built once, on the first run, while the loading wipe is up) and
// works a shift until the shop closes at 6:00 PM:
//   grab ice from the pile (click / E / tap) -> carry it (capacity) -> deliver it at the
//   ICE DROP for money -> hire helpers (penguin, polar bear) who deliver on their own ->
//   upgrade carry capacity (Bigger Hands) -> Ice Blaster boost (slot 2) -> FREE money ->
//   heart pickups (+5% delivery money each) -> Starter Pack stand (lobby Cash) ->
//   Ice Conveyor (bought with run money): put ice on the belt by the freezer and it rides
//   into the shop onto a floor grate. Inside the shop (shopRun.js): blend -> scoop cones
//   -> serve customers at the window; production line, shop board, perks, emergencies.
// At closing: results; part of the money earned is paid out as lobby Cash, and earning
// RUN.goalMoney counts as a win for the chapter. LEAVE ends the run early (no win).
// Run money is separate from lobby Cash; nothing is ever sold for premium currency.
import { ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ECONOMY, RUN, UNLIMITED_AMOUNT, UNLIMITED_MONEY } from '../config.js'
import { player } from '../player.js'
import { onKey } from '../input.js'
import { sfx } from '../audio.js'
import { addCash, addItem, changed, save, spend } from '../save.js'
import * as bloxity from '../bloxity.js'
import { closeWindow, h, icon, isTouch, openWindow, tap } from '../ui/hud.js'
import { syncYawToPlayer } from '../camera.js'
import { onModeChanged } from '../modes.js'
import { buildTown } from './town.js'
import { billboard, iceMaterial, money, PILE } from './freezer.js'
import { DROP } from './shop.js'
import { inLoadZone } from './conveyor.js'
import { createShopRun } from './shopRun.js'
import { GEO, OX, OZ, mat } from './kit.js'
import { createRunHud } from './hud.js'
import { createPenguinCrew } from './penguinStation.js'
import { createNight } from './night.js'
import { createCoop } from './coop.js'

const fmt = (n) => Math.round(n).toLocaleString('en-US')
const LOT_TOP = 0.06

function clockText(minutes) {
  const m = Math.floor(minutes)
  const h24 = Math.floor(m / 60) % 24
  const mm = String(m % 60).padStart(2, '0')
  const ampm = h24 < 12 ? 'AM' : 'PM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${mm} ${ampm}`
}

function heartGeometry() {
  const s = new Shape()
  s.moveTo(0, -0.62)
  s.bezierCurveTo(-1.15, 0.1, -0.62, 1.0, 0, 0.45)
  s.bezierCurveTo(0.62, 1.0, 1.15, 0.1, 0, -0.62)
  const g = new ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3, curveSegments: 10 })
  g.center()
  return g
}

export function createRun(scene, { teleport, playerGroup, lobbyHud, camera, canvas, lighting }) {
  let town = null
  let active = false
  let ending = false
  let ctl = null
  let runInfo = null
  let resolveRun = null
  let time = 0
  const st = {}

  const hud = createRunHud({
    onFree: () => claimFree(),
    onLeave: () => confirmLeave(),
    onSlot: (n) => useSlot(n),
    onDrop: () => dropIce(),
    onPrompt: () => act(),
  })

  // --- Dynamic pieces: carried stack, flying cubes, hearts, starter stand -----------------------
  const cubeGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.14)
  const carryGroup = new Group()
  carryGroup.position.set(0, 1.0, 0.72)
  playerGroup.add(carryGroup)
  // The run is first person: hold the stack smaller and lower so it sits at the bottom of the
  // view instead of filling it. (Third person keeps it at chest height.)
  let carryBaseY = 1.0
  onModeChanged((mode) => {
    const fp = mode === 'player'
    carryBaseY = fp ? 0.78 : 1.0
    carryGroup.position.z = fp ? 1.05 : 0.72
    carryGroup.scale.setScalar(fp ? 0.5 : 1)
  })
  const carried = []
  for (let i = 0; i < 10; i++) {
    const m = new Mesh(cubeGeo, iceMaterial())
    m.scale.setScalar(0.4)
    m.position.set(i % 2 ? 0.22 : -0.22, Math.floor(i / 2) * 0.42, 0)
    m.rotation.y = (i * 0.7) % 0.4
    m.castShadow = true
    m.visible = false
    carryGroup.add(m)
    carried.push(m)
  }
  const flyers = []
  for (let i = 0; i < 6; i++) {
    const m = new Mesh(cubeGeo, iceMaterial())
    m.scale.setScalar(0.55)
    m.visible = false
    scene.add(m)
    flyers.push({ m, t: 1, from: new Vector3(), to: new Vector3() })
  }
  let hearts = []
  let starter = null
  let penguin = null // the walking Penguin Helper crew + its upgrade station (built with the town)
  let shop = null // everything inside the Scoop Shop (shopRun.js; built with the town)
  let night = null // the night shift: incidents, monsters, health (night.js; built with the town)
  let ex = null // a teammate's hands, while the host does their action (coop.js)

  const coop = createCoop({
    active: () => active && !ending,
    ops: {
      grab: () => grab(),
      deliver: () => deliver(),
      buyConveyor: () => buyConveyor(),
      putOnBelt: () => putOnBelt(),
      pad: ({ id }) => {
        const p = town.freezer.pads.find((k) => k.id === id)
        if (p) buyPad(p)
      },
      free: () => claimFree(),
      spend: ({ n }) => {
        if (!(n > 0) || UNLIMITED_MONEY) return
        st.money = Math.max(0, st.money - n)
        hud.setMoney(st.money, true)
      },
      heart: ({ i }) => takeHeart(hearts[i]),
      shop: ({ op, args }) => shop.remoteOp(op, args),
      wake: ({ i }) => penguin.remoteWake(i),
      crew: ({ id }) => penguin.remoteBuy(id),
      fix: ({ kind }) => night.remoteFix(kind),
    },
    hands: () => {
      const p = player.renderPosition
      return { carry: st.carry, ...shop.hands(), cap: capacity(), shopCap: shop.capacity(), blaster: blasterOn(), pos: [p.x, p.y, p.z] }
    },
    setHands: (inv) => {
      st.carry = inv.carry
      shop.setHands(inv)
    },
    asGuest: (inv, fn) => {
      const mine = { carry: st.carry, grabAt: st.grabAt, hands: shop.hands() }
      const n = (v) => Math.max(0, Math.min(99, Math.floor(v) || 0))
      const pos = Array.isArray(inv.pos) ? { x: +inv.pos[0] || 0, y: +inv.pos[1] || 0, z: +inv.pos[2] || 0 } : null
      ex = { cap: n(inv.cap), shopCap: n(inv.shopCap), blaster: !!inv.blaster, pos }
      st.carry = n(inv.carry)
      st.grabAt = 0
      shop.setHands(inv)
      try {
        fn()
        return { carry: st.carry, ...shop.hands() }
      } finally {
        st.carry = mine.carry
        st.grabAt = mine.grabAt
        shop.setHands(mine.hands)
        ex = null
      }
    },
    capture: (fn) => {
      const notes = []
      const say = hud.toast
      hud.toast = (text, kind) => notes.push([text, kind])
      try {
        fn()
      } finally {
        hud.toast = say
      }
      return notes
    },
    note: (text, kind) => hud.toast(text, kind),
    done: () => sfx.select(),
    snapshot: () => ({
      run: {
        money: st.money,
        earned: st.earned,
        goalTime: st.goalTime,
        delivered: st.delivered,
        grabbed: st.grabbed,
        stock: st.stock,
        hands: st.hands,
        helpers: st.helpers,
        heartsFound: st.heartsFound,
        minutes: st.minutes,
        dusks: st.dusks,
        won: st.won,
        freeIn: st.freeAt - time,
        hearts: hearts.map((h) => (h.m.visible ? 1 : 0)).join(''),
      },
      shop: shop.snapshot(),
      crew: penguin.snapshot(),
      night: night.snapshot(),
    }),
    apply: (s) => applyShared(s),
  })

  // A guest mirrors the host's shop.
  function applyShared(s) {
    const r = s.run
    if (r.stock !== st.stock) town.freezer.setStock(r.stock, r.stock / RUN.stock)
    if (r.hands !== st.hands) {
      const after = RUN.hands[r.hands + 1]
      town.freezer.pads.find((p) => p.id === 'hands')?.billboard.userData.set(after ? { price: money(after.price), done: false } : { price: 'MAX', done: true })
    }
    for (const p of town.freezer.pads) if (p.id !== 'hands' && r.helpers[p.id] && !st.helpers[p.id]) p.billboard.userData.set({ price: 'HIRED!', done: true })
    if (r.won && !st.won) awardWin(r.goalTime)
    const { freeIn, hearts: mask, won: _won, ...shared } = r
    Object.assign(st, shared, { helpers: { ...r.helpers }, freeAt: time + freeIn })
    hearts.forEach((h, i) => {
      const on = mask[i] === '1'
      if (!on && h.m.visible) h.back = time + RUN.heartRespawn
      h.m.visible = on
    })
    hud.setMoney(st.money)
    shop.apply(s.shop)
    penguin.apply(s.crew)
    night.apply(s.night)
  }

  function buildPickups() {
    const hg = heartGeometry()
    const hm = new MeshStandardMaterial({ color: '#ff3047', emissive: '#ff1030', emissiveIntensity: 0.35, roughness: 0.3 })
    hearts = RUN.hearts.map((p) => {
      const m = new Mesh(hg, hm)
      m.scale.setScalar(0.85)
      m.castShadow = true
      const y = (p.z > 28 && p.z < 68 && p.x > -46 && p.x < 48 ? LOT_TOP : 0) + 1.4
      m.position.set(OX + p.x, y, OZ + p.z)
      scene.add(m)
      return { ...p, m, y, back: 0 }
    })
    // Starter Pack stand: a glowing pad with cash, a heart and a blaster turning above it.
    const S = RUN.starterPos
    const g = new Group()
    g.position.set(OX + S.x, LOT_TOP, OZ + S.z)
    scene.add(g)
    const pad = new Mesh(GEO.cyl, mat('#ffffff', { emissive: '#ffe9a8', emissiveIntensity: 0.6 }))
    pad.scale.set(2.3, 0.18, 2.3)
    pad.position.y = 0.09
    pad.receiveShadow = true
    g.add(pad)
    const spin = new Group()
    spin.position.y = 2.2
    g.add(spin)
    const cash = new Mesh(GEO.box, mat('#36c24a', { roughness: 0.5 }))
    cash.scale.set(1.2, 0.55, 0.7)
    cash.position.set(-0.9, 0, 0)
    const band = new Mesh(GEO.box, mat('#ffd21f', { roughness: 0.4 }))
    band.scale.set(0.24, 0.6, 0.74)
    band.position.copy(cash.position)
    const heart = new Mesh(hg, hm)
    heart.scale.setScalar(0.55)
    heart.position.set(0.9, 0.2, 0)
    const gun = new Group()
    const gb = new Mesh(GEO.box, mat('#ffcd1c', { metalness: 0.6, roughness: 0.25 }))
    gb.scale.set(1.0, 0.35, 0.3)
    const gt = new Mesh(GEO.cyl, mat('#ffcd1c', { metalness: 0.6, roughness: 0.25 }))
    gt.scale.set(0.22, 0.4, 0.22)
    gt.position.set(0.1, 0.35, 0)
    const gg = new Mesh(GEO.box, mat('#1b1f3a'))
    gg.scale.set(0.22, 0.45, 0.24)
    gg.position.set(-0.2, -0.3, 0)
    gun.add(gb, gt, gg)
    gun.position.set(0, -0.15, 0.95)
    for (const o of [cash, band, heart, gb, gt, gg]) o.castShadow = true
    spin.add(cash, band, heart, gun)
    const price = ECONOMY.shop.find((i) => i.id === 'starter').price
    const bb = billboard('STARTER PACK', `${fmt(price)} Cash`, { top: '#ffb3d1', bottom: '#ff5fa8', rim: '#8a1d52', height: 2.4 })
    bb.position.y = 4.6
    g.add(bb)
    starter = { g, spin, bb, price, x: S.x, z: S.z, r: 2.8 }
  }

  // --- Run state -------------------------------------------------------------------------------
  function reset() {
    Object.assign(st, {
      money: UNLIMITED_MONEY ? UNLIMITED_AMOUNT : RUN.startMoney,
      earned: 0,
      goalTime: 0, // s into the run when RUN.goalMoney was reached, 0 = not yet
      delivered: 0,
      byHand: 0,
      grabbed: 0,
      carry: 0,
      hands: 0,
      helpers: { penguin: false, bear: false },
      helperT: { penguin: 0, bear: 0 },
      heartsFound: 0,
      stock: RUN.stock,
      minutes: RUN.clockStart,
      blasterUntil: 0,
      blasterReadyAt: 0,
      freeAt: 0,
      grabAt: 0,
      quest: 0,
      won: false, // goal reached at the first dusk (a chapter win)
      dusks: 0,
    })
    for (const ht of hearts) {
      ht.back = 0
      ht.m.visible = true
    }
    for (const p of town.freezer.pads) {
      if (p.id === 'hands') p.billboard.userData.set({ price: money(RUN.hands[1].price), done: false })
      else p.billboard.userData.set({ price: money(RUN.helpers[p.id].price), done: false })
    }
    starter.bb.userData.set(save.owned.starter ? { price: 'OWNED', done: true } : { price: `${fmt(starter.price)} Cash`, done: false })
    town.freezer.setStock(st.stock, 1)
    town.conveyor.reset()
    penguin.reset()
    shop.reset()
    night.reset()
    hud.setMoney(st.money, true)
  }

  const heartsNow = () => (save.items.hearts || 0) + st.heartsFound
  const blasterOn = () => (ex ? ex.blaster : time < st.blasterUntil)
  const capacity = () => (ex ? ex.cap : (shop ? shop.capacity() : RUN.hands[st.hands].cap) + (blasterOn() ? 2 : 0))
  const cubeMoney = (n) => Math.round(n * RUN.cubeValue * (1 + heartsNow() * RUN.heartBonus))
  const local = () => [player.position.x - OX, player.position.z - OZ]

  // --- Actions -----------------------------------------------------------------------------------
  function grab() {
    if (time < st.grabAt) return
    st.grabAt = time + RUN.grabCooldown * shop.grabSlow()
    if (coop.forward('grab')) return launchFlyer()
    if (st.stock <= 0) {
      sfx.error()
      hud.toast('The vault is empty!', 'bad')
      return
    }
    const cap = capacity()
    if (st.carry >= cap) {
      sfx.error()
      hud.toast(town.conveyor.owned ? 'Hands full! Put the ice on the belt' : 'Hands full! Take the ice to the ICE DROP', 'bad')
      return
    }
    const n = Math.min(blasterOn() ? 2 : 1, cap - st.carry, st.stock)
    st.carry += n
    st.stock -= n
    st.grabbed += n
    town.freezer.setStock(st.stock, st.stock / RUN.stock)
    sfx.select()
    hud.flashSlot(1)
    launchFlyer()
  }

  function deliver() {
    if (st.carry <= 0 || coop.forward('deliver')) return
    const gain = cubeMoney(st.carry)
    earn(gain)
    st.delivered += st.carry
    st.byHand += st.carry
    floatWorld(OX + DROP.x, 3, OZ + DROP.z, `+$${fmt(gain)}`)
    st.carry = 0
    sfx.coin(4)
  }

  // Ice Conveyor -------------------------------------------------------------------------------
  function buyConveyor() {
    if (town.conveyor.owned || coop.forward('buyConveyor') || !pay(RUN.conveyor.price)) return
    town.conveyor.build()
    sfx.buy()
    hud.toast('Ice Conveyor built! Put your ice on the belt', 'good')
  }
  function putOnBelt() {
    if (!town.conveyor.owned || st.carry <= 0 || coop.forward('putOnBelt')) return
    const p = ex?.pos ?? player.renderPosition
    town.conveyor.load(st.carry, p.x, p.y + 1.3, p.z)
    st.carry = 0
    sfx.whoosh()
  }
  function earn(gain) {
    st.money += gain
    st.earned += gain
    if (!st.goalTime && st.earned >= RUN.goalMoney) st.goalTime = Math.max(1, Math.round(time))
    hud.setMoney(st.money)
  }

  function pay(price) {
    if (st.money < price) {
      sfx.error()
      hud.toast(`You need ${money(price - st.money)} more`, 'bad')
      return false
    }
    coop.tell('spend', { n: price }) // a guest's purchase comes out of the team's money
    if (!UNLIMITED_MONEY) st.money -= price
    hud.setMoney(st.money, true)
    return true
  }

  function buyPad(p) {
    if (coop.forward('pad', { id: p.id })) return
    if (p.id === 'hands') {
      const next = RUN.hands[st.hands + 1]
      if (!next || !pay(next.price)) return
      st.hands++
      const after = RUN.hands[st.hands + 1]
      p.billboard.userData.set(after ? { price: money(after.price) } : { price: 'MAX', done: true })
      sfx.buy()
      hud.toast(`You can carry ${RUN.hands[st.hands].cap} ice now!`, 'good')
      return
    }
    if (st.helpers[p.id]) return
    const spec = RUN.helpers[p.id]
    if (!pay(spec.price)) return
    st.helpers[p.id] = true
    p.billboard.userData.set({ price: 'HIRED!', done: true })
    sfx.buy()
    if (p.id === 'penguin') {
      penguin.hire(p.x, p.z)
      hud.toast(`${spec.name} hired! It carries ice to the ${town.conveyor.owned ? 'belt' : 'ICE DROP'}`, 'good')
    } else hud.toast(`${spec.name} hired! +${spec.cubes} ice every ${spec.every}s`, 'good')
  }

  function buyStarter() {
    if (save.owned.starter) return
    if (!spend(starter.price)) {
      sfx.error()
      hud.toast(`You need ${fmt(starter.price - save.cash)} more Cash (earned in runs)`, 'bad')
      return
    }
    const item = ECONOMY.shop.find((i) => i.id === 'starter')
    for (const [k, n] of Object.entries(item.gives)) if (n) addItem(k, n)
    save.owned.starter = true
    changed('owned')
    starter.bb.userData.set({ price: 'OWNED', done: true })
    sfx.buy()
    hud.toast('Starter Pack! The Ice Blaster is free for you now', 'good')
  }

  function useSlot(n) {
    if (!active) return
    if (n === 1) {
      hud.flashSlot(1)
      return
    }
    if (blasterOn()) return
    if (time < st.blasterReadyAt) {
      sfx.error()
      hud.toast(`Ice Blaster recharging: ${Math.ceil(st.blasterReadyAt - time)}s`, 'bad')
      return
    }
    const owned = (save.items.blaster || 0) > 0
    if (!owned && !pay(RUN.blaster.price)) return
    st.blasterUntil = time + RUN.blaster.duration
    st.blasterReadyAt = st.blasterUntil + RUN.blaster.cooldown
    sfx.whoosh()
    hud.flashSlot(2)
    hud.toast('Ice Blaster! Double grabs and +2 carry for 60s', 'good')
  }

  function claimFree() {
    if (!active) return
    if (time < st.freeAt) {
      sfx.error()
      return
    }
    st.freeAt = time + RUN.freeCooldown
    if (coop.forward('free')) return
    earn(RUN.freeReward)
    sfx.coin(3)
    hud.toast(`Free ${money(RUN.freeReward)}!`, 'good')
  }

  function dropIce() {
    if (!active || (st.carry <= 0 && !shop.holdingShop) || shop.scooping) return
    st.carry = 0
    shop.drop()
    sfx.close()
    hud.toast('Dropped your ice', 'info')
  }

  function takeHeart(ht) {
    if (!ht?.m.visible) return
    ht.m.visible = false
    ht.back = time + RUN.heartRespawn
    st.heartsFound++
    sfx.padEnter()
    floatWorld(ht.m.position.x, ht.m.position.y + 1, ht.m.position.z, '+1 heart', 'heart')
    hud.toast(`Heart found! Ice sells for +${Math.round(heartsNow() * RUN.heartBonus * 100)}%`, 'good')
  }

  // What the player can do where they stand (the prompt), or null.
  let action = null
  function findAction() {
    const [lx, lz] = local()
    const na = night.findAction(lx, lz) // night repairs (power box, lot cable)
    if (na) return na
    const inFreezer = lz < -22.3 && Math.abs(lx) < 21
    if (inFreezer && Math.hypot(lx - PILE.x, lz - PILE.z) <= RUN.grabRange + shop.reach()) {
      const full = st.carry >= capacity()
      return {
        id: 'pile',
        text: st.stock <= 0 ? 'The vault is empty' : full ? `Hands full! Go to the ${town.conveyor.owned ? 'belt' : 'ICE DROP'}` : isTouch() ? 'Tap to grab ice' : 'Click to grab ice',
        key: 'E',
        disabled: full || st.stock <= 0,
        color: 'btn-blue',
        run: grab,
      }
    }
    // A sleeping penguin first: it naps on the belt's loading plate.
    const wa = penguin.wakeAction(lx, lz)
    if (wa) return wa
    if (Math.hypot(lx - DROP.x, lz - DROP.z) <= DROP.r) {
      if (st.carry > 0) return { id: 'drop', text: `Deliver ${st.carry} ice  +$${fmt(cubeMoney(st.carry))}`, color: 'btn-green', run: deliver }
      return { id: 'drop', text: 'Bring ice here to sell it', disabled: true, run: () => {} }
    }
    if (inLoadZone(lx, lz)) {
      if (!town.conveyor.owned) {
        const price = RUN.conveyor.price
        return { id: 'belt', text: `Buy Ice Conveyor  ${money(price)}`, color: st.money >= price ? 'btn-green' : 'btn-dark', run: buyConveyor }
      }
      if (st.carry > 0) return { id: 'belt', text: 'Put on belt', color: 'btn-yellow', run: putOnBelt }
      return { id: 'belt', text: 'Grab ice, then put it on the belt', disabled: true, run: () => {} }
    }
    const sa = shop.findAction(lx, lz) // inside the Scoop Shop
    if (sa) return sa
    const pa = penguin.findAction(lx, lz)
    if (pa) return pa
    for (const p of town.freezer.pads) {
      if (Math.hypot(lx - p.x, lz - p.z) > p.r) continue
      if (p.id === 'hands') {
        const next = RUN.hands[st.hands + 1]
        if (!next) return { id: p.id, text: 'Bigger Hands: maxed!', disabled: true, run: () => {} }
        return { id: p.id, text: `Bigger Hands: carry ${next.cap}  ${money(next.price)}`, color: st.money >= next.price ? 'btn-green' : 'btn-dark', run: () => buyPad(p) }
      }
      const spec = RUN.helpers[p.id]
      if (st.helpers[p.id]) return { id: p.id, text: p.id === 'penguin' && penguin.asleep ? `${spec.name} is napping!` : `${spec.name} is working!`, disabled: true, run: () => {} }
      return { id: p.id, text: `Hire ${spec.name}  ${money(spec.price)}`, color: st.money >= spec.price ? 'btn-green' : 'btn-dark', run: () => buyPad(p) }
    }
    if (Math.hypot(lx - starter.x, lz - starter.z) <= starter.r) {
      if (save.owned.starter) return { id: 'starter', text: 'Starter Pack: owned', disabled: true, run: () => {} }
      return { id: 'starter', text: `Buy Starter Pack  ${fmt(starter.price)} Cash`, color: save.cash >= starter.price ? 'btn-green' : 'btn-dark', run: buyStarter }
    }
    return null
  }
  // Penguin Helper ------------------------------------------------------------------------------
  // The penguin's ice reached the ICE DROP (before the belt is built): paid like yours.
  function penguinDrop(n, x, y, z) {
    if (ending) return
    const gain = cubeMoney(n)
    earn(gain)
    st.delivered += n
    floatWorld(x, y, z, `+$${fmt(gain)}`)
    sfx.coin(2)
  }
  function penguinTake(n) {
    if (ending || coop.guest || st.stock <= 0) return 0
    const k = Math.min(n, st.stock)
    st.stock -= k
    town.freezer.setStock(st.stock, st.stock / RUN.stock)
    return k
  }

  function act() {
    if (!active || !action || action.disabled) {
      if (action?.disabled) sfx.error()
      return
    }
    action.run()
  }

  onKey('KeyE', () => active && act())
  onKey('KeyQ', () => dropIce())
  onKey('KeyG', () => claimFree())
  onKey('Digit1', () => useSlot(1))
  onKey('Digit2', () => useSlot(2))
  // A left click on the world grabs while you stand at the pile (the reference's "Click to grab").
  canvas.addEventListener('pointerdown', (e) => {
    if (!active || e.pointerType !== 'mouse' || e.button !== 0) return
    if (action?.id === 'pile' || action?.id === 'wake' || action?.id === 'floor') act()
  })

  // --- Effects ------------------------------------------------------------------------------------
  function launchFlyer() {
    const f = flyers.find((k) => k.t >= 1)
    if (!f) return
    const [lx, lz] = local()
    // From the pile's surface toward the player.
    const dx = lx - PILE.x
    const dz = lz - PILE.z
    const d = Math.hypot(dx, dz) || 1
    f.from.set(OX + PILE.x + (dx / d) * 5, town.freezer.pile.top() * 0.6, OZ + PILE.z + (dz / d) * 5)
    f.t = 0
    f.m.visible = true
  }
  const v = new Vector3()
  function screenOf(x, y, z) {
    v.set(x, y, z).project(camera)
    if (v.z > 1) return null
    return [(v.x * 0.5 + 0.5) * window.innerWidth, (-v.y * 0.5 + 0.5) * window.innerHeight]
  }
  function floatWorld(x, y, z, text, cls) {
    const s = screenOf(x, y, z)
    if (s) hud.floatAt(s[0], s[1], text, cls)
  }

  // --- Quests ------------------------------------------------------------------------------------
  const pad = (id) => town.freezer.pads.find((p) => p.id === id)
  const pileTarget = () => [OX + PILE.x, town.freezer.pile.top() + 1.2, OZ + PILE.z]
  // Where to take carried ice: the belt's loading plate once it's built, if it is nearer
  // than the ICE DROP.
  const dropTarget = () => {
    if (town.conveyor.owned) {
      const [lx, lz] = local()
      const t = town.conveyor.loadTarget
      if (Math.hypot(t[0] - OX - lx, t[2] - OZ - lz) < Math.hypot(DROP.x - lx, DROP.z - lz)) return t
    }
    return [OX + DROP.x, 4.6, OZ + DROP.z]
  }
  const padTarget = (id) => {
    const p = pad(id)
    return [OX + p.x, 6.6, OZ + p.z]
  }
  let QUESTS = []
  const buildQuests = () => [
    { text: isTouch() ? 'Tap to grab ice cubes!' : 'Click to grab ice cubes!', kind: 'ice', done: () => st.grabbed > 0, target: pileTarget },
    ...shop.quests(pileTarget), // blend -> take ice cream -> tray -> scoop a cone -> serve
    { text: `Hire a Penguin Helper (${money(RUN.helpers.penguin.price)})`, kind: 'penguin', done: () => st.helpers.penguin, target: () => padTarget('penguin') },
    { text: `Get Bigger Hands (${money(RUN.hands[1].price)})`, kind: 'hand', done: () => st.hands > 0, target: () => padTarget('hands') },
    { text: `Buy the Ice Conveyor (${money(RUN.conveyor.price)})`, kind: 'belt', done: () => town.conveyor.owned, target: () => town.conveyor.loadTarget },
    { text: 'Find a heart: +5% ice money!', kind: 'heart', done: () => st.heartsFound > 0, target: nearestHeart },
    { text: `Hire the Polar Bear (${money(RUN.helpers.bear.price)})`, kind: 'bear', done: () => st.helpers.bear, target: () => padTarget('bear') },
  ]
  function nearestHeart() {
    const [lx, lz] = local()
    let best = null
    let bd = Infinity
    for (const ht of hearts) {
      if (!ht.m.visible) continue
      const d = Math.hypot(ht.x - lx, ht.z - lz)
      if (d < bd) {
        bd = d
        best = ht
      }
    }
    return best ? [OX + best.x, best.y + 1.6, OZ + best.z] : null
  }
  // The current quest (skipping any already done, e.g. hearts found early), or the goal.
  function questNow() {
    while (st.quest < QUESTS.length && QUESTS[st.quest].done()) {
      st.quest++
      if (st.quest > 0) {
        sfx.win()
        hud.toast('Quest complete!', 'good')
      }
    }
    if (st.quest < QUESTS.length) return { ...QUESTS[st.quest], index: st.quest }
    if (st.dusks > 0) {
      return {
        text: night.isNight ? `Survive the night! Earned ${money(st.earned)}` : `Keep the shop going! Earned ${money(st.earned)}`,
        kind: 'cash',
        target: () => shop.nextTarget(pileTarget),
        index: QUESTS.length,
      }
    }
    return {
      text: `Earn ${money(RUN.goalMoney)} before 6 PM: ${money(st.earned)}`,
      kind: st.earned >= RUN.goalMoney ? 'cone' : 'cash',
      target: () => shop.nextTarget(pileTarget),
      index: QUESTS.length,
    }
  }

  // --- Leave / results -------------------------------------------------------------------------
  function rewardCash() {
    return Math.floor(st.earned * RUN.cashRate)
  }
  function confirmLeave() {
    if (!active || ending) return
    const w = openWindow(hud.root, { title: 'Leave the run?', color: 'btn-red' })
    const body = h('div', 'rres', `
      <div class="row"><span class="ol">Cash for what you earned</span><span class="ol"><img src="${icon('cash', 64)}" alt="">${fmt(rewardCash())}</span></div>
      <div class="row"><span class="ol">${st.won ? 'Your chapter win is kept' : 'Leaving before 6 PM with the goal is not a win'}</span></div>`)
    const btns = h('div', 'btns')
    const stay = h('button', 'cbtn chk btn-green', '<span class="ol">STAY</span>')
    const go = h('button', 'cbtn chk btn-red', '<span class="ol">LEAVE</span>')
    tap(stay, () => w.close())
    tap(go, () => {
      w.close(true)
      finish('leave')
    })
    btns.append(stay, go)
    body.append(btns)
    w.body.append(body)
  }

  // 6 PM: the day's goal is judged (a chapter win, once) and the night shift begins.
  function dusk() {
    st.dusks++
    if (!st.won && st.earned >= RUN.goalMoney) awardWin(st.goalTime)
    night.dusk()
  }

  function awardWin(goalTime) {
    st.won = true
    save.wins = (save.wins || 0) + 1
    const id = runInfo?.chapter?.id ?? 1
    save.chapterWins[id] = (save.chapterWins[id] || 0) + 1
    // The lobby's FASTEST RUNS board: the quickest won run to the goal money.
    if (goalTime && (!save.bestRun || goalTime < save.bestRun)) save.bestRun = goalTime
    changed('wins')
    sfx.win()
    hud.toast(`GOAL REACHED! +${fmt(RUN.winBonus)} Cash win bonus`, 'good')
  }

  // The shift ends: LEAVE ('leave') or caught by a monster ('dead'). SHIFT OVER screen with the
  // Cash reward; COLLECT x2 costs run money (never premium currency).
  function finish(reason) {
    if (ending) return
    coop.leave()
    ending = true
    st.carry = 0
    closeWindow()
    hud.setPrompt(null)
    night.hud.hide()
    sfx.danger(0)
    const ss = shop.stats()
    const N = RUN.night
    const reward = rewardCash() + (st.won ? RUN.winBonus : 0) + night.nights * N.nightBonus
    const price = Math.ceil(Math.max(1, reward) * N.collectX2)
    const secs = Math.floor(time)
    sfx.shiftOver()
    // Caught: Boxity's death screen runs its countdown, and collecting waits for it.
    const death = reason === 'dead' ? bloxity.deathScreen() : null
    night.hud.shiftOver(
      {
        time: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
        cash: st.earned,
        served: ss.served,
        nights: night.nights,
        reward,
        x2Price: price,
        canX2: reward > 0 && st.money >= price,
        autoIn: N.autoCollect,
        dead: reason === 'dead',
        wins: st.won ? 'GOAL REACHED! Chapter win' : '',
      },
      (double) => {
        if (double === null || (double && st.money < price)) {
          sfx.error()
          hud.toast(reward > 0 ? `You need ${money(price - st.money)} more run money` : 'Nothing to double', 'bad')
          return false
        }
        if (death && !death.respawn()) return false
        if (double && !UNLIMITED_MONEY) st.money -= price
        const cash = double ? reward * 2 : reward
        if (cash > 0) addCash(cash)
        sfx.coin(double ? 8 : 5)
        if (double) sfx.buy()
        setTimeout(() => endRun(), 450)
        return true
      },
    )
  }

  function endRun() {
    if (!active) return
    bloxity.hideDeathScreen()
    coop.leave()
    active = false
    night.end()
    shop.setActive(false)
    closeWindow()
    hud.setPrompt(null)
    hud.setEdge(false)
    hud.show(false)
    town.freezer.arrow.visible = false
    for (const c of carried) c.visible = false
    lobbyHud.root.style.display = ''
    ctl?.cover?.('Back to the lobby!')
    const r = resolveRun
    resolveRun = null
    setTimeout(() => r?.(true), 450)
  }

  function respawn() {
    const s = RUN.spawn
    teleport(OX + s.x, s.y, OZ + s.z, RUN.spawnFacing)
    syncYawToPlayer()
  }

  // --- Footsteps (as in the lobby) ---
  let stride = 0
  let foot = false
  let wasGrounded = true
  let fallSpeed = 0
  let slow = 0

  return {
    get active() {
      return active
    },
    // The SHIFT OVER screen is up.
    get over() {
      return active && ending
    },
    // The run's live state (dev tools / tests: __game.run.state).
    get state() {
      return st
    },
    // The night shift (dev: __game.run.night.debug.trigger('stalker'), __game.run.dusk()).
    get night() {
      return night
    },
    // The Scoop Shop (dev: __game.run.shop.debug.scoop() fills the tray and starts scooping).
    get shop() {
      return shop
    },
    dusk: () => (st.minutes = RUN.clockEnd), // dev: jump the clock to 6 PM
    get coop() {
      return coop
    },
    respawn,
    // Called by the lobby when a party starts. Resolves (true) once the player is back.
    start(info, control) {
      if (!town) {
        town = buildTown(scene, { sun: lighting?.sun })
        buildPickups()
        penguin = createPenguinCrew({
          scene,
          conveyor: town.conveyor,
          takeIce: penguinTake,
          onDrop: penguinDrop,
          playerPos: () => player.renderPosition,
          pay,
          getMoney: () => st.money,
          hud,
          floatWorld,
          coop,
        })
        shop = createShopRun({
          scene,
          town,
          hud,
          camera,
          canvas,
          player,
          carryGroup,
          run: {
            get carry() {
              return st.carry
            },
            set carry(v) {
              st.carry = v
            },
            money: () => st.money,
            earn: (n, x, y, z) => {
              earn(n)
              if (x !== undefined) floatWorld(x, y, z, `+$${fmt(n)}`)
            },
            pay,
            lose: (n) => {
              st.money = Math.max(0, st.money - n)
              hud.setMoney(st.money, true)
            },
            heartsMult: () => 1 + heartsNow() * RUN.heartBonus,
            time: () => time,
            ex: () => ex,
            coop: () => coop,
            minutes: () => st.minutes,
            ending: () => ending,
            hands: () => st.hands,
          },
        })
        night = createNight({
          scene,
          town,
          hud,
          camera,
          sfx,
          lighting,
          run: {
            earn: (n, x, y, z) => {
              earn(n)
              floatWorld(x, y, z, `+$${fmt(n)}`)
            },
            time: () => time,
          },
          coop,
          setPower: (on) => shop.setPower(on),
          onDeath: () => finish('dead'),
        })
        QUESTS = buildQuests()
        penguin.onSleep(() => hud.toast('A penguin fell asleep! Go wake it up', 'bad'))
      }
      runInfo = info
      ctl = control
      ending = false
      time = 0
      coop.reset()
      reset()
      respawn()
      lobbyHud.root.style.display = 'none'
      hud.show(true)
      hud.setCarry(0, capacity())
      active = true
      shop.setActive(true)
      ctl?.reveal?.()
      hud.toast(`${info?.chapter?.place ?? 'Vault Freezer'} · shop opens!`, 'info')
      return new Promise((resolve) => {
        resolveRun = resolve
      })
    },
    update(dt) {
      if (!active) return
      time += dt
      // A guest's town is a mirror: nothing in it decides on its own.
      const mirror = coop.guest
      shop.setRemote(mirror)
      penguin.setRemote(mirror)
      night.setRemote(mirror)
      coop.update(dt, ending)
      town.update(dt, time)
      hud.update(dt)
      const [lx, lz] = local()
      if (player.position.y < -2.5) respawn() // never let the lobby's fall-respawn kick in

      // Clock: the shift ends at closing time.
      // Clock: 6 PM -> the night shift; 6 AM -> a night survived. The night and the early
      // morning run faster than the day.
      if (!ending && !mirror) {
        const fast = night.isNight || st.minutes < RUN.clockStart
        st.minutes += dt * (fast ? RUN.night.minutesPerSecond : RUN.minutesPerSecond)
        if (st.minutes >= 1440) st.minutes -= 1440
        if (!night.isNight && st.minutes >= RUN.clockEnd) dusk()
        else if (night.isNight && st.minutes >= RUN.night.nightEnd && st.minutes < RUN.clockEnd) night.dawn()
      }
      if (!ending) night.update(dt, time, lx, lz)

      // The Penguin Helper walks the ice to the belt (and naps now and then).
      penguin.update(dt, time, !ending)
      shop.update(dt)
      // The polar bear delivers on its own; the snow-patch penguins just dance once hired.
      for (const id of ['penguin', 'bear']) {
        const bodies = town.freezer.helpers[id]
        if (!st.helpers[id]) continue
        bodies.forEach((g, i) => {
          const b = g.userData.body
          b.position.y = Math.abs(Math.sin(time * 4 + i)) * 0.25
          b.rotation.z = Math.sin(time * 3 + i) * 0.06
          for (const name of ['flipL', 'flipR']) {
            const f = b.getObjectByName(name)
            if (f) f.rotation.x = Math.sin(time * 6 + (name === 'flipL' ? 0 : Math.PI)) * 0.6
          }
        })
        if (id === 'penguin' || mirror) continue
        const spec = RUN.helpers[id]
        st.helperT[id] += dt
        if (st.helperT[id] >= spec.every && st.stock > 0 && !ending) {
          st.helperT[id] = 0
          const n = Math.min(spec.cubes, st.stock)
          st.stock -= n
          st.delivered += n
          town.freezer.setStock(st.stock, st.stock / RUN.stock)
          const gain = cubeMoney(n)
          earn(gain)
          const g = bodies[0]
          floatWorld(g.position.x, g.position.y + 4.2, g.position.z, `+$${fmt(gain)}`)
        }
      }

      // Hearts: spin, collect on touch, come back after a while.
      for (const ht of hearts) {
        if (!ht.m.visible) {
          if (time >= ht.back) ht.m.visible = true
          continue
        }
        ht.m.rotation.y = time * 2
        ht.m.position.y = ht.y + Math.sin(time * 2.5 + ht.x) * 0.25
        if (Math.hypot(ht.x - lx, ht.z - lz) < 2.2 && player.position.y < ht.y + 2) {
          coop.tell('heart', { i: hearts.indexOf(ht) })
          takeHeart(ht)
        }
      }
      starter.spin.rotation.y = time * 1.2
      starter.spin.position.y = 2.2 + Math.sin(time * 2) * 0.2

      // Flying cubes from the pile into your hands.
      for (const f of flyers) {
        if (f.t >= 1) continue
        f.t = Math.min(1, f.t + dt / 0.32)
        f.to.set(player.renderPosition.x, player.renderPosition.y + 1.4, player.renderPosition.z)
        f.m.position.lerpVectors(f.from, f.to, f.t)
        f.m.position.y += Math.sin(f.t * Math.PI) * 2.2
        f.m.rotation.set(f.t * 6, f.t * 4, 0)
        if (f.t >= 1) f.m.visible = false
      }
      // The stack in your hands.
      const cap = capacity()
      carried.forEach((c, i) => (c.visible = i < st.carry))
      carryGroup.position.y = carryBaseY + Math.sin(time * 8) * (Math.hypot(player.velocity.x, player.velocity.z) > 1 ? 0.03 : 0)

      // Prompt.
      action = findAction()
      hud.setPrompt(action?.text ?? null, { disabled: !!action?.disabled, color: action?.color ?? 'btn-dark' })

      // Quest card + 3D arrow + edge arrow.
      const q = questNow()
      const napping = penguin.asleep
      hud.setQuest(napping ? 'Wake up your Penguin Helper!' : q.text, napping ? 'penguin' : q.kind, Math.min(q.index, QUESTS.length))
      const nt = night.target(lx, lz, night.isInside(lx, lz))
      const tgt = nt || (napping ? penguin.markerTargetFrom(lx, lz) : q.target())
      const arrow = town.freezer.arrow
      if (tgt) {
        arrow.visible = true
        arrow.position.set(tgt[0], tgt[1] + Math.sin(time * 3) * 0.3, tgt[2])
        arrow.rotation.y = time * 1.5
        v.set(tgt[0], tgt[1], tgt[2]).project(camera)
        const behind = v.z > 1
        const off = behind || Math.abs(v.x) > 0.92 || Math.abs(v.y) > 0.9
        if (off) {
          let dx = behind ? -v.x : v.x
          let dy = behind ? v.y : -v.y
          if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dx = 1
          // On an ellipse round the screen centre (like the reference: mid-height, clear of
          // the quest card, money and hotbar), pointing toward the objective.
          const W = window.innerWidth / 2
          const H = window.innerHeight / 2
          const a = Math.atan2(dy * H, dx * W)
          hud.setEdge(true, W + Math.cos(a) * W * 0.6, H + Math.sin(a) * H * 0.42, a)
        } else hud.setEdge(false)
      } else {
        arrow.visible = false
        hud.setEdge(false)
      }

      // HUD values (cheap; text only changes when they change).
      slow -= dt
      if (slow <= 0) {
        slow = 0.1
        hud.setClock(clockText(st.minutes), night.isNight)
        hud.setHearts(heartsNow())
        hud.setCarry(st.carry, cap)
        const freeLeft = st.freeAt - time
        hud.setFree(freeLeft <= 0, freeLeft <= 0 ? 'FREE' : `0:${String(Math.ceil(freeLeft)).padStart(2, '0')}`)
        hud.setBlaster({
          active: blasterOn(),
          left: st.blasterUntil - time,
          ready: time >= st.blasterReadyAt,
          cooldown: st.blasterReadyAt - time,
          price: RUN.blaster.price,
          owned: (save.items.blaster || 0) > 0,
        })
      }

      // Footsteps, jump and landing sounds.
      const speed = Math.hypot(player.velocity.x, player.velocity.z)
      if (player.grounded && speed > 1.5) {
        stride += speed * dt
        if (stride > (speed > 11 ? 2.4 : 1.9)) {
          stride = 0
          foot = !foot
          sfx.step(foot)
        }
      }
      if (!player.grounded) fallSpeed = Math.min(fallSpeed, player.velocity.y)
      if (wasGrounded && !player.grounded && player.velocity.y > 4) sfx.jump()
      if (!wasGrounded && player.grounded) {
        if (fallSpeed < -6) sfx.land(Math.min(1.5, -fallSpeed / 12))
        fallSpeed = 0
      }
      wasGrounded = player.grounded
    },
  }
}
