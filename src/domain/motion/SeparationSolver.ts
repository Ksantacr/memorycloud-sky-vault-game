import { ARENA_RADIUS, CratePosition } from '../value-objects/CratePosition.js'

export const MIN_CRATE_SEPARATION = 1.25
const MAX_SOLVER_ITERATIONS = 28

interface MutablePoint {
  x: number
  z: number
}

export const SeparationSolver = {
  resolve(
    positions: readonly CratePosition[],
    minDistance = MIN_CRATE_SEPARATION,
  ): readonly CratePosition[] {
    if (positions.length <= 1) {
      return positions
    }
    const points: MutablePoint[] = positions.map((pos) => ({ x: pos.x, z: pos.z }))
    for (let pass = 0; pass < MAX_SOLVER_ITERATIONS; pass += 1) {
      const moved = relaxAllPairs(points, minDistance)
      if (!moved) {
        break
      }
    }
    return points.map((pt) => CratePosition.of(pt.x, pt.z))
  },
}

function relaxAllPairs(points: MutablePoint[], minDistance: number): boolean {
  let moved = false
  for (let leftIndex = 0; leftIndex < points.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < points.length; rightIndex += 1) {
      const pushed = pushPairApart(points[leftIndex], points[rightIndex], minDistance, leftIndex)
      moved = moved || pushed
    }
  }
  return moved
}

function pushPairApart(
  left: MutablePoint,
  right: MutablePoint,
  minDistance: number,
  seedIndex: number,
): boolean {
  let dx = right.x - left.x
  let dz = right.z - left.z
  let dist = Math.hypot(dx, dz)
  if (dist >= minDistance) {
    return false
  }
  if (dist < 1e-6) {
    const angle = seedIndex * 2.39996
    dx = Math.cos(angle)
    dz = Math.sin(angle)
    dist = 1
  }
  const overlap = (minDistance - dist) * 0.5 + 1e-4
  const nx = dx / dist
  const nz = dz / dist
  left.x -= nx * overlap
  left.z -= nz * overlap
  right.x += nx * overlap
  right.z += nz * overlap
  clampMutable(left)
  clampMutable(right)
  return true
}

function clampMutable(point: MutablePoint): void {
  const dist = Math.hypot(point.x, point.z)
  if (dist <= ARENA_RADIUS || dist === 0) {
    return
  }
  const scale = ARENA_RADIUS / dist
  point.x *= scale
  point.z *= scale
}
