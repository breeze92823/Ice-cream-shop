// Night-shift repair minigames, opened from the power box / the cut lot cable (night.js):
//   breakers  "Flip the breakers!"  tap each breaker so it points the way its arrow does
//   wires     "Fix the wires!"      drag each wire on the left to the plug of its colour
//   tape      "Tape the cable!"     swipe left -> right across each cut to tape it
// All DOM, inside the shared window shell (openWindow), driven by Pointer Events so they
// play the same with a mouse, a finger or a pen. Sizes are in em (they scale with --ui).
// open(kind, { root, sfx, onDone, onClose }) -> { close() }. onDone runs once, when solved.
import './minigames.css'
import { h, openWindow } from '../ui/hud.js'

const TITLES = { breakers: 'Flip the breakers!', wires: 'Fix the wires!', tape: 'Tape the cable!' }
const HAND = `<svg viewBox="0 0 64 64"><path d="M26 30V10a5 5 0 0110 0v16l12 3a6 6 0 014 7l-3 14a10 10 0 01-10 8H33a10 10 0 01-8-4L14 41a5 5 0 017-7z" fill="#fff" stroke="#1b1f3a" stroke-width="4" stroke-linejoin="round"/></svg>`
const CHEV = `<svg viewBox="0 0 24 24"><path d="M7 3l10 9-10 9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const ARROW_UP = `<svg viewBox="0 0 24 24"><path d="M4 16l8-8 8 8" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const SCREWS = '<i class="mg-screw tl"></i><i class="mg-screw tr"></i><i class="mg-screw bl"></i><i class="mg-screw br"></i>'

const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function openMinigame(kind, { root, sfx, onDone, onClose }) {
  let solved = false
  const w = openWindow(root, { title: TITLES[kind], color: 'btn-yellow', onClose: () => onClose?.(solved) })
  w.el.classList.add('mg-win')
  const board = h('div', `mg-board mg-${kind}`, SCREWS)
  const help = h('div', 'mg-help ol')
  const count = h('div', 'mg-count')
  w.body.append(board, help, count)

  function win() {
    if (solved) return
    solved = true
    board.classList.add('solved')
    sfx.powerUp()
    onDone?.()
    setTimeout(() => w.close(true), 900)
  }

  // Pointer position as a fraction of the board.
  const rel = (e) => {
    const r = board.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
  }

  if (kind === 'breakers') {
    help.textContent = 'Flip each breaker the way its arrow points'
    const N = 5
    const want = Array.from({ length: N }, () => Math.random() < 0.5)
    const state = want.slice()
    // At least two start wrong.
    const wrong = shuffle([...Array(N).keys()]).slice(0, 2 + Math.floor(Math.random() * 2))
    for (const i of wrong) state[i] = !want[i]
    const cols = []
    const row = h('div', 'mg-brow')
    board.append(row)
    const refresh = () => {
      let ok = 0
      cols.forEach((c, i) => {
        const good = state[i] === want[i]
        if (good) ok++
        c.el.classList.toggle('up', state[i])
        c.el.classList.toggle('good', good)
      })
      count.textContent = `${ok} / ${N} right`
      if (ok === N) win()
    }
    for (let i = 0; i < N; i++) {
      const el = h('button', 'mg-breaker', `<span class="arr ${want[i] ? 'u' : 'd'}">${ARROW_UP}</span><span class="lamp"></span><span class="track"><span class="handle"><i></i><i></i><i></i></span></span>`)
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        if (solved) return
        state[i] = !state[i]
        sfx.breaker(state[i] === want[i])
        el.classList.remove('kick')
        void el.offsetWidth
        el.classList.add('kick')
        refresh()
      })
      row.append(el)
      cols.push({ el })
    }
    refresh()
  }

  if (kind === 'wires') {
    help.textContent = 'Drag each wire to the one of the same colour'
    const COLORS = shuffle(['#2f7fe8', '#ff4fc4', '#ffd21f', '#ff3b3b', '#3ad15a', '#ff8a1f']).slice(0, 4)
    const right = shuffle([0, 1, 2, 3])
    const N = 4
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', 'mg-wsvg')
    svg.setAttribute('viewBox', '0 0 100 56')
    svg.setAttribute('preserveAspectRatio', 'none')
    board.append(svg)
    const ys = [0.17, 0.39, 0.61, 0.83]
    const L = 0.13 // left plug tips (x fraction)
    const R = 0.87 // right sockets
    const lefts = []
    const rights = []
    for (let i = 0; i < N; i++) {
      const l = h('div', 'mg-plug left', `<span class="ins"></span><span class="tip"></span>`)
      l.style.top = `${ys[i] * 100}%`
      l.style.setProperty('--c', COLORS[i])
      const r = h('div', 'mg-plug right', `<span class="tip"></span><span class="ins"></span><span class="led"></span>`)
      r.style.top = `${ys[right.indexOf(i)] * 100}%`
      r.style.setProperty('--c', COLORS[i])
      board.append(l, r)
      lefts.push({ el: l, y: ys[i], done: false, line: null })
      rights.push({ el: r, y: ys[right.indexOf(i)] })
    }
    const lineFor = (i) => {
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line')
      ln.setAttribute('stroke', COLORS[i])
      ln.setAttribute('class', 'mg-wline')
      svg.append(ln)
      return ln
    }
    const setLine = (ln, x0, y0, x1, y1) => {
      ln.setAttribute('x1', x0 * 100)
      ln.setAttribute('y1', y0 * 56)
      ln.setAttribute('x2', x1 * 100)
      ln.setAttribute('y2', y1 * 56)
    }
    let drag = null
    let done = 0
    const hint = h('div', 'mg-hand', HAND)
    board.append(hint)
    const refresh = () => (count.textContent = `${done} / ${N} connected`)
    refresh()
    board.addEventListener('pointerdown', (e) => {
      if (solved || drag) return
      const [x, y] = rel(e)
      let best = -1
      let bd = 0.09
      lefts.forEach((l, i) => {
        if (l.done) return
        const d = Math.hypot((x - L) * 1.8, y - l.y)
        if (x < 0.3 && d < bd) {
          bd = d
          best = i
        }
      })
      if (best < 0) return
      e.preventDefault()
      board.setPointerCapture(e.pointerId)
      hint.remove()
      const l = lefts[best]
      l.line = l.line || lineFor(best)
      l.el.classList.add('held')
      drag = { i: best, id: e.pointerId }
      setLine(l.line, L, l.y, x, y)
      sfx.wire(true)
    })
    board.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const [x, y] = rel(e)
      const l = lefts[drag.i]
      setLine(l.line, L, l.y, Math.max(0.02, Math.min(0.98, x)), Math.max(0.03, Math.min(0.97, y)))
      // Spark at the dragged tip now and then.
      if (Math.random() < 0.08) sfx.spark(0.25)
    })
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const [x, y] = rel(e)
      const i = drag.i
      const l = lefts[i]
      drag = null
      l.el.classList.remove('held')
      const r = rights[i]
      // Dropped on its own colour (generous radius for fingers)?
      if (x > 0.62 && Math.abs(y - r.y) < 0.12) {
        l.done = true
        done++
        setLine(l.line, L, l.y, R, r.y)
        l.line.classList.add('done')
        l.el.classList.add('done')
        r.el.classList.add('done')
        sfx.wire(true)
        refresh()
        if (done === N) win()
      } else {
        // Wrong plug or dropped: snap back.
        if (x > 0.62) {
          sfx.wire(false)
          const hitR = rights.find((q) => Math.abs(y - q.y) < 0.12)
          hitR?.el.classList.remove('nope')
          void hitR?.el.offsetWidth
          hitR?.el.classList.add('nope')
        }
        l.line.remove()
        l.line = null
      }
    }
    board.addEventListener('pointerup', end)
    board.addEventListener('pointercancel', end)
  }

  if (kind === 'tape') {
    help.textContent = 'Swipe along the arrows to tape each cut'
    const N = 3
    const xs = [0.25, 0.5, 0.75]
    const cable = h('div', 'mg-cable')
    board.append(cable)
    const cuts = xs.map((x) => {
      const c = h('div', 'mg-cut', `<span class="frayL"></span><span class="frayR"></span><span class="spark"></span><span class="band"></span>`)
      c.style.left = `${x * 100}%`
      const ch = h('div', 'mg-chev', CHEV + CHEV + CHEV)
      ch.style.left = `${x * 100}%`
      board.append(c, ch)
      return { x, el: c, chev: ch, done: false }
    })
    const hint = h('div', 'mg-hand swipe', HAND)
    board.append(hint)
    let done = 0
    const refresh = () => (count.textContent = `${done} / ${N} taped`)
    refresh()
    const active = new Map() // pointerId -> { startX, last }
    board.addEventListener('pointerdown', (e) => {
      if (solved) return
      e.preventDefault()
      board.setPointerCapture(e.pointerId)
      const [x, y] = rel(e)
      active.set(e.pointerId, { last: x, y })
      hint.remove()
    })
    board.addEventListener('pointermove', (e) => {
      const a = active.get(e.pointerId)
      if (!a) return
      const [x, y] = rel(e)
      // Crossing a cut left -> right near the cable tapes it.
      if (Math.abs(y - 0.5) < 0.26) {
        for (const c of cuts) {
          if (c.done) continue
          if (a.last < c.x && x >= c.x + 0.01) {
            c.done = true
            done++
            c.el.classList.add('done')
            c.chev.classList.add('done')
            sfx.tape()
            refresh()
            if (done === N) win()
          } else if (a.last < c.x && x >= c.x - 0.035 && x < c.x + 0.035) c.chev.classList.add('lit')
        }
      }
      // Only move the "from" point forward while swiping right (a swipe can tape several).
      if (x > a.last || x < a.last - 0.1) a.last = x
    })
    const end = (e) => {
      active.delete(e.pointerId)
      for (const c of cuts) c.chev.classList.remove('lit')
    }
    board.addEventListener('pointerup', end)
    board.addEventListener('pointercancel', end)
    // Idle sparks from the open cuts.
    const sparkTimer = setInterval(() => {
      if (solved || !board.isConnected) return clearInterval(sparkTimer)
      const open = cuts.filter((c) => !c.done)
      if (!open.length) return
      const c = open[Math.floor(Math.random() * open.length)]
      c.el.classList.remove('zap')
      void c.el.offsetWidth
      c.el.classList.add('zap')
      sfx.spark(0.35)
    }, 650)
  }

  return {
    close: () => w.close(true),
    get solved() {
      return solved
    },
  }
}
