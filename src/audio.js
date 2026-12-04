// All sound is synthesised with WebAudio at runtime (no files to download).
// The context starts on the first gesture (browsers refuse audio before one).
//   sfx bus ─┐
//   music ───┼─ master ─ compressor ─ out
//   ambience ┘   (sea wash: pink noise, slow swell)
// Music is a small sequencer: a bouncy I-V-vi-IV loop with bass, soft chords and
// a bell melody, scheduled ahead on the audio clock so it never drifts.
import { AUDIO, COARSE_POINTER } from './config.js'

let ctx = null
let master, sfxBus, musicBus, ambBus, pinkBuf, whiteBuf
let blenderVoice = null
let scoopVoice = null
let alarmVoice = null
const prefs = { music: true, sfx: true }
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem(AUDIO.storageKey) || '{}'))
} catch {
  // Defaults.
}
const prefListeners = new Set()
// The portal's volume sliders (0..1; music is relative to its default of 80) and ad breaks.
const portal = { master: 1, music: 1, ad: false }
export function setVolume(kind, value) {
  portal[kind] = value
  applyLevels()
}
export const audioPrefs = () => ({ ...prefs })
export function onAudioPrefs(fn) {
  prefListeners.add(fn)
  fn(audioPrefs())
}
function setPref(key, on) {
  prefs[key] = on
  try {
    localStorage.setItem(AUDIO.storageKey, JSON.stringify(prefs))
  } catch {
    // Session only.
  }
  applyLevels()
  for (const fn of prefListeners) fn(audioPrefs())
}
export const toggleMusic = () => setPref('music', !prefs.music)
export const toggleSfx = () => setPref('sfx', !prefs.sfx)

function applyLevels() {
  if (!ctx) return
  const t = ctx.currentTime
  sfxBus.gain.setTargetAtTime(prefs.sfx ? AUDIO.sfx : 0, t, 0.05)
  ambBus.gain.setTargetAtTime(prefs.sfx ? AUDIO.ambience : 0, t, 0.3)
  musicBus.gain.setTargetAtTime(prefs.music ? AUDIO.music * portal.music * (1 - musicDuck) : 0, t, 0.6)
  master.gain.setTargetAtTime(portal.ad ? 0 : 0.9 * portal.master, t, 0.03)
}
// The night shift ducks the cheerful music (0 = full, 1 = silent).
let musicDuck = 0
let nightVoice = null
let dangerVoice = null

function noiseBuffer(kind) {
  const len = ctx.sampleRate * 2
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'white') d[i] = w * 0.5
    else {
      b0 = 0.99765 * b0 + w * 0.099046
      b1 = 0.963 * b1 + w * 0.2965164
      b2 = 0.57 * b2 + w * 1.0526913
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11
    }
  }
  return buf
}

function start() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC({ latencyHint: 'interactive' })
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.ratio.value = 4
  master = ctx.createGain()
  master.gain.value = 0.9
  master.connect(comp).connect(ctx.destination)
  sfxBus = ctx.createGain()
  musicBus = ctx.createGain()
  ambBus = ctx.createGain()
  sfxBus.gain.value = musicBus.gain.value = ambBus.gain.value = 0
  sfxBus.connect(master)
  musicBus.connect(master)
  ambBus.connect(master)
  pinkBuf = noiseBuffer('pink')
  whiteBuf = noiseBuffer('white')
  applyLevels()
  startAmbience()
  startMusic()
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, start, { capture: true })
document.addEventListener('visibilitychange', () => {
  if (!ctx) return
  if (document.hidden) ctx.suspend()
  else ctx.resume()
})

// --- Building blocks -------------------------------------------------------------
const live = () => ctx && ctx.state === 'running'
// An enveloped oscillator: attack a, decay to silence over d, pitch f -> f2.
function tone({ t = ctx.currentTime, f, f2 = f, type = 'sine', a = 0.005, d = 0.2, gain = 0.3, bus = sfxBus, filter = 0 }) {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  let node = o.connect(g)
  if (filter) {
    const lp = ctx.createBiquadFilter()
    lp.frequency.value = filter
    node = node.connect(lp)
  }
  node.connect(bus)
  o.start(t)
  o.stop(t + a + d + 0.05)
}
// Filtered noise burst (whooshes, thuds, splashes).
function noise({ t = ctx.currentTime, type = 'bandpass', f = 1000, f2 = f, q = 1, a = 0.01, d = 0.2, gain = 0.3, bus = sfxBus, white = true }) {
  const s = ctx.createBufferSource()
  s.buffer = white ? whiteBuf : pinkBuf
  const flt = ctx.createBiquadFilter()
  flt.type = type
  flt.Q.value = q
  flt.frequency.setValueAtTime(f, t)
  if (f2 !== f) flt.frequency.exponentialRampToValueAtTime(f2, t + a + d)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  s.connect(flt).connect(g).connect(bus)
  s.start(t, Math.random() * 1.5)
  s.stop(t + a + d + 0.05)
}
// Bell: inharmonic partials (glockenspiel-ish), the lobby's signature sparkle.
function bell(t, f, gain = 0.2, bus = sfxBus, len = 0.9) {
  for (const [r, g, d] of [[1, 1, len], [2.756, 0.3, len * 0.4], [5.4, 0.1, len * 0.18]]) tone({ t, f: f * r, a: 0.002, d, gain: gain * g, bus })
}
const semi = (n) => Math.pow(2, n / 12)
const lastAt = new Map()
function limit(name, ms) {
  const now = performance.now()
  if (now - (lastAt.get(name) ?? -1e9) < ms) return false
  lastAt.set(name, now)
  return true
}
function buzz(p) {
  if (COARSE_POINTER && prefs.sfx) {
    try {
      navigator.vibrate?.(p)
    } catch {
      // Ignore.
    }
  }
}

// --- Sound effects ---------------------------------------------------------------
export const sfx = {
  click() {
    if (!live() || !limit('click', 40)) return
    tone({ f: 1400, f2: 700, type: 'triangle', d: 0.05, gain: 0.18 })
    noise({ f: 4000, d: 0.015, gain: 0.08 })
  },
  open() {
    if (!live()) return
    const t = ctx.currentTime
    tone({ t, f: 300, f2: 900, type: 'sine', d: 0.12, gain: 0.2 })
    noise({ t, f: 800, f2: 3000, d: 0.14, gain: 0.05 })
  },
  close() {
    if (!live()) return
    tone({ f: 800, f2: 260, type: 'sine', d: 0.12, gain: 0.16 })
  },
  // Stepping onto a party pad: a whoosh up and a rising sparkle arpeggio.
  padEnter() {
    if (!live() || !limit('pad', 300)) return
    const t = ctx.currentTime
    noise({ t, f: 400, f2: 5000, q: 0.8, a: 0.12, d: 0.25, gain: 0.12 })
    ;[0, 4, 7, 12, 16].forEach((n, i) => bell(t + 0.05 + i * 0.055, 784 * semi(n), 0.09))
    buzz(20)
  },
  padLeave() {
    if (!live()) return
    const t = ctx.currentTime
    ;[12, 7, 0].forEach((n, i) => tone({ t: t + i * 0.06, f: 523 * semi(n), type: 'triangle', d: 0.12, gain: 0.12 }))
  },
  select() {
    if (!live()) return
    const t = ctx.currentTime
    tone({ t, f: 660, type: 'square', d: 0.06, gain: 0.07, filter: 3000 })
    tone({ t: t + 0.06, f: 990, type: 'square', d: 0.1, gain: 0.07, filter: 3000 })
  },
  tick(final = false) {
    if (!live()) return
    bell(ctx.currentTime, final ? 1568 : 1047, 0.16, sfxBus, 0.5)
  },
  go() {
    if (!live()) return
    const t = ctx.currentTime
    for (const n of [0, 4, 7, 12]) tone({ t, f: 523 * semi(n), type: 'sawtooth', d: 0.6, gain: 0.05, filter: 2600 })
    noise({ t, f: 300, f2: 6000, a: 0.3, d: 0.5, gain: 0.1 })
    buzz([30, 40, 60])
  },
  // Coins: two quick metallic pings per coin, a little run for bigger amounts.
  coin(count = 1) {
    if (!live() || !limit('coin', 60)) return
    const t = ctx.currentTime
    const n = Math.min(6, Math.max(1, count))
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.07
      tone({ t: s, f: 1976, type: 'square', d: 0.05, gain: 0.05, filter: 6000 })
      tone({ t: s + 0.045, f: 2637, type: 'square', d: 0.16, gain: 0.05, filter: 6000 })
    }
  },
  buy() {
    if (!live()) return
    const t = ctx.currentTime
    ;[0, 4, 7, 12].forEach((n, i) => bell(t + i * 0.07, 1047 * semi(n), 0.12))
    noise({ t, f: 6000, type: 'highpass', d: 0.4, gain: 0.05 })
    buzz(35)
  },
  error() {
    if (!live() || !limit('err', 150)) return
    const t = ctx.currentTime
    tone({ t, f: 180, type: 'square', d: 0.12, gain: 0.08, filter: 900 })
    tone({ t: t + 0.13, f: 140, type: 'square', d: 0.18, gain: 0.08, filter: 900 })
    buzz([20, 40, 20])
  },
  // One peg passing the wheel's pointer.
  wheelTick(speed = 1) {
    if (!live() || !limit('wt', 25)) return
    tone({ f: 2200 + speed * 400, f2: 1200, type: 'triangle', d: 0.025, gain: 0.12 })
    noise({ f: 3000, d: 0.01, gain: 0.05 })
  },
  win() {
    if (!live()) return
    const t = ctx.currentTime
    const seq = [0, 4, 7, 12, 7, 12, 16]
    seq.forEach((n, i) => {
      tone({ t: t + i * 0.09, f: 523 * semi(n), type: 'square', d: 0.14, gain: 0.06, filter: 3500 })
      bell(t + i * 0.09, 1047 * semi(n), 0.06)
    })
    tone({ t: t + 0.63, f: 523 * semi(12), type: 'sawtooth', d: 0.9, gain: 0.05, filter: 3000 })
    tone({ t: t + 0.63, f: 523 * semi(16), type: 'sawtooth', d: 0.9, gain: 0.04, filter: 3000 })
    buzz([40, 50, 80])
  },
  whoosh() {
    if (!live()) return
    noise({ f: 200, f2: 2500, q: 0.7, a: 0.15, d: 0.35, gain: 0.16 })
  },
  jump() {
    if (!live() || !limit('jump', 120)) return
    tone({ f: 260, f2: 620, type: 'sine', d: 0.14, gain: 0.12 })
  },
  land(power = 1) {
    if (!live() || !limit('land', 120)) return
    noise({ f: 300, f2: 120, type: 'lowpass', d: 0.12, gain: 0.12 * power, white: false })
  },
  // Ice cube dropped into the blender bowl: a short clink + a thud.
  plop(i = 0) {
    if (!live() || !limit('plop', 50)) return
    const t = ctx.currentTime
    bell(t, 1900 * semi((i * 3) % 7), 0.05, sfxBus, 0.25)
    noise({ t, f: 240, f2: 110, type: 'lowpass', d: 0.09, gain: 0.12, white: false })
  },
  // Blender motor: on > 0 ramps a rough motor hum up to that loudness (0..1); 0 stops it.
  // One persistent voice, so calling it every frame costs nothing.
  blender(level) {
    if (!live()) return
    if (!blenderVoice) {
      if (level <= 0) return
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 92
      const o2 = ctx.createOscillator()
      o2.type = 'square'
      o2.frequency.value = 184.7
      const wob = ctx.createOscillator()
      wob.frequency.value = 7
      const wobG = ctx.createGain()
      wobG.gain.value = 6
      wob.connect(wobG).connect(o.frequency)
      const s = ctx.createBufferSource()
      s.buffer = whiteBuf
      s.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2400
      bp.Q.value = 0.8
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1400
      const g = ctx.createGain()
      g.gain.value = 0.0001
      const ng = ctx.createGain()
      ng.gain.value = 0.25
      o.connect(lp)
      o2.connect(lp)
      lp.connect(g)
      s.connect(bp).connect(ng).connect(g)
      g.connect(sfxBus)
      for (const n of [o, o2, wob, s]) n.start()
      blenderVoice = { g, o, o2, nodes: [o, o2, wob, s], level: 0 }
    }
    const v = blenderVoice
    const want = Math.max(0, Math.min(1, level))
    if (Math.abs(want - v.level) < 0.02) return
    v.level = want
    const t = ctx.currentTime
    v.g.gain.setTargetAtTime(Math.max(0.0001, want * 0.07), t, 0.08)
    v.o.frequency.setTargetAtTime(70 + want * 40, t, 0.2)
    v.o2.frequency.setTargetAtTime(140 + want * 80, t, 0.2)
  },
  // Blending finished: a cheerful two-bell ding.
  ding() {
    if (!live()) return
    const t = ctx.currentTime
    bell(t, 1319, 0.12)
    bell(t + 0.12, 1760, 0.12, sfxBus, 1.2)
    buzz(30)
  },
  // Cash register for serving a customer.
  register() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 3000, q: 3, d: 0.05, gain: 0.1 })
    bell(t + 0.06, 2093, 0.1, sfxBus, 0.7)
    bell(t + 0.06, 2637, 0.06, sfxBus, 0.7)
    buzz(25)
  },
  // A scoop of ice cream plopping onto a cone (soft, bouncy).
  pop() {
    if (!live() || !limit('pop', 60)) return
    const t = ctx.currentTime
    tone({ t, f: 420, f2: 880, type: 'sine', d: 0.09, gain: 0.14 })
    noise({ t, f: 500, f2: 200, type: 'lowpass', d: 0.08, gain: 0.08, white: false })
  },
  // Scoop dragging through ice cream: a short creamy scrape; level 0..1 from drag speed.
  scrape(level = 1) {
    if (!live() || !limit('scrape', 70)) return
    noise({ f: 700 + level * 900, q: 1.6, a: 0.02, d: 0.09, gain: 0.05 + level * 0.07, white: false })
  },
  // Continuous scoop drag through hard ice cream. speed 0..1 (drag speed), load 0..1 (how
  // full the scoop is: the bed of the sound gets thicker and lower). A dense creamy
  // rumble (pink noise, low band) + a soft crisp layer (frozen crystals) + random tiny
  // crackles at speed. Silent at 0; the voice is built once and kept.
  scoopDrag(speed = 0, load = 0) {
    if (!live()) return
    if (!scoopVoice) {
      if (speed <= 0) return
      const body = ctx.createBufferSource()
      body.buffer = pinkBuf
      body.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 520
      bp.Q.value = 0.9
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1600
      const bodyG = ctx.createGain()
      bodyG.gain.value = 0.0001
      body.connect(bp).connect(lp).connect(bodyG).connect(sfxBus)
      const crisp = ctx.createBufferSource()
      crisp.buffer = whiteBuf
      crisp.loop = true
      const hp = ctx.createBiquadFilter()
      hp.type = 'bandpass'
      hp.frequency.value = 3800
      hp.Q.value = 1.4
      const crispG = ctx.createGain()
      crispG.gain.value = 0.0001
      crisp.connect(hp).connect(crispG).connect(sfxBus)
      // Slow wobble on the body filter so a long drag never sounds like static.
      const wob = ctx.createOscillator()
      wob.frequency.value = 3.3
      const wobG = ctx.createGain()
      wobG.gain.value = 90
      wob.connect(wobG).connect(bp.frequency)
      for (const n of [body, crisp, wob]) n.start()
      scoopVoice = { bp, lp, hp, bodyG, crispG, speed: 0 }
    }
    const v = scoopVoice
    const s = Math.max(0, Math.min(1, speed))
    const t = ctx.currentTime
    if (Math.abs(s - v.speed) > 0.01) {
      v.speed = s
      v.bodyG.gain.setTargetAtTime(Math.max(0.0001, s * (0.16 + load * 0.06)), t, s > 0 ? 0.03 : 0.07)
      v.crispG.gain.setTargetAtTime(Math.max(0.0001, s * 0.035 * (1 - load * 0.5)), t, 0.04)
      v.bp.frequency.setTargetAtTime(380 + s * 520 - load * 140, t, 0.06)
      v.lp.frequency.setTargetAtTime(1100 + s * 1400, t, 0.06)
      v.hp.frequency.setTargetAtTime(3200 + s * 1600, t, 0.06)
    }
    // Ice crystal crackles.
    if (s > 0.15 && Math.random() < s * 0.55 && limit('crackle', 28)) {
      noise({ t: t + Math.random() * 0.02, f: 2600 + Math.random() * 3200, q: 6, a: 0.001, d: 0.012 + Math.random() * 0.012, gain: 0.025 + s * 0.04 })
    }
  },
  // The scoop pressing into the ice cream: a dense, soft "thuck".
  scoopIn() {
    if (!live() || !limit('scoopIn', 120)) return
    const t = ctx.currentTime
    noise({ t, type: 'lowpass', f: 900, f2: 180, a: 0.004, d: 0.16, gain: 0.2, white: false })
    tone({ t, f: 150, f2: 70, a: 0.004, d: 0.12, gain: 0.16 })
    noise({ t, f: 2600, q: 3, a: 0.001, d: 0.03, gain: 0.04 })
    buzz(12)
  },
  // Progress milestones while the ball rolls up (k = 1..4): a soft rising bubble.
  scoopTick(k = 1) {
    if (!live()) return
    const t = ctx.currentTime
    const f = 520 * semi(k * 3)
    tone({ t, f, f2: f * 1.5, a: 0.003, d: 0.07, gain: 0.06 })
    tone({ t: t + 0.02, f: f * 2, a: 0.002, d: 0.05, gain: 0.02 })
    buzz(8)
  },
  // The full ball breaking free of the tray: a creamy "shlup" + a sparkle.
  scooped() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 300, f2: 1500, q: 2.2, a: 0.01, d: 0.16, gain: 0.16, white: false })
    tone({ t, f: 260, f2: 720, a: 0.005, d: 0.14, gain: 0.16 })
    tone({ t: t + 0.09, f: 620, f2: 1240, a: 0.003, d: 0.08, gain: 0.08 })
    bell(t + 0.1, 2093, 0.07, sfxBus, 0.8)
    bell(t + 0.16, 2794, 0.05, sfxBus, 0.8)
    buzz([15, 20, 25])
  },
  // Something flying through the air.
  whoosh(len = 0.3) {
    if (!live() || !limit('whoosh', 80)) return
    noise({ f: 350, f2: 1500, q: 1.2, a: len * 0.45, d: len * 0.55, gain: 0.07 })
  },
  // A scoop landing on the cone (i = which scoop, so the stack climbs in pitch): a thick
  // wet plop + a tiny squelch.
  splat(i = 0) {
    if (!live() || !limit('splat', 50)) return
    const t = ctx.currentTime
    const p = semi(i * 4)
    tone({ t, f: 240 * p, f2: 95 * p, a: 0.003, d: 0.13, gain: 0.22 })
    noise({ t, type: 'lowpass', f: 1200, f2: 220, a: 0.003, d: 0.14, gain: 0.18, white: false })
    noise({ t: t + 0.03, f: 1800 * p, f2: 900 * p, q: 4, a: 0.002, d: 0.05, gain: 0.05 })
    tone({ t: t + 0.05, f: 520 * p, f2: 780 * p, a: 0.002, d: 0.06, gain: 0.05 })
    buzz(22)
  },
  // A finished cone: rising sparkle arpeggio.
  cone() {
    if (!live()) return
    const t = ctx.currentTime
    ;[0, 4, 7, 12].forEach((n, i) => bell(t + i * 0.06, 1047 * semi(n), 0.08, sfxBus, 0.6))
    buzz([20, 30, 20])
  },
  // Flavour machine nozzle squirt.
  squirt() {
    if (!live() || !limit('squirt', 120)) return
    noise({ f: 1800, f2: 600, q: 2, a: 0.01, d: 0.16, gain: 0.08 })
  },
  // Roller shutter: a rattling slide, a heavy clank when it hits the bottom (down = true).
  shutter(down) {
    if (!live() || !limit('shutter' + down, 300)) return
    const t = ctx.currentTime
    if (down) {
      noise({ t, f: 180, type: 'lowpass', d: 0.25, gain: 0.3, white: false })
      tone({ t, f: 90, f2: 50, type: 'square', d: 0.2, gain: 0.08, filter: 600 })
      buzz([40, 30, 60])
    } else {
      for (let i = 0; i < 8; i++) noise({ t: t + i * 0.07, f: 1400, q: 4, d: 0.04, gain: 0.05 })
    }
  },
  // Shutters starting to roll down (rattle), separate from the clank.
  rattle() {
    if (!live()) return
    const t = ctx.currentTime
    for (let i = 0; i < 12; i++) noise({ t: t + i * 0.05, f: 1100 + (i % 3) * 200, q: 5, d: 0.035, gain: 0.06 })
  },
  // Alarm siren while the shutters are down (on/off; one persistent voice).
  alarm(on) {
    if (!live()) return
    if (on && !alarmVoice) {
      const o = ctx.createOscillator()
      o.type = 'square'
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 1.6
      const depth = ctx.createGain()
      depth.gain.value = 260
      lfo.connect(depth).connect(o.frequency)
      o.frequency.value = 760
      const lp = ctx.createBiquadFilter()
      lp.frequency.value = 1800
      const g = ctx.createGain()
      g.gain.value = 0.0001
      g.gain.setTargetAtTime(0.045, ctx.currentTime, 0.05)
      o.connect(lp).connect(g).connect(sfxBus)
      o.start()
      lfo.start()
      alarmVoice = { o, lfo, g }
    } else if (!on && alarmVoice) {
      const v = alarmVoice
      alarmVoice = null
      v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08)
      setTimeout(() => {
        v.o.stop()
        v.lfo.stop()
      }, 500)
    }
  },
  // The anomaly vanishing: a reversed whoosh with a low drop.
  poof() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 3000, f2: 200, q: 0.8, a: 0.02, d: 0.45, gain: 0.18 })
    tone({ t, f: 600, f2: 70, type: 'sawtooth', d: 0.5, gain: 0.06, filter: 1200 })
  },
  // A happy customer (little two-note hum) / an upset one (descending buzz).
  happy() {
    if (!live() || !limit('happy', 200)) return
    const t = ctx.currentTime
    tone({ t, f: 660, type: 'triangle', d: 0.1, gain: 0.1 })
    tone({ t: t + 0.11, f: 990, type: 'triangle', d: 0.16, gain: 0.1 })
  },
  sad() {
    if (!live() || !limit('sad', 200)) return
    const t = ctx.currentTime
    tone({ t, f: 330, f2: 196, type: 'sawtooth', d: 0.4, gain: 0.06, filter: 1200 })
  },
  // A door opening (creak up) or closing (thud).
  door(open) {
    if (!live() || !limit('door', 150)) return
    if (open) noise({ f: 500, f2: 900, q: 6, a: 0.05, d: 0.25, gain: 0.05 })
    else noise({ f: 220, type: 'lowpass', d: 0.12, gain: 0.14, white: false })
  },
  // Big payout: a cascade of coins.
  cash() {
    if (!live()) return
    const t = ctx.currentTime
    for (let i = 0; i < 6; i++) bell(t + i * 0.05, 2400 + (i % 3) * 300, 0.05, sfxBus, 0.3)
    buzz([30, 20, 30])
  },
  // --- Anomalies (g = 0..1 loudness by distance to the player) ---
  // The first anomaly reaches the window: a dissonant low stab and a falling bell.
  anomaly() {
    if (!live()) return
    const t = ctx.currentTime
    tone({ t, f: 98, f2: 82, type: 'sawtooth', a: 0.02, d: 1.2, gain: 0.12, filter: 700 })
    tone({ t, f: 104, f2: 87, type: 'sawtooth', a: 0.02, d: 1.2, gain: 0.1, filter: 700 })
    bell(t + 0.05, 1480, 0.09, sfxBus, 1.2)
    bell(t + 0.05, 1568, 0.07, sfxBus, 1.2)
    noise({ t, f: 300, f2: 90, type: 'lowpass', a: 0.01, d: 0.6, gain: 0.18, white: false })
    buzz([60, 40, 60])
  },
  // A hand shooting through the window: quick rising whoosh + a grab click.
  snatch() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 500, f2: 3200, q: 1, a: 0.02, d: 0.18, gain: 0.16 })
    noise({ t: t + 0.16, f: 1800, q: 6, d: 0.03, gain: 0.12 })
    tone({ t: t + 0.16, f: 300, f2: 120, type: 'square', d: 0.06, gain: 0.05, filter: 900 })
  },
  // The till being emptied: the drawer bell, then coins cascading DOWN in pitch.
  steal() {
    if (!live()) return
    const t = ctx.currentTime
    bell(t, 2093, 0.1, sfxBus, 0.5)
    for (let i = 0; i < 12; i++) bell(t + 0.08 + i * 0.055, 2600 - i * 130 + (i % 2) * 90, 0.05, sfxBus, 0.25)
    noise({ t: t + 0.05, f: 5000, type: 'highpass', a: 0.05, d: 0.6, gain: 0.04 })
    tone({ t: t + 0.4, f: 220, f2: 110, type: 'sawtooth', d: 0.5, gain: 0.05, filter: 900 })
    buzz([40, 30, 40, 30, 80])
  },
  // A creepy "heh heh heh heh": formant-ish saw pulses falling in pitch, with breath.
  laugh() {
    if (!live()) return
    const t = ctx.currentTime
    for (let i = 0; i < 5; i++) {
      const f = 210 - i * 14
      tone({ t: t + i * 0.15, f: f * 1.15, f2: f, type: 'sawtooth', a: 0.01, d: 0.1, gain: 0.12, filter: 1400 })
      tone({ t: t + i * 0.15, f: f * 2.3, f2: f * 2, type: 'square', a: 0.01, d: 0.07, gain: 0.03, filter: 2400 })
      noise({ t: t + i * 0.15, f: 1800, q: 1.5, a: 0.01, d: 0.09, gain: 0.05 })
    }
  },
  // The Giant's footstep: a heavy low thud.
  stomp(g = 1) {
    if (!live() || g <= 0.02 || !limit('stomp', 180)) return
    const t = ctx.currentTime
    tone({ t, f: 70, f2: 38, type: 'sine', a: 0.005, d: 0.22, gain: 0.22 * g })
    noise({ t, f: 180, type: 'lowpass', d: 0.12, gain: 0.12 * g, white: false })
  },
  // The Turner's neck snapping round: two dry cracks.
  crack(g = 1) {
    if (!live() || g <= 0.02 || !limit('crack', 150)) return
    const t = ctx.currentTime
    for (const dt of [0, 0.05]) noise({ t: t + dt, f: 2600, q: 3, a: 0.002, d: 0.025, gain: 0.12 * g })
    noise({ t, f: 500, f2: 300, q: 4, a: 0.01, d: 0.12, gain: 0.05 * g })
  },
  // The Glitch skipping: a bitcrushed zap.
  glitch(g = 1) {
    if (!live() || g <= 0.02 || !limit('glitch', 90)) return
    const t = ctx.currentTime
    const f = 300 + Math.random() * 1200
    tone({ t, f, f2: f * (Math.random() < 0.5 ? 0.5 : 2), type: 'square', a: 0.002, d: 0.06, gain: 0.05 * g, filter: 3000 })
    noise({ t, f: 4000, q: 2, a: 0.002, d: 0.04, gain: 0.05 * g })
  },
  // --- Penguin Helper (g = 0..1 loudness by distance to the player) ---
  // Little flipper-foot pat while it waddles.
  waddle(g = 1) {
    if (!live() || !limit('waddle', 90)) return
    noise({ f: 700 + Math.random() * 300, q: 3, d: 0.035, gain: 0.035 * g })
    noise({ f: 220, type: 'lowpass', d: 0.04, gain: 0.04 * g, white: false })
  },
  // Cheerful squeaks: hired / woken up.
  penguinHappy() {
    if (!live()) return
    const t = ctx.currentTime
    ;[0, 5, 9].forEach((n, i) => {
      const f = 880 * semi(n)
      tone({ t: t + i * 0.09, f, f2: f * 1.35, type: 'triangle', d: 0.08, gain: 0.1 })
      tone({ t: t + i * 0.09 + 0.04, f: f * 1.3, f2: f, type: 'sine', d: 0.06, gain: 0.06 })
    })
    bell(t + 0.3, 1760, 0.07, sfxBus, 0.6)
  },
  // Ice tossed onto the belt.
  toss(g = 1) {
    if (!live() || !limit('toss', 120)) return
    noise({ f: 400, f2: 2200, q: 0.8, a: 0.06, d: 0.18, gain: 0.1 * g })
    tone({ f: 620, f2: 1100, type: 'triangle', d: 0.08, gain: 0.06 * g })
  },
  // A long sleepy yawn sliding down.
  yawn(g = 1) {
    if (!live()) return
    const t = ctx.currentTime
    tone({ t, f: 520, f2: 760, type: 'sawtooth', a: 0.25, d: 0.35, gain: 0.07 * g, filter: 1300 })
    tone({ t: t + 0.55, f: 700, f2: 240, type: 'sawtooth', a: 0.05, d: 0.9, gain: 0.07 * g, filter: 1100 })
    noise({ t: t + 0.5, f: 900, f2: 400, q: 1.5, a: 0.1, d: 0.8, gain: 0.05 * g, white: false })
  },
  // One snore: a raspy inhale, then a whistling exhale.
  snore(g = 1) {
    if (!live() || !limit('snore', 800)) return
    const t = ctx.currentTime
    noise({ t, f: 260, f2: 520, type: 'bandpass', q: 2, a: 0.45, d: 0.35, gain: 0.16 * g, white: false })
    tone({ t, f: 70, f2: 95, type: 'sawtooth', a: 0.45, d: 0.35, gain: 0.05 * g, filter: 380 })
    tone({ t: t + 1.0, f: 1500, f2: 900, type: 'sine', a: 0.1, d: 0.6, gain: 0.03 * g })
    noise({ t: t + 1.0, f: 1200, f2: 600, q: 4, a: 0.1, d: 0.55, gain: 0.04 * g })
  },
  // Penguin Coffee: a pour (bubbly noise) and a perky rising chime.
  coffee() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 900, f2: 1800, q: 2, a: 0.05, d: 0.6, gain: 0.08 })
    for (let i = 0; i < 6; i++) tone({ t: t + 0.05 + i * 0.08, f: 500 + Math.random() * 400, f2: 900, type: 'sine', d: 0.05, gain: 0.04 })
    ;[0, 4, 7, 12, 16].forEach((n, i) => bell(t + 0.45 + i * 0.06, 1047 * semi(n), 0.08))
    buzz(25)
  },
  // A wake-up poke: a bonk + a grumpy squeak that rises as it gets closer to waking.
  poke(k = 0) {
    if (!live() || !limit('poke', 60)) return
    const t = ctx.currentTime
    noise({ t, f: 260, f2: 120, type: 'lowpass', d: 0.08, gain: 0.14, white: false })
    const f = 420 + k * 520
    tone({ t: t + 0.03, f, f2: f * 0.7, type: 'triangle', d: 0.1, gain: 0.09 })
    buzz(15)
  },
  // Soft sneaker tap on asphalt.
  // --- Night shift ------------------------------------------------------------------
  // Eerie bed under the night: two detuned low saws through a slow-swept lowpass, plus
  // wind (pink noise). level 0..1; also ducks the music.
  night(level) {
    if (!live()) return
    const want = Math.max(0, Math.min(1, level))
    if (Math.abs(want - musicDuck * 1.25) > 0.01) {
      musicDuck = want * 0.8
      applyLevels()
    }
    if (!nightVoice) {
      if (want <= 0) return
      const g = ctx.createGain()
      g.gain.value = 0.0001
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 260
      lp.Q.value = 4
      const sweep = ctx.createOscillator()
      sweep.frequency.value = 0.07
      const sweepG = ctx.createGain()
      sweepG.gain.value = 140
      sweep.connect(sweepG).connect(lp.frequency)
      const nodes = [sweep]
      for (const f of [55, 55.6, 82.4]) {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = f
        const og = ctx.createGain()
        og.gain.value = f > 80 ? 0.25 : 0.5
        o.connect(og).connect(lp)
        nodes.push(o)
      }
      const wind = ctx.createBufferSource()
      wind.buffer = pinkBuf
      wind.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 500
      bp.Q.value = 0.7
      const gust = ctx.createOscillator()
      gust.frequency.value = 0.11
      const gustG = ctx.createGain()
      gustG.gain.value = 260
      gust.connect(gustG).connect(bp.frequency)
      const wg = ctx.createGain()
      wg.gain.value = 0.7
      wind.connect(bp).connect(wg).connect(g)
      nodes.push(wind, gust)
      lp.connect(g)
      g.connect(sfxBus)
      for (const n of nodes) n.start()
      nightVoice = { g, nodes, level: 0 }
    }
    const v = nightVoice
    if (Math.abs(want - v.level) < 0.02) return
    v.level = want
    v.g.gain.setTargetAtTime(Math.max(0.0001, want * 0.12), ctx.currentTime, 1.2)
  },
  // Danger: a heartbeat that speeds up with level, and a thin high tension tone. 0 = off.
  danger(level) {
    if (!live()) return
    const want = Math.max(0, Math.min(1, level))
    if (!dangerVoice) {
      if (want <= 0) return
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = 1760
      const o2 = ctx.createOscillator()
      o2.type = 'sine'
      o2.frequency.value = 1767
      const g = ctx.createGain()
      g.gain.value = 0.0001
      o.connect(g)
      o2.connect(g)
      g.connect(sfxBus)
      o.start()
      o2.start()
      dangerVoice = { o, o2, g, level: 0, next: ctx.currentTime }
      dangerVoice.timer = setInterval(() => {
        const d = dangerVoice
        if (!d || !live() || d.level <= 0) return
        const now = ctx.currentTime
        while (d.next < now + 0.15) {
          const t = Math.max(d.next, now)
          // lub-dub
          tone({ t, f: 62, f2: 40, d: 0.16, gain: 0.5 * (0.5 + d.level * 0.5), filter: 200 })
          tone({ t: t + 0.17, f: 54, f2: 36, d: 0.14, gain: 0.35 * (0.5 + d.level * 0.5), filter: 200 })
          d.next = t + 60 / (70 + d.level * 90)
        }
      }, 60)
    }
    const v = dangerVoice
    if (Math.abs(want - v.level) < 0.02) return
    v.level = want
    v.g.gain.setTargetAtTime(Math.max(0.0001, want * 0.012), ctx.currentTime, 0.3)
  },
  // The power dies: a falling whine and a heavy clunk.
  powerDown() {
    if (!live()) return
    const t = ctx.currentTime
    tone({ t, f: 420, f2: 38, type: 'sawtooth', a: 0.01, d: 1.3, gain: 0.12, filter: 900 })
    tone({ t, f: 120, f2: 30, type: 'square', a: 0.01, d: 1.1, gain: 0.06, filter: 400 })
    noise({ t: t + 0.02, f: 140, type: 'lowpass', d: 0.35, gain: 0.5, white: false })
    noise({ t, f: 3000, q: 3, d: 0.12, gain: 0.15 })
    buzz([60, 40, 120])
  },
  // The power comes back: a rising hum, a click and a bright chord.
  powerUp() {
    if (!live()) return
    const t = ctx.currentTime
    tone({ t, f: 50, f2: 240, type: 'sawtooth', a: 0.05, d: 0.9, gain: 0.08, filter: 1200 })
    noise({ t, f: 2400, q: 6, d: 0.05, gain: 0.2 })
    for (const [i, n] of [0, 4, 7, 12].entries()) bell(t + 0.35 + i * 0.07, 523.25 * semi(n), 0.13)
  },
  // A breaker switch flipped: a heavy plastic clack.
  breaker(good = true) {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 1800, q: 4, d: 0.035, gain: 0.35 })
    noise({ t, f: 220, type: 'lowpass', d: 0.08, gain: 0.35, white: false })
    tone({ t: t + 0.02, f: good ? 880 : 300, f2: good ? 1320 : 220, type: 'triangle', d: 0.1, gain: 0.07 })
    buzz(15)
  },
  // Electric crackle: a few random short bursts.
  spark(g = 1) {
    if (!live() || !limit('spark', 70)) return
    const t = ctx.currentTime
    for (let i = 0; i < 4; i++) noise({ t: t + Math.random() * 0.12, f: 3000 + Math.random() * 4000, q: 8, a: 0.001, d: 0.02 + Math.random() * 0.03, gain: 0.12 * g })
    tone({ t, f: 120, type: 'sawtooth', d: 0.08, gain: 0.03 * g, filter: 2000 })
  },
  // A wire plugged in / dropped.
  wire(ok = true) {
    if (!live()) return
    const t = ctx.currentTime
    if (ok) {
      noise({ t, f: 2600, q: 5, d: 0.03, gain: 0.3 })
      tone({ t: t + 0.03, f: 660, f2: 990, type: 'triangle', d: 0.14, gain: 0.12 })
      this.spark(0.7)
    } else {
      tone({ t, f: 140, f2: 90, type: 'square', d: 0.18, gain: 0.07, filter: 900 })
    }
    buzz(ok ? 20 : [30, 30, 30])
  },
  // Tape wrapped round a cut: a sticky rip.
  tape() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 1500, f2: 5000, q: 1.5, a: 0.01, d: 0.22, gain: 0.25 })
    for (let i = 0; i < 6; i++) noise({ t: t + i * 0.03, f: 2500, q: 6, a: 0.001, d: 0.015, gain: 0.08 })
    buzz(25)
  },
  // Digital static / glitch burst.
  glitch(g = 1) {
    if (!live() || !limit('glitch', 90)) return
    const t = ctx.currentTime
    noise({ t, f: 4000, type: 'highpass', a: 0.002, d: 0.12, gain: 0.12 * g })
    tone({ t, f: 80 + Math.random() * 600, type: 'square', d: 0.06, gain: 0.04 * g, filter: 3000 })
    tone({ t: t + 0.06, f: 900 + Math.random() * 900, type: 'square', d: 0.04, gain: 0.03 * g, filter: 4000 })
  },
  // A monster shows up: a detuned descending screech over a deep boom.
  screech() {
    if (!live() || !limit('screech', 600)) return
    const t = ctx.currentTime
    for (const [f, d] of [[1400, 0], [1480, 0.02], [960, 0.05]]) tone({ t: t + d, f, f2: f * 0.35, type: 'sawtooth', a: 0.02, d: 1.0, gain: 0.07, filter: 3500 })
    noise({ t, f: 2000, f2: 600, q: 2, a: 0.02, d: 0.9, gain: 0.2 })
    tone({ t, f: 70, f2: 28, type: 'sine', a: 0.01, d: 1.4, gain: 0.45 })
    buzz([100, 50, 200])
  },
  // A low growl (the stalker close by).
  growl(g = 1) {
    if (!live() || !limit('growl', 1400)) return
    const t = ctx.currentTime
    tone({ t, f: 70, f2: 52, type: 'sawtooth', a: 0.15, d: 0.9, gain: 0.12 * g, filter: 320 })
    tone({ t, f: 73, f2: 50, type: 'sawtooth', a: 0.15, d: 0.9, gain: 0.1 * g, filter: 320 })
    noise({ t, f: 300, q: 1, a: 0.2, d: 0.8, gain: 0.12 * g, white: false })
  },
  // The watcher steps closer while you're not looking: a reversed swell and a knock.
  creep() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 300, f2: 2500, q: 2, a: 0.35, d: 0.05, gain: 0.18 })
    noise({ t: t + 0.4, f: 120, type: 'lowpass', d: 0.15, gain: 0.4, white: false })
  },
  // You got hit.
  hurt() {
    if (!live()) return
    const t = ctx.currentTime
    noise({ t, f: 180, type: 'lowpass', d: 0.25, gain: 0.7, white: false })
    noise({ t, f: 2400, q: 1, d: 0.12, gain: 0.25 })
    tone({ t, f: 300, f2: 90, type: 'square', d: 0.25, gain: 0.08, filter: 1200 })
    buzz([80])
  },
  // Caught: a long scream into a low drone that fades.
  death() {
    if (!live()) return
    const t = ctx.currentTime
    this.screech()
    tone({ t: t + 0.3, f: 110, f2: 27.5, type: 'sawtooth', a: 0.05, d: 2.6, gain: 0.16, filter: 600 })
    noise({ t: t + 0.3, f: 800, f2: 80, q: 0.8, a: 0.05, d: 2.4, gain: 0.25, white: false })
    buzz([200, 80, 400])
  },
  // Safe inside: a soft rising shimmer.
  safe() {
    if (!live() || !limit('safe', 1500)) return
    const t = ctx.currentTime
    for (const [i, n] of [0, 7, 12].entries()) bell(t + i * 0.09, 392 * semi(n), 0.08, sfxBus, 0.7)
  },
  // Dusk / dawn stingers.
  dusk() {
    if (!live()) return
    const t = ctx.currentTime
    for (const [i, n] of [12, 8, 3, 0].entries()) bell(t + i * 0.22, 261.63 * semi(n), 0.12, sfxBus, 1.4)
    tone({ t, f: 65.4, type: 'sine', a: 0.5, d: 2.5, gain: 0.2 })
  },
  dawn() {
    if (!live()) return
    const t = ctx.currentTime
    for (const [i, n] of [0, 4, 7, 12, 16].entries()) bell(t + i * 0.12, 392 * semi(n), 0.14, sfxBus, 1.2)
  },
  // A lamp flickering out: buzz-buzz-click.
  flicker() {
    if (!live() || !limit('flicker', 120)) return
    const t = ctx.currentTime
    tone({ t, f: 120, type: 'sawtooth', d: 0.06, gain: 0.05, filter: 1800 })
    noise({ t, f: 5000, q: 4, a: 0.001, d: 0.02, gain: 0.08 })
  },
  // SHIFT OVER: a sad slide then counting ticks are separate (tick()).
  shiftOver() {
    if (!live()) return
    const t = ctx.currentTime
    for (const [i, n] of [7, 6, 5, 0].entries()) tone({ t: t + i * 0.28, f: 392 * semi(n - 7), type: 'triangle', a: 0.01, d: i === 3 ? 0.9 : 0.25, gain: 0.14 })
    noise({ t: t + 1.0, f: 200, type: 'lowpass', d: 0.4, gain: 0.3, white: false })
  },
  step(left) {
    if (!live()) return
    noise({ f: left ? 1300 : 1500, q: 2.5, d: 0.04, gain: 0.05 })
    noise({ f: 160, type: 'lowpass', d: 0.05, gain: 0.07, white: false })
  },
}

// --- Ambience: the sea washing on the beach --------------------------------------
function startAmbience() {
  const s = ctx.createBufferSource()
  s.buffer = pinkBuf
  s.loop = true
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 700
  const swell = ctx.createGain()
  swell.gain.value = 0.5
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.12
  const depth = ctx.createGain()
  depth.gain.value = 0.35
  lfo.connect(depth).connect(swell.gain)
  s.connect(lp).connect(swell).connect(ambBus)
  s.start()
  lfo.start()
}

// --- Music --------------------------------------------------------------------------
const BPM = 112
const STEP = 60 / BPM / 2 // eighth notes
// Chords as semitones from C4 (C, G, Am, F), two bars each loop of 4 chords.
const CHORDS = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]]
const BASS = [0, 7, 9, 5]
// Melody per chord, 8 eighths (null = rest), C pentatonic so it always fits.
const MELODY = [
  [12, null, 16, 19, 16, null, 14, 12],
  [14, null, 19, null, 21, 19, 16, null],
  [16, null, 12, 16, 21, null, 19, 16],
  [17, 16, 14, null, 12, null, 9, null],
  [19, null, 16, 19, 24, null, 21, 19],
  [21, 19, 16, null, 14, null, 19, null],
  [16, 19, 21, null, 24, 21, 19, 16],
  [14, null, 12, null, 12, null, null, null],
]
const C4 = 261.63
let stepIndex = 0
let nextTime = 0
function startMusic() {
  nextTime = ctx.currentTime + 0.3
  setInterval(schedule, 50)
}
function schedule() {
  if (!ctx || ctx.state !== 'running') return
  if (nextTime < ctx.currentTime - 1) nextTime = ctx.currentTime + 0.05 // woke up from a pause
  while (nextTime < ctx.currentTime + 0.2) {
    playStep(stepIndex, nextTime)
    stepIndex = (stepIndex + 1) % 64 // 8 bars of 8 eighths
    nextTime += STEP
  }
}
function playStep(i, t) {
  if (!prefs.music) return
  const bar = Math.floor(i / 8)
  const e = i % 8
  const chord = CHORDS[Math.floor(bar / 2) % 4]
  const root = BASS[Math.floor(bar / 2) % 4]
  // Bass: root on 1 and 5, octave pop on the and-of-4.
  if (e === 0 || e === 4) tone({ t, f: (C4 / 4) * semi(root), type: 'triangle', d: STEP * 2.6, gain: 0.32, bus: musicBus })
  if (e === 7) tone({ t, f: (C4 / 2) * semi(root), type: 'triangle', d: STEP * 0.8, gain: 0.2, bus: musicBus })
  // Off-beat chord stabs (ska-ish bounce).
  if (e % 2 === 1) for (const n of chord) tone({ t, f: C4 * semi(n), type: 'square', d: STEP * 0.7, gain: 0.025, bus: musicBus, filter: 1600 })
  // Light percussion: shaker every eighth, a kick on 1 and 5, clap on 3 and 7.
  noise({ t, f: 8000, type: 'highpass', d: 0.03, gain: e % 2 ? 0.035 : 0.02, bus: musicBus })
  if (e === 0 || e === 4) tone({ t, f: 120, f2: 45, d: 0.16, gain: 0.35, bus: musicBus })
  if (e === 2 || e === 6) noise({ t, f: 1500, q: 0.9, d: 0.09, gain: 0.12, bus: musicBus })
  const m = MELODY[bar][e]
  if (m != null) bell(t, C4 * semi(m), 0.07, musicBus, 0.5)
}
