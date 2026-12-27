export interface ConsumedCushionResult {
  readonly clock: CountdownClock
  readonly cushionMs: number
}

export class CountdownClock {
  private readonly _remainingMs: number
  private readonly _durationMs: number
  private readonly _cushionMs: number

  private constructor(remainingMs: number, durationMs: number, cushionMs: number) {
    this._remainingMs = Math.max(0, remainingMs)
    this._durationMs = Math.max(this._remainingMs, durationMs)
    this._cushionMs = Math.max(0, cushionMs)
  }

  static forRound(baseMs: number, carryCushionMs = 0): CountdownClock {
    const safeBase = Math.max(0, baseMs)
    const safeCarry = Math.max(0, carryCushionMs)
    const total = safeBase + safeCarry
    return new CountdownClock(total, total, 0)
  }

  tick(dtMs: number): CountdownClock {
    if (!Number.isFinite(dtMs) || dtMs <= 0) {
      return this
    }
    if (this._remainingMs <= 0) {
      return this
    }
    return new CountdownClock(
      Math.max(0, this._remainingMs - dtMs),
      this._durationMs,
      this._cushionMs,
    )
  }

  addImmediateAndCushion(immediateMs: number, extraCushionMs: number): CountdownClock {
    const safeImmediate = Math.max(0, immediateMs)
    const safeExtra = Math.max(0, extraCushionMs)
    const nextRemaining = this._remainingMs + safeImmediate
    const nextDuration = Math.max(this._durationMs, nextRemaining)
    return new CountdownClock(nextRemaining, nextDuration, this._cushionMs + safeExtra)
  }

  consumeCushion(): ConsumedCushionResult {
    return {
      clock: new CountdownClock(this._remainingMs, this._durationMs, 0),
      cushionMs: this._cushionMs,
    }
  }

  isExpired(): boolean {
    return this._remainingMs <= 0
  }

  get remainingMs(): number {
    return this._remainingMs
  }

  get durationMs(): number {
    return this._durationMs
  }

  get cushionMs(): number {
    return this._cushionMs
  }
}
