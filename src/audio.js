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
const prefs = { music: true, sfx: true }
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem(AUDIO.storageKey) || '{}'))
} catch {
  // Defaults.
}
const prefListeners = new Set()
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
  musicBus.gain.setTargetAtTime(prefs.music ? AUDIO.music : 0, t, 0.3)
}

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
  // Soft sneaker tap on asphalt.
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
