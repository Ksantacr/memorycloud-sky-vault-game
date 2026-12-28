import postgres from 'postgres'
import { expect, it } from 'vitest'
import { createCommunityApi } from '../../server/communityApi'
import schema from '../../server/community.sql?raw'

const port = import.meta.env.VAULT_TEST_PORT
const url = 'http://localhost/api/community'

it.runIf(port)('counts concurrent anonymous rescues once and needs no score tables', async () => {
  const name = 'test_' + crypto.randomUUID().replaceAll('-', '')
  const sql = postgres({
    host: '127.0.0.1', port: Number(port), database: 'postgres', user: 'vault',
    connection: { search_path: name }, onnotice: () => {},
  })
  const api = createCommunityApi(sql)
  const send = (id: string) => api(new Request(url, { method: 'PUT', headers: { 'X-Rescue-Id': id } }))
  try {
    await sql`create schema ${sql(name)}`
    await sql.unsafe(schema)
    const id = crypto.randomUUID()
    const replies = await Promise.all([send(id), send(id), send(crypto.randomUUID())])
    expect(replies.map(reply => reply.status)).toEqual([200, 200, 200])
    const emptyBody = new ReadableStream<Uint8Array>({ start(controller) { controller.close() } })
    const emptyStreamReply = await api(new Request(url, {
      method: 'PUT', headers: { 'X-Rescue-Id': id }, body: emptyBody, duplex: 'half',
    } as RequestInit))
    expect(emptyStreamReply.status).toBe(200)
    const withBodyReply = await api(new Request(url, {
      method: 'PUT', headers: { 'X-Rescue-Id': id }, body: 'x',
    }))
    expect(withBodyReply.status).toBe(400)
    expect((await send('1000')).status).toBe(400)
    expect(await (await send(id)).json()).toEqual({ total: 2 })
    expect(await (await api(new Request(url))).json()).toEqual({ total: 2 })
  } finally {
    await sql`drop schema if exists ${sql(name)} cascade`
    await sql.end()
  }
})
