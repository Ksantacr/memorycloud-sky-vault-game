import { expect, test, type Page } from '@playwright/test'

interface TelemetryCrate {
  readonly id: string
  readonly content: {
    readonly kind: 'collectible' | 'coin' | 'time' | 'bug'
    readonly toolId?: string
  }
  readonly isOpen: boolean
  readonly isPicked: boolean
  readonly position: {
    readonly x: number
    readonly z: number
  }
}

interface TelemetryState {
  readonly phase: string
  readonly endReason: string | null
  readonly wave: number
  readonly lives: number
  readonly maxLives: number
  readonly score: number
  readonly elapsedMs: number
  readonly phaseRemainingMs: number
  readonly driftTempo: 'slow' | 'fast'
  readonly driftProgress: number
  readonly xRayCharges: number
  readonly xRayRemainingMs: number
  readonly canActivateXRay: boolean
  readonly rescuedToolIds: readonly string[]
  readonly totalTools: number
  readonly collectionPercent: number
  readonly crates: readonly TelemetryCrate[]
  readonly entrySavedForRun: boolean
}

interface CrateScreenPos {
  readonly x: number
  readonly y: number
  readonly visible: boolean
}

interface ErrorTracker {
  readonly pageErrors: string[]
  readonly consoleErrors: string[]
  readonly blockedRequests: string[]
}

test.describe.configure({ mode: 'serial' })

declare const process: { env: { VAULT_GLOBAL_E2E?: string } }

test('Global Vault counts a disconnected rescue across browsers without score opt-in', async ({ page, browser }) => {
  test.skip(process.env.VAULT_GLOBAL_E2E !== '1', 'Requires the isolated local community API')
  test.setTimeout(90_000)
  const host = 'http://127.0.0.1:4176/'
  const board = await browser.newPage()
  const scores: string[] = []
  page.on('request', request => {
    if (request.url().includes('/api/scores') && request.method() !== 'GET') scores.push(request.url())
  })
  await board.goto(host + '?view=board')
  const meter = board.getByTestId('community-vault')
  await expect(meter).toContainText('Cloud9 Global Vault')
  const initial = await (await page.request.get(host + 'api/community')).json()
  await expect(meter).toContainText(initial.total.toLocaleString('en-US') + ' / 1,000')
  await page.goto(host + '?seed=42&testClock=1')
  await page.getByTestId('btn-play').click()
  await page.getByTestId('btn-start').click()
  const state = await advanceUntilPhase(page, 'pick')
  await page.route('**/api/community', route => route.abort())
  await clickCrateOnCanvas(page, state.crates.find(c => c.content.kind === 'collectible')!.id)
  expect((await getState(page)).rescuedToolIds).toHaveLength(1)
  await page.unroute('**/api/community')
  await page.route('**/api/community', route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 429 })
    : route.continue())
  await page.reload()
  const player = page.locator('[data-testid=community-vault]:visible')
  await expect(player).toContainText('1 pending')
  await expect(player).toContainText('Retrying')
  await expect(player).toContainText(initial.total.toLocaleString('en-US') + ' / 1,000')
  await page.unroute('**/api/community')
  const updated = (initial.total + 1).toLocaleString('en-US') + ' / 1,000'
  await expect(meter).toContainText(updated, { timeout: 20000 })
  await expect(player).toContainText(updated)
  await expect(player).not.toContainText('pending')
  await expect(player).toContainText('Anonymous · ')
  const replays: string[] = []
  page.on('request', request => {
    if (request.method() === 'PUT' && request.url().endsWith('/api/community')) replays.push(request.url())
  })
  await page.reload()
  await expect(player).toContainText(updated)
  await expect(player).not.toContainText('pending')
  expect(replays).toEqual([])
  expect(scores).toEqual([])
  await board.close()
})

async function setupOfflineAndErrorTracking(page: Page): Promise<ErrorTracker> {
  const tracker: ErrorTracker = {
    pageErrors: [],
    consoleErrors: [],
    blockedRequests: [],
  }

  page.on('pageerror', (error) => {
    tracker.pageErrors.push(error.message)
  })

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      tracker.consoleErrors.push(msg.text())
    }
  })

  await page.route('**/*', (route) => {
    const rawUrl = route.request().url()
    let parsed: URL
    try {
      parsed = new URL(rawUrl)
    } catch {
      tracker.blockedRequests.push(rawUrl)
      return route.abort()
    }

    if (
      parsed.protocol === 'data:' ||
      parsed.protocol === 'blob:' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return route.continue()
    }

    tracker.blockedRequests.push(rawUrl)
    return route.abort()
  })

  return tracker
}

function assertCleanTracker(tracker: ErrorTracker): void {
  expect(tracker.blockedRequests, 'External network requests must be zero').toEqual([])
  expect(tracker.pageErrors, 'Page errors must be zero').toEqual([])
  expect(tracker.consoleErrors, 'Console errors must be zero').toEqual([])
}

async function waitFrames(page: Page, count = 1): Promise<void> {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n
        const step = (): void => {
          left -= 1
          if (left <= 0) {
            resolve()
            return
          }
          requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    count,
  )
}

async function getState(page: Page): Promise<TelemetryState> {
  return page.evaluate(() => {
    const telemetry = (window as unknown as { __memoryCloudTelemetry?: { getState: () => TelemetryState } })
      .__memoryCloudTelemetry
    if (!telemetry) {
      throw new Error('Telemetry is not mounted')
    }
    return telemetry.getState()
  })
}

async function advanceMs(page: Page, ms: number): Promise<TelemetryState> {
  return page.evaluate((delta) => {
    const telemetry = (
      window as unknown as {
        __memoryCloudTelemetry?: {
          advanceMs?: (d: number) => void
          getState: () => TelemetryState
        }
      }
    ).__memoryCloudTelemetry
    if (!telemetry?.advanceMs) {
      throw new Error('Deterministic test clock is not enabled')
    }
    telemetry.advanceMs(delta)
    return telemetry.getState()
  }, ms)
}

async function advanceUntilPhase(page: Page, targetPhase: string, maxSteps = 20): Promise<TelemetryState> {
  let state = await getState(page)
  for (let i = 0; i < maxSteps && state.phase !== targetPhase; i += 1) {
    const step = state.phaseRemainingMs > 0 ? state.phaseRemainingMs + 25 : 100
    state = await advanceMs(page, step)
  }
  expect(state.phase).toBe(targetPhase)
  return state
}

async function getCrateScreenPos(page: Page, crateId: string): Promise<CrateScreenPos | null> {
  return page.evaluate((id) => {
    const telemetry = (
      window as unknown as {
        __memoryCloudTelemetry?: {
          getCrateScreenPosition: (cid: string) => CrateScreenPos | null
        }
      }
    ).__memoryCloudTelemetry
    return telemetry ? telemetry.getCrateScreenPosition(id) : null
  }, crateId)
}

async function clickCrateOnCanvas(page: Page, crateId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) {
      await waitFrames(page, 1)
    }
    const pos = await getCrateScreenPos(page, crateId)
    expect(pos, `Screen position missing for crate ${crateId}`).not.toBeNull()
    expect(pos!.visible, `Crate ${crateId} not visible on screen`).toBe(true)

    await page.mouse.click(pos!.x, pos!.y)
    const after = await getState(page)
    const target = after.crates.find((c) => c.id === crateId)
    if (target === undefined || target.isPicked || after.phase !== 'pick') {
      return
    }
  }
  throw new Error(`Failed to pick crate ${crateId} via canvas mouse click`)
}

function prioritizeSafeCrates(crates: readonly TelemetryCrate[]): TelemetryCrate[] {
  const priority: Record<string, number> = {
    collectible: 0,
    coin: 1,
    time: 3,
    bug: 99,
  }
  return [...crates]
    .filter((crate) => !crate.isPicked && crate.content.kind !== 'bug')
    .sort((a, b) => (priority[a.content.kind] ?? 50) - (priority[b.content.kind] ?? 50))
}

test.describe('MemoryCloud Booth Verification', () => {
  test('Root and subpath smoke + credits modal offline check', async ({ page }) => {
    test.setTimeout(60_000)
    const tracker = await setupOfflineAndErrorTracking(page)

    for (const url of ['http://127.0.0.1:4180/?seed=42', 'http://127.0.0.1:4181/memorycloud/?seed=42']) {
      await page.goto(url)
      const playBtn = page.getByTestId('btn-play')
      await expect(playBtn).toBeVisible()
      await expect(page.locator('.title-cobrand')).toContainText('Cloud9 × JetBrains')

      const canvasBox = await page.locator('canvas').boundingBox()
      expect(canvasBox).not.toBeNull()
      expect(canvasBox!.width).toBeGreaterThan(0)
      expect(canvasBox!.height).toBeGreaterThan(0)

      await page.getByTestId('btn-credits').click()
      const modal = page.getByTestId('credits-modal')
      await expect(modal).toBeVisible()
      await expect(modal).toContainText('Cloud9 × JetBrains')
      const c9Link = modal.locator('a[href="https://cloud9.gg"]')
      await expect(c9Link).toBeVisible()
      await expect(c9Link.locator('img')).toBeVisible()
      const jbLink = modal.locator('a[href="https://www.jetbrains.com"]')
      await expect(jbLink).toBeVisible()
      await expect(jbLink.locator('img')).toBeVisible()

      await page.getByTestId('btn-close-credits').click()
      await expect(modal).toBeHidden()
    }

    assertCleanTracker(tracker)
  })

  test('Intro waits for confirmation and keeps the mobile HUD readable', async ({ page }) => {
    const tracker = await setupOfflineAndErrorTracking(page)
    await page.setViewportSize({ width: 360, height: 674 })
    await page.goto('/?seed=42&testClock=1')
    const play = page.getByTestId('btn-play')
    await expect(play).toBeVisible()
    await expect(page.getByTestId('btn-how-to-play')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /online/i })).toHaveCount(0)
    const titleSound = page.getByTestId('title-screen').getByTestId('btn-mute')
    await expect(titleSound).toBeVisible()
    expect((await titleSound.boundingBox())!.y).toBeGreaterThan((await play.boundingBox())!.y)

    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    const intro = page.getByRole('dialog', { name: 'Collect all 20 tools in record time!' })
    await expect(intro).toBeVisible()
    await expect(intro.getByRole('checkbox')).toHaveCount(0)
    const introGuide = page.getByTestId('intro-guide')
    await expect(introGuide).toBeVisible()
    await expect(introGuide).toContainText('JetBrains')
    await expect(introGuide).toContainText('Avoid the red bug')
    await expect(introGuide).not.toContainText('Life Crate')
    await expect(introGuide).toContainText('Time')
    await expect(introGuide).toContainText('SPACE')
    await expect(introGuide).toContainText('-1 LIFE')
    const startBtn = page.getByTestId('btn-start')
    await expect(startBtn).toHaveText('START')
    await expect(startBtn).toBeFocused()
    const startBox = await startBtn.boundingBox()
    expect(startBox).not.toBeNull()
    expect(startBox!.y + startBox!.height).toBeLessThanOrEqual(674)
    expect(await advanceMs(page, 5000)).toMatchObject({ phase: 'title', elapsedMs: 0 })
    await page.keyboard.press('Escape')
    await expect(intro).toBeHidden()
    await expect(play).toBeFocused()
    await play.tap()
    await page.keyboard.press('Enter')
    await expect(intro).toBeHidden()
    expect((await getState(page)).phase).toBe('reveal')
    await advanceUntilPhase(page, 'drift')
    await advanceMs(page, 1800)
    const speech = await page.getByTestId('air9-speech').boundingBox()
    const controls = await page.locator('.hud-right').boundingBox()
    expect(speech!.x + speech!.width <= controls!.x || speech!.y + speech!.height <= controls!.y).toBe(true)
    expect((await page.getByTestId('hud-lives').boundingBox())!.x).toBeGreaterThanOrEqual(0)
    await advanceUntilPhase(page, 'pick')
    const help = page.getByTestId('btn-tutorial')
    await help.tap()
    await expect(intro).toBeVisible()
    await expect(startBtn).toHaveText('RESUME')
    const paused = await getState(page)
    expect(paused.lives).toBe(3)
    await page.keyboard.press('e')
    expect(await advanceMs(page, 20000)).toEqual(paused)
    await page.keyboard.press('Escape')
    await expect(help).toBeFocused()
    await help.tap()
    await startBtn.tap()
    expect((await advanceMs(page, 300)).phaseRemainingMs).toBeLessThan(paused.phaseRemainingMs)
    assertCleanTracker(tracker)
  })

  test('Full playable loop with raycast picks and X-Ray Scan', async ({ page }) => {
    test.setTimeout(90_000)
    const tracker = await setupOfflineAndErrorTracking(page)
    await page.goto('http://127.0.0.1:4180/?seed=42&testClock=1')
    await expect(page.getByTestId('btn-play')).toBeVisible()

    await page.getByTestId('btn-play').click()
    await page.getByTestId('btn-start').click()
    let state = await getState(page)
    expect(state.phase).toBe('reveal')

    // Verify phase progression reveal -> wrap -> drift -> pick
    state = await advanceUntilPhase(page, 'wrap')
    expect(state.phase).toBe('wrap')
    state = await advanceUntilPhase(page, 'drift')
    expect(state.phase).toBe('drift')
    state = await advanceUntilPhase(page, 'pick')
    expect(state.phase).toBe('pick')

    // Collect coins across waves 1..3 so X-Ray Scan becomes ready by wave 4
    for (let wave = 1; wave <= 3; wave += 1) {
      if (wave > 1) {
        state = await advanceUntilPhase(page, 'pick')
      }
      const coinFirst = [...state.crates]
        .filter((c) => c.content.kind !== 'bug')
        .sort((a, b) => (a.content.kind === 'coin' ? -1 : b.content.kind === 'coin' ? 1 : 0))
        .slice(0, 3)

      for (const crate of coinFirst) {
        await clickCrateOnCanvas(page, crate.id)
      }

      state = await getState(page)
      expect(state.phase).toBe('wave-clear')
      await expect(page.getByTestId('hud-phase')).toContainText(`Wave ${wave + 1} starting soon`)
      state = await advanceUntilPhase(page, 'reveal')
      expect(state.wave).toBe(wave + 1)
    }

    // Wave 4: activate the earned scan.
    state = await advanceUntilPhase(page, 'pick')
    expect(state.canActivateXRay).toBe(true)
    const xRayBtn = page.getByTestId('btn-xray')
    await expect(xRayBtn).toBeEnabled()
    await xRayBtn.click()

    state = await getState(page)
    expect(state.xRayRemainingMs).toBeGreaterThan(0)
    expect(state.xRayCharges).toBe(0)

    // Let X-Ray Scan expire.
    state = await advanceMs(page, 1650)
    expect(state.xRayRemainingMs).toBe(0)

    await expect(page.getByTestId('btn-overclock')).toHaveCount(0)

    assertCleanTracker(tracker)
  })

  test('Failure routes: timer expiry and bug depletion', async ({ page }) => {
    test.setTimeout(90_000)
    const tracker = await setupOfflineAndErrorTracking(page)

    // Route 1: Timer expiry -> gameover ('time-expired') with 20 SVG tiles
    await page.goto('http://127.0.0.1:4180/?seed=11&testClock=1')
    await page.getByTestId('btn-play').click()
    await page.getByTestId('btn-start').click()
    let state = await advanceUntilPhase(page, 'pick')
    state = await advanceMs(page, state.phaseRemainingMs + 250)

    expect(state.phase).toBe('gameover')
    expect(state.endReason).toBe('time-expired')
    await expect(page.getByTestId('booth-reset-timer')).toHaveCount(0)
    expect((await advanceMs(page, 30_000)).phase).toBe('gameover')
    const vaultImgs = page.locator('[data-testid="vault-grid"] img')
    await expect(vaultImgs).toHaveCount(20)

    // Route 2: Bug depletion -> gameover ('lives-depleted')
    await page.getByTestId('btn-play-again').click()
    state = await advanceUntilPhase(page, 'pick')

    for (let guard = 0; guard < 6 && state.phase !== 'gameover'; guard += 1) {
      if (state.phase !== 'pick') {
        state = await advanceUntilPhase(page, 'pick')
      }
      const bugCrate = state.crates.find((c) => !c.isPicked && c.content.kind === 'bug')
      if (bugCrate) {
        await clickCrateOnCanvas(page, bugCrate.id)
        state = await getState(page)
        if (state.lives === 1) {
          const banner = page.getByText('CLUTCH MODE', { exact: true })
          await expect(banner).toBeVisible()
          const viewport = page.viewportSize()!
          await page.setViewportSize({ width: 360, height: 674 })
          const bannerBox = (await banner.boundingBox())!
          const tutorialBox = (await page.getByTestId('btn-tutorial').boundingBox())!
          expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(tutorialBox.y)
          await page.setViewportSize(viewport)
        }
        if (state.phase === 'gameover') {
          break
        }
      }
      const fillers = prioritizeSafeCrates(state.crates)
      while (state.phase === 'pick' && fillers.length > 0) {
        const nextSafe = fillers.shift()!
        await clickCrateOnCanvas(page, nextSafe.id)
        state = await getState(page)
      }
    }

    expect(state.lives).toBe(0)
    expect(state.phase).toBe('gameover')
    expect(state.endReason).toBe('lives-depleted')
    await expect(page.getByText('CLUTCH MODE', { exact: true })).toBeHidden()
    await page.getByTestId('btn-home').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('btn-play')).toBeVisible()
    expect(await getState(page)).toMatchObject({ phase: 'title', lives: 3 })

    assertCleanTracker(tracker)
  })

  test('Deterministic 100% Victory (20/20) + Live Spectator Board BroadcastChannel sync', async ({
    context,
  }) => {
    test.setTimeout(90_000)
    const gamePage = await context.newPage()
    const boardPage = await context.newPage()
    const gameTracker = await setupOfflineAndErrorTracking(gamePage)
    const boardTracker = await setupOfflineAndErrorTracking(boardPage)

    const boardScripts: string[] = []
    boardPage.on('request', (request) => {
      if (request.resourceType() === 'script') boardScripts.push(request.url())
    })

    await boardPage.goto('http://127.0.0.1:4180/?view=board')
    await expect(boardPage.getByTestId('spectator-board')).toBeVisible()
    expect(boardScripts.length).toBeGreaterThan(0)
    expect(
      boardScripts.some((url) => /vendor-three|mountGameMode/i.test(url)),
      `Spectator board must not load 3D game chunks: ${boardScripts.join(', ')}`,
    ).toBe(false)
    await expect(boardPage.getByTestId('board-live-status')).toHaveCount(0)
    await expect(boardPage.getByTestId('spectator-board')).not.toContainText('WAITING FOR NEXT CHALLENGER')
    await expect(boardPage.locator('a[href="https://cloud9.gg"]')).toBeVisible()
    await expect(boardPage.locator('a[href="https://www.jetbrains.com"]')).toBeVisible()
    await expect(boardPage.locator('audio')).toHaveCount(0)
    await expect(boardPage.getByTestId('btn-mute')).toBeVisible()

    await gamePage.goto('http://127.0.0.1:4180/?seed=7&testClock=1')
    await gamePage.getByTestId('link-board').click()
    await expect(gamePage.getByTestId('btn-mute')).toContainText('SOUND ON')
    await gamePage.getByTestId('btn-mute').click()
    await gamePage.getByTestId('link-back-play').click()
    await expect(gamePage.getByTestId('btn-mute')).toHaveAttribute('data-sound-state', 'muted')
    await gamePage.keyboard.press('m')
    await gamePage.getByTestId('btn-play').click()
    await gamePage.getByTestId('btn-start').click()

    let state = await getState(gamePage)
    for (let waveGuard = 0; waveGuard < 14 && state.phase !== 'victory'; waveGuard += 1) {
      state = await advanceUntilPhase(gamePage, 'pick')
      const picks = prioritizeSafeCrates(state.crates).slice(0, 3)
      for (const crate of picks) {
        await clickCrateOnCanvas(gamePage, crate.id)
      }
      state = await getState(gamePage)
      if (state.phase === 'wave-clear') {
        state = await advanceMs(gamePage, 1250)
      }
    }

    expect(state.phase).toBe('victory')
    expect(state.rescuedToolIds.length).toBe(20)
    expect(state.collectionPercent).toBe(100)

    const finale = gamePage.getByTestId('sky-finale')
    const skipBtn = gamePage.getByTestId('btn-skip-finale')
    const countdown = gamePage.getByTestId('finale-countdown')
    await expect(finale).toBeVisible()
    await expect(finale).toContainText('SKY RESTORED')
    await expect(skipBtn).toBeHidden()
    await expect(gamePage.getByTestId('vault-grid')).toBeHidden()

    await expect(skipBtn).toBeVisible({ timeout: 4000 })
    await expect(countdown).toBeVisible()
    await expect(countdown).toContainText(/Continuing in (20|19|18)s/)
    await skipBtn.click()

    await expect(gamePage.getByTestId('vault-grid')).toBeVisible()
    await expect(finale).toBeHidden()
    await expect(gamePage.getByTestId('booth-reset-timer')).toHaveCount(0)
    expect((await advanceMs(gamePage, 30_000)).phase).toBe('victory')
    await expect(gamePage.getByTestId('end-collection')).toContainText('20/20')
    await expect(gamePage.getByTestId('end-collection')).toContainText('100%')
    await expect(gamePage.getByTestId('end-time')).toBeVisible()
    await expect(boardPage.getByTestId('community-vault')).toContainText('20 / 1,000')

    const savePrompt = gamePage.getByTestId('save-score-prompt')
    await expect(savePrompt).toBeVisible()
    await gamePage.getByTestId('input-initials').fill('C9X')
    await gamePage.getByTestId('btn-save-score').click()
    await expect(gamePage.getByTestId('saved-notice')).toBeVisible()
    await expect(savePrompt).toBeHidden()

    // Spectator Board receives BroadcastChannel leaderboard-updated live
    const boardTable = boardPage.getByTestId('board-table')
    await expect(boardTable).toContainText('C9X')
    await expect(boardTable).toContainText('100%')
    await boardPage.reload()
    await expect(boardPage.getByTestId('community-vault')).toContainText('20 / 1,000')

    assertCleanTracker(gameTracker)
    assertCleanTracker(boardTracker)
  })

  test('Mute toggle and blocked localStorage resilience', async ({ page }) => {
    test.setTimeout(60_000)
    const tracker = await setupOfflineAndErrorTracking(page)

    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: {
          getItem: () => {
            throw new DOMException('Blocked by booth policy', 'SecurityError')
          },
          setItem: () => {
            throw new DOMException('Blocked by booth policy', 'SecurityError')
          },
          removeItem: () => {
            throw new DOMException('Blocked by booth policy', 'SecurityError')
          },
          clear: () => {
            throw new DOMException('Blocked by booth policy', 'SecurityError')
          },
        },
      })
    })

    await page.goto('http://127.0.0.1:4180/?seed=42&testClock=1')
    const muteBtn = page.getByTestId('btn-mute')
    await expect(muteBtn).toBeVisible()
    await expect(muteBtn).toContainText(/SOUND ON|ENABLE SOUND/)
    const heroBox = await page.locator('.title-hero').boundingBox()
    const titleMuteBox = await muteBtn.boundingBox()
    expect(heroBox).not.toBeNull()
    expect(titleMuteBox).not.toBeNull()
    expect(
      titleMuteBox!.x >= heroBox!.x + heroBox!.width ||
        titleMuteBox!.y + titleMuteBox!.height <= heroBox!.y,
    ).toBe(true)

    await page.getByTestId('btn-play').click()
    await page.getByTestId('btn-start').click()

    await expect(muteBtn).toBeVisible()
    await expect(muteBtn).toContainText('SOUND ON')

    await muteBtn.click()
    let muted = await page.evaluate(() => {
      const t = (window as unknown as { __memoryCloudTelemetry: { getAudioDiagnostics: () => { muted: boolean } } })
        .__memoryCloudTelemetry
      return t.getAudioDiagnostics().muted
    })
    expect(muted).toBe(true)
    await expect(muteBtn).toContainText('MUTED')

    await muteBtn.click()
    muted = await page.evaluate(() => {
      const t = (window as unknown as { __memoryCloudTelemetry: { getAudioDiagnostics: () => { muted: boolean } } })
        .__memoryCloudTelemetry
      return t.getAudioDiagnostics().muted
    })
    expect(muted).toBe(false)
    await expect(muteBtn).toContainText('SOUND ON')

    await page.keyboard.press('m')
    await expect(muteBtn).toContainText('MUTED')
    await page.keyboard.press('m')
    await expect(muteBtn).toContainText('SOUND ON')

    // Fast-forward to Game Over and save initials with blocked localStorage
    const pickState = await advanceUntilPhase(page, 'pick')
    await advanceMs(page, pickState.phaseRemainingMs + 250)
    await expect(page.getByTestId('end-screen')).toBeVisible()

    await page.getByTestId('input-initials').fill('SEC')
    await page.getByTestId('btn-save-score').click()
    await expect(page.getByTestId('saved-notice')).toBeVisible()
    await expect(page.getByTestId('end-leaderboard')).toContainText('SEC')

    assertCleanTracker(tracker)
  })

  test('Mobile 360x674 victory finale centers unobstructed and skip button reveals vault', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const tracker = await setupOfflineAndErrorTracking(page)
    await page.setViewportSize({ width: 360, height: 674 })
    await page.goto('http://127.0.0.1:4180/?seed=7&testClock=1')

    const playBtn = page.getByTestId('btn-play')
    await expect(playBtn).toBeVisible()
    await playBtn.tap()
    await page.getByTestId('btn-start').click()
    let state = await getState(page)
    expect(state.phase).toBe('reveal')

    for (let waveGuard = 0; waveGuard < 14 && state.phase !== 'victory'; waveGuard += 1) {
      state = await advanceUntilPhase(page, 'pick')
      const picks = prioritizeSafeCrates(state.crates).slice(0, 3)
      for (const crate of picks) {
        await clickCrateOnCanvas(page, crate.id)
      }
      state = await getState(page)
      if (state.phase === 'wave-clear') {
        state = await advanceMs(page, 1250)
      }
    }

    expect(state.phase).toBe('victory')
    const finale = page.getByTestId('sky-finale')
    const skipBtn = page.getByTestId('btn-skip-finale')
    const countdown = page.getByTestId('finale-countdown')
    await expect(finale).toBeVisible()
    await expect(skipBtn).toBeHidden()
    await expect(countdown).toBeHidden()
    await expect(page.getByTestId('vault-grid')).toBeHidden()

    const titleBox = await finale.locator('.sky-finale-title').boundingBox()
    expect(titleBox).not.toBeNull()
    expect(Math.abs(titleBox!.x + titleBox!.width / 2 - 180)).toBeLessThan(24)
    expect(titleBox!.y).toBeGreaterThanOrEqual(64)
    expect(titleBox!.y + titleBox!.height).toBeLessThan(260)

    const outerCrate = [...state.crates].sort(
      (a, b) => Math.hypot(b.position.x, b.position.z) - Math.hypot(a.position.x, a.position.z),
    )[0]
    const posBefore = await getCrateScreenPos(page, outerCrate.id)
    expect(posBefore).not.toBeNull()
    await page.waitForTimeout(650)
    const posAfter = await getCrateScreenPos(page, outerCrate.id)
    expect(posAfter).not.toBeNull()
    expect(Math.hypot(posAfter!.x - posBefore!.x, posAfter!.y - posBefore!.y)).toBeGreaterThan(8)

    await expect(skipBtn).toBeVisible({ timeout: 4000 })
    await expect(countdown).toBeVisible()
    await expect(countdown).toContainText(/Continuing in (20|19|18)s/)
    const skipBox = await skipBtn.boundingBox()
    expect(skipBox).not.toBeNull()
    expect(skipBox!.y + skipBox!.height).toBeLessThan(674)

    await skipBtn.tap()
    await expect(page.getByTestId('vault-grid')).toBeVisible()
    await expect(finale).toBeHidden()
    await expect(page.getByTestId('input-initials')).not.toBeFocused()

    assertCleanTracker(tracker)
  })

  test('Mobile 390x844 victory gates View Vault behind Sky Restoration and auto-advances after 20s countdown', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const tracker = await setupOfflineAndErrorTracking(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install()
    await page.goto('http://127.0.0.1:4180/?seed=7&testClock=1')

    await page.getByTestId('btn-play').tap()
    await page.getByTestId('btn-start').tap()
    let state = await getState(page)

    for (let waveGuard = 0; waveGuard < 14 && state.phase !== 'victory'; waveGuard += 1) {
      state = await advanceUntilPhase(page, 'pick')
      const picks = prioritizeSafeCrates(state.crates).slice(0, 3)
      for (const crate of picks) {
        await clickCrateOnCanvas(page, crate.id)
      }
      state = await getState(page)
      if (state.phase === 'wave-clear') {
        const isFinalWaveClear = state.rescuedToolIds.length === state.totalTools
        if (isFinalWaveClear) {
          const pageNow = await page.evaluate(() => Date.now())
          await page.clock.pauseAt(pageNow + 400)
          expect((await getState(page)).phase).toBe('wave-clear')
        }
        state = await advanceMs(page, 1250)
      }
    }

    expect(state.phase).toBe('victory')
    const finale = page.getByTestId('sky-finale')
    const skipBtn = page.getByTestId('btn-skip-finale')
    const countdown = page.getByTestId('finale-countdown')
    const vaultGrid = page.getByTestId('vault-grid')

    // At t=0 and mid-restoration (t=1000ms), View Vault stays hidden while Sky Restoration plays
    await expect(finale).toBeVisible()
    await expect(finale).toContainText('SKY RESTORED')
    await expect(skipBtn).toBeHidden()
    await expect(countdown).toBeHidden()
    await expect(vaultGrid).toBeHidden()

    await page.clock.fastForward(1000)
    await expect(skipBtn).toBeHidden()
    await expect(vaultGrid).toBeHidden()

    // Once Sky Restoration reveal completes (1800ms), View Vault & 20s countdown appear inside viewport
    await page.clock.fastForward(800)
    await expect(skipBtn).toBeVisible()
    await expect(countdown).toBeVisible()
    await expect(countdown).toContainText('Continuing in 20s')
    await expect(vaultGrid).toBeHidden()

    const skipBox = await skipBtn.boundingBox()
    const countdownBox = await countdown.boundingBox()
    expect(skipBox).not.toBeNull()
    expect(countdownBox).not.toBeNull()
    expect(skipBox!.y).toBeGreaterThan(0)
    expect(countdownBox!.y + countdownBox!.height).toBeLessThan(844)

    // Countdown ticks down visibly and holds the victory screen until 0
    await page.clock.fastForward(5000)
    await expect(countdown).toContainText('Continuing in 15s')
    await expect(vaultGrid).toBeHidden()

    await page.clock.fastForward(14_000)
    await expect(countdown).toContainText('Continuing in 1s')
    await expect(vaultGrid).toBeHidden()

    // Reaching 0 auto-advances cleanly to the Vault results screen
    await page.clock.fastForward(1100)
    await expect(vaultGrid).toBeVisible()
    await expect(finale).toBeHidden()

    assertCleanTracker(tracker)
  })

  test('Mobile 390x844 victory still orbits under reduced motion', async ({ page }) => {
    test.setTimeout(90_000)
    const tracker = await setupOfflineAndErrorTracking(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('http://127.0.0.1:4180/?seed=7&testClock=1')

    await page.getByTestId('btn-play').tap()
    await page.getByTestId('btn-start').tap()
    let state = await getState(page)

    for (let waveGuard = 0; waveGuard < 14 && state.phase !== 'victory'; waveGuard += 1) {
      state = await advanceUntilPhase(page, 'pick')
      const picks = prioritizeSafeCrates(state.crates).slice(0, 3)
      for (const crate of picks) {
        await clickCrateOnCanvas(page, crate.id)
      }
      state = await getState(page)
      if (state.phase === 'wave-clear') {
        state = await advanceMs(page, 1250)
      }
    }

    expect(state.phase).toBe('victory')
    const outerCrate = [...state.crates].sort(
      (a, b) => Math.hypot(b.position.x, b.position.z) - Math.hypot(a.position.x, a.position.z),
    )[0]
    const posBefore = await getCrateScreenPos(page, outerCrate.id)
    expect(posBefore).not.toBeNull()
    await page.waitForTimeout(700)
    const posAfter = await getCrateScreenPos(page, outerCrate.id)
    expect(posAfter).not.toBeNull()
    expect(Math.hypot(posAfter!.x - posBefore!.x, posAfter!.y - posBefore!.y)).toBeGreaterThan(8)

    assertCleanTracker(tracker)
  })
})

test.describe('MemoryCloud Booth Stress', () => {
  test.use({
    reducedMotion: 'reduce',
    viewport: { width: 960, height: 640 },
  })

  test('100-session accelerated booth repeat stress test', async ({ page }) => {
    test.setTimeout(300_000)
    const tracker = await setupOfflineAndErrorTracking(page)

    await page.goto('http://127.0.0.1:4180/?seed=100&testClock=1')
    await expect(page.getByTestId('btn-play')).toBeVisible()
    await waitFrames(page, 2)

    const baseline = await page.evaluate(() => {
      const t = (
        window as unknown as {
          __memoryCloudTelemetry: {
            getSceneNodeCount: () => number
            getButtonCount: () => number
          }
        }
      ).__memoryCloudTelemetry
      return {
        nodes: t.getSceneNodeCount(),
        buttons: t.getButtonCount(),
      }
    })

    for (let sessionIndex = 0; sessionIndex < 100; sessionIndex += 1) {
      const usePlayAgainReset = sessionIndex % 2 === 0

      if (usePlayAgainReset) {
        await page.getByTestId('btn-play').click({ force: true })
        await page.getByTestId('btn-start').click({ force: true })
      }

      // Fast-forward reveal + wrap + drift + pick into gameover
      await page.evaluate(() => {
        const t = (
          window as unknown as {
            __memoryCloudTelemetry: {
              advanceMs: (ms: number) => void
              getState: () => TelemetryState
            }
          }
        ).__memoryCloudTelemetry
        t.advanceMs(15_500)
        const s = t.getState()
        if (s.phase !== 'gameover') {
          throw new Error(`Expected gameover after fast-forward, got ${s.phase}`)
        }
      })

      if (usePlayAgainReset) {
        await page.getByTestId('btn-play-again').click({ force: true })
      } else {
        await page.getByTestId('btn-home').click({ force: true })
      }

      const postReset = await page.evaluate((expectTitle) => {
        const t = (
          window as unknown as {
            __memoryCloudTelemetry: {
              getState: () => TelemetryState
              getSceneNodeCount: () => number
              getButtonCount: () => number
            }
          }
        ).__memoryCloudTelemetry
        const st = t.getState()
        const expectedPhase = expectTitle ? 'title' : 'reveal'
        if (st.phase !== expectedPhase) {
          throw new Error(`Expected ${expectedPhase} after reset, got ${st.phase}`)
        }
        return {
          nodes: t.getSceneNodeCount(),
          buttons: t.getButtonCount(),
        }
      }, !usePlayAgainReset)

      expect(postReset.nodes).toBeLessThanOrEqual(baseline.nodes + 2)
      expect(postReset.buttons).toBe(baseline.buttons)
    }

    assertCleanTracker(tracker)
  })
})
