// The lobby as a whole: builds the world, pads, HUD and menus, and each frame
// decides what the player is standing on (party pad, upgrade pad, classes counter,
// wheel) and opens/closes the matching panel. Also: guide chevrons, footsteps,
// jump/land sounds, lamp glow at night, the PLAY! shortcut and the run hand-off.
import { LOBBY, PARTY, SPAWN, SPAWN_FACING } from '../config.js'
import { sfx } from '../audio.js'
import { onParty } from '../net/net.js'
import { onChange } from '../save.js'
import { player } from '../player.js'
import { closeWindow, createHud, h, icon, windowOpen } from '../ui/hud.js'
import { applyStats, clock, createPanels } from '../ui/panels.js'
import { buildLobby } from './world.js'
import { createPads } from './pads.js'
import { createParty } from './party.js'

// teleport(x, y, z, facing) moves the player; lighting for the night lamps.
export function createLobby(scene, { preset, teleport, lighting, onRun }) {
  const world = buildLobby(scene)
  const pads = createPads(scene, world.spots, preset)
  applyStats()
  // A save loaded from the server (or another account's) changes the stats and upgrade cards.
  onChange((_, what) => {
    if (what !== 'sync') return
    applyStats()
    world.refreshCards()
  })

  const fx = {
    burst(target) {
      if (target?.x !== undefined) pads.burst(target.x, 5, target.z, 1)
      else pads.burst(player.position.x, player.position.y + 2.2, player.position.z, 0.8)
    },
    refreshCards: () => world.refreshCards(),
  }

  let panels = null
  const hud = createHud({
    onPlay: () => playShortcut(),
    onShop: () => panels.openShop(),
    onDaily: () => panels.openDaily(),
    onStarter: () => panels.openShop('starter'),
  })
  panels = createPanels(hud, fx)

  // --- Party pads ---------------------------------------------------------------------------
  const cooldown = new Map() // pad -> time it may grab the player again
  let time = 0
  const party = createParty(hud, {
    onLeave: (pad) => pushOff(pad),
    onStart: (run) => startRun(run),
  })
  // Everyone sees who is gathering on which pad.
  onParty((type, msg) => {
    if (type === 'pad') pads.setGroup(msg.pad, msg.group)
    else if (type === 'lost') pads.party.forEach((_, i) => pads.setGroup(i, null))
  })
  // Step the player off a pad, toward the plaza centre.
  function pushOff(pad) {
    if (!pad) return
    let dx = -pad.x
    let dz = -pad.z
    const d = Math.hypot(dx, dz) || 1
    dx /= d
    dz /= d
    cooldown.set(pad, time + PARTY.rejoinDelay)
    teleport(pad.x + dx * (pad.r + 1.6), 0.3, pad.z + dz * (pad.r + 1.6), Math.atan2(dx, dz))
  }

  // PLAY!: whoosh onto the nearest free pad.
  function playShortcut() {
    if (party.state !== 'idle') return
    closeWindow()
    const pad = pads.nearestFree(player.position.x, player.position.z)
    if (!pad) return
    sfx.whoosh()
    pads.burst(player.position.x, player.position.y + 1, player.position.z, 0.5)
    const facing = Math.atan2(-pad.x, -pad.z) // face the plaza
    teleport(pad.x, 0.4, pad.z, facing)
    cooldown.delete(pad)
  }

  // The run itself is not built yet: play the transition, say so, come back.
  const wipe = h('div', 'wipe')
  hud.root.append(wipe)
  async function startRun(run) {
    wipe.innerHTML = `<img src="${icon('cone', 192)}" alt=""><span class="t1 ol">${run.chapter.name}</span><span class="t2 ol">${run.chapter.place} · ${run.mode.name}</span><div class="bar"><i></i></div><span class="t3 ol">Loading...</span>`
    wipe.classList.add('on')
    sfx.whoosh()
    await wait(80)
    wipe.querySelector('.bar i').style.width = '100%'
    await wait(1800)
    // The run hides the wipe once the player is in (reveal) and puts it back when they leave
    // (cover); its promise resolves after that, and we teleport home under the wipe.
    const control = {
      reveal: () => wipe.classList.remove('on'),
      cover: (text) => {
        wipe.querySelector('.t3').textContent = text
        wipe.querySelector('.bar i').style.width = '100%'
        wipe.classList.add('on')
      },
    }
    const handled = onRun ? await onRun(run, control) : false
    if (!handled) {
      wipe.querySelector('.t3').textContent = 'Runs are coming soon — back to the lobby!'
      await wait(1600)
    }
    teleport(SPAWN.x, SPAWN.y, SPAWN.z, SPAWN_FACING)
    wipe.classList.remove('on')
    sfx.whoosh()
  }

  // --- Spot panels (upgrade pads, classes, wheel) -----------------------------------------
  const spots = [
    ...pads.upgrades.map((s) => ({ s, open: (close) => panels.openUpgrade(s.upgrade, close), banner: 'Upgrade your stats!' })),
    { s: pads.classes, open: (close) => panels.openClasses(close), banner: 'Spin for a class!' },
    { s: pads.wheel, open: (close) => panels.openWheel(world.wheel, close), banner: 'Spin the wheel!' },
  ]
  let activeSpot = null // the spot whose panel is open
  let dismissed = null // closed while standing on it: stays closed until you step off

  // --- Footsteps, jump, landing ----------------------------------------------------------------
  let stride = 0
  let foot = false
  let wasGrounded = true
  let fallSpeed = 0
  let lamp = 0.4
  let uiClock = 0

  return {
    hud,
    party,
    closeTop: () => closeWindow(),
    update(dt, t, camera, viewHeight) {
      time = t
      world.update(dt, t)
      hud.update(dt)
      party.update(dt)
      const px = player.position.x
      const pz = player.position.z
      const onFloor = player.position.y < 1.2

      // Party pads.
      for (const pad of pads.party) pads.setBusy(pad, party.pad === pad || !!pad.group)
      if (party.state === 'idle') {
        for (const pad of pads.party) {
          if (onFloor && pads.inside(pad, px, pz, -0.4) && time >= (cooldown.get(pad) ?? 0)) {
            closeWindow()
            party.enter(pad)
            pads.setBusy(pad, true)
            break
          }
        }
      } else if (party.pad && (party.state === 'picking' || party.state === 'waiting') && !pads.inside(party.pad, px, pz, 0.6)) {
        party.exit()
      }

      // Spot panels.
      const here = party.state === 'idle' && onFloor ? spots.find((sp) => pads.inside(sp.s, px, pz, 0.2)) : null
      if (dismissed && dismissed !== here) dismissed = null
      if (here && here !== activeSpot && here !== dismissed) {
        activeSpot = here
        sfx.padEnter()
        here.open(() => {
          if (activeSpot === here) {
            activeSpot = null
            dismissed = here
          }
        })
      } else if (activeSpot && here !== activeSpot) {
        const was = activeSpot
        activeSpot = null
        dismissed = null
        if (windowOpen()) closeWindow()
        void was
      }

      // Banner + PLAY! visibility.
      hud.setBanner(
        party.state === 'picking' ? 'Pick a mode!' : party.state === 'waiting' ? 'Get ready!' : party.state === 'starting' ? 'Here we go!' : activeSpot ? activeSpot.banner : 'Step on a pad to play!',
      )
      hud.setPlayVisible(party.state === 'idle')

      // Pads + guide chevrons (only when idle and not standing on a spot).
      const guide = party.state === 'idle' && !activeSpot
      pads.update(dt, t, player.renderPosition, guide, viewHeight)

      // HUD clocks (twice a second).
      uiClock -= dt
      if (uiClock <= 0) {
        uiClock = 0.5
        const d = panels.dailyState()
        hud.setDaily(d.ready, d.ready ? 'Claim!' : `Next ${clock(d.left)}`)
      }

      // Footsteps every ~1.9 m on the ground; jump and landing sounds.
      const speed = Math.hypot(player.velocity.x, player.velocity.z)
      if (player.grounded && speed > 1.5) {
        stride += speed * dt
        if (stride > (speed > 11 ? 2.4 : 1.9)) {
          stride = 0
          foot = !foot
          sfx.step(foot)
        }
      }
      if (!player.grounded) fallSpeed = Math.min(fallSpeed, player.velocity.y)
      if (wasGrounded && !player.grounded && player.velocity.y > 4) sfx.jump()
      if (!wasGrounded && player.grounded) {
        if (fallSpeed < -6) sfx.land(Math.min(1.5, -fallSpeed / 12))
        fallSpeed = 0
      }
      wasGrounded = player.grounded

      // Lamp heads glow at night.
      const want = lighting?.isNight() ? 3.2 : 0.4
      lamp += (want - lamp) * Math.min(1, dt * 1.5)
      world.lampBulb.emissiveIntensity = lamp
      void camera
    },
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
export { LOBBY }
