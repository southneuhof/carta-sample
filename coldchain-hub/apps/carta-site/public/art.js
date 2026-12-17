function createArtwork(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const colors = {
    ground: [82, 47, 76],
    paper: [245, 213, 210],
    wash: [255, 181, 154],
    edge: [241, 153, 165],
    light: [255, 220, 202],
  }
  let width, height, unit
  let base, light, painter, pixels, distance, along
  const fade = Float32Array.from({ length: 1024 }, (_, i) => Math.exp(-((i / 512) ** 2.4)))

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    unit = Math.min(width, height)
    const scale = Math.min(devicePixelRatio, 2, 2400 / Math.max(width, height))
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    ctx.scale(scale, scale)

    const density = Math.sqrt(98000 / (width * height))
    base = document.createElement('canvas')
    base.width = Math.ceil(width * density)
    base.height = Math.ceil(height * density)
    light = base.cloneNode()
    painter = light.getContext('2d')
    pixels = painter.createImageData(base.width, base.height)
    distance = new Float32Array(base.width * base.height)
    along = new Float32Array(distance.length)
  }

  function contour(x, y, side = 1) {
    const path = new Path2D()
    path.moveTo(x, y)
    const segments = []
    let length = 0
    function sample(toX, toY) {
      const dx = toX - x,
        dy = toY - y
      const size = Math.hypot(dx, dy)
      if (!size) return
      segments.push({ x, y, dx: dx / size, dy: dy / size, size, start: length })
      length += size
      x = toX
      y = toY
    }
    function bend(a, b, c, d, e, f) {
      path.bezierCurveTo(a, b, c, d, e, f)
      const x0 = x,
        y0 = y
      for (let i = 1; i <= 16; i++) {
        const t = i / 16,
          u = 1 - t
        const p = u ** 3,
          q = 3 * t * u * u,
          r = 3 * t * t * u,
          s = t ** 3
        sample(p * x0 + q * a + r * c + s * e, p * y0 + q * b + r * d + s * f)
      }
    }
    function finish(reverse = false) {
      path.closePath()
      return { path, side, segments, length, reverse }
    }
    return { path, bend, finish }
  }

  function arch(lean) {
    const w = width, h = height
    const crest = w * (0.27 + 0.46 * lean)
    const top = h * ((h < 620 ? 0.19 : 0.148) - 0.025 * Math.sin(Math.PI * lean))
    const depth = h * (w <= h ? 0.22 : 0.37)
    const left = top + depth * (1.22 - 0.5 * lean)
    const right = top + depth * (0.72 + 0.5 * lean)
    const edge = contour(-0.04 * w, left)
    edge.bend(0.045 * w, top + depth * 0.22, crest * 0.43, top, crest, top)
    edge.bend(crest + (w - crest) * 0.57, top, 0.955 * w, top + depth * 0.22, 1.04 * w, right)
    edge.path.lineTo(1.04 * w, h)
    edge.path.lineTo(-0.04 * w, h)
    return [edge.finish()]
  }

  function halfDiscs(t) {
    const w = width,
      h = height
    const narrow = w <= h
    const radius = Math.min(w * (narrow ? 0.135 : 0.157), h * (narrow ? 0.095 : 0.24))
    const stretch = narrow ? Math.min(w * 0.26, h * 0.123) : h * 0.335
    const k = 0.55228475
    function disc(right, amount) {
      const x = right ? w : 0
      const y = h * (narrow ? (right ? 0.756 : 0.244) : 0.5)
      const a = (right ? -1 : 1) * radius * (1 - 0.32 * amount)
      const b = radius + (stretch - radius) * amount
      const edge = contour(x, y - b, right ? 1 : -1)
      edge.bend(x + k * a, y - b, x + a, y - k * b, x + a, y)
      edge.bend(x + a, y + k * b, x + k * a, y + b, x, y + b)
      return edge.finish(right)
    }
    return [disc(false, t), disc(true, 1 - t)]
  }

  function folds(t) {
    const portrait = width <= height
    const stagger = 0.26 * Math.sin(Math.PI * t)
    function corner(opposite, reach, span) {
      const point = (x, y) => [
        (opposite ? 1 - x : x) * width,
        (opposite ? 1 - y : y) * height,
      ]
      const bow = opposite ? 1 - t : t
      const lead = bow + stagger
      const trail = bow - stagger
      const edge = contour(...point(-0.04, reach), -1)
      if (portrait && !opposite) {
        edge.bend(
          ...point(0.11 + 0.09 * lead, 0.16 + 0.06 * lead),
          ...point(0.32 + 0.06 * trail, 0.13 + 0.02 * trail),
          ...point(span, -0.04),
        )
      } else {
        edge.bend(
          ...point(span * (0.21 + 0.09 * lead), reach * (0.22 + 0.7 * lead)),
          ...point(span * (0.35 + 0.38 * trail), reach * (0.22 + 0.07 * trail)),
          ...point(span, -0.04),
        )
      }
      edge.path.lineTo(...point(-0.04, -0.04))
      return edge.finish(opposite)
    }
    if (portrait) {
      return [corner(false, 0.38 - 0.19 * t, 0.64 - 0.11 * t), corner(true, 0.265 - 0.04 * t, 0.48 + 0.1 * t)]
    }
    const reach = 0.68 - 0.27 * t
    const span = 0.5 + 0.15 * t
    const lowerReach = height < 500 ? reach * 0.8 : reach
    return [corner(false, reach, span), corner(true, lowerReach, span)]
  }

  function sweep(lift) {
    const w = width,
      h = height
    const compact = w <= h || h < 560 || w < 850
    const baseY = h * (0.81 + 0.02 * lift)
    const tipY = h * (compact ? 0.72 - 0.14 * lift : 0.57 - 0.38 * lift)
    const edge = contour(-0.04 * w, h * (0.74 + 0.085 * lift), -1)
    edge.bend(w * 0.18, baseY, w * 0.31, baseY, w * 0.48, baseY)
    edge.bend(w * (0.92 - 0.23 * lift), baseY, w * 0.91, tipY + h * 0.14, w * 1.04, tipY)
    edge.path.lineTo(1.04 * w, 1.04 * h)
    edge.path.lineTo(-0.04 * w, 1.04 * h)
    return [edge.finish(true)]
  }

  function mapEdges(edges) {
    const w = base.width,
      h = base.height
    const step = 4
    const cols = Math.ceil(w / step) + 1,
      rows = Math.ceil(h / step) + 1
    const distances = new Float32Array(cols * rows)
    const positions = new Float32Array(cols * rows)
    for (let row = 0; row < rows; row++) {
      const py = ((row * step + 0.5) * height) / h
      for (let col = 0; col < cols; col++) {
        const px = ((col * step + 0.5) * width) / w
        const k = row * cols + col
        let nearest = Infinity,
          sign = 1
        for (const edge of edges) {
          for (const s of edge.segments) {
            const x = px - s.x,
              y = py - s.y
            const u = Math.max(0, Math.min(s.size, x * s.dx + y * s.dy))
            const d2 = (x - u * s.dx) ** 2 + (y - u * s.dy) ** 2
            if (d2 >= nearest) continue
            nearest = d2
            sign = Math.sign(s.dx * y - s.dy * x) * edge.side
            const fraction = (s.start + u) / edge.length
            positions[k] = edge.reverse ? 1 - fraction : fraction
          }
        }
        distances[k] = (sign * Math.sqrt(nearest)) / unit
      }
    }
    function interpolate(grid, k, x, y) {
      const a = grid[k] * (1 - x) + grid[k + 1] * x
      const b = grid[k + cols] * (1 - x) + grid[k + cols + 1] * x
      return a * (1 - y) + b * y
    }
    for (let row = 0; row < h; row++) {
      const start = Math.floor(row / step) * cols
      const y = (row % step) / step
      for (let col = 0; col < w; col++) {
        const k = start + Math.floor(col / step)
        const x = (col % step) / step
        const i = row * w + col
        distance[i] = interpolate(distances, k, x, y)
        along[i] = interpolate(positions, k, x, y)
      }
    }
  }

  const steps = 512
  const strength = new Float32Array(steps)
  const tintScale = new Float32Array(steps)
  function colorSurface({ paper, wash, edge }, progress, [dx, dy]) {
    const { width: w, height: h } = base
    const surface = pixels.data
    const travel = 0.12 + 0.74 * progress
    for (let k = 0; k < steps; k++) {
      const angle = 2 * Math.PI * (k / steps - travel)
      strength[k] = 0.63 + 0.3 * Math.cos(angle) + 0.06 * Math.sin(2 * angle + 3 * progress)
      tintScale[k] = 512 / (0.19 + 0.105 * Math.cos(angle + 2.1 * progress - 0.6))
    }
    for (let y = 0; y < h; y++) {
      const row = 0.5 + dy * (y / h - 0.5)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const d = Math.abs(distance[i])
        const u = row + dx * (x / w - 0.5)
        const k = Math.floor((u - Math.floor(u)) * steps)
        const mix = strength[k] * fade[Math.min(1023, Math.floor(d * 512 / 0.43))]
        const tint = fade[Math.min(1023, Math.floor(d * tintScale[k]))]
        for (let ch = 0; ch < 3; ch++) {
          const color = wash[ch] + (edge[ch] - wash[ch]) * tint
          surface[i * 4 + ch] = paper[ch] + (color - paper[ch]) * mix
        }
        surface[i * 4 + 3] = 255
      }
    }
    base.getContext('2d').putImageData(pixels, 0, 0)
  }

  const scenes = [
    { shape: arch, axis: [1, -0.16], spread: 0.46, inset: 0.12, inverted: true },
    { shape: halfDiscs, axis: [0.55, 0.88], portraitAxis: [0, 1], spread: 0.46, inset: 0 },
    { shape: folds, axis: [0.92, -0.35], spread: 0.39, inset: 0.22, inverted: true },
    { shape: sweep, axis: [0.91, -0.28], spread: 0.4, inset: 0.09 },
  ]

  function draw(progress, shot) {
    const { shape, spread, inset, inverted, axis, portraitAxis = axis } = scenes[shot]
    const shapes = shape(progress)
    const ground = new Path2D()
    if (inverted) ground.rect(-width, -height, 3 * width, 3 * height)
    for (const edge of shapes) ground.addPath(edge.path)
    mapEdges(shapes)
    colorSurface(colors, progress, width <= height ? portraitAxis : axis)
    const center = inset + progress * (1 - 2 * inset)
    const halfLength = spread * 0.33
    const taper = spread * 1.04
    const data = pixels.data
    const resolution = Math.min(base.width, base.height)
    for (let i = 0; i < along.length; i++) {
      const k = i * 4
      const d = distance[i]
      data[k + 3] = 0
      if (d < -0.04 || d > 0.2) continue
      const offset = Math.abs(along[i] - center) - halfLength
      if (offset >= taper) continue
      const t = 1 - Math.max(0, offset) / taper
      const band = t * t * (3 - 2 * t)
      const luminance = band * Math.max(0, 1 - (d / 0.2) ** 2) ** 3
      const blur = 0.024 * band
      const lifted = d + 0.009 * band
      const u = Math.max(0, Math.min(1, 0.5 + lifted / (2 * blur)))
      const coverage = u * u * (3 - 2 * u)
      if (coverage === 0 && d < -0.012) continue
      for (let ch = 0; ch < 3; ch++) {
        const baseColor = data[k + ch]
        const color = baseColor + (colors.light[ch] - baseColor) * luminance
        data[k + ch] = colors.ground[ch] + (color - colors.ground[ch]) * coverage
      }
      const opacity = Math.min(1, blur * resolution / 2)
      data[k + 3] = 255 * opacity * opacity * (3 - 2 * opacity)
    }
    painter.putImageData(pixels, 0, 0)
    ctx.drawImage(base, 0, 0, width, height)
    ctx.fillStyle = 'rgb(' + colors.ground.join(',') + ')'
    ctx.fill(ground, 'evenodd')
    ctx.drawImage(light, 0, 0, width, height)
  }

  return { draw, resize }
}
