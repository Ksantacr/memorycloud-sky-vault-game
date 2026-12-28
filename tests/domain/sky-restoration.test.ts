import { expect, it } from 'vitest'
import { SkyRestoration } from '../../src/presentation/scene/SkyRestoration'

it('reveals the restored sky between waves, never during a pick, and resets on replay', () => {
  const sky = new SkyRestoration()
  sky.sync('reveal', 0)
  expect(sky.advance(2)).toBe(0)
  for (const count of [5, 10, 15, 20]) {
    sky.sync('pick', count)
    expect(sky.advance(2)).toBe(count / 5 - 1)
    sky.sync('wave-clear', count)
    expect(sky.advance(0.25)).toBeGreaterThan(count / 5 - 1)
    expect(sky.advance(2)).toBe(count / 5)
  }
  sky.sync('reveal', 0)
  expect(sky.advance(0)).toBe(0)
})
