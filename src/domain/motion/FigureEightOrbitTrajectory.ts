import { CratePosition } from '../value-objects/CratePosition.js'
import type { DriftTrajectoryStrategy } from './DriftTrajectoryStrategy'

export class FigureEightOrbitTrajectory implements DriftTrajectoryStrategy {
  readonly name = 'figure-eight-orbit'

  positionAt(
    slotIndex: number,
    totalCrates: number,
    phase: number,
    startPosition: CratePosition,
  ): CratePosition {
    const safePhase = Math.max(0, Math.min(1, phase))
    const safeCount = Math.max(1, totalCrates)
    const slotOffset = (slotIndex / safeCount) * Math.PI * 2
    const theta = slotOffset + safePhase * Math.PI * 2
    const targetX = Math.sin(theta) * 2.55
    const targetZ = Math.sin(theta * 2) * 1.55
    const blend = Math.sin(safePhase * Math.PI)
    const orbitAngle = Math.atan2(startPosition.z, startPosition.x) + safePhase * Math.PI * 1.5
    const baseRadius = startPosition.radius()
    const baseX = Math.cos(orbitAngle) * baseRadius
    const baseZ = Math.sin(orbitAngle) * baseRadius
    return CratePosition.of(
      baseX + (targetX - baseX) * blend * 0.85,
      baseZ + (targetZ - baseZ) * blend * 0.85,
    )
  }
}
