import { expect, test, type Page } from '@playwright/test'

interface TelemetryCrate {
  readonly id: string
  readonly content: {
    readonly kind: 'collectible' | 'coin' | 'time' | 'bug'
    readonly toolId?: string
  }
  readonly isPicked: boolean
}

interface TelemetryState {
  readonly phase: string
  readonly wave: number
  readonly phaseRemainingMs: number
  readonly driftTempo: 'slow' | 'fast'
  readonly driftProgress: number
  readonly xRayRemainingMs: number
  readonly rescuedToolIds: readonly string[]
  readonly collectionPercent: number
  readonly crates: readonly TelemetryCrate[]
}

interface CrateScreenPos {
  readonly x: number
  readonly y: number
  readonly visible: boolean
}

const MEDIA_DIR = 'docs/devpost-media'
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024

test.use({
  viewport: { width: 1500, height: 1000 },
  deviceScaleFactor: 1,
})

async function setupOfflineAndErrors(page: Page): Promise<{
  pageErrors: string[]
  consoleErrors: string[]
  blockedRequests: string[]
}> {
  const tracker = {
    pageErrors: [] as string[],
    consoleErrors: [] as string[],
    blockedRequests: [] as string[],
  }
  page.on('pageerror', (err) => tracker.pageErrors.push(err.message))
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

async function waitFrames(page: Page, count = 4): Promise<void> {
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
    const t = (window as unknown as { __memoryCloudTelemetry?: { getState: () => TelemetryState } })
      .__memoryCloudTelemetry
    if (!t) {
      throw new Error('Telemetry is not mounted')
    }
    return t.getState()
  })
}

async function advanceMs(page: Page, ms: number): Promise<TelemetryState> {
  return page.evaluate((delta) => {
    const t = (
      window as unknown as {
        __memoryCloudTelemetry?: {
          advanceMs?: (d: number) => void
          getState: () => TelemetryState
        }
      }
    ).__memoryCloudTelemetry
    if (!t?.advanceMs) {
      throw new Error('Deterministic test clock is not enabled')
    }
    t.advanceMs(delta)
    return t.getState()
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

async function clickCrateOnCanvas(page: Page, crateId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) {
      await waitFrames(page, 1)
    }
    const pos = await page.evaluate((id) => {
      const t = (
        window as unknown as {
          __memoryCloudTelemetry?: {
            getCrateScreenPosition: (cid: string) => CrateScreenPos | null
          }
        }
      ).__memoryCloudTelemetry
      return t ? t.getCrateScreenPosition(id) : null
    }, crateId)
    expect(pos).not.toBeNull()
    expect(pos!.visible).toBe(true)

    await page.mouse.click(pos!.x, pos!.y)
    const after = await getState(page)
    const found = after.crates.find((c) => c.id === crateId)
    if (found === undefined || found.isPicked || after.phase !== 'pick') {
      return
    }
  }
  throw new Error(`Unable to click crate ${crateId}`)
}

async function saveMediaScreenshot(page: Page, filename: string): Promise<void> {
  const outputPath = `${MEDIA_DIR}/${filename}`
  const buffer = await page.screenshot({ path: outputPath, type: 'png' })
  expect(buffer.byteLength).toBeGreaterThan(1024)
  expect(buffer.byteLength).toBeLessThan(MAX_SCREENSHOT_BYTES)
}

test.describe('Devpost Booth Media Capture (3:2 1500x1000)', () => {
  test('Capture all 6 booth screenshots', async ({ page }) => {
    test.setTimeout(240_000)
    const tracker = await setupOfflineAndErrors(page)

    // 1. thumbnail-3x2.png — Title screen with live sunlit Sky Vault & showcase crates
    await page.goto('http://127.0.0.1:4180/?seed=42&testClock=1')
    await expect(page.getByTestId('btn-play')).toBeVisible()
    await page.waitForTimeout(450)
    await waitFrames(page, 2)
    await saveMediaScreenshot(page, 'thumbnail-3x2.png')

    // 2. 01-reveal-phase.png — Wave 1 reveal phase with open crates & JetBrains logo capsules
    await page.getByTestId('btn-play').click()
    await page.getByTestId('btn-start').click()
    let state = await getState(page)
    expect(state.phase).toBe('reveal')
    for (let i = 0; i < 4 && state.phase === 'reveal' && state.phaseRemainingMs > 1200; i += 1) {
      state = await advanceMs(page, 120)
    }
    await waitFrames(page, 1)
    expect((await getState(page)).phase).toBe('reveal')
    await saveMediaScreenshot(page, '01-reveal-phase.png')

    // 3. 02-fast-drift-trails.png — Mid-drift fast phase (~0.72) with cyan trails & Air-9 turbo line
    state = await advanceUntilPhase(page, 'drift')
    state = await advanceMs(page, 2300)
    for (let i = 0; i < 10 && state.phase === 'drift' && state.driftProgress < 0.72; i += 1) {
      state = await advanceMs(page, 90)
    }
    expect(state.phase).toBe('drift')
    expect(state.driftTempo).toBe('fast')
    expect(state.driftProgress).toBeGreaterThanOrEqual(0.65)
    await waitFrames(page, 1)
    await expect(page.getByTestId('air9-speech')).not.toHaveText('')
    await saveMediaScreenshot(page, '02-fast-drift-trails.png')

    // 4. 03-xray-scan.png — Pick phase with earned X-Ray holographic laser scanning crates
    state = await advanceUntilPhase(page, 'pick')
    for (let wave = 0; wave < 3; wave += 1) {
      const picks = state.crates.filter(crate => crate.content.kind !== 'bug')
        .sort((a, b) => Number(b.content.kind === 'coin') - Number(a.content.kind === 'coin'))
        .slice(0, 3)
      for (const crate of picks) await clickCrateOnCanvas(page, crate.id)
      state = await advanceUntilPhase(page, 'pick')
    }
    await page.getByTestId('btn-xray').click()
    state = await advanceMs(page, 120)
    expect(state.xRayRemainingMs).toBeGreaterThan(800)
    await waitFrames(page, 1)
    await saveMediaScreenshot(page, '03-xray-scan.png')

    // 5. 04-victory-vault-20.png — Real deterministic 100% Victory (20/20) with saved C9X score
    await page.goto('http://127.0.0.1:4180/?seed=7&testClock=1')
    await page.getByTestId('btn-play').click()
    await page.getByTestId('btn-start').click()
    state = await getState(page)
    const priority: Record<string, number> = {
      collectible: 0,
      coin: 1,
      time: 3,
      bug: 99,
    }
    for (let waveGuard = 0; waveGuard < 14 && state.phase !== 'victory'; waveGuard += 1) {
      state = await advanceUntilPhase(page, 'pick')
      const picks = [...state.crates]
        .filter((c) => !c.isPicked && c.content.kind !== 'bug')
        .sort((a, b) => (priority[a.content.kind] ?? 50) - (priority[b.content.kind] ?? 50))
        .slice(0, 3)

      for (const crate of picks) {
        await clickCrateOnCanvas(page, crate.id)
      }
      state = await getState(page)
      if (state.phase === 'wave-clear') {
        state = await advanceMs(page, 1250)
      }
    }
    expect(state.phase).toBe('victory')
    expect(state.rescuedToolIds.length).toBe(20)

    const skipBtn = page.getByTestId('btn-skip-finale')
    await expect(skipBtn).toBeVisible({ timeout: 4000 })
    await skipBtn.click()
    await expect(page.getByTestId('vault-grid')).toBeVisible()
    await expect(page.getByTestId('sky-finale')).toBeHidden()
    await page.getByTestId('input-initials').fill('C9X')
    await page.getByTestId('btn-save-score').click()
    await expect(page.getByTestId('saved-notice')).toBeVisible()
    await page.getByTestId('vault-grid').evaluate(async grid => {
      const arrivals = grid.getAnimations({ subtree: true }).filter(animation =>
        animation instanceof CSSAnimation && animation.animationName === 'dock-tool',
      )
      await Promise.all(arrivals.map(animation => animation.finished))
    })
    await waitFrames(page, 6)
    await saveMediaScreenshot(page, '04-victory-vault-20.png')

    // 6. 05-spectator-board.png — ?view=board live spectator leaderboard with realistic sample runs
    const sampleEntries = [
      {
        id: 'sample-1',
        initials: 'C9X',
        collectionCount: 20,
        collectionPercent: 100,
        score: 14850,
        elapsedMs: 92400,
        wavesSurvived: 9,
        recordedAt: '2026-12-27T03:30:00.000Z',
      },
      {
        id: 'sample-2',
        initials: 'AIR',
        collectionCount: 20,
        collectionPercent: 100,
        score: 13900,
        elapsedMs: 98100,
        wavesSurvived: 9,
        recordedAt: '2026-12-27T03:25:00.000Z',
      },
      {
        id: 'sample-3',
        initials: 'JUN',
        collectionCount: 20,
        collectionPercent: 100,
        score: 13120,
        elapsedMs: 104500,
        wavesSurvived: 10,
        recordedAt: '2026-12-27T03:18:00.000Z',
      },
      {
        id: 'sample-4',
        initials: 'KOT',
        collectionCount: 19,
        collectionPercent: 95,
        score: 11240,
        elapsedMs: 88200,
        wavesSurvived: 8,
        recordedAt: '2026-12-27T03:10:00.000Z',
      },
      {
        id: 'sample-5',
        initials: 'RDR',
        collectionCount: 17,
        collectionPercent: 85,
        score: 9650,
        elapsedMs: 79400,
        wavesSurvived: 7,
        recordedAt: '2026-12-27T03:04:00.000Z',
      },
      {
        id: 'sample-6',
        initials: 'PYC',
        collectionCount: 15,
        collectionPercent: 75,
        score: 8200,
        elapsedMs: 71300,
        wavesSurvived: 6,
        recordedAt: '2026-12-27T02:58:00.000Z',
      },
      {
        id: 'sample-7',
        initials: 'WBS',
        collectionCount: 12,
        collectionPercent: 60,
        score: 6450,
        elapsedMs: 59800,
        wavesSurvived: 5,
        recordedAt: '2026-12-27T02:51:00.000Z',
      },
      {
        id: 'sample-8',
        initials: 'RST',
        collectionCount: 9,
        collectionPercent: 45,
        score: 4800,
        elapsedMs: 46200,
        wavesSurvived: 4,
        recordedAt: '2026-12-27T02:44:00.000Z',
      },
    ]

    await page.addInitScript((entriesJson) => {
      window.localStorage.setItem('memorycloud.top10.v1', entriesJson)
    }, JSON.stringify(sampleEntries))

    await page.goto('http://127.0.0.1:4180/?view=board')
    const boardTable = page.getByTestId('board-table')
    await expect(boardTable).toContainText('C9X')
    await expect(boardTable).toContainText('RST')
    await page.waitForTimeout(350)
    await waitFrames(page, 4)
    await saveMediaScreenshot(page, '05-spectator-board.png')

    expect(tracker.blockedRequests).toEqual([])
    expect(tracker.pageErrors).toEqual([])
    expect(tracker.consoleErrors).toEqual([])
  })
})
