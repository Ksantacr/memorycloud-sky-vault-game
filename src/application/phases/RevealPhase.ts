import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class RevealPhase implements PhaseHandler {
  readonly name = 'reveal' as const

  enter(context: SessionContext): void {
    context.prepareRevealPhase()
  }

  step(context: SessionContext, dtMs: number): void {
    if (context.tickPhaseTimer(dtMs)) {
      context.transitionTo('wrap')
    }
  }
}
