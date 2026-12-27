import postgres from 'postgres'
import { createApi } from '../server/scoreApi.js'

declare const process: { env: { DATABASE_URL?: string } }

let handler: ReturnType<typeof createApi> | undefined

export default {
  async fetch(request: Request) {
    const url = process.env.DATABASE_URL
    if (!url) return new Response(null, { status: 503 })
    handler ??= createApi(postgres(url, { max: 3, idle_timeout: 15, connect_timeout: 5 }))
    return handler(request)
  },
}
