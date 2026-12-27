import { createServer, request } from 'node:http'
import { once } from 'node:events'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import config from '../../compose.vite.mjs'
import scores from '../../api/scores.ts'

const server = createServer()
let endpoint

beforeAll(async () => {
  config.plugins[0].configureServer({
    middlewares: { use: middleware => server.on('request', middleware) },
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  endpoint = `http://127.0.0.1:${server.address().port}/api/scores`
})

afterEach(() => vi.restoreAllMocks())
afterAll(() => { server.close() })

it('returns 400 for a GET with a body that Fetch cannot represent', async () => {
  const req = request(endpoint, { method: 'GET', headers: { 'content-length': '1' } })
  req.end('x')
  const [response] = await once(req, 'response')
  response.resume()
  expect(response.statusCode).toBe(400)
})

it('forwards repeated and encoded parameters and preserves the API response', async () => {
  vi.spyOn(scores, 'fetch').mockImplementation(async request =>
    new Response(request.url, { status: 422 }))
  const query = '?tag=a%2Bb&tag=c+d&empty='
  const response = await fetch(endpoint + query)
  expect(response.status).toBe(422)
  expect(await response.text()).toBe('http://localhost/api/scores' + query)
})

it('logs unexpected failures without leaking request or exception data', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(scores, 'fetch').mockRejectedValue(new Error('private details'))
  const response = await fetch(endpoint + '?token=secret')
  expect(response.status).toBe(500)
  expect(await response.text()).toBe('')
  expect(log.mock.calls).toEqual([['local-scores', 'GET', 'handler failure']])
})
