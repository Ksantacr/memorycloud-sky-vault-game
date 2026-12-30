import { expect, it } from 'vitest'
import { SkyRestoration } from '../../src/presentation/scene/SkyRestoration'

it('reveals milestones 5/10/15 on wave-clear, holds 20 until victory, never advances on pick, and resets on replay', () => {
  const sky = new SkyRestoration()
  sky.sync('title', 0)
  expect(sky.advance(2)).toBe(3)

  sky.sync('reveal', 0)
  expect(sky.advance(2)).toBe(0)

  for (const count of [5, 10, 15]) {
    sky.sync('pick', count)
    expect(sky.advance(2)).toBe(count / 5 - 1)
    sky.sync('wave-clear', count)
    expect(sky.advance(0.25)).toBeGreaterThan(count / 5 - 1)
    expect(sky.advance(2)).toBe(count / 5)
  }

  sky.sync('pick', 20)
  expect(sky.advance(2)).toBe(3)
  sky.sync('wave-clear', 20)
  expect(sky.advance(2)).toBe(3)

  sky.sync('victory', 20)
  const midVictory = sky.advance(0.55)
  expect(midVictory).toBeGreaterThan(3)
  expect(midVictory).toBeLessThan(4)
  const lateVictory = sky.advance(0.55)
  expect(lateVictory).toBeGreaterThan(midVictory)
  expect(lateVictory).toBeLessThan(4)
  expect(sky.advance(1.0)).toBe(4)

  sky.sync('reveal', 0)
  expect(sky.advance(0)).toBe(0)
})
