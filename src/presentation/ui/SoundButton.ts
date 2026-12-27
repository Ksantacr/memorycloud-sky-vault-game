import type { AudioUiState } from '../../application/ports'
import { createElement } from './format'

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

export class SoundButton {
  readonly element: HTMLButtonElement
  private readonly muteIconEl: HTMLElement
  private readonly muteLabelEl: HTMLElement
  private lastAudioState: AudioUiState | null = null

  constructor(private readonly onToggle: () => void) {
    this.element = createElement('button', 'mc-btn hud-btn-mute')
    this.element.type = 'button'
    this.element.setAttribute('data-testid', 'btn-mute')
    this.muteIconEl = createElement('span', 'hud-mute-icon')
    this.muteLabelEl = createElement('span', 'hud-mute-label', 'SOUND ON')
    const muteHint = createElement('span', 'hud-key-hint', 'M')
    this.element.append(this.muteIconEl, this.muteLabelEl, muteHint)
    this.element.addEventListener('click', this.onToggle)
  }

  dispose(): void {
    this.element.removeEventListener('click', this.onToggle)
  }

  update(audioState: AudioUiState): void {
    if (this.lastAudioState === audioState) {
      return
    }
    this.lastAudioState = audioState
    const copy = AUDIO_CONTROL_COPY[audioState]
    this.element.setAttribute('data-sound-state', audioState)
    this.muteIconEl.innerHTML = copy.icon
    this.muteLabelEl.textContent = copy.label
    this.element.setAttribute('aria-pressed', String(audioState === 'muted'))
    this.element.setAttribute('aria-label', copy.ariaLabel)
    this.element.title = copy.ariaLabel
  }
}
