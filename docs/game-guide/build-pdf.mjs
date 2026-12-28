// Renders game-guide.html to MemoryCloud-Game-Guide.pdf using Playwright Chromium.
// Usage: node docs/game-guide/build-pdf.mjs
import { chromium } from '@playwright/test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const dir = path.dirname(fileURLToPath(import.meta.url))
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(pathToFileURL(path.join(dir, 'game-guide.html')).href, { waitUntil: 'load' })
await page.pdf({
  path: path.join(dir, 'MemoryCloud-Game-Guide.pdf'),
  format: 'A4',
  printBackground: true,
  preferCSSPageSize: true,
})
await browser.close()
console.log('PDF written')
