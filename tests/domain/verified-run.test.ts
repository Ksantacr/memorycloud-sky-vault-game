import { expect, it } from 'vitest'
import { createSeededRandom, MemoryCloudSession } from '../../src/application/MemoryCloudSession'
import { verifyRun } from '../../server/verifyRun'

const ticket = { seed: 42, issuedAtMs: 1_800_000_000_000 }
const now = ticket.issuedAtMs + 30_000

function lostRun() {
  const session = new MemoryCloudSession({
    random: createSeededRandom(ticket.seed),
    leaderboardRepository: { load: () => [], save: () => {} },
  })
  session.startRun()
  session.advanceDeterministic(8000)
  const crate = session.getViewState().crates.find(c => c.content.kind === 'collectible')!
  expect(session.pickCrate(crate.id)).toBe(true)
  session.advanceDeterministic(8000)
  const { elapsedMs: endMs, phase } = session.getViewState()
  expect(phase).toBe('gameover')
  return { initials: 'C9X', endMs, actions: [{ atMs: 8000, crateId: crate.id }] }
}

it('derives a lost run from a real pick and timestamps it on the server', () => {
  const run = lostRun()
  expect(verifyRun(ticket, run, now)).toEqual({
    initials: 'C9X',
    score: 200,
    elapsedMs: run.endMs,
    collectionCount: 1,
    collectionPercent: 5,
    wavesSurvived: 1,
    recordedAt: new Date(now).toISOString(),
  })
})

it('bounds replay work and rejects expired, faster-than-real-time or inconsistent input', () => {
  const run = lostRun()
  expect(verifyRun(ticket, run, ticket.issuedAtMs + run.endMs - 1)).toBeNull()
  expect(verifyRun(ticket, run, ticket.issuedAtMs + 901_000)).toBeNull()
  const pick = run.actions[0]
  for (const actions of [
    [{ ...pick, atMs: 8001 }],
    [{ ...pick, atMs: 10 }],
    [pick, pick],
    [pick, { atMs: 7800, crateId: 'w1-c0' }],
    [pick, { atMs: run.endMs + 10, crateId: 'w1-c0' }],
  ]) {
    expect(verifyRun(ticket, { ...run, actions }, now)).toBeNull()
  }
  expect(verifyRun(ticket, { ...run, endMs: 8010 }, now)).toBeNull()
  expect(verifyRun(ticket, { ...run, endMs: run.endMs + 10 }, now)).toBeNull()
})

it('rejects untrusted fields, malformed actions and invalid names rather than sanitizing them', () => {
  const valid = lostRun()
  for (const invalid of [
    { ...valid, score: 50000 },
    { ...valid, seed: ticket.seed },
    { ...valid, initials: 'x <' },
    { ...valid, actions: [null] },
    { ...valid, actions: [{ ...valid.actions[0], points: 800 }] },
    { ...valid, actions: [{ atMs: '8000', crateId: 'w1-c1' }] },
    null,
  ]) {
    expect(verifyRun(ticket, invalid, now)).toBeNull()
  }
})
