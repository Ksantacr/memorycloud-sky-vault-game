import { CommunityVault } from './application/CommunityVault'
import type { BoardBroadcastPort } from './application/ports'
import { GlobalCommunityVault } from './infrastructure/GlobalCommunityVault'
import { HybridAudioEngine } from './infrastructure/audio/HybridAudioEngine'
import { fetchTopScores, scoresEndpoint } from './infrastructure/scoresApi'
import { BroadcastChannelSync } from './infrastructure/storage/BroadcastChannelSync'
import { COMMUNITY_KEY, LocalCommunityVault } from './infrastructure/storage/LocalCommunityVault'
import { LocalLeaderboardRepository } from './infrastructure/storage/LocalLeaderboardRepository'
import { SoundButton } from './presentation/ui/SoundButton'
import { SpectatorBoardView } from './presentation/ui/SpectatorBoardView'
import './presentation/ui/styles.css'

const communityStore = new LocalCommunityVault()
const globalVault = import.meta.env.VITE_GLOBAL_VAULT === 'true' ? new GlobalCommunityVault() : undefined

const ONLINE_BOARD_REFRESH_MS = 15_000
const COMMUNITY_BOARD_POLL_MS = 10_000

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
  const stopVault = globalVault?.watch(
    (progress, status) => board.community.updateGlobal(progress, status),
    { pollIntervalMs: COMMUNITY_BOARD_POLL_MS },
  )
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

const appRoot = document.getElementById('app')
if (appRoot === null) {
  throw new Error('Root element #app was not found in index.html')
}

// Keep decoded tracks and the mute setting alive across same-tab menu navigation.
const audio = new HybridAudioEngine()
let unmount: (() => void) | undefined
let screenGeneration = 0

async function loadGameMode(
  root: HTMLElement,
  params: URLSearchParams,
  generation: number,
): Promise<void> {
  try {
    const { mountGameMode } = await import('./mountGameMode')
    if (generation !== screenGeneration) return
    unmount = mountGameMode(root, params, { audio, communityStore, globalVault })
  } catch (error) {
    if (generation !== screenGeneration) return
    console.error('Failed to load MemoryCloud 3D scene.', error)
  }
}

function showScreen(root: HTMLElement): void {
  const generation = ++screenGeneration
  const params = new URLSearchParams(window.location.search)
  const board = params.get('view') === 'board'
  audio.playMenuMusic(board ? 'board' : 'title')
  unmount?.()
  unmount = undefined
  root.replaceChildren()
  if (board) {
    unmount = mountSpectatorMode(root, audio)
    return
  }
  void loadGameMode(root, params, generation)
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
  screenGeneration += 1
  unmount?.()
  unmount = undefined
  audio.dispose()
}, { once: true })
showScreen(appRoot)
