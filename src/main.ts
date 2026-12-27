import { MemoryCloudSession, createSeededRandom } from './application/MemoryCloudSession'
import type { RandomPort } from './application/ports'
import type {
  Air9SpeechDto,
  CrateContent,
  CrateViewDto,
  GameViewState,
} from './domain/types'
import { HybridAudioEngine } from './infrastructure/audio/HybridAudioEngine'
import { BroadcastChannelSync } from './infrastructure/storage/BroadcastChannelSync'
import { LocalLeaderboardRepository } from './infrastructure/storage/LocalLeaderboardRepository'
import { SkyVaultScene, type CrateScreenPosition } from './presentation/scene/SkyVaultScene'
import {
  HudOverlay,
  SpectatorBoardView,
  TitleScreen,
  VaultEndScreen,
} from './presentation/ui'
import './presentation/ui/styles.css'

interface MemoryCloudTelemetry {
  readonly getState: () => GameViewState
  readonly getSpeech: () => Air9SpeechDto | null
  readonly getCrateScreenPosition: (crateId: string) => CrateScreenPosition | null
  readonly getSceneNodeCount: () => number
  readonly getButtonCount: () => number
  readonly getAudioDiagnostics: () => ReturnType<HybridAudioEngine['getDiagnostics']>
  readonly advanceMs?: (ms: number) => void
}

declare global {
  interface Window {
    __memoryCloudTelemetry?: MemoryCloudTelemetry
  }
}

const SHOWCASE_CRATES: readonly CrateViewDto[] = [
  buildShowcaseCrate('showcase-rider', { kind: 'collectible', toolId: 'rider' }, -2.15, -0.85, true),
  buildShowcaseCrate('showcase-junie', { kind: 'collectible', toolId: 'junie' }, 0.0, -1.65, true),
  buildShowcaseCrate('showcase-air', { kind: 'collectible', toolId: 'jetbrains-air' }, 2.15, -0.85, true),
  buildShowcaseCrate('showcase-coin', { kind: 'coin' }, -1.25, 1.35, true),
  buildShowcaseCrate('showcase-time', { kind: 'time' }, 1.25, 1.35, true),
  buildShowcaseCrate('showcase-bug', { kind: 'bug' }, 0.0, 0.35, false),
]

function buildShowcaseCrate(
  id: string,
  content: CrateContent,
  x: number,
  z: number,
  isOpen: boolean,
): CrateViewDto {
  return {
    id,
    content,
    position: { x, z },
    velocity: { x: 0, z: 0 },
    isOpen,
    isPicked: false,
    contentsVisible: isOpen,
  }
}

function createRandomSource(params: URLSearchParams): RandomPort {
  const seedParam = params.get('seed')
  if (seedParam === null) {
    return { next: () => Math.random() }
  }
  const parsed = Number.parseInt(seedParam, 10)
  if (!Number.isFinite(parsed)) {
    return { next: () => Math.random() }
  }
  return createSeededRandom(parsed)
}

function mountSpectatorMode(root: HTMLElement): () => void {
  const repository = new LocalLeaderboardRepository()
  const broadcast = new BroadcastChannelSync()
  const board = new SpectatorBoardView({
    initialEntries: repository.load(),
    broadcast,
  })
  root.appendChild(board.element)

  const handleStorage = (): void => {
    // Re-open page state cleanly via board broadcast if another tab writes directly.
    broadcast.publish({ type: 'leaderboard-updated', entries: repository.load() })
  }
  window.addEventListener('storage', handleStorage)

  return () => {
    window.removeEventListener('storage', handleStorage)
    board.dispose()
    broadcast.dispose()
  }
}

function mountGameMode(root: HTMLElement, params: URLSearchParams): () => void {
  const sceneRoot = document.createElement('div')
  sceneRoot.id = 'scene-root'
  const uiRoot = document.createElement('div')
  uiRoot.id = 'ui-root'
  root.append(sceneRoot, uiRoot)

  const repository = new LocalLeaderboardRepository()
  const broadcast = new BroadcastChannelSync()
  const audio = new HybridAudioEngine()
  audio.unlock()
  const session = new MemoryCloudSession({
    random: createRandomSource(params),
    leaderboardRepository: repository,
    broadcast,
  })

  const scene = new SkyVaultScene(sceneRoot, {
    onPickCrate: (crateId) => {
      audio.unlock()
      session.pickCrate(crateId)
      syncAll()
    },
  })

  const hud = new HudOverlay({
    onXRay: () => {
      audio.unlock()
      session.activateXRayScan()
      syncAll()
    },
    onOverclock: () => {
      audio.unlock()
      session.activateOverclock()
      syncAll()
    },
    onToggleMute: () => {
      audio.toggleMute()
      syncAll()
    },
  })

  const titleScreen = new TitleScreen({
    onPlay: () => {
      audio.unlock()
      session.startRun()
      syncAll()
    },
  })

  const endScreen = new VaultEndScreen({
    onPlayAgain: () => {
      audio.unlock()
      session.startRun()
      syncAll()
    },
    onSaveInitials: (initials) => {
      audio.unlock()
      session.saveLeaderboardEntry(initials)
      syncAll()
    },
    onPauseReset: (paused) => {
      session.pauseBoothAutoReset(paused)
      syncAll()
    },
  })

  uiRoot.append(hud.element, titleScreen.element, endScreen.element)

  const syncAll = (): void => {
    const state = session.getViewState()
    const visualState: GameViewState =
      state.phase === 'title' && state.crates.length === 0
        ? { ...state, crates: SHOWCASE_CRATES }
        : state

    const picking = state.phase === 'pick' && state.pickDurationMs > 0
    const pickUrgency = picking ? 1 - state.phaseRemainingMs / state.pickDurationMs : 0
    const drifting = state.phase === 'drift'
    audio.setDriftIntensity(drifting ? state.driftTempo : 'slow', drifting ? state.driftProgress : pickUrgency)

    scene.syncState(visualState)
    hud.update(state, session.getAir9Speech(), audio.getUiState())
    titleScreen.setVisible(state.phase === 'title')
    endScreen.update(state)
  }

  const unsubscribe = session.subscribe((event) => {
    audio.handleEvent(event)
    scene.handleEvent(event)
  })

  const unlockEvents = ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown'] as const
  let unlockListenersActive = true

  const removeUnlockListeners = (): void => {
    if (!unlockListenersActive) {
      return
    }
    unlockListenersActive = false
    for (const eventName of unlockEvents) {
      window.removeEventListener(eventName, unlockOnGesture)
    }
  }

  const isMuteToggleInteraction = (event: Event): boolean => {
    if (event instanceof KeyboardEvent && event.key.toLowerCase() === 'm') {
      return true
    }
    return event.target instanceof Element && event.target.closest('[data-testid="btn-mute"]') !== null
  }

  const unlockOnGesture = (event: Event): void => {
    if (isMuteToggleInteraction(event)) {
      return
    }
    audio.unlock()
    if (audio.isRunning()) {
      removeUnlockListeners()
    }
  }

  for (const eventName of unlockEvents) {
    window.addEventListener(eventName, unlockOnGesture)
  }

  const handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible' && !audio.isMuted()) {
      audio.unlock()
    }
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)

  const handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null
    const isTyping =
      target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    const state = session.getViewState()
    const key = event.key.toLowerCase()

    if (event.repeat) {
      if (key === 'enter' && state.phase === 'title') event.preventDefault()
      return
    }
    if (key === 'm' && !isTyping) {
      audio.toggleMute()
      syncAll()
      return
    }
    if (event.code === 'Space' && !isTyping && state.canActivateXRay) {
      event.preventDefault()
      audio.unlock()
      session.activateXRayScan()
      syncAll()
      return
    }
    if (key === 'e' && !isTyping && state.canOverclock) {
      audio.unlock()
      session.activateOverclock()
      syncAll()
      return
    }
    if (key === 'enter' && !isTyping) {
      if (state.phase === 'title' && !target?.closest('button, a')) {
        event.preventDefault()
        titleScreen.openIntro()
        return
      }
      if ((state.phase === 'victory' || state.phase === 'gameover') && !isTyping) {
        event.preventDefault()
        audio.unlock()
        session.startRun()
        syncAll()
      }
    }
  }
  window.addEventListener('keydown', handleKeyDown)

  const handleResize = (): void => {
    scene.resize(window.innerWidth, window.innerHeight)
  }
  window.addEventListener('resize', handleResize)

  const testClockEnabled = params.get('testClock') === '1'
  window.__memoryCloudTelemetry = {
    getState: () => session.getViewState(),
    getSpeech: () => session.getAir9Speech(),
    getCrateScreenPosition: (crateId) => scene.getCrateScreenPosition(crateId),
    getSceneNodeCount: () => scene.getSceneNodeCount(),
    getButtonCount: () => document.querySelectorAll('button').length,
    getAudioDiagnostics: () => audio.getDiagnostics(),
    ...(testClockEnabled
      ? {
          advanceMs: (ms: number) => {
            session.advanceDeterministic(ms)
            syncAll()
            scene.render(Math.min(ms / 1000, 0.05))
          },
        }
      : {}),
  }

  let rafId = 0
  let lastTimestamp = performance.now()
  let disposed = false

  syncAll()
  scene.render(0.016)

  const loop = (now: number): void => {
    if (disposed) {
      return
    }
    const rawDtMs = Math.max(0, Math.min(now - lastTimestamp, 100))
    lastTimestamp = now

    session.step(rawDtMs)
    syncAll()
    scene.render(rawDtMs / 1000)

    rafId = window.requestAnimationFrame(loop)
  }
  rafId = window.requestAnimationFrame(loop)

  return () => {
    disposed = true
    window.cancelAnimationFrame(rafId)
    window.removeEventListener('keydown', handleKeyDown)
    window.removeEventListener('resize', handleResize)
    removeUnlockListeners()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    unsubscribe()
    delete window.__memoryCloudTelemetry
    hud.dispose()
    titleScreen.dispose()
    endScreen.dispose()
    scene.dispose()
    audio.dispose()
    broadcast.dispose()
  }
}

const appRoot = document.getElementById('app')
if (appRoot === null) {
  throw new Error('Root element #app was not found in index.html')
}

const queryParams = new URLSearchParams(window.location.search)
const teardown =
  queryParams.get('view') === 'board'
    ? mountSpectatorMode(appRoot)
    : mountGameMode(appRoot, queryParams)

window.addEventListener('beforeunload', teardown, { once: true })
