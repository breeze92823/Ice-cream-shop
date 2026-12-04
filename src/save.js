// The player's progress, kept in localStorage (no backend yet). Every change goes
// through these helpers so the HUD hears about it (onChange) and it is saved.
import { ECONOMY } from './config.js'

const fresh = () => ({
  cash: ECONOMY.startCash,
  wins: 0,
  chapterWins: {}, // chapter id -> wins
  upgrades: {}, // upgrade id -> level
  items: { hearts: 0, revives: 0, spins: 0, blaster: 0 },
  owned: {}, // one-time shop purchases
  cls: null, // equipped class id
  classesOwned: {},
  wheelAt: 0, // ms of the last free wheel spin
  dailyAt: 0, // ms of the last daily claim
  dailyStreak: 0,
  bestRun: 0, // s, 0 = none yet
})

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(ECONOMY.saveKey) || 'null')
    if (raw && typeof raw === 'object') {
      const f = fresh()
      return { ...f, ...raw, items: { ...f.items, ...raw.items } }
    }
  } catch {
    // Corrupt or blocked storage: start fresh.
  }
  return fresh()
}

export const save = load()
const listeners = new Set()

let pending = 0
function persist() {
  clearTimeout(pending)
  pending = setTimeout(() => {
    try {
      localStorage.setItem(ECONOMY.saveKey, JSON.stringify(save))
    } catch {
      // Storage full or blocked: this session only.
    }
  }, 150)
}

// fn(save, what) after every change; returns an unsubscribe.
export function onChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function changed(what) {
  persist()
  for (const fn of listeners) fn(save, what)
}

export function addCash(n) {
  save.cash = Math.max(0, Math.round(save.cash + n))
  changed('cash')
}
// Spends if affordable; returns whether it did.
export function spend(n) {
  if (save.cash < n) return false
  save.cash -= n
  changed('cash')
  return true
}
export function addItem(kind, n) {
  if (kind === 'cash') return addCash(n)
  save.items[kind] = (save.items[kind] || 0) + n
  changed('items')
}

export const upgradeLevel = (id) => save.upgrades[id] || 0
export function upgradePrice(u, level = upgradeLevel(u.id)) {
  return Math.round((u.base * Math.pow(u.growth, level)) / 10) * 10
}
export const chapterUnlocked = (ch) => !ch.unlock || (save.chapterWins[ch.unlock] || 0) > 0
