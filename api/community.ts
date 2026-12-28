import postgres from 'postgres'
import { createCommunityApi } from '../server/communityApi.js'

declare const process: { env: { DATABASE_URL?: string; VERCEL?: string } }

let handler: ReturnType<typeof createCommunityApi> | undefined

export default {
  async fetch(request: Request) {
    const url = process.env.DATABASE_URL
    if (!url) return new Response(null, { status: 503 })
    handler ??= createCommunityApi(postgres(url, { max: 3, idle_timeout: 15, connect_timeout: 5 }))
    const client = process.env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for') : null
    return handler(request, client || 'local')
  },
}
