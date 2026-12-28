import type { Sql } from 'postgres'
import { TICKET_LIFETIME_MS, verifyRun } from './verifyRun.js'

function reply(status: number, body: unknown = null) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function issue(sql: Sql) {
  const seed = crypto.getRandomValues(new Int32Array(1))[0]
  const [ticket] = await sql`
    with expired as (
      select token from ranked_runs
      where id is null and issued_at < now() - ${TICKET_LIFETIME_MS} * interval '1 millisecond'
      order by issued_at limit 32 for update skip locked
    ), cleanup as (
      delete from ranked_runs using expired where ranked_runs.token = expired.token
    )
    insert into ranked_runs (seed) values (${seed}) returning token, seed`
  return reply(201, ticket)
}

async function top(sql: Sql) {
  const rows = await sql`
    select id, initials, score, elapsed_ms as "elapsedMs", collection_count as "collectionCount",
      collection_percent as "collectionPercent", waves_survived as "wavesSurvived", recorded_at as "recordedAt"
    from ranked_runs where id is not null
    order by collection_percent desc, score desc, elapsed_ms, recorded_at, id limit 10`
  return reply(200, rows)
}

async function readTranscript(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return reply(400)
  const bytes = new Uint8Array(16384)
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > bytes.length) {
      await reader.cancel()
      return reply(413)
    }
    bytes.set(value, size)
    size += value.length
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size))) as unknown
  } catch {
    return reply(400)
  }
}

async function submit(sql: Sql, request: Request) {
  const auth = request.headers.get('authorization') ?? ''
  const token = /^Bearer ([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i.exec(auth)?.[1]
  if (!token) return reply(401)
  const media = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (media !== 'application/json') return reply(415)
  const input = await readTranscript(request)
  if (input instanceof Response) return input
  const [row] = await sql`select seed, issued_at, id, now() as received from ranked_runs where token = ${token}`
  if (!row) return reply(401)
  if (row.id) return reply(409)
  const ticket = { seed: row.seed, issuedAtMs: row.issued_at.getTime() }
  const score = verifyRun(ticket, input, row.received.getTime())
  if (!score) return reply(422)

  // The conditional update claims the ticket and stores the entire result in one write.
  const [saved] = await sql`
    update ranked_runs set id = gen_random_uuid(), initials = ${score.initials},
      score = ${score.score}, elapsed_ms = ${score.elapsedMs}, collection_count = ${score.collectionCount},
      collection_percent = ${score.collectionPercent}, waves_survived = ${score.wavesSurvived},
      recorded_at = ${score.recordedAt}
    where token = ${token} and id is null returning id`
  if (!saved) return reply(409)
  return reply(201, { id: saved.id, ...score })
}

function errorCategory(error: unknown) {
  if (!(error instanceof Error) || !('code' in error)) return 'unexpected'
  if (error.code === '42P01') return 'missing-table'
  if (typeof error.code !== 'string') return 'unexpected'
  if (/^(08|ECONN|ETIMEDOUT|CONNECTION_|CONNECT_TIMEOUT|ENOTFOUND)/.test(error.code)) return 'connection'
  return 'database'
}

export function clientQuota() {
  const counts = new Map<string, number>()
  let resetAt = 0
  return (client: string) => {
    const now = Date.now()
    if (now >= resetAt) {
      resetAt = now + 60_000
      counts.clear()
    }
    const count = counts.get(client) ?? 0
    if (count >= 120 || (count === 0 && counts.size >= 4096)) return false
    counts.set(client, count + 1)
    return true
  }
}

export function createApi(sql: Sql) {
  const allow = clientQuota()
  return async (request: Request, client = 'local'): Promise<Response> => {
    if (!allow(client)) return reply(429)
    try {
      if (request.method === 'GET') return await top(sql)
      if (request.method === 'PUT') return await submit(sql, request)
      if (request.method === 'POST' && !request.body) return await issue(sql)
      if (request.method === 'POST') return reply(400)
      return reply(405)
    } catch (error) {
      console.error('scores', request.method, errorCategory(error))
      return reply(503)
    }
  }
}
