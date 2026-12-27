import type { CratePosition } from '../value-objects/CratePosition'

export interface DriftTrajectoryStrategy {
  readonly name: string
  positionAt(
    slotIndex: number,
    totalCrates: number,
    phase: number,
    startPosition: CratePosition,
  ): CratePosition
}
