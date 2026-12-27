const INITIAL_LIVES = 3
const MAX_LIVES = 3

export class Lives {
  private readonly _value: number

  private constructor(value: number) {
    this._value = Math.max(0, Math.min(MAX_LIVES, Math.floor(value)))
  }

  static initial(): Lives {
    return new Lives(INITIAL_LIVES)
  }

  static of(value: number): Lives {
    return new Lives(value)
  }

  loseOne(): Lives {
    if (this._value <= 0) {
      return this
    }
    return new Lives(this._value - 1)
  }

  isDepleted(): boolean {
    return this._value === 0
  }

  get value(): number {
    return this._value
  }

  get max(): number {
    return MAX_LIVES
  }
}
