import { SoundButton } from './presentation/ui/SoundButton'
import { OnlineRun, fetchTopScores, scoresEndpoint } from './infrastructure/OnlineRun'
import { CommunityVault } from './application/CommunityVault'
import { GlobalCommunityVault } from './infrastructure/GlobalCommunityVault'
import { COMMUNITY_KEY, LocalCommunityVault } from './infrastructure/storage/LocalCommunityVault'
import { MemoryCloudSession, createSeededRandom } from './application/MemoryCloudSession'
import type { BoardBroadcastPort, RandomPort } from './application/ports'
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
  buildShowcaseCrate('showcase-bug', { kind: 'bug' }, 0.0, 0.35, true),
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

const communityStore = new LocalCommunityVault()
const globalVault = import.meta.env.VITE_GLOBAL_VAULT === 'true' ? new GlobalCommunityVault() : undefined

const ONLINE_BOARD_REFRESH_MS = 15_000

// Online boards rank only verified runs, so a game tab's local list becomes a refetch signal.
function refetchOnLeaderboardChange(inner: BoardBroadcastPort, refetch: () => void): BoardBroadcastPort {
  return {
    publish: (message) => inner.publish(message),
    subscribe: (handler) => inner.subscribe((message) => {
      if (message.type === 'leaderboard-updated') return refetch()
      handler(message)
    }),
    dispose: () => inner.dispose(),
  }
}

function mountSpectatorMode(root: HTMLElement, audio: HybridAudioEngine): () => void {
  const repository = new LocalLeaderboardRepository()
  const broadcast = new BroadcastChannelSync()
  const endpoint = scoresEndpoint(import.meta.env.VITE_SCORES_URL)
  let disposed = false
  let loadedOnline = false
  const refreshOnline = async (): Promise<void> => {
    if (!endpoint) return
    const entries = await fetchTopScores(endpoint)
    if (disposed) return
    if (entries) loadedOnline = true
    if (entries || !loadedOnline) board.showEntries(entries ?? repository.load())
  }
  const toggle = (): void => {
    audio.toggleMute()
    sound.update(audio.getUiState())
  }
  const sound = new SoundButton(toggle)
  const onKey = (event: KeyboardEvent): void => {
    if (!event.repeat && event.key.toLowerCase() === 'm') toggle()
  }
  window.addEventListener('keydown', onKey)
  const refreshSound = (): void => sound.update(audio.getUiState())
  refreshSound()
  const soundTimer = window.setInterval(refreshSound, 250)
  const board = new SpectatorBoardView({
    soundControl: sound.element,
    initialEntries: endpoint ? [] : repository.load(),
    broadcast: endpoint ? refetchOnLeaderboardChange(broadcast, () => void refreshOnline()) : broadcast,
  })
  root.appendChild(board.element)
  void refreshOnline()
  const onlineTimer = endpoint ? window.setInterval(() => void refreshOnline(), ONLINE_BOARD_REFRESH_MS) : 0

  const refreshCommunity = (): void => {
    if (globalVault) return
    const vault = new CommunityVault(communityStore.load())
    board.community.update(vault.progress(), communityStore.temporary)
  }
  refreshCommunity()
  const stopVault = globalVault?.watch((progress, status) => board.community.updateGlobal(progress, status))
  const handleStorage = (event: StorageEvent): void => {
    if (event.key === COMMUNITY_KEY) return refreshCommunity()
    if (event.key === null) refreshCommunity()
    // Re-open page state cleanly via board broadcast if another tab writes directly.
    broadcast.publish({ type: 'leaderboard-updated', entries: repository.load() })
  }
  window.addEventListener('storage', handleStorage)

  return () => {
    disposed = true
    window.clearInterval(onlineTimer)
    window.removeEventListener('storage', handleStorage)
    stopVault?.()
    window.clearInterval(soundTimer)
    window.removeEventListener('keydown', onKey)
    sound.dispose()
    board.dispose()
    broadcast.dispose()
  }
}

function mountGameMode(root: HTMLElement, params: URLSearchParams, audio: HybridAudioEngine): () => void {
  const sceneRoot = document.createElement('div')
  sceneRoot.id = 'scene-root'
  const uiRoot = document.createElement('div')
  uiRoot.id = 'ui-root'
  root.append(sceneRoot, uiRoot)

  const repository = new LocalLeaderboardRepository()
  const broadcast = new BroadcastChannelSync()
  const endpoint = scoresEndpoint(import.meta.env.VITE_SCORES_URL)
  const offlineRandom = createRandomSource(params)
  let online: OnlineRun | undefined
  let connecting = false
  const connection = document.createElement('div')
  connection.className = 'run-connection'
  connection.setAttribute('role', 'status')
  connection.hidden = true
  let connectingTimer = 0
  const clearConnectingTimer = (): void => {
    window.clearTimeout(connectingTimer)
    connectingTimer = 0
  }
  const session = new MemoryCloudSession({
    random: { next: () => (online?.random ?? offlineRandom).next() },
    leaderboardRepository: repository,
    broadcast,
  })

  const scene = new SkyVaultScene(sceneRoot, {
    onPickCrate: (crateId) => {
      audio.unlock()
      if (titleScreen.isPaused) return
      if (session.pickCrate(crateId) && online) online.record(crateId, session.getViewState().elapsedMs)
      syncAll()
    },
  })

  const hud = new HudOverlay({
    onXRay: () => {
      audio.unlock()
      if (titleScreen.isPaused) return
      session.activateXRayScan()
      syncAll()
    },
    onTutorial: (button) => titleScreen.showTutorial(button),
    onToggleMute: () => {
      audio.toggleMute()
      syncAll()
    },
  })

  const begin = async (): Promise<void> => {
    if (connecting) return
    audio.unlock()
    online = undefined
    if (endpoint) {
      connecting = true
      uiRoot.inert = true
      connection.hidden = true
      connectingTimer = window.setTimeout(() => {
        if (!connecting || disposed) return
        connection.textContent = 'Connecting…'
        connection.hidden = false
      }, 350)
      try {
        online = await OnlineRun.open(endpoint)
      } finally {
        clearConnectingTimer()
        connection.hidden = true
        if (!disposed) {
          connecting = false
          uiRoot.inert = false
        }
      }
      if (disposed) return
      lastTimestamp = performance.now()
    }
    endScreen.setSaveNotice('Saved to Leaderboard!')
    session.startRun()
    syncAll()
  }

  const refreshOnlineLeaderboard = async (): Promise<void> => {
    if (!endpoint) return
    const entries = await fetchTopScores(endpoint)
    if (!entries || disposed) return
    session.showRemoteLeaderboard(entries)
    syncAll()
  }
  void refreshOnlineLeaderboard()

  const titleScreen = new TitleScreen({ onPlay: () => void begin() })

  const playAgain = (): void => {
    void begin()
  }

  const endScreen = new VaultEndScreen({
    onlineAvailable: Boolean(endpoint),
    onHome: () => {
      session.resetToTitle()
      syncAll()
    },
    onPlayAgain: playAgain,
    onSaveInitials: (initials) => {
      audio.unlock()
      const entry = session.saveLeaderboardEntry(initials)
      const run = online
      if (entry && !run) {
        endScreen.setSaveNotice('Saved to Leaderboard!')
      }
      if (entry && run) {
        endScreen.setSaveNotice('Saving · Verifying…')
        void run.submit(entry).then((verified) => {
          if (run !== online || disposed) return
          if (verified) void refreshOnlineLeaderboard()
          endScreen.setSaveNotice(
            verified
              ? 'Verified · Saved to Leaderboard!'
              : 'Saved locally · Online leaderboard unreachable',
          )
        })
      }
      syncAll()
    },
  })

  uiRoot.append(hud.element, titleScreen.element, endScreen.element, titleScreen.tutorialBackdrop)
  root.append(connection)
  const phoneLayout = window.matchMedia('(max-width: 760px)')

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
    hud.dockSound(state.phase === 'title' && phoneLayout.matches ? titleScreen.actions : null)
    titleScreen.setVisible(state.phase === 'title')
    endScreen.update(state)
  }

  const community = new CommunityVault(globalVault ? 0 : communityStore.load())
  const refreshCommunity = (): void => {
    const progress = community.progress()
    titleScreen.community.update(progress, communityStore.temporary)
    endScreen.community.update(progress, communityStore.temporary)
  }
  const stopVault = globalVault?.watch((progress, status) => {
    titleScreen.community.updateGlobal(progress, status)
    endScreen.community.updateGlobal(progress, status)
  })
  if (!globalVault) refreshCommunity()
  const contribute = (): void => {
    if (globalVault) return globalVault.contribute()
    communityStore.save(community.progress().total)
    refreshCommunity()
  }
  const unsubscribe = session.subscribe((event) => {
    if (event.type === 'reset-to-title') online = undefined
    if (community.accept(event)) contribute()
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
    if (connecting) return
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
    if (titleScreen.isPaused || (key === 'enter' && target?.closest('button, a'))) return
    if (event.code === 'Space' && !isTyping && state.canActivateXRay) {
      event.preventDefault()
      audio.unlock()
      session.activateXRayScan()
      syncAll()
      return
    }
    if (key === 'enter' && !isTyping) {
      if (state.phase === 'title' && !titleScreen.isModalOpen && !target?.closest('button, a')) {
        event.preventDefault()
        titleScreen.openIntro()
        return
      }
      if ((state.phase === 'victory' || state.phase === 'gameover') && !isTyping && !endScreen.isFinalePlaying) {
        event.preventDefault()
        playAgain()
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
            if (titleScreen.isPaused) return
            session.advanceDeterministic(online ? online.ticks(ms) : ms)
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

    if (!titleScreen.isPaused) {
      session.step(online ? online.ticks(rawDtMs) : rawDtMs)
      syncAll()
      scene.render(rawDtMs / 1000)
    }

    rafId = window.requestAnimationFrame(loop)
  }
  rafId = window.requestAnimationFrame(loop)

  return () => {
    disposed = true
    clearConnectingTimer()
    connection.hidden = true
    window.cancelAnimationFrame(rafId)
    window.removeEventListener('keydown', handleKeyDown)
    window.removeEventListener('resize', handleResize)
    removeUnlockListeners()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    unsubscribe()
    stopVault?.()
    delete window.__memoryCloudTelemetry
    hud.dispose()
    titleScreen.dispose()
    endScreen.dispose()
    scene.dispose()
    broadcast.dispose()
  }
}

const appRoot = document.getElementById('app')
if (appRoot === null) {
  throw new Error('Root element #app was not found in index.html')
}

// Keep decoded tracks and the mute setting alive across same-tab menu navigation.
const audio = new HybridAudioEngine()
let unmount: (() => void) | undefined

function showScreen(root: HTMLElement): void {
  const params = new URLSearchParams(window.location.search)
  const board = params.get('view') === 'board'
  audio.playMenuMusic(board ? 'board' : 'title')
  unmount?.()
  root.replaceChildren()
  unmount = board ? mountSpectatorMode(root, audio) : mountGameMode(root, params, audio)
}

appRoot.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  if (!(event.target instanceof Element)) return
  const link = event.target.closest('a[data-open-board], a[data-back-play]')
  if (!link) return
  event.preventDefault()
  const url = new URL(window.location.href)
  const toBoard = link.hasAttribute('data-open-board')
  url.searchParams.delete('view')
  if (toBoard) url.searchParams.set('view', 'board')
  history.pushState(null, '', url)
  showScreen(appRoot)
})
window.addEventListener('popstate', () => showScreen(appRoot))
window.addEventListener('beforeunload', () => {
  unmount?.()
  audio.dispose()
}, { once: true })
showScreen(appRoot)
