// The lobby HUD: top banner, Cash/Wins counters with inventory chips, the Starter
// Pack card, Daily + Shop buttons, sound toggles, the big PLAY! button, toasts and
// the window shell every menu uses. Layout rules (Boxity, CLAUDE.md): the top-left
// toolbar + chat are Boxity's, so the left column starts under them
// (bloxity.onReservedAreas), and on narrow phones the banner drops under the toolbar.
import './hud.css'
import { COARSE_POINTER, ECONOMY } from '../config.js'
import * as bloxity from '../bloxity.js'
import { onChange, save } from '../save.js'
import { audioPrefs, onAudioPrefs, sfx, toggleMusic, toggleSfx } from '../audio.js'
import { drawIcon, makeCanvas } from '../lobby/paint.js'

// --- Icons: drawn once on a canvas, used as <img> data URLs ------------------------------
const iconCache = new Map()
export function icon(kind, size = 128) {
  const key = kind + size
  if (!iconCache.has(key)) {
    const c = makeCanvas(size, size)
    const ctx = c.getContext('2d')
    if (kind === 'calendar') drawCalendar(ctx, size)
    else if (kind === 'cart') drawCart(ctx, size)
    else if (kind === 'blaster') drawBlaster(ctx, size)
    else if (kind === 'trophy') drawTrophy(ctx, size)
    else if (kind === 'crown') drawCrown(ctx, size)
    else drawIcon(ctx, kind, size / 2, size / 2, size * 0.92)
    iconCache.set(key, c.toDataURL())
  }
  return iconCache.get(key)
}
function drawCalendar(ctx, s) {
  const u = s / 100
  ctx.lineJoin = 'round'
  ctx.lineWidth = 6 * u
  ctx.strokeStyle = '#1b1f3a'
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.roundRect(12 * u, 18 * u, 76 * u, 70 * u, 10 * u)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e8364b'
  ctx.beginPath()
  ctx.roundRect(12 * u, 18 * u, 76 * u, 22 * u, [10 * u, 10 * u, 0, 0])
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#1b1f3a'
  for (const x of [30, 70]) ctx.fillRect((x - 3) * u, 10 * u, 6 * u, 16 * u)
  drawStar(ctx, 50 * u, 62 * u, 17 * u, '#ffd21f')
}
function drawStar(ctx, x, y, r, col) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fillStyle = col
  ctx.fill()
  ctx.lineWidth = r * 0.22
  ctx.strokeStyle = '#a86a00'
  ctx.stroke()
}
function drawCart(ctx, s) {
  const u = s / 100
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#1b1f3a'
  ctx.lineWidth = 6 * u
  ctx.beginPath()
  ctx.moveTo(6 * u, 22 * u)
  ctx.lineTo(20 * u, 22 * u)
  ctx.lineTo(30 * u, 70 * u)
  ctx.lineTo(82 * u, 70 * u)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(22 * u, 30 * u)
  ctx.lineTo(92 * u, 30 * u)
  ctx.lineTo(84 * u, 62 * u)
  ctx.lineTo(29 * u, 62 * u)
  ctx.closePath()
  ctx.fillStyle = '#e8364b'
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = 3 * u
  for (let x = 38; x < 86; x += 12) {
    ctx.beginPath()
    ctx.moveTo(x * u, 33 * u)
    ctx.lineTo((x - 2) * u, 59 * u)
    ctx.stroke()
  }
  for (const x of [36, 76]) {
    ctx.beginPath()
    ctx.arc(x * u, 82 * u, 8 * u, 0, Math.PI * 2)
    ctx.fillStyle = '#3a3f4c'
    ctx.fill()
    ctx.lineWidth = 5 * u
    ctx.strokeStyle = '#1b1f3a'
    ctx.stroke()
  }
}
function drawBlaster(ctx, s) {
  const u = s / 100
  ctx.lineJoin = 'round'
  ctx.lineWidth = 5 * u
  ctx.strokeStyle = '#123f8a'
  const part = (x, y, w, h, r, col) => {
    ctx.beginPath()
    ctx.roundRect(x * u, y * u, w * u, h * u, r * u)
    ctx.fillStyle = col
    ctx.fill()
    ctx.stroke()
  }
  part(48, 52, 16, 34, 6, '#2f7fe8') // grip
  part(10, 36, 80, 22, 10, '#6fc3ff') // body
  part(4, 40, 14, 14, 4, '#2f7fe8') // nozzle
  part(40, 14, 28, 26, 12, '#bfe6ff') // tank
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillRect(20 * u, 40 * u, 40 * u, 5 * u)
}
function drawTrophy(ctx, s) {
  const u = s / 100
  ctx.lineJoin = 'round'
  ctx.lineWidth = 6 * u
  ctx.strokeStyle = '#a86a00'
  ctx.fillStyle = '#ffd21f'
  ctx.beginPath()
  ctx.moveTo(26 * u, 14 * u)
  ctx.lineTo(74 * u, 14 * u)
  ctx.quadraticCurveTo(74 * u, 62 * u, 50 * u, 64 * u)
  ctx.quadraticCurveTo(26 * u, 62 * u, 26 * u, 14 * u)
  ctx.fill()
  ctx.stroke()
  for (const sx of [-1, 1]) {
    ctx.beginPath()
    ctx.arc((50 + sx * 26) * u, 30 * u, 11 * u, sx > 0 ? -Math.PI / 2 : Math.PI / 2, sx > 0 ? Math.PI / 2 : (3 * Math.PI) / 2)
    ctx.stroke()
  }
  ctx.fillRect(44 * u, 62 * u, 12 * u, 14 * u)
  ctx.beginPath()
  ctx.roundRect(28 * u, 76 * u, 44 * u, 12 * u, 4 * u)
  ctx.fill()
  ctx.stroke()
}
function drawCrown(ctx, s) {
  const u = s / 100
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(10 * u, 80 * u)
  ctx.lineTo(6 * u, 26 * u)
  ctx.lineTo(32 * u, 50 * u)
  ctx.lineTo(50 * u, 14 * u)
  ctx.lineTo(68 * u, 50 * u)
  ctx.lineTo(94 * u, 26 * u)
  ctx.lineTo(90 * u, 80 * u)
  ctx.closePath()
  ctx.fillStyle = '#ffd21f'
  ctx.fill()
  ctx.lineWidth = 7 * u
  ctx.strokeStyle = '#a86a00'
  ctx.stroke()
  for (const x of [30, 50, 70]) {
    ctx.beginPath()
    ctx.arc(x * u, 66 * u, 6 * u, 0, Math.PI * 2)
    ctx.fillStyle = x === 50 ? '#e8364b' : '#3fb8ff'
    ctx.fill()
  }
}

// --- DOM helpers -------------------------------------------------------------------------
export function h(tag, cls = '', html = '') {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html) e.innerHTML = html
  return e
}
// A tap handler that fires on pointerup inside (no 300 ms delay, no ghost click).
export function tap(el, fn, sound = true) {
  el.addEventListener('click', (e) => {
    e.stopPropagation()
    if (el.disabled) return
    if (sound) sfx.click()
    fn(e)
  })
  return el
}
export const fmt = (n) => Math.round(n).toLocaleString('en-US')
export const cashHTML = (n) => `<img src="${icon('cash', 64)}" alt=""><span class="ol">${fmt(n)}</span>`
// The player's portrait (Bloxity pfp, else a cone).
export const portrait = () => bloxity.getPfp() || icon('cone', 96)

// Releases the mouse when a menu needs clicking.
export function freeCursor() {
  if (document.pointerLockElement) document.exitPointerLock?.()
}

const X_ICON = `<svg viewBox="0 0 100 100"><path d="M28 28 L72 72 M72 28 L28 72" stroke="#3b0606" stroke-width="20" stroke-linecap="round" transform="translate(-2 5)"/><path d="M28 28 L72 72 M72 28 L28 72" stroke="#fff" stroke-width="18" stroke-linecap="round"/></svg>`
const NOTE_ICON = '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path class="slash" d="M3 3l18 18"/></svg>'
const SPEAKER_ICON = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/><path class="slash" d="M3 3l18 18"/></svg>'

// --- HUD -------------------------------------------------------------------------------------
export function createHud({ onPlay, onShop, onDaily, onStarter }) {
  const root = h('div', 'hud')
  document.body.appendChild(root)

  // Banner.
  const banner = h('div', 'hud-banner', `<span class="ico"><img src="${icon('cone', 96)}" alt=""></span><span class="txt ol"></span>`)
  const bannerTxt = banner.querySelector('.txt')
  // Left column.
  const left = h('div', 'hud-left')
  const cash = h('div', 'cur', `<img src="${icon('cash', 128)}" alt=""><span class="val ol">0</span>`)
  const wins = h('div', 'cur', `<img src="${icon('trophy', 128)}" alt=""><span class="val ol">0</span>`)
  const inv = h('div', 'inv')
  const chips = {}
  for (const [k, ic] of [['hearts', 'heart'], ['revives', 'revive'], ['spins', 'spin']]) {
    chips[k] = h('div', 'chip', `<img src="${icon(ic, 64)}" alt=""><span class="ol">x0</span>`)
    inv.append(chips[k])
  }
  const starter = h('div', 'starter', `
    <div class="art"><div class="rays"></div>
      <img src="${icon('blaster', 128)}" style="left:1.2em;top:0.9em;width:5em" alt="">
      <img src="${icon('heart', 96)}" style="left:5.2em;top:0.2em;width:2.6em" alt="">
      <img src="${icon('revive', 96)}" style="left:5.6em;top:2.8em;width:2.3em" alt="">
    </div>
    <span class="name ol">STARTER PACK</span>`)
  const starterPrice = ECONOMY.shop.find((i) => i.id === 'starter').price
  const starterBtn = h('button', 'buy cbtn chk btn-green', `<span class="ol sp-lbl">STARTER</span><span class="ol">BUY</span><img src="${icon('cash', 64)}" alt=""><span class="ol">${fmt(starterPrice)}</span>`)
  starter.append(starterBtn)
  tap(starterBtn, onStarter)
  left.append(cash, wins, inv, starter)

  // Right column.
  const right = h('div', 'hud-right')
  const daily = h('button', 'side-btn cbtn chk btn-green', `<img class="big" src="${icon('calendar', 128)}" alt=""><span class="lbl"><span class="t1 ol">Daily</span><span class="t2 ol">Claim!</span></span>`)
  const shop = h('button', 'side-btn cbtn chk btn-yellow', `<span class="badge ol">!</span><img class="big" src="${icon('cart', 128)}" alt=""><span class="lbl"><span class="t1 ol">Shop</span></span>`)
  tap(daily, onDaily)
  tap(shop, onShop)
  const sound = h('div', 'sound-row')
  const musicBtn = h('button', 'round-btn cbtn chk btn-dark', NOTE_ICON)
  const sfxBtn = h('button', 'round-btn cbtn chk btn-dark', SPEAKER_ICON)
  musicBtn.title = 'Music'
  sfxBtn.title = 'Sound effects'
  tap(musicBtn, toggleMusic)
  tap(sfxBtn, toggleSfx)
  sound.append(musicBtn, sfxBtn)
  onAudioPrefs((p) => {
    musicBtn.classList.toggle('off', !p.music)
    sfxBtn.classList.toggle('off', !p.sfx)
  })
  right.append(daily, shop, sound)

  // PLAY!
  const play = h('button', 'play-btn cbtn chk btn-green', `<img src="${icon('cone', 128)}" alt=""><span class="ol">PLAY!</span>`)
  tap(play, onPlay, false)

  const toasts = h('div', 'toasts')
  root.append(banner, left, right, play, toasts)

  // --- Scale + layout classes -------------------------------------------------------------
  let reserved = []
  function layout() {
    const w = window.innerWidth
    const hgt = window.innerHeight
    const ui = Math.max(0.62, Math.min(1.3, Math.min(w / 1150, hgt / 760)))
    root.style.setProperty('--ui', ui.toFixed(3))
    root.classList.toggle('portrait', hgt > w)
    root.classList.toggle('compact', Math.min(w, hgt) < 500)
    root.classList.toggle('short', hgt <= 500 && w > hgt)
    const bar = reserved.find((a) => a.id === 'toolbar')
    const chat = reserved.find((a) => a.id === 'chat')
    // Narrow: the toolbar reaches the banner's span at the top centre.
    const bannerHalf = banner.offsetWidth / 2 + 8
    const narrow = !!bar && bar.left + bar.width > w / 2 - bannerHalf
    root.classList.toggle('narrow', narrow)
    root.style.setProperty('--toolbar-h', `${bar ? bar.top + bar.height : 60}px`)
    const bottom = Math.max(...reserved.map((a) => a.top + a.height), 0)
    root.style.setProperty('--reserved-h', `${chat || bar ? bottom : 0}px`)
  }
  bloxity.onReservedAreas((areas) => {
    reserved = areas
    layout()
  })
  window.addEventListener('resize', layout)
  layout()

  // --- Live values -----------------------------------------------------------------------------
  let shownCash = save.cash
  let cashTarget = save.cash
  const cashVal = cash.querySelector('.val')
  const winsVal = wins.querySelector('.val')
  cashVal.textContent = fmt(shownCash)
  function floatDelta(el, d) {
    const p = h('span', `plus ol${d < 0 ? ' neg' : ''}`, `${d > 0 ? '+' : ''}${fmt(d)}`)
    el.append(p)
    setTimeout(() => p.remove(), 1100)
    el.classList.remove('bump')
    void el.offsetWidth
    el.classList.add('bump')
  }
  function refresh(s, what) {
    if (s.cash !== cashTarget) {
      floatDelta(cash, s.cash - cashTarget)
      cashTarget = s.cash
    }
    winsVal.textContent = fmt(s.wins)
    for (const k of Object.keys(chips)) {
      const n = s.items[k] || 0
      chips[k].classList.toggle('empty', n <= 0)
      chips[k].querySelector('span').textContent = `x${n}`
    }
    starter.style.display = s.owned.starter ? 'none' : ''
    void what
  }
  onChange(refresh)
  refresh(save)

  function setBanner(text) {
    if (bannerTxt.textContent === text) return
    bannerTxt.textContent = text
    bannerTxt.classList.remove('swap')
    void bannerTxt.offsetWidth
    bannerTxt.classList.add('swap')
  }

  function toast(text, kind = 'info') {
    const t = h('div', `toast chk ol ${kind}`, text)
    toasts.append(t)
    setTimeout(() => t.remove(), 2900)
    while (toasts.children.length > 3) toasts.firstChild.remove()
  }

  // Coins fly from a screen point to the cash counter, then the count ticks up.
  function flyCoins(fromX, fromY, n = 6) {
    const r = cash.getBoundingClientRect()
    const tx = r.left + r.height * 0.4
    const ty = r.top + r.height / 2
    const count = Math.min(12, Math.max(3, n))
    for (let i = 0; i < count; i++) {
      const img = h('img', 'fly')
      img.src = icon('cash', 64)
      img.style.setProperty('--ui', root.style.getPropertyValue('--ui'))
      img.style.left = `${fromX}px`
      img.style.top = `${fromY}px`
      root.append(img)
      const dx = (Math.random() - 0.5) * 160
      const dy = (Math.random() - 0.5) * 120 - 40
      img.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 0 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1)`, opacity: 1, offset: 0.35 },
          { transform: `translate(calc(-50% + ${tx - fromX}px), calc(-50% + ${ty - fromY}px)) scale(0.6)`, opacity: 1 },
        ],
        { duration: 750 + i * 45, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' },
      ).onfinish = () => {
        img.remove()
        if (i % 2 === 0) sfx.coin(1)
      }
    }
  }

  // Daily button text, updated every second by the caller.
  function setDaily(ready, text) {
    daily.classList.toggle('ready', ready)
    daily.querySelector('.t2').textContent = text
  }
  function setShopBadge(on) {
    shop.querySelector('.badge').classList.toggle('off', !on)
  }

  return {
    root,
    setBanner,
    toast,
    flyCoins,
    setDaily,
    setShopBadge,
    setPlayVisible: (on) => play.classList.toggle('hide', !on),
    centreOf: (el) => {
      const r = el.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    },
    // Called each frame: eases the shown cash toward the real value.
    update(dt) {
      if (shownCash !== cashTarget) {
        const step = Math.max(1, Math.abs(cashTarget - shownCash) * Math.min(1, dt * 8))
        shownCash = shownCash < cashTarget ? Math.min(cashTarget, shownCash + step) : Math.max(cashTarget, shownCash - step)
        cashVal.textContent = fmt(shownCash)
      }
    },
  }
}

// --- Windows ---------------------------------------------------------------------------------
// openWindow({ title, color, side, onClose }) -> { body, close(), el }. One open at a
// time; `side` windows sit at the bottom with no backdrop (spot panels: the player can
// walk off them), the rest are centred over a backdrop that closes them on tap.
let current = null
export const windowOpen = () => !!current
export function closeWindow() {
  if (!current) return false
  current.close()
  return true
}
export function openWindow(root, { title, color = 'btn-blue', side = false, onClose = null, silent = false }) {
  current?.close(true)
  freeCursor()
  if (!silent) sfx.open()
  const backdrop = side ? null : h('div', 'win-backdrop')
  const win = h('div', `win${side ? ' side' : ''}`)
  const head = h('div', `win-title chk ol ${color}`, title)
  const close = h('button', 'win-close cbtn chk btn-red', X_ICON)
  const body = h('div', 'win-body')
  win.append(head, close, body)
  if (backdrop) root.append(backdrop)
  root.append(win)
  let closed = false
  const api = {
    el: win,
    body,
    close(instant = false) {
      if (closed) return
      closed = true
      if (current === api) current = null
      if (!instant) sfx.close()
      onClose?.()
      backdrop?.remove()
      if (instant) win.remove()
      else {
        win.classList.add('closing')
        setTimeout(() => win.remove(), 180)
      }
    },
  }
  tap(close, () => api.close(), false)
  if (backdrop) backdrop.addEventListener('pointerdown', () => api.close())
  current = api
  return api
}

export const isTouch = () => COARSE_POINTER || document.body.classList.contains('touch-ui')
export { audioPrefs }
