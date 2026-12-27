import type { LeaderboardRepository } from '../../application/ports'
import type { LeaderboardEntry } from '../../domain/types'

export const LEADERBOARD_STORAGE_KEY = 'memorycloud.top10.v1'
const MAX_ENTRIES = 10

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null
    }
    const candidate = globalThis.localStorage
    if (candidate === undefined || candidate === null) {
      return null
    }
    return candidate
  } catch {
    return null
  }
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isFiniteInteger(value: unknown): value is number {
  return isFiniteNonNegative(value) && Number.isInteger(value)
}

function isValidEntry(candidate: unknown): candidate is LeaderboardEntry {
  if (typeof candidate !== 'object' || candidate === null) {
    return false
  }
  const record = candidate as Record<string, unknown>
  if (!isNonEmptyString(record.id) || !isNonEmptyString(record.initials)) {
    return false
  }
  if (!isNonEmptyString(record.recordedAt)) {
    return false
  }
  if (!isFiniteInteger(record.collectionCount) || !isFiniteInteger(record.wavesSurvived)) {
    return false
  }
  if (!isFiniteNonNegative(record.collectionPercent) || record.collectionPercent > 100) {
    return false
  }
  return isFiniteNonNegative(record.score) && isFiniteNonNegative(record.elapsedMs)
}

function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (b.collectionPercent !== a.collectionPercent) {
    return b.collectionPercent - a.collectionPercent
  }
  if (b.score !== a.score) {
    return b.score - a.score
  }
  return a.elapsedMs - b.elapsedMs
}

function normalizeEntries(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw.filter(isValidEntry).sort(compareEntries).slice(0, MAX_ENTRIES)
}

export class LocalLeaderboardRepository implements LeaderboardRepository {
  private readonly explicitStorage: StorageLike | undefined
  private inMemoryJson: string | null = null

  constructor(storage?: StorageLike) {
    this.explicitStorage = storage
  }

  load(): readonly LeaderboardEntry[] {
    const rawJson = this.readRawJson()
    if (rawJson === null) {
      return []
    }
    try {
      const parsed: unknown = JSON.parse(rawJson)
      return normalizeEntries(parsed)
    } catch {
      return []
    }
  }

  save(entries: readonly LeaderboardEntry[]): void {
    const normalized = normalizeEntries([...entries])
    const serialized = JSON.stringify(normalized)
    this.inMemoryJson = serialized

    const storage = this.getStorage()
    if (storage === null) {
      return
    }
    try {
      storage.setItem(LEADERBOARD_STORAGE_KEY, serialized)
    } catch {
      // Blocked or full storage: retain entries in memory for booth continuity.
    }
  }

  private readRawJson(): string | null {
    const storage = this.getStorage()
    if (storage === null) {
      return this.inMemoryJson
    }
    try {
      return storage.getItem(LEADERBOARD_STORAGE_KEY)
    } catch {
      return this.inMemoryJson
    }
  }

  private getStorage(): StorageLike | null {
    if (this.explicitStorage !== undefined) {
      return this.explicitStorage
    }
    return resolveDefaultStorage()
  }
}
