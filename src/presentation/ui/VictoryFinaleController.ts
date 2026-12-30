export const FINALE_RESTORATION_REVEAL_MS = 1800
export const FINALE_REDUCED_REVEAL_MS = 500
export const FINALE_COUNTDOWN_SECONDS = 20
export const FINALE_COUNTDOWN_DURATION_MS = FINALE_COUNTDOWN_SECONDS * 1000

const COUNTDOWN_POLL_MS = 200

export type VictoryFinaleStage = 'idle' | 'restoring' | 'countdown' | 'revealed'

export interface VictoryFinaleSnapshot {
  readonly stage: VictoryFinaleStage
  readonly buttonVisible: boolean
  readonly remainingSeconds: number
  readonly totalSeconds: number
  readonly remainingRatio: number
}

export interface FinaleScheduler {
  now(): number
  setTimeout(callback: () => void, delayMs: number): number
  clearTimeout(id: number): void
  setInterval(callback: () => void, intervalMs: number): number
  clearInterval(id: number): void
}

const BROWSER_SCHEDULER: FinaleScheduler = {
  now: () => Date.now(),
  setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
  clearTimeout: (id) => window.clearTimeout(id),
  setInterval: (callback, intervalMs) => window.setInterval(callback, intervalMs),
  clearInterval: (id) => window.clearInterval(id),
}

export class VictoryFinaleController {
  private readonly onChange: (snapshot: VictoryFinaleSnapshot) => void
  private readonly scheduler: FinaleScheduler

  private stage: VictoryFinaleStage = 'idle'
  private remainingSeconds = FINALE_COUNTDOWN_SECONDS
  private countdownDeadlineMs = 0
  private revealTimerId: number | null = null
  private expireTimerId: number | null = null
  private tickIntervalId: number | null = null

  constructor(
    onChange: (snapshot: VictoryFinaleSnapshot) => void,
    scheduler: FinaleScheduler = BROWSER_SCHEDULER,
  ) {
    this.onChange = onChange
    this.scheduler = scheduler
  }

  get isPlaying(): boolean {
    return this.stage === 'restoring' || this.stage === 'countdown'
  }

  get snapshot(): VictoryFinaleSnapshot {
    return {
      stage: this.stage,
      buttonVisible: this.stage === 'countdown',
      remainingSeconds: this.remainingSeconds,
      totalSeconds: FINALE_COUNTDOWN_SECONDS,
      remainingRatio: Math.max(0, Math.min(1, this.remainingSeconds / FINALE_COUNTDOWN_SECONDS)),
    }
  }

  start(reducedMotion: boolean): void {
    this.clearTimers()
    this.stage = 'restoring'
    this.remainingSeconds = FINALE_COUNTDOWN_SECONDS
    this.emit()

    const revealDelayMs = reducedMotion ? FINALE_REDUCED_REVEAL_MS : FINALE_RESTORATION_REVEAL_MS
    this.revealTimerId = this.scheduler.setTimeout(() => {
      this.revealTimerId = null
      this.enterCountdown()
    }, revealDelayMs)
  }

  requestContinue(): boolean {
    if (this.stage !== 'countdown') {
      return false
    }
    this.complete()
    return true
  }

  cancel(): void {
    this.clearTimers()
    if (this.stage === 'idle') {
      return
    }
    this.stage = 'idle'
    this.remainingSeconds = FINALE_COUNTDOWN_SECONDS
    this.emit()
  }

  private enterCountdown(): void {
    if (this.stage !== 'restoring') {
      return
    }
    this.stage = 'countdown'
    this.remainingSeconds = FINALE_COUNTDOWN_SECONDS
    this.countdownDeadlineMs = this.scheduler.now() + FINALE_COUNTDOWN_DURATION_MS
    this.emit()

    this.expireTimerId = this.scheduler.setTimeout(() => {
      this.expireTimerId = null
      this.complete()
    }, FINALE_COUNTDOWN_DURATION_MS)

    this.tickIntervalId = this.scheduler.setInterval(() => {
      this.syncCountdown()
    }, COUNTDOWN_POLL_MS)
  }

  private syncCountdown(): void {
    if (this.stage !== 'countdown') {
      return
    }
    const remainingMs = Math.max(0, this.countdownDeadlineMs - this.scheduler.now())
    if (remainingMs <= 0) {
      this.complete()
      return
    }
    const nextSeconds = Math.min(FINALE_COUNTDOWN_SECONDS, Math.ceil(remainingMs / 1000))
    if (nextSeconds === this.remainingSeconds) {
      return
    }
    this.remainingSeconds = nextSeconds
    this.emit()
  }

  private complete(): void {
    this.clearTimers()
    if (this.stage !== 'restoring' && this.stage !== 'countdown') {
      return
    }
    this.stage = 'revealed'
    this.remainingSeconds = 0
    this.emit()
  }

  private clearTimers(): void {
    if (this.revealTimerId !== null) {
      this.scheduler.clearTimeout(this.revealTimerId)
      this.revealTimerId = null
    }
    if (this.expireTimerId !== null) {
      this.scheduler.clearTimeout(this.expireTimerId)
      this.expireTimerId = null
    }
    if (this.tickIntervalId !== null) {
      this.scheduler.clearInterval(this.tickIntervalId)
      this.tickIntervalId = null
    }
  }

  private emit(): void {
    this.onChange(this.snapshot)
  }
}
