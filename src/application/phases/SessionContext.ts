import type { EndReason, GamePhaseName } from '../../domain/types'

export interface SessionContext {
  transitionTo(phase: GamePhaseName): void
  beginNextWave(): void
  finishRun(reason: Exclude<EndReason, null>): void
  tickPhaseTimer(dtMs: number): boolean
  stepDrift(dtMs: number): void
  stepPickClock(dtMs: number): void
  stepBoothReset(dtMs: number): void
  prepareRevealPhase(): void
  prepareWrapPhase(): void
  prepareDriftPhase(): void
  preparePickPhase(): void
  prepareWaveClearPhase(): void
  prepareEndPhase(): void
  resolveWaveClearComplete(): void
}
