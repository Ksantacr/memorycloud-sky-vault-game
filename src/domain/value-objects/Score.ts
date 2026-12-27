export class Score {
  private readonly _value: number

  private constructor(value: number) {
    const safe = Number.isFinite(value) ? Math.floor(value) : 0
    this._value = Math.max(0, safe)
  }

  static zero(): Score {
    return new Score(0)
  }

  static of(value: number): Score {
    return new Score(value)
  }

  add(points: number): Score {
    if (!Number.isFinite(points) || points <= 0) {
      return this
    }
    return new Score(this._value + Math.floor(points))
  }

  get value(): number {
    return this._value
  }
}
