import { defineConfig } from 'vite'
import scores from './api/scores.ts'

async function serveScores(req, res) {
  const headers = new Headers()
  for (const key of ['authorization', 'content-type']) {
    if (req.headers[key]) headers.set(key, req.headers[key])
  }
  const init = { method: req.method, headers }
  if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
    init.body = req
    init.duplex = 'half'
  }
  const response = await scores.fetch(new Request('http://localhost/api/scores', init))
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}

export default defineConfig({
  plugins: [{
    name: 'local-scores',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url.split('?')[0] !== '/api/scores') return next()
        serveScores(req, res).catch(() => res.writeHead(400).end())
      })
    },
  }],
})
