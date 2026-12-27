import { describe, expect, it } from 'vitest'
import type { LeaderboardEntry } from '../../src/domain/types'
import {
  LEADERBOARD_STORAGE_KEY,
  LocalLeaderboardRepository,
  type StorageLike,
} from '../../src/infrastructure/storage/LocalLeaderboardRepository'

function createFakeStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('SecurityError: storage blocked')
    },
    setItem: () => {
      throw new Error('QuotaExceededError: storage blocked')
    },
  }
}

function makeEntry(overrides: Partial<LeaderboardEntry> & { id: string }): LeaderboardEntry {
  return {
    initials: 'DEV',
    collectionCount: 10,
    collectionPercent: 50,
    score: 1000,
    elapsedMs: 60000,
    wavesSurvived: 4,
    recordedAt: '2026-12-27T00:00:00.000Z',
    ...overrides,
  }
}

describe('LocalLeaderboardRepository', () => {
  it('persists and reloads top 10 entries sorted by percent, score, then elapsed time', () => {
    const storage = createFakeStorage()
    const repo = new LocalLeaderboardRepository(storage)

    const entries: LeaderboardEntry[] = [
      makeEntry({ id: 'slow-win', initials: 'SLW', collectionPercent: 100, collectionCount: 20, score: 5000, elapsedMs: 90000 }),
      makeEntry({ id: 'fast-win', initials: 'FST', collectionPercent: 100, collectionCount: 20, score: 5000, elapsedMs: 45000 }),
      makeEntry({ id: 'high-score-win', initials: 'TOP', collectionPercent: 100, collectionCount: 20, score: 6200, elapsedMs: 80000 }),
      ...Array.from({ length: 10 }, (_, idx) =>
        makeEntry({
          id: `run-${idx}`,
          initials: `R${idx}`,
          collectionPercent: 40 + idx,
          collectionCount: 8,
          score: 500 + idx * 100,
          elapsedMs: 70000,
        }),
      ),
    ]

    repo.save(entries)

    const reloaded = new LocalLeaderboardRepository(storage).load()
    expect(reloaded).toHaveLength(10)
    expect(reloaded[0]?.id).toBe('high-score-win')
    expect(reloaded[1]?.id).toBe('fast-win')
    expect(reloaded[2]?.id).toBe('slow-win')
    expect(reloaded[3]?.id).toBe('run-9')
    expect(reloaded[9]?.id).toBe('run-3')
  })

  it('recovers cleanly from corrupted JSON and drops malformed entries', () => {
    const corruptedRepo = new LocalLeaderboardRepository(
      createFakeStorage({ [LEADERBOARD_STORAGE_KEY]: '{not valid json' }),
    )
    expect(corruptedRepo.load()).toEqual([])

    const mixedPayload = JSON.stringify([
      makeEntry({ id: 'valid-a', collectionPercent: 80, score: 2200 }),
      { id: 'bad-percent', initials: 'BAD', collectionCount: 2, collectionPercent: 150, score: 900, elapsedMs: 1000, wavesSurvived: 1, recordedAt: '2026-12-27T00:00:00Z' },
      { id: '', initials: 'EMPTY', collectionCount: 2, collectionPercent: 10, score: 900, elapsedMs: 1000, wavesSurvived: 1, recordedAt: '2026-12-27T00:00:00Z' },
      null,
      'stray-string',
      makeEntry({ id: 'valid-b', collectionPercent: 95, score: 3100 }),
    ])
    const mixedRepo = new LocalLeaderboardRepository(
      createFakeStorage({ [LEADERBOARD_STORAGE_KEY]: mixedPayload }),
    )

    const loaded = mixedRepo.load()
    expect(loaded.map((entry) => entry.id)).toEqual(['valid-b', 'valid-a'])
  })

  it('falls back to in-memory storage when storage throws', () => {
    const repo = new LocalLeaderboardRepository(createThrowingStorage())
    expect(repo.load()).toEqual([])

    const saved = makeEntry({ id: 'mem-1', initials: 'MEM', collectionPercent: 75, score: 3400 })
    repo.save([saved])

    expect(repo.load()).toEqual([saved])
  })
})
