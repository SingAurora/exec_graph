import { describe, expect, test } from 'bun:test'
import { computeHandCardTarget, SpringValue } from './hand-spring'

describe('hand-spring layout & physics', () => {
  test('keeps a single highlight card centered and upright', () => {
    const pose = computeHandCardTarget(0, 1, -1, 720, true)
    expect(pose.x).toBe(0)
    expect(pose.rot).toBe(0)
    expect(pose.scale).toBe(1)
    expect(pose.opacity).toBe(1)
  })

  test('fans five cards symmetrically and repels neighbors when hovering the center card', () => {
    const restLeft = computeHandCardTarget(0, 5, -1, 720, true)
    const restRight = computeHandCardTarget(4, 5, -1, 720, true)
    expect(restLeft.x).toBe(-restRight.x)
    expect(restLeft.rot).toBe(-restRight.rot)

    const hoveredMid = computeHandCardTarget(2, 5, 2, 720, true)
    const neighborLeft = computeHandCardTarget(1, 5, 2, 720, true)
    const restNeighborLeft = computeHandCardTarget(1, 5, -1, 720, true)
    const neighborRight = computeHandCardTarget(3, 5, 2, 720, true)
    const restNeighborRight = computeHandCardTarget(3, 5, -1, 720, true)

    expect(hoveredMid.rot).toBe(0)
    expect(hoveredMid.y).toBeLessThan(0)
    expect(hoveredMid.scale).toBeCloseTo(1.15, 2)
    expect(neighborLeft.x).toBeLessThan(restNeighborLeft.x)
    expect(neighborRight.x).toBeGreaterThan(restNeighborRight.x)
    expect(neighborLeft.opacity).toBeLessThan(1)
  })

  test('SpringValue converges to target and stops stepping once settled', () => {
    const spring = new SpringValue(0, 280, 23)
    spring.target = 100
    let moving = true
    let frames = 0
    while (moving && frames < 240) {
      moving = spring.step(1 / 60)
      frames += 1
    }
    expect(moving).toBe(false)
    expect(spring.v).toBe(100)
    expect(spring.vel).toBe(0)
  })
})
