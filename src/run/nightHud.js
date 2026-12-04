// Night-shift HUD (night.js drives it), added onto the run HUD's root:
//   incident banner   replaces the quest card while an incident is on: round icon, title,
//                     red pill ("NO POWER!" / "Fix the power box outside")
//   health bar        top right, shown while hurt or in danger
//   danger overlay    red vignette, film grain, glitching title ("RUN INSIDE!") + subtitle
//   night grain       a faint grain over the whole night
//   hit flash         red flash + shake when a monster hits
//   announcements     big centred text: NIGHT FALLS / YOU SURVIVED / YOU WERE CAUGHT
//   SHIFT OVER        the end screen: time, cash, served, nights, the Cash reward, COLLECT
//                     x2 (run money, never premium currency) and COLLECT (auto after a while)
import './night.css'
import { h, icon, tap } from '../ui/hud.js'

const fmt = (n) => Math.round(n).toLocaleString('en-US')

const ICONS = {
  power: `<svg viewBox="0 0 64 64"><path d="M32 6 60 56H4z" fill="#ffd21f" stroke="#1b1f3a" stroke-width="5" stroke-linejoin="round"/><path d="M35 20 23 38h9l-4 13 13-19h-9z" fill="#1b1f3a"/></svg>`,
  lights: `<svg viewBox="0 0 64 64"><path d="M22 52h20M24 58h16" stroke="#1b1f3a" stroke-width="5" stroke-linecap="round"/><path d="M32 6a17 17 0 0 0-10 31c2 2 3 5 3 8h14c0-3 1-6 3-8A17 17 0 0 0 32 6z" fill="#ffe56a" stroke="#1b1f3a" stroke-width="5" stroke-linejoin="round"/><path d="M14 14 50 50" stroke="#ff3b3b" stroke-width="6" stroke-linecap="round"/></svg>`,
  eye: `<svg viewBox="0 0 64 64"><path d="M4 32c8-13 17-19 28-19s20 6 28 19c-8 13-17 19-28 19S12 45 4 32z" fill="#fff" stroke="#1b1f3a" stroke-width="5"/><circle cx="32" cy="32" r="11" fill="#e8202a"/><circle cx="32" cy="32" r="5" fill="#1b1f3a"/></svg>`,
  run: `<svg viewBox="0 0 64 64"><circle cx="40" cy="11" r="7" fill="#fff" stroke="#1b1f3a" stroke-width="4"/><path d="M18 30l10-8 12 3 6 11 9 2M30 23 25 40l11 7 2 13M25 40l-9 9-9-1" fill="none" stroke="#1b1f3a" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 30l10-8 12 3 6 11 9 2M30 23 25 40l11 7 2 13M25 40l-9 9-9-1" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  moon: `<svg viewBox="0 0 64 64"><path d="M40 6a26 26 0 1 0 18 40A22 22 0 0 1 40 6z" fill="#ffe9a8" stroke="#1b1f3a" stroke-width="4" stroke-linejoin="round"/></svg>`,
}

// A noise tile for the film grain (made once).
let grainURL = null
function grain() {
  if (grainURL) return grainURL
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(128, 128)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  grainURL = c.toDataURL()
  return grainURL
}

const GLYPHS = '#@&%$!?\\/|*'
function glitchText(text, amount) {
  let out = ''
  for (const ch of text) out += ch !== ' ' && Math.random() < amount ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : ch
  return out
}

export function createNightHud(runHud) {
  const root = runHud.root
  root.style.setProperty('--grain', `url(${grain()})`)

  // Incident banner (goes where the quest card is).
  const banner = h('div', 'rinc', `<span class="ico"></span><span class="body"><span class="tt ol"></span><span class="pill ol"></span></span>`)
  const bIco = banner.querySelector('.ico')
  const bT = banner.querySelector('.tt')
  const bP = banner.querySelector('.pill')
  const top = root.querySelector('.rtop')
  top.insertBefore(banner, top.firstChild)

  // Health bar (top right, under the hearts and clock).
  const hp = h('div', 'rhp', `<i class="lag"></i><i class="fill"></i><span class="ol">100</span>`)
  const hpFill = hp.querySelector('.fill')
  const hpLag = hp.querySelector('.lag')
  const hpTxt = hp.querySelector('span')
  root.querySelector('.rright').insertBefore(hp, root.querySelector('.rleave'))

  const nightGrain = h('div', 'rngrain')
  const danger = h('div', 'rdanger', `<div class="vig"></div><div class="grain"></div><div class="scan"></div><div class="msg"><div class="tt"></div><div class="sub"></div></div>`)
  const dT = danger.querySelector('.tt')
  const dS = danger.querySelector('.sub')
  const hit = h('div', 'rhitflash')
  const announce = h('div', 'rannounce', `<div class="ico"></div><div class="tt ol"></div><div class="sub ol"></div>`)
  root.prepend(nightGrain, danger, hit)
  root.append(announce)

  let dangerTitle = ''
  let glitchAmt = 0
  let lastGlitch = 0
  let lagW = 1
  let lagHold = 0
  let shownHp = -1

  const api = {
    // Incident banner: null hides it (the quest card shows again).
    setBanner(b) {
      root.classList.toggle('incident', !!b)
      if (!b) return
      if (bT.textContent !== b.title) {
        bT.textContent = b.title
        bP.textContent = b.sub
        bIco.innerHTML = ICONS[b.icon] || ''
        banner.classList.remove('in')
        void banner.offsetWidth
        banner.classList.add('in')
      } else if (bP.textContent !== b.sub) bP.textContent = b.sub
      banner.classList.toggle('good', !!b.good)
    },
    setNight(on) {
      root.classList.toggle('night', on)
    },
    setEye(on) {
      root.classList.toggle('eye', on)
    },
    // Health 0..max; show = visible at all.
    setHealth(v, max, show) {
      hp.classList.toggle('on', show)
      const f = Math.max(0, v / max)
      const n = Math.ceil(v)
      if (n !== shownHp) {
        if (n < shownHp) lagHold = 0.45
        shownHp = n
        hpTxt.textContent = n
        hpFill.style.width = `${f * 100}%`
        hp.classList.toggle('low', f < 0.35)
        hp.classList.toggle('mid', f >= 0.35 && f < 0.65)
      }
      return f
    },
    // Danger overlay: level 0..1 (vignette + grain), title/sub text, glitch 0..1.
    setDanger(level, title = '', sub = '', glitch = 0.15) {
      danger.style.setProperty('--d', level.toFixed(3))
      danger.classList.toggle('on', level > 0.01)
      root.classList.toggle('danger', level > 0.01 && !!title)
      dangerTitle = title
      glitchAmt = glitch
      if (dS.textContent !== sub) dS.textContent = sub
      if (!title) dT.textContent = ''
    },
    setNightGrain(level) {
      nightGrain.style.opacity = level.toFixed(3)
    },
    hitFlash(strength = 1) {
      hit.style.setProperty('--s', strength)
      hit.classList.remove('go')
      void hit.offsetWidth
      hit.classList.add('go')
      root.classList.remove('shake')
      void root.offsetWidth
      root.classList.add('shake')
    },
    // Big centred text for a few seconds. kind: 'night' | 'dawn' | 'dead'
    announce(title, sub, kind = 'night', ms = 3200) {
      announce.className = `rannounce ${kind}`
      announce.querySelector('.tt').textContent = title
      announce.querySelector('.sub').textContent = sub
      announce.querySelector('.ico').innerHTML = kind === 'dawn' ? `<img src="${icon('trophy', 128)}" alt="">` : kind === 'night' ? ICONS.moon : ''
      void announce.offsetWidth
      announce.classList.add('on')
      clearTimeout(api._at)
      api._at = setTimeout(() => announce.classList.remove('on'), ms)
    },
    clearAnnounce() {
      announce.classList.remove('on')
    },
    update(dt, time) {
      // Glitching title.
      if (dangerTitle) {
        if (time - lastGlitch > 0.09) {
          lastGlitch = time
          const t = Math.random() < 0.55 ? dangerTitle : glitchText(dangerTitle, glitchAmt)
          dT.textContent = t
          dT.style.transform = Math.random() < glitchAmt ? `translate(${(Math.random() - 0.5) * 0.4}em, ${(Math.random() - 0.5) * 0.2}em) skewX(${(Math.random() - 0.5) * 18}deg)` : ''
          dT.classList.toggle('rgb', Math.random() < glitchAmt * 1.4)
        }
      }
      // The bar's pale "damage" part catches up after a moment.
      const f = shownHp < 0 ? 1 : parseFloat(hpFill.style.width || '100') / 100
      if (lagHold > 0) lagHold -= dt
      else lagW += (f - lagW) * Math.min(1, dt * 3)
      if (lagW < f) lagW = f
      hpLag.style.width = `${lagW * 100}%`
    },
    hide() {
      api.setBanner(null)
      api.setNight(false)
      api.setEye(false)
      api.setDanger(0)
      api.setNightGrain(0)
      hp.classList.remove('on')
      announce.classList.remove('on')
      root.classList.remove('shake')
    },

    // --- SHIFT OVER ---------------------------------------------------------------------
    // stats: { time: 's', cash, served, nights, reward, x2Price, canX2, autoIn, dead }
    // onCollect(double) is called once; returns false to refuse (not enough money).
    shiftOver(stats, onCollect) {
      const wrap = h('div', 'rshift-wrap')
      const box = h('div', 'rshift')
      box.innerHTML = `
        <div class="hd ol">${stats.dead ? 'SHIFT OVER' : 'SHIFT OVER'}</div>
        ${stats.dead ? '<div class="why ol">You were caught outside!</div>' : ''}
        <div class="tiles">
          <div class="tile t1"><span class="ti">${ICONS_SUN}</span><span class="lb ol">TIME</span><span class="vv ol" data-k="time">${stats.time}</span></div>
          <div class="tile t2"><img class="ti" src="${icon('cash', 96)}" alt=""><span class="lb ol">CASH</span><span class="vv ol" data-n="${stats.cash}" data-p="$">$0</span></div>
          <div class="tile t3"><span class="ti">${ICON_CONE}</span><span class="lb ol">SERVED</span><span class="vv ol" data-n="${stats.served}">0</span></div>
          <div class="tile t4"><span class="ti">${ICONS.moon}</span><span class="lb ol">NIGHTS</span><span class="vv ol" data-n="${stats.nights}">0</span></div>
        </div>
        <div class="yr ol">YOUR REWARDS</div>
        <div class="reward"><img src="${icon('cash', 128)}" alt=""><span class="ol" data-n="${stats.reward}" data-p="+" data-s=" CASH">+0 CASH</span><i class="shine"></i></div>
        ${stats.wins ? `<div class="winline ol">${stats.wins}</div>` : ''}
        <button class="x2 cbtn chk btn-green ${stats.canX2 ? '' : 'off'}"><span class="badge ol">2X!</span><img src="${icon('cash', 96)}" alt=""><span class="xt"><span class="ol">COLLECT x2</span><span class="ol small">+${fmt(stats.reward * 2)} CASH</span></span><span class="x2price ol">$${fmt(stats.x2Price)}</span></button>
        <button class="col cbtn chk btn-grey"><span class="ol">COLLECT</span><span class="ol small">Lobby in <b>${stats.autoIn}</b>s</span></button>
        <div class="tip">Spend your <b>Cash</b> on upgrades in the lobby!</div>`
      wrap.append(box)
      const confetti = h('div', 'rconf')
      wrap.append(confetti)
      root.append(wrap)
      // Count the numbers up.
      const nums = [...box.querySelectorAll('[data-n]')]
      const t0 = performance.now()
      const count = () => {
        const k = Math.min(1, (performance.now() - t0) / 1300)
        const e = 1 - Math.pow(1 - k, 3)
        for (const el of nums) el.textContent = `${el.dataset.p || ''}${fmt(Number(el.dataset.n) * e)}${el.dataset.s || ''}`
        if (k < 1) requestAnimationFrame(count)
      }
      setTimeout(() => requestAnimationFrame(count), 450)
      // Confetti once the reward lands.
      setTimeout(() => {
        const cols = ['#ffd21f', '#3ad15a', '#ff4fc4', '#2f7fe8', '#ffffff']
        for (let i = 0; i < 46; i++) {
          const p = h('i')
          p.style.left = `${Math.random() * 100}%`
          p.style.background = cols[i % cols.length]
          p.style.animationDelay = `${Math.random() * 0.6}s`
          p.style.animationDuration = `${1.6 + Math.random() * 1.4}s`
          p.style.setProperty('--dx', `${(Math.random() - 0.5) * 30}vw`)
          p.style.setProperty('--r', `${Math.random() * 1440 - 720}deg`)
          confetti.append(p)
        }
      }, 1700)
      let left = stats.autoIn
      const colBtn = box.querySelector('.col')
      const x2Btn = box.querySelector('.x2')
      let done = false
      const finish = (double) => {
        if (done) return
        if (onCollect(double) === false) return
        done = true
        clearInterval(timer)
        box.classList.add('out')
        setTimeout(() => wrap.remove(), 420)
      }
      const timer = setInterval(() => {
        left--
        const b = colBtn.querySelector('b')
        if (b) b.textContent = Math.max(0, left)
        if (left <= 0) finish(false)
      }, 1000)
      tap(colBtn, () => finish(false))
      tap(x2Btn, () => {
        if (x2Btn.classList.contains('off')) {
          x2Btn.classList.remove('nope')
          void x2Btn.offsetWidth
          x2Btn.classList.add('nope')
          onCollect(null) // just the error sound / toast
          return
        }
        finish(true)
      })
      return { close: () => finish(false) }
    },
  }
  return api
}

const ICONS_SUN = `<svg viewBox="0 0 64 64"><g fill="#ffb800">${Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${i * 36} 32 32)" d="M28 13 32 2l4 11z"/>`).join('')}</g><circle cx="32" cy="32" r="16" fill="#ffd21f" stroke="#e08a00" stroke-width="3"/></svg>`
const ICON_CONE = `<svg viewBox="0 0 64 64"><path d="M20 30h24L32 62z" fill="#e8a65a" stroke="#8a4f12" stroke-width="3" stroke-linejoin="round"/><path d="M24 36l14 14M30 32l10 10M22 42l8 8" stroke="#8a4f12" stroke-width="2"/><circle cx="32" cy="22" r="14" fill="#ff8fb8" stroke="#b8356a" stroke-width="3"/><circle cx="27" cy="18" r="3" fill="#fff" opacity=".7"/></svg>`
