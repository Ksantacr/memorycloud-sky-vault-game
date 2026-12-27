import type { AudioUiState } from '../../application/ports'
import type { Air9SpeechDto, GameViewState } from '../../domain/types'
import { createAir9Avatar, type Air9AvatarHandle } from './Air9Avatar'
import { createElement, formatScore, isActivePhase } from './format'

export interface HudOverlayCallbacks {
  readonly onXRay: () => void
  readonly onOverclock: () => void
  readonly onToggleMute: () => void
}

const HEART_SVG = `
  <svg class="hud-heart" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 21.2 C10.6 20 3.2 14.3 3.2 8.7 C3.2 5.6 5.6 3.2 8.4 3.2 C10.1 3.2 11.4 4.1 12 5.3 C12.6 4.1 13.9 3.2 15.6 3.2 C18.4 3.2 20.8 5.6 20.8 8.7 C20.8 14.3 13.4 20 12 21.2 Z"
      fill="#FF477E" stroke="#FFFFFF" stroke-width="1.4" />
    <path d="M7.5 6.8 C8.5 5.8 9.8 5.8 10.6 6.5" fill="none" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
  </svg>
`

const XRAY_ICON_SVG = `
  <svg class="hud-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
    <path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3" />
    <circle cx="12" cy="12" r="3.2" />
  </svg>
`

const BOLT_ICON_SVG = `
  <svg class="hud-icon-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13.5 2 L4.5 13.5 H11.2 L10.2 22 L19.5 10.5 H12.8 Z" />
  </svg>
`

const SPEAKER_ON_SVG = `
  <svg class="hud-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
    <path class="hud-sound-wave" d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path class="hud-sound-wave hud-sound-wave-outer" d="M18.8 5.5a9.5 9.5 0 0 1 0 13" />
  </svg>
`

const SPEAKER_OFF_SVG = `
  <svg class="hud-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
    <path class="hud-sound-mute-slash" d="M22 9l-6 6M16 9l6 6" />
  </svg>
`

const AUDIO_CONTROL_COPY: Readonly<Record<AudioUiState, { readonly label: string; readonly ariaLabel: string; readonly icon: string }>> = {
  on: {
    label: 'SOUND ON',
    ariaLabel: 'Mute music and sound effects (M)',
    icon: SPEAKER_ON_SVG,
  },
  muted: {
    label: 'MUTED',
    ariaLabel: 'Unmute music and sound effects (M)',
    icon: SPEAKER_OFF_SVG,
  },
  locked: {
    label: 'ENABLE SOUND',
    ariaLabel: 'Enable music and sound effects (M)',
    icon: SPEAKER_ON_SVG,
  },
}

const URGENT_PICK_THRESHOLD_MS = 2500

export class HudOverlay {
  readonly element: HTMLElement

  private readonly callbacks: HudOverlayCallbacks
  private readonly avatar: Air9AvatarHandle
  private readonly speechEl: HTMLElement
  private readonly centerEl: HTMLElement
  private readonly livesEl: HTMLElement
  private readonly livesCountEl: HTMLElement
  private readonly waveEl: HTMLElement
  private readonly scoreEl: HTMLElement
  private readonly collectionEl: HTMLElement
  private readonly collectionFillEl: HTMLElement
  private readonly collectionTextEl: HTMLElement
  private readonly phasePillEl: HTMLElement
  private readonly timerEl: HTMLElement
  private readonly timerFillEl: HTMLElement
  private readonly timerValueEl: HTMLElement
  private readonly xRayBtn: HTMLButtonElement
  private readonly xRayPipsEl: HTMLElement
  private readonly xRayChargeEl: HTMLElement
  private readonly overclockBtn: HTMLButtonElement
  private readonly muteBtn: HTMLButtonElement
  private readonly muteIconEl: HTMLElement
  private readonly muteLabelEl: HTMLElement

  private heartEls: HTMLElement[] = []
  private pipEls: HTMLElement[] = []
  private lastSpeechSeq = -1
  private lastSpeechText = ''
  private lastLives = -1
  private lastMaxLives = -1
  private lastWave = -1
  private lastScore = -1
  private lastRescued = -1
  private lastTotal = -1
  private lastPhaseKey = ''
  private lastTimerText = ''
  private lastTimerUrgent = false
  private lastPipCount = -1
  private lastPipLit = -1
  private lastCharges = -1
  private lastCanXRay = false
  private lastScanning = false
  private lastCanOverclock = false
  private lastAudioState: AudioUiState | null = null

  private readonly handleXRayClick = (): void => {
    this.callbacks.onXRay()
  }

  private readonly handleOverclockClick = (): void => {
    this.callbacks.onOverclock()
  }

  private readonly handleMuteClick = (): void => {
    this.callbacks.onToggleMute()
  }

  constructor(callbacks: HudOverlayCallbacks) {
    this.callbacks = callbacks
    this.element = createElement('div', 'hud-overlay is-hidden')
    this.element.setAttribute('data-testid', 'hud-overlay')

    const topBar = createElement('div', 'hud-top-bar')

    // Top-left: Air-9 medallion + speech pill
    const left = createElement('div', 'hud-left')
    this.avatar = createAir9Avatar()
    this.speechEl = createElement('div', 'hud-speech is-empty')
    this.speechEl.setAttribute('data-testid', 'air9-speech')
    this.speechEl.setAttribute('aria-live', 'polite')
    left.append(this.avatar.element, this.speechEl)

    // Top-center: capsule + phase pill + pick countdown bar
    this.centerEl = createElement('div', 'hud-center')
    const capsule = createElement('div', 'hud-capsule')

    this.livesEl = createElement('div', 'hud-lives')
    this.livesEl.setAttribute('data-testid', 'hud-lives')
    this.livesCountEl = createElement('span', 'hud-lives-count', '0/0')

    this.waveEl = createElement('span', 'hud-wave-pill', 'WAVE 1')
    this.waveEl.setAttribute('data-testid', 'hud-wave')

    const scoreGroup = createElement('div', 'hud-score-group')
    scoreGroup.append(createElement('span', 'hud-score-label', 'SCORE'))
    this.scoreEl = createElement('span', 'hud-score-value', '0')
    this.scoreEl.setAttribute('data-testid', 'hud-score')
    scoreGroup.append(this.scoreEl)

    this.collectionEl = createElement('div', 'hud-collection')
    this.collectionEl.setAttribute('data-testid', 'hud-collection')
    const track = createElement('div', 'hud-progress-track')
    this.collectionFillEl = createElement('div', 'hud-progress-fill')
    track.append(this.collectionFillEl)
    this.collectionTextEl = createElement('span', 'hud-collection-text', '0/20')
    this.collectionEl.append(track, this.collectionTextEl)

    capsule.append(
      this.livesEl,
      createElement('div', 'hud-divider'),
      this.waveEl,
      createElement('div', 'hud-divider'),
      scoreGroup,
      createElement('div', 'hud-divider'),
      this.collectionEl,
    )

    const phaseRow = createElement('div', 'hud-phase-row')
    this.phasePillEl = createElement('div', 'hud-phase-pill', 'MEMORIZE!')
    this.phasePillEl.setAttribute('data-testid', 'hud-phase')

    this.timerEl = createElement('div', 'hud-timer is-hidden')
    this.timerEl.setAttribute('data-testid', 'hud-timer')
    const timerTrack = createElement('div', 'hud-timer-track')
    this.timerFillEl = createElement('div', 'hud-timer-fill')
    timerTrack.append(this.timerFillEl)
    this.timerValueEl = createElement('span', 'hud-timer-value', '0.0s')
    this.timerEl.append(timerTrack, this.timerValueEl)

    phaseRow.append(this.phasePillEl, this.timerEl)
    this.centerEl.append(capsule, phaseRow)

    // Top-right: X-Ray Scan, Overclock, Mute
    const right = createElement('div', 'hud-right')

    this.xRayBtn = createElement('button', 'mc-btn hud-btn-xray hud-action-pill')
    this.xRayBtn.type = 'button'
    this.xRayBtn.setAttribute('data-testid', 'btn-xray')
    const xRayIcon = createElement('span')
    xRayIcon.innerHTML = XRAY_ICON_SVG
    const xRayLabel = createElement('span', '', 'X-RAY SCAN')
    this.xRayPipsEl = createElement('span', 'hud-xray-pips')
    this.xRayChargeEl = createElement('span', 'hud-charge-badge', 'x0')
    const xRayHint = createElement('span', 'hud-key-hint', 'SPACE')
    this.xRayBtn.append(xRayIcon, xRayLabel, this.xRayPipsEl, this.xRayChargeEl, xRayHint)
    this.xRayBtn.addEventListener('click', this.handleXRayClick)

    this.overclockBtn = createElement('button', 'mc-btn hud-btn-overclock hud-action-pill')
    this.overclockBtn.type = 'button'
    this.overclockBtn.setAttribute('data-testid', 'btn-overclock')
    const boltIcon = createElement('span')
    boltIcon.innerHTML = BOLT_ICON_SVG
    const overclockLabel = createElement('span', '', 'OVERCLOCK -1♥')
    const overclockHint = createElement('span', 'hud-key-hint', 'E')
    this.overclockBtn.append(boltIcon, overclockLabel, overclockHint)
    this.overclockBtn.addEventListener('click', this.handleOverclockClick)

    this.muteBtn = createElement('button', 'mc-btn hud-btn-mute')
    this.muteBtn.type = 'button'
    this.muteBtn.setAttribute('data-testid', 'btn-mute')
    this.muteIconEl = createElement('span', 'hud-mute-icon')
    this.muteLabelEl = createElement('span', 'hud-mute-label', 'SOUND ON')
    const muteHint = createElement('span', 'hud-key-hint', 'M')
    this.muteBtn.append(this.muteIconEl, this.muteLabelEl, muteHint)
    this.muteBtn.addEventListener('click', this.handleMuteClick)

    right.append(this.xRayBtn, this.overclockBtn, this.muteBtn)
    topBar.append(left, this.centerEl, right)
    this.element.append(topBar)
  }

  update(state: GameViewState, speech: Air9SpeechDto | null, audioState: AudioUiState): void {
    if (state.phase === 'title') {
      this.element.classList.remove('is-hidden', 'is-compact')
      this.element.classList.add('is-title')
      this.updateAudioControl(audioState)
      return
    }

    const active = isActivePhase(state.phase)
    this.element.classList.remove('is-hidden', 'is-title')
    this.element.classList.toggle('is-compact', !active)

    this.updateSpeech(speech)
    this.updateAudioControl(audioState)

    if (!active) {
      return
    }

    this.updateLives(state.lives, state.maxLives)
    this.updateWaveAndScore(state.wave, state.score)
    this.updateCollection(state.rescuedToolIds.length, state.totalTools)
    this.updatePhaseAndTimer(state)
    this.updateActions(state)
  }

  dispose(): void {
    this.xRayBtn.removeEventListener('click', this.handleXRayClick)
    this.overclockBtn.removeEventListener('click', this.handleOverclockClick)
    this.muteBtn.removeEventListener('click', this.handleMuteClick)
  }

  private updateSpeech(speech: Air9SpeechDto | null): void {
    if (speech === null) {
      if (this.lastSpeechText !== '') {
        this.lastSpeechText = ''
        this.lastSpeechSeq = -1
        this.speechEl.classList.add('is-empty')
      }
      return
    }
    this.avatar.setMood(speech.mood)
    if (speech.sequence === this.lastSpeechSeq && speech.line === this.lastSpeechText) {
      return
    }
    this.lastSpeechSeq = speech.sequence
    this.lastSpeechText = speech.line
    this.speechEl.textContent = speech.line
    this.speechEl.classList.remove('is-empty')
  }

  private updateLives(lives: number, maxLives: number): void {
    if (lives === this.lastLives && maxLives === this.lastMaxLives) {
      return
    }
    this.lastLives = lives
    this.lastMaxLives = maxLives

    if (this.heartEls.length !== maxLives) {
      this.livesEl.replaceChildren()
      this.heartEls = []
      for (let i = 0; i < maxLives; i += 1) {
        const wrapper = createElement('span')
        wrapper.innerHTML = HEART_SVG
        const svg = wrapper.firstElementChild as HTMLElement
        this.heartEls.push(svg)
        this.livesEl.append(svg)
      }
      this.livesEl.append(this.livesCountEl)
    }

    for (let i = 0; i < this.heartEls.length; i += 1) {
      const filled = i < lives
      this.heartEls[i].classList.toggle('is-filled', filled)
      this.heartEls[i].classList.toggle('is-empty', !filled)
    }
    this.livesCountEl.textContent = `${lives}/${maxLives}`
    this.livesEl.setAttribute('aria-label', `Lives: ${lives} of ${maxLives}`)
  }

  private updateWaveAndScore(wave: number, score: number): void {
    if (wave !== this.lastWave) {
      this.lastWave = wave
      this.waveEl.textContent = `WAVE ${wave}`
    }
    if (score !== this.lastScore) {
      this.lastScore = score
      this.scoreEl.textContent = formatScore(score)
    }
  }

  private updateCollection(rescued: number, total: number): void {
    if (rescued === this.lastRescued && total === this.lastTotal) {
      return
    }
    this.lastRescued = rescued
    this.lastTotal = total
    const ratio = total > 0 ? Math.min(1, Math.max(0, rescued / total)) : 0
    this.collectionFillEl.style.width = `${Math.round(ratio * 100)}%`
    this.collectionTextEl.textContent = `${rescued}/${total}`
  }

  private updatePhaseAndTimer(state: GameViewState): void {
    const label = resolvePhaseLabel(state)
    const styleKey =
      state.phase === 'drift' && state.driftTempo === 'fast' ? 'drift-fast' : state.phase
    const combinedKey = `${styleKey}:${label}`
    if (combinedKey !== this.lastPhaseKey) {
      this.lastPhaseKey = combinedKey
      this.phasePillEl.textContent = label
      this.phasePillEl.setAttribute('data-phase', styleKey)
    }

    if (state.phase !== 'pick') {
      this.timerEl.classList.add('is-hidden')
      return
    }

    this.timerEl.classList.remove('is-hidden')
    const remainingMs = Math.max(0, state.phaseRemainingMs)
    const totalMs = Math.max(1, state.pickDurationMs)
    const ratio = Math.min(1, remainingMs / totalMs)
    this.timerFillEl.style.width = `${(ratio * 100).toFixed(1)}%`

    const text = `${(remainingMs / 1000).toFixed(1)}s`
    if (text !== this.lastTimerText) {
      this.lastTimerText = text
      this.timerValueEl.textContent = text
    }

    const isUrgent = remainingMs < URGENT_PICK_THRESHOLD_MS
    if (isUrgent !== this.lastTimerUrgent) {
      this.lastTimerUrgent = isUrgent
      this.timerEl.classList.toggle('is-urgent', isUrgent)
    }
  }

  private updateActions(state: GameViewState): void {
    const pipTotal = Math.max(1, state.coinsPerXRayCharge)
    if (pipTotal !== this.lastPipCount) {
      this.lastPipCount = pipTotal
      this.xRayPipsEl.replaceChildren()
      this.pipEls = []
      for (let i = 0; i < pipTotal; i += 1) {
        const pip = createElement('span', 'hud-xray-pip')
        this.pipEls.push(pip)
        this.xRayPipsEl.append(pip)
      }
      this.lastPipLit = -1
    }

    const litCount = Math.min(pipTotal, Math.max(0, state.xRayCoinProgress))
    if (litCount !== this.lastPipLit) {
      this.lastPipLit = litCount
      for (let i = 0; i < this.pipEls.length; i += 1) {
        this.pipEls[i].classList.toggle('is-lit', i < litCount)
      }
    }

    if (state.xRayCharges !== this.lastCharges) {
      this.lastCharges = state.xRayCharges
      this.xRayChargeEl.textContent = `x${state.xRayCharges}`
    }

    if (state.canActivateXRay !== this.lastCanXRay) {
      this.lastCanXRay = state.canActivateXRay
      this.xRayBtn.disabled = !state.canActivateXRay
    }

    const isScanning = state.xRayRemainingMs > 0
    if (isScanning !== this.lastScanning) {
      this.lastScanning = isScanning
      this.xRayBtn.classList.toggle('is-scanning', isScanning)
    }

    if (state.canOverclock !== this.lastCanOverclock) {
      this.lastCanOverclock = state.canOverclock
      this.overclockBtn.disabled = !state.canOverclock
      this.overclockBtn.classList.toggle('is-ready', state.canOverclock)
    }
  }

  private updateAudioControl(audioState: AudioUiState): void {
    if (this.lastAudioState === audioState) {
      return
    }
    this.lastAudioState = audioState
    const copy = AUDIO_CONTROL_COPY[audioState]
    this.muteBtn.setAttribute('data-sound-state', audioState)
    this.muteIconEl.innerHTML = copy.icon
    this.muteLabelEl.textContent = copy.label
    this.muteBtn.setAttribute('aria-pressed', String(audioState === 'muted'))
    this.muteBtn.setAttribute('aria-label', copy.ariaLabel)
    this.muteBtn.title = copy.ariaLabel
  }
}

function resolvePhaseLabel(state: GameViewState): string {
  switch (state.phase) {
    case 'reveal':
      return 'MEMORIZE!'
    case 'wrap':
      return 'LOCKING CRATES...'
    case 'drift':
      return state.driftTempo === 'fast' ? 'TURBO DRIFT!' : 'WATCH CLOSELY'
    case 'pick':
      return `PICK ${state.picksRequired} CRATES (${state.picksThisWave}/${state.picksRequired})`
    case 'wave-clear':
      return 'WAVE CLEAR!'
    default:
      return ''
  }
}
