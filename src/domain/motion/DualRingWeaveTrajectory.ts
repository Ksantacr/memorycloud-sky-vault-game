import { CratePosition } from '../value-objects/CratePosition.js'
import type { DriftTrajectoryStrategy } from './DriftTrajectoryStrategy'

export class DualRingWeaveTrajectory implements DriftTrajectoryStrategy {
  readonly name = 'dual-ring-weave'

  positionAt(
    slotIndex: number,
    totalCrates: number,
    phase: number,
    startPosition: CratePosition,
  ): CratePosition {
    const safePhase = Math.max(0, Math.min(1, phase))
    const isOuter = slotIndex % 2 === 0
    const baseRadius = startPosition.radius()
    const baseAngle = Math.atan2(startPosition.z, startPosition.x)
    const swapWave = Math.sin(safePhase * Math.PI * 2)
    const radialOffset = (isOuter ? 0.58 : -0.82) * swapWave
    const angularSpeed = isOuter ? Math.PI * 1.85 : -Math.PI * 2.15
    const phaseLag = (slotIndex / Math.max(1, totalCrates)) * 0.3 * Math.sin(safePhase * Math.PI)
    const angle = baseAngle + angularSpeed * safePhase + phaseLag
    const radius = Math.max(1.05, baseRadius + radialOffset)
    return CratePosition.of(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
}
