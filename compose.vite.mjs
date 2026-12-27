import { defineConfig } from 'vite'
import scores from './api/scores.ts'

function scoreRequest(req) {
  const headers = new Headers()
  for (const key of ['authorization', 'content-type']) {
    if (req.headers[key]) headers.set(key, req.headers[key])
  }
  const init = { method: req.method, headers }
  if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
    init.body = req
    init.duplex = 'half'
  }
  return new Request(`http://localhost${req.url}`, init)
}

async function serveScores(req, res) {
  let request
  try {
    request = scoreRequest(req)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return res.writeHead(400).end()
  }
  const response = await scores.fetch(request)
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
        if (req.url.split('?')[0] !== '/api/scores') return next()
        serveScores(req, res).catch(() => handlerFailure(req, res))
      })
    },
  }],
})
