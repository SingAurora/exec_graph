import { useEffect, useRef } from 'react'
import { useAppearanceStore } from '../../features/appearance/model/appearance-store'

type GridDot = {
  ox: number
  oy: number
  x: number
  y: number
  vx: number
  vy: number
  energy: number
  mask: number
}

type Ripple = {
  x: number
  y: number
  r: number
  strength: number
}

type Rgb = [number, number, number]

const SPACING = 24
const INFLUENCE_RADIUS = 152
const MAX_LINK_DISTANCE = 54

function parseCssColor(raw: string, fallback: Rgb): Rgb {
  const value = raw.trim()
  if (value.startsWith('#')) {
    const hex = value.slice(1)
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ]
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ]
    }
  }
  const match = value.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/)
  if (match) {
    return [Number(match[1]), Number(match[2]), Number(match[3])]
  }
  return fallback
}

function readCanvasPalette(isDark: boolean) {
  const styles = getComputedStyle(document.documentElement)
  const dotBase = parseCssColor(styles.getPropertyValue('--muted'), isDark ? [148, 163, 184] : [91, 103, 122])
  const dotAccent = parseCssColor(styles.getPropertyValue('--signal'), isDark ? [96, 165, 250] : [29, 78, 216])
  return {
    dotBase,
    dotAccent,
    dotBaseAlpha: isDark ? 0.28 : 0.3,
    lineAlpha: isDark ? 0.36 : 0.3,
    glowAlpha: isDark ? 0.26 : 0.18,
  }
}

function mixRgba(a: Rgb, b: Rgb, t: number, alpha: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t)
  const g = Math.round(a[1] + (b[1] - a[1]) * t)
  const bl = Math.round(a[2] + (b[2] - a[2]) * t)
  return `rgba(${r},${g},${bl},${alpha.toFixed(3)})`
}

function createDots(width: number, height: number): GridDot[] {
  const dots: GridDot[] = []
  const cols = Math.ceil(width / SPACING) + 1
  const rows = Math.ceil(height / SPACING) + 1
  const offsetX = (width - (cols - 1) * SPACING) / 2
  const offsetY = (height - (rows - 1) * SPACING) / 2
  const cx = width * 0.5
  const cy = height * 0.48
  const rx = Math.max(1, width * 0.52)
  const ry = Math.max(1, height * 0.56)

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const ox = offsetX + col * SPACING
      const oy = offsetY + row * SPACING
      const edgeDist = Math.hypot((ox - cx) / rx, (oy - cy) / ry)
      const mask = Math.max(0, Math.min(1, 1 - (edgeDist - 0.35) / 0.85))
      if (mask <= 0.04) continue
      dots.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0, energy: 0, mask })
    }
  }
  return dots
}

/** 登录注册页交互点阵背景：弹簧流体搅动、局部引文连线与空白处点击波纹；静止时自动停帧。 */
export function AuthBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const theme = useAppearanceStore((state) => state.theme)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let dots: GridDot[] = []
    const ripples: Ripple[] = []
    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false }
    const palette = readCanvasPalette(theme === 'dark')
    let rafId = 0

    const drawFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height)
      let moving = false
      const activeDots: GridDot[] = []

      if (animate) {
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rip = ripples[i]
          rip.r += 7.5
          rip.strength *= 0.94
          if (rip.strength < 0.03 || rip.r > Math.hypot(width, height)) {
            ripples.splice(i, 1)
          } else {
            moving = true
          }
        }
      }

      for (const dot of dots) {
        if (animate) {
          if (pointer.active) {
            const dx = dot.x - pointer.x
            const dy = dot.y - pointer.y
            const dist = Math.hypot(dx, dy)
            if (dist < INFLUENCE_RADIUS && dist > 0.001) {
              const falloff = 1 - dist / INFLUENCE_RADIUS
              const f2 = falloff * falloff
              const nx = dx / dist
              const ny = dy / dist
              const push = f2 * 2.15
              const swirlX = -ny * f2 * 0.72
              const swirlY = nx * f2 * 0.72
              dot.vx += nx * push + swirlX + pointer.vx * f2 * 0.24
              dot.vy += ny * push + swirlY + pointer.vy * f2 * 0.24
              dot.energy = Math.min(1, dot.energy + f2 * 0.36)
            }
          }

          for (const rip of ripples) {
            const dx = dot.x - rip.x
            const dy = dot.y - rip.y
            const dist = Math.hypot(dx, dy)
            const band = Math.abs(dist - rip.r)
            if (band < 34 && dist > 0.001) {
              const wave = (1 - band / 34) * rip.strength
              dot.vx += (dx / dist) * wave * 2.6
              dot.vy += (dy / dist) * wave * 2.6
              dot.energy = Math.min(1, dot.energy + wave * 0.55)
            }
          }

          dot.vx = (dot.vx + (dot.ox - dot.x) * 0.075) * 0.84
          dot.vy = (dot.vy + (dot.oy - dot.y) * 0.075) * 0.84
          dot.x += dot.vx
          dot.y += dot.vy

          const disp = Math.hypot(dot.x - dot.ox, dot.y - dot.oy)
          dot.energy = Math.max(Math.min(1, disp / 18), dot.energy * 0.92)

          if (disp > 0.08 || Math.abs(dot.vx) > 0.04 || Math.abs(dot.vy) > 0.04 || dot.energy > 0.015) {
            moving = true
          } else {
            dot.x = dot.ox
            dot.y = dot.oy
            dot.vx = 0
            dot.vy = 0
            dot.energy = 0
          }
        }

        if (dot.energy > 0.14) activeDots.push(dot)
      }

      if (activeDots.length > 1) {
        ctx.lineWidth = 1
        for (let i = 0; i < activeDots.length; i++) {
          const a = activeDots[i]
          for (let j = i + 1; j < activeDots.length; j++) {
            const b = activeDots[j]
            const dist = Math.hypot(a.x - b.x, a.y - b.y)
            if (dist < MAX_LINK_DISTANCE) {
              const alpha = (1 - dist / MAX_LINK_DISTANCE) * Math.min(a.energy, b.energy) * palette.lineAlpha * Math.min(a.mask, b.mask)
              if (alpha > 0.015) {
                ctx.strokeStyle = mixRgba(palette.dotAccent, palette.dotAccent, 1, alpha)
                ctx.beginPath()
                ctx.moveTo(a.x, a.y)
                ctx.lineTo(b.x, b.y)
                ctx.stroke()
              }
            }
          }
        }
      }

      for (const dot of dots) {
        const energy = dot.energy
        const radius = 1.15 + energy * 1.75
        const alpha = (palette.dotBaseAlpha + energy * 0.65) * dot.mask
        if (energy > 0.35) {
          ctx.fillStyle = mixRgba(palette.dotAccent, palette.dotAccent, 1, energy * palette.glowAlpha * dot.mask)
          ctx.beginPath()
          ctx.arc(dot.x, dot.y, radius * 2.5, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = mixRgba(palette.dotBase, palette.dotAccent, Math.min(1, energy * 1.25), alpha)
        ctx.beginPath()
        ctx.arc(dot.x, dot.y, radius, 0, Math.PI * 2)
        ctx.fill()
      }

      pointer.vx *= 0.78
      pointer.vy *= 0.78
      return moving
    }

    const step = () => {
      rafId = 0
      if (document.hidden) return
      const keepGoing = drawFrame(true)
      if (keepGoing || pointer.active) {
        rafId = requestAnimationFrame(step)
      }
    }

    const wake = () => {
      if (reducedMotion || document.hidden || rafId) return
      rafId = requestAnimationFrame(step)
    }

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      width = rect.width
      height = rect.height
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dots = createDots(width, height)
      drawFrame(false)
    }

    resize()
    if (reducedMotion) {
      window.addEventListener('resize', resize)
      return () => window.removeEventListener('resize', resize)
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const nx = event.clientX - rect.left
      const ny = event.clientY - rect.top
      if (nx < 0 || ny < 0 || nx > rect.width || ny > rect.height) {
        pointer.active = false
        pointer.vx = 0
        pointer.vy = 0
        return
      }
      if (pointer.active) {
        pointer.vx = Math.max(-28, Math.min(28, nx - pointer.x))
        pointer.vy = Math.max(-28, Math.min(28, ny - pointer.y))
      }
      pointer.x = nx
      pointer.y = ny
      pointer.active = true
      wake()
    }

    const onPointerLeave = () => {
      pointer.active = false
      pointer.vx = 0
      pointer.vy = 0
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.auth-card, a, button, input')) return
      const rect = canvas.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return
      ripples.push({ x, y, r: 8, strength: 1 })
      wake()
    }

    const onVisibilityChange = () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      } else if (!document.hidden && (ripples.length > 0 || pointer.active)) {
        wake()
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('blur', onPointerLeave)
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('blur', onPointerLeave)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [theme])

  return (
    <canvas ref={canvasRef} className="auth-backdrop" />
  )
}
