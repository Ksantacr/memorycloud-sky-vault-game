import type { CrateKind } from '../types'

const POINTS_BY_KIND: Record<CrateKind, number> = {
  collectible: 200,
  coin: 100,
  time: 75,
  life: 75,
  bug: 0,
}

const FLAWLESS_BONUS_PER_STREAK = 150
const COMPLETION_BASE_BONUS = 1000
const PAR_TIME_SECONDS = 180
const SPEED_BONUS_PER_SECOND = 10

export const ScoringPolicy = {
  pointsForCrate(kind: CrateKind): number {
    return POINTS_BY_KIND[kind]
  },

  flawlessWaveBonus(streak: number): number {
    if (streak <= 0) {
      return 0
    }
    return FLAWLESS_BONUS_PER_STREAK * Math.floor(streak)
  },

  completionBonus(elapsedMs: number): number {
    const elapsedSeconds = Math.max(0, Math.floor(elapsedMs / 1000))
    const secondsUnderPar = Math.max(0, PAR_TIME_SECONDS - elapsedSeconds)
    return COMPLETION_BASE_BONUS + secondsUnderPar * SPEED_BONUS_PER_SECOND
  },
}
