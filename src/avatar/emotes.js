// Boxity emotes on the standard rig (docs.bloxity.io #emotes): each catalogue emote carries a clip
// of per-bone [time, x, y, z] keys, in degrees over the bind pose. One player per avatar, applied
// after the animator each frame; moving stops it (the caller decides).
import { Euler, Quaternion } from 'three'
import { env } from '../bloxity.js'

const DEG = Math.PI / 180
const BONES = ['Rig1', 'Spine1', 'Spine2', 'ArmR_Offset', 'ArmR1', 'ArmR2', 'ArmL_Offset', 'ArmL1', 'ArmL2', 'Neck_Offset', 'Neck1', 'LegR_Offset', 'LegR1', 'LegR2', 'LegL_Offset', 'LegL1', 'LegL2']

let catalogue = null
function loadCatalogue() {
  catalogue ??= fetch(`${env().apiUrl}/v1/avatar/emotes`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d) => new Map((d.emotes || []).map((e) => [e.id, e])))
    .catch(() => {
      catalogue = null // try again next time
      return new Map()
    })
  return catalogue
}

export function sampleTrack(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1)
  const last = keys[keys.length - 1]
  if (t >= last[0]) return last.slice(1)
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (t > b[0]) continue
    let s = (t - a[0]) / (b[0] - a[0] || 1)
    s = s * s * (3 - 2 * s)
    return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * s)
  }
  return last.slice(1)
}

const euler = new Euler()
const turn = new Quaternion()

// Call on a freshly built rig, before anything animates it: that pose is the bind pose.
export function makeEmotes(root) {
  const bind = new Map()
  for (const name of BONES) {
    const bone = root.nodes?.[name]
    if (bone) bind.set(name, { bone, q: bone.quaternion.clone() })
  }
  let id = ''
  let clip = null
  let time = 0
  function stop() {
    if (clip) for (const name of Object.keys(clip.tracks)) bind.get(name)?.bone.quaternion.copy(bind.get(name).q)
    id = ''
    clip = null
  }
  return {
    get id() {
      return id
    },
    stop,
    async play(next) {
      if (next === id) return
      stop()
      if (!next) return
      id = next
      time = 0
      const found = (await loadCatalogue()).get(next)
      if (id === next) clip = found?.clip?.tracks ? found.clip : null // unknown ids are ignored
    },
    update(dt) {
      if (!clip) return
      time += dt
      if (!clip.loop && time > clip.len) return stop()
      const t = clip.loop ? time % (clip.len || 1) : time
      for (const [name, keys] of Object.entries(clip.tracks)) {
        const b = bind.get(name)
        if (!b || !keys.length) continue
        const [x, y, z] = sampleTrack(keys, t)
        b.bone.quaternion.copy(b.q).multiply(turn.setFromEuler(euler.set(x * DEG, y * DEG, z * DEG, 'XYZ')))
      }
    },
  }
}
