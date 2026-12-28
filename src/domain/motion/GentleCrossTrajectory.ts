import { CratePosition } from '../value-objects/CratePosition.js'
import type { DriftTrajectoryStrategy } from './DriftTrajectoryStrategy'

export class GentleCrossTrajectory implements DriftTrajectoryStrategy {
  readonly name = 'gentle-cross'

  positionAt(
    slotIndex: number,
    totalCrates: number,
    phase: number,
    startPosition: CratePosition,
  ): CratePosition {
    const safePhase = Math.max(0, Math.min(1, phase))
    const baseRadius = startPosition.radius()
    const baseAngle = Math.atan2(startPosition.z, startPosition.x)
    const direction = slotIndex % 2 === 0 ? 1 : -1
    const angleShift =
      direction * safePhase * Math.PI * 1.15 +
      Math.sin(safePhase * Math.PI * 2 + slotIndex * (Math.PI / Math.max(1, totalCrates))) *
        0.24 *
        Math.sin(safePhase * Math.PI)
    const radialOffset = Math.sin(safePhase * Math.PI) * (slotIndex % 2 === 0 ? 0.55 : -0.65)
    const radius = Math.max(0.9, baseRadius + radialOffset)
    const angle = baseAngle + angleShift
    return CratePosition.of(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
}
