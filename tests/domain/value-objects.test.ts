import { describe, expect, it } from 'vitest'
import { CountdownClock } from '../../src/domain/value-objects/CountdownClock'
import { ARENA_RADIUS, CratePosition } from '../../src/domain/value-objects/CratePosition'
import { Lives } from '../../src/domain/value-objects/Lives'
import { PlayerInitials } from '../../src/domain/value-objects/PlayerInitials'
import { ScanCharge } from '../../src/domain/value-objects/ScanCharge'

describe('Lives', () => {
  it('starts at 2, caps at 3, guards Overclock at 2+, and depletes at 0', () => {
    const initial = Lives.initial()
    expect(initial.value).toBe(2)
    expect(initial.max).toBe(3)
    expect(initial.canOverclock()).toBe(true)
    expect(initial.isDepleted()).toBe(false)

    const healed = initial.gainOne()
    expect(healed.value).toBe(3)
    expect(healed.gainOne().value).toBe(3)

    const wounded = initial.loseOne()
    expect(wounded.value).toBe(1)
    expect(wounded.canOverclock()).toBe(false)
    expect(wounded.isDepleted()).toBe(false)

    const empty = wounded.loseOne()
    expect(empty.value).toBe(0)
    expect(empty.isDepleted()).toBe(true)
    expect(empty.loseOne().value).toBe(0)
  })
})

describe('CountdownClock', () => {
  it('applies immediate bonus, carries cushion to next round, and expires cleanly', () => {
    const base = CountdownClock.forRound(7000, 0)
    expect(base.remainingMs).toBe(7000)
    expect(base.cushionMs).toBe(0)

    const ticked = base.tick(2500)
    expect(ticked.remainingMs).toBe(4500)

    const boosted = ticked.addImmediateAndCushion(3000, 2000)
    expect(boosted.remainingMs).toBe(7500)
    expect(boosted.durationMs).toBe(7500)
    expect(boosted.cushionMs).toBe(2000)

    const drained = boosted.consumeCushion()
    expect(drained.cushionMs).toBe(2000)
    expect(drained.clock.cushionMs).toBe(0)

    const nextRound = CountdownClock.forRound(6000, drained.cushionMs)
    expect(nextRound.remainingMs).toBe(8000)
    expect(nextRound.durationMs).toBe(8000)

    const expired = nextRound.tick(9000)
    expect(expired.remainingMs).toBe(0)
    expect(expired.isExpired()).toBe(true)
  })
})

describe('ScanCharge', () => {
  it('rolls over every 3 coins, caps at 2 charges, and guards consume', () => {
    let charge = ScanCharge.initial()
    expect(charge.charges).toBe(0)
    expect(charge.isReady()).toBe(false)
    expect(charge.consume().charges).toBe(0)

    charge = charge.addCoin().charge
    charge = charge.addCoin().charge
    expect(charge.charges).toBe(0)
    expect(charge.coinProgress).toBe(2)

    const firstUnlock = charge.addCoin()
    expect(firstUnlock.unlockedCharge).toBe(true)
    expect(firstUnlock.charge.charges).toBe(1)
    expect(firstUnlock.charge.coinProgress).toBe(0)

    let capped = firstUnlock.charge
    capped = capped.addCoin().charge
    capped = capped.addCoin().charge
    const secondUnlock = capped.addCoin()
    expect(secondUnlock.unlockedCharge).toBe(true)
    expect(secondUnlock.charge.charges).toBe(2)

    const overflow = secondUnlock.charge.addCoin()
    expect(overflow.unlockedCharge).toBe(false)
    expect(overflow.charge.charges).toBe(2)
    expect(overflow.charge.coinProgress).toBe(0)

    const consumed = overflow.charge.consume()
    expect(consumed.charges).toBe(1)
  })
})

describe('PlayerInitials & CratePosition', () => {
  it('sanitizes initials and clamps arena radius', () => {
    expect(PlayerInitials.from('  a!b@cd ').value).toBe('ABC')
    expect(PlayerInitials.from('***').value).toBe('C9X')

    const clamped = CratePosition.of(10, 0)
    expect(clamped.radius()).toBeCloseTo(ARENA_RADIUS, 5)
  })
})
