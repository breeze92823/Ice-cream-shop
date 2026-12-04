// Canvas painters for the Vault Freezer town: wall sidings, the freezer's metal panels,
// ice, the vault counter, shop signs, the parking sign and helper pad decals. Like the
// lobby's painters, each returns a canvas, or { canvas, draw } when it repaints (web font
// loaded, a value changed).
import { mulberry32 } from '../textures.js'
import { FONT, makeCanvas, outlined, roundRect } from '../lobby/paint.js'

// Horizontal clapboard siding (the shop's teal planks): per-board shade, a darker
// shadow under each board's lip and a faint grain.
export function paintSiding(base = '#4fb3b8', boards = 8, size = 256, seed = 11) {
  const rand = mulberry32(seed)
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const bh = size / boards
  for (let i = 0; i < boards; i++) {
    const y = i * bh
    ctx.fillStyle = base
    ctx.fillRect(0, y, size, bh)
    ctx.fillStyle = `rgba(${rand() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + rand() * 0.06})`
    ctx.fillRect(0, y, size, bh)
    const g = ctx.createLinearGradient(0, y, 0, y + bh)
    g.addColorStop(0, 'rgba(255,255,255,0.16)')
    g.addColorStop(0.75, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.28)')
    ctx.fillStyle = g
    ctx.fillRect(0, y, size, bh)
    // Grain streaks.
    ctx.strokeStyle = 'rgba(0,0,0,0.05)'
    ctx.lineWidth = 1
    for (let k = 0; k < 5; k++) {
      const gy = y + 3 + rand() * (bh - 6)
      ctx.beginPath()
      ctx.moveTo(0, gy)
      ctx.bezierCurveTo(size * 0.3, gy + rand() * 3, size * 0.6, gy - rand() * 3, size, gy)
      ctx.stroke()
    }
    // Board joints, staggered.
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    const jx = Math.floor(rand() * size)
    ctx.fillRect(jx, y, 2, bh)
  }
  return c
}

// Insulated metal panels (the freezer walls): vertical seams and a soft frosting.
export function paintPanels(base = '#7da9d8', cols = 4, size = 256, seed = 21) {
  const rand = mulberry32(seed)
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)
  const w = size / cols
  for (let i = 0; i < cols; i++) {
    const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0)
    g.addColorStop(0, 'rgba(255,255,255,0.10)')
    g.addColorStop(0.5, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(0,0,30,0.08)')
    ctx.fillStyle = g
    ctx.fillRect(i * w, 0, w, size)
    ctx.fillStyle = 'rgba(20,40,90,0.35)'
    ctx.fillRect(i * w, 0, 3, size)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fillRect(i * w + 3, 0, 2, size)
  }
  // Frost speckle toward the bottom.
  for (let i = 0; i < 900; i++) {
    const y = size * Math.pow(rand(), 0.5)
    ctx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.12})`
    ctx.fillRect(rand() * size, y, 2, 2)
  }
  return c
}

// Ice: pale blue with bright facet streaks and cloudy cores (cubes in the pile).
export function paintIce(size = 128, seed = 31) {
  const rand = mulberry32(seed)
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, size, size)
  g.addColorStop(0, '#d9f3ff')
  g.addColorStop(0.5, '#9fd6f5')
  g.addColorStop(1, '#bfe6fb')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 14; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 8 + rand() * 26
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r)
    rg.addColorStop(0, 'rgba(255,255,255,0.45)')
    rg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = rg
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  for (let i = 0; i < 10; i++) {
    ctx.lineWidth = 1 + rand() * 2
    ctx.beginPath()
    const x = rand() * size
    const y = rand() * size
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rand() - 0.5) * 60, y + (rand() - 0.5) * 60)
    ctx.stroke()
  }
  // Bright rim so each face reads as a cube.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 5
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5)
  return c
}

// The blue/white checkered banner over the freezer door ("VAULT FREEZER").
export function paintCheckBanner(text, { a = '#3d8de8', b = '#5aa7f5', w = 1024, h = 160, stroke = '#123f8a' } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = a
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = b
    const cell = 20
    for (let j = 0; j * cell < h; j++) for (let i = j % 2; i * cell < w; i += 2) ctx.fillRect(i * cell, j * cell, cell, cell)
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(0, 0, w, h * 0.4)
    outlined(ctx, text, w / 2, h / 2 + 4, h * 0.66, { fill: '#e8f4ff', stroke, width: h * 0.1, maxW: w - 50 })
  }
  draw()
  return { canvas: c, draw }
}

// "2,081 / ICE CUBES LEFT" on the silo, with an ice cube on the left. Repainted on change.
export function paintStockPanel(w = 512, h = 192) {
  const c = makeCanvas(w, h)
  let value = 0
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    roundRect(ctx, 6, 6, w - 12, h - 12, 26)
    ctx.fillStyle = '#1d4c8f'
    ctx.fill()
    roundRect(ctx, 14, 14, w - 28, h - 28, 20)
    const g = ctx.createLinearGradient(0, 14, 0, h - 14)
    g.addColorStop(0, '#8fd0ff')
    g.addColorStop(1, '#3d8de8')
    ctx.fillStyle = g
    ctx.fill()
    // Cube icon.
    ctx.save()
    ctx.translate(90, h / 2)
    ctx.rotate(-0.12)
    roundRect(ctx, -48, -48, 96, 96, 18)
    ctx.fillStyle = '#e6f7ff'
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#7fc2ec'
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(-30, -34, 26, 10)
    ctx.restore()
    outlined(ctx, value.toLocaleString('en-US'), w * 0.62, h * 0.42, h * 0.42, { stroke: '#12305e', maxW: w * 0.62 })
    outlined(ctx, 'ICE CUBES LEFT', w * 0.62, h * 0.76, h * 0.17, { stroke: '#12305e', maxW: w * 0.62 })
  }
  draw()
  return {
    canvas: c,
    draw,
    set(v) {
      value = v
      draw()
    },
  }
}

// A shop sign board: coloured board, trim and outlined lettering.
export function paintShopSign(text, { bg = '#e3262e', trim = '#ffffff', ink = '#ffffff', stroke = '#3a0a10', w = 768, h = 160 } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, 0, w, h * 0.45)
    ctx.strokeStyle = trim
    ctx.lineWidth = 10
    ctx.strokeRect(9, 9, w - 18, h - 18)
    outlined(ctx, text, w / 2, h / 2 + 4, h * 0.5, { fill: ink, stroke, width: h * 0.08, maxW: w - 60 })
  }
  draw()
  return { canvas: c, draw }
}

// Small notice (door signs: STAFF ONLY, CLOSED, ICE DROP).
export function paintNotice(text, { bg = '#ffffff', ink = '#1b1f3a', w = 256, h = 96, border = '#1b1f3a' } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = border
    ctx.lineWidth = 6
    ctx.strokeRect(3, 3, w - 6, h - 6)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const lines = text.split('\n')
    let px = Math.floor((h * 0.62) / lines.length)
    ctx.font = FONT(px)
    while (Math.max(...lines.map((l) => ctx.measureText(l).width)) > w - 24 && px > 8) ctx.font = FONT((px -= 2))
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.1 + 2))
  }
  draw()
  return { canvas: c, draw }
}

// Blue parking sign with a white P.
export function paintParking(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  roundRect(ctx, 8, 8, size - 16, size - 16, 14)
  ctx.fillStyle = '#2f6fe8'
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = FONT(size * 0.72)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('P', size / 2, size / 2 + size * 0.04)
  return c
}

// A round helper pad decal: coloured disc, white ring and a cartoon face of the helper.
export function paintPadDecal(kind, { ring = '#ffffff', disc = '#ff5b6e', size = 256 } = {}) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const m = size / 2
  ctx.beginPath()
  ctx.arc(m, m, m - 4, 0, Math.PI * 2)
  ctx.fillStyle = ring
  ctx.fill()
  ctx.beginPath()
  ctx.arc(m, m, m - 22, 0, Math.PI * 2)
  ctx.fillStyle = disc
  ctx.fill()
  ctx.beginPath()
  ctx.arc(m, m, m - 40, 0, Math.PI * 2)
  ctx.lineWidth = 6
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.stroke()
  drawFace(ctx, kind, m, m, size * 0.48)
  return c
}

// Penguin / polar bear / open hand faces, centred at (x, y), about s wide.
export function drawFace(ctx, kind, x, y, s) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s / 100, s / 100)
  ctx.lineJoin = 'round'
  const ink = '#1b1f3a'
  const eye = (ex, ey) => {
    ctx.beginPath()
    ctx.arc(ex, ey, 6, 0, Math.PI * 2)
    ctx.fillStyle = ink
    ctx.fill()
    ctx.beginPath()
    ctx.arc(ex + 2, ey - 2, 2, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
  }
  if (kind === 'penguin') {
    ctx.beginPath()
    ctx.ellipse(0, 4, 46, 44, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#25283a'
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(0, 14, 34, 30, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    eye(-14, 4)
    eye(14, 4)
    ctx.beginPath()
    ctx.moveTo(-10, 16)
    ctx.lineTo(10, 16)
    ctx.lineTo(0, 28)
    ctx.closePath()
    ctx.fillStyle = '#ffb321'
    ctx.fill()
    for (const sx of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(sx * 24, 20, 7, 4, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,120,150,0.6)'
      ctx.fill()
    }
  } else if (kind === 'bear') {
    for (const sx of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(sx * 34, -30, 16, 0, Math.PI * 2)
      ctx.fillStyle = '#f2f6ff'
      ctx.fill()
      ctx.lineWidth = 5
      ctx.strokeStyle = '#c9d6ec'
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.ellipse(0, 4, 46, 42, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#f2f6ff'
    ctx.fill()
    ctx.lineWidth = 5
    ctx.strokeStyle = '#c9d6ec'
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(0, 18, 18, 13, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    eye(-16, 0)
    eye(16, 0)
    ctx.beginPath()
    ctx.ellipse(0, 12, 7, 5, 0, 0, Math.PI * 2)
    ctx.fillStyle = ink
    ctx.fill()
    for (const sx of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(sx * 28, 18, 7, 4, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,120,150,0.6)'
      ctx.fill()
    }
  } else if (kind === 'blender') {
    // A blender: grey base with a red button, a glass jar of cream, a striped lid.
    ctx.lineWidth = 6
    ctx.strokeStyle = ink
    ctx.fillStyle = '#c9ccd3'
    ctx.beginPath()
    ctx.roundRect(-34, 18, 68, 30, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#e3262e'
    ctx.beginPath()
    ctx.arc(-14, 33, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#dff3ff'
    ctx.beginPath()
    ctx.moveTo(-26, 18)
    ctx.lineTo(-30, -30)
    ctx.lineTo(30, -30)
    ctx.lineTo(26, 18)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#f6ecd6'
    ctx.fillRect(-25, -6, 50, 22)
    ctx.fillStyle = '#22242c'
    ctx.fillRect(-32, -42, 64, 12)
    ctx.fillStyle = '#f2f2f2'
    ctx.fillRect(-32, -38, 64, 4)
  } else if (kind === 'tub') {
    // A tub of ice cream: white tub, pink band, a dome of cream.
    ctx.lineWidth = 6
    ctx.strokeStyle = ink
    ctx.fillStyle = '#f6ecd6'
    ctx.beginPath()
    ctx.ellipse(0, -8, 36, 24, 0, Math.PI, 0)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(-40, -8)
    ctx.lineTo(-32, 40)
    ctx.lineTo(32, 40)
    ctx.lineTo(40, -8)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ff7fb0'
    ctx.fillRect(-36, 8, 72, 14)
  } else if (kind === 'scooper' || kind === 'cone') {
    // A waffle cone with a pink scoop (the scooper adds a yellow arm).
    if (kind === 'scooper') {
      ctx.strokeStyle = '#e0a800'
      ctx.lineWidth = 10
      ctx.beginPath()
      ctx.moveTo(-42, 44)
      ctx.lineTo(-42, -20)
      ctx.lineTo(-8, -38)
      ctx.stroke()
    }
    ctx.lineWidth = 6
    ctx.strokeStyle = ink
    ctx.fillStyle = '#e0a050'
    ctx.beginPath()
    ctx.moveTo(-22, -2)
    ctx.lineTo(0, 48)
    ctx.lineTo(22, -2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = 'rgba(120,60,20,0.6)'
    ctx.lineWidth = 3
    for (const d of [-10, 2, 14]) {
      ctx.beginPath()
      ctx.moveTo(-22 + (d + 10) * 0.6, -2 + (d + 10))
      ctx.lineTo(16 - (d + 10) * 0.3, -2)
      ctx.stroke()
    }
    ctx.lineWidth = 6
    ctx.strokeStyle = ink
    ctx.fillStyle = '#ff9fc0'
    ctx.beginPath()
    ctx.arc(0, -16, 22, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.beginPath()
    ctx.arc(-8, -24, 6, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'belt') {
    // A conveyor belt in perspective with a yellow chevron and an ice cube riding it.
    ctx.rotate(-0.12)
    ctx.lineWidth = 6
    ctx.strokeStyle = ink
    ctx.fillStyle = '#c7d0de'
    ctx.beginPath()
    ctx.roundRect(-50, 4, 100, 30, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#232637'
    ctx.beginPath()
    ctx.roundRect(-42, 9, 84, 16, 6)
    ctx.fill()
    ctx.strokeStyle = '#ffd21f'
    ctx.lineWidth = 6
    for (const x of [-18, 14]) {
      ctx.beginPath()
      ctx.moveTo(x + 7, 11)
      ctx.lineTo(x - 3, 17)
      ctx.lineTo(x + 7, 23)
      ctx.stroke()
    }
    ctx.fillStyle = '#33405c'
    ctx.fillRect(-36, 34, 9, 16)
    ctx.fillRect(27, 34, 9, 16)
    ctx.lineWidth = 5
    ctx.strokeStyle = '#3f8fd0'
    ctx.fillStyle = '#cdeeff'
    ctx.beginPath()
    ctx.roundRect(-16, -34, 34, 34, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.fillRect(-10, -28, 10, 5)
  } else if (kind === 'hand') {
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = ink
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.roundRect(-30, -6, 60, 52, 18)
    ctx.fill()
    ctx.stroke()
    const fingers = [[-26, -40], [-10, -50], [6, -50], [22, -42]]
    for (const [fx, fy] of fingers) {
      ctx.beginPath()
      ctx.roundRect(fx - 7, fy, 14, 52, 7)
      ctx.fill()
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.roundRect(-52, 0, 30, 14, 7)
    ctx.fill()
    ctx.stroke()
    ctx.fillRect(-24, -2, 48, 24) // hides the finger joins
  }
  ctx.restore()
}
