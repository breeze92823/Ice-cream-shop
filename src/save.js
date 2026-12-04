// The player's progress. Nothing is kept in the browser: the game server's database is the only
// save (net/net.js sends snapshot() and hydrates from the server's copy). This is the live copy in
// memory; without a server it lasts the page only. Every change goes through these helpers so the
// HUD hears about it (onChange) and it gets sent.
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
  savedAt: 0, // ms of the last change
  synced: false, // this copy has been matched with the server's save
  dirty: false, // it has changes the server hasn't been sent
})
// What the server stores from the client (backend sanitize.ts). The wheel and daily fields
// (and items.spins) are the server's own.
const SYNCED = ['cash', 'wins', 'chapterWins', 'upgrades', 'items', 'owned', 'cls', 'classesOwned', 'bestRun', 'tools', 'savedAt']

export const save = fresh()
// With UNLIMITED_MONEY the real balance is set aside and is what gets sent.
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

// fn(save, what) after every change; returns an unsubscribe. `what` is 'sync' for changes that
// came from the server or an account switch.
export function onChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit(what) {
  for (const fn of listeners) fn(save, what)
}
export function changed(what) {
  save.savedAt = Date.now()
  save.dirty = true
  emit(what)
}

// --- Server sync (net/net.js) -----------------------------------------------------------------
let owner = null // who this copy belongs to: null until the first identity, 'guest' or an account id

// Another player signed in or out: start clean, the server sends their save. Progress made before
// the first identity was known stays.
export function useOwner(id) {
  if (id === owner) return
  const first = owner === null
  owner = id
  if (first) return
  load(fresh())
  emit('sync')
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
  const next = { ...fresh(), ...stored() }
  const base = fresh()
  for (const k of SYNCED) next[k] = doc[k] !== undefined ? doc[k] : base[k]
  next.items = { ...base.items, ...doc.items, spins: save.items.spins }
  if (!next.tools?.owned) next.tools = base.tools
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
