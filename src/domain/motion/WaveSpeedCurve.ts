import type { DriftTempo } from '../types'

export interface SpeedCurveSample {
  readonly phase: number
  readonly tempo: DriftTempo
}

const SLOW_PORTION = 0.4
const SLOW_PHASE_END = 0.24
const SLOW_SLOPE = SLOW_PHASE_END / SLOW_PORTION
const FAST_SPAN = 1 - SLOW_PORTION
const FAST_PHASE_SPAN = 1 - SLOW_PHASE_END
const FAST_LINEAR_COEFF = SLOW_SLOPE * FAST_SPAN

export const WaveSpeedCurve = {
  evaluate(progress: number): SpeedCurveSample {
    const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0))
    if (t < SLOW_PORTION) {
      const u = t / SLOW_PORTION
      return {
        phase: SLOW_PHASE_END * u * u * (2 - u),
        tempo: 'slow',
      }
    }
    const u = (t - SLOW_PORTION) / FAST_SPAN
    // Match the slow segment's slope at the handoff and come to rest at pick time.
    const fastPhase = SLOW_PHASE_END + FAST_PHASE_SPAN * u * u * (3 - 2 * u)
      + FAST_LINEAR_COEFF * u * (1 - u) ** 2
    return {
      phase: Math.min(1, fastPhase),
      tempo: 'fast',
    }
  },
}
