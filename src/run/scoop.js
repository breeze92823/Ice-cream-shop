// Scoop mode at the scoop station: the camera swings over the tray, the cursor (or finger)
// holds the scoop. Hold and drag through the ice cream: a trench digs into the surface, the
// ball in the scoop grows, it scrapes; at 100% "Scooped!" and the ball flies onto the cone
// in the holder (pop, bounce, sparkles). Each cone takes RUN.shop.scoopsPerCone scoops
// (Multi Scoop counts each drag as 2 or 3). A full cone sparkles, chimes and flies into
// your hands; with ice cream left and room in your hands the next cone pops in. LEAVE (X
// key / button) exits; so does running out of ice cream or hands.
// Works with a mouse (no pointer lock while scooping) and touch (touch controls hidden).
import { Mesh, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { RUN } from '../config.js'
import { setInputBlocked } from '../input.js'
import { onKey } from '../input.js'
import { SPRINKLES } from './fx.js'
import { scoopTool, scoopBall } from './models.js'

export function createScoopMode({ scene, camera, canvas, stations, hud, sfx, fx, callbacks }) {
  const S = stations.scoop
  const tool = scoopTool()
  tool.visible = false
  tool.scale.setScalar(1.05)
  scene.add(tool)
  const ball = new Mesh(scoopBall().geometry, tool.material.clone())
  ball.material = ball.material.clone()
  ball.visible = false
  scene.add(ball)
  const flying = { on: false, t: 0, from: new Vector3(), to: new Vector3() }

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
  const last = new Vector3()
  let holding = false
  let hasLast = false
  let progress = 0
  let scoops = 0 // on the cone in the holder
  let cream = '#f6ecd6'
  let doneT = 0 // "Scooped!" hold
  let exitAt = 0
  let time = 0
  let hinted = false

  function setPointer(e) {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  const onDown = (e) => {
    if (!active || e.target !== canvas) return
    e.preventDefault()
    holding = true
    hasLast = false
    setPointer(e)
  }
  const onMove = (e) => {
    if (!active) return
    setPointer(e)
  }
  const onUp = () => {
    holding = false
    hasLast = false
  }
  window.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  onKey('KeyX', () => active && exit())

  function enter(flavorCream) {
    if (active) return
    active = true
    cream = flavorCream || '#f6ecd6'
    ball.material.color.set(cream)
    S.setColor(cream)
    blend = 0
    camFrom.copy(camera.position)
    camera.getWorldDirection(lookFrom).multiplyScalar(4).add(camera.position)
    const c = S.tray.c
    lookTo.set(c.x - 0.05, S.surfaceY(), c.z + 0.3)
    camTo.set(c.x + 0.75, S.surfaceY() + 2.3, c.z + 0.3)
    progress = 0
    exitAt = 0
    tool.visible = true
    setInputBlocked(true)
    document.body.classList.add('scooping')
    hud.scoopMode(true, { onExit: exit, hint: !hinted })
    callbacks.hideBody?.(true)
    hinted = true
    hud.setBar('Hold and drag to scoop!', 0)
    ndc.set(0, -0.2)
  }
  function exit() {
    if (!active) return
    active = false
    holding = false
    tool.visible = false
    ball.visible = false
    setInputBlocked(false)
    document.body.classList.remove('scooping')
    hud.scoopMode(false)
    hud.setBar(null)
    callbacks.hideBody?.(false)
    callbacks.onExit?.()
  }

  function finishScoop() {
    // Ball flies from the scoop onto the cone.
    flying.on = true
    flying.t = 0
    flying.from.copy(ball.position)
    sfx.pop()
    doneT = 0.7
    hud.setBar('Scooped!', 1)
    fx.burst(ball.position.x, ball.position.y + 0.1, ball.position.z, 14, { colors: ['#ffffff', cream, '#fff6c2'], speed: 1.6, up: 2.2, size: 0.05, life: 0.55 })
    progress = 0
  }

  function landScoop() {
    const add = 1 + (callbacks.multiScoop?.() || 0)
    scoops = Math.min(RUN.shop.scoopsPerCone, scoops + add)
    S.setScoops(scoops, cream)
    const top = S.ballPos(scoops - 1)
    fx.burst(top.x, top.y, top.z, 8, { colors: [cream, '#ffffff'], speed: 1.2, up: 1.6, size: 0.045, life: 0.4 })
    if (scoops >= RUN.shop.scoopsPerCone) {
      sfx.cone()
      fx.burst(top.x, top.y + 0.2, top.z, 30, { colors: SPRINKLES, speed: 2.6, up: 3.5, size: 0.06, life: 0.9 })
      const more = callbacks.onCone?.() // -> false when out of ice cream / hands
      setTimeout(() => S.flyCone(callbacks.handPos()), 350)
      scoops = 0
      if (!more) exitAt = time + 1.1
      hud.setBar(more ? 'Cone done! Next one!' : 'Cone done!', 1)
    } else hud.setBar(`Scoop ${scoops + 1}/${RUN.shop.scoopsPerCone}: 0%`, 0)
  }

  function update(dt) {
    time += dt
    if (!active) return
    // Camera: ease from where it was to over the tray.
    blend = Math.min(1, blend + dt * 2.6)
    const k = 1 - Math.pow(1 - blend, 3)
    camera.position.lerpVectors(camFrom, camTo, k)
    tmpLook.lerpVectors(lookFrom, lookTo, k)
    camera.lookAt(tmpLook)
    if (exitAt && time >= exitAt) {
      exit()
      return
    }
    // Tool follows the pointer on the cream (clamped into the tray).
    plane.constant = -S.surfaceY()
    ray.setFromCamera(ndc, camera)
    if (ray.ray.intersectPlane(plane, hit)) {
      const c = S.tray.c
      hit.x = Math.max(c.x - S.tray.w / 2 + 0.12, Math.min(c.x + S.tray.w / 2 - 0.12, hit.x))
      hit.z = Math.max(c.z - S.tray.d / 2 + 0.12, Math.min(c.z + S.tray.d / 2 - 0.12, hit.z))
      const lift = holding ? 0.02 : 0.22
      tool.position.set(hit.x, hit.y + lift, hit.z)
      tool.rotation.set(holding ? -0.25 : 0.1, 0.35, 0)
      if (holding && doneT <= 0 && !flying.on) {
        if (hasLast) {
          const d = hit.distanceTo(last)
          if (d > 0.002) {
            progress = Math.min(1, progress + d / 0.95)
            const u = (hit.x - (c.x - S.tray.w / 2)) / S.tray.w
            const v = (hit.z - (c.z - S.tray.d / 2)) / S.tray.d
            S.dig(u, v, 0.1, Math.min(1, d * 40))
            sfx.scrape(Math.min(1, d * 30))
            if (Math.random() < 0.5) fx.spawn(hit.x, hit.y + 0.05, hit.z, (Math.random() - 0.5) * 0.8, 0.8 + Math.random(), (Math.random() - 0.5) * 0.8, { color: cream, size: 0.035, life: 0.35, gravity: -6 })
            hud.setBar(`Scoop ${scoops + 1}/${RUN.shop.scoopsPerCone}: ${Math.round(progress * 100)}%`, progress)
            if (progress >= 1) finishScoop()
          }
        }
        last.copy(hit)
        hasLast = true
      }
    }
    // The ball in the scoop grows with progress.
    ball.visible = progress > 0.02 && !flying.on
    if (ball.visible) {
      const r = 0.05 + progress * 0.13
      ball.scale.set(r, r * 0.9, r)
      ball.position.set(tool.position.x, tool.position.y + 0.12 + r * 0.6, tool.position.z)
    }
    if (flying.on) {
      flying.t = Math.min(1, flying.t + dt / 0.32)
      flying.to.copy(S.ballPos(Math.min(RUN.shop.scoopsPerCone - 1, scoops)))
      ball.visible = true
      ball.scale.setScalar(0.15)
      ball.position.lerpVectors(flying.from, flying.to, flying.t)
      ball.position.y += Math.sin(flying.t * Math.PI) * 0.5
      if (flying.t >= 1) {
        flying.on = false
        ball.visible = false
        landScoop()
      }
    }
    if (doneT > 0) doneT -= dt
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
