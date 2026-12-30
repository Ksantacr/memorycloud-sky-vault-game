import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FINALE_COUNTDOWN_DURATION_MS,
  FINALE_COUNTDOWN_SECONDS,
  FINALE_REDUCED_REVEAL_MS,
  FINALE_RESTORATION_REVEAL_MS,
  VictoryFinaleController,
  type FinaleScheduler,
  type VictoryFinaleSnapshot,
} from '../../src/presentation/ui/VictoryFinaleController'

function createFakeScheduler(): FinaleScheduler {
  return {
    now: () => Date.now(),
    setTimeout: (callback, delayMs) => Number(globalThis.setTimeout(callback, delayMs)),
    clearTimeout: (id) => globalThis.clearTimeout(id),
    setInterval: (callback, intervalMs) => Number(globalThis.setInterval(callback, intervalMs)),
    clearInterval: (id) => globalThis.clearInterval(id),
  }
}

describe('VictoryFinaleController', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-30T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('hides View Vault until Sky Restoration finishes revealing and rejects premature continue', () => {
    const snapshots: VictoryFinaleSnapshot[] = []
    const controller = new VictoryFinaleController((snap) => snapshots.push(snap), createFakeScheduler())

    controller.start(false)
    expect(controller.isPlaying).toBe(true)
    expect(controller.snapshot).toMatchObject({
      stage: 'restoring',
      buttonVisible: false,
      remainingSeconds: FINALE_COUNTDOWN_SECONDS,
    })

    // Premature click/tap during restoration must be rejected
    vi.advanceTimersByTime(FINALE_RESTORATION_REVEAL_MS - 100)
    expect(controller.requestContinue()).toBe(false)
    expect(controller.snapshot.stage).toBe('restoring')
    expect(controller.snapshot.buttonVisible).toBe(false)

    // Once restoration reveal completes, View Vault appears with full 20s countdown
    vi.advanceTimersByTime(100)
    expect(controller.snapshot).toMatchObject({
      stage: 'countdown',
      buttonVisible: true,
      remainingSeconds: FINALE_COUNTDOWN_SECONDS,
      remainingRatio: 1,
    })
  })

  it('ticks down second by second and auto-advances cleanly when the 20s countdown reaches 0', () => {
    const snapshots: VictoryFinaleSnapshot[] = []
    const controller = new VictoryFinaleController((snap) => snapshots.push(snap), createFakeScheduler())

    controller.start(false)
    vi.advanceTimersByTime(FINALE_RESTORATION_REVEAL_MS)
    expect(controller.snapshot.remainingSeconds).toBe(20)

    vi.advanceTimersByTime(1000)
    expect(controller.snapshot.remainingSeconds).toBe(19)
    expect(controller.isPlaying).toBe(true)

    vi.advanceTimersByTime(18_000)
    expect(controller.snapshot.remainingSeconds).toBe(1)
    expect(controller.snapshot.stage).toBe('countdown')

    vi.advanceTimersByTime(1000)
    expect(controller.snapshot).toMatchObject({
      stage: 'revealed',
      buttonVisible: false,
      remainingSeconds: 0,
    })
    expect(controller.isPlaying).toBe(false)

    // No duplicate transitions after expiry
    const revealCount = snapshots.filter((s) => s.stage === 'revealed').length
    vi.advanceTimersByTime(5000)
    expect(snapshots.filter((s) => s.stage === 'revealed')).toHaveLength(revealCount)
    expect(revealCount).toBe(1)
  })

  it('advances immediately on View Vault continue and clears pending countdown timers', () => {
    const snapshots: VictoryFinaleSnapshot[] = []
    const controller = new VictoryFinaleController((snap) => snapshots.push(snap), createFakeScheduler())

    controller.start(false)
    vi.advanceTimersByTime(FINALE_RESTORATION_REVEAL_MS + 3000)
    expect(controller.snapshot.remainingSeconds).toBe(17)

    expect(controller.requestContinue()).toBe(true)
    expect(controller.snapshot.stage).toBe('revealed')
    expect(controller.isPlaying).toBe(false)
    expect(controller.requestContinue()).toBe(false)

    const countAfterContinue = snapshots.length
    vi.advanceTimersByTime(FINALE_COUNTDOWN_DURATION_MS + 5000)
    expect(snapshots).toHaveLength(countAfterContinue)
  })

  it('guards touch-through in reduced-motion mode, keeps 20s countdown, and cleans up on cancel', () => {
    const snapshots: VictoryFinaleSnapshot[] = []
    const controller = new VictoryFinaleController((snap) => snapshots.push(snap), createFakeScheduler())

    controller.start(true)
    expect(controller.snapshot.buttonVisible).toBe(false)
    expect(controller.requestContinue()).toBe(false)

    vi.advanceTimersByTime(FINALE_REDUCED_REVEAL_MS)
    expect(controller.snapshot).toMatchObject({
      stage: 'countdown',
      buttonVisible: true,
      remainingSeconds: FINALE_COUNTDOWN_SECONDS,
    })

    // Cancelling mid-countdown cleans up all timers with no late reveal
    controller.cancel()
    expect(controller.snapshot.stage).toBe('idle')
    expect(controller.isPlaying).toBe(false)

    const countAfterCancel = snapshots.length
    vi.advanceTimersByTime(FINALE_COUNTDOWN_DURATION_MS + 5000)
    expect(snapshots).toHaveLength(countAfterCancel)
  })
})
