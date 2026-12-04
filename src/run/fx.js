// One particle pool for every effect in the shop (ice chips from the blender, cream
// crumbs and sparkles while scooping, cash bursts when serving, the anomaly's poof):
// a single InstancedMesh of small rounded cubes with per-instance colour, so all the
// particles together cost one draw call. Nothing is allocated per frame; when no
// particle is alive the update returns at once.
import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Euler } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const MAX = 160

export function createFx(scene) {
  const mat = new MeshStandardMaterial({ roughness: 0.45, emissive: '#ffffff', emissiveIntensity: 0.12 })
  const mesh = new InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.2), mat, MAX)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.count = 0
  mesh.frustumCulled = false
  scene.add(mesh)
  const col = new Color()
  for (let i = 0; i < MAX; i++) mesh.setColorAt(i, col.set('#ffffff'))
  const ps = []
  for (let i = 0; i < MAX; i++) ps.push({ alive: false, p: new Vector3(), v: new Vector3(), life: 0, max: 1, size: 0.1, spin: 0, g: 0, drag: 0, shrink: true, color: new Color() })
  let alive = 0
  const m4 = new Matrix4()
  const q = new Quaternion()
  const e = new Euler()
  const s = new Vector3()

  function spawn(x, y, z, vx, vy, vz, { color = '#ffffff', life = 0.7, size = 0.08, gravity = -9, drag = 0.6, shrink = true } = {}) {
    let p = null
    for (let i = 0; i < MAX; i++) {
      if (!ps[i].alive) {
        p = ps[i]
        break
      }
    }
    if (!p) return
    p.alive = true
    p.p.set(x, y, z)
    p.v.set(vx, vy, vz)
    p.life = 0
    p.max = life * (0.75 + Math.random() * 0.5)
    p.size = size * (0.7 + Math.random() * 0.6)
    p.spin = (Math.random() - 0.5) * 14
    p.g = gravity
    p.drag = drag
    p.shrink = shrink
    p.color.set(color)
    alive++
  }

  // A round burst: n particles flung outward and up from (x, y, z).
  function burst(x, y, z, n, { colors = ['#ffffff'], speed = 3, up = 2.5, ...o } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = speed * (0.4 + Math.random() * 0.6)
      spawn(x, y, z, Math.cos(a) * r, up * (0.5 + Math.random()), Math.sin(a) * r, { color: colors[i % colors.length], ...o })
    }
  }

  function update(dt) {
    if (!alive) {
      if (mesh.count) mesh.count = 0
      return
    }
    let n = 0
    for (let i = 0; i < MAX; i++) {
      const p = ps[i]
      if (!p.alive) continue
      p.life += dt
      if (p.life >= p.max) {
        p.alive = false
        alive--
        continue
      }
      p.v.y += p.g * dt
      const k = Math.exp(-p.drag * dt)
      p.v.x *= k
      p.v.z *= k
      p.p.addScaledVector(p.v, dt)
      const t = p.life / p.max
      const sz = p.shrink ? p.size * (1 - t * t) : p.size * (t < 0.2 ? t / 0.2 : 1)
      e.set(p.life * p.spin, p.life * p.spin * 0.7, 0)
      q.setFromEuler(e)
      s.setScalar(Math.max(0.001, sz))
      m4.compose(p.p, q, s)
      mesh.setMatrixAt(n, m4)
      mesh.setColorAt(n, p.color)
      n++
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }

  return { spawn, burst, update }
}

export const SPRINKLES = ['#ff5fa8', '#ffd21f', '#3fb8ff', '#7cf05c', '#ffffff', '#b36bff']
export const CASH = ['#36c24a', '#7cf05c', '#2a9a3a', '#ffd21f']
