import { createSeededRandom, MemoryCloudSession } from '../src/application/MemoryCloudSession.js'
import type { LeaderboardEntry } from '../src/domain/types'

export interface RunTicket {
  readonly seed: number
  readonly issuedAtMs: number
}

export interface RunTranscript {
  readonly initials: string
  readonly endMs: number
  readonly actions: readonly { atMs: number; crateId: string }[]
}

type VerifiedScore = Omit<LeaderboardEntry, 'id'>

const MAX_ACTIONS = 180
const MAX_PLAY_MS = 600_000
export const TICKET_LIFETIME_MS = 900_000
const TICK_MS = 10

function replay(ticket: RunTicket, run: RunTranscript, now: number): VerifiedScore | null {
  const game = new MemoryCloudSession({
    random: createSeededRandom(ticket.seed),
    clock: { nowMs: () => now },
    leaderboardRepository: { load: () => [], save: () => {} },
  })
  game.startRun()
  let cursor = 0
  for (const action of run.actions) {
    game.advanceDeterministic(action.atMs - cursor)
    if (!game.pickCrate(action.crateId)) return null
    cursor = action.atMs
  }
  game.advanceDeterministic(run.endMs - cursor)
  const result = game.saveLeaderboardEntry(run.initials)
  if (!result || result.elapsedMs !== run.endMs) return null
  const { id: _localId, ...score } = result
  return score
}

function exactFields(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function isPick(value: unknown): boolean {
  if (!exactFields(value, ['atMs', 'crateId'])) return false
  if (!Number.isSafeInteger(value.atMs) || typeof value.crateId !== 'string') return false
  return /^w[1-9][0-9]{0,2}-c[0-7]$/.test(value.crateId)
}

function isTranscript(input: unknown): input is RunTranscript {
  if (!exactFields(input, ['initials', 'endMs', 'actions'])) return false
  if (typeof input.initials !== 'string' || !/^[A-Z0-9]{1,3}$/.test(input.initials)) return false
  if (!Number.isSafeInteger(input.endMs) || !Array.isArray(input.actions)) return false
  return input.actions.length <= MAX_ACTIONS && input.actions.every(isPick)
}

function validTimeline(run: RunTranscript, age: number): boolean {
  if (!Number.isSafeInteger(age) || age > TICKET_LIFETIME_MS) return false
  if (run.endMs <= 0 || run.endMs > Math.min(age, MAX_PLAY_MS)) return false
  if (run.endMs % TICK_MS !== 0) return false
  return run.actions.every(({ atMs }, index, picks) => {
    const previous = index === 0 ? 0 : picks[index - 1].atMs
    return atMs >= previous && atMs <= run.endMs && atMs % TICK_MS === 0
  })
}

export function verifyRun(ticket: RunTicket, input: unknown, now: number): VerifiedScore | null {
  if (!isTranscript(input)) return null
  if (!validTimeline(input, now - ticket.issuedAtMs)) return null
  return replay(ticket, input, now)
}
