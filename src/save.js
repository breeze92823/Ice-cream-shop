// The player's progress. Every change goes through these helpers so the HUD hears about it
// (onChange) and it is saved: always in localStorage, and for signed-in players also on the game
// server (net/net.js sends snapshot() and hydrates from the server's copy).
// The browser keeps one save per owner: the guest's, and a cached copy per signed-in account.
import { ECONOMY, UNLIMITED_AMOUNT, UNLIMITED_MONEY } from './config.js'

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
  bestRun: 0, // s to the run goal, 0 = none yet
  tools: { owned: { bucket: 0 }, equipped: 'bucket' }, // carry tools (run/upgrades.js): id -> level
  savedAt: 0, // ms of the last local change
  synced: false, // this copy has been matched with the account's server save
  dirty: false, // it has changes the server hasn't been sent
})
// What the server stores from the client (backend sanitize.ts). The wheel and daily fields
// (and items.spins) are the server's own.
const SYNCED = ['cash', 'wins', 'chapterWins', 'upgrades', 'items', 'owned', 'cls', 'classesOwned', 'bestRun', 'tools', 'savedAt']

let owner = '' // '' = guest, else the account id
const keyFor = (id) => (id ? `${ECONOMY.saveKey}:u:${id}` : ECONOMY.saveKey)
// Which account has taken the guest save over (only the first new account does).
const ADOPTED_KEY = `${ECONOMY.saveKey}:adopted`

function read(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null')
    return raw && typeof raw === 'object' ? raw : null
  } catch {
    return null // Corrupt or blocked storage.
  }
}
function merged(raw) {
  const f = fresh()
  if (!raw) return f
  const out = { ...f, ...raw, items: { ...f.items, ...raw.items } }
  if (!out.tools?.owned) out.tools = f.tools
  return out
}

export const save = merged(read(keyFor(owner)))
// With UNLIMITED_MONEY the real balance is set aside and is what stays stored.
let realCash = save.cash
if (UNLIMITED_MONEY) save.cash = UNLIMITED_AMOUNT
const listeners = new Set()

const stored = () => (UNLIMITED_MONEY ? { ...save, cash: realCash } : { ...save })

// Replaces the live save in place (other modules hold the `save` object).
function load(next) {
  for (const k of Object.keys(save)) delete save[k]
  Object.assign(save, next)
  realCash = save.cash
  if (UNLIMITED_MONEY) save.cash = UNLIMITED_AMOUNT
}

let pending = 0
export function flush() {
  clearTimeout(pending)
  pending = 0
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(stored()))
  } catch {
    // Storage full or blocked: this session only.
  }
}
function persist() {
  clearTimeout(pending)
  pending = setTimeout(flush, 150)
}

// fn(save, what) after every change; returns an unsubscribe. `what` is 'sync' for changes that
// came from the server or an account switch.
export function onChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit(what) {
  persist()
  for (const fn of listeners) fn(save, what)
}
export function changed(what) {
  save.savedAt = Date.now()
  save.dirty = true
  emit(what)
}

// --- Server sync (net/net.js) -----------------------------------------------------------------
export const saveOwner = () => owner

// Switches to another owner's browser copy. An account without one starts from the guest save
// if no other account has taken it yet, else fresh.
export function useOwner(id) {
  if (id === owner) return
  flush()
  owner = id
  let raw = read(keyFor(id))
  if (!raw && id) {
    const adopted = adoptedBy()
    if (!adopted || adopted === id) raw = { ...read(keyFor('')), synced: false, dirty: false }
  }
  load(merged(raw))
  emit('sync')
}
function adoptedBy() {
  try {
    return localStorage.getItem(ADOPTED_KEY) || ''
  } catch {
    return ''
  }
}
export function claimGuestSave() {
  try {
    if (owner && !adoptedBy()) localStorage.setItem(ADOPTED_KEY, owner)
  } catch {
    // Storage blocked.
  }
}

export function snapshot() {
  const all = stored()
  const out = Object.fromEntries(SYNCED.map((k) => [k, all[k]]))
  const { spins: _serverOwned, ...items } = out.items
  out.items = items
  return out
}

// The server's saved progress replaces this copy.
export function hydrate(doc) {
  const next = merged(stored())
  for (const k of SYNCED) if (doc[k] !== undefined) next[k] = doc[k]
  next.items = { ...fresh().items, ...(doc.items ?? next.items), spins: next.items.spins }
  next.synced = true
  next.dirty = false
  load(next)
  emit('sync')
}

// Server-owned values (wheel, daily) mirrored into the save.
export function applyServer({ spins, ...fields }) {
  Object.assign(save, fields)
  if (spins !== undefined) save.items.spins = spins
  emit('sync')
}

export function markSynced() {
  save.synced = true
  save.dirty = false
  persist()
}

// --- Money and items --------------------------------------------------------------------------
export function addCash(n) {
  if (UNLIMITED_MONEY) return changed('cash')
  save.cash = Math.max(0, Math.round(save.cash + n))
  realCash = save.cash
  changed('cash')
}
// Spends if affordable; returns whether it did.
export function spend(n) {
  if (save.cash < n) return false
  if (!UNLIMITED_MONEY) realCash = save.cash -= n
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
