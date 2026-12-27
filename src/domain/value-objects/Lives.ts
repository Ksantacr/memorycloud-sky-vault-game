const INITIAL_LIVES = 2
const MAX_LIVES = 3
const MIN_OVERCLOCK_LIVES = 2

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

  gainOne(): Lives {
    if (this._value >= MAX_LIVES) {
      return this
    }
    return new Lives(this._value + 1)
  }

  canOverclock(): boolean {
    return this._value >= MIN_OVERCLOCK_LIVES
  }

  isDepleted(): boolean {
    return this._value === 0
  }

  isWounded(): boolean {
    return this._value < MAX_LIVES
  }

  get value(): number {
    return this._value
  }

  get max(): number {
    return MAX_LIVES
  }
}
