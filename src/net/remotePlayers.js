// The other players in the room: each is the game's character with their Boxity look, a name tag,
// their emotes and chat bubbles, eased toward the pose the server last relayed (net.js sends ours;
// backend presence.ts). In the lobby: everyone who is not away in a run, the nearest first. In a
// run: only this player's team (the group from the same party pad). Diffed against the roster
// every frame, so joins and leaves need no events.
import { Group } from 'three'
import { NET } from '../config.js'
import { label } from '../propkit.js'
import { attachChatBubble, skinUrlFor } from '../bloxity.js'
import { buildDefaultCharacter, loadBaseCharacter } from '../avatar/character.js'
import { dressLook, undress } from '../avatar/dress.js'
import { makeEmotes } from '../avatar/emotes.js'
import { disposeAnimator, makeAnimator } from '../avatar/animator.js'
import { mySessionId, roster } from './net.js'

class Remote {
  constructor(parent) {
    this.group = new Group()
    parent.add(this.group)
    this.avatar = null
    this.animator = null
    this.emotes = null
    this.emoteId = ''
    this.avatarJson = '' // what the current rig was built from
    this.generation = 0
    this.name = null
    this.tag = null
    this.bid = ''
    this.placed = false
    this.setAvatar(buildDefaultCharacter())
    this.loadLook('')
  }

  setAvatar(next) {
    if (this.avatar) {
      this.group.remove(this.avatar)
      undress(this.avatar)
    }
    disposeAnimator(this.animator)
    this.avatar = next
    this.group.add(next)
    this.emotes = makeEmotes(next) // before the animator touches the bind pose
    this.animator = makeAnimator(next)
    this.emoteId = ''
  }

  // A player's look arrives as JSON { equipped, proportions, outfit }; '' = default. The skin
  // texture is worked out here, so no URL from another player's browser is ever fetched.
  async loadLook(json) {
    this.avatarJson = json
    const mine = ++this.generation
    try {
      const look = json ? JSON.parse(json) : null
      let group = await loadBaseCharacter()
      if (mine !== this.generation) return
      if (look) group = await dressLook(group, { equipped: look.equipped, proportions: look.proportions, outfit: look.outfit, skinUrl: skinUrlFor(look.equipped) })
      if (mine !== this.generation) return undress(group)
      this.setAvatar(group)
    } catch (err) {
      console.warn('[remotePlayers] avatar load failed', err) // keep the current look
    }
  }

  setName(name) {
    if (name === this.name) return
    this.name = name
    this.dropTag()
    this.tag = label(name || 'Player', 0.36)
    this.tag.position.y = 2.35
    this.group.add(this.tag)
  }

  dropTag() {
    if (!this.tag) return
    this.group.remove(this.tag)
    this.tag.material.map?.dispose()
    this.tag.material.dispose()
  }

  update(p, dt) {
    this.setName(p.username)
    this.bid = p.bid
    if (p.avatar !== this.avatarJson) this.loadLook(p.avatar)
    const g = this.group
    const far = Math.hypot(p.x - g.position.x, p.z - g.position.z) > NET.snapDistance
    const k = !this.placed || far ? 1 : 1 - Math.exp(-NET.smoothing * dt)
    const dy = (p.y - g.position.y) * k
    g.position.x += (p.x - g.position.x) * k
    g.position.y += dy
    g.position.z += (p.z - g.position.z) * k
    g.rotation.y += Math.atan2(Math.sin(p.yaw - g.rotation.y), Math.cos(p.yaw - g.rotation.y)) * k
    const vy = this.placed && dt > 0 ? dy / dt : 0
    this.placed = true
    this.animator?.update(dt, { grounded: Math.abs(vy) < 1.5, speed: p.speed, verticalVelocity: vy, turn: 0 })
    if (p.emote !== this.emoteId) this.emotes.play((this.emoteId = p.emote))
    this.emotes.update(dt)
  }

  dispose() {
    this.generation++
    undress(this.avatar)
    disposeAnimator(this.animator)
    this.dropTag()
    this.group.removeFromParent()
  }
}

export function createRemotePlayers(scene) {
  const root = new Group()
  scene.add(root)
  const remotes = new Map() // sessionId -> Remote
  const coarse = matchMedia('(pointer: coarse)').matches
  const max = coarse ? NET.maxRemotesTouch : NET.maxRemotes
  let wanted = new Set()
  let pickIn = 0
  let wasInRun = false

  // Who may be drawn: in the lobby the players there, in a run the team.
  const shows = (p, inRun, team) => (inRun ? p.inRun && !!team && p.team === team : !p.inRun)

  function pick(players, inRun, team, from) {
    const near = []
    players.forEach((p, id) => {
      if (id === mySessionId() || !shows(p, inRun, team)) return
      const d = Math.hypot(p.x - from.x, p.z - from.z)
      if (inRun || d <= NET.remoteRange) near.push([d, id])
    })
    near.sort((a, b) => a[0] - b[0])
    return new Set(near.slice(0, max).map((n) => n[1]))
  }

  return {
    // inRun: this player is in a run; from: their position.
    update(dt, inRun, from) {
      const players = roster()
      const team = players?.get(mySessionId())?.team ?? ''
      pickIn -= dt
      if (!players) wanted = new Set()
      else if (pickIn <= 0 || inRun !== wasInRun) {
        pickIn = 0.5
        wasInRun = inRun
        wanted = pick(players, inRun, team, from)
      }
      for (const [id, r] of remotes) {
        const p = players?.get(id)
        if (p && wanted.has(id) && shows(p, inRun, team)) continue
        r.dispose()
        remotes.delete(id)
      }
      if (!players) return
      for (const id of wanted) {
        const p = players.get(id)
        if (!p || !shows(p, inRun, team)) continue
        let r = remotes.get(id)
        if (!r) remotes.set(id, (r = new Remote(root)))
        r.update(p, dt)
      }
    },
    // A chat message over the head of the player with this Boxity id, if they are drawn.
    say(bid, message) {
      for (const r of remotes.values()) if (r.bid && r.bid === bid) attachChatBubble(r.group, message)
    },
    count: () => remotes.size,
  }
}
