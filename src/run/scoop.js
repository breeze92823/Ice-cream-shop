// Scoop mode at the scoop station: the camera swings over the tray, the cursor (or finger)
// holds a detailed steel scoop. No clicking: just move the mouse (or drag a finger)
// through the ice cream. Glowing arrows on the cream show the way whenever you stop.
//   - the scoop presses in (a soft "thuck", a puff of cold mist) and carves a real groove
//     in the cream heightfield, heaping ridges along its sides (stations.scoop.digAt)
//   - the handle trails behind the drag, the scoop tilts into the cream and trembles a
//     little against it; crumbs and curls fly off its leading edge, frost mist drifts up
//   - a lumpy, folded ball rolls up inside the bowl, growing with the cream removed
//     (fresh cream fills it much faster than an old groove); a continuous creamy scrape
//     with ice-crystal crackles follows the drag speed; soft rising ticks at 25/50/75%
//   - at 100% "Scooped!": the lever clicks, the release blade sweeps, a star burst and a
//     shock ring pop, the ball is flicked out and arcs onto the cone (spin, stretch, a
//     glitter trail, a whoosh), lands with a wet splat, squash and a wobble of the cone
// Each cone takes RUN.shop.scoopsPerCone scoops (Multi Scoop counts each one as 2 or 3).
// A full cone sparkles, chimes and flies into your hands; with ice cream left and room in
// your hands the next cone pops in. LEAVE (X key / button) exits; so does running out of
// ice cream or hands. Mouse (no pointer lock while scooping) and touch both work.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  Plane,
  Points,
  Quaternion,
  Raycaster,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three'
import { RUN } from '../config.js'
import { onKey, setInputBlocked } from '../input.js'
import { SPRINKLES } from './fx.js'
import { lumpyBallGeometry, scoopTool } from './models.js'

const UP = new Vector3(0, 1, 0)
const GOLD = ['#fff6c2', '#ffffff', '#ffe27a']
const SCOOP_DIST = 0.6 // m of dragging through fresh cream for one full ball (old grooves: ~1.1 m)
const ENGAGE_IDLE = 0.3 // s without movement before the scoop lifts out
const BALL_R = 0.15 // the ball on the cone

// --- Glints: one Points cloud of camera-facing sprites (stars or soft puffs) -----------
function spriteTexture(kind) {
  const S = 64
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  if (kind === 'star') {
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.18, 'rgba(255,255,255,0.55)')
    g.addColorStop(0.45, 'rgba(255,255,255,0.08)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.fillRect(0, 0, S, S)
    // Four thin rays.
    x.fillStyle = '#ffffff'
    for (const [w, h] of [[3, S * 0.95], [S * 0.95, 3]]) {
      x.beginPath()
      x.moveTo(S / 2, S / 2 - h / 2)
      x.lineTo(S / 2 + w / 2, S / 2)
      x.lineTo(S / 2, S / 2 + h / 2)
      x.lineTo(S / 2 - w / 2, S / 2)
      x.closePath()
      x.fill()
    }
  } else {
    g.addColorStop(0, 'rgba(255,255,255,0.9)')
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.fillRect(0, 0, S, S)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function createGlints(scene, { max = 96, kind = 'star', additive = true } = {}) {
  const geo = new BufferGeometry()
  const pos = new Float32Array(max * 3)
  const size = new Float32Array(max)
  const alpha = new Float32Array(max)
  const col = new Float32Array(max * 3)
  const rot = new Float32Array(max)
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('aSize', new BufferAttribute(size, 1))
  geo.setAttribute('aAlpha', new BufferAttribute(alpha, 1))
  geo.setAttribute('aColor', new BufferAttribute(col, 3))
  geo.setAttribute('aRot', new BufferAttribute(rot, 1))
  const mat = new ShaderMaterial({
    uniforms: { uMap: { value: spriteTexture(kind) }, uScale: { value: 800 } },
    vertexShader: `
      attribute float aSize; attribute float aAlpha; attribute vec3 aColor; attribute float aRot;
      uniform float uScale;
      varying float vA; varying vec3 vC; varying float vR;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uScale / max(0.05, -mv.z);
        vA = aAlpha; vC = aColor; vR = aRot;
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vA; varying vec3 vC; varying float vR;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vR), s = sin(vR);
        p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
        vec4 t = texture2D(uMap, p);
        gl_FragColor = vec4(vC * t.rgb, t.a * vA);
        if (gl_FragColor.a < 0.004) discard;
      }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
  })
  const pts = new Points(geo, mat)
  pts.frustumCulled = false
  pts.renderOrder = 5
  scene.add(pts)
  const ps = []
  for (let i = 0; i < max; i++) ps.push({ on: false, p: new Vector3(), v: new Vector3(), life: 0, max: 1, s0: 0.05, s1: 0.05, a: 1, rot: 0, spin: 0, g: 0, drag: 1, c: new Color() })
  let live = 0
  const tmpC = new Color()
  function spawn(x, y, z, vx, vy, vz, { color = '#ffffff', life = 0.6, size = 0.06, grow = 1, alpha = 1, gravity = 0, drag = 2, spin = 4 } = {}) {
    const p = ps.find((q) => !q.on)
    if (!p) return
    p.on = true
    p.p.set(x, y, z)
    p.v.set(vx, vy, vz)
    p.life = 0
    p.max = life * (0.8 + Math.random() * 0.4)
    p.s0 = size * (0.7 + Math.random() * 0.6)
    p.s1 = p.s0 * grow
    p.a = alpha
    p.rot = Math.random() * Math.PI
    p.spin = (Math.random() - 0.5) * spin
    p.g = gravity
    p.drag = drag
    p.c.set(color)
    live++
  }
  function burst(x, y, z, n, { colors = GOLD, speed = 1.5, up = 1, ...o } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = speed * (0.35 + Math.random() * 0.65)
      spawn(x, y, z, Math.cos(a) * r, up * (0.3 + Math.random()), Math.sin(a) * r, { color: colors[i % colors.length], ...o })
    }
  }
  function update(dt, camera, canvas) {
    mat.uniforms.uScale.value = canvas.height / (2 * Math.tan((camera.fov * Math.PI) / 360))
    if (!live) {
      geo.setDrawRange(0, 0)
      return
    }
    let n = 0
    for (const p of ps) {
      if (!p.on) continue
      p.life += dt
      if (p.life >= p.max) {
        p.on = false
        live--
        continue
      }
      p.v.y += p.g * dt
      p.v.multiplyScalar(Math.exp(-p.drag * dt))
      p.p.addScaledVector(p.v, dt)
      p.rot += p.spin * dt
      const t = p.life / p.max
      pos[n * 3] = p.p.x
      pos[n * 3 + 1] = p.p.y
      pos[n * 3 + 2] = p.p.z
      // Stars twinkle: fast in, a flicker, out.
      const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85
      size[n] = p.s0 + (p.s1 - p.s0) * t
      alpha[n] = p.a * fade * fade * (kind === 'star' ? 0.85 + Math.sin(p.life * 40 + p.rot * 7) * 0.15 : 1)
      tmpC.copy(p.c)
      col[n * 3] = tmpC.r
      col[n * 3 + 1] = tmpC.g
      col[n * 3 + 2] = tmpC.b
      rot[n] = p.rot
      n++
    }
    geo.setDrawRange(0, n)
    for (const k of ['position', 'aSize', 'aAlpha', 'aColor', 'aRot']) geo.attributes[k].needsUpdate = true
  }
  return { spawn, burst, update }
}

export function createScoopMode({ scene, camera, canvas, stations, hud, sfx, fx, callbacks }) {
  const S = stations.scoop
  const tool = scoopTool()
  tool.visible = false
  scene.add(tool)
  const blade = tool.userData.blade
  const lever = tool.userData.lever
  const ballMat = new MeshStandardMaterial({ color: '#f6ecd6', roughness: 0.55, vertexColors: true })
  const ball = new Mesh(lumpyBallGeometry(4, 7), ballMat)
  ball.castShadow = true
  ball.visible = false
  scene.add(ball)
  const stars = createGlints(scene, { max: 140, kind: 'star', additive: true })
  const mist = createGlints(scene, { max: 48, kind: 'soft', additive: false })
  // Hover ring under the scoop (where it will dig) and the "Scooped!" shock ring.
  const hoverRing = new Mesh(new RingGeometry(0.15, 0.22, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#7cc8ff', transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending }))
  hoverRing.visible = false
  hoverRing.renderOrder = 4
  scene.add(hoverRing)
  const shock = new Mesh(new RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }))
  shock.visible = false
  shock.renderOrder = 4
  scene.add(shock)
  let shockT = 0
  // Guide: glowing chevrons on the cream pointing up the screen, shown while idle.
  const chevTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d')
    x.lineCap = x.lineJoin = 'round'
    x.strokeStyle = '#1b1f3a'
    x.lineWidth = 16
    x.beginPath()
    x.moveTo(12, 44)
    x.lineTo(32, 22)
    x.lineTo(52, 44)
    x.stroke()
    x.strokeStyle = '#ffd21f'
    x.lineWidth = 9
    x.stroke()
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return t
  })()
  const chevGeo = new PlaneGeometry(0.16, 0.16).rotateX(-Math.PI / 2)
  const chevs = []
  for (let i = 0; i < 5; i++) {
    const m = new Mesh(chevGeo, new MeshBasicMaterial({ map: chevTex, transparent: true, opacity: 0, depthWrite: false }))
    m.renderOrder = 6
    m.visible = false
    scene.add(m)
    chevs.push(m)
  }
  let guideK = 0 // fades the guide in / out

  let active = false
  let blend = 0 // camera blend in 0..1
  const camFrom = new Vector3()
  const lookFrom = new Vector3()
  const camTo = new Vector3()
  const lookTo = new Vector3()
  const tmpLook = new Vector3()
  const ray = new Raycaster()
  const ndc = new Vector2()
  const plane = new Plane(new Vector3(0, 1, 0), 0)
  const hit = new Vector3()
  // Tool motion (smoothed): position, previous position, velocity, drag direction, yaw.
  const tp = new Vector3()
  const prevTp = new Vector3()
  const vel = new Vector3()
  const moveDir = new Vector3(-1, 0, 0)
  let yaw = 0
  let pitch = 0
  let lift = 0.2 // bowl centre above the cream
  let speedS = 0 // smoothed drag speed (m/s)
  let holding = false
  let engaged = false // the scoop is down in the cream (moving, or a finger / button held)
  let lastMoveAt = -1
  let enterAt = 0
  let pressT = 0 // the press-in dip
  let progress = 0
  let tick = 0 // progress milestones passed (25 / 50 / 75%)
  let scoops = 0 // on the cone in the holder
  let cream = '#f6ecd6'
  let creamDark = '#e8dcc0'
  let time = 0
  let exitAt = 0
  let hinted = false
  let shake = 0
  let punch = 0
  let leverT = 0 // lever press + blade sweep (release)
  // Ball: rolling orientation; the release + flight.
  const ballQ = new Quaternion()
  const tmpQ = new Quaternion()
  const axis = new Vector3()
  const flying = { on: false, wait: 0, t: 0, from: new Vector3(), ctrl: new Vector3(), to: new Vector3(), spin: new Vector3() }
  const tmp = new Vector3()
  const tmp2 = new Vector3()
  const camF = new Vector3()
  const camR = new Vector3()

  function setPointer(e) {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  const onDown = (e) => {
    if (!active || e.target !== canvas) return
    e.preventDefault()
    setPointer(e)
    holding = true
    lastMoveAt = time
  }
  const onMove = (e) => {
    if (!active) return
    setPointer(e)
    lastMoveAt = time
  }
  const onUp = () => {
    holding = false
  }
  // The scoop goes into the cream: a soft "thuck" and a puff of cold air.
  function pressIn() {
    sfx.scoopIn?.()
    pressT = 1
    for (let i = 0; i < 5; i++) mist.spawn(tp.x + (Math.random() - 0.5) * 0.15, S.surfaceY() + 0.03, tp.z + (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.2, 0.15 + Math.random() * 0.15, (Math.random() - 0.5) * 0.2, { color: '#ffffff', size: 0.09, grow: 2.6, alpha: 0.35, life: 0.9, drag: 1.5, spin: 1 })
  }
  const idleText = () => (matchMedia('(pointer: coarse)').matches ? 'Drag your finger through the ice cream!' : 'Move the mouse through the ice cream!')
  window.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  onKey('KeyX', () => active && exit())

  // Over the tray, the cone holder in view. Narrow (portrait) screens see less sideways,
  // so the camera rises and centres between the tray and the cone.
  function aim() {
    const c = S.tray.c
    const narrow = Math.max(0, 1 / camera.aspect - 1)
    const zc = c.z + 0.3 + Math.min(0.45, narrow * 0.6)
    const up = 2.3 + Math.min(1.4, narrow * 1.4)
    lookTo.set(c.x - 0.05, S.surfaceY(), zc)
    camTo.set(c.x + 0.75 + up * 0.08, S.surfaceY() + up, zc)
  }
  function enter(flavorCream) {
    if (active) return
    active = true
    cream = flavorCream || '#f6ecd6'
    creamDark = '#' + new Color(cream).multiplyScalar(0.9).getHexString()
    ballMat.color.set(cream)
    S.setColor(cream)
    blend = 0
    camFrom.copy(camera.position)
    camera.getWorldDirection(lookFrom).multiplyScalar(4).add(camera.position)
    const c = S.tray.c
    aim()
    progress = 0
    tick = 0
    exitAt = 0
    tool.visible = true
    tp.set(c.x, S.surfaceY() + 0.2, c.z)
    prevTp.copy(tp)
    setInputBlocked(true)
    document.body.classList.add('scooping')
    hud.scoopMode(true, { onExit: exit, hint: false }) // the arrows on the cream are the hint
    callbacks.hideBody?.(true)
    hinted = true
    hud.setBar(idleText(), 0)
    ndc.set(0, -0.2)
    enterAt = time
    engaged = false
    lastMoveAt = -1
  }
  function exit() {
    if (!active) return
    active = false
    holding = false
    tool.visible = false
    ball.visible = false
    hoverRing.visible = false
    for (const m of chevs) m.visible = false
    guideK = 0
    engaged = false
    flying.on = false
    sfx.scoopDrag?.(0)
    setInputBlocked(false)
    document.body.classList.remove('scooping')
    hud.scoopMode(false)
    hud.setBar(null)
    callbacks.hideBody?.(false)
    callbacks.onExit?.()
  }

  function finishScoop() {
    if (sfx.scooped) sfx.scooped()
    else sfx.pop()
    hud.setBar('Scooped!', 1)
    leverT = 1
    punch = 1
    shake = Math.max(shake, 0.5)
    const b = ball.position
    stars.burst(b.x, b.y + 0.05, b.z, 18, { colors: GOLD, speed: 1.3, up: 1.4, size: 0.11, life: 0.7, drag: 3 })
    fx.burst(b.x, b.y, b.z, 16, { colors: ['#ffffff', cream, creamDark], speed: 1.5, up: 2.2, size: 0.04, life: 0.6 })
    shock.position.set(tp.x, S.heightAt(tp.x, tp.z) + 0.015, tp.z)
    shock.visible = true
    shockT = 1
    // The ball leaves the scoop a beat later (lever + blade flick it out).
    flying.on = true
    flying.wait = 0.12
    flying.t = 0
    progress = 0
    tick = 0
  }

  function launchBall() {
    flying.from.copy(ball.position)
    flying.to.copy(S.ballPos(Math.min(RUN.shop.scoopsPerCone - 1, scoops)))
    flying.to.y += 0.05
    flying.ctrl.lerpVectors(flying.from, flying.to, 0.5)
    flying.ctrl.y = Math.max(flying.from.y, flying.to.y) + 0.65
    flying.spin.set(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize()
    sfx.whoosh?.(0.32)
  }

  function landScoop() {
    const add = 1 + (callbacks.multiScoop?.() || 0)
    const landIdx = Math.min(RUN.shop.scoopsPerCone - 1, scoops)
    scoops = Math.min(RUN.shop.scoopsPerCone, scoops + add)
    S.setScoops(scoops, cream)
    S.bumpCone?.(1)
    const top = S.ballPos(scoops - 1)
    sfx.splat ? sfx.splat(landIdx) : sfx.pop()
    shake = Math.max(shake, 0.35)
    // Splat: cream crumbs in a flat ring + a few sparkles.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4
      const sp = 0.8 + Math.random() * 0.6
      fx.spawn(top.x, top.y - 0.04, top.z, Math.cos(a) * sp, 0.5 + Math.random() * 0.9, Math.sin(a) * sp, { color: i % 3 ? cream : '#ffffff', size: 0.035, life: 0.45, gravity: -8 })
    }
    stars.burst(top.x, top.y + 0.05, top.z, 8, { colors: GOLD, speed: 0.8, up: 0.8, size: 0.08, life: 0.5, drag: 3 })
    if (scoops >= RUN.shop.scoopsPerCone) {
      sfx.cone()
      fx.burst(top.x, top.y + 0.2, top.z, 30, { colors: SPRINKLES, speed: 2.6, up: 3.5, size: 0.06, life: 0.9 })
      stars.burst(top.x, top.y + 0.15, top.z, 26, { colors: GOLD, speed: 2.2, up: 2.0, size: 0.14, life: 0.9, drag: 2.5 })
      const more = callbacks.onCone?.() // -> false when out of ice cream / hands
      setTimeout(() => {
        sfx.whoosh?.(0.4)
        S.flyCone(callbacks.handPos())
      }, 380)
      scoops = 0
      if (!more) exitAt = time + 1.2
      hud.setBar(more ? 'Cone done! Next one!' : 'Cone done!', 1)
    } else hud.setBar(`Scoop ${scoops + 1}/${RUN.shop.scoopsPerCone}: 0%`, 0)
  }

  function update(dt) {
    time += dt
    stars.update(dt, camera, canvas)
    mist.update(dt, camera, canvas)
    if (!active) return
    dt = Math.min(dt, 0.05)
    // Camera: ease from where it was to over the tray; shake + a small punch-in on beats.
    aim() // follows resizes / rotation
    blend = Math.min(1, blend + dt * 2.6)
    const k = 1 - Math.pow(1 - blend, 3)
    camera.position.lerpVectors(camFrom, camTo, k)
    tmpLook.lerpVectors(lookFrom, lookTo, k)
    punch = Math.max(0, punch - dt * 4)
    camera.position.lerp(tmpLook, Math.sin(punch * Math.PI) * 0.04)
    shake = Math.max(0, shake - dt * 3)
    if (shake > 0) {
      const a = shake * shake * 0.025
      camera.position.x += (Math.random() - 0.5) * a
      camera.position.y += (Math.random() - 0.5) * a
      camera.position.z += (Math.random() - 0.5) * a
    }
    camera.lookAt(tmpLook)
    camera.updateMatrixWorld() // the chase camera moved it earlier this frame: raycast from here
    if (exitAt && time >= exitAt) {
      exit()
      return
    }
    const c = S.tray.c
    const busy = flying.on
    // Pointer -> a point on the cream (clamped into the tray).
    plane.constant = -S.surfaceY()
    ray.setFromCamera(ndc, camera)
    if (ray.ray.intersectPlane(plane, hit)) {
      hit.x = Math.max(c.x - S.tray.w / 2 + 0.17, Math.min(c.x + S.tray.w / 2 - 0.17, hit.x))
      hit.z = Math.max(c.z - S.tray.d / 2 + 0.17, Math.min(c.z + S.tray.d / 2 - 0.17, hit.z))
    }
    // Scooping needs no click: moving the pointer (or holding a finger / button down)
    // puts the scoop into the cream; it lifts out after a moment without movement.
    // (Nothing for the first moment while the camera swings in.)
    const wantEngage = !busy && time - enterAt > 0.45 && (holding || (lastMoveAt >= 0 && time - lastMoveAt < ENGAGE_IDLE))
    if (wantEngage && !engaged) pressIn()
    engaged = wantEngage
    const digging = engaged
    // Follow with a little weight (slower while dug in: the cream resists).
    prevTp.copy(tp)
    const follow = 1 - Math.exp(-dt * (digging ? 13 : 20))
    tp.x += (hit.x - tp.x) * follow
    tp.z += (hit.z - tp.z) * follow
    vel.set(tp.x - prevTp.x, 0, tp.z - prevTp.z).divideScalar(Math.max(dt, 1e-4))
    const spd = vel.length()
    speedS += (spd - speedS) * Math.min(1, dt * 12)
    if (spd > 0.08) moveDir.lerp(tmp.copy(vel).normalize(), Math.min(1, dt * 10)).normalize()
    const moved = Math.hypot(tp.x - prevTp.x, tp.z - prevTp.z)

    // Pose: the handle points down-right on screen, trailing the drag; the bowl tips into
    // the cream while digging and leads the way.
    camera.getWorldDirection(camF)
    camF.y = 0
    camF.normalize()
    camR.crossVectors(camF, UP).normalize()
    const hd = tmp2.copy(camF).multiplyScalar(-0.85).addScaledVector(camR, 0.5)
    if (digging) hd.addScaledVector(moveDir, -0.9 * Math.min(1, speedS / 1.2))
    if (hd.dot(camF) > -0.25) hd.addScaledVector(camF, -(hd.dot(camF) + 0.25))
    hd.normalize()
    let wantYaw = Math.atan2(hd.x, hd.z)
    let dy = wantYaw - yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    yaw += dy * Math.min(1, dt * 9)
    const wantPitch = digging ? -0.3 - Math.min(0.25, speedS * 0.12) : 0.08
    pitch += (wantPitch - pitch) * Math.min(1, dt * 10)
    pressT = Math.max(0, pressT - dt * 3.2)
    const surfY = S.heightAt(tp.x, tp.z)
    const restY = S.surfaceY()
    const wantLift = digging ? -0.035 - Math.sin(pressT * Math.PI) * 0.03 : 0.2 + Math.sin(time * 3) * 0.015
    lift += (wantLift - lift) * Math.min(1, dt * (digging ? 16 : 9))
    if (leverT > 0) lift += Math.sin(leverT * Math.PI) * 0.012 // the flick
    const tremble = digging ? Math.min(1, speedS) * 0.004 : 0
    tool.position.set(tp.x + (Math.random() - 0.5) * tremble, Math.max(restY, surfY) + lift + (Math.random() - 0.5) * tremble, tp.z + (Math.random() - 0.5) * tremble)
    tool.rotation.set(0, 0, 0)
    tool.quaternion.setFromAxisAngle(UP, yaw).multiply(tmpQ.setFromAxisAngle(tmp.set(1, 0, 0), pitch))
    // Lever + blade sweep.
    leverT = Math.max(0, leverT - dt * 3)
    const sw = Math.sin(leverT * Math.PI)
    lever.rotation.x = sw * 0.35
    blade.rotation.y = sw * 1.4

    // Guide while idle: the hover ring + chevrons running up the screen from the scoop.
    guideK = Math.max(0, Math.min(1, guideK + (digging || busy ? -dt * 6 : time - enterAt > 0.6 ? dt * 2.5 : 0)))
    for (let i = 0; i < chevs.length; i++) {
      const m = chevs[i]
      m.visible = guideK > 0.01
      if (!m.visible) continue
      const d = 0.2 + i * 0.13
      const cx = Math.max(c.x - S.tray.w / 2 + 0.06, Math.min(c.x + S.tray.w / 2 - 0.06, tp.x + camF.x * d))
      const cz = Math.max(c.z - S.tray.d / 2 + 0.06, Math.min(c.z + S.tray.d / 2 - 0.06, tp.z + camF.z * d))
      m.position.set(cx, S.heightAt(cx, cz) + 0.02, cz)
      m.rotation.set(0, Math.atan2(-camF.x, -camF.z), 0)
      const wave = (Math.sin(time * 7 - i * 1.1) + 1) / 2
      m.material.opacity = guideK * (0.35 + wave * 0.65)
      m.scale.setScalar(0.9 + wave * 0.2)
    }
    if (guideK > 0.5 && progress === 0 && !busy) hud.setBar(idleText(), 0)
    hoverRing.visible = !digging && !busy
    if (hoverRing.visible) {
      hoverRing.position.set(tp.x, surfY + 0.012, tp.z)
      const pul = 1 + Math.sin(time * 5) * 0.08
      hoverRing.scale.set(pul, 1, pul)
      hoverRing.material.opacity = 0.32 + Math.sin(time * 5) * 0.12
    }
    if (shockT > 0) {
      shockT = Math.max(0, shockT - dt * 2.4)
      const e = 1 - shockT
      const r = 0.12 + e * 0.45
      shock.scale.set(r, 1, r)
      shock.material.opacity = shockT * shockT * 0.8
      shock.visible = shockT > 0
    }

    // Digging: carve at the bowl's leading edge, fill the ball, fling crumbs, sound.
    let dragLevel = 0
    if (digging && moved > 0.0008) {
      const ex = tp.x + moveDir.x * 0.05
      const ez = tp.z + moveDir.z * 0.05
      const vol = S.digAt(ex, ez, 0.105, 0.075, Math.min(1.5, 0.6 + speedS))
      const fresh = Math.min(1, vol / (moved * 0.006 + 1e-6))
      // Any movement counts; fresh cream fills the scoop about twice as fast.
      progress = Math.min(1, progress + (moved / SCOOP_DIST) * (0.55 + 0.45 * fresh))
      dragLevel = Math.min(1, speedS / 1.4) * (0.55 + fresh * 0.45)
      const nt = Math.floor(progress * 4)
      if (nt > tick && nt < 4) {
        tick = nt
        sfx.scoopTick?.(tick)
        stars.burst(tool.position.x, tool.position.y + 0.12, tool.position.z, 3, { colors: GOLD, speed: 0.5, up: 0.6, size: 0.07, life: 0.4 })
      }
      // Crumbs + curls flung ahead and to the sides of the bowl.
      const rate = Math.min(1, speedS * 0.9) * (0.4 + fresh)
      if (Math.random() < rate) {
        const side = Math.random() < 0.5 ? -1 : 1
        const sx = -moveDir.z * side
        const sz = moveDir.x * side
        const f = 0.6 + Math.random() * 0.8
        fx.spawn(ex + sx * 0.09, surfY + 0.03, ez + sz * 0.09, moveDir.x * f + sx * 0.5, 0.7 + Math.random() * 0.9, moveDir.z * f + sz * 0.5, { color: Math.random() < 0.6 ? cream : Math.random() < 0.5 ? '#ffffff' : creamDark, size: 0.022 + Math.random() * 0.025, life: 0.5, gravity: -7, drag: 1.5 })
      }
      if (Math.random() < 0.06 + speedS * 0.05) mist.spawn(ex - moveDir.x * 0.1, surfY + 0.02, ez - moveDir.z * 0.1, (Math.random() - 0.5) * 0.1, 0.12 + Math.random() * 0.1, (Math.random() - 0.5) * 0.1, { color: '#ffffff', size: 0.08, grow: 2.8, alpha: 0.22, life: 1.2, drag: 1, spin: 0.8 })
      if (Math.random() < speedS * 0.05) stars.spawn(ex + (Math.random() - 0.5) * 0.2, surfY + 0.04, ez + (Math.random() - 0.5) * 0.2, 0, 0.25, 0, { color: '#ffffff', size: 0.05, life: 0.4 })
      hud.setBar(`Scoop ${scoops + 1}/${RUN.shop.scoopsPerCone}: ${Math.round(progress * 100)}%`, progress)
      // The ball rolls as it gathers cream.
      axis.crossVectors(UP, moveDir).normalize()
      const r = Math.max(0.03, 0.03 + progress * (BALL_R - 0.03))
      ballQ.premultiply(tmpQ.setFromAxisAngle(axis, (moved / r) * 0.7))
      if (progress >= 1) finishScoop()
    }
    sfx.scoopDrag?.(dragLevel, progress)

    // The ball: in the bowl while it grows, then flicked out on to the cone.
    if (flying.on) {
      if (flying.wait > 0) {
        flying.wait -= dt
        // Pops up out of the bowl.
        ball.visible = true
        ball.scale.setScalar(BALL_R * (1 + Math.sin((1 - flying.wait / 0.12) * Math.PI) * 0.12))
        ball.position.set(tool.position.x, tool.position.y - 0.15 + BALL_R + (1 - flying.wait / 0.12) * 0.08, tool.position.z)
        if (flying.wait <= 0) launchBall()
      } else {
        const prevPos = tmp.copy(ball.position)
        flying.t = Math.min(1, flying.t + dt / 0.42)
        const t = flying.t
        const e = t // quadratic bezier from -> ctrl -> to
        const a = (1 - e) * (1 - e)
        const b2 = 2 * (1 - e) * e
        const c2 = e * e
        ball.position.set(
          flying.from.x * a + flying.ctrl.x * b2 + flying.to.x * c2,
          flying.from.y * a + flying.ctrl.y * b2 + flying.to.y * c2,
          flying.from.z * a + flying.ctrl.z * b2 + flying.to.z * c2,
        )
        // Spin, and stretch along the flight.
        ballQ.premultiply(tmpQ.setFromAxisAngle(flying.spin, dt * 14))
        const st = 1 + Math.sin(t * Math.PI) * 0.12
        ball.scale.set(BALL_R / Math.sqrt(st), BALL_R * st, BALL_R / Math.sqrt(st))
        // Glitter trail.
        if (Math.random() < 0.8) stars.spawn(prevPos.x, prevPos.y, prevPos.z, (Math.random() - 0.5) * 0.3, -0.1, (Math.random() - 0.5) * 0.3, { color: Math.random() < 0.5 ? '#fff6c2' : '#ffffff', size: 0.06, life: 0.35, drag: 4 })
        if (t >= 1) {
          flying.on = false
          ball.visible = false
          ball.scale.setScalar(BALL_R)
          landScoop()
        }
      }
    } else {
      ball.visible = progress > 0.015
      if (ball.visible) {
        const r = 0.03 + progress * (BALL_R - 0.03)
        // Sits in the bowl (inner bottom at local y -0.15), squashed a touch as it forms.
        ball.scale.set(r, r * (0.85 + progress * 0.1), r)
        tmp.set(0, -0.15 + r * 0.92, 0).applyQuaternion(tool.quaternion)
        ball.position.copy(tool.position).add(tmp)
      }
    }
    ball.quaternion.copy(ballQ)
  }

  return {
    get active() {
      return active
    },
    enter,
    exit,
    update,
    reset() {
      exit()
      scoops = 0
      S.setScoops(0)
    },
  }
}
