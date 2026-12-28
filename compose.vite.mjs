import { defineConfig } from 'vite'
import scores from './api/scores.ts'
import community from './api/community.ts'

const routes = new Map([
  ['/api/scores', scores],
  ['/api/community', community],
])

function apiRequest(req, api) {
  const headers = new Headers()
  const allowed = api === scores ? ['authorization', 'content-type'] : ['x-rescue-id']
  for (const key of allowed) {
    if (req.headers[key]) headers.set(key, req.headers[key])
  }
  const init = { method: req.method, headers }
  if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
    init.body = req
    init.duplex = 'half'
  }
  return new Request(`http://localhost${req.url}`, init)
}

async function serve(req, res, api) {
  let request
  try {
    request = apiRequest(req, api)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return res.writeHead(400).end()
  }
  const response = await api.fetch(request)
  const body = Buffer.from(await response.arrayBuffer())
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(body)
}

function handlerFailure(req, res) {
  console.error('local-scores', req.method, 'handler failure')
  if (res.headersSent) return res.destroy()
  res.writeHead(500).end()
}

export default defineConfig({
  plugins: [{
    name: 'local-scores',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const api = routes.get(req.url.split('?')[0])
        if (!api) return next()
        serve(req, res, api).catch(() => handlerFailure(req, res))
      })
    },
  }],
})
