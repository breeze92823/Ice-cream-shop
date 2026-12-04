// Colyseus link to ../Ice-cream-shop-backend (room "world").
// Signed-in players' progress lives on the server: on join it answers with `progress` (the saved
// doc -> save.hydrate), `noProgress` (new account, guest or no database: keep the browser copy and
// send it) or `serverError` (the save could not be read: never overwrite it). After that
// snapshot() goes out as `saveProgress` shortly after every change, and when the tab hides.
// For stored accounts the server also owns the Free Spin wheel and Daily Rewards
// (serverRewards()); guests and offline players use the browser's own rules (ui/panels.js).
// It sends the lobby leaderboards, carries the LIMITED stock, and relays the roster that
// remotePlayers.js draws.
// Never throws and never blocks play: without a server the game runs on the browser save.
import { Client } from '@colyseus/sdk'
import { DEV_MODE, NET, SERVER_URL } from '../config.js'
import { applyServer, claimGuestSave, flush, hydrate, markSynced, onChange, save, snapshot, useOwner } from '../save.js'
import {
  authState, canResolveServer, getEquippedAvatar, getOutfitKey, getPfp, getProportions, getToken, launchRoomId, locateRoom, partyJoined, reportPlayer, resolveServerEndpoint, subscribeAuth, updateRoom,
} from '../bloxity.js'

export const net = { room: null, connected: false, loaded: false, persisted: false, leaderboard: null, username: '' }

export const hasServer = () => !!(SERVER_URL || canResolveServer())
// The wheel and daily reward are the server's for this player.
export const serverRewards = () => net.connected && net.loaded && net.persisted
// The server's clock for those countdowns; the device's own otherwise.
let clockOffset = 0
export const rewardNow = () => Date.now() + (serverRewards() ? clockOffset : 0)

// --- Identity ---------------------------------------------------------------------------------
// Signed-in players use their Bloxity id; everyone else a per-browser guest id (never saved on
// the server). Dev mode (no SDK) plays as a per-browser dev id so a local server with Mongo keeps
// its progress.
function storedId(key, make) {
  try {
    let id = localStorage.getItem(key)
    if (!id) localStorage.setItem(key, (id = make()))
    return id
  } catch {
    return make()
  }
}
const rand = () => Math.random().toString(36).slice(2, 10)
const isGuestId = (id) => id.startsWith('guest-')

function identity() {
  if (DEV_MODE) {
    const id = storedId('icecream.dev', () => `dev-${rand()}`)
    return { userId: id, username: `Dev ${id.slice(4, 8)}` }
  }
  const u = authState.user
  const id = u && (u._id || u.id || u.userId || u.uid)
  // A guest may carry a token too: the server then saves them under their verified guest id.
  if (!id) return { userId: storedId('icecream.guest', () => `guest-${rand()}`), username: String(authState.guest?.displayName || authState.guest?.username || 'Guest'), token: getToken() }
  // The server trusts only the token; userId names this browser's copy of the save.
  return { userId: String(id), username: String(u.displayName || u.username || u.name || 'Player'), token: getToken() }
}
const ownerOf = (userId) => (isGuestId(userId) ? '' : userId)

// --- Sending ----------------------------------------------------------------------------------
function send(type, payload) {
  try {
    net.room?.send(type, payload)
  } catch (err) {
    console.warn('[net] send failed', type, err)
  }
}

let sentId = ''
let saveTimer = 0
function saveNow() {
  clearTimeout(saveTimer)
  saveTimer = 0
  if (!serverRewards() || !save.dirty) return
  send('saveProgress', snapshot())
  markSynced()
}

// One request of each kind in flight; resolves with the server's answer, or { ok: false, reason }
// ('offline' | 'busy' | 'timeout') without one.
const waiting = {}
function request(type, payload, answer) {
  return new Promise((resolve) => {
    if (!net.connected || !net.loaded) return resolve({ ok: false, reason: 'offline' })
    if (waiting[answer]) return resolve({ ok: false, reason: 'busy' })
    const done = (msg) => {
      clearTimeout(timer)
      delete waiting[answer]
      resolve(msg)
    }
    const timer = setTimeout(() => done({ ok: false, reason: 'timeout' }), NET.requestTimeout * 1000)
    waiting[answer] = done
    send(type, payload)
  })
}
export const requestSpin = () => request('spin', {}, 'spinResult')
export const requestDaily = () => request('claimDaily', {}, 'dailyResult')
export const buySpin = () => send('buySpin', {})
export const requestAdSpin = (rewardToken) => request('adSpin', { rewardToken }, 'adSpinResult')
export const requestLimited = () => request('limited', {}, 'limited')
export const requestLimitedClaim = (id) => request('claimLimited', { id }, 'limitedResult')

// --- Party pads and emotes (lobby/party.js; backend pads.ts) -----------------------------------
const partyListeners = new Set()
// fn(type: 'pad' | 'party' | 'partyDenied' | 'partyStart' | 'lost', msg)
export function onParty(fn) {
  partyListeners.add(fn)
  return () => partyListeners.delete(fn)
}
const emitParty = (type, msg) => partyListeners.forEach((fn) => fn(type, msg))
export const online = () => net.connected
export const padPeek = (pad) => send('padPeek', { pad })
export const padJoin = (req) => send('padJoin', req)
export const padLeave = () => net.connected && send('padLeave', {})
// --- Co-op relay (run/coop.js; backend coop.ts) ------------------------------------------------
const coopListeners = new Set()
// fn(type: 'coopState' | 'coopOp' | 'coopRes', msg)
export function onCoop(fn) {
  coopListeners.add(fn)
  return () => coopListeners.delete(fn)
}
export const sendCoop = (type, msg) => net.connected && send(type, msg)
export const leaveCoop = () => net.connected && send('coopLeave', {})
export const yieldCoop = () => net.connected && send('coopYield', {})
let sentEmote = ''
export function sendEmote(id) {
  if (id === sentEmote || !net.connected) return
  send('emote', { id: (sentEmote = id) })
}

// "X joined you" toasts: first the players already here, then each newcomer.
let seen = null
function reportRoster() {
  const players = roster()
  if (!players) return
  const first = !seen
  seen ??= new Set()
  players.forEach((p, id) => {
    if (id === mySessionId() || seen.has(id) || !p.username) return
    seen.add(id)
    reportPlayer(p.username, first)
  })
}

// --- Leaderboards -----------------------------------------------------------------------------
const boardListeners = new Set()
// fn({ boards, mine } | null) now and on every update; null = no server data.
export function onLeaderboard(fn) {
  boardListeners.add(fn)
  fn(net.leaderboard)
  return () => boardListeners.delete(fn)
}

// --- Presence (what the others draw: remotePlayers.js) ----------------------------------------
let getPose = () => null
let getInRun = () => false
// The Boxity look as the server relays it (guests have one too): JSON { equipped, proportions,
// outfit }, length-capped. '' = the default character.
function avatarJson() {
  const equipped = getEquippedAvatar()
  if (!equipped) return ''
  try {
    const json = JSON.stringify({ equipped, proportions: getProportions(), outfit: getOutfitKey() })
    return json.length <= NET.avatarMax ? json : ''
  } catch {
    return ''
  }
}
function poseNow() {
  const p = getPose()
  if (!p) return null
  const r = (n) => Math.round(n * 100) / 100
  return { x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw), speed: r(p.speed) }
}
let sentPose = ''
let sentStatus = ''
let sentAvatar = ''
function sendPose() {
  if (!net.connected) return
  const msg = poseNow()
  const key = msg && JSON.stringify(msg)
  if (!msg || key === sentPose) return
  sentPose = key
  send('pose', msg)
}
function syncPresence() {
  if (!net.connected) return
  const s = JSON.stringify({ inRun: getInRun() })
  if (s !== sentStatus) send('status', JSON.parse((sentStatus = s)))
  const a = avatarJson()
  if (a !== sentAvatar) send('setAvatar', { avatar: (sentAvatar = a) })
}
// The other players in the room (sessionId -> PlayerState), or null when not connected.
export const roster = () => (net.connected ? net.room?.state?.players ?? null : null)
export const mySessionId = () => net.room?.sessionId ?? ''

// --- Connection -------------------------------------------------------------------------------
function keepClock(msg) {
  if (typeof msg?.serverTime === 'number') clockOffset = msg.serverTime - Date.now()
}

function onLoad(msg, found) {
  keepClock(msg)
  net.loaded = true
  net.persisted = msg?.persisted === true
  if (!net.persisted) return
  if (found) {
    // This browser's copy wins only if it holds unsent changes newer than the server's save.
    if (save.synced && save.dirty && save.savedAt > (msg.savedAt ?? 0)) saveNow()
    else hydrate(msg)
    return
  }
  // A new account: keep the browser copy, hand over its wheel / daily state, and store it.
  claimGuestSave()
  send('adopt', { spins: save.items.spins || 0, wheelAt: save.wheelAt, dailyAt: save.dailyAt, dailyStreak: save.dailyStreak })
  save.dirty = true
  saveNow()
}

function attach(room) {
  net.room = room
  net.connected = true
  net.loaded = false
  seen = null
  sentEmote = ''
  for (const type of ['pad', 'party', 'partyDenied', 'partyStart']) room.onMessage(type, (m) => emitParty(type, m))
  for (const type of ['coopState', 'coopOp', 'coopRes']) room.onMessage(type, (m) => coopListeners.forEach((fn) => fn(type, m)))
  // The `wheel` and `daily` that follow a new account's load are its server defaults; the
  // `adopt` answers replace them with the browser's.
  room.onMessage('progress', (msg) => onLoad(msg, true))
  room.onMessage('noProgress', (msg) => onLoad(msg, false))
  room.onMessage('serverError', () => {
    net.loaded = false
    console.warn('[net] the server could not read the saved progress; saving there is off for this session')
  })
  const rewards = (msg, keys) => {
    if (!net.persisted || typeof msg?.[keys[0]] !== 'number') return
    keepClock(msg)
    applyServer(Object.fromEntries(keys.map((k) => [k, msg[k]])))
  }
  room.onMessage('wheel', (m) => rewards(m, ['wheelAt', 'spins']))
  room.onMessage('daily', (m) => rewards(m, ['dailyAt', 'dailyStreak']))
  // The windows apply a spin / claim themselves (after the animation).
  for (const type of ['spinResult', 'dailyResult', 'limited', 'limitedResult', 'adSpinResult']) {
    room.onMessage(type, (m) => {
      keepClock(m)
      waiting[type]?.(m)
    })
  }
  room.onMessage('leaderboard', (data) => {
    net.leaderboard = data
    for (const fn of boardListeners) fn(data)
  })
  room.onLeave(() => {
    if (net.room !== room) return
    net.room = null
    net.connected = false
    net.loaded = false
    updateRoom('')
    emitParty('lost')
    setTimeout(connect, NET.retry * 1000)
  })
}

let launchRoom = launchRoomId()
async function joinLaunchRoom(options) {
  const id = launchRoom
  launchRoom = ''
  if (!id) return null
  try {
    if (SERVER_URL) return { room: await new Client(SERVER_URL).joinById(id.split('~').pop(), options), relay: '' }
    const at = await locateRoom(id)
    if (at) return { room: await new Client(at.endpoint).joinById(at.roomId, options), relay: at.relayRoomId }
  } catch (err) {
    console.info('[net] the invited room is gone or full; matchmaking instead', err?.message ?? err)
  }
  return null
}

async function joinAnyRoom(options) {
  if (SERVER_URL) return { room: await new Client(SERVER_URL).joinOrCreate('world', options), relay: '' }
  const { endpoint, relayRoomId } = await resolveServerEndpoint(/^(guest|dev)-/.test(options.userId) ? undefined : options.userId)
  return { room: await new Client(endpoint).joinOrCreate('world', options), relay: relayRoomId }
}

let connecting = false
let retryIn = NET.retry
async function connect() {
  if (!hasServer() || connecting || net.connected) return
  connecting = true
  try {
    const id = identity()
    sentId = id.userId
    net.username = id.username
    // Presence rides along so the others draw the newcomer right away.
    const pose = poseNow()
    sentPose = pose ? JSON.stringify(pose) : ''
    sentStatus = JSON.stringify({ inRun: getInRun() })
    sentAvatar = avatarJson()
    const options = { ...id, pfp: getPfp(), pose, status: JSON.parse(sentStatus), avatar: sentAvatar }
    const { room, relay } = (await joinLaunchRoom(options)) ?? (await joinAnyRoom(options))
    retryIn = NET.retry
    attach(room)
    updateRoom(relay ? `${relay}~${room.roomId}` : room.roomId)
    partyJoined(room.roomId)
    // Auth moved on while joining.
    if (identity().userId !== sentId) onAuth()
  } catch (err) {
    console.info(`[net] could not reach the server (retrying in ${retryIn}s); playing on the browser save`, err?.message ?? err)
    setTimeout(connect, retryIn * 1000)
    retryIn = Math.min(retryIn * 2, NET.retryMax)
  } finally {
    connecting = false
  }
}

function onAuth() {
  if (!authState.ready) return
  const id = identity()
  // Send what the previous identity still owes, then switch to this one's browser copy.
  if (id.userId !== sentId) saveNow()
  useOwner(ownerOf(id.userId))
  net.username = id.username
  if (!net.connected) return void connect()
  if (id.userId !== sentId) {
    sentId = id.userId
    net.loaded = false
    net.persisted = false
  }
  send('identify', { ...id, pfp: getPfp() })
}

// pose(): { x, y, z, yaw, speed } of this player; inRun(): away in a run.
export function initNet({ pose, inRun }) {
  getPose = pose
  getInRun = inRun
  if (!hasServer()) return console.info('[net] no server configured; progress is kept in this browser')
  onChange((_, what) => {
    if (what !== 'sync' && !saveTimer) saveTimer = setTimeout(saveNow, NET.saveDelay * 1000)
  })
  const leaving = () => {
    saveNow()
    flush()
  }
  window.addEventListener('pagehide', leaving)
  document.addEventListener('visibilitychange', () => document.hidden && leaving())
  subscribeAuth(onAuth)
  setInterval(() => {
    syncPresence()
    reportRoster()
  }, 1000)
  setInterval(sendPose, 1000 / NET.poseHz)
}
