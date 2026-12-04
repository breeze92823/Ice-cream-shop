// Player modes (MODES in config.js):
//   'character' - third-person: the chase camera orbits the visible avatar.
//   'player'    - first-person: the camera is the player's eyes, the avatar is
//                 hidden and the body always faces where the camera looks.
// V toggles; wheeling all the way in / back out switches too (camera.js).
import { MODES, START_MODE } from './config.js'

let mode = START_MODE
let locked = null // a mode forced by the game (the run is always first person)
const listeners = new Set()

export const getMode = () => mode
export const isFirstPerson = () => mode === 'player'

function apply(next) {
  if (!MODES.includes(next) || next === mode) return
  mode = next
  for (const fn of listeners) fn(mode)
}

// Player choice (V, wheel, CAM button): ignored while a mode is locked.
export function setMode(next) {
  if (locked) return
  apply(next)
}

// Forces `next` and keeps it until unlockMode(); unlockMode(to) switches to `to` after.
export function lockMode(next) {
  locked = next
  apply(next)
}
export function unlockMode(to) {
  locked = null
  if (to) apply(to)
}
export const isModeLocked = () => !!locked

export function toggleMode() {
  if (locked) return
  setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length])
}

// fn(mode) on every change; also called once now.
export function onModeChanged(fn) {
  listeners.add(fn)
  fn(mode)
  return () => listeners.delete(fn)
}
