import { expect, test, type Page } from '@playwright/test'

const PICK_AT_MS = 8000

async function startRun(page: Page, path = '/') {
  await page.goto(path)
  await page.getByTestId('btn-play').click()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await page.getByTestId('btn-start').click()
}

async function save(page: Page) {
  await page.getByTestId('input-initials').fill('T4X', { timeout: 70_000 })
  await page.getByTestId('btn-save-score').click()
}

test('a real accepted pick replays and saves on the local scores API', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const now = Date.now()
  await page.clock.install({ time: now })
  await page.clock.pauseAt(now + 60_000)
  const ticket = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/api/scores'))
  await startRun(page, '/?testClock=1')
  expect((await ticket).status()).toBe(201)
  await expect.poll(() => page.evaluate(() => window.__memoryCloudTelemetry!.getState().phase)).toBe('reveal')
  const started = performance.now()
  await page.evaluate(ms => window.__memoryCloudTelemetry!.advanceMs!(ms), PICK_AT_MS)
  const { id, point } = await page.evaluate(() => {
    const game = window.__memoryCloudTelemetry!
    const crate = game.getState().crates.find(c => c.content.kind === 'collectible')!
    return { id: crate.id, point: game.getCrateScreenPosition(crate.id)! }
  })
  await page.mouse.click(point.x, point.y)
  const endMs = await page.evaluate(() => {
    const game = window.__memoryCloudTelemetry!
    game.advanceMs!(game.getState().phaseRemainingMs)
    return game.getState().elapsedMs
  })
  // PostgreSQL measures real ticket age even while the browser clock is paused.
  const remainingMs = endMs - (performance.now() - started)
  if (remainingMs > 0) await new Promise(resolve => setTimeout(resolve, remainingMs))
  const result = page.waitForResponse(r => r.request().method() === 'PUT')
  await save(page)
  const response = await result
  expect(response.status()).toBe(201)
  const body = response.request().postDataJSON()
  expect(body).toEqual({ initials: 'T4X', endMs, actions: [{ crateId: id, atMs: PICK_AT_MS }] })
  expect(await response.json()).toMatchObject({ initials: 'T4X', elapsedMs: body.endMs, collectionCount: 1 })
  await expect(page.getByTestId('saved-notice')).toContainText('Verified')
  expect(errors).toEqual([])
})

test('ticket failure keeps play and saving local', async ({ page }) => {
  const methods: string[] = []
  await page.route('**/api/scores', route => {
    methods.push(route.request().method())
    return route.fulfill({ status: 503 })
  })
  await startRun(page, '/?testClock=1')
  await page.waitForFunction(() => window.__memoryCloudTelemetry?.getState().phase !== 'title')
  await page.evaluate(() => window.__memoryCloudTelemetry!.advanceMs!(16000))
  await save(page)
  await expect(page.getByTestId('saved-notice')).toContainText('Saved to Leaderboard!')
  await expect(page.getByTestId('end-leaderboard').locator('.lb-initials')).toHaveText(['T4X'])
  expect(methods.filter(m => m !== 'GET')).toEqual(['POST'])
})

test('failed submission keeps the local entry and replay starts directly with a fresh ticket', async ({ page }) => {
  const methods: string[] = []
  await page.route('**/api/scores', route => {
    methods.push(route.request().method())
    if (route.request().method() === 'POST') return route.continue()
    return route.fulfill({ status: 503 })
  })
  await startRun(page, '/?testClock=1')
  await page.waitForFunction(() => window.__memoryCloudTelemetry?.getState().phase !== 'title')
  await page.evaluate(() => window.__memoryCloudTelemetry!.advanceMs!(16000))
  await save(page)
  await expect(page.getByTestId('saved-notice')).toContainText('Saved locally · Online leaderboard unreachable')
  await expect(page.getByTestId('end-leaderboard')).toContainText('T4X')
  await page.getByTestId('btn-play-again').click()
  await expect.poll(() => page.evaluate(() => window.__memoryCloudTelemetry!.getState().phase)).toBe('reveal')
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByTestId('intro-modal')).toBeHidden()
  expect(methods.filter(m => m !== 'GET')).toEqual(['POST', 'PUT', 'POST'])
})
