// LIMITED shop items' worldwide stock, kept by the game server (backend src/limited.ts): over the
// room when connected (net.js: `limited` / `claimLimited`), else over HTTP when SERVER_URL is set
// (GET /limited/:id, POST /limited/:id/claim). When the server can't be reached the stock is
// simulated locally (so the item still works offline, and the counter still counts down for this
// player). Never throws.
import { SERVER_URL as BASE } from '../config.js'
import { net, requestLimited, requestLimitedClaim } from './net.js'

const claimedHere = {} // offline stock: this page's own claims (nothing is stored)

async function call(path, opts) {
  if (!BASE) return null
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 4000)
    const r = await fetch(`${BASE}${path}`, { ...opts, signal: ctl.signal })
    clearTimeout(t)
    if (r.status >= 500) return null
    return await r.json()
  } catch {
    return null
  }
}

// { left, total, online } for an item with `total` stock.
export async function limitedStock(id, total) {
  if (net.connected && net.loaded) {
    const item = (await requestLimited()).items?.[id]
    if (item) return { left: item.left, total: item.total, online: true }
  }
  const r = await call(`/limited/${encodeURIComponent(id)}`)
  if (r && typeof r.left === 'number') return { left: r.left, total: r.total ?? total, online: true }
  // Offline: a believable worldwide count (most still left) minus this player's own claims.
  const sold = claimedHere[id] || 0
  return { left: Math.max(0, Math.round(total * 0.73) - sold), total, online: false }
}

// Claims one: { ok, left, reason? }.
export async function claimLimited(id, total) {
  if (net.connected && net.loaded) {
    // An unanswered claim may still have gone through, so it is not retried or simulated.
    const answer = await requestLimitedClaim(id)
    return answer.reason === 'offline' ? { ok: false, reason: 'error' } : answer
  }
  const r = await call(`/limited/${encodeURIComponent(id)}/claim`, { method: 'POST' })
  if (r && typeof r.ok === 'boolean') return r
  const left = Math.round(total * 0.73) - (claimedHere[id] || 0)
  if (left <= 0) return { ok: false, reason: 'soldOut' }
  claimedHere[id] = (claimedHere[id] || 0) + 1
  return { ok: true, left: left - 1 }
}
