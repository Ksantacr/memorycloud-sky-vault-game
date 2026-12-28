import { CratePosition } from '../value-objects/CratePosition.js'
import type { DriftTrajectoryStrategy } from './DriftTrajectoryStrategy'

export class ProSpiralShuffleTrajectory implements DriftTrajectoryStrategy {
  readonly name = 'pro-spiral-shuffle'

  positionAt(
    slotIndex: number,
    totalCrates: number,
    phase: number,
    startPosition: CratePosition,
  ): CratePosition {
    const safePhase = Math.max(0, Math.min(1, phase))
    const safeCount = Math.max(1, totalCrates)
    const baseRadius = startPosition.radius()
    const baseAngle = Math.atan2(startPosition.z, startPosition.x)
    const direction = slotIndex % 2 === 0 ? 1 : -1
    const envelope = Math.sin(safePhase * Math.PI)
    const spiralShift = Math.sin(safePhase * Math.PI * 3 + (slotIndex / safeCount) * Math.PI * 2)
    const radius = Math.max(1.1, baseRadius + spiralShift * 0.65 * envelope)
    const angularSweep = direction * safePhase * Math.PI * 2.65
    const harmonicWobble = Math.sin(safePhase * Math.PI * 2) * 0.35 * direction
    const angle = baseAngle + angularSweep + harmonicWobble
    return CratePosition.of(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
}
