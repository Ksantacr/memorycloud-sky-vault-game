import { CollectibleVault } from '../domain/collections/CollectibleVault'
import { Leaderboard } from '../domain/collections/Leaderboard'
import { WaveCrates } from '../domain/collections/WaveCrates'
import type { CrateVelocity } from '../domain/entities/Crate'
import { SeparationSolver } from '../domain/motion/SeparationSolver'
import { WaveSpeedCurve } from '../domain/motion/WaveSpeedCurve'
import { ScoringPolicy } from '../domain/services/ScoringPolicy'
import { type WavePlan, WavePlanner } from '../domain/services/WavePlanner'
import type {
  Air9SpeechDto,
  CrateContent,
  DomainEvent,
  DriftTempo,
  EndReason,
  GamePhaseName,
  GameViewState,
  LeaderboardEntry,
} from '../domain/types'
import { CountdownClock } from '../domain/value-objects/CountdownClock'
import { CratePosition } from '../domain/value-objects/CratePosition'
import { Lives } from '../domain/value-objects/Lives'
import { PlayerInitials } from '../domain/value-objects/PlayerInitials'
import { ScanCharge } from '../domain/value-objects/ScanCharge'
import { Score } from '../domain/value-objects/Score'
import { Air9DialogueDirector } from './Air9DialogueDirector'
import { DriftPhase } from './phases/DriftPhase'
import { EndPhase } from './phases/EndPhase'
import type { PhaseHandler } from './phases/PhaseHandler'
import { PickPhase } from './phases/PickPhase'
import { RevealPhase } from './phases/RevealPhase'
import type { SessionContext } from './phases/SessionContext'
import { TitlePhase } from './phases/TitlePhase'
import { WaveClearPhase } from './phases/WaveClearPhase'
import { WrapPhase } from './phases/WrapPhase'
import type {
  BoardBroadcastPort,
  ClockPort,
  GameEventListener,
  LeaderboardRepository,
  RandomPort,
} from './ports'

const FIXED_STEP_MS = 10
const MAX_FRAME_DELTA_MS = 100
const BOOTH_AUTO_RESET_MS = 20_000
const XRAY_SCAN_DURATION_MS = 1500
const OVERCLOCK_SCAN_DURATION_MS = 2000
const TIME_PICKUP_IMMEDIATE_MS = 3000
const TIME_PICKUP_CUSHION_MS = 2000
const OVERCLOCK_BONUS_MS = 3000
const FINAL_STRETCH_THRESHOLD = 17
const COUNTDOWN_ALERT_SECONDS = 3

const ACTIVE_PLAY_PHASES: ReadonlySet<GamePhaseName> = new Set([
  'reveal',
  'wrap',
  'drift',
  'pick',
  'wave-clear',
])

const SYSTEM_CLOCK: ClockPort = {
  nowMs: () => Date.now(),
}

export interface MemoryCloudSessionOptions {
  readonly clock?: ClockPort
  readonly random: RandomPort
  readonly leaderboardRepository: LeaderboardRepository
  readonly broadcast?: BoardBroadcastPort
}

export function createSeededRandom(seed: number): RandomPort {
  let state = seed >>> 0
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
    },
  }
}

export class MemoryCloudSession implements SessionContext {
  private readonly _clock: ClockPort
  private readonly _random: RandomPort
  private readonly _repository: LeaderboardRepository
  private readonly _broadcast?: BoardBroadcastPort
  private readonly _planner = new WavePlanner()
  private readonly _air9 = new Air9DialogueDirector()
  private readonly _listeners = new Set<GameEventListener>()
  private readonly _phases: Record<GamePhaseName, PhaseHandler>

  private _phase: GamePhaseName = 'title'
  private _endReason: EndReason = null
  private _wave = 0
  private _lives = Lives.initial()
  private _score = Score.zero()
  private _streak = 0
  private _vault = CollectibleVault.empty()
  private _scanCharge = ScanCharge.initial()
  private _leaderboard: Leaderboard
  private _currentPlan: WavePlan | null = null
  private _crates = WaveCrates.empty()
  private _pickClock = CountdownClock.forRound(0)
  private _pendingCushionMs = 0
  private _elapsedMs = 0
  private _phaseRemainingMs = 0
  private _driftElapsedMs = 0
  private _driftDurationMs = 0
  private _driftTempo: DriftTempo = 'slow'
  private _driftProgress = 0
  private _xRayRemainingMs = 0
  private _boothResetRemainingMs = 0
  private _boothResetPaused = false
  private _entrySavedForRun = false
  private _finalStretchEmitted = false
  private _lastCountdownSecond: number | null = null
  private _entrySequence = 0

  constructor(options: MemoryCloudSessionOptions) {
    this._clock = options.clock ?? SYSTEM_CLOCK
    this._random = options.random
    this._repository = options.leaderboardRepository
    this._broadcast = options.broadcast
    this._leaderboard = Leaderboard.fromEntries(this._repository.load())
    this._phases = createPhaseHandlers()
    this._listeners.add(this._air9.handleEvent)
  }

  subscribe(listener: GameEventListener): () => void {
    this._listeners.add(listener)
    return () => {
      this._listeners.delete(listener)
    }
  }

  startRun(): void {
    this.resetRunState()
    this.emit({ type: 'run-started' })
    this._wave = 1
    this.beginWave(true)
  }

  resetToTitle(): void {
    this.resetRunState()
    this._phase = 'title'
    this._wave = 0
    this.emit({ type: 'reset-to-title' })
    this.publishLiveStatus()
  }

  step(rawDtMs: number): void {
    if (!Number.isFinite(rawDtMs) || rawDtMs <= 0) {
      return
    }
    const clampedMs = Math.min(rawDtMs, MAX_FRAME_DELTA_MS)
    this.stepInSlices(clampedMs)
  }

  advanceDeterministic(totalMs: number): void {
    if (!Number.isFinite(totalMs) || totalMs <= 0) {
      return
    }
    this.stepInSlices(totalMs)
  }

  pickCrate(crateId: string): boolean {
    if (this._phase !== 'pick') {
      return false
    }
    const candidate = this._crates.findById(crateId)
    if (!candidate || candidate.isPicked || this._crates.hasPickedThree()) {
      return false
    }
    const result = this._crates.pick(crateId)
    this._crates = result.crates
    this.applyPickedCrate(result.pickedCrate.id, result.pickedCrate.content, result.pickedCrate.position.toPlain())
    return true
  }

  activateXRayScan(): boolean {
    if (!this.canActivateXRay()) {
      return false
    }
    this._scanCharge = this._scanCharge.consume()
    this._xRayRemainingMs = XRAY_SCAN_DURATION_MS
    this._crates = this._crates.revealAll(true)
    this.emit({
      type: 'xray-activated',
      durationMs: XRAY_SCAN_DURATION_MS,
      source: 'scan',
    })
    this.publishLiveStatus()
    return true
  }

  activateOverclock(): boolean {
    if (!this.canOverclock()) {
      return false
    }
    this._lives = this._lives.loseOne()
    this._xRayRemainingMs = Math.max(this._xRayRemainingMs, OVERCLOCK_SCAN_DURATION_MS)
    this._crates = this._crates.revealAll(true)
    this._pickClock = this._pickClock.addImmediateAndCushion(OVERCLOCK_BONUS_MS, 0)
    this._phaseRemainingMs = this._pickClock.remainingMs
    this.syncCountdownAlertReset()
    this.emit({
      type: 'overclock-activated',
      livesRemaining: this._lives.value,
      bonusMs: OVERCLOCK_BONUS_MS,
    })
    this.emit({
      type: 'xray-activated',
      durationMs: OVERCLOCK_SCAN_DURATION_MS,
      source: 'overclock',
    })
    this.publishLiveStatus()
    return true
  }

  saveLeaderboardEntry(rawInitials: string): LeaderboardEntry | null {
    const isFinished = this._phase === 'victory' || this._phase === 'gameover'
    if (!isFinished || this._entrySavedForRun) {
      return null
    }
    this._entrySequence += 1
    const nowMs = this._clock.nowMs()
    const entry: LeaderboardEntry = {
      id: `${nowMs}-${this._entrySequence}`,
      initials: PlayerInitials.from(rawInitials).value,
      collectionCount: this._vault.rescuedCount(),
      collectionPercent: this._vault.completionPercent(),
      score: this._score.value,
      elapsedMs: Math.round(this._elapsedMs),
      wavesSurvived: this._wave,
      recordedAt: new Date(nowMs).toISOString(),
    }
    this._leaderboard = this._leaderboard.add(entry)
    this._entrySavedForRun = true
    const entries = this._leaderboard.entries()
    this._repository.save(entries)
    this.emit({ type: 'leaderboard-updated', entries })
    this._broadcast?.publish({ type: 'leaderboard-updated', entries })
    return entry
  }

  pauseBoothAutoReset(paused: boolean): void {
    this._boothResetPaused = paused
  }

  getAir9Speech(): Air9SpeechDto | null {
    return this._air9.getCurrentSpeech()
  }

  getViewState(): GameViewState {
    return {
      phase: this._phase,
      endReason: this._endReason,
      wave: this._wave,
      lives: this._lives.value,
      maxLives: this._lives.max,
      score: this._score.value,
      streak: this._streak,
      elapsedMs: this._elapsedMs,
      phaseRemainingMs: this._phaseRemainingMs,
      pickDurationMs: this._pickClock.durationMs,
      pickCushionMs: this._pendingCushionMs + this._pickClock.cushionMs,
      picksThisWave: this._crates.pickedCount(),
      picksRequired: this._crates.picksRequired(),
      driftTempo: this._driftTempo,
      driftProgress: this._driftProgress,
      xRayCharges: this._scanCharge.charges,
      maxXRayCharges: this._scanCharge.maxCharges,
      xRayCoinProgress: this._scanCharge.coinProgress,
      coinsPerXRayCharge: this._scanCharge.coinsPerCharge,
      xRayRemainingMs: this._xRayRemainingMs,
      canActivateXRay: this.canActivateXRay(),
      canOverclock: this.canOverclock(),
      rescuedToolIds: this._vault.rescuedIds(),
      totalTools: this._vault.totalCount(),
      collectionPercent: this._vault.completionPercent(),
      crates: this._crates.toDtos(),
      boothResetRemainingMs: this._boothResetRemainingMs,
      boothResetPaused: this._boothResetPaused,
      entrySavedForRun: this._entrySavedForRun,
      leaderboard: this._leaderboard.entries(),
    }
  }

  transitionTo(phase: GamePhaseName): void {
    this._phase = phase
    this._phases[phase].enter(this)
    this.publishLiveStatus()
  }

  beginNextWave(): void {
    this._wave += 1
    this.beginWave(false)
  }

  finishRun(reason: Exclude<EndReason, null>): void {
    this._endReason = reason
    const targetPhase: GamePhaseName = reason === 'vault-complete' ? 'victory' : 'gameover'
    this._phase = targetPhase
    this._phases[targetPhase].enter(this)
    this.emit({
      type: 'run-ended',
      reason,
      score: this._score.value,
      rescuedCount: this._vault.rescuedCount(),
      elapsedMs: this._elapsedMs,
    })
    this.publishLiveStatus()
  }

  tickPhaseTimer(dtMs: number): boolean {
    this._phaseRemainingMs = Math.max(0, this._phaseRemainingMs - dtMs)
    return this._phaseRemainingMs <= 0
  }

  stepDrift(dtMs: number): void {
    const plan = this._currentPlan
    if (!plan) {
      return
    }
    this._driftElapsedMs = Math.min(this._driftDurationMs, this._driftElapsedMs + dtMs)
    this._driftProgress =
      this._driftDurationMs > 0 ? this._driftElapsedMs / this._driftDurationMs : 1
    this._phaseRemainingMs = Math.max(0, this._driftDurationMs - this._driftElapsedMs)

    const sample = WaveSpeedCurve.evaluate(this._driftProgress)
    this.updateDriftTempo(sample.tempo)
    this.applyTrajectoryPositions(plan, sample.phase, dtMs)

    if (this._driftElapsedMs >= this._driftDurationMs) {
      this.transitionTo('pick')
    }
  }

  stepPickClock(dtMs: number): void {
    this._pickClock = this._pickClock.tick(dtMs)
    this._phaseRemainingMs = this._pickClock.remainingMs
    if (this._pickClock.isExpired()) {
      this.finishRun('time-expired')
      return
    }
    this.emitCountdownIfCrossed()
  }

  stepBoothReset(dtMs: number): void {
    if (this._boothResetPaused) {
      return
    }
    this._boothResetRemainingMs = Math.max(0, this._boothResetRemainingMs - dtMs)
    this._phaseRemainingMs = this._boothResetRemainingMs
    if (this._boothResetRemainingMs <= 0) {
      this.resetToTitle()
    }
  }

  prepareRevealPhase(): void {
    const revealMs = this._currentPlan?.timing.revealMs ?? 2600
    this._phaseRemainingMs = revealMs
    this._xRayRemainingMs = 0
    this._crates = this._crates.revealAll(true)
  }

  prepareWrapPhase(): void {
    this._phaseRemainingMs = this._currentPlan?.timing.wrapMs ?? 650
    this._crates = this._crates.revealAll(false)
    this.emit({ type: 'crates-wrapped', wave: this._wave })
  }

  prepareDriftPhase(): void {
    this._driftDurationMs = this._currentPlan?.timing.driftMs ?? 4200
    this._driftElapsedMs = 0
    this._driftProgress = 0
    this._driftTempo = 'slow'
    this._phaseRemainingMs = this._driftDurationMs
    this.emit({ type: 'drift-started', wave: this._wave, tempo: 'slow' })
  }

  preparePickPhase(): void {
    const baseMs = this._currentPlan?.timing.pickMs ?? 7000
    this._pickClock = CountdownClock.forRound(baseMs, this._pendingCushionMs)
    this._pendingCushionMs = 0
    this._phaseRemainingMs = this._pickClock.remainingMs
    this._lastCountdownSecond = null
    this._crates = this._crates.zeroVelocities()
    this.emit({
      type: 'pick-phase-started',
      wave: this._wave,
      pickDurationMs: this._pickClock.durationMs,
    })
  }

  prepareWaveClearPhase(): void {
    this._phaseRemainingMs = this._currentPlan?.timing.waveClearMs ?? 1150
  }

  prepareEndPhase(): void {
    this._boothResetRemainingMs = BOOTH_AUTO_RESET_MS
    this._boothResetPaused = false
    this._phaseRemainingMs = BOOTH_AUTO_RESET_MS
    this._crates = this._crates.zeroVelocities().revealAll(true)
  }

  resolveWaveClearComplete(): void {
    if (this._vault.isComplete()) {
      const completionBonus = ScoringPolicy.completionBonus(this._elapsedMs)
      this._score = this._score.add(completionBonus)
      this.finishRun('vault-complete')
      return
    }
    this.beginNextWave()
  }

  private beginWave(isFirstWave: boolean): void {
    const plan = this._planner.plan(this._wave, this._vault, this._lives, this._random)
    this._currentPlan = plan
    this._crates = plan.crates
    this._driftElapsedMs = 0
    this._driftDurationMs = plan.timing.driftMs
    this._driftProgress = 0
    this._driftTempo = 'slow'
    this.transitionTo('reveal')
    this.emit({
      type: 'wave-started',
      wave: this._wave,
      isFirstWave,
    })
    this.publishLiveStatus()
  }

  private stepInSlices(totalMs: number): void {
    let remaining = totalMs
    while (remaining > 0) {
      const slice = Math.min(FIXED_STEP_MS, remaining)
      this.stepSingleSlice(slice)
      remaining -= slice
    }
  }

  private stepSingleSlice(dtMs: number): void {
    if (ACTIVE_PLAY_PHASES.has(this._phase)) {
      this._elapsedMs += dtMs
      this.tickXRay(dtMs)
    }
    this._air9.tick(dtMs)
    this._phases[this._phase].step(this, dtMs)
  }

  private tickXRay(dtMs: number): void {
    if (this._xRayRemainingMs <= 0) {
      return
    }
    this._xRayRemainingMs = Math.max(0, this._xRayRemainingMs - dtMs)
    if (this._xRayRemainingMs === 0) {
      this._crates = this._crates.revealAll(false)
    }
  }

  private applyPickedCrate(
    crateId: string,
    content: CrateContent,
    position: { readonly x: number; readonly z: number },
  ): void {
    const pointsAwarded = ScoringPolicy.pointsForCrate(content.kind)
    this._score = this._score.add(pointsAwarded)
    const pickIndex = this._crates.pickedCount()
    let unlockedXRay = false

    if (content.kind === 'collectible' && content.toolId) {
      this._vault = this._vault.rescue(content.toolId)
    }
    if (content.kind === 'coin') {
      const coinResult = this._scanCharge.addCoin()
      this._scanCharge = coinResult.charge
      unlockedXRay = coinResult.unlockedCharge
    }
    if (content.kind === 'time') {
      this._pickClock = this._pickClock.addImmediateAndCushion(
        TIME_PICKUP_IMMEDIATE_MS,
        TIME_PICKUP_CUSHION_MS,
      )
      this._phaseRemainingMs = this._pickClock.remainingMs
      this.syncCountdownAlertReset()
    }
    if (content.kind === 'life') {
      this._lives = this._lives.gainOne()
    }
    if (content.kind === 'bug') {
      this._lives = this._lives.loseOne()
      this._streak = 0
    }

    this.emit({
      type: 'crate-picked',
      crateId,
      content,
      pickIndex,
      pointsAwarded,
      position,
      rescuedCount: this._vault.rescuedCount(),
    })

    if (unlockedXRay) {
      this.emit({ type: 'xray-charge-ready', charges: this._scanCharge.charges })
    }

    this.emitFinalStretchIfReady()

    if (content.kind === 'bug') {
      this.emit({ type: 'bug-hit', livesRemaining: this._lives.value, position })
      if (this._lives.isDepleted()) {
        this.finishRun('lives-depleted')
        return
      }
    }

    this.publishLiveStatus()
    if (this._crates.hasPickedThree()) {
      this.completeWavePicks()
    }
  }

  private emitFinalStretchIfReady(): void {
    const count = this._vault.rescuedCount()
    const inFinalStretch =
      !this._finalStretchEmitted && count >= FINAL_STRETCH_THRESHOLD && !this._vault.isComplete()
    if (!inFinalStretch) {
      return
    }
    this._finalStretchEmitted = true
    this.emit({ type: 'final-stretch', rescuedCount: count })
  }

  private completeWavePicks(): void {
    const flawless = this._crates.pickedBugCount() === 0
    const bonusPoints = flawless ? this.awardFlawlessStreak() : 0
    const drained = this._pickClock.consumeCushion()
    this._pickClock = drained.clock
    this._pendingCushionMs += drained.cushionMs
    this.emit({
      type: 'wave-cleared',
      wave: this._wave,
      flawless,
      streak: this._streak,
      bonusPoints,
    })
    this.transitionTo('wave-clear')
  }

  private awardFlawlessStreak(): number {
    this._streak += 1
    const bonus = ScoringPolicy.flawlessWaveBonus(this._streak)
    this._score = this._score.add(bonus)
    return bonus
  }

  private updateDriftTempo(nextTempo: DriftTempo): void {
    if (nextTempo === this._driftTempo) {
      return
    }
    this._driftTempo = nextTempo
    this.emit({ type: 'drift-tempo-changed', wave: this._wave, tempo: nextTempo })
  }

  private applyTrajectoryPositions(plan: WavePlan, phase: number, dtMs: number): void {
    const items = this._crates.items()
    const total = items.length
    const sampled = items.map((crate, index) => {
      const start = plan.startPositions.get(crate.id) ?? crate.position
      return plan.trajectory.positionAt(index, total, phase, start)
    })
    const resolved = SeparationSolver.resolve(sampled)
    const dtSec = Math.max(dtMs / 1000, 1e-4)
    const positionMap = new Map<string, CratePosition>()
    const velocityMap = new Map<string, CrateVelocity>()

    items.forEach((crate, index) => {
      const next = resolved[index]
      positionMap.set(crate.id, next)
      velocityMap.set(crate.id, {
        x: (next.x - crate.position.x) / dtSec,
        z: (next.z - crate.position.z) / dtSec,
      })
    })
    this._crates = this._crates.replacePositions(positionMap, velocityMap)
  }

  private emitCountdownIfCrossed(): void {
    const secondsLeft = Math.ceil(this._pickClock.remainingMs / 1000)
    if (secondsLeft < 1 || secondsLeft > COUNTDOWN_ALERT_SECONDS) {
      return
    }
    if (this._lastCountdownSecond !== null && secondsLeft >= this._lastCountdownSecond) {
      return
    }
    this._lastCountdownSecond = secondsLeft
    this.emit({ type: 'countdown-tick', secondsLeft })
  }

  private syncCountdownAlertReset(): void {
    if (this._pickClock.remainingMs > COUNTDOWN_ALERT_SECONDS * 1000) {
      this._lastCountdownSecond = null
    }
  }

  private canActivateXRay(): boolean {
    const allowedPhase = this._phase === 'pick' || this._phase === 'drift'
    return allowedPhase && this._scanCharge.isReady() && this._xRayRemainingMs <= 0
  }

  private canOverclock(): boolean {
    return this._phase === 'pick' && this._lives.canOverclock()
  }

  private resetRunState(): void {
    this._endReason = null
    this._lives = Lives.initial()
    this._score = Score.zero()
    this._streak = 0
    this._vault = CollectibleVault.empty()
    this._scanCharge = ScanCharge.initial()
    this._currentPlan = null
    this._crates = WaveCrates.empty()
    this._pickClock = CountdownClock.forRound(0)
    this._pendingCushionMs = 0
    this._elapsedMs = 0
    this._phaseRemainingMs = 0
    this._driftElapsedMs = 0
    this._driftDurationMs = 0
    this._driftTempo = 'slow'
    this._driftProgress = 0
    this._xRayRemainingMs = 0
    this._boothResetRemainingMs = 0
    this._boothResetPaused = false
    this._entrySavedForRun = false
    this._finalStretchEmitted = false
    this._lastCountdownSecond = null
  }

  private emit(event: DomainEvent): void {
    for (const listener of this._listeners) {
      listener(event)
    }
  }

  private publishLiveStatus(): void {
    this._broadcast?.publish({
      type: 'live-run-status',
      phase: this._phase,
      wave: this._wave,
      rescuedCount: this._vault.rescuedCount(),
      totalTools: this._vault.totalCount(),
      score: this._score.value,
      lives: this._lives.value,
      elapsedMs: this._elapsedMs,
    })
  }
}

function createPhaseHandlers(): Record<GamePhaseName, PhaseHandler> {
  return {
    title: new TitlePhase(),
    reveal: new RevealPhase(),
    wrap: new WrapPhase(),
    drift: new DriftPhase(),
    pick: new PickPhase(),
    'wave-clear': new WaveClearPhase(),
    victory: new EndPhase('victory'),
    gameover: new EndPhase('gameover'),
  }
}
