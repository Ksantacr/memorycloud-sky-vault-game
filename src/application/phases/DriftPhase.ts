import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class DriftPhase implements PhaseHandler {
  readonly name = 'drift' as const

  enter(context: SessionContext): void {
    context.prepareDriftPhase()
  }

  step(context: SessionContext, dtMs: number): void {
    context.stepDrift(dtMs)
  }
}
