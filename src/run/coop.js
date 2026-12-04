// Co-op: a team (the players from one party pad) works ONE shop. One member is the host (picked
// by the server, backend coop.ts): their run is simulated as usual and sent to the others
// NET.coopRate times a second. A guest runs the same town as a mirror: it applies the host's
// snapshots and, instead of acting on its own copy, asks the host. What is in a player's hands
// (ice, tubs, cones), their tool, Ice Blaster, health and monsters stay their own.
// An action that moves things between the shop and the hands travels with the guest's hands; the
// host does it as if its own and answers with the new hands. If the host leaves or hides the tab,
// the server picks another member, whose mirror simply carries on as the real shop.
import { NET } from '../config.js'
import { leaveCoop, mySessionId, onCoop, roster, sendCoop, yieldCoop } from '../net/net.js'

// deps: { active(), ops: { name: (args) => void }, hands() -> inventory, setHands(inv),
//   asGuest(inv, fn) -> inv after fn, snapshot(), apply(snap), note(text, kind), capture(fn) -> notes,
//   done() (an action came back) }
export function createCoop(deps) {
  let sendIn = 0
  let seq = 0
  let pending = null // the one inventory action in flight
  let applying = false

  const me = () => roster()?.get(mySessionId()) ?? null
  const team = () => me()?.team || ''
  function mates() {
    const t = team()
    let n = 0
    if (t) roster().forEach((p, id) => id !== mySessionId() && p.team === t && n++)
    return n
  }
  // A mirror of someone else's shop.
  const guest = () => deps.active() && !!team() && !me().host && mates() > 0

  // Guest: do `op` on the host instead. Returns true when the caller must not act itself.
  function forward(op, args) {
    if (!guest()) return false
    const now = performance.now()
    if (pending && now < pending.until) return true
    pending = { id: ++seq, until: now + NET.coopTimeout * 1000 }
    sendCoop('coopOp', { id: pending.id, op, args, inv: deps.hands() })
    return true
  }
  // Guest: tell the host something that doesn't touch the hands (a payment, a pick).
  function tell(op, args) {
    if (!guest()) return false
    sendCoop('coopOp', { op, args })
    return true
  }

  onCoop((type, msg) => {
    if (!deps.active()) return
    if (type === 'coopState') {
      if (!guest()) return
      applying = true
      try {
        deps.apply(msg.state)
      } catch (err) {
        console.warn('[coop] snapshot not applied', err)
      }
      applying = false
    } else if (type === 'coopOp') {
      // Host: a teammate's action.
      if (guest() || !Object.hasOwn(deps.ops, msg.op)) return
      let inv = null
      const notes = deps.capture(() => {
        const run = () => deps.ops[msg.op](msg.args || {})
        if (msg.inv) inv = deps.asGuest(msg.inv, run)
        else run()
      })
      if (msg.id) sendCoop('coopRes', { to: msg.from, id: msg.id, inv, notes })
    } else if (type === 'coopRes') {
      if (!pending || msg.id !== pending.id) return
      pending = null
      if (msg.inv) deps.setHands(msg.inv)
      for (const [text, kind] of msg.notes || []) deps.note(text, kind)
      deps.done()
    }
  })

  // A hidden tab stops simulating: hand the shop to a teammate.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && deps.active() && team() && me()?.host && mates() > 0) yieldCoop()
  })

  return {
    forward,
    tell,
    get guest() {
      return guest()
    },
    // True while a host snapshot is being applied (its side effects were already paid there).
    get applying() {
      return applying
    },
    get mates() {
      return mates()
    },
    reset() {
      pending = null
      sendIn = 0
    },
    update(dt, ended) {
      if (ended || !team() || !me().host || !mates()) return
      sendIn -= dt
      if (sendIn > 0) return
      sendIn = 1 / NET.coopRate
      sendCoop('coopState', { state: deps.snapshot() })
    },
    // This player's shift is over: out of the team (the shop goes on with the others).
    leave() {
      pending = null
      if (team()) leaveCoop()
    },
  }
}
