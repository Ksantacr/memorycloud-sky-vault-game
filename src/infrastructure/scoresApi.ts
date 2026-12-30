import type { LeaderboardEntry } from '../domain/types'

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
