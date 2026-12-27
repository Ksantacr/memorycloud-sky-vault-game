export const ARENA_RADIUS = 3.35

export interface PlainPosition {
  readonly x: number
  readonly z: number
}

export class CratePosition {
  private readonly _x: number
  private readonly _z: number

  private constructor(x: number, z: number) {
    const clamped = clampToArena(x, z)
    this._x = clamped.x
    this._z = clamped.z
  }

  static of(x: number, z: number): CratePosition {
    return new CratePosition(x, z)
  }

  static origin(): CratePosition {
    return new CratePosition(0, 0)
  }

  distanceTo(other: CratePosition): number {
    return Math.hypot(this._x - other._x, this._z - other._z)
  }

  moveBy(dx: number, dz: number): CratePosition {
    return new CratePosition(this._x + dx, this._z + dz)
  }

  lerp(target: CratePosition, alpha: number): CratePosition {
    const t = Math.max(0, Math.min(1, alpha))
    return new CratePosition(
      this._x + (target._x - this._x) * t,
      this._z + (target._z - this._z) * t,
    )
  }

  radius(): number {
    return Math.hypot(this._x, this._z)
  }

  toPlain(): PlainPosition {
    return { x: this._x, z: this._z }
  }

  get x(): number {
    return this._x
  }

  get z(): number {
    return this._z
  }
}

function clampToArena(x: number, z: number): PlainPosition {
  const safeX = Number.isFinite(x) ? x : 0
  const safeZ = Number.isFinite(z) ? z : 0
  const dist = Math.hypot(safeX, safeZ)
  if (dist <= ARENA_RADIUS || dist === 0) {
    return { x: safeX, z: safeZ }
  }
  const scale = ARENA_RADIUS / dist
  return { x: safeX * scale, z: safeZ * scale }
}
