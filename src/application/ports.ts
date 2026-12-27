import type {
  BoothBroadcastMessage,
  DomainEvent,
  LeaderboardEntry,
} from '../domain/types'

export interface ClockPort {
  nowMs(): number
}

export interface RandomPort {
  next(): number
}

export interface LeaderboardRepository {
  load(): readonly LeaderboardEntry[]
  save(entries: readonly LeaderboardEntry[]): void
}

export interface BoardBroadcastPort {
  publish(message: BoothBroadcastMessage): void
  subscribe(handler: (message: BoothBroadcastMessage) => void): () => void
  dispose(): void
}

export type AudioUiState = 'on' | 'muted' | 'locked'

export interface AudioPort {
  unlock(): void
  setMuted(muted: boolean): void
  isMuted(): boolean
  isRunning(): boolean
  getUiState(): AudioUiState
  toggleMute(): boolean
  handleEvent(event: DomainEvent): void
  setDriftIntensity(tempo: 'slow' | 'fast', urgency: number): void
  getDiagnostics(): {
    readonly unlocked: boolean
    readonly muted: boolean
    readonly musicLoaded: boolean
    readonly currentTrack: string
    readonly sfxPlayedCount: number
    readonly oscillatorsStarted: number
  }
  dispose(): void
}

export type GameEventListener = (event: DomainEvent) => void
