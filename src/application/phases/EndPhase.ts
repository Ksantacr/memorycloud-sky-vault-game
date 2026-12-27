import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class EndPhase implements PhaseHandler {
  readonly name: 'victory' | 'gameover'

  constructor(name: 'victory' | 'gameover') {
    this.name = name
  }

  enter(context: SessionContext): void {
    context.prepareEndPhase()
  }

  step(context: SessionContext, dtMs: number): void {
    context.stepBoothReset(dtMs)
  }
}
