import postgres from 'postgres'
import { expect, it, vi } from 'vitest'
import scores from '../../api/scores'
import { createApi } from '../../server/scoreApi'
import { createSeededRandom, MemoryCloudSession } from '../../src/application/MemoryCloudSession'
import schema from '../../server/runs.sql?raw'

const port = import.meta.env.VAULT_TEST_PORT
const url = 'http://localhost/api/scores'

it('fails closed without a configured database', async () => {
  vi.stubEnv('DATABASE_URL', undefined)
  try {
    expect((await scores.fetch(new Request(url))).status).toBe(503)
  } finally {
    vi.unstubAllEnvs()
  }
})

it.runIf(port)('rejects fabricated scores and publishes a verified run exactly once', async () => {
  const name = 'test_' + crypto.randomUUID().replaceAll('-', '')
  const sql = postgres({
    host: '127.0.0.1', port: Number(port), database: 'postgres', user: 'vault',
    connection: { search_path: name }, onnotice: () => {},
  })
  const namespace = sql(name)
  try {
    await sql`create schema ${namespace}`
    await sql.unsafe(schema)
    const api = createApi(sql)
    const issued = await api(new Request(url, { method: 'POST' }))
    expect(issued.status).toBe(201)
    const { token, seed } = await issued.json()
    const game = new MemoryCloudSession({
      random: createSeededRandom(seed), leaderboardRepository: { load: () => [], save: () => {} },
    })
    game.startRun()
    game.advanceDeterministic(8000)
    const crateId = game.getViewState().crates.find(c => c.content.kind === 'collectible')!.id
    game.pickCrate(crateId)
    game.advanceDeterministic(8000)
    const run = { initials: 'ABC', actions: [{ atMs: 8000, crateId }], endMs: game.getViewState().elapsedMs }
    const submit = (body: unknown) => api(new Request(url, {
      method: 'PUT', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }))
    const list = async () => (await api(new Request(url))).json()
    expect((await submit(run)).status).toBe(422)
    await sql`update ranked_runs set issued_at = now() - interval '30 seconds'`
    expect((await submit({ ...run, score: 99999 })).status).toBe(422)
    expect((await submit('x'.repeat(20000))).status).toBe(413)
    expect(await list()).toEqual([])
    const results = await Promise.all([submit(run), submit(run)])
    expect(results.map(r => r.status).sort()).toEqual([201, 409])
    const saved = await results.find(r => r.ok)!.json()
    expect(saved).toEqual({
      id: expect.any(String), initials: 'ABC', score: 200, collectionCount: 1,
      collectionPercent: 5, wavesSurvived: 1, elapsedMs: run.endMs, recordedAt: expect.any(String),
    })
    expect(saved.id).not.toBe(token)
    expect(await list()).toEqual([saved])
  } finally {
    await sql`drop schema if exists ${namespace} cascade`
    await sql.end()
  }
})
