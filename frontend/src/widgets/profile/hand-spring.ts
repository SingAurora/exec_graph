/** 单个物理弹簧数值：支持刚度、阻尼、动量保留与静止检测。 */
export class SpringValue {
  v: number
  target: number
  vel = 0
  readonly stiffness: number
  readonly damping: number

  constructor(initial: number, stiffness = 280, damping = 23) {
    this.v = initial
    this.target = initial
    this.stiffness = stiffness
    this.damping = damping
  }

  /** 推进单帧物理积分；若仍在运动返回 true，进入静止后自动停止驱动。 */
  step(dt: number): boolean {
    const force = (this.target - this.v) * this.stiffness
    const accel = force - this.vel * this.damping
    this.vel += accel * dt
    this.v += this.vel * dt
    const settled = Math.abs(this.target - this.v) < 0.002 && Math.abs(this.vel) < 0.02
    if (settled) {
      this.v = this.target
      this.vel = 0
      return false
    }
    return true
  }

  /** 直接落位到目标值（用于减弱动画或初始静态状态）。 */
  snap(value: number) {
    this.v = value
    this.target = value
    this.vel = 0
  }
}

export interface HandCardPose {
  x: number
  y: number
  rot: number
  scale: number
  opacity: number
}

const DEFAULT_STAGE_WIDTH = 720
const CARD_WIDTH = 214

/** 计算方案一（经典扇形手牌 + 抽牌避让）单张卡牌的目标姿态。 */
export function computeHandCardTarget(
  index: number,
  count: number,
  hoveredIndex: number,
  stageWidth = DEFAULT_STAGE_WIDTH,
  dealt = true,
): HandCardPose {
  const safeCount = Math.max(1, count)
  const mid = (safeCount - 1) / 2
  const offset = index - mid

  if (!dealt) {
    return {
      x: 0,
      y: 72,
      rot: -12 + index * 3,
      scale: 0.74,
      opacity: 0,
    }
  }

  const idealStepX = safeCount <= 2 ? 160 : safeCount === 3 ? 134 : safeCount === 4 ? 114 : 100
  const maxUsableSpread = Math.max(140, stageWidth - CARD_WIDTH - 56)
  const stepX = safeCount > 1 ? Math.min(idealStepX, maxUsableSpread / (safeCount - 1)) : 0
  const stepRot = safeCount === 1 ? 0 : safeCount === 2 ? 4.5 : safeCount === 3 ? 6.4 : 5.2

  let x = offset * stepX
  let y = Math.abs(offset) * Math.abs(offset) * (safeCount > 2 ? 5.5 : 2) + 10
  let rot = offset * stepRot
  let scale = 1
  let opacity = 1

  if (hoveredIndex !== -1) {
    if (index === hoveredIndex) {
      y = -32
      rot = 0
      scale = 1.15
    } else {
      const dir = index < hoveredIndex ? -1 : 1
      const dist = Math.abs(index - hoveredIndex)
      const repelScale = Math.min(1, Math.max(0.55, stageWidth / DEFAULT_STAGE_WIDTH))
      x += dir * (dist === 1 ? 52 : 30) * repelScale
      y += 8
      rot += dir * 2.4
      scale = 0.96
      opacity = 0.78
    }
  }

  return { x, y, rot, scale, opacity }
}
