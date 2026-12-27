import type { GamePhaseName } from '../../domain/types'
import type { SessionContext } from './SessionContext'

export interface PhaseHandler {
  readonly name: GamePhaseName
  enter(context: SessionContext): void
  step(context: SessionContext, dtMs: number): void
}
