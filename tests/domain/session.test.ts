import { describe, expect, it } from 'vitest'
import {
  createSeededRandom,
  MemoryCloudSession,
} from '../../src/application/MemoryCloudSession'
import type { LeaderboardRepository } from '../../src/application/ports'
import { Leaderboard } from '../../src/domain/collections/Leaderboard'
import { DualRingWeaveTrajectory } from '../../src/domain/motion/DualRingWeaveTrajectory'
import { FigureEightOrbitTrajectory } from '../../src/domain/motion/FigureEightOrbitTrajectory'
import { GentleCrossTrajectory } from '../../src/domain/motion/GentleCrossTrajectory'
import { ProSpiralShuffleTrajectory } from '../../src/domain/motion/ProSpiralShuffleTrajectory'
import {
  MIN_CRATE_SEPARATION,
  SeparationSolver,
} from '../../src/domain/motion/SeparationSolver'
import { ScoringPolicy } from '../../src/domain/services/ScoringPolicy'
import type { DomainEvent, JetBrainsToolId, LeaderboardEntry } from '../../src/domain/types'
import { ARENA_RADIUS, CratePosition, type PlainPosition } from '../../src/domain/value-objects/CratePosition'

function createMemoryRepo(initial: readonly LeaderboardEntry[] = []): LeaderboardRepository & {
  saved: readonly LeaderboardEntry[]
} {
  let saved = [...initial]
  return {
    get saved() {
      return saved
    },
    load: () => saved,
    save(entries) {
      saved = [...entries]
    },
  }
}

function createSession(seed = 42, initialEntries: readonly LeaderboardEntry[] = []) {
  let now = 1_700_000_000_000
  const repo = createMemoryRepo(initialEntries)
  const session = new MemoryCloudSession({
    clock: { nowMs: () => (now += 1000) },
    random: createSeededRandom(seed),
    leaderboardRepository: repo,
  })
  return { session, repo }
}

function advanceToPick(session: MemoryCloudSession): void {
  let guard = 0
  while (session.getViewState().phase !== 'pick' && guard < 200) {
    session.advanceDeterministic(100)
    guard += 1
  }
  expect(session.getViewState().phase).toBe('pick')
}

function advancePastWaveClear(session: MemoryCloudSession): void {
  let guard = 0
  while (session.getViewState().phase === 'wave-clear' && guard < 50) {
    session.advanceDeterministic(100)
    guard += 1
  }
}

describe('MemoryCloudSession core loop', () => {
  it('transitions to wave 2 after 3 non-bug picks with flawless bonus', () => {
    const { session } = createSession(7)
    const events: DomainEvent[] = []
    session.subscribe((event) => events.push(event))

    session.startRun()
    expect(session.getViewState().phase).toBe('reveal')
    expect(session.getAir9Speech()?.line).toBe('Eyes on the 20 tools!')

    advanceToPick(session)
    const safeCrates = session
      .getViewState()
      .crates.filter((crate) => crate.content.kind !== 'bug')
      .slice(0, 3)
    safeCrates.forEach((crate) => {
      expect(session.pickCrate(crate.id)).toBe(true)
    })

    expect(session.getViewState().phase).toBe('wave-clear')
    expect(session.getViewState().streak).toBe(1)
    expect(events.some((e) => e.type === 'wave-cleared' && e.flawless)).toBe(true)

    advancePastWaveClear(session)
    expect(session.getViewState().phase).toBe('reveal')
    expect(session.getViewState().wave).toBe(2)
  })

  it('expires pick clock into gameover with time-expired reason', () => {
    const { session } = createSession(11)
    session.startRun()
    advanceToPick(session)

    session.advanceDeterministic(session.getViewState().phaseRemainingMs + 50)
    expect(session.getViewState().phase).toBe('gameover')
    expect(session.getViewState().endReason).toBe('time-expired')
    expect(session.getAir9Speech()?.line).toBe('Clock zeroed! Almost had it.')
  })

  it('survives first bug hit at 2 lives and ends run at 1 life', () => {
    const { session } = createSession(19)
    session.startRun()
    advanceToPick(session)

    const w1Crates = session.getViewState().crates
    const w1Bug = w1Crates.find((c) => c.content.kind === 'bug')!
    const w1Safe = w1Crates.filter((c) => c.content.kind !== 'bug').slice(0, 2)

    expect(session.pickCrate(w1Bug.id)).toBe(true)
    expect(session.getViewState().lives).toBe(1)
    expect(session.getViewState().phase).toBe('pick')
    expect(session.getAir9Speech()?.line).toBe('Bug hit! Last heart — focus!')

    w1Safe.forEach((c) => session.pickCrate(c.id))
    advancePastWaveClear(session)
    advanceToPick(session)

    const w2Bug = session.getViewState().crates.find((c) => c.content.kind === 'bug')!
    expect(session.pickCrate(w2Bug.id)).toBe(true)
    expect(session.getViewState().lives).toBe(0)
    expect(session.getViewState().phase).toBe('gameover')
    expect(session.getViewState().endReason).toBe('lives-depleted')
  })

  it('completes a full 20/20 victory run without ever respawning rescued tools', () => {
    const { session } = createSession(101)
    const seenRescued = new Set<JetBrainsToolId>()
    const events: DomainEvent[] = []
    session.subscribe((event) => events.push(event))

    session.startRun()

    for (let safety = 0; safety < 15; safety += 1) {
      if (session.getViewState().phase === 'victory') {
        break
      }
      advanceToPick(session)
      const crates = session.getViewState().crates

      for (const crate of crates) {
        if (crate.content.kind === 'collectible' && crate.content.toolId) {
          expect(seenRescued.has(crate.content.toolId)).toBe(false)
        }
      }

      const prioritized = [...crates]
        .filter((c) => c.content.kind !== 'bug')
        .sort((a, b) => {
          const rank = (kind: string) => (kind === 'collectible' ? 0 : kind === 'coin' ? 1 : 2)
          return rank(a.content.kind) - rank(b.content.kind)
        })
        .slice(0, 3)

      for (const crate of prioritized) {
        session.pickCrate(crate.id)
        if (crate.content.kind === 'collectible' && crate.content.toolId) {
          seenRescued.add(crate.content.toolId)
        }
      }

      advancePastWaveClear(session)
    }

    const state = session.getViewState()
    expect(state.phase).toBe('victory')
    expect(state.endReason).toBe('vault-complete')
    expect(state.rescuedToolIds).toHaveLength(20)
    expect(state.collectionPercent).toBe(100)
    expect(events.some((e) => e.type === 'final-stretch')).toBe(true)
    expect(state.score).toBeGreaterThanOrEqual(ScoringPolicy.completionBonus(state.elapsedMs))
    expect(session.getAir9Speech()?.line).toBe('100% STACK RESTORED! LEGEND!')
  })

  it('activates X-Ray scan from 3 coins and re-hides unpicked crates on expiry', () => {
    const { session } = createSession(55)
    session.startRun()

    let coinsCollected = 0
    for (let wave = 0; wave < 5 && coinsCollected < 3; wave += 1) {
      advanceToPick(session)
      const crates = session.getViewState().crates
      const coin = crates.find((c) => c.content.kind === 'coin')
      const others = crates
        .filter((c) => c.content.kind !== 'bug' && c.id !== coin?.id)
        .slice(0, coin ? 2 : 3)
      if (coin) {
        session.pickCrate(coin.id)
        coinsCollected += 1
      }
      if (session.getViewState().xRayCharges >= 1) {
        break
      }
      others.forEach((c) => session.pickCrate(c.id))
      advancePastWaveClear(session)
    }

    expect(session.getViewState().xRayCharges).toBe(1)
    expect(session.activateXRayScan()).toBe(true)
    expect(session.getViewState().xRayCharges).toBe(0)
    expect(
      session
        .getViewState()
        .crates.filter((c) => !c.isPicked)
        .every((c) => c.contentsVisible),
    ).toBe(true)

    session.advanceDeterministic(1600)
    expect(session.getViewState().xRayRemainingMs).toBe(0)
    expect(
      session
        .getViewState()
        .crates.filter((c) => !c.isPicked)
        .every((c) => !c.contentsVisible),
    ).toBe(true)
    expect(
      session
        .getViewState()
        .crates.filter((c) => c.isPicked)
        .every((c) => c.contentsVisible),
    ).toBe(true)
  })

  it('activates Overclock for 1 life, adds +3s + scan, and blocks when at 1 life', () => {
    const { session } = createSession(23)
    session.startRun()
    advanceToPick(session)

    const beforeRemaining = session.getViewState().phaseRemainingMs
    expect(session.activateOverclock()).toBe(true)
    const after = session.getViewState()

    expect(after.lives).toBe(1)
    expect(after.phaseRemainingMs).toBeCloseTo(beforeRemaining + 3000, 0)
    expect(after.xRayRemainingMs).toBe(2000)
    expect(after.canOverclock).toBe(false)
    expect(session.activateOverclock()).toBe(false)
    expect(session.getAir9Speech()?.line).toBe('Overclocked! Scan + 3s!')
  })

  it('pauses and resumes the 20s booth auto-reset timer on end screen', () => {
    const { session } = createSession(31)
    session.startRun()
    advanceToPick(session)
    session.advanceDeterministic(session.getViewState().phaseRemainingMs + 20)
    expect(session.getViewState().phase).toBe('gameover')

    session.pauseBoothAutoReset(true)
    session.advanceDeterministic(25_000)
    expect(session.getViewState().phase).toBe('gameover')

    session.pauseBoothAutoReset(false)
    session.advanceDeterministic(20_000)
    expect(session.getViewState().phase).toBe('title')
    expect(session.getAir9Speech()?.line).toBe('Vault locked. Ready to track?')
  })
})

describe('Leaderboard tie-breakers', () => {
  it('sorts by collectionPercent desc, score desc, elapsedMs asc and caps at 10', () => {
    const baseEntry = (
      id: string,
      collectionPercent: number,
      score: number,
      elapsedMs: number,
    ): LeaderboardEntry => ({
      id,
      initials: id.slice(0, 3).toUpperCase(),
      collectionCount: Math.round((collectionPercent / 100) * 20),
      collectionPercent,
      score,
      elapsedMs,
      wavesSurvived: 5,
      recordedAt: '2026-12-27T00:00:00.000Z',
    })

    let board = Leaderboard.empty()
    for (let i = 0; i < 10; i += 1) {
      board = board.add(baseEntry(`f${i}`, 50, 1000 + i, 90_000))
    }
    board = board
      .add(baseEntry('lowPctHighScore', 40, 99_999, 10_000))
      .add(baseEntry('topFast', 100, 5000, 40_000))
      .add(baseEntry('topSlow', 100, 5000, 60_000))
      .add(baseEntry('topLowerScore', 100, 4500, 20_000))

    const entries = board.entries()
    expect(entries).toHaveLength(10)
    expect(entries[0].id).toBe('topFast')
    expect(entries[1].id).toBe('topSlow')
    expect(entries[2].id).toBe('topLowerScore')
    expect(entries.some((e) => e.id === 'lowPctHighScore')).toBe(false)
  })
})

describe('Drift trajectories & SeparationSolver', () => {
  it('keeps each crate trackable through crossings and eases to a stop before picking', () => {
    const { session } = createSession()
    const distance = (a: PlainPosition, b: PlainPosition) => Math.hypot(a.x - b.x, a.z - b.z)
    session.startRun()
    let peakStep = 0
    let peakStop = 0
    let maxRadius = 0
    let minGap = Infinity
    for (let wave = 1; wave <= 8; wave++) {
      for (const phase of ['reveal', 'wrap']) {
        expect(session.getViewState().phase).toBe(phase)
        session.advanceDeterministic(session.getViewState().phaseRemainingMs)
      }
      let state = session.getViewState()
      expect(state.phase).toBe('drift')
      let lastStep = 0
      const duration = state.phaseRemainingMs
      for (let elapsed = 0; elapsed < duration; elapsed += 10) {
        const previous = state.crates
        session.advanceDeterministic(10)
        state = session.getViewState()
        const positions = state.crates.map((crate) => crate.position)
        lastStep = Math.max(...positions.map((position, i) => distance(position, previous[i].position)))
        peakStep = Math.max(peakStep, lastStep)
        positions.forEach((position, i) => {
          maxRadius = Math.max(maxRadius, Math.hypot(position.x, position.z))
          for (const other of positions.slice(i + 1)) {
            minGap = Math.min(minGap, distance(position, other))
          }
        })
      }
      expect(state.phase).toBe('pick')
      for (const [i, crate] of state.crates.entries()) {
        for (const other of state.crates.slice(i + 1)) {
          expect(distance(crate.position, other.position)).toBeGreaterThanOrEqual(1.6)
        }
      }
      peakStop = Math.max(peakStop, lastStep)
      const safe = state.crates.filter((crate) => crate.content.kind !== 'bug')
      safe.slice(0, 3).forEach((crate) => session.pickCrate(crate.id))
      session.advanceDeterministic(session.getViewState().phaseRemainingMs)
    }
    expect(peakStep).toBeLessThan(0.15)
    expect(peakStop).toBeLessThan(0.01)
    expect(maxRadius).toBeLessThanOrEqual(ARENA_RADIUS + 1e-6)
    expect(minGap).toBeGreaterThanOrEqual(MIN_CRATE_SEPARATION - 1e-3)
  })

  it('maintains min separation >= 1.25, radius <= 3.35, and continuous start at phase 0', () => {
    const strategies = [
      new GentleCrossTrajectory(),
      new FigureEightOrbitTrajectory(),
      new DualRingWeaveTrajectory(),
      new ProSpiralShuffleTrajectory(),
    ]

    for (const strategy of strategies) {
      for (const count of [5, 6, 7, 8]) {
        const radius = count >= 7 ? 2.6 : 2.4
        const starts = Array.from({ length: count }, (_, index) => {
          const angle = -Math.PI / 2 + (index / count) * Math.PI * 2
          return CratePosition.of(Math.cos(angle) * radius, Math.sin(angle) * radius)
        })

        for (let step = 0; step <= 20; step += 1) {
          const phase = step / 20
          const sampled = starts.map((start, index) =>
            strategy.positionAt(index, count, phase, start),
          )
          if (phase === 0) {
            sampled.forEach((pos, index) => {
              expect(pos.distanceTo(starts[index])).toBeLessThan(1e-6)
            })
          }
          const resolved = SeparationSolver.resolve(sampled)
          for (let i = 0; i < resolved.length; i += 1) {
            expect(resolved[i].radius()).toBeLessThanOrEqual(ARENA_RADIUS + 1e-6)
            for (let j = i + 1; j < resolved.length; j += 1) {
              expect(resolved[i].distanceTo(resolved[j])).toBeGreaterThanOrEqual(
                MIN_CRATE_SEPARATION - 1e-3,
              )
            }
          }
        }
      }
    }
  })
})
