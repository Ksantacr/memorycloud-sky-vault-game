import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class WrapPhase implements PhaseHandler {
  readonly name = 'wrap' as const

  enter(context: SessionContext): void {
    context.prepareWrapPhase()
  }

  step(context: SessionContext, dtMs: number): void {
    if (context.tickPhaseTimer(dtMs)) {
      context.transitionTo('drift')
    }
  }
}
