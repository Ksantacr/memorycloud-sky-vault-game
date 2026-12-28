import { createSeededRandom } from '../application/MemoryCloudSession'
import type { LeaderboardEntry } from '../domain/types'

const REPLAY_TICK_MS = 10

export function scoresEndpoint(path: unknown): string | undefined {
  if (typeof path !== 'string' || !/^\/(?![\/\\])/.test(path)) return
  const url = new URL(path, location.origin)
  if (url.origin === location.origin) return url.href
}

export async function fetchTopScores(endpoint: string): Promise<LeaderboardEntry[] | undefined> {
  try {
    const response = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(4000) })
    if (!response.ok) return
    const rows: unknown = await response.json()
    if (!Array.isArray(rows)) return
    return rows.map((row) => ({
      id: String(row.id),
      initials: String(row.initials),
      score: Number(row.score),
      elapsedMs: Number(row.elapsedMs),
      collectionCount: Number(row.collectionCount),
      collectionPercent: Number(row.collectionPercent),
      wavesSurvived: Number(row.wavesSurvived),
      recordedAt: new Date(row.recordedAt).toISOString(),
    }))
  } catch {
    return
  }
}

export class OnlineRun {
  private readonly actions: { atMs: number; crateId: string }[] = []
  private remainder = 0

  private constructor(
    private readonly endpoint: string,
    private readonly token: string,
    readonly random: ReturnType<typeof createSeededRandom>,
  ) {}

  static async open(endpoint: string): Promise<OnlineRun | undefined> {
    try {
      const response = await fetch(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
      })
      if (response.status !== 201) return
      const { token, seed } = await response.json()
      if (typeof token !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(token)) return
      if (!Number.isInteger(seed) || seed !== (seed | 0)) return
      return new OnlineRun(endpoint, token, createSeededRandom(seed))
    } catch {
      return
    }
  }

  // Carry partial frames forward so every accepted pick lands on a replay tick.
  ticks(deltaMs: number): number {
    this.remainder += deltaMs
    const whole = Math.floor(this.remainder / REPLAY_TICK_MS) * REPLAY_TICK_MS
    this.remainder -= whole
    return whole
  }

  record(crateId: string, atMs: number): void {
    this.actions.push({ crateId, atMs })
  }

  async submit(entry: LeaderboardEntry): Promise<boolean> {
    try {
      const response = await fetch(this.endpoint, {
        method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ initials: entry.initials, endMs: entry.elapsedMs, actions: this.actions }),
      })
      if (response.status !== 201) return false
      const saved = await response.json()
      return saved.initials === entry.initials && saved.elapsedMs === entry.elapsedMs && saved.score === entry.score
    } catch {
      return false
    }
  }
}
