import type { CratePosition } from '../value-objects/CratePosition'
import type { DriftTrajectoryStrategy } from './DriftTrajectoryStrategy'
import { MIN_CRATE_SEPARATION, SeparationSolver } from './SeparationSolver.js'

const STEPS = 400
const FOLLOW_FRACTION = 0.08
const MAX_STEP = 0.075
const PICK_SEPARATION = 1.65
type Formation = readonly CratePosition[]

// Solve in phase order so crates slide past each other on the same side at any frame rate.
export class DriftPath {
  private readonly frames: Formation[]

  constructor(starts: Formation, trajectory: DriftTrajectoryStrategy) {
    this.frames = [starts]
    for (let step = 1; step <= STEPS; step++) {
      const phase = step / STEPS
      const previous = this.frames[step - 1]
      const targets = starts.map((start, i) =>
        trajectory.positionAt(i, starts.length, phase, start),
      )
      const next = previous.map((point, i) => approach(point, targets[i]))
      this.frames.push(SeparationSolver.resolve(next, spacingAt(phase)))
    }
  }

  positionsAt(phase: number): Formation {
    const cursor = Math.max(0, Math.min(1, phase)) * STEPS
    const index = Math.floor(cursor)
    const frame = this.frames[index]
    if (cursor === index) return frame
    const next = this.frames[index + 1]
    // Chords between separated samples can cut inside the minimum distance.
    return SeparationSolver.resolve(frame.map((point, i) => point.lerp(next[i], cursor - index)))
  }
}

function spacingAt(phase: number): number {
  // Spread out during the last tenth so a front crate cannot mask the one behind it.
  const t = Math.max(0, phase * 10 - 9)
  return MIN_CRATE_SEPARATION + (PICK_SEPARATION - MIN_CRATE_SEPARATION) * t * t * (3 - 2 * t)
}

function approach(point: CratePosition, target: CratePosition): CratePosition {
  // Limit catch-up speed when another crate has blocked the direct route.
  const distance = point.distanceTo(target)
  return point.lerp(target, Math.min(FOLLOW_FRACTION, MAX_STEP / distance))
}
