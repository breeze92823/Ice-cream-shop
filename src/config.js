// Every tunable constant lives here; the rest of src/ holds no theme values.

// --- Identity -------------------------------------------------------------
export const GAME_SLUG = 'bowling-roll' // slug registered on bloxity.io
export const GAME_TITLE = 'Ice Cream Run'

// Forces the Bloxity SDK and avatar CDN to be treated as unavailable (see .env.example).
export const DEV_MODE = import.meta.env.VITE_DEV_MODE === 'true'

// --- World (metres: +X east, +Z south, +Y up) -------------------------------
export const GROUND_Y = 0
// The ground (world.js): one convex slab of land in a sea. The shoreline sweeps from
// the front edge (-Z) back toward +Z on both wings.
export const BEACH = {
  front: -46, // z of the shoreline at the front edge
  back: 90, // z of the back edge
  halfWidth: 75, // x extent of the wings
  wingZ: 24, // z of the shoreline at the far left/right ends
  gateEdge: 21.5, // half-width of the straight shoreline at the front edge
  depth: 4, // slab thickness above the sea floor
  tile: 18, // m per sand texture tile
  fenceHeight: 3, // invisible wall around the sand so nobody walks into the sea
}
export const WATER = { level: -0.6, size: 1400, color: '#12a9e6', shallow: '#7ff0ff' }
export const SPAWN = { x: 0, y: 0.05, z: 6 }
export const SPAWN_FACING = Math.PI // yaw the character faces on spawn (PI = toward -Z)

// --- Player modes (modes.js) -------------------------------------------------
// 'character' = third-person chase cam with the avatar on screen.
// 'player' = first-person, the camera is the player's eyes and the avatar is hidden.
export const MODES = ['character', 'player']
export const START_MODE = 'character'

// --- Physics (physics.js, player.js) ------------------------------------------
export const PHYSICS = {
  gravity: -22, // m/s^2 for dynamic bodies and the player
  fixedStep: 1 / 60, // s per physics tick; rendering interpolates between ticks
  maxSubSteps: 5, // a long frame never runs more ticks than this
  walkSpeed: 8, // m/s
  sprintSpeed: 14, // m/s with Shift held
  accel: 70, // m/s^2 toward the target velocity on the ground
  airAccel: 22, // m/s^2 steering while airborne
  decel: 60, // m/s^2 when no key is held
  turnSpeed: 12, // rad/s the body turns toward its heading
  jumpSpeed: 8.5, // m/s
  coyoteTime: 0.1, // s after leaving a ledge a jump still counts
  jumpBuffer: 0.12, // s a jump pressed before landing is remembered
  stepHeight: 0.45, // m autostep
  maxSlope: 50, // degrees the player can walk up
  snapToGround: 0.4, // m the controller stays glued to downward steps and slopes
  pushMass: 80, // kg the character weighs when shoving crates
  killY: -6, // sank this far: respawn
}
export const PLAYER_DIMS = { radius: 0.75, height: 1.8 } // capsule the character controller moves

// --- Look ------------------------------------------------------------------
export const RENDER = { exposure: 1.0 }
export const FOG = { near: 170, far: 650 }
// The two lighting moods lighting.js blends between (key N toggles).
export const TIME_OF_DAY = {
  transition: 2.5, // s to blend day <-> night
  day: {
    zenith: '#1576f0',
    horizon: '#a9e2ff',
    sunColor: '#fff4de',
    // Sun + hemi + env together keep the pale sand (#eed39c) near its own tan;
    // much more and ACES washes it (and the props) out to grey-white.
    sunIntensity: 2.4,
    sunElevation: 55, // degrees above the horizon
    sunAzimuth: 35, // degrees, 0 = from +Z
    hemiSky: '#e4f2ff',
    hemiGround: '#9aa6c4',
    hemiIntensity: 0.8,
    envIntensity: 0.45,
    lampIntensity: 0,
    stars: 0,
    exposure: 0.95,
  },
  night: {
    zenith: '#050b22',
    horizon: '#24345e',
    sunColor: '#9fb4ff', // the moon
    sunIntensity: 0.55,
    sunElevation: 38,
    sunAzimuth: -60,
    hemiSky: '#3a4c80',
    hemiGround: '#1a1a22',
    hemiIntensity: 0.35,
    envIntensity: 0.25,
    lampIntensity: 30,
    stars: 1,
    exposure: 1.15,
  },
}
export const LIGHT = {
  shadowRange: 40, // half-width of the sun's shadow box around the player
  lampColor: '#ffb35c',
  lampDistance: 22,
}

// Default (fallback) character look, used only when player.glb cannot load.
export const CHARACTER_COLORS = { skin: '#f2c79a', suit: '#2f6fd0', hair: '#4a2f1c' }

export const MATERIAL_PBR = {
  PLAYER: { roughness: 0.7, metalness: 0 },
  GROUND: { roughness: 0.95, metalness: 0 },
}

// --- Graphics presets, picked by the Bloxity graphics_quality setting ----------
export const GRAPHICS_PRESETS = {
  Low: { shadows: false, shadowMap: 512, antialias: false, dpr: 1, bloom: false, particles: 0.35 },
  Medium: { shadows: true, shadowMap: 1024, antialias: false, dpr: 1.25, bloom: false, particles: 0.6 },
  High: { shadows: true, shadowMap: 2048, antialias: true, dpr: 2, bloom: true, particles: 1 },
  Ultra: { shadows: true, shadowMap: 4096, antialias: true, dpr: 2, bloom: true, particles: 1 },
}

// Bloom (postfx.js): only HDR-bright pixels (above threshold, linear, before
// tone mapping) glow: neon rails, waterfall, VIP gate, particles. Sunlit sand
// stays under the threshold.
export const BLOOM = { strength: 0.6, radius: 0.35, threshold: 2.0 }
// Neon materials (propkit.js): k = HDR colour multiplier with bloom on; with
// bloom off they are capped at plainMax so they stay coloured, not white.
export const NEON = { k: 3.5, plainMax: 1.2 }

// Phones and tablets default to a lighter preset when the portal sends no value,
// and any preset is capped there (a phone at DPR 3 renders 9x the pixels; bloom
// is a full-screen multi-pass blur, so it stays off on phones).
export const COARSE_POINTER = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
export const DEFAULT_GRAPHICS = COARSE_POINTER ? 'Medium' : 'High'
export const MOBILE_GRAPHICS_CAP = { dpr: 1.5, shadowMap: 1024, particles: 0.6 }

// The preset to render with on this device.
export function graphicsPreset(name) {
  const p = GRAPHICS_PRESETS[name] ?? GRAPHICS_PRESETS[DEFAULT_GRAPHICS]
  if (!COARSE_POINTER) return p
  const cap = MOBILE_GRAPHICS_CAP
  return { ...p, dpr: Math.min(p.dpr, cap.dpr), shadowMap: Math.min(p.shadowMap, cap.shadowMap), bloom: false, particles: Math.min(p.particles, cap.particles) }
}

// --- Touch controls (touch.js) --------------------------------------------------
export const TOUCH = {
  deadZone: 0.12, // fraction of the joystick radius that does nothing
  lookScale: 1.5, // touch drag pixels -> look, relative to a mouse pixel
  pinchPixelsPerNotch: 30, // finger spread change that equals one wheel notch
}

// --- Camera (camera.js) -------------------------------------------------------
export const CAMERA = {
  fov: 70,
  near: 0.1,
  far: 1200,
  startPitch: 0.14, // radians above the horizon (low chase cam)
  minPitch: -0.35,
  maxPitch: 1.25,
  firstPersonPitch: 1.45, // |pitch| limit looking up/down in player mode
  eyeHeight: 0.92, // eye height as a fraction of player height (player mode)
  distance: 12.4, // resting boom length, m
  minDistance: 2.5, // wheel in past this enters player mode
  maxDistance: 26,
  followLerp: 14, // 1/s: the one smoothing stage, on the point the camera follows
  targetHeight: 1.2, // look-at point as a fraction of player height
  lookSensitivity: 0.0026, // rad per pixel of mouse movement
  zoomStep: 0.9, // m per wheel notch
  zoomEase: 12, // 1/s the zoom glides to its target
  speedFov: 6, // degrees the FOV widens at sprint speed
  speedEase: 3, // 1/s the speed framing eases in and out
  clearEase: 6, // 1/s the boom eases back out once a wall stops blocking it
}

// --- Bloxity (bloxity.js, avatar/) -------------------------------------------------
// SDK setting keys this game listens for; registering a listener makes the control
// appear in the portal's settings menu.
export const SETTINGS = {
  graphics_quality: { def: DEFAULT_GRAPHICS, type: 'enum', values: ['Low', 'Medium', 'High', 'Ultra'] },
  camera_sensitivity: { def: '1', type: 'number', min: 0.1, max: 5 },
  show_fps: { def: 'false', type: 'bool' },
  fullscreen: { def: 'false', type: 'bool' },
}

// The base rig, measured from player.glb: origin at the feet, 6.4 units tall at bind pose.
export const RIG_HEIGHT = 6.4
// Bind-pose values of the rig nodes the SDK proportions drive.
export const RIG = { armOffsetX: 2, legOffsetX: 0.6, neckOffsetY: 0.6 }
// getProportions() ranges, straight from the SDK spec; clamped before they reach the scene graph.
export const PROPORTIONS = {
  height: { def: 1, min: 0.5, max: 1.6 },
  shoulderWidth: { def: 1, min: 0.5, max: 1.5 },
  armLength: { def: 1, min: 0.05, max: 3 },
  legOffsetX: { def: 1, min: -0.7, max: 5 },
  torsoScaleX: { def: 1, min: 0.3, max: 2 },
  neckHeight: { def: 1, min: 0.94, max: 1.2 },
  headScale: { def: 1, min: 0.3, max: 2.6 },
}

// Procedural animation (avatar/animator.js), ported from Clean Leaves for Loot.
// Rotations are radians in CHARACTER space: +X swings a limb backward, +Y yaws, +Z rolls.
const deg = (d) => (d * Math.PI) / 180
export const ANIM = {
  airborneDelay: 0.07, // s off the ground before the air pose (ignores a step down a ledge)
  // Walk -> run is one cycle at two depths; phase advances with distance travelled.
  locomotion: {
    minFrequency: 0.7,
    maxFrequency: 3.6,
    strideDistance: 3.8, // m per cycle
    idleSpeed: 0.6,
    walkSpeed: 2.5,
    runSpeed: 8,
    sprintSpeed: 13,
    hipSwing: { walk: deg(22), run: deg(42), sprint: deg(56) },
    kneeBend: { walk: deg(30), run: deg(58), sprint: deg(72) },
    armSwing: { walk: deg(18), run: deg(36), sprint: deg(52) },
    elbowBend: { walk: deg(14), run: deg(44), sprint: deg(70) },
    torsoTwist: { walk: deg(4), run: deg(7), sprint: deg(9) },
    torsoLean: { walk: deg(3), run: deg(10), sprint: deg(18) },
    headCounterTwist: { walk: deg(2), run: deg(4), sprint: deg(5) },
    torsoRoll: { walk: deg(2), run: deg(3), sprint: deg(3) },
    bob: { walk: 0.03, run: 0.07, sprint: 0.09 }, // m, on the avatar root
    bankAngle: deg(9),
    bankRate: 8,
  },
  idle: {
    breathFrequency: 0.35,
    breathAmount: deg(1.8),
    breathBob: 0.007,
    basePose: {
      ArmL1: { x: deg(-4), z: deg(8) },
      ArmL2: { x: deg(12) },
      ArmR1: { x: deg(-4), z: deg(-8) },
      ArmR2: { x: deg(12) },
      LegL1: { x: deg(-4) },
      LegR1: { x: deg(4) },
    },
  },
  airborne: {
    rise: {
      LegL1: { x: deg(-38) }, LegR1: { x: deg(8) }, LegL2: { x: deg(62) }, LegR2: { x: deg(40) },
      ArmL1: { x: deg(-40), z: deg(34) }, ArmR1: { x: deg(-30), z: deg(-34) },
      ArmL2: { x: deg(30) }, ArmR2: { x: deg(30) }, Spine1: { x: deg(6) },
    },
    fall: {
      LegL1: { x: deg(-14) }, LegR1: { x: deg(10) }, LegL2: { x: deg(22) }, LegR2: { x: deg(18) },
      ArmL1: { x: deg(-70), z: deg(40) }, ArmR1: { x: deg(-60), z: deg(-40) },
      ArmL2: { x: deg(20) }, ArmR2: { x: deg(20) }, Spine1: { x: deg(-4) },
    },
    velocityReference: 8, // m/s vertical speed that reads as fully rising / falling
  },
  landing: {
    duration: 0.16,
    pose: {
      LegL1: { x: deg(-34) }, LegR1: { x: deg(-34) }, LegL2: { x: deg(58) }, LegR2: { x: deg(58) },
      ArmL1: { x: deg(-18), z: deg(20) }, ArmR1: { x: deg(-18), z: deg(-20) }, Spine1: { x: deg(14) },
    },
    bobY: -0.2,
  },
  transitions: { toLocomotion: 0.14, toAirborne: 0.12, toLanding: 0.06 }, // s to blend a pose change
}

export const FONT_FAMILY = 'Fredoka'

export function clamp(n, min, max) {
  return n < min ? min : n > max ? max : n
}

// Coerce one raw SDK string against its SETTINGS entry.
export function coerceSetting(key, raw) {
  const spec = SETTINGS[key]
  if (!spec) return raw
  const value = raw === '' || raw == null ? spec.def : raw
  if (spec.type === 'bool') return value === 'true' || value === true
  if (spec.type === 'enum') return spec.values.includes(value) ? value : spec.def
  const n = Number(value)
  return clamp(Number.isFinite(n) ? n : Number(spec.def), spec.min, spec.max)
}

// --- Lobby (lobby/*.js) -------------------------------------------------------------
// Layout in metres. The plaza is a square of asphalt ringed by a raised kerb with
// hazard stripes, a ring road, grass with parking lots and trees, then a beach and the sea.
export const LOBBY = {
  plazaHalf: 32, // asphalt square half-size
  kerb: 3, // raised sidewalk width around the plaza
  kerbHeight: 0.2,
  roadWidth: 10,
  grassHalf: 74, // grass top half-size (the island)
  sandHalf: 84, // beach half-size
  fenceHalf: 81, // invisible wall: nobody walks into the sea
  // Party pads: step on one to start a run. r = trigger radius.
  padRadius: 3.2,
  pads: [
    { x: -18, z: -22, sign: [0, -5.2] },
    { x: -6, z: -22, sign: [0, -5.2] },
    { x: 6, z: -22, sign: [0, -5.2] },
    { x: 18, z: -22, sign: [0, -5.2] },
    { x: -24, z: -6, sign: [-5.2, 0] },
    { x: -24, z: 6, sign: [-5.2, 0] },
  ],
  upgrades: { x: 0, z: 27.5, width: 24, depth: 7 }, // UPGRADES building centre
  classes: { x: -22, z: 21, yaw: Math.PI * 0.78 }, // CLASSES stall, facing the plaza centre
  wheel: { x: 24.5, z: -11, yaw: -Math.PI / 2 }, // spin wheel faces west (the plaza)
  statue: { x: 25, z: 5 }, // giant ice cream on a snow mound
  boards: [
    { x: 16, z: 25.5, yaw: Math.PI * 0.92, kind: 'rounds' },
    { x: 26.5, z: 17, yaw: -Math.PI * 0.62, kind: 'fastest' },
  ],
  chapterSign: { x: 0, y: 15, z: -36 },
  movingCars: 5, // cars driving round the ring road
  carSpeed: 9, // m/s
}

// Party pad flow (lobby/party.js): pick a chapter + mode, wait, start.
export const PARTY = {
  pickTime: 12, // s to pick a mode before Solo is picked for you
  fullCountdown: 3, // s once the party is full
  fillWait: 15, // s a part-filled party waits for players before it starts anyway
  modes: [
    { id: 'solo', name: 'SOLO', size: 1 },
    { id: 'duo', name: 'DUO', size: 2 },
    { id: 'trio', name: 'TRIO', size: 3 },
    { id: 'squad', name: 'SQUAD', size: 4 },
  ],
  chapters: [
    { id: 1, name: 'CHAPTER 1', place: 'The Beach' },
    { id: 2, name: 'CHAPTER 2', place: 'Main Street', unlock: 1 }, // win chapter `unlock` to play
  ],
  rejoinDelay: 1.2, // s after Leave before the same pad grabs you again
}

// --- Economy (save.js, hud) -------------------------------------------------------------
// Everything is bought with Cash (earned) — never premium currency (project rule).
export const ECONOMY = {
  startCash: 1000,
  saveKey: 'icecream-run-save-v1',
  // Upgrades at the UPGRADES building: price(level) = base * growth^level.
  upgrades: [
    { id: 'money', name: 'Money Multi', color: '#36c24a', dark: '#1d7d2b', icon: 'up', base: 480, growth: 1.55, max: 10, value: (l) => `x${(1 + l * 0.2).toFixed(1)}` },
    { id: 'health', name: 'Max Health', color: '#e8364b', dark: '#9c1627', icon: 'heart', base: 720, growth: 1.5, max: 10, value: (l) => `${100 + l * 25}` },
    { id: 'speed', name: 'Walk Speed', color: '#2f7fe8', dark: '#164f9e', icon: 'run', base: 300, growth: 1.6, max: 8, value: (l) => `+${l}` },
    { id: 'bonus', name: 'Cash Bonus', color: '#9b45e0', dark: '#5e1d97', icon: 'cash', base: 600, growth: 1.6, max: 10, value: (l) => `x${(1 + l * 0.1).toFixed(1)}` },
  ],
  speedPerLevel: 0.6, // m/s walk speed per Walk Speed level
  // Shop (all Cash).
  shop: [
    { id: 'starter', name: 'Starter Pack', price: 1500, once: true, gives: { blaster: 1, hearts: 1, revives: 1, cash: 0 }, desc: 'Water Blaster + Heart + Revive' },
    { id: 'heart', name: 'Extra Heart', price: 250, gives: { hearts: 1 }, desc: '+1 heart for your next run' },
    { id: 'revive', name: 'Revive', price: 400, gives: { revives: 1 }, desc: 'Get back up once per run' },
    { id: 'spin', name: 'Wheel Spin', price: 350, gives: { spins: 1 }, desc: 'One more spin of the wheel' },
    { id: 'blaster', name: 'Water Blaster', price: 900, once: true, gives: { blaster: 1 }, desc: 'Splash melting enemies' },
  ],
  classSpinPrice: 750,
  classes: [
    { id: 'runner', name: 'Runner', rarity: 'Common', color: '#36c24a', weight: 40 },
    { id: 'medic', name: 'Medic', rarity: 'Common', color: '#e8364b', weight: 30 },
    { id: 'tank', name: 'Tank', rarity: 'Rare', color: '#2f7fe8', weight: 16 },
    { id: 'scooper', name: 'Scooper', rarity: 'Epic', color: '#9b45e0', weight: 10 },
    { id: 'sugar', name: 'Sugar Rush', rarity: 'Mythic', color: '#ffb321', weight: 4 },
  ],
  // Free wheel: one spin per `wheelCooldown` s; segments clockwise from the top.
  wheelCooldown: 8 * 3600,
  wheel: [
    { label: '100', kind: 'cash', amount: 100, color: '#ff5fa8' },
    { label: 'HEART', kind: 'hearts', amount: 1, color: '#e8364b' },
    { label: '250', kind: 'cash', amount: 250, color: '#9b45e0' },
    { label: 'REVIVE', kind: 'revives', amount: 1, color: '#2f7fe8' },
    { label: '50', kind: 'cash', amount: 50, color: '#36c24a' },
    { label: '1000', kind: 'cash', amount: 1000, color: '#ffb321', weight: 0.4 },
    { label: '500', kind: 'cash', amount: 500, color: '#21b5c9', weight: 0.7 },
    { label: 'SPIN', kind: 'spins', amount: 1, color: '#f2762e' },
  ],
  // Daily reward streak (one claim per 20 h, streak resets after 48 h).
  dailyCooldown: 20 * 3600,
  dailyReset: 48 * 3600,
  daily: [100, 150, 200, 300, 400, 500, 1000],
}

// --- Audio (audio.js) ----------------------------------------------------------------
export const AUDIO = { sfx: 0.7, music: 0.32, ambience: 0.22, storageKey: 'icecream-run-audio' }
