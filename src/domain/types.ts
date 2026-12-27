export type JetBrainsToolId =
  | 'intellij-idea'
  | 'pycharm'
  | 'webstorm'
  | 'phpstorm'
  | 'rider'
  | 'clion'
  | 'goland'
  | 'rubymine'
  | 'rustrover'
  | 'datagrip'
  | 'jetbrains-air'
  | 'junie'
  | 'ai-assistant'
  | 'teamcity'
  | 'youtrack'
  | 'qodana'
  | 'datalore'
  | 'kotlin'
  | 'toolbox-app'
  | 'resharper'

export type JetBrainsCategory = 'ide' | 'ai' | 'team' | 'core'

export interface JetBrainsToolMeta {
  readonly id: JetBrainsToolId
  readonly displayName: string
  readonly category: JetBrainsCategory
  readonly accentHex: string
}

export type CrateKind = 'collectible' | 'coin' | 'time' | 'life' | 'bug'

export interface CrateContent {
  readonly kind: CrateKind
  readonly toolId?: JetBrainsToolId
}

export type GamePhaseName =
  | 'title'
  | 'reveal'
  | 'wrap'
  | 'drift'
  | 'pick'
  | 'wave-clear'
  | 'victory'
  | 'gameover'

export type EndReason =
  | 'vault-complete'
  | 'lives-depleted'
  | 'time-expired'
  | null

export type DriftTempo = 'slow' | 'fast'

export interface CrateViewDto {
  readonly id: string
  readonly content: CrateContent
  readonly position: { readonly x: number; readonly z: number }
  readonly velocity: { readonly x: number; readonly z: number }
  readonly isOpen: boolean
  readonly isPicked: boolean
  readonly contentsVisible: boolean
}

export type Air9Mood =
  | 'happy'
  | 'focused'
  | 'scanning'
  | 'alarmed'
  | 'celebrating'

export interface Air9SpeechDto {
  readonly line: string
  readonly mood: Air9Mood
  readonly durationMs: number
  readonly sequence: number
}

export interface LeaderboardEntry {
  readonly id: string
  readonly initials: string
  readonly collectionCount: number
  readonly collectionPercent: number
  readonly score: number
  readonly elapsedMs: number
  readonly wavesSurvived: number
  readonly recordedAt: string
}

export interface GameViewState {
  readonly phase: GamePhaseName
  readonly endReason: EndReason
  readonly wave: number
  readonly lives: number
  readonly maxLives: number
  readonly score: number
  readonly streak: number
  readonly elapsedMs: number
  readonly phaseRemainingMs: number
  readonly pickDurationMs: number
  readonly pickCushionMs: number
  readonly picksThisWave: number
  readonly picksRequired: number
  readonly driftTempo: DriftTempo
  readonly driftProgress: number
  readonly xRayCharges: number
  readonly maxXRayCharges: number
  readonly xRayCoinProgress: number
  readonly coinsPerXRayCharge: number
  readonly xRayRemainingMs: number
  readonly canActivateXRay: boolean
  readonly canOverclock: boolean
  readonly rescuedToolIds: readonly JetBrainsToolId[]
  readonly totalTools: number
  readonly collectionPercent: number
  readonly crates: readonly CrateViewDto[]
  readonly boothResetRemainingMs: number
  readonly boothResetPaused: boolean
  readonly entrySavedForRun: boolean
  readonly leaderboard: readonly LeaderboardEntry[]
}

export type DomainEvent =
  | { readonly type: 'run-started' }
  | { readonly type: 'wave-started'; readonly wave: number; readonly isFirstWave: boolean }
  | { readonly type: 'crates-wrapped'; readonly wave: number }
  | { readonly type: 'drift-started'; readonly wave: number; readonly tempo: DriftTempo }
  | { readonly type: 'drift-tempo-changed'; readonly wave: number; readonly tempo: DriftTempo }
  | { readonly type: 'pick-phase-started'; readonly wave: number; readonly pickDurationMs: number }
  | {
      readonly type: 'crate-picked'
      readonly crateId: string
      readonly content: CrateContent
      readonly pickIndex: number
      readonly pointsAwarded: number
      readonly position: { readonly x: number; readonly z: number }
      readonly rescuedCount: number
    }
  | { readonly type: 'final-stretch'; readonly rescuedCount: number }
  | { readonly type: 'xray-charge-ready'; readonly charges: number }
  | { readonly type: 'xray-activated'; readonly durationMs: number; readonly source: 'scan' | 'overclock' }
  | { readonly type: 'overclock-activated'; readonly livesRemaining: number; readonly bonusMs: number }
  | { readonly type: 'bug-hit'; readonly livesRemaining: number; readonly position: { readonly x: number; readonly z: number } }
  | { readonly type: 'wave-cleared'; readonly wave: number; readonly flawless: boolean; readonly streak: number; readonly bonusPoints: number }
  | { readonly type: 'countdown-tick'; readonly secondsLeft: number }
  | { readonly type: 'run-ended'; readonly reason: Exclude<EndReason, null>; readonly score: number; readonly rescuedCount: number; readonly elapsedMs: number }
  | { readonly type: 'leaderboard-updated'; readonly entries: readonly LeaderboardEntry[] }
  | { readonly type: 'reset-to-title' }

export type BoothBroadcastMessage =
  | { readonly type: 'leaderboard-updated'; readonly entries: readonly LeaderboardEntry[] }
  | {
      readonly type: 'live-run-status'
      readonly phase: GamePhaseName
      readonly wave: number
      readonly rescuedCount: number
      readonly totalTools: number
      readonly score: number
      readonly lives: number
      readonly elapsedMs: number
    }
