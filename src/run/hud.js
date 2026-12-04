// The run's HUD, laid out like the reference: quest card + FREE button (top centre),
// hearts + clock + LEAVE (top right), money (left), carry counter + hotbar (bottom
// centre), Drop (bottom right), the interaction prompt over the hotbar, a centre
// reticle, a waypoint arrow at the screen edge when the objective is off screen, and
// floating "+$" numbers. Shares the lobby's look (.hud base, .ol, .chk, .cbtn) and
// scales the same way (em off --ui). Every control is a tap target (touch) and a key.
import './hud.css'
import * as bloxity from '../bloxity.js'
import { icon, h, tap } from '../ui/hud.js'
import { drawFace, paintIce } from './paint.js'
import { makeCanvas } from '../lobby/paint.js'

const fmt = (n) => Math.round(n).toLocaleString('en-US')

// Small canvas icons as data URLs (cached).
const cache = new Map()
function faceIcon(kind, size = 96) {
  const key = kind + size
  if (!cache.has(key)) {
    const c = makeCanvas(size, size)
    const ctx = c.getContext('2d')
    if (kind === 'ice') {
      const ice = paintIce(64)
      ctx.save()
      ctx.translate(size / 2, size / 2)
      ctx.rotate(-0.2)
      ctx.beginPath()
      ctx.roundRect(-size * 0.34, -size * 0.34, size * 0.68, size * 0.68, size * 0.12)
      ctx.clip()
      ctx.drawImage(ice, -size * 0.34, -size * 0.34, size * 0.68, size * 0.68)
      ctx.restore()
      ctx.save()
      ctx.translate(size / 2, size / 2)
      ctx.rotate(-0.2)
      ctx.beginPath()
      ctx.roundRect(-size * 0.34, -size * 0.34, size * 0.68, size * 0.68, size * 0.12)
      ctx.lineWidth = size * 0.06
      ctx.strokeStyle = '#7fc2ec'
      ctx.stroke()
      ctx.restore()
    } else if (kind === 'sun' || kind === 'moon') {
      ctx.translate(size / 2, size / 2)
      if (kind === 'sun') {
        ctx.fillStyle = '#ffb800'
        for (let i = 0; i < 10; i++) {
          ctx.rotate(Math.PI / 5)
          ctx.beginPath()
          ctx.moveTo(-size * 0.08, -size * 0.3)
          ctx.lineTo(0, -size * 0.47)
          ctx.lineTo(size * 0.08, -size * 0.3)
          ctx.fill()
        }
        ctx.beginPath()
        ctx.arc(0, 0, size * 0.27, 0, Math.PI * 2)
        ctx.fillStyle = '#ffd21f'
        ctx.fill()
        ctx.lineWidth = size * 0.04
        ctx.strokeStyle = '#e08a00'
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2)
        ctx.fillStyle = '#ffe9a8'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(size * 0.14, -size * 0.1, size * 0.28, 0, Math.PI * 2)
        ctx.globalCompositeOperation = 'destination-out'
        ctx.fill()
      }
    } else drawFace(ctx, kind, size / 2, size / 2 + size * 0.04, size * 0.82)
    cache.set(key, c.toDataURL())
  }
  return cache.get(key)
}

// The anomaly alert's eye: white eyeball, red iris, dark pupil.
function eyeIcon(size = 128) {
  const key = 'eye' + size
  if (!cache.has(key)) {
    const c = makeCanvas(size, size)
    const ctx = c.getContext('2d')
    const m = size / 2
    ctx.beginPath()
    ctx.moveTo(size * 0.06, m)
    ctx.quadraticCurveTo(m, size * 0.08, size * 0.94, m)
    ctx.quadraticCurveTo(m, size * 0.92, size * 0.06, m)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = size * 0.06
    ctx.strokeStyle = '#1b1f3a'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(m, m, size * 0.2, 0, Math.PI * 2)
    ctx.fillStyle = '#e3262e'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(m, m, size * 0.09, 0, Math.PI * 2)
    ctx.fillStyle = '#1b1f3a'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(m - size * 0.06, m - size * 0.07, size * 0.04, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    cache.set(key, c.toDataURL())
  }
  return cache.get(key)
}

export function createRunHud({ onFree, onLeave, onSlot, onDrop, onPrompt }) {
  const root = h('div', 'hud run-hud')
  root.style.display = 'none'
  document.body.appendChild(root)

  // --- Top centre: quest card and the FREE button ---
  const quest = h('div', 'rq', `<span class="rq-ico"><img alt=""></span><span class="rq-body"><span class="rq-txt ol"></span><span class="rq-dots"></span></span>`)
  const questIco = quest.querySelector('img')
  const questTxt = quest.querySelector('.rq-txt')
  const dotsEl = quest.querySelector('.rq-dots')
  const dots = []
  for (let i = 0; i < 7; i++) {
    const d = h('i')
    dotsEl.append(d)
    dots.push(d)
  }
  const ensureDots = (n) => {
    while (dots.length < n) {
      const d = h('i')
      dotsEl.append(d)
      dots.push(d)
    }
    dots.forEach((d, i) => (d.style.display = i < n ? '' : 'none'))
    dotsEl.classList.toggle('many', n > 8)
  }
  const free = h('button', 'rfree cbtn chk btn-green', `<span class="lbl ol">FREE</span><span class="key">G</span>`)
  tap(free, onFree)
  const top = h('div', 'rtop')
  top.append(quest, free)

  // --- Top right: hearts, clock, leave ---
  const hearts = h('div', 'rhearts', `<img src="${icon('heart', 96)}" alt=""><span class="n ol">x0</span>`)
  const clock = h('div', 'rclock', `<img alt=""><span class="t ol">9:50 AM</span>`)
  const clockIco = clock.querySelector('img')
  const leave = h('button', 'rleave cbtn chk btn-red', `<span class="ol">LEAVE</span>`)
  tap(leave, onLeave)
  const right = h('div', 'rright')
  const row = h('div', 'rrow')
  row.append(hearts, clock)
  // The first anomaly of a run: "ANOMALY! Report Emergency!" with its patience bar.
  const anom = h('div', 'ranom', `<span class="ranom-eye"><img src="${eyeIcon()}" alt=""></span><span class="ranom-body"><span class="ranom-t ol">ANOMALY!</span><span class="ranom-s ol">Report Emergency!</span><span class="ranom-bar"><i></i><b class="ol">0s</b></span></span>`)
  const anomFill = anom.querySelector('.ranom-bar i')
  const anomLeft = anom.querySelector('.ranom-bar b')
  right.append(row, anom, leave)

  // --- Left: money ---
  const money = h('div', 'rmoney', `<img src="${icon('cash', 128)}" alt=""><span class="v ol">0</span>`)
  const moneyVal = money.querySelector('.v')

  // --- Bottom: carry counter, hotbar, prompt, drop ---
  const carry = h('div', 'rcarry ol', '0/2')
  const slot1 = h('button', 'rslot sel', `<span class="num">1</span><img src="${faceIcon('hand', 128)}" alt="">`)
  const slot2 = h('button', 'rslot blaster', `<span class="num">2</span><span class="timer ol">60s</span><img src="${icon('blaster', 128)}" alt=""><span class="price ol">$40</span>`)
  tap(slot1, () => onSlot(1))
  tap(slot2, () => onSlot(2))
  const bar = h('div', 'rbar')
  bar.append(slot1, slot2)
  const bottom = h('div', 'rbottom')
  const prompt = h('button', 'rprompt cbtn chk btn-dark', `<span class="key">E</span><span class="ptxt ol"></span>`)
  const promptTxt = prompt.querySelector('.ptxt')
  const promptKey = prompt.querySelector('.key')
  tap(prompt, () => onPrompt(), false)
  bottom.append(prompt, carry, bar)
  const drop = h('button', 'rdrop', `<span class="key">Q</span><span class="ol">Drop</span>`)
  tap(drop, onDrop)

  const reticle = h('div', 'rreticle')
  const edge = h('div', 'redge', '<svg viewBox="0 0 64 64"><path d="M8 22h26V8l24 24-24 24V42H8z" fill="#ffd21f" stroke="#1b1f3a" stroke-width="5" stroke-linejoin="round"/></svg>')
  const toasts = h('div', 'rtoasts')
  const floats = h('div', 'rfloats')
  // --- Shop: progress bar (blending / scooping), tub + cone chips, scoop mode, alarm ---
  const pbar = h('div', 'rpbar chk', `<div class="t ol"></div><div class="track"><i></i></div>`)
  const pbarT = pbar.querySelector('.t')
  const pbarFill = pbar.querySelector('i')
  top.append(pbar)
  const tubChip = h('div', 'rchip tub', `<img src="${faceIcon('tub', 96)}" alt=""><span class="ol">x0</span>`)
  const coneChip = h('div', 'rchip cone', `<img src="${faceIcon('cone', 96)}" alt=""><span class="ol">x0</span>`)
  const chipRow = h('div', 'rchips')
  bottom.insertBefore(chipRow, carry)
  chipRow.append(tubChip, carry, coneChip)
  const scoopExit = h('button', 'rscoopx cbtn chk btn-red', `<span class="ol">LEAVE</span><span class="key">X</span>`)
  const scoopHint = h('div', 'rscoophint', `<div class="chev"></div><div class="chev"></div><div class="chev"></div><div class="hand"><svg viewBox="0 0 64 64"><path d="M26 30V10a5 5 0 0110 0v16l12 3a6 6 0 014 7l-3 14a10 10 0 01-10 8H33a10 10 0 01-8-4L14 41a5 5 0 017-7z" fill="#fff" stroke="#1b1f3a" stroke-width="4" stroke-linejoin="round"/></svg></div>`)
  let scoopExitFn = null
  tap(scoopExit, () => scoopExitFn?.())
  const alarmEl = h('div', 'ralarm')
  root.append(top, right, money, bottom, drop, reticle, edge, toasts, floats, scoopExit, scoopHint, alarmEl)

  // --- Scale + Boxity reserved areas (same rules as the lobby HUD) ---
  let reserved = []
  function layout() {
    const w = window.innerWidth
    const hgt = window.innerHeight
    const ui = Math.max(0.62, Math.min(1.3, Math.min(w / 1150, hgt / 760)))
    root.style.setProperty('--ui', ui.toFixed(3))
    root.classList.toggle('portrait', hgt > w)
    root.classList.toggle('short', hgt <= 500 && w > hgt)
    const tb = reserved.find((a) => a.id === 'toolbar')
    const qw = quest.offsetWidth / 2 + 8
    root.classList.toggle('narrow', !!tb && tb.left + tb.width > w / 2 - qw)
    root.style.setProperty('--toolbar-h', `${tb ? tb.top + tb.height : 60}px`)
  }
  bloxity.onReservedAreas((areas) => {
    reserved = areas
    layout()
  })
  window.addEventListener('resize', layout)

  // --- Live values ---
  let shownMoney = 0
  let moneyTarget = 0
  let lastQuest = ''
  function bump(el) {
    el.classList.remove('bump')
    void el.offsetWidth
    el.classList.add('bump')
  }

  return {
    root,
    show(on) {
      root.style.display = on ? '' : 'none'
      if (on) layout()
    },
    setMoney(v, instant = false) {
      if (v > moneyTarget && !instant) {
        const p = h('span', 'plus ol', `+$${fmt(v - moneyTarget)}`)
        money.append(p)
        setTimeout(() => p.remove(), 1000)
        bump(money)
      }
      moneyTarget = v
      if (instant) {
        shownMoney = v
        moneyVal.textContent = `$${fmt(v)}`
      }
    },
    // Progress bar under the quest card: text = null hides it.
    setBar(text, frac = 0) {
      pbar.classList.toggle('on', !!text)
      if (!text) return
      if (pbarT.textContent !== text) pbarT.textContent = text
      pbarFill.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`
    },
    // What's in your hands besides ice: tubs of ice cream and finished cones.
    setChips(tubs, cones, coneColor = '#ff9fc0') {
      tubChip.classList.toggle('on', tubs > 0)
      coneChip.classList.toggle('on', cones > 0)
      const tt = `x${tubs}`
      const ct = `x${cones}`
      if (tubChip.lastChild.textContent !== tt) {
        tubChip.lastChild.textContent = tt
        if (tubs > 0) bump(tubChip)
      }
      if (coneChip.lastChild.textContent !== ct) {
        coneChip.lastChild.textContent = ct
        if (cones > 0) bump(coneChip)
      }
      coneChip.style.setProperty('--cc', coneColor)
    },
    scoopMode(on, { onExit = null, hint = false } = {}) {
      root.classList.toggle('scooping', on)
      scoopExitFn = onExit
      scoopHint.classList.toggle('on', on && hint)
      if (on && hint) setTimeout(() => scoopHint.classList.remove('on'), 4500)
    },
    setAlarm(on) {
      alarmEl.classList.toggle('on', on)
    },
    // a = { left (s), frac (0..1 patience left) } or null to hide.
    setAnomalyAlert(a) {
      anom.classList.toggle('on', !!a)
      if (!a) return
      const txt = `${a.left}s`
      if (anomLeft.textContent !== txt) anomLeft.textContent = txt
      anomFill.style.width = `${Math.max(0, Math.min(1, a.frac)) * 100}%`
    },
    setHearts(n) {
      hearts.querySelector('.n').textContent = `x${n}`
      hearts.classList.toggle('empty', n <= 0)
    },
    setClock(text, night) {
      clock.querySelector('.t').textContent = text
      const want = faceIcon(night ? 'moon' : 'sun', 96)
      if (clockIco.getAttribute('src') !== want) clockIco.src = want
    },
    setQuest(text, kind, done, total = 7) {
      ensureDots(total)
      if (text !== lastQuest) {
        lastQuest = text
        questTxt.textContent = text
        bump(quest)
      }
      const want = ['heart', 'cone', 'cash'].includes(kind) ? icon(kind, 96) : faceIcon(kind, 96)
      if (questIco.getAttribute('src') !== want) questIco.src = want
      dots.forEach((d, i) => {
        d.className = i < done ? 'q-done' : i === done && done < total ? 'q-now' : '' // (not .cur: the lobby's currency pill)
      })
    },
    setFree(ready, text) {
      free.classList.toggle('btn-green', ready)
      free.classList.toggle('btn-grey', !ready)
      free.querySelector('.lbl').textContent = text
    },
    setCarry(n, cap) {
      carry.textContent = `${n}/${cap}`
      carry.classList.toggle('full', n >= cap)
      drop.classList.toggle('on', n > 0)
    },
    setBlaster({ active, left, ready, price, owned, cooldown }) {
      slot2.classList.toggle('active', active)
      slot2.classList.toggle('cool', !active && !ready)
      slot2.querySelector('.timer').textContent = active ? `${Math.ceil(left)}s` : cooldown > 0 ? `${Math.ceil(cooldown)}s` : '60s'
      slot2.querySelector('.price').textContent = owned ? 'FREE' : `$${price}`
    },
    flashSlot(n) {
      const s = n === 1 ? slot1 : slot2
      bump(s)
    },
    // text = null hides it. key: 'E' or 'Click'. disabled: shown but greyed.
    setPrompt(text, { key = 'E', disabled = false, color = 'btn-dark' } = {}) {
      if (!text) {
        prompt.classList.remove('on')
        return
      }
      prompt.classList.add('on')
      prompt.classList.toggle('off', disabled)
      for (const c of ['btn-dark', 'btn-green', 'btn-blue', 'btn-yellow', 'btn-red']) prompt.classList.toggle(c, c === color)
      if (promptTxt.textContent !== text) promptTxt.textContent = text
      promptKey.textContent = key
    },
    // Edge arrow: angle (radians, screen space, 0 = right) or null to hide; pos in px.
    setEdge(on, x = 0, y = 0, angle = 0) {
      edge.classList.toggle('on', on)
      if (on) edge.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${angle}rad)`
    },
    toast(text, kind = 'info') {
      const t = h('div', `toast chk ol ${kind}`, text)
      toasts.append(t)
      setTimeout(() => t.remove(), 2900)
      while (toasts.children.length > 3) toasts.firstChild.remove()
    },
    // A "+$3" number rising from a screen point.
    floatAt(x, y, text, cls = '') {
      const f = h('span', `rfloat ol ${cls}`, text)
      f.style.left = `${x}px`
      f.style.top = `${y}px`
      floats.append(f)
      setTimeout(() => f.remove(), 1100)
    },
    update(dt) {
      if (shownMoney !== moneyTarget) {
        const step = Math.max(1, Math.abs(moneyTarget - shownMoney) * Math.min(1, dt * 8))
        shownMoney = shownMoney < moneyTarget ? Math.min(moneyTarget, shownMoney + step) : Math.max(moneyTarget, shownMoney - step)
        moneyVal.textContent = `$${fmt(shownMoney)}`
      }
    },
  }
}
