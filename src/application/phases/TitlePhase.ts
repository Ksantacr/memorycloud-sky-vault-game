import type { PhaseHandler } from './PhaseHandler'
import type { SessionContext } from './SessionContext'

export class TitlePhase implements PhaseHandler {
  readonly name = 'title' as const

  enter(_context: SessionContext): void {
    // Title waits for explicit startRun().
  }

  step(_context: SessionContext, _dtMs: number): void {
    // No active timers during attract/title screen.
  }
}
