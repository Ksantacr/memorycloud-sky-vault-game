import { expect, test, type Page } from '@playwright/test'

async function intro(page: Page, path = '/') {
  await page.goto(path)
  await page.getByTestId('btn-play').click()
  await page.getByRole('checkbox', { name: /online/i }).check({ timeout: 5000 })
  await page.getByTestId('btn-start').click()
}

async function save(page: Page) {
  await page.getByTestId('input-initials').fill('T4X', { timeout: 70_000 })
  await page.getByTestId('btn-save-score').click()
}

test('a real accepted pick replays and saves on the local scores API', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await intro(page)
  await page.waitForFunction(() => window.__memoryCloudTelemetry?.getState().phase === 'pick')
  const { id, point } = await page.evaluate(() => {
    const game = window.__memoryCloudTelemetry!
    const crate = game.getState().crates.find(c => c.content.kind === 'collectible')!
    return { id: crate.id, point: game.getCrateScreenPosition(crate.id)! }
  })
  await page.mouse.click(point.x, point.y)
  const result = page.waitForResponse(r => r.request().method() === 'PUT')
  await save(page)
  const response = await result
  expect(response.status()).toBe(201)
  const body = response.request().postDataJSON()
  expect(body).toEqual({ initials: 'T4X', endMs: expect.any(Number), actions: [{ crateId: id, atMs: expect.any(Number) }] })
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
  await intro(page, '/?testClock=1')
  await page.waitForFunction(() => window.__memoryCloudTelemetry?.getState().phase !== 'title')
  await page.evaluate(() => window.__memoryCloudTelemetry!.advanceMs!(16000))
  await save(page)
  await expect(page.getByTestId('saved-notice')).toContainText('Booth')
  expect(methods).toEqual(['POST'])
})

test('failed submission keeps the booth entry and replay requires fresh consent', async ({ page }) => {
  const methods: string[] = []
  await page.route('**/api/scores', route => {
    methods.push(route.request().method())
    if (route.request().method() === 'POST') return route.continue()
    return route.fulfill({ status: 503 })
  })
  await intro(page, '/?testClock=1')
  await page.waitForFunction(() => window.__memoryCloudTelemetry?.getState().phase !== 'title')
  await page.evaluate(() => window.__memoryCloudTelemetry!.advanceMs!(16000))
  await save(page)
  await expect(page.getByTestId('saved-notice')).toContainText('Online save unconfirmed')
  await expect(page.getByTestId('end-leaderboard')).toContainText('T4X')
  await page.getByTestId('btn-play-again').click()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByTestId('btn-start').click()
  await page.evaluate(() => window.__memoryCloudTelemetry!.advanceMs!(16000))
  await save(page)
  expect(methods).toEqual(['POST', 'PUT'])
})
