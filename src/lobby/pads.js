// Pads the player steps on, and the lobby's effects:
//  - party pads: white disc, neon ring (cyan when free, yellow when you're on it),
//    a soft glow puddle, a light beam, a PLAY sign with a bobbing arrow
//  - small coloured spots (upgrade pads, the classes counter, the wheel)
//  - rising sparkles on every pad: ONE Points draw call, animated on the GPU
//  - guide chevrons on the ground from the player to the nearest free pad
//  - confetti bursts (one InstancedMesh, simulated only while it is flying)
// Zone checks (who is standing where) are plain distance tests each frame.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  TorusGeometry,
} from 'three'
import { LOBBY, PARTY } from '../config.js'
import { neon } from '../propkit.js'
import { paintSoftDot } from '../textures.js'
import { makeArrow, pillSprite } from './world.js'
import { paintChevron, paintGlowRing } from './paint.js'

const TAU = Math.PI * 2
const tmpColor = new Color()
const CYAN = '#2fe6ff'
const YELLOW = '#ffd21f'

function canvasTex(c) {
  return new CanvasTexture(c)
}
const glowRingTex = canvasTex(paintGlowRing(256))
const dotTex = canvasTex(paintSoftDot(64))
const chevronTex = canvasTex(paintChevron(128))

// Vertical gradient for the light beam (bright at the base, gone at the top).
function beamTexture() {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(1, 'rgba(255,255,255,0.8)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 4, 128)
  return new CanvasTexture(c)
}

// --- Sparkles: GPU-animated rising points ------------------------------------------
// Each point has (angle, radius, speed, phase); the vertex shader lifts it over
// time and fades it in and out, so the CPU only touches colours on state changes.
const sparkleMat = new ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uTex: { value: dotTex }, uScale: { value: 400 } },
  vertexShader: /* glsl */ `
    attribute vec4 aSeed; // angle, radius, speed, phase
    attribute vec3 aColor;
    attribute float aHeight;
    uniform float uTime;
    uniform float uScale;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float k = fract(uTime * aSeed.z + aSeed.w);
      vec3 p = position + vec3(cos(aSeed.x + k * 1.5) * aSeed.y, k * aHeight, sin(aSeed.x + k * 1.5) * aSeed.y);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = (0.35 + 0.25 * sin(aSeed.w * 40.0)) * uScale / -mv.z * (1.0 - k * 0.5);
      vColor = aColor;
      vAlpha = sin(k * 3.14159);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 t = texture2D(uTex, gl_PointCoord);
      gl_FragColor = vec4(vColor * 1.6, t.a * vAlpha);
    }`,
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
})

// --- Pad builders -------------------------------------------------------------------
const discGeo = new CylinderGeometry(1, 1, 0.22, 40)
const discMat = new MeshStandardMaterial({ color: '#f4f7ff', roughness: 0.35, emissive: '#cfeaff', emissiveIntensity: 0.25 })
const ringGeo = new TorusGeometry(1, 0.065, 8, 56)
ringGeo.rotateX(Math.PI / 2)
const puddleGeo = new PlaneGeometry(1, 1)
puddleGeo.rotateX(-Math.PI / 2)
const beamGeo = new CylinderGeometry(1, 1, 1, 32, 1, true)
beamGeo.translate(0, 0.5, 0)
const beamTex = beamTexture()

function makeSpot(scene, { x, z, y = 0, r, color, disc = true }) {
  const g = new Group()
  g.position.set(x, y, z)
  scene.add(g)
  if (disc) {
    const d = new Mesh(discGeo, discMat)
    d.scale.set(r, 1, r)
    d.position.y = 0.11
    d.receiveShadow = true
    g.add(d)
  }
  const ringMats = { idle: neon(color, 3), busy: neon(YELLOW, 3) }
  const ring = new Mesh(ringGeo, ringMats.idle)
  ring.scale.set(r * 1.04, r * 2.2, r * 1.04)
  ring.position.y = disc ? 0.2 : 0.06
  g.add(ring)
  const puddleMat = new MeshBasicMaterial({ map: glowRingTex, color, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false })
  const puddle = new Mesh(puddleGeo, puddleMat)
  puddle.scale.setScalar(r * 2.9)
  puddle.position.y = 0.04
  puddle.renderOrder = 2
  g.add(puddle)
  const beamMat = new MeshBasicMaterial({ map: beamTex, color: YELLOW, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
  const beam = new Mesh(beamGeo, beamMat)
  beam.scale.set(r * 0.98, 6, r * 0.98)
  beam.position.y = 0.2
  beam.visible = false
  g.add(beam)
  return { g, ring, ringMats, puddle, puddleMat, beam, beamMat, r, x, z, color: new Color(color), busy: false, phase: Math.random() * TAU }
}

// Builds every pad + effect. `spots` comes from buildLobby. Returns the pads API.
export function createPads(scene, spots, preset) {
  const party = LOBBY.pads.map((p, i) => {
    const s = makeSpot(scene, { x: p.x, z: p.z, r: LOBBY.padRadius, color: CYAN })
    s.index = i
    // PLAY sign on a post behind the pad, and an arrow bobbing over the pad.
    const sx = p.x + p.sign[0]
    const sz = p.z + p.sign[1]
    const post = new Mesh(new CylinderGeometry(0.12, 0.12, 4.4, 8), new MeshStandardMaterial({ color: '#3a3f4c', roughness: 0.5, metalness: 0.5 }))
    post.position.set(sx, 2.2, sz)
    post.castShadow = true
    scene.add(post)
    s.sign = pillSprite('PLAY', 1.25, { w: 360 })
    s.freeLook = { map: s.sign.material.map, width: s.sign.scale.x }
    s.group = null // who is gathering here, as the server tells it (setGroup)
    s.sign.position.set(sx, 4.9, sz)
    scene.add(s.sign)
    s.arrow = makeArrow(YELLOW)
    s.arrow.scale.setScalar(0.8)
    s.arrow.position.set(p.x, 3.4, p.z)
    scene.add(s.arrow)
    return s
  })
  const upgrades = spots.upgrades.map((u) => Object.assign(makeSpot(scene, { ...u, r: 1.55 }), { upgrade: u.upgrade, y: u.y }))
  const classes = makeSpot(scene, { ...spots.classes, r: 1.7 })
  const wheel = makeSpot(scene, { ...spots.wheel, r: 1.8 })
  const all = [...party, ...upgrades, classes, wheel]

  // Sparkles: N points per spot, more on party pads.
  const budget = preset.particles ?? 1
  const seeds = []
  const colors = []
  const heights = []
  const pos = []
  const ranges = new Map() // spot -> [start, count]
  for (const s of all) {
    const n = Math.round((party.includes(s) ? 26 : 10) * budget)
    ranges.set(s, [pos.length / 3, n])
    for (let i = 0; i < n; i++) {
      pos.push(s.x, s.g.position.y + 0.2, s.z)
      seeds.push(Math.random() * TAU, s.r * (0.3 + Math.random() * 0.75), 0.12 + Math.random() * 0.22, Math.random())
      colors.push(s.color.r, s.color.g, s.color.b)
      heights.push(party.includes(s) ? 3.2 : 1.8)
    }
  }
  const pg = new BufferGeometry()
  pg.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  pg.setAttribute('aSeed', new BufferAttribute(new Float32Array(seeds), 4))
  const colorAttr = new BufferAttribute(new Float32Array(colors), 3)
  colorAttr.setUsage(DynamicDrawUsage)
  pg.setAttribute('aColor', colorAttr)
  pg.setAttribute('aHeight', new BufferAttribute(new Float32Array(heights), 1))
  const sparkles = new Points(pg, sparkleMat)
  sparkles.frustumCulled = false
  scene.add(sparkles)
  const tint = (s, c) => {
    const [start, n] = ranges.get(s)
    for (let i = start; i < start + n; i++) colorAttr.setXYZ(i, c.r, c.g, c.b)
    colorAttr.needsUpdate = true
  }

  // Guide chevrons: additive instanced quads; instance colour = brightness.
  const CHEV = 9
  const chevGeo = new PlaneGeometry(1.1, 1.1)
  chevGeo.rotateX(-Math.PI / 2)
  const chevrons = new InstancedMesh(chevGeo, new MeshBasicMaterial({ map: chevronTex, color: '#ffe14a', transparent: true, blending: AdditiveBlending, depthWrite: false }), CHEV)
  chevrons.instanceMatrix.setUsage(DynamicDrawUsage)
  chevrons.frustumCulled = false
  for (let i = 0; i < CHEV; i++) chevrons.setColorAt(i, new Color(0, 0, 0))
  scene.add(chevrons)
  let guide = 0 // eased visibility 0..1

  // Confetti.
  const CONF = Math.round(140 * Math.max(0.4, budget))
  const confGeo = new PlaneGeometry(0.16, 0.28)
  const confetti = new InstancedMesh(confGeo, new MeshBasicMaterial({ side: DoubleSide }), CONF)
  confetti.instanceMatrix.setUsage(DynamicDrawUsage)
  confetti.frustumCulled = false
  confetti.count = 0
  scene.add(confetti)
  const confCols = ['#ff4f6a', '#ffd21f', '#3fb8ff', '#36c24a', '#ff8fbe', '#9b45e0', '#ffffff'].map((c) => new Color(c))
  const bits = Array.from({ length: CONF }, () => ({ p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], w: [0, 0, 0], life: 0 }))
  let confAlive = 0
  const dummy = new Object3D()

  function burst(x, y, z, power = 1) {
    for (let i = 0; i < CONF; i++) {
      const b = bits[i]
      const a = Math.random() * TAU
      const sp = (2 + Math.random() * 5) * power
      b.p = [x, y, z]
      b.v = [Math.cos(a) * sp, 6 + Math.random() * 7 * power, Math.sin(a) * sp]
      b.r = [Math.random() * 6, Math.random() * 6, Math.random() * 6]
      b.w = [(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14]
      b.life = 2.2 + Math.random() * 1.2
      confetti.setColorAt(i, confCols[i % confCols.length])
    }
    confetti.instanceColor.needsUpdate = true
    confetti.count = CONF
    confAlive = 3.5
  }

  function setBusy(s, busy) {
    if (s.busy === busy) return
    s.busy = busy
    s.ring.material = busy ? s.ringMats.busy : s.ringMats.idle
    s.puddleMat.color.set(busy ? YELLOW : s.color)
    s.beam.visible = true
    tint(s, busy ? new Color(YELLOW) : s.color)
  }

  // A gathering pad's sign reads e.g. "DUO 1/2" in orange; each wording is painted once.
  const signLooks = new Map()
  function gatherLook(text) {
    let look = signLooks.get(text)
    if (!look) {
      const sprite = pillSprite(text, 1.25, { w: 520, top: '#ffd15a', bottom: '#ff8a1e', rim: '#8a4310', stroke: '#5a2a08' })
      signLooks.set(text, (look = { map: sprite.material.map, width: sprite.scale.x }))
      sprite.material.dispose()
    }
    return look
  }
  // group: { mode, size, members } for party pad `index`, or null when nobody is on it.
  function setGroup(index, group) {
    const s = party[index]
    if (!s) return
    s.group = group
    const mode = group && PARTY.modes.find((m) => m.id === group.mode)
    const look = mode ? gatherLook(`${mode.name} ${group.members.length}/${group.size}`) : s.freeLook
    s.sign.material.map = look.map
    s.sign.scale.x = look.width
  }

  return {
    party,
    setGroup,
    upgrades,
    classes,
    wheel,
    all,
    setBusy,
    burst,
    // Party pad nearest to (x, z) that nobody is on; when all are taken, the nearest with room.
    nearestFree(x, z) {
      const nearest = (fits) => {
        let best = null
        let bd = Infinity
        for (const s of party) {
          const d = Math.hypot(s.x - x, s.z - z)
          if (d < bd && fits(s)) {
            bd = d
            best = s
          }
        }
        return best
      }
      return nearest((s) => !s.busy) ?? nearest((s) => s.group && s.group.members.length < s.group.size)
    },
    // Which spots contain (x, z) (feet within the pad radius).
    inside: (s, x, z, margin = 0) => Math.hypot(s.x - x, s.z - z) < s.r + margin,
    update(dt, t, player, showGuide, viewHeight) {
      sparkleMat.uniforms.uTime.value = t
      sparkleMat.uniforms.uScale.value = viewHeight * 0.9
      for (const s of all) {
        const k = 1 + Math.sin(t * 3 + s.phase) * 0.04
        s.ring.scale.x = s.ring.scale.z = s.r * 1.04 * k
        s.puddleMat.opacity = 0.55 + Math.sin(t * 3 + s.phase) * 0.15
        // Beam fades in when busy, out when free.
        const target = s.busy ? 0.55 : 0
        s.beamMat.opacity += (target - s.beamMat.opacity) * Math.min(1, dt * 5)
        if (!s.busy && s.beamMat.opacity < 0.01) s.beam.visible = false
        s.beam.rotation.y = t
      }
      for (const s of party) {
        s.arrow.visible = !s.busy
        s.arrow.position.y = 3.2 + Math.abs(Math.sin(t * 3 + s.phase)) * 0.6
        s.arrow.rotation.y = t * 1.8 + s.phase
        s.sign.position.y = 4.9 + Math.sin(t * 2 + s.phase) * 0.08
      }

      // Guide chevrons from the player toward the nearest free pad.
      const target = showGuide ? this.nearestFree(player.x, player.z) : null
      guide += ((target ? 1 : 0) - guide) * Math.min(1, dt * 4)
      if (target && guide > 0.01) {
        const dx = target.x - player.x
        const dz = target.z - player.z
        const dist = Math.hypot(dx, dz)
        const span = Math.max(0, dist - target.r - 1.5)
        const yaw = Math.atan2(dx, dz)
        for (let i = 0; i < CHEV; i++) {
          const f = (i + 1) / (CHEV + 1)
          const along = 1.6 + f * span
          const wave = 0.5 + 0.5 * Math.sin(t * 6 - i * 0.8)
          const vis = span > 1 && along < dist - target.r ? guide * (0.25 + 0.75 * wave) : 0
          dummy.position.set(player.x + (dx / dist) * along, 0.06 + player.y, player.z + (dz / dist) * along)
          dummy.rotation.set(0, yaw + Math.PI, 0)
          dummy.scale.setScalar(0.8 + wave * 0.25)
          dummy.updateMatrix()
          chevrons.setMatrixAt(i, dummy.matrix)
          chevrons.setColorAt(i, tmpColor.setRGB(vis, vis, vis))
        }
        chevrons.instanceMatrix.needsUpdate = true
        chevrons.instanceColor.needsUpdate = true
        chevrons.visible = true
      } else chevrons.visible = guide > 0.01

      // Confetti physics (only while some is in the air).
      if (confAlive > 0) {
        confAlive -= dt
        for (let i = 0; i < confetti.count; i++) {
          const b = bits[i]
          b.life -= dt
          b.v[1] -= 14 * dt
          const drag = Math.exp(-1.8 * dt)
          b.v[0] *= drag
          b.v[2] *= drag
          if (b.v[1] < -3) b.v[1] = -3 // flutter down
          for (let k = 0; k < 3; k++) {
            b.p[k] += b.v[k] * dt
            b.r[k] += b.w[k] * dt
          }
          if (b.p[1] < 0.05) b.p[1] = 0.05
          dummy.position.set(b.p[0], b.p[1], b.p[2])
          dummy.rotation.set(b.r[0], b.r[1], b.r[2])
          dummy.scale.setScalar(b.life > 0 ? Math.min(1, b.life * 2) : 0)
          dummy.updateMatrix()
          confetti.setMatrixAt(i, dummy.matrix)
        }
        confetti.instanceMatrix.needsUpdate = true
        if (confAlive <= 0) confetti.count = 0
      }
    },
  }
}
