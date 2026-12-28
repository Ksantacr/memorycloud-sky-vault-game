import { expect, it } from 'vitest'
import { hasRequestBody } from '../../server/requestBody'

const url = 'http://localhost/api/community'

function streamRequest(method: string, body: ReadableStream<Uint8Array>): Request {
  return new Request(url, { method, body, duplex: 'half' } as RequestInit)
}

it('treats bodyless requests as empty', async () => {
  expect(await hasRequestBody(new Request(url, { method: 'PUT' }))).toBe(false)
})

it('treats an immediately closed ReadableStream as empty', async () => {
  const body = new ReadableStream<Uint8Array>({ start(controller) { controller.close() } })
  expect(await hasRequestBody(streamRequest('PUT', body))).toBe(false)
})

it('treats a ReadableStream emitting only empty chunks as empty', async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(0))
      controller.close()
    },
  })
  expect(await hasRequestBody(streamRequest('POST', body))).toBe(false)
})

it('detects non-empty string bodies', async () => {
  expect(await hasRequestBody(new Request(url, { method: 'PUT', body: 'x' }))).toBe(true)
})

it('detects non-empty streamed bodies and cancels the stream', async () => {
  let cancelled = false
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([1]))
    },
    cancel() {
      cancelled = true
    },
  })
  expect(await hasRequestBody(streamRequest('POST', body))).toBe(true)
  expect(cancelled).toBe(true)
})

it('treats positive Content-Length headers as non-empty', async () => {
  const request = new Request(url, { method: 'PUT', headers: { 'content-length': '4' } })
  expect(await hasRequestBody(request)).toBe(true)
})
