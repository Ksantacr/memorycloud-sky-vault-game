import type { Sql } from 'postgres'
import { clientQuota } from './clientQuota.js'
import { hasRequestBody } from './requestBody.js'

const RECEIPT = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-)4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i

export function createCommunityApi(sql: Sql) {
  const allowWrite = clientQuota()
  return async (request: Request, client = 'local'): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'PUT') return new Response(null, { status: 405 })
    try {
      if (request.method === 'PUT') {
        if (!allowWrite(client)) return new Response(null, { status: 429 })
        const id = request.headers.get('x-rescue-id') ?? ''
        if (!RECEIPT.test(id) || await hasRequestBody(request)) return new Response(null, { status: 400 })
        await sql`insert into community_rescues (receipt) values (${id}) on conflict do nothing`
      }
      const [row] = await sql`select count(*)::int as total from community_rescues`
      return Response.json({ total: row.total }, { headers: { 'Cache-Control': 'no-store' } })
    } catch {
      console.error('community', request.method, 'database unavailable')
      return new Response(null, { status: 503 })
    }
  }
}
