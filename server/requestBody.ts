async function streamHasBytes(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<boolean> {
  for (let reads = 0; reads < 8; reads++) {
    const { done, value } = await reader.read()
    if (done) return false
    if (value.byteLength === 0) continue
    await reader.cancel()
    return true
  }
  await reader.cancel()
  return true
}

export async function hasRequestBody(request: Request): Promise<boolean> {
  if (Number(request.headers.get('content-length')) > 0) {
    await request.body?.cancel()
    return true
  }
  const reader = request.body?.getReader()
  if (!reader) return false
  try {
    return await streamHasBytes(reader)
  } finally {
    reader.releaseLock()
  }
}
