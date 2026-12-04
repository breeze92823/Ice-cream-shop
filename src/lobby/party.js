// Party pads: step on a free pad and a panel opens over the bottom of the screen.
//   picking  - choose a chapter (Chapter 2 locked until Chapter 1 is won), Friends
//              only, and SOLO / DUO / TRIO / SQUAD before the bar runs out (then Solo)
//   waiting  - your slot with a crown, empty slots; full -> "Starting in 3";
//              part-filled -> waits PARTY.fillWait s for players, then starts anyway
//   start    - onStart({ chapter, mode, friendsOnly })
// Leave (or walking off the pad) cancels. There is no matchmaking server yet, so
// nobody else joins a party; the fill timer is where the net layer will plug in.
import { PARTY } from '../config.js'
import { chapterUnlocked } from '../save.js'
import { sfx } from '../audio.js'
import { freeCursor, h, icon, portrait, tap } from '../ui/hud.js'
import { chapterThumb } from './paint.js'

const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="#fff" stroke="#1b1f3a" stroke-width="1.5"><rect x="4" y="10" width="16" height="12" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#fff" stroke-width="2.6"/><circle cx="12" cy="16" r="1.8" fill="#1b1f3a"/></svg>'
const X_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>'
const thumbs = {}

export function createParty(hud, { onStart, onLeave }) {
  let state = 'idle' // idle | picking | waiting | starting
  let pad = null
  let chapter = PARTY.chapters[0]
  let mode = null
  let friendsOnly = false
  let timer = 0
  let lastWhole = -1
  let panel = null
  let els = {}

  function close() {
    if (!panel) return
    const p = panel
    panel = null
    p.classList.add('closing')
    setTimeout(() => p.remove(), 200)
  }

  function header(cls, html) {
    const head = h('div', `party-head chk ol ${cls}`, html)
    return head
  }

  function toggleEl() {
    const t = h('button', `toggle cbtn chk btn-blue${friendsOnly ? ' on' : ''}`, '<span class="sw"></span><span class="ol">Friends only</span>')
    tap(t, () => {
      friendsOnly = !friendsOnly
      t.classList.toggle('on', friendsOnly)
      sfx.select()
    }, false)
    return t
  }

  function actions() {
    const row = h('div', 'party-actions')
    const leave = h('button', 'cbtn chk btn-red', `${X_ICON}<span class="ol">LEAVE</span>`)
    tap(leave, () => leaveParty())
    row.append(leave)
    return row
  }

  function buildPicking() {
    close()
    freeCursor()
    panel = h('div', 'party')
    const box = h('div', 'party-box')
    const chapters = h('div', 'chapters')
    for (const ch of PARTY.chapters) {
      thumbs[ch.id] ??= chapterThumb(ch.id)
      const unlocked = chapterUnlocked(ch)
      const b = h('button', `chap${unlocked ? '' : ' locked'}${ch === chapter ? ' sel' : ''}`)
      b.style.backgroundImage = `url(${thumbs[ch.id]})`
      b.innerHTML = `${ch === chapter ? '<span class="tag ol">PICKED</span>' : ''}<span class="cn ol">${ch.name}</span><span class="cp ol">${ch.place}</span>${unlocked ? '' : `<span class="lock ol">${LOCK_ICON}Win Chapter ${ch.unlock} to unlock</span>`}`
      tap(b, () => {
        if (!unlocked) {
          sfx.error()
          hud.toast(`Win Chapter ${ch.unlock} to unlock ${ch.name}`, 'bad')
          return
        }
        chapter = ch
        sfx.select()
        buildPicking()
      }, false)
      chapters.append(b)
    }
    const modes = h('div', 'modes')
    for (const m of PARTY.modes) {
      const heads = Array.from({ length: m.size }, (_, i) => `<i class="${i === 0 ? 'me' : ''}" ${i === 0 ? `style="background-image:url(${portrait()})"` : ''}></i>`).join('')
      const b = h('button', 'mode cbtn chk btn-green', `<span class="heads">${heads}</span><span class="ol">${m.name}</span>`)
      tap(b, () => pickMode(m), false)
      modes.append(b)
    }
    const bar = h('div', 'timer', '<i></i>')
    els = { bar: bar.firstChild }
    box.append(chapters, toggleEl(), modes, bar)
    const head = header('btn-blue', '<span>Picking...</span>')
    panel.append(head, box, actions())
    hud.root.append(panel)
  }

  function buildWaiting() {
    close()
    panel = h('div', 'party')
    panel.style.width = 'min(24em, calc(100vw - 1em))'
    const box = h('div', 'party-box')
    const slots = h('div', 'slots')
    for (let i = 0; i < mode.size; i++) {
      const s = h('div', `slot${i === 0 ? ' me' : ''}`)
      if (i === 0) {
        s.style.backgroundImage = `url(${portrait()})`
        s.style.setProperty('--crown', `url(${icon('crown', 96)})`)
      }
      slots.append(s)
    }
    const status = h('div', 'status ol')
    const sub = h('div', 'note ol', `${chapter.name} · ${chapter.place}`)
    els = { status }
    box.append(slots, status, sub, toggleEl())
    const head = header('btn-orange', `<img src="${icon('cone', 64)}" alt=""><span>${mode.name}</span>`)
    panel.append(head, box, actions())
    hud.root.append(panel)
  }

  function pickMode(m) {
    mode = m
    sfx.select()
    state = 'waiting'
    timer = m.size === 1 ? PARTY.fullCountdown : PARTY.fillWait
    lastWhole = -1
    buildWaiting()
  }

  function leaveParty() {
    const p = pad
    reset()
    sfx.padLeave()
    onLeave(p)
  }
  function reset() {
    state = 'idle'
    pad = null
    mode = null
    close()
  }

  return {
    get state() {
      return state
    },
    get pad() {
      return pad
    },
    // Player stepped onto a free pad.
    enter(p) {
      if (state !== 'idle') return
      pad = p
      state = 'picking'
      timer = PARTY.pickTime
      if (!chapterUnlocked(chapter)) chapter = PARTY.chapters[0]
      sfx.padEnter()
      buildPicking()
    },
    // Player walked off the pad.
    exit() {
      if (state === 'idle' || state === 'starting') return
      reset()
      sfx.padLeave()
    },
    cancel: reset,
    update(dt) {
      if (state === 'picking') {
        timer -= dt
        if (els.bar) els.bar.style.transform = `scaleX(${Math.max(0, timer / PARTY.pickTime)})`
        if (timer <= 0) pickMode(PARTY.modes[0])
      } else if (state === 'waiting') {
        timer -= dt
        const full = mode.size === 1
        const whole = Math.ceil(timer)
        if (whole !== lastWhole) {
          lastWhole = whole
          if (full || whole <= 3) sfx.tick(whole <= 1)
          els.status.classList.toggle('wait', !full)
          els.status.textContent = full ? `Full! Starting in ${Math.max(1, whole)}` : `Waiting for players (1/${mode.size}) · ${Math.max(1, whole)}`
        }
        if (timer <= 0) {
          state = 'starting'
          sfx.go()
          close()
          onStart({ chapter, mode, friendsOnly, pad }).finally(() => {
            state = 'idle'
            pad = null
            mode = null
          })
        }
      }
    },
  }
}
