// Every tunable constant lives here; the rest of src/ holds no theme values.

// --- Identity -------------------------------------------------------------
export const GAME_SLUG = 'ice-cream-shop' // slug registered on bloxity.io
export const GAME_TITLE = 'Ice Cream Run'

// Forces the Bloxity SDK and avatar CDN to be treated as unavailable (see .env.example).
export const DEV_MODE = import.meta.env.VITE_DEV_MODE === 'true'
// A fixed game server (../Ice-cream-shop-backend), e.g. http://localhost:2567. Empty in built
// games: they reach it through the Bloxity matchmaker.
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '')
// The rewarded ad on the wheel panel: one extra spin per ad (backend AD_SPIN_PLACEMENT).
export const AD_SPIN = { placement: 'wheel-spin', spins: 1 }
// Platform leaderboards (the trophy button; the server submits the scores, backend BOARDS).
export const BOARDS = [
  { id: 'wins', label: 'Rounds Won', order: 'desc', mode: 'best', format: 'number' },
  { id: 'fastest', label: 'Fastest Run', order: 'asc', mode: 'best', format: 'time' },
]
// The screens reported for Boxity's banners ({} = Boxity's own layout; none during gameplay).
export const SCREENS = { lobby: {}, panel: {}, results: {}, gameplay: {} }
// The link to it (net/). Seconds unless noted.
export const NET = {
  saveDelay: 0.5, // after a change, before the save is sent
  warnAfter: 8, // after boot, before saying progress isn't being saved
  loadWait: 6, // the loading screen waits this long for the saved progress
  coopRate: 6, // host snapshots of the shared shop per s (run/coop.js)
  coopTimeout: 3, // s a guest waits for the host to answer an action
  requestTimeout: 6, // spin / daily / LIMITED answers
  retry: 3, // first reconnect wait, doubling up to retryMax
  retryMax: 60,
  poseHz: 10, // own pose messages per s
  avatarMax: 3000, // chars of avatar JSON (backend AVATAR_MAX_LEN)
  maxRemotes: 12, // other players drawn, the nearest first
  maxRemotesTouch: 6,
  remoteRange: 80, // m
  smoothing: 12, // 1/s easing toward a remote's last pose
  snapDistance: 8, // m: a bigger jump is a teleport, not a walk
}

// Local testing: lobby Cash and run money never run out. Only on the Vite dev server;
// always false in a build. Set to false to test the real economy.
export const UNLIMITED_MONEY = import.meta.env.DEV
export const UNLIMITED_AMOUNT = 999_999_999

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
  master_volume: { def: '100', type: 'number', min: 0, max: 100 },
  music_volume: { def: '80', type: 'number', min: 0, max: 100 },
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

// --- The run: Vault Freezer town (run/*.js) ---------------------------------------------
// A party that starts in the lobby spawns here. The town is built far east of the lobby
// (origin below) in the same scene and physics world, so nothing of the lobby is in view.
// Layout values are in metres relative to that origin (+X east toward the beach, -Z north
// toward the Vault Freezer). Run money ($) is separate from the lobby's Cash: it starts at
// `startMoney` each run and part of what you earn is paid out as Cash when the shop closes.
// Everything is bought with money/Cash, never premium currency (project rule).
export const RUN = {
  origin: { x: 3000, z: 0 },
  spawn: { x: 0, y: 0.4, z: 2 },
  spawnFacing: Math.PI, // facing the freezer door
  startMoney: 50,
  stock: 2500, // ice cubes in the vault at the start of a run
  cubeValue: 5, // $ per cube delivered at the Ice Drop
  heartBonus: 0.05, // +5% delivery money per heart you carry
  grabCooldown: 0.22, // s between grabs
  grabRange: 10.5, // m from the pile centre you can grab
  // In-game clock: the shop opens at 9:50 AM and closes at 6:00 PM.
  clockStart: 9 * 60 + 50,
  clockEnd: 18 * 60,
  minutesPerSecond: 1.4, // ~5.8 real minutes per run
  goal: 120, // cubes delivered before closing (yours + your helpers') = a win
  goalMoney: 2000, // $ earned before closing = a win (ice, cones, bounties, helpers)
  cashRate: 0.5, // lobby Cash paid out per $ earned
  winBonus: 250, // extra Cash for reaching the goal
  freeReward: 25, // $ from the FREE button
  freeCooldown: 60, // s
  // Carry capacity upgrades (Bigger Hands pad): capacity per level and the price of the next.
  hands: [
    { cap: 2 },
    { cap: 3, price: 40 },
    { cap: 4, price: 100 },
    { cap: 6, price: 220 },
    { cap: 8, price: 450 },
  ],
  // Helpers deliver ice on their own. The polar bear: `cubes` every `every` s while hired.
  // The penguin walks: it carries `cubes` from the pile to the Ice Conveyor (or the ICE DROP
  // before the belt is built) at `speed` m/s, naps after napAfter [min, max] s of work and
  // needs `wakeTaps` E presses / taps to wake up.
  helpers: {
    penguin: { name: 'Penguin Helper', price: 150, cubes: 3, speed: 3.6, napAfter: [40, 65], wakeTaps: 5 },
    bear: { name: 'Polar Bear', price: 700, cubes: 3, every: 4 },
  },
  // Penguin upgrade station (outside, by the Vault Freezer), bought with run money and kept
  // for the run. Each list is the value per level; prices[i] buys level i + 1.
  // Coffee (the reference sells it for premium currency; here it is run money, like
  // everything else): every penguin works `speed`x faster and never naps for `duration` s.
  penguinUpgrades: {
    pos: { x: -20.5, z: -5.5 }, // upgrade pad (town coordinates)
    speed: { values: [1, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2], prices: [300, 450, 650, 900, 1250, 1700] },
    carry: { values: [3, 4, 5, 6, 7, 8, 9], prices: [500, 750, 1050, 1450, 1950, 2600] },
    count: { values: [1, 2, 3, 4, 5, 6], prices: [1200, 1800, 2600, 3600, 5000] },
    coffee: { price: 450, speed: 1.5, duration: 120 },
  },
  // Ice Blaster (hotbar slot 2): `duration` s of double grabs and +2 carry. Free with the
  // lobby's Water Blaster / Starter Pack item, otherwise `price` run money per use.
  blaster: { duration: 60, price: 30, cooldown: 20 },
  // Ice Conveyor (bought with run money at its pad by the freezer): carries the ice you put
  // on it into the shop, where it tumbles onto a floor grate (or into the Auto-Blender).
  // speed m/s, spacing m between cubes.
  conveyor: { price: 300, speed: 3.4, spacing: 0.85 },
  // Inside the shop. Everything is bought with run money ($), never premium currency.
  //   blend: manual blender time (s) for a batch = blendBase + blendPer * (cubes - 1), by Blend
  //   Speed level; bowl holds bowlMax cubes. One cube -> one tub of ice cream -> one cone.
  //   scoopsPerCone: drags per cone at the scoop station; trayMax tubs in its tray.
  //   cone: base price of one cone at the window (x flavour, x stars, x Cash Boost, x hearts).
  shop: {
    blendTimes: [4.5, 3.8, 3.2, 2.7, 2.3, 2.0],
    blendPer: 0.35,
    bowlMax: 10,
    scoopsPerCone: 3,
    trayMax: 6,
    coneValue: 72,
    coneJitter: 10,
    patience: 220, // s a customer waits for a one-cone order (+60 per extra cone)
    patiencePer: 60,
    customerGap: [3, 7], // s before the next customer steps up
    rating: { start: 300, serve: 20, fast: 10, leave: 40, max: 500, mult: [0.6, 0.8, 0.9, 1, 1.25, 1.5] },
    anomalyChance: 0.18, // per new customer, after the first three
    firstAnomalyBy: 6, // the first anomaly (The Shadow, pointed out by the HUD) comes by this customer
    tutorialPatience: 90, // s the first anomaly waits (its HUD alert counts this down)
    // $ for reporting each anomaly (anomalies.js); the subtle ones pay more.
    bounties: { shadow: 200, drifter: 225, giant: 250, smiler: 275, turner: 275, stretcher: 260, glitch: 300, watcher: 250 },
    falseAlarm: 50, // $ lost for reporting a normal customer
    anomalyBreakIn: 150, // $ an anomaly steals from the till when it is served or runs out of patience
    shutterTime: 6, // s the shutters stay down
    // Kitchen upgrades (this run): price per next level.
    kitchen: {
      blendSpeed: { name: 'Blend Speed', prices: [150, 300, 500, 800, 1200] },
      multiScoop: { name: 'Multi Scoop', prices: [100, 400, 1000] }, // x1 -> x2 -> x3 scoops per drag
      cashBoost: { name: 'Cash Boost', prices: [1000, 2500], mult: [1, 1.1, 1.25] },
    },
  },
  // The production line (line.js), bought in order at pads by the belt inside the shop.
  line: {
    blenderPrice: 600,
    scooperPrice: 1500,
    flavorPrice: 3500,
    flavorPrices: { strawberry: 800, chocolate: 2000, mint: 5000 },
    autoBlendTimes: [3.0, 2.6, 2.2, 1.9, 1.6, 1.4], // s per cube, by Blend Speed level
    autoScoopTimes: [4.0, 2.6, 1.8], // s per cone, by Multi Scoop level
    flavorTime: 1.2,
    blenderQueue: 6,
    trayMax: 12,
    tableMax: 12,
  },
  // Carry tools (Tools tab of the in-shop board): KEPT between runs (save.tools), bought
  // with run money. levels[i] = carry at level i, prices[i] = price of level i (the first
  // is the purchase). `limited` = worldwide stock kept by the game server (net/limited.js).
  tools: {
    bucket: { name: 'Bucket', levels: [3, 4, 5, 6], prices: [0, 120, 300, 600] },
    vacuum: { name: 'Vacuum', levels: [8, 10, 12, 14, 16, 18, 20], prices: [1000, 600, 800, 1000, 1300, 1600, 2000], reach: 3 },
    golden: { name: 'Golden Vacuum', levels: [20, 24, 28, 32], prices: [6000, 1500, 2000, 2500], reach: 5 },
    diamond: { name: 'Diamond Vacuum', levels: [50], prices: [9000], reach: 7, limited: { id: 'diamond-vacuum', total: 500 } },
  },
  // Perks (this run): a pick of three at opening and again at 12:00 and 15:00, one free
  // reroll each time; the fourth card is a cursed trade-off.
  perks: {
    at: [9 * 60 + 50, 12 * 60, 15 * 60],
    list: {
      bigTips: { name: 'Big Tips', text: 'Earn 10% more cash', icon: 'cash', max: 3 },
      longArms: { name: 'Long Arms', text: '+2 grab reach', icon: 'magnet', max: 3 },
      walkFaster: { name: 'Walk Faster', text: 'Walk 10% faster', icon: 'run', max: 3 },
      quickBlend: { name: 'Quick Blend', text: 'Blend 15% faster', icon: 'bolt', max: 3 },
      patientFolk: { name: 'Patient Folk', text: 'Customers wait 20% longer', icon: 'clock', max: 3 },
    },
    cursed: { bigClumsy: { name: 'Big but Clumsy', text: 'Carry 6 more', bad: 'Grab 40% slower', icon: 'bag' } },
  },
  // Night shift (run/night.js). At 6 PM the shop keeps going into the night: the sky goes
  // dark and incidents happen. You are only safe inside the shop. A monster that gets you
  // to 0 health ends the shift (back to the lobby with the rewards). At 6 AM the night is
  // survived (+nightBonus Cash at the end) and a new day starts.
  //   minutesPerSecond: the night clock runs faster than the day.
  //   gap: s between incidents [min, max]; first: s after dusk for the first (a power cut).
  //   dangerChance: chance an incident is a monster (only while you are outside).
  //   power / lights: run money for fixing the power box / taping the lot cable.
  //   stalker: chases you (speed m/s, hit damage, s between hits, s it hunts at most).
  //   watcher: drains health while you look at it (dps), creeps closer while you don't
  //     (every `step` s, `close` of the distance), hits for `hit` if it reaches you.
  //   collectX2: the SHIFT OVER "COLLECT x2" costs this many run $ per Cash of reward
  //     (the reference sells it for premium currency; here it is run money).
  night: {
    minutesPerSecond: 2.0,
    nightEnd: 6 * 60, // 6:00 AM (minutes after midnight)
    first: 9,
    gap: [26, 45],
    dangerChance: 0.5,
    outsideDanger: { after: 4, chance: 0.4, cooldown: 30 }, // a monster may come for you once you step out
    health: 100,
    regen: 14, // hp/s inside the shop
    power: { reward: 50 },
    lights: { reward: 40 },
    stalker: { speed: 9.2, hit: 34, hitEvery: 1.1, life: 40, spawn: [30, 42] },
    watcher: { dps: 24, step: 2.2, close: 0.32, hit: 45, life: 38, spawn: [26, 36], cone: 0.9 },
    nightBonus: 150, // lobby Cash per night survived
    collectX2: 1.5,
    autoCollect: 25, // s before the SHIFT OVER screen collects by itself
  },
  heartRespawn: 120, // s before a collected heart pickup comes back (hearts found in a run last that run)
  starterPos: { x: 2, z: 38.5 }, // Starter Pack stand in the car park (bought with lobby Cash)
  hearts: [
    { x: -20, z: 38.5 },
    { x: 78, z: 14 },
    { x: -100, z: -29 },
  ],
}
