// Canvas painters for the lobby's signs, boards and decals. Each returns a canvas
// (or { canvas, draw } when it has to repaint, e.g. once Fredoka loads or a level changes).
import { mulberry32 } from '../textures.js'

export const FONT = (px, w = 700) => `${w} ${px}px Fredoka, "Arial Black", sans-serif`

export function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// Outlined bold text centred on (x, y), shrunk to fit maxW.
export function outlined(ctx, text, x, y, px, { fill = '#fff', stroke = '#13254d', width = px * 0.16, maxW = 1e9, weight = 700 } = {}) {
  let size = px
  ctx.font = FONT(size, weight)
  while (ctx.measureText(text).width > maxW && size > 8) ctx.font = FONT((size -= 2), weight)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (stroke) {
    ctx.lineWidth = width * (size / px)
    ctx.strokeStyle = stroke
    ctx.strokeText(text, x, y)
  }
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
}

// Two-tone checker over a panel (the glossy "Roblox UI" look).
function checker(ctx, x, y, w, h, cell, color) {
  ctx.save()
  ctx.fillStyle = color
  for (let j = 0; j * cell < h; j++) for (let i = (j % 2); i * cell < w; i += 2) ctx.fillRect(x + i * cell, y + j * cell, cell, cell)
  ctx.restore()
}

// A pill sign: rounded gradient body, dark rim, outlined text.
export function paintPill(text, { top = '#7ff05a', bottom = '#2fb52a', rim = '#155c12', w = 512, h = 160, textColor = '#fff', stroke = '#13401a' } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    const r = h / 2 - 6
    roundRect(ctx, 6, 6, w - 12, h - 12, r)
    ctx.fillStyle = rim
    ctx.fill()
    roundRect(ctx, 14, 12, w - 28, h - 30, r - 8)
    const g = ctx.createLinearGradient(0, 12, 0, h - 18)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    ctx.fillStyle = g
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = 0.12
    checker(ctx, 0, 0, w, h, 28, '#ffffff')
    ctx.globalAlpha = 0.25
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 12, w, (h - 30) * 0.35)
    ctx.restore()
    outlined(ctx, text, w / 2, h / 2 - 4, h * 0.46, { fill: textColor, stroke, maxW: w - 60 })
  }
  draw()
  return { canvas: c, draw }
}

// "UPGRADES": a big yellow checkered banner with chunky white lettering.
export function paintBanner(text, { a = '#ffd21f', b = '#ffc400', w = 1024, h = 256, stroke = '#1d2a66' } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = a
    ctx.fillRect(0, 0, w, h)
    checker(ctx, 0, 0, w, h, 32, b)
    ctx.strokeStyle = '#e6a400'
    ctx.lineWidth = 16
    ctx.strokeRect(8, 8, w - 16, h - 16)
    outlined(ctx, text, w / 2, h / 2 + 6, h * 0.62, { stroke, width: h * 0.12, maxW: w - 80 })
  }
  draw()
  return { canvas: c, draw }
}

// Navy board with gold trim ("CLASSES").
export function paintBoard(text, { w = 512, h = 128, bg = '#1f2d6b', trim = '#f3c64a' } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = trim
    ctx.lineWidth = 10
    ctx.strokeRect(5, 5, w - 10, h - 10)
    outlined(ctx, text, w / 2, h / 2 + 3, h * 0.55, { stroke: '#0b1440', maxW: w - 40 })
  }
  draw()
  return { canvas: c, draw }
}

// Vertical stripes (the awning), tiles horizontally.
export function paintStripes(a = '#ff8fb8', b = '#ffffff', n = 2, size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  for (let i = 0; i < n * 2; i++) {
    ctx.fillStyle = i % 2 ? b : a
    ctx.fillRect((i * size) / (n * 2), 0, size / (n * 2) + 1, size)
  }
  // A soft fold shadow at the edge of each stripe.
  const g = ctx.createLinearGradient(0, 0, size, 0)
  g.addColorStop(0, 'rgba(0,0,0,0.06)')
  g.addColorStop(0.5, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.06)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return c
}

// Diagonal yellow/black hazard stripes, tiles both ways.
export function paintHazard(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffcd1c'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = '#1b1b22'
  const w = size / 4
  for (let i = -2; i < 4; i++) {
    ctx.beginPath()
    ctx.moveTo(i * size * 0.5, size)
    ctx.lineTo(i * size * 0.5 + w, size)
    ctx.lineTo(i * size * 0.5 + w + size, 0)
    ctx.lineTo(i * size * 0.5 + size, 0)
    ctx.closePath()
    ctx.fill()
  }
  return c
}

// Asphalt: blue-grey with speckle and faint large slab joints.
export function paintAsphalt(base = [86, 93, 120], size = 512, seed = 77, joints = true) {
  const rand = mulberry32(seed)
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const n = (rand() - 0.5) * 16
    img.data[i * 4] = base[0] + n
    img.data[i * 4 + 1] = base[1] + n
    img.data[i * 4 + 2] = base[2] + n
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  // Soft blotches (old repairs, wear).
  for (let i = 0; i < 26; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 20 + rand() * 70
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const dark = rand() < 0.5
    g.addColorStop(0, dark ? 'rgba(0,0,10,0.07)' : 'rgba(255,255,255,0.05)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  if (joints) {
    ctx.strokeStyle = 'rgba(20,24,40,0.22)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, size - 2, size - 2)
  }
  return c
}

// One chevron arrow (white on transparent), pointing up the texture (+v).
export function paintChevron(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = size * 0.16
  ctx.beginPath()
  ctx.moveTo(size * 0.18, size * 0.68)
  ctx.lineTo(size * 0.5, size * 0.32)
  ctx.lineTo(size * 0.82, size * 0.68)
  ctx.stroke()
  return c
}

// Soft ring: the glow puddle round a pad (white, the material tints it).
export function paintGlowRing(size = 256, inner = 0.62) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  const m = size / 2
  const g = ctx.createRadialGradient(m, m, m * inner * 0.7, m, m, m)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(inner, 'rgba(255,255,255,0.9)')
  g.addColorStop(inner + 0.06, 'rgba(255,255,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return c
}

// Waffle cone texture.
export function paintWaffle(size = 128) {
  const c = makeCanvas(size, size)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#e0a25a'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#b87634'
  ctx.lineWidth = size * 0.07
  for (let i = -1; i <= 2; i++) {
    ctx.beginPath()
    ctx.moveTo(i * size * 0.5, 0)
    ctx.lineTo(i * size * 0.5 + size, size)
    ctx.moveTo(i * size * 0.5 + size, 0)
    ctx.lineTo(i * size * 0.5, size)
    ctx.stroke()
  }
  return c
}

// --- Icons shared by world cards and the HUD (drawn on a canvas at (x, y), size s) ----
export function drawIcon(ctx, kind, x, y, s) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s / 100, s / 100)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const stroke = (w = 8, col = '#1b1f3a') => {
    ctx.lineWidth = w
    ctx.strokeStyle = col
    ctx.stroke()
  }
  if (kind === 'heart') {
    ctx.beginPath()
    ctx.moveTo(0, 32)
    ctx.bezierCurveTo(-60, -8, -38, -52, 0, -22)
    ctx.bezierCurveTo(38, -52, 60, -8, 0, 32)
    ctx.fillStyle = '#ff3047'
    ctx.fill()
    stroke()
    ctx.beginPath()
    ctx.ellipse(-20, -18, 9, 6, -0.6, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.fill()
  } else if (kind === 'up') {
    ctx.beginPath()
    ctx.moveTo(0, -42)
    ctx.lineTo(36, 0)
    ctx.lineTo(14, 0)
    ctx.lineTo(14, 38)
    ctx.lineTo(-14, 38)
    ctx.lineTo(-14, 0)
    ctx.lineTo(-36, 0)
    ctx.closePath()
    ctx.fillStyle = '#5ee34a'
    ctx.fill()
    stroke()
  } else if (kind === 'run') {
    // Lightning bolt (speed).
    ctx.beginPath()
    ctx.moveTo(10, -44)
    ctx.lineTo(-28, 6)
    ctx.lineTo(-2, 6)
    ctx.lineTo(-12, 44)
    ctx.lineTo(28, -8)
    ctx.lineTo(2, -8)
    ctx.closePath()
    ctx.fillStyle = '#ffd83a'
    ctx.fill()
    stroke()
  } else if (kind === 'cash') {
    // A green banknote with a $ coin.
    ctx.rotate(-0.15)
    roundRect(ctx, -44, -26, 88, 52, 8)
    ctx.fillStyle = '#4ed06a'
    ctx.fill()
    stroke()
    ctx.beginPath()
    ctx.arc(0, 0, 15, 0, Math.PI * 2)
    ctx.fillStyle = '#a8f5a0'
    ctx.fill()
    stroke(5)
    ctx.font = FONT(24)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#1b6b2a'
    ctx.fillText('$', 0, 2)
  } else if (kind === 'revive') {
    ctx.beginPath()
    ctx.arc(0, 0, 36, 0, Math.PI * 2)
    ctx.fillStyle = '#3fb8ff'
    ctx.fill()
    stroke()
    ctx.beginPath()
    ctx.moveTo(-8, -22)
    ctx.lineTo(8, -22)
    ctx.lineTo(8, -8)
    ctx.lineTo(22, -8)
    ctx.lineTo(22, 8)
    ctx.lineTo(8, 8)
    ctx.lineTo(8, 22)
    ctx.lineTo(-8, 22)
    ctx.lineTo(-8, 8)
    ctx.lineTo(-22, 8)
    ctx.lineTo(-22, -8)
    ctx.lineTo(-8, -8)
    ctx.closePath()
    ctx.fillStyle = '#fff'
    ctx.fill()
  } else if (kind === 'spin') {
    ctx.beginPath()
    ctx.arc(0, 0, 38, 0, Math.PI * 2)
    ctx.fillStyle = '#ff9f2e'
    ctx.fill()
    stroke()
    const cols = ['#ff5fa8', '#ffd83a', '#36c24a', '#2f7fe8']
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, 30, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2)
      ctx.fillStyle = cols[i]
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(0, 0, 7, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
  } else if (kind === 'cone') {
    ctx.beginPath()
    ctx.moveTo(-24, -4)
    ctx.lineTo(0, 46)
    ctx.lineTo(24, -4)
    ctx.closePath()
    ctx.fillStyle = '#e0a25a'
    ctx.fill()
    stroke(6)
    ctx.beginPath()
    ctx.arc(0, -16, 27, 0, Math.PI * 2)
    ctx.fillStyle = '#ff7fb0'
    ctx.fill()
    stroke(6)
    ctx.beginPath()
    ctx.arc(-9, -26, 7, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.65)'
    ctx.fill()
  }
  ctx.restore()
}

// An upgrade card on the UPGRADES back wall (repainted when the level changes).
export function paintUpgradeCard(u, level, price, maxed) {
  const w = 256
  const h = 384
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    roundRect(ctx, 6, 6, w - 12, h - 12, 26)
    ctx.fillStyle = u.dark
    ctx.fill()
    roundRect(ctx, 16, 16, w - 32, h - 32, 20)
    const g = ctx.createLinearGradient(0, 16, 0, h)
    g.addColorStop(0, u.color)
    g.addColorStop(1, u.dark)
    ctx.fillStyle = g
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = 0.1
    checker(ctx, 0, 0, w, h, 24, '#fff')
    ctx.restore()
    // Title strip.
    roundRect(ctx, 26, 26, w - 52, 50, 14)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fill()
    outlined(ctx, u.name, w / 2, 52, 30, { maxW: w - 70, stroke: '#111' })
    // Level change.
    roundRect(ctx, 40, 90, w - 80, 46, 14)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fill()
    outlined(ctx, maxed ? `${u.value(level)} MAX` : `${u.value(level)} → ${u.value(level + 1)}`, w / 2, 114, 30, { maxW: w - 96, stroke: '#111' })
    // Price.
    roundRect(ctx, 50, 146, w - 100, 42, 21)
    ctx.fillStyle = '#1b2350'
    ctx.fill()
    drawIcon(ctx, 'cash', 82, 167, 34)
    outlined(ctx, maxed ? '—' : price.toLocaleString(), w / 2 + 16, 168, 26, { maxW: w - 150, stroke: null })
    // Big icon in a white disc.
    ctx.beginPath()
    ctx.arc(w / 2, 278, 70, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 8
    ctx.strokeStyle = u.dark
    ctx.stroke()
    drawIcon(ctx, u.icon, w / 2, 278, 96)
  }
  draw()
  return { canvas: c, draw }
}

// "SPIN FOR A CLASS!" strip with little class cards (on the stall's counter).
export function paintClassStrip(classes) {
  const w = 1024
  const h = 256
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffe4ef'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ff8fb8'
    ctx.fillRect(0, 0, w, 64)
    outlined(ctx, 'SPIN FOR A CLASS!', w / 2, 34, 44, { fill: '#ffe95a', stroke: '#7a1240' })
    const n = classes.length
    const cw = (w - 60) / n
    classes.forEach((k, i) => {
      const x = 30 + i * cw + 8
      roundRect(ctx, x, 80, cw - 16, 160, 16)
      ctx.fillStyle = k.color
      ctx.fill()
      ctx.lineWidth = 6
      ctx.strokeStyle = '#2a1a3a'
      ctx.stroke()
      drawIcon(ctx, ['run', 'heart', 'revive', 'cone', 'up'][i % 5], x + (cw - 16) / 2, 140, 64)
      outlined(ctx, k.name, x + (cw - 16) / 2, 212, 26, { maxW: cw - 30, stroke: '#111' })
    })
  }
  draw()
  return { canvas: c, draw }
}

// Leaderboard: title banner, mode tabs and ranked rows.
export function paintLeaderboard(title, rows, { color = '#ff7a2e', fmt = (v) => v } = {}) {
  const w = 512
  const h = 640
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    roundRect(ctx, 0, 0, w, h, 30)
    ctx.fillStyle = '#26315f'
    ctx.fill()
    roundRect(ctx, 14, 14, w - 28, h - 28, 22)
    ctx.fillStyle = '#e9eefc'
    ctx.fill()
    roundRect(ctx, 14, 14, w - 28, 88, 22)
    const g = ctx.createLinearGradient(0, 14, 0, 102)
    g.addColorStop(0, '#ffd24a')
    g.addColorStop(1, color)
    ctx.fillStyle = g
    ctx.fill()
    drawIcon(ctx, 'up', 62, 58, 50)
    outlined(ctx, title, w / 2 + 24, 60, 50, { maxW: w - 140 })
    // Tabs.
    const tabs = ['SOLO', 'DUO', 'TRIO', 'SQUAD']
    tabs.forEach((t, i) => {
      const x = 30 + i * ((w - 60) / 4)
      roundRect(ctx, x + 4, 114, (w - 60) / 4 - 8, 34, 17)
      ctx.fillStyle = i === 0 ? '#36c24a' : '#b9c3e6'
      ctx.fill()
      outlined(ctx, t, x + (w - 60) / 8, 132, 20, { stroke: i === 0 ? '#14501c' : '#5d6a99', width: 5 })
    })
    rows.forEach((r, i) => {
      const y = 166 + i * 44
      ctx.fillStyle = i % 2 ? '#dde4fa' : '#f6f8ff'
      ctx.fillRect(30, y, w - 60, 40)
      const medal = ['#ffcc2e', '#c8d2e6', '#e0914a'][i]
      ctx.beginPath()
      ctx.arc(56, y + 20, 15, 0, Math.PI * 2)
      ctx.fillStyle = medal || '#8a96c4'
      ctx.fill()
      ctx.font = FONT(18)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#1b1f3a'
      ctx.fillText(String(r.rank ?? i + 1), 56, y + 21)
      ctx.textAlign = 'left'
      ctx.font = FONT(22, 600)
      ctx.fillStyle = r.you ? '#1f7d2a' : '#26315f'
      ctx.fillText(r.name, 84, y + 21)
      ctx.textAlign = 'right'
      ctx.font = FONT(22)
      ctx.fillText(fmt(r.value), w - 44, y + 21)
    })
  }
  draw()
  return { canvas: c, draw }
}

// Wheel face: coloured segments with labels, clockwise from the top.
export function paintWheelFace(segments, size = 512) {
  const c = makeCanvas(size, size)
  const draw = () => {
    const ctx = c.getContext('2d')
    const m = size / 2
    const n = segments.length
    const a = (Math.PI * 2) / n
    ctx.clearRect(0, 0, size, size)
    segments.forEach((s, i) => {
      const a0 = -Math.PI / 2 + i * a - a / 2
      ctx.beginPath()
      ctx.moveTo(m, m)
      ctx.arc(m, m, m - 4, a0, a0 + a)
      ctx.closePath()
      ctx.fillStyle = s.color
      ctx.fill()
      ctx.lineWidth = 6
      ctx.strokeStyle = '#fff6e0'
      ctx.stroke()
      ctx.save()
      ctx.translate(m, m)
      ctx.rotate(a0 + a / 2 + Math.PI / 2)
      const icon = s.kind === 'cash' ? 'cash' : s.kind === 'hearts' ? 'heart' : s.kind === 'revives' ? 'revive' : 'spin'
      drawIcon(ctx, icon, 0, -m * 0.72, m * 0.24)
      ctx.rotate(-Math.PI / 2)
      outlined(ctx, s.label, m * 0.42, 0, m * 0.12, { maxW: m * 0.42, stroke: '#2a1a3a' })
      ctx.restore()
    })
  }
  draw()
  return { canvas: c, draw }
}

// Small scenic thumbnails for the chapter cards (UI), as data URLs.
export function chapterThumb(id) {
  const w = 320
  const h = 180
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, id === 1 ? '#3aa0ff' : '#6fb5ff')
  sky.addColorStop(1, '#cdeaff')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  if (id === 1) {
    ctx.fillStyle = '#1aa7e6'
    ctx.fillRect(0, 88, w, 40)
    ctx.fillStyle = '#f4dc9d'
    ctx.beginPath()
    ctx.moveTo(0, 118)
    ctx.quadraticCurveTo(w / 2, 100, w, 124)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.fill()
    // Umbrella + towel.
    ctx.fillStyle = '#ff4f6a'
    ctx.beginPath()
    ctx.arc(90, 108, 38, Math.PI, 0)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(90, 108, 38, Math.PI * 1.33, Math.PI * 1.66)
    ctx.lineTo(90, 108)
    ctx.fill()
    ctx.fillStyle = '#6b4a2b'
    ctx.fillRect(88, 106, 4, 50)
    ctx.fillStyle = '#ff9f2e'
    ctx.fillRect(170, 140, 70, 20)
    drawIcon(ctx, 'cone', 260, 120, 70)
  } else {
    for (let i = 0; i < 6; i++) {
      const bw = 44 + (i % 3) * 10
      const bh = 70 + ((i * 37) % 50)
      ctx.fillStyle = ['#c7586a', '#4f7bd1', '#e8b24a', '#6bbf7a', '#8a6cd1', '#d97a4a'][i]
      ctx.fillRect(i * 56, 130 - bh, bw, bh)
      ctx.fillStyle = 'rgba(255,255,255,0.55)'
      for (let y = 140 - bh; y < 120; y += 18) for (let x = i * 56 + 8; x < i * 56 + bw - 8; x += 14) ctx.fillRect(x, y, 7, 9)
    }
    ctx.fillStyle = '#3d4256'
    ctx.fillRect(0, 130, w, 50)
    ctx.fillStyle = '#ffd21f'
    for (let x = 10; x < w; x += 46) ctx.fillRect(x, 153, 26, 5)
  }
  return c.toDataURL('image/png')
}
