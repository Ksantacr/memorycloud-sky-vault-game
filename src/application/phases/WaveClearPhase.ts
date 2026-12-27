import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class WaveClearPhase implements PhaseHandler {
  readonly name = 'wave-clear' as const

  enter(context: SessionContext): void {
    context.prepareWaveClearPhase()
  }

  step(context: SessionContext, dtMs: number): void {
    if (context.tickPhaseTimer(dtMs)) {
      context.resolveWaveClearComplete()
    }
  }
}
