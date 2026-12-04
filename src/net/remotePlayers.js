// The other players in the lobby: each is the game's character with their Bloxity look and a name
// tag, eased toward the pose the server last relayed (net.js sends ours; backend presence.ts).
// Diffed against the roster every frame, so joins and leaves need no events. Players away in a run
// are hidden, and only the nearest NET.maxRemotes within NET.remoteRange are drawn.
import { Group } from 'three'
import { NET } from '../config.js'
import { label } from '../propkit.js'
import { buildDefaultCharacter, loadBaseCharacter } from '../avatar/character.js'
import { applyProportions, attachEquippedAccessories } from '../avatar/loader.js'
import { disposeAnimator, makeAnimator } from '../avatar/animator.js'
import { mySessionId, roster } from './net.js'

class Remote {
  constructor(parent) {
    this.group = new Group()
    parent.add(this.group)
    this.avatar = null
    this.animator = null
    this.avatarJson = '' // what the current rig was built from
    this.generation = 0
    this.name = null
    this.tag = null
    this.placed = false
    this.setAvatar(buildDefaultCharacter())
    this.loadLook('')
  }

  setAvatar(next) {
    if (this.avatar) this.group.remove(this.avatar)
    disposeAnimator(this.animator)
    this.avatar = next
    this.group.add(next)
    this.animator = makeAnimator(next)
  }

  // A signed-in player's look arrives as JSON { equipped, proportions, skin }; '' = default.
  async loadLook(json) {
    this.avatarJson = json
    const mine = ++this.generation
    try {
      const look = json ? JSON.parse(json) : null
      const group = await loadBaseCharacter()
      if (mine !== this.generation) return
      if (look) {
        await attachEquippedAccessories(group, look.equipped, { skinTextureUrl: look.skin || undefined })
        if (mine !== this.generation) return
        applyProportions(group, look.proportions)
      }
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
  }

  dispose() {
    this.generation++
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

  // The nearest players in range who are in the lobby.
  function pick(players, from) {
    const near = []
    players.forEach((p, id) => {
      if (id === mySessionId() || p.inRun) return
      const d = Math.hypot(p.x - from.x, p.z - from.z)
      if (d <= NET.remoteRange) near.push([d, id])
    })
    near.sort((a, b) => a[0] - b[0])
    return new Set(near.slice(0, max).map((n) => n[1]))
  }

  return {
    // `visible`: this player is in the lobby; `from`: their position.
    update(dt, visible, from) {
      root.visible = visible
      const players = visible ? roster() : null
      if (visible && !players) wanted = new Set()
      if (players) {
        pickIn -= dt
        if (pickIn <= 0) {
          pickIn = 0.5
          wanted = pick(players, from)
        }
      }
      if (!visible) return
      for (const [id, r] of remotes) {
        if (wanted.has(id) && players?.get(id) && !players.get(id).inRun) continue
        r.dispose()
        remotes.delete(id)
      }
      if (!players) return
      for (const id of wanted) {
        const p = players.get(id)
        if (!p || p.inRun) continue
        let r = remotes.get(id)
        if (!r) remotes.set(id, (r = new Remote(root)))
        r.update(p, dt)
      }
    },
    count: () => remotes.size,
  }
}
