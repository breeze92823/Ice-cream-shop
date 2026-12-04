// Party pads: step on a free pad and a panel opens over the bottom of the screen.
//   picking  - choose a chapter (Chapter 2 locked until Chapter 1 is won), Friends
//              only, and SOLO / DUO / TRIO / SQUAD before the bar runs out (then Solo)
//   waiting  - your slot with a crown, empty slots; full -> "Starting in 3";
//              part-filled -> waits PARTY.fillWait s for players, then starts anyway
//   start    - onStart({ chapter, mode, friendsOnly })
// Leave (or walking off the pad) cancels. Connected to the server, the players on one pad are one
// group (backend pads.ts): the first picks, the others on the pad (already there or stepping on
// later) join, the server counts down and `partyStart` makes them a team. Offline the pad runs alone on the same timers.
import { LOBBY, NET, PARTY } from '../config.js'
import { friendIds } from '../bloxity.js'
import { mySessionId, onParty, online, padJoin, padLeave, padPeek } from '../net/net.js'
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
  let group = null // the server's view of this pad's group, while waiting online
  let waitingOnline = false

  const padIndex = (p) => LOBBY.pads.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.5)

  // Joins (or starts) this pad's group on the server.
  async function joinGroup() {
    const here = pad
    const req = { pad: padIndex(pad), chapter: chapter.id, mode: mode.id, friendsOnly }
    if (friendsOnly) req.friends = await friendIds()
    if (pad === here && state === 'waiting') padJoin(req)
  }

  function showGroup(view) {
    const nextMode = PARTY.modes.find((m) => m.id === view.mode)
    const nextChapter = PARTY.chapters.find((c) => c.id === view.chapter)
    if (!nextMode || !nextChapter) return
    if (!chapterUnlocked(nextChapter)) {
      hud.toast(`Win Chapter ${nextChapter.unlock} to join this party`, 'bad')
      return leaveParty()
    }
    const rebuild = nextMode !== mode || nextChapter !== chapter || !els.slots
    mode = nextMode
    chapter = nextChapter
    group = view
    timer = view.startsIn / 1000
    lastWhole = -1
    if (rebuild) buildWaiting()
    // This player first, then the others in join order.
    const others = view.members.filter((m) => m.id !== mySessionId())
    els.slots.forEach((s, i) => {
      if (!i) return
      const m = others[i - 1]
      s.style.backgroundImage = m ? `url("${encodeURI(m.pfp || icon('cone', 96))}")` : ''
      s.title = m?.name || ''
    })
  }

  onParty((type, msg) => {
    if (type === 'lost') {
      if (state === 'waiting') waitingOnline = false // carry on alone on the local timer
      return
    }
    if (!pad || state === 'idle' || state === 'starting') return
    if (type === 'pad' && msg.pad === padIndex(pad) && msg.group && state === 'picking') {
      const m = PARTY.modes.find((x) => x.id === msg.group.mode)
      const c = PARTY.chapters.find((x) => x.id === msg.group.chapter)
      if (m && c && msg.group.members.length < m.size && chapterUnlocked(c)) {
        chapter = c
        pickMode(m)
      }
    } else if (type === 'party' && msg.pad === padIndex(pad) && state === 'waiting') showGroup(msg)
    else if (type === 'partyDenied') {
      hud.toast(msg.reason === 'friends' ? 'That party is friends only' : 'That party is full', 'bad')
      leaveParty()
    } else if (type === 'partyStart' && msg.pad === padIndex(pad)) {
      chapter = PARTY.chapters.find((c) => c.id === msg.chapter) ?? chapter
      mode = PARTY.modes.find((m) => m.id === msg.mode) ?? mode
      go()
    }
  })

  function go() {
    state = 'starting'
    sfx.go()
    close()
    onStart({ chapter, mode, friendsOnly, pad }).finally(() => {
      state = 'idle'
      pad = null
      mode = null
    })
  }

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
    els = { status, slots: [...slots.children] }
    box.append(slots, status, sub)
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
    group = null
    els = {}
    buildWaiting()
    waitingOnline = online()
    if (waitingOnline) joinGroup()
  }

  function leaveParty() {
    if (waitingOnline) padLeave()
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
      if (online()) padPeek(padIndex(p)) // someone may already be gathering here
    },
    // Player walked off the pad.
    exit() {
      if (state === 'idle' || state === 'starting') return
      if (waitingOnline) padLeave()
      waitingOnline = false
      reset()
      sfx.padLeave()
    },
    cancel() {
      if (waitingOnline) padLeave()
      waitingOnline = false
      reset()
    },
    update(dt) {
      if (state === 'picking') {
        timer -= dt
        if (els.bar) els.bar.style.transform = `scaleX(${Math.max(0, timer / PARTY.pickTime)})`
        if (timer <= 0) pickMode(PARTY.modes[0])
      } else if (state === 'waiting') {
        timer -= dt
        const count = waitingOnline ? (group?.members.length ?? 1) : 1
        const full = count >= mode.size
        const whole = Math.ceil(timer)
        if (whole !== lastWhole) {
          lastWhole = whole
          if (full || whole <= 3) sfx.tick(whole <= 1)
          els.status.classList.toggle('wait', !full)
          els.status.textContent = full ? `Full! Starting in ${Math.max(1, whole)}` : `Waiting for players (${count}/${mode.size}) · ${Math.max(1, whole)}`
        }
        // Online the server says when (partyStart); if it stays silent, go alone.
        if (timer <= (waitingOnline ? -NET.requestTimeout : 0)) {
          waitingOnline = false
          go()
        }
      }
    },
  }
}
