// Panels for the in-shop board and the Flavor Machine (all priced in run money $; nothing
// is ever sold for premium currency):
//   Shop   Kitchen tab: Blend Speed, Multi Scoop, Cash Boost (this run)
//          Tools tab:   Bucket, Vacuum, Golden Vacuum, Diamond Vacuum (LIMITED: worldwide
//                       stock from the game server) - kept between runs, equip one
//   Perks  pick one of three (+ a cursed trade-off) at opening, noon and 3 PM; free reroll
//   Flavors pick what the Flavor Machine makes (buy a flavour once per run)
// Each panel is a ui/hud.js window; it re-renders itself after every purchase.
import { RUN } from '../config.js'
import { h, openWindow, tap } from '../ui/hud.js'
import { makeCanvas } from '../lobby/paint.js'
import { claimLimited, limitedStock } from '../net/limited.js'
import { FLAVORS, FLAVOR_IDS } from './line.js'

const fmt = (n) => Math.round(n).toLocaleString('en-US')
const money = (n) => `$${fmt(n)}`

// --- Card icons (canvas, cached) -------------------------------------------------------------
const icons = new Map()
function ic(kind, color = '#ffffff') {
  const key = kind + color
  if (icons.has(key)) return icons.get(key)
  const s = 128
  const c = makeCanvas(s, s)
  const x = c.getContext('2d')
  x.translate(s / 2, s / 2)
  x.lineJoin = 'round'
  x.lineWidth = 7
  x.strokeStyle = '#1b1f3a'
  const path = (pts, fill) => {
    x.beginPath()
    pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)))
    x.closePath()
    x.fillStyle = fill
    x.fill()
    x.stroke()
  }
  const circ = (cx, cy, r, fill) => {
    x.beginPath()
    x.arc(cx, cy, r, 0, Math.PI * 2)
    x.fillStyle = fill
    x.fill()
    x.stroke()
  }
  if (kind === 'bolt') path([[8, -50], [-30, 6], [-4, 6], [-14, 50], [30, -10], [4, -10]], '#ffd21f')
  else if (kind === 'scoops') {
    for (const sx of [-1, 1]) {
      x.save()
      x.rotate(sx * 0.5)
      x.fillStyle = '#e3262e'
      x.fillRect(-7, 0, 14, 44)
      x.strokeRect(-7, 0, 14, 44)
      circ(0, -12, 20, '#f6ecd6')
      x.restore()
    }
  } else if (kind === 'coins') {
    for (let i = 0; i < 4; i++) {
      x.beginPath()
      x.ellipse(-16, 34 - i * 14, 26, 10, 0, 0, Math.PI * 2)
      x.fillStyle = '#ffc21f'
      x.fill()
      x.stroke()
    }
    path([[14, 40], [14, -2], [0, -2], [26, -40], [52, -2], [38, -2], [38, 40]], '#36c24a')
  } else if (kind === 'bucket') {
    x.beginPath()
    x.arc(0, -16, 34, Math.PI, 0)
    x.stroke()
    path([[-38, -14], [-28, 42], [28, 42], [38, -14]], '#c9ccd3')
    x.fillStyle = '#ff7fb0'
    x.fillRect(-34, 10, 68, 10)
  } else if (kind === 'vacuum') {
    path([[-50, -26], [-10, -14], [-10, 14], [-50, 26]], color)
    x.fillStyle = '#1b1f3a'
    x.fillRect(-10, -12, 48, 24)
    path([[8, 12], [24, 12], [30, 46], [14, 46]], color)
    circ(36, -2, 16, color)
  } else if (kind === 'cash') {
    path([[-44, -22], [44, -22], [44, 22], [-44, 22]], '#36c24a')
    circ(0, 0, 13, '#7cf05c')
    path([[34, -30], [50, -46], [50, -30]], '#36c24a')
  } else if (kind === 'magnet') {
    x.lineWidth = 22
    x.strokeStyle = '#1b1f3a'
    x.beginPath()
    x.arc(0, 0, 28, Math.PI, 0, true)
    x.stroke()
    x.lineWidth = 14
    x.strokeStyle = '#2f7fe8'
    x.beginPath()
    x.arc(0, 0, 28, Math.PI, 0, true)
    x.stroke()
    x.fillStyle = '#e3262e'
    x.fillRect(-38, -22, 20, 22)
    x.fillRect(18, -22, 20, 22)
  } else if (kind === 'run') {
    circ(10, -34, 12, '#e3262e')
    path([[-8, -18], [16, -18], [12, 10], [30, 36], [18, 42], [-2, 16], [-20, 40], [-32, 32], [-12, 4]], '#e3262e')
  } else if (kind === 'clock') {
    circ(0, 0, 40, '#ffffff')
    x.beginPath()
    x.moveTo(0, 0)
    x.lineTo(0, -26)
    x.moveTo(0, 0)
    x.lineTo(18, 10)
    x.stroke()
  } else if (kind === 'bag') {
    path([[-34, -14], [34, -14], [30, 44], [-30, 44]], '#8a4fe0')
    x.beginPath()
    x.arc(0, -14, 20, Math.PI, 0)
    x.stroke()
    x.fillStyle = '#b37cff'
    x.fillRect(-18, 8, 36, 18)
  } else if (kind === 'cone') {
    path([[-22, 0], [0, 52], [22, 0]], '#e0a050')
    circ(-10, -12, 18, color)
    circ(12, -12, 18, color)
    circ(0, -30, 18, color)
  }
  const url = c.toDataURL()
  icons.set(key, url)
  return url
}

const pips = (n, of) => `<div class="pips">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`
function card({ name, icon, bg, pipsHTML = '', desc = '', tag = '', eq = false, cls = '' }, btnText, btnColor, onClick) {
  const el = h('div', `card ${cls}`, `${tag ? `<span class="tag ol">${tag}</span>` : ''}${eq ? '<span class="tag eq ol">Equipped</span>' : ''}<div class="nm ol">${name}</div><div class="ic"><img src="${icon}" alt=""></div>${pipsHTML}<div class="ds ol">${desc}</div>`)
  if (bg) el.style.setProperty('--bg', bg)
  const b = h('button', `cbtn chk ${btnColor}`, `<span class="ol">${btnText}</span>`)
  if (onClick) tap(b, onClick, false)
  else b.disabled = true
  el.append(b)
  return el
}

// ctx: { root, money(), pay(price) -> bool, st (run state), save, saveChanged(), sfx, toast(text, kind),
//        applyTools(), perkOffer() -> [ids], rerollPerks(), pickPerk(id), line }
export function openShop(ctx, tab = 'kitchen') {
  const w = openWindow(ctx.root, { title: 'Shop', color: 'btn-orange' })
  w.el.classList.add('spanel')
  const tabs = h('div', 'tabs')
  const kitchenBtn = h('button', 'tab cbtn chk', '<span class="ol">Kitchen</span>')
  const toolsBtn = h('button', 'tab cbtn chk', '<span class="ol">Tools</span>')
  tabs.append(kitchenBtn, toolsBtn)
  const cards = h('div', 'cards')
  w.body.append(tabs, cards)
  let cur = tab
  let stock = null
  const render = () => {
    kitchenBtn.className = `tab cbtn chk ${cur === 'kitchen' ? 'btn-purple' : 'btn-grey'}`
    toolsBtn.className = `tab cbtn chk ${cur === 'tools' ? 'btn-purple' : 'btn-grey'}`
    const kn = kitchenAffordable(ctx)
    kitchenBtn.querySelector('.badge')?.remove()
    if (kn && cur !== 'kitchen') kitchenBtn.append(h('span', 'badge ol', String(kn)))
    cards.replaceChildren()
    if (cur === 'kitchen') renderKitchen(ctx, cards, render)
    else renderTools(ctx, cards, render, () => stock, (s) => (stock = s))
  }
  tap(kitchenBtn, () => {
    cur = 'kitchen'
    render()
  })
  tap(toolsBtn, () => {
    cur = 'tools'
    render()
  })
  render()
  limitedStock(RUN.tools.diamond.limited.id, RUN.tools.diamond.limited.total).then((s) => {
    stock = s
    if (cur === 'tools') render()
  })
  return w
}

function kitchenAffordable(ctx) {
  let n = 0
  for (const [id, k] of Object.entries(RUN.shop.kitchen)) {
    const lvl = ctx.st.kitchen[id]
    if (lvl < k.prices.length && ctx.money() >= k.prices[lvl]) n++
  }
  return n
}

function renderKitchen(ctx, cards, rerender) {
  const K = RUN.shop.kitchen
  const blend = (l) => `${RUN.shop.blendTimes[l].toFixed(1)}s`
  const defs = {
    blendSpeed: { icon: ic('bolt'), bg: 'linear-gradient(#ffcf6a, #ff9f2e)', d: (l) => (l < K.blendSpeed.prices.length ? `${blend(l)} → ${blend(l + 1)}` : blend(l)) },
    multiScoop: { icon: ic('scoops'), bg: 'linear-gradient(#ff8f9a, #e3343e)', d: (l) => (l < K.multiScoop.prices.length ? `x${l + 1} → x${l + 2}` : `x${l + 1}`) },
    cashBoost: { icon: ic('coins'), bg: 'linear-gradient(#9ff07c, #3cb84a)', d: (l) => (l < K.cashBoost.prices.length ? `x${K.cashBoost.mult[l]} → x${K.cashBoost.mult[l + 1]}` : `x${K.cashBoost.mult[l]}`) },
  }
  for (const [id, k] of Object.entries(K)) {
    const lvl = ctx.st.kitchen[id]
    const max = lvl >= k.prices.length
    const price = k.prices[lvl]
    const can = !max && ctx.money() >= price
    const def = defs[id]
    cards.append(
      card({ name: k.name, icon: def.icon, bg: def.bg, pipsHTML: pips(lvl, k.prices.length), desc: def.d(lvl) }, max ? 'MAX' : money(price), max ? 'btn-grey' : can ? 'btn-green' : 'btn-grey', max ? null : () => {
        if (!ctx.pay(price)) return
        ctx.st.kitchen[id]++
        ctx.sfx.buy()
        ctx.toast(`${k.name} upgraded!`, 'good')
        ctx.onKitchen?.(id)
        rerender()
      }),
    )
  }
}

function renderTools(ctx, cards, rerender, getStock, setStock) {
  const T = RUN.tools
  const tools = ctx.save.tools
  const look = {
    bucket: { icon: ic('bucket'), bg: 'linear-gradient(#9ff07c, #3cb84a)' },
    vacuum: { icon: ic('vacuum', '#5aa7f5'), bg: 'linear-gradient(#8fd8ff, #3a8fe8)' },
    golden: { icon: ic('vacuum', '#ffcd1c'), bg: 'linear-gradient(#ffe766, #ffb800)' },
    diamond: { icon: ic('vacuum', '#bff4ff'), bg: 'linear-gradient(#a8e6ff, #4a7dff)' },
  }
  for (const [id, t] of Object.entries(T)) {
    const owned = tools.owned[id] !== undefined
    const lvl = owned ? tools.owned[id] : -1
    const equipped = tools.equipped === id
    const nextLvl = lvl + 1
    const maxed = owned && nextLvl >= t.levels.length
    const carry = owned ? t.levels[lvl] : t.levels[0]
    const desc = owned && !maxed ? `Carry ${carry} → ${t.levels[nextLvl]}` : `Carry ${carry}`
    let tag = ''
    let pipsHTML = t.levels.length > 1 ? pips(owned ? lvl + 1 : 0, t.levels.length) : ''
    const stock = t.limited ? getStock() : null
    if (t.limited) {
      tag = 'LIMITED'
      pipsHTML = `<div class="ds ol" style="color:#ffe766">${stock ? `${fmt(stock.left)}/${fmt(stock.total)} LEFT` : '…'}</div>`
    }
    let btnText
    let color = 'btn-green'
    let onClick = null
    if (!owned) {
      const price = t.prices[0]
      btnText = money(price)
      if (ctx.money() < price) color = 'btn-grey'
      if (t.limited && stock && stock.left <= 0) {
        btnText = 'SOLD OUT'
        color = 'btn-grey'
      } else
        onClick = async () => {
          if (ctx.money() < price) {
            ctx.pay(price) // shows "you need $x more"
            return
          }
          if (t.limited) {
            const r = await claimLimited(t.limited.id, t.limited.total)
            if (!r.ok && r.reason !== 'soldOut') {
              ctx.sfx.error()
              ctx.toast('Could not reach the stock, try again', 'bad')
              return
            }
            if (!r.ok) {
              ctx.sfx.error()
              ctx.toast('Sold out worldwide!', 'bad')
              setStock({ ...(getStock() || { total: t.limited.total }), left: 0 })
              rerender()
              return
            }
            setStock({ ...(getStock() || { total: t.limited.total }), left: r.left })
          }
          if (!ctx.pay(price)) return
          tools.owned[id] = 0
          tools.equipped = id
          ctx.saveChanged()
          ctx.sfx.buy()
          ctx.sfx.win()
          ctx.toast(`${t.name}! You can carry ${t.levels[0]} now`, 'good')
          ctx.applyTools()
          rerender()
        }
    } else if (!equipped) {
      btnText = 'Equip'
      onClick = () => {
        tools.equipped = id
        ctx.saveChanged()
        ctx.sfx.select()
        ctx.applyTools()
        rerender()
      }
    } else if (!maxed) {
      const price = t.prices[nextLvl]
      btnText = money(price)
      if (ctx.money() < price) color = 'btn-grey'
      onClick = () => {
        if (!ctx.pay(price)) return
        tools.owned[id] = nextLvl
        ctx.saveChanged()
        ctx.sfx.buy()
        ctx.toast(`${t.name} level ${nextLvl + 1}: carry ${t.levels[nextLvl]}`, 'good')
        ctx.applyTools()
        rerender()
      }
    } else {
      btnText = 'MAX'
      color = 'btn-grey'
    }
    cards.append(card({ name: t.name, icon: look[id].icon, bg: look[id].bg, pipsHTML, desc, tag, eq: equipped && owned }, btnText, color, onClick))
  }
}

// --- Perks --------------------------------------------------------------------------------------
export function openPerks(ctx) {
  const w = openWindow(ctx.root, { title: 'PERKS', color: 'btn-yellow' })
  w.el.classList.add('spanel')
  const render = () => {
    w.body.replaceChildren()
    const offer = ctx.st.perkOffer
    const sub = h('div', 'sub ol', offer ? '★ NEW PERK EVERY MORNING! ★' : 'Your next perk comes at noon and at 3 PM')
    const cards = h('div', 'cards')
    const bgs = ['linear-gradient(#ffe766, #ffb800)', 'linear-gradient(#9ff07c, #3cb84a)', 'linear-gradient(#8fd8ff, #3a8fe8)']
    if (offer) {
      offer.forEach((id, i) => {
        const p = RUN.perks.list[id]
        const lvl = ctx.st.perks.filter((x) => x === id).length
        cards.append(card({ name: p.name, icon: ic(p.icon), bg: bgs[i % 3], pipsHTML: pips(lvl, p.max), desc: p.text }, 'PICK', 'btn-green', () => ctx.pickPerk(id) && (render(), w.close())))
      })
      for (const [id, p] of Object.entries(RUN.perks.cursed)) {
        const taken = ctx.st.perks.includes(id)
        cards.append(card({ name: p.name, icon: ic(p.icon), cls: 'cursed', tag: 'CURSED', desc: `${p.text}<br><span class="bad">${p.bad}</span>` }, taken ? 'TAKEN' : 'TAKE IT', taken ? 'btn-grey' : 'btn-red', taken ? null : () => ctx.pickPerk(id) && (render(), w.close())))
      }
    }
    const foot = h('div', 'foot')
    const slots = h('div', 'slots', '<span class="ol">YOUR PERKS</span>')
    for (let i = 0; i < 3; i++) {
      const id = ctx.st.perks[i]
      const p = id && (RUN.perks.list[id] || RUN.perks.cursed[id])
      slots.append(h('i', '', p ? `<img src="${ic(p.icon)}" alt="" title="${p.name}">` : ''))
    }
    foot.append(slots)
    if (offer) {
      const rr = h('button', `reroll cbtn chk ${ctx.st.perkRerolled ? 'btn-grey' : 'btn-blue'}`, `<span class="ol">${ctx.st.perkRerolled ? 'REROLLED' : 'FREE REROLL'}</span>`)
      if (!ctx.st.perkRerolled)
        tap(rr, () => {
          ctx.rerollPerks()
          render()
        })
      foot.append(rr)
    }
    w.body.append(sub, cards, foot)
  }
  render()
  return w
}

// --- Flavors ------------------------------------------------------------------------------------
export function openFlavors(ctx) {
  const w = openWindow(ctx.root, { title: 'Flavors', color: 'btn-green' })
  w.el.classList.add('spanel')
  const render = () => {
    w.body.replaceChildren()
    const ls = ctx.line.state
    const cards = h('div', 'cards')
    for (const id of FLAVOR_IDS) {
      const f = FLAVORS[id]
      const owned = ls.flavorsOwned[id]
      const making = ls.flavorSel === id
      let text
      let color
      let onClick = null
      if (making) {
        text = 'MAKING'
        color = 'btn-yellow'
      } else if (owned) {
        text = 'SELECT'
        color = 'btn-blue'
        onClick = () => {
          ctx.line.setFlavor(id)
          ctx.sfx.select()
          ctx.toast(`The machine makes ${f.name} now!`, 'good')
          render()
        }
      } else {
        text = money(f.price)
        color = ctx.money() >= f.price ? 'btn-green' : 'btn-grey'
        onClick = () => {
          if (!ctx.pay(f.price)) return
          ls.flavorsOwned[id] = true
          ctx.line.setFlavor(id)
          ctx.sfx.buy()
          ctx.sfx.win()
          ctx.toast(`${f.name} unlocked: sells for x${f.mult}!`, 'good')
          render()
        }
      }
      cards.append(card({ name: f.name, icon: ic('cone', f.cream), bg: `linear-gradient(${f.bg[0]}, ${f.bg[1]})`, desc: `x${f.mult} VALUE` }, text, color, onClick))
    }
    w.body.append(h('div', 'sub ol', 'Pick what the machine makes!'), cards)
  }
  render()
  return w
}
