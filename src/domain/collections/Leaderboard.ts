import type { LeaderboardEntry } from '../types'

const MAX_LEADERBOARD_ENTRIES = 10

function compareEntries(left: LeaderboardEntry, right: LeaderboardEntry): number {
  if (right.collectionPercent !== left.collectionPercent) {
    return right.collectionPercent - left.collectionPercent
  }
  if (right.score !== left.score) {
    return right.score - left.score
  }
  return left.elapsedMs - right.elapsedMs
}

export class Leaderboard {
  private readonly _entries: readonly LeaderboardEntry[]

  private constructor(entries: readonly LeaderboardEntry[]) {
    this._entries = entries
  }

  static empty(): Leaderboard {
    return new Leaderboard([])
  }

  static fromEntries(entries: readonly LeaderboardEntry[]): Leaderboard {
    const sorted = [...entries].sort(compareEntries).slice(0, MAX_LEADERBOARD_ENTRIES)
    return new Leaderboard(sorted)
  }

  add(entry: LeaderboardEntry): Leaderboard {
    const next = [...this._entries, entry]
      .sort(compareEntries)
      .slice(0, MAX_LEADERBOARD_ENTRIES)
    return new Leaderboard(next)
  }

  entries(): readonly LeaderboardEntry[] {
    return this._entries
  }
}
