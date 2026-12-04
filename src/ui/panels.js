// The lobby's menus, all priced in Cash (never premium currency):
//   Shop, Daily rewards (HUD buttons), and the spot panels that open when you
//   stand on a spot: an upgrade pad, the CLASSES counter, the spin wheel.
import { AD_SPIN, ECONOMY, PHYSICS } from '../config.js'
import { adsAvailable, showRewarded } from '../bloxity.js'
import { addItem, applyServer, changed, onChange, save, spend, upgradeLevel, upgradePrice } from '../save.js'
import { buySpin, requestAdSpin, requestDaily, requestSpin, rewardNow, serverRewards } from '../net/net.js'
import { sfx } from '../audio.js'
import { cashHTML, fmt, h, icon, openWindow, tap } from './hud.js'

const ITEM_ICON = { starter: 'blaster', heart: 'heart', revive: 'revive', spin: 'spin', blaster: 'blaster' }
const BASE_WALK = PHYSICS.walkSpeed
const BASE_SPRINT = PHYSICS.sprintSpeed

// Walk Speed upgrade: applied to the player controller's speeds.
export function applyStats() {
  const bonus = upgradeLevel('speed') * ECONOMY.speedPerLevel
  PHYSICS.walkSpeed = BASE_WALK + bonus
  PHYSICS.sprintSpeed = BASE_SPRINT + bonus
}

// Grants a shop/wheel item bundle.
function grant(gives) {
  for (const [k, n] of Object.entries(gives)) {
    if (!n) continue
    addItem(k, n)
    // A stored account's spins are counted by the server: tell it about the ones just paid for.
    if (k === 'spins' && serverRewards()) for (let i = 0; i < n; i++) buySpin()
  }
}

export function createPanels(hud, fx) {
  const root = hud.root
  // Something affordable and unbought in the shop -> "!" badge.
  const shopHasNew = () => ECONOMY.shop.some((it) => !(it.once && save.owned[it.id]) && save.cash >= it.price && it.once)
  const refreshBadge = () => hud.setShopBadge(shopHasNew())
  onChange(refreshBadge)
  refreshBadge()

  // Spend with feedback; returns whether it went through.
  function pay(price, btn) {
    if (!spend(price)) {
      sfx.error()
      hud.toast(`Need ${fmt(price - save.cash)} more Cash`, 'bad')
      btn?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 250 })
      return false
    }
    return true
  }

  // --- Shop -----------------------------------------------------------------------------------
  function openShop(highlight = null) {
    const w = openWindow(root, { title: 'SHOP', color: 'btn-yellow' })
    const grid = h('div', 'grid')
    w.body.append(grid)
    const draw = () => {
      grid.innerHTML = ''
      for (const it of ECONOMY.shop) {
        const owned = it.once && save.owned[it.id]
        const isStarter = it.id === 'starter'
        const card = h('div', `card chk ${isStarter ? 'btn-purple' : 'btn-blue'}${owned ? ' done' : ''}${highlight === it.id ? ' hl' : ''}`)
        const count = it.gives.hearts ? save.items.hearts : it.gives.revives ? save.items.revives : it.gives.spins ? save.items.spins : 0
        card.innerHTML = `${!it.once && count ? `<span class="own ol">x${count}</span>` : ''}<div class="art"><img src="${icon(ITEM_ICON[it.id], 128)}" alt=""></div><span class="nm ol">${it.name}</span><span class="ds ol">${it.desc}</span>`
        const btn = h('button', `price cbtn chk ${owned ? 'btn-grey' : 'btn-green'}`, owned ? '<span class="ol">OWNED</span>' : cashHTML(it.price))
        btn.disabled = !!owned
        tap(btn, () => {
          if (!pay(it.price, btn)) return
          if (it.once) save.owned[it.id] = true
          grant(it.gives)
          changed('owned')
          sfx.buy()
          fx.burst()
          hud.toast(`Bought ${it.name}!`, 'good')
          draw()
        })
        card.append(btn)
        grid.append(card)
      }
    }
    draw()
    const note = h('div', 'note ol', 'Earn Cash from runs, Daily rewards and the Free Spin wheel.')
    w.body.append(note)
  }

  // --- Daily ----------------------------------------------------------------------------------
  const now = () => rewardNow()
  function dailyState() {
    const since = (now() - save.dailyAt) / 1000
    const ready = !save.dailyAt || since >= ECONOMY.dailyCooldown
    const broken = save.dailyAt && since >= ECONOMY.dailyReset
    const day = broken ? 0 : save.dailyStreak % ECONOMY.daily.length
    return { ready, day, left: Math.max(0, ECONOMY.dailyCooldown - since) }
  }
  function openDaily() {
    const w = openWindow(root, { title: 'DAILY REWARDS', color: 'btn-green' })
    const grid = h('div', 'grid')
    const foot = h('div', 'win-foot')
    const claim = h('button', 'cbtn chk btn-green')
    foot.append(claim)
    w.body.append(grid, foot)
    const draw = () => {
      const st = dailyState()
      grid.innerHTML = ''
      ECONOMY.daily.forEach((amt, i) => {
        const done = i < st.day || (i === st.day && !st.ready)
        const today = i === st.day && st.ready
        const card = h('div', `card chk ${i === 6 ? 'btn-purple' : 'btn-blue'}${done ? ' done' : ''}${today ? ' today' : ''}`)
        card.innerHTML = `<span class="nm ol">Day ${i + 1}</span><div class="art"><img src="${icon('cash', 128)}" alt=""></div><span class="nm ol">${fmt(amt)}</span>${done ? '<span class="ds ol">Claimed</span>' : ''}`
        grid.append(card)
      })
      claim.disabled = !st.ready
      claim.className = `cbtn chk ${st.ready ? 'btn-green' : 'btn-grey'}`
      claim.innerHTML = st.ready ? `<span class="ol">CLAIM ${fmt(ECONOMY.daily[st.day])}</span>` : `<span class="ol">Next in ${clock(st.left)}</span>`
    }
    let claiming = false
    tap(claim, async () => {
      const st = dailyState()
      if (!st.ready || claiming) return
      let day = st.day
      if (serverRewards()) {
        claiming = true
        const r = await requestDaily()
        claiming = false
        if (typeof r.dailyAt === 'number') applyServer({ dailyAt: r.dailyAt, dailyStreak: r.dailyStreak })
        if (!r.ok) {
          sfx.error()
          hud.toast(r.reason === 'locked' ? 'Not ready yet' : 'Could not claim, try again', 'bad')
          return draw()
        }
        day = r.day
      } else {
        save.dailyStreak = day + 1
        save.dailyAt = now()
      }
      const amt = ECONOMY.daily[day]
      const [x, y] = hud.centreOf(claim)
      hud.flyCoins(x, y, 10)
      setTimeout(() => addItem('cash', amt), 700)
      sfx.win()
      fx.burst()
      hud.toast(`+${fmt(amt)} Cash!`, 'good')
      changed('daily')
      draw()
    })
    draw()
    const timer = setInterval(() => (w.el.isConnected ? draw() : clearInterval(timer)), 1000)
  }

  // --- Upgrade spot ---------------------------------------------------------------------------
  function openUpgrade(u, onClose) {
    const w = openWindow(root, { title: u.name.toUpperCase(), color: colorClass(u.id), side: true, onClose })
    w.el.style.width = 'min(26em, calc(100vw - 1.5em))'
    const draw = () => {
      const lvl = upgradeLevel(u.id)
      const maxed = lvl >= u.max
      const price = upgradePrice(u, lvl)
      w.body.innerHTML = ''
      const box = h('div', `upg ${colorClass(u.id)}`)
      box.innerHTML = `<div class="art"><img src="${icon(u.icon, 128)}" alt=""></div>
        <div class="info"><span class="lv ol">Level ${lvl} / ${u.max}</span>
        <span class="chg ol">${maxed ? `${u.value(lvl)} MAX` : `${u.value(lvl)} → ${u.value(lvl + 1)}`}</span>
        <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div></div>`
      const foot = h('div', 'win-foot')
      const buy = h('button', `cbtn chk ${maxed ? 'btn-grey' : 'btn-green'}`, maxed ? '<span class="ol">MAXED</span>' : `<span class="ol">UPGRADE</span>${cashHTML(price)}`)
      buy.disabled = maxed
      tap(buy, () => {
        if (!pay(price, buy)) return
        save.upgrades[u.id] = lvl + 1
        changed('upgrades')
        applyStats()
        sfx.buy()
        fx.burst()
        fx.refreshCards()
        hud.toast(`${u.name} ${u.value(lvl + 1)}!`, 'good')
        draw()
      })
      foot.append(buy)
      w.body.append(box, foot)
    }
    draw()
    return w
  }
  const colorClass = (id) => ({ money: 'btn-green', health: 'btn-red', speed: 'btn-blue', bonus: 'btn-purple' })[id]

  // --- Classes counter ------------------------------------------------------------------------
  function openClasses(onClose) {
    const w = openWindow(root, { title: 'CLASSES', color: 'btn-purple', side: true, onClose })
    w.el.style.width = 'min(34em, calc(100vw - 1em))'
    const total = ECONOMY.classes.reduce((a, c) => a + c.weight, 0)
    const reel = h('div', 'reel')
    const cards = ECONOMY.classes.map((c, i) => {
      const card = h('button', 'card chk')
      card.style.setProperty('--top', c.color)
      card.style.setProperty('--bot', shade(c.color))
      card.style.setProperty('--rim', '#1b1f3a')
      card.innerHTML = `<div class="art"><img src="${icon(['run', 'heart', 'revive', 'cone', 'up'][i % 5], 96)}" alt=""></div><span class="nm ol">${c.name}</span><span class="rar ol">${c.rarity}</span><span class="odds ol">${((c.weight / total) * 100).toFixed(0)}%</span>`
      tap(card, () => {
        if (spinning) return
        if (!save.classesOwned[c.id]) {
          sfx.error()
          hud.toast('Spin to unlock this class', 'bad')
          return
        }
        save.cls = c.id
        changed('class')
        sfx.select()
        draw()
      })
      reel.append(card)
      return card
    })
    const foot = h('div', 'win-foot')
    const spin = h('button', 'cbtn chk btn-green', `<span class="ol">SPIN</span>${cashHTML(ECONOMY.classSpinPrice)}`)
    foot.append(spin)
    const note = h('div', 'note ol')
    w.body.append(reel, foot, note)
    let spinning = false
    const draw = () => {
      cards.forEach((card, i) => {
        const c = ECONOMY.classes[i]
        card.classList.toggle('locked', !save.classesOwned[c.id])
        card.classList.toggle('equipped', save.cls === c.id)
      })
      const eq = ECONOMY.classes.find((c) => c.id === save.cls)
      note.textContent = eq ? `Equipped: ${eq.name}. Tap an unlocked class to equip it.` : 'Spin for a random class! Rarer classes have stronger perks.'
    }
    tap(spin, async () => {
      if (spinning || !pay(ECONOMY.classSpinPrice, spin)) return
      spinning = true
      spin.disabled = true
      // Weighted pick, then a slowing highlight that lands on it.
      let r = Math.random() * total
      const pick = ECONOMY.classes.findIndex((c) => (r -= c.weight) < 0)
      const n = cards.length
      const steps = n * 3 + pick
      for (let s = 0; s <= steps; s++) {
        cards.forEach((c) => c.classList.remove('lit'))
        cards[s % n].classList.add('lit')
        sfx.wheelTick(1 - s / steps)
        await wait(60 + Math.pow(s / steps, 3) * 320)
      }
      const c = ECONOMY.classes[pick]
      const fresh = !save.classesOwned[c.id]
      save.classesOwned[c.id] = true
      save.cls = c.id
      changed('class')
      sfx.win()
      fx.burst()
      hud.toast(fresh ? `New class: ${c.name}!` : `${c.name} again — equipped!`, 'good')
      spinning = false
      spin.disabled = false
      draw()
    })
    draw()
    return w
  }

  // --- Spin wheel -----------------------------------------------------------------------------
  function wheelState() {
    const since = (rewardNow() - save.wheelAt) / 1000
    return { free: !save.wheelAt || since >= ECONOMY.wheelCooldown, left: Math.max(0, ECONOMY.wheelCooldown - since) }
  }
  function openWheel(wheel, onClose) {
    const w = openWindow(root, { title: 'FREE SPIN!', color: 'btn-orange', side: true, onClose })
    w.el.style.width = 'min(26em, calc(100vw - 1.5em))'
    const info = h('div', 'wheel-info')
    w.body.append(info)
    let spinning = false
    const spinPrice = ECONOMY.shop.find((i) => i.id === 'spin').price
    // Built once, updated in place (rebuilding every second would eat taps).
    const line = h('div', 'big ol')
    const res = h('div', '')
    const row = h('div', 'row')
    const spinBtn = h('button', 'cbtn chk btn-green')
    spinBtn.style.height = '2.8em'
    const buy = h('button', 'cbtn chk btn-yellow', `<span class="ol">+1</span>${cashHTML(spinPrice)}`)
    Object.assign(buy.style, { height: '2.8em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3em' })
    buy.querySelector('img').style.width = '1.4em'
    tap(buy, () => {
      if (spinning || !pay(spinPrice, buy)) return
      grant({ spins: 1 })
      sfx.buy()
      draw()
    })
    tap(spinBtn, () => doSpin(wheelState().free))
    row.append(spinBtn, buy)
    info.append(line, res, row)
    // Watch an ad for a spin: only where Boxity can serve one.
    const ad = h('button', 'cbtn chk btn-purple', `<span class="ol">WATCH AD: +${AD_SPIN.spins} SPIN</span>`)
    Object.assign(ad.style, { height: '2.8em', width: '100%', marginTop: '0.5em' })
    let watching = false
    if (adsAvailable()) info.append(ad)
    tap(ad, async () => {
      if (spinning || watching) return
      watching = true
      ad.disabled = true
      const r = await showRewarded(AD_SPIN.placement)
      let ok = r.status === 'completed'
      if (ok && serverRewards()) ok = (await requestAdSpin(r.rewardToken)).ok // the server checks the token
      else if (ok) addItem('spins', AD_SPIN.spins)
      watching = false
      ad.disabled = false
      if (ok) sfx.win()
      else sfx.error()
      hud.toast(ok ? `+${AD_SPIN.spins} spin!` : r.status === 'completed' ? 'Could not add the spin' : 'No reward this time, try again later', ok ? 'good' : 'bad')
      if (w.el.isConnected) draw()
    })
    const draw = () => {
      const st = wheelState()
      line.textContent = spinning ? 'Spinning...' : st.free ? 'Your free spin is ready!' : `Free spin in ${clock(st.left)}`
      const can = !spinning && (st.free || save.items.spins > 0)
      spinBtn.className = `cbtn chk ${can ? 'btn-green' : 'btn-grey'}`
      const label = `<span class="ol">${st.free ? 'SPIN FREE' : `SPIN (${save.items.spins || 0} left)`}</span>`
      if (spinBtn.innerHTML !== label) spinBtn.innerHTML = label
      spinBtn.disabled = !can
      buy.disabled = spinning
    }
    // The browser's own spin (guests, offline): uses the spin up and picks a weighted segment
    // (weight defaults to 1).
    function localSpin(free) {
      if (free) save.wheelAt = Date.now()
      else if (save.items.spins > 0) save.items.spins -= 1
      else return null
      changed('wheel')
      const total = ECONOMY.wheel.reduce((a, s) => a + (s.weight ?? 1), 0)
      let r = Math.random() * total
      return { index: ECONOMY.wheel.findIndex((s) => (r -= s.weight ?? 1) < 0) }
    }
    async function doSpin(free) {
      if (spinning || wheel.spinning()) return
      const online = serverRewards()
      spinning = true
      res.innerHTML = ''
      draw()
      // A stored account's spin is used up and rolled by the server.
      const roll = online ? await requestSpin() : localSpin(free)
      if (!roll || (online && !roll.ok)) {
        spinning = false
        if (typeof roll?.spins === 'number') applyServer({ spins: roll.spins, wheelAt: roll.wheelAt })
        sfx.error()
        hud.toast(roll?.reason === 'none' ? 'No spins left' : 'Could not spin, try again', 'bad')
        return draw()
      }
      sfx.whoosh()
      await wheel.spinTo(roll.index, (speed) => sfx.wheelTick(speed))
      const s = ECONOMY.wheel[roll.index]
      // The server has already counted a won spin.
      if (online) applyServer({ spins: roll.spins, wheelAt: roll.wheelAt })
      if (!online || s.kind !== 'spins') addItem(s.kind, s.amount)
      sfx.win()
      fx.burst(wheel)
      const label = s.kind === 'cash' ? `${fmt(s.amount)} Cash` : s.kind === 'hearts' ? 'a Heart' : s.kind === 'revives' ? 'a Revive' : 'an extra Spin'
      res.innerHTML = `<div class="result-pop ol"><img src="${icon(s.kind === 'cash' ? 'cash' : s.kind === 'hearts' ? 'heart' : s.kind === 'revives' ? 'revive' : 'spin', 96)}" alt="">You won ${label}!</div>`
      spinning = false
      if (w.el.isConnected) draw()
      else hud.toast(`Wheel: you won ${label}!`, 'good')
    }
    draw()
    const timer = setInterval(() => (w.el.isConnected ? draw() : clearInterval(timer)), 1000)
    return w
  }

  return { openShop, openDaily, openUpgrade, openClasses, openWheel, dailyState, wheelState }
}

export function clock(s) {
  s = Math.max(0, Math.floor(s))
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
function shade(hex) {
  const n = parseInt(hex.slice(1), 16)
  const f = (v) => Math.round(v * 0.62)
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`
}
