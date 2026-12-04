import { ACESFilmicToneMapping, Clock, Group, PCFSoftShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { CAMERA, graphicsPreset, RENDER, NET } from './config.js'
import * as bloxity from './bloxity.js'
import { install as installInput, onKey } from './input.js'
import { installTouch } from './touch.js'
import { createPlayerBody, interpolate as interpolatePlayer, player, resetPlayer, respawn } from './player.js'
import { setCameraSensitivity, syncYawToPlayer, update as updateCamera } from './camera.js'
import { isFirstPerson, isModeLocked, lockMode, onModeChanged, toggleMode, unlockMode } from './modes.js'
import { bodyCount, initPhysics, stepPhysics } from './physics.js'
import { createLighting } from './lighting.js'
import { createWorld } from './world.js'
import { createLobby } from './lobby/index.js'
import { createRun } from './run/index.js'
import { hasServer, initNet, net, onSaveWarning, sendEmote } from './net/net.js'
import { createRemotePlayers } from './net/remotePlayers.js'
import { createPostFx } from './postfx.js'
import { setNeonBloom } from './propkit.js'
import { buildDefaultCharacter, loadBaseCharacter } from './avatar/character.js'
import { applyProportions } from './avatar/loader.js'
import { dressLook, undress } from './avatar/dress.js'
import { makeEmotes } from './avatar/emotes.js'
import { setVolume } from './audio.js'
import { windowOpen } from './ui/hud.js'
import { disposeAnimator, makeAnimator } from './avatar/animator.js'

// Boot order: Bloxity SDK -> renderer -> Rapier (async wasm) -> ground + sky + lighting,
// player body -> avatar (async, swaps in when ready) -> loop. The SDK is optional at every step.
let lighting = null
let renderer = null
let postfx = null

// The portal's "show FPS" setting.
const fps = document.createElement('div')
fps.style.cssText = 'position:fixed;right:max(6px,env(safe-area-inset-right));bottom:max(4px,env(safe-area-inset-bottom));z-index:30;font:600 13px Fredoka,sans-serif;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none;display:none'
document.body.appendChild(fps)

// Settings come from the portal's settings menu (or their defaults offline).
function applySetting(key, value) {
  if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'fullscreen') bloxity.requestFullscreen(value)
  else if (key === 'master_volume') setVolume('master', value / 100)
  else if (key === 'music_volume') setVolume('music', value / 80)
  else if (key === 'show_fps') fps.style.display = value ? '' : 'none'
  else if (key === 'graphics_quality' && renderer) {
    const next = graphicsPreset(value)
    renderer.shadowMap.enabled = next.shadows
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, next.dpr))
    lighting?.setShadows(next)
    postfx?.configure(next)
    setNeonBloom(next.bloom)
    postfx?.setSize(window.innerWidth, window.innerHeight)
  }
}
bloxity.onSetting(applySetting)
bloxity.init()

// --- Renderer ---------------------------------------------------------------
const preset = graphicsPreset(bloxity.settings.graphics_quality)
renderer = new WebGLRenderer({ antialias: preset.antialias, powerPreference: 'high-performance' })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = RENDER.exposure
renderer.shadowMap.enabled = preset.shadows
renderer.shadowMap.type = PCFSoftShadowMap
renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr))
document.body.appendChild(renderer.domElement)
let lobby = null
// Esc closes an open menu first, then opens the portal menu.
installInput(() => lobby?.closeTop() || bloxity.showMenu(), renderer.domElement)

const scene = new Scene()
const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
postfx = createPostFx(renderer, scene, camera)
postfx.configure(preset)

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight)
  postfx.setSize(window.innerWidth, window.innerHeight)
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
resize()

for (const key of Object.keys(bloxity.settings)) applySetting(key, bloxity.settings[key])

// --- Physics + ground + sky --------------------------------------------------
bloxity.loadingStep('Starting physics')
await initPhysics()

lighting = createLighting(scene, renderer, preset)
const world = createWorld(scene) // the sea and clouds
bloxity.loadingStep('Building the lobby')
createPlayerBody()
syncYawToPlayer()
const teleport = (x, y, z, facing = player.facing) => {
  resetPlayer({ x, y, z }, facing)
  syncYawToPlayer()
}
// A party that starts in the lobby plays its run in the Vault Freezer town (run/).
lobby = createLobby(scene, { preset, teleport, lighting, onRun: async (info, control) => {
    // The whole run is first person; the lobby stays third person.
    lockMode('player')
    try {
      return await run.start(info, control)
    } finally {
      unlockMode('character')
      syncYawToPlayer()
    }
  },
})

// --- Player avatar ----------------------------------------------------------
// The Bloxity base rig (player.glb; procedural fallback if it fails), dressed
// with the signed-in player's equipped cosmetics and body proportions. It
// rebuilds on customizer edits and sign-in/out.
const playerGroup = new Group()
scene.add(playerGroup)
let avatar = null
let animator = null
let generation = 0
let avatarReady = false

let emotes = null
function setAvatar(next) {
  if (avatar) {
    playerGroup.remove(avatar)
    undress(avatar)
  }
  disposeAnimator(animator)
  const emoting = emotes?.id
  avatar = next
  emotes = makeEmotes(next) // before the animator touches the bind pose
  if (emoting) emotes.play(emoting)
  avatar.visible = !isFirstPerson()
  playerGroup.add(avatar)
  animator = makeAnimator(avatar)
}

setAvatar(buildDefaultCharacter()) // visible immediately; replaced once the rig loads

const run = createRun(scene, { teleport, playerGroup, lobbyHud: lobby.hud, camera, canvas: renderer.domElement, lighting })
const respawnHere = () => (run.active ? run.respawn() : respawn())

async function loadAvatar() {
  // The SDK fires twice per change (optimistic + confirmed); only the newest load may land.
  const mine = ++generation
  try {
    let group = await loadBaseCharacter()
    if (mine !== generation) return
    // Guests wear a look too.
    const equipped = bloxity.getEquippedAvatar()
    if (equipped) group = await dressLook(group, { equipped, proportions: bloxity.getProportions(), outfit: bloxity.getOutfitKey(), skinUrl: bloxity.getSkinTextureUrl() })
    if (mine !== generation) return undress(group)
    setAvatar(group)
  } finally {
    if (mine === generation) avatarReady = true
  }
}

let signedIn = null
bloxity.subscribeAuth((s) => {
  const now = !!s.user
  if (now !== signedIn) {
    signedIn = now
    loadAvatar() // also runs once at start to swap in the real rig
  }
})
bloxity.onAvatarChanged(loadAvatar)
// A custom character has its own proportions.
bloxity.onProportionsChanged(() => !avatar.userData.custom && applyProportions(avatar, bloxity.getProportions()))
bloxity.onRespawnRequest(respawnHere)

// --- Modes + keys --------------------------------------------------------------
onModeChanged((mode) => {
  // First person: you are the camera. Only the avatar hides; what you carry stays in view.
  if (avatar) avatar.visible = mode !== 'player'
  // The camera toggle does nothing while a mode is locked (the run): hide the touch button.
  const camBtn = document.querySelector('.touch-btn.mode')
  if (camBtn) camBtn.style.display = isModeLocked() ? 'none' : ''
})
onKey('KeyV', toggleMode)
onKey('KeyN', () => lighting.toggleDayNight())
onKey('KeyR', respawnHere)
installTouch({ mode: toggleMode, day: () => lighting.toggleDayNight(), respawn: respawnHere })

// --- Game server --------------------------------------------------------------
// Saves, wheel / daily rewards, leaderboards and the other players in the lobby (net/).
initNet({
  pose: () => ({ ...player.renderPosition, yaw: player.facing, speed: Math.hypot(player.velocity.x, player.velocity.z) }),
  inRun: () => run.active,
})
const others = createRemotePlayers(scene)
onSaveWarning((text) => lobby.hud.toast(text, 'bad'))
// Boxity's emote wheel and chat: played / shown here, and the emote relayed to the others.
bloxity.onEmote((id) => {
  emotes.play(id)
  sendEmote(id)
})
bloxity.onChat((m) => {
  if (m?.isLocalPlayer) bloxity.attachChatBubble(playerGroup, m)
  else others.say(String(m?.userId ?? '').replace(/^legion_/, ''), m)
})
// Ads: the game stands still and silent for the break.
let adBreak = false
bloxity.onAdBreak((on) => {
  adBreak = on
  setVolume('ad', on)
})

// --- Loop -------------------------------------------------------------------
const clock = new Clock()
let shownLoading = true
let frames = 0
let fpsSince = 0
let readySince = 0

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1) // clamp huge frames (tab switch, breakpoint)
  const elapsed = clock.elapsedTime
  if (adBreak) return
  if (fps.style.display !== 'none') {
    frames++
    if (elapsed - fpsSince >= 0.5) {
      fps.textContent = `${Math.round(frames / (elapsed - fpsSince))} FPS`
      frames = 0
      fpsSince = elapsed
    }
  }

  stepPhysics(dt) // runs the player controller + world at the fixed rate, interpolates bodies
  interpolatePlayer()

  const p = player.renderPosition
  playerGroup.position.set(p.x, p.y, p.z)
  playerGroup.rotation.y = player.facing
  animator?.update(dt, {
    grounded: player.grounded,
    speed: Math.hypot(player.velocity.x, player.velocity.z),
    verticalVelocity: player.velocity.y,
    turn: 0,
  })
  // Walking ends an emote.
  if (emotes.id && Math.hypot(player.velocity.x, player.velocity.z) > 1) {
    emotes.stop()
    sendEmote('')
  }
  emotes.update(dt)

  updateCamera(camera, dt)
  world.update(dt, elapsed)
  if (run.active) run.update(dt)
  else lobby.update(dt, elapsed, camera, renderer.domElement.clientHeight)
  others.update(dt, run.active, p)
  bloxity.screen(run.over ? 'results' : windowOpen() ? 'panel' : !run.active && lobby.party.state !== 'idle' ? 'lobby' : 'gameplay')
  lighting.update(dt, playerGroup.position)
  postfx.render()

  // Loading ends once the scene has drawn and the avatar has had its chance (max ~5 s).
  if (shownLoading) {
    readySince += dt
    // The saved progress comes from the server: hold the screen for it, within reason.
    if ((avatarReady && (net.loaded || !hasServer())) || readySince > NET.loadWait) {
      shownLoading = false
      bloxity.notifyFirstFrame()
    }
  }
})

window.addEventListener('beforeunload', bloxity.teardown)

// Dev-only console hook, e.g. __game.teleport(-24, 0, 6, Math.PI / 2)
if (import.meta.env.DEV) {
  window.__game = { player, scene, renderer, camera, postfx, bodies: bodyCount, toggleMode, teleport, lobby, run, others }
}
