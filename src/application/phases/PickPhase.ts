import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class PickPhase implements PhaseHandler {
  readonly name = 'pick' as const

  enter(context: SessionContext): void {
    context.preparePickPhase()
  }

  step(context: SessionContext, dtMs: number): void {
    context.stepPickClock(dtMs)
  }
}
