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

it('limits each client independently and resets at one minute', async () => {
  const sql = postgres({ host: '127.0.0.1' })
  const api = createApi(sql)
  const request = new Request(url, { method: 'DELETE' })
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000)
  try {
    for (let n = 1; n <= 120; n++) expect((await api(request, 'a')).status).toBe(405)
    clock.mockReturnValue(60999)
    expect((await api(request, 'a')).status).toBe(429)
    expect((await api(request, 'b')).status).toBe(405)
    clock.mockReturnValue(61000)
    expect((await api(request, 'a')).status).toBe(405)
  } finally {
    clock.mockRestore()
    await sql.end()
  }
})

async function withRuns(check: (sql: postgres.Sql) => Promise<void>) {
  const name = 'test_' + crypto.randomUUID().replaceAll('-', '')
  const sql = postgres({
    host: '127.0.0.1', port: Number(port), database: 'postgres', user: 'vault',
    connection: { search_path: name, lock_timeout: 500 }, onnotice: () => {},
  })
  const namespace = sql(name)
  try {
    await sql`create schema ${namespace}`
    await sql.unsafe(schema)
    await check(sql)
  } finally {
    await sql`drop schema if exists ${namespace} cascade`
    await sql.end()
  }
}

it('rejects POST requests that include a body', async () => {
  const sql = postgres({ host: '127.0.0.1' })
  try {
    const response = await createApi(sql)(new Request(url, { method: 'POST', body: '{}' }))
    expect(response.status).toBe(400)
  } finally {
    await sql.end()
  }
})

it.runIf(port)('logs only a safe operation and category for a missing table', () => withRuns(async sql => {
  await sql`drop table ranked_runs`
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const response = await createApi(sql)(new Request(url))
    expect(response.status).toBe(503)
    expect(log.mock.calls).toEqual([['scores', 'GET', 'missing-table']])
  } finally {
    log.mockRestore()
  }
}))

it.runIf(port)('limits expiry cleanup and skips locked tickets', () => withRuns(async sql => {
  await sql`insert into ranked_runs (seed, issued_at)
    select n, now() - interval '17 minutes' + n * interval '1 second' from generate_series(1, 40) n`
  await sql.begin(async tx => {
    await tx.unsafe('select token from ranked_runs where seed = 1 for update')
    const issued = await createApi(sql)(new Request(url, { method: 'POST' }))
    expect(issued.status).toBe(201)
    const remaining = await sql`select seed from ranked_runs where issued_at < now() - interval '15 minutes'`
    expect(remaining).toHaveLength(8)
    expect(remaining.some(row => row.seed === 1)).toBe(true)
  })
}))

it.runIf(port)('lists only ten results by percentage, score and fastest time', () => withRuns(async sql => {
  await sql`insert into ranked_runs (seed, id, initials, collection_percent, score, elapsed_ms)
    select n, gen_random_uuid(), n::text, case when n = 1 then 95 else 90 end,
      case when n = 2 then 500 else 200 end, 20000 - n from generate_series(1, 12) n`
  const response = await createApi(sql)(new Request(url))
  const entries: { initials: string }[] = await response.json()
  expect(entries.map(entry => entry.initials)).toEqual(['1', '2', '12', '11', '10', '9', '8', '7', '6', '5'])
}))

it.runIf(port)('rejects fabricated scores and publishes a verified run exactly once', () =>
  withRuns(async sql => {
    const api = createApi(sql)
    const emptyBody = new ReadableStream<Uint8Array>({ start(controller) { controller.close() } })
    const issued = await api(new Request(url, { method: 'POST', body: emptyBody, duplex: 'half' } as RequestInit))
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
  }))
