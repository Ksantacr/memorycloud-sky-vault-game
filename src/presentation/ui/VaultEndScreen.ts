import { JETBRAINS_CATALOG } from '../../domain/catalog/JetBrainsCatalog'
import { CommunityMeter } from './CommunityMeter'
import './finale.css'
import type { EndReason, GameViewState, JetBrainsToolId, LeaderboardEntry } from '../../domain/types'
import { getJetBrainsLogoUrl } from '../../infrastructure/assets/jetbrainsIcons'
import { createElement, formatDuration, formatRank, formatScore, sanitizeInitials } from './format'
import {
  FINALE_COUNTDOWN_SECONDS,
  VictoryFinaleController,
  type VictoryFinaleSnapshot,
} from './VictoryFinaleController'

export interface VaultEndScreenCallbacks {
  readonly onlineAvailable: boolean
  readonly onHome: () => void
  readonly onPlayAgain: () => void
  readonly onSaveInitials: (initials: string) => void
}

export class VaultEndScreen {
  readonly community = new CommunityMeter()
  readonly element: HTMLElement

  private readonly callbacks: VaultEndScreenCallbacks
  private readonly finaleController: VictoryFinaleController
  private readonly finaleCtaEl: HTMLElement
  private readonly skipFinaleBtn: HTMLButtonElement
  private readonly countdownTextEl: HTMLElement
  private readonly countdownFillEl: HTMLElement
  private readonly vaultCard: HTMLElement
  private readonly statusBadgeEl: HTMLElement
  private readonly titleEl: HTMLElement
  private readonly tileEls = new Map<JetBrainsToolId, HTMLElement>()
  private readonly collectionEl: HTMLElement
  private readonly timeEl: HTMLElement
  private readonly scoreEl: HTMLElement
  private readonly wavesEl: HTMLElement
  private readonly playAgainBtn: HTMLButtonElement
  private readonly homeBtn: HTMLButtonElement
  private readonly savePromptEl: HTMLElement
  private readonly saveForm: HTMLFormElement
  private readonly initialsInput: HTMLInputElement
  private readonly saveBtn: HTMLButtonElement
  private readonly savedNoticeEl: HTMLElement
  private readonly lbListEl: HTMLOListElement

  private isVisible = false
  private lastHeaderKey = ''
  private lastRescuedKey = ''
  private lastTelemetryKey = ''
  private lastSavedState: boolean | null = null
  private lastLeaderboardKey = ''
  private lastCountdownSeconds = -1

  private readonly handlePlayAgain = (): void => {
    this.callbacks.onPlayAgain()
  }

  private readonly handleHome = (): void => {
    this.callbacks.onHome()
  }

  private readonly handleSkipFinale = (): void => {
    this.finaleController.requestContinue()
  }

  private readonly handleInputChange = (): void => {
    const cleaned = sanitizeInitials(this.initialsInput.value)
    if (this.initialsInput.value !== cleaned) {
      this.initialsInput.value = cleaned
    }
  }

  private readonly handleFormSubmit = (event: SubmitEvent): void => {
    event.preventDefault()
    const initials = sanitizeInitials(this.initialsInput.value) || 'C9X'
    this.initialsInput.value = initials
    this.callbacks.onSaveInitials(initials)
    this.initialsInput.blur()
  }

  constructor(callbacks: VaultEndScreenCallbacks) {
    this.callbacks = callbacks
    this.finaleController = new VictoryFinaleController((snapshot) => {
      this.applyFinaleSnapshot(snapshot)
    })
    this.element = createElement('section', 'end-screen is-hidden')
    this.element.setAttribute('data-testid', 'end-screen')
    this.element.tabIndex = -1
    this.element.setAttribute('aria-label', 'Run summary and Sky Vault collection')

    const finale = createElement('div', 'sky-finale')
    finale.setAttribute('data-testid', 'sky-finale')

    const finaleBurst = createElement('div', 'sky-finale-burst')
    finaleBurst.setAttribute('aria-hidden', 'true')

    const finaleBanner = createElement('div', 'sky-finale-banner')
    finaleBanner.setAttribute('role', 'status')
    finaleBanner.setAttribute('aria-live', 'polite')
    const finaleTitle = createElement('div', 'sky-finale-title', 'SKY RESTORED')
    const finaleSubtitle = createElement('div', 'sky-finale-subtitle', 'ALL 20 TOOLS RESCUED')
    finaleBanner.append(finaleTitle, finaleSubtitle)

    this.finaleCtaEl = createElement('div', 'sky-finale-cta is-hidden')
    this.finaleCtaEl.setAttribute('data-testid', 'sky-finale-cta')

    this.skipFinaleBtn = createElement(
      'button',
      'mc-btn mc-btn-primary sky-finale-skip is-hidden',
      'View Vault →',
    )
    this.skipFinaleBtn.type = 'button'
    this.skipFinaleBtn.disabled = true
    this.skipFinaleBtn.setAttribute('data-testid', 'btn-skip-finale')
    this.skipFinaleBtn.addEventListener('click', this.handleSkipFinale)

    const countdownEl = createElement('div', 'sky-finale-countdown')
    countdownEl.setAttribute('data-testid', 'finale-countdown')
    countdownEl.setAttribute('role', 'timer')
    countdownEl.setAttribute('aria-live', 'off')
    this.countdownTextEl = createElement(
      'span',
      'sky-finale-countdown-text',
      `Continuing in ${FINALE_COUNTDOWN_SECONDS}s`,
    )
    const countdownTrack = createElement('span', 'sky-finale-countdown-track')
    countdownTrack.setAttribute('aria-hidden', 'true')
    this.countdownFillEl = createElement('span', 'sky-finale-countdown-fill')
    countdownTrack.append(this.countdownFillEl)
    countdownEl.append(this.countdownTextEl, countdownTrack)

    this.finaleCtaEl.append(this.skipFinaleBtn, countdownEl)
    finale.append(finaleBurst, finaleBanner, this.finaleCtaEl)
    this.element.append(finale)

    const layout = createElement('div', 'end-layout')

    // Centerpiece frosted-glass Sky Vault card
    this.vaultCard = createElement('div', 'vault-card')
    const header = createElement('header', 'vault-header')
    this.statusBadgeEl = createElement('span', 'vault-status-badge', '100% STACK RESTORED')
    this.titleEl = createElement('h2', 'vault-title', 'VICTORY — SKY VAULT COMPLETE')
    header.append(this.statusBadgeEl, this.titleEl)

    const grid = createElement('div', 'vault-grid')
    grid.setAttribute('data-testid', 'vault-grid')
    grid.setAttribute('role', 'list')
    for (const tool of JETBRAINS_CATALOG) {
      const tile = createElement('div', 'vault-tile is-locked')
      tile.setAttribute('role', 'listitem')
      tile.setAttribute('data-tool-id', tool.id)
      tile.style.setProperty('--arrival', `${this.tileEls.size * 38}ms`)
      const iconWrap = createElement('div', 'vault-tile-icon-wrap')
      const img = document.createElement('img')
      img.className = 'vault-tile-icon'
      img.src = getJetBrainsLogoUrl(tool.id)
      img.alt = tool.displayName
      img.decoding = 'async'
      iconWrap.append(img)
      const name = createElement('span', 'vault-tile-name', tool.displayName)
      tile.append(iconWrap, name)
      this.tileEls.set(tool.id, tile)
      grid.append(tile)
    }

    const telemetry = createElement('div', 'vault-telemetry')
    this.collectionEl = createTelemetryChip(telemetry, 'COLLECTION', 'end-collection', '0/20 (0%)')
    this.timeEl = createTelemetryChip(telemetry, 'TIME', 'end-time', '00:00')
    this.scoreEl = createTelemetryChip(telemetry, 'SCORE', 'end-score', '0')
    this.wavesEl = createTelemetryChip(telemetry, 'WAVES', 'end-waves', '1')

    const actions = createElement('div', 'vault-actions')
    this.playAgainBtn = createElement(
      'button',
      'mc-btn mc-btn-primary vault-btn-play-again',
      'PLAY AGAIN →',
    )
    this.playAgainBtn.type = 'button'
    this.playAgainBtn.setAttribute('data-testid', 'btn-play-again')
    this.playAgainBtn.addEventListener('click', this.handlePlayAgain)

    this.homeBtn = createElement('button', 'mc-btn mc-btn-primary', 'Back to start')
    this.homeBtn.type = 'button'
    this.homeBtn.setAttribute('data-testid', 'btn-home')
    this.homeBtn.addEventListener('click', this.handleHome)
    const buttons = createElement('div', 'vault-buttons')
    buttons.append(this.playAgainBtn, this.homeBtn)
    actions.append(buttons)

    this.vaultCard.append(header, grid, telemetry, actions)

    // Side card: Top 10 Leaderboard
    const lbCard = createElement('aside', 'leaderboard-card')
    lbCard.setAttribute('data-testid', 'end-leaderboard')
    lbCard.setAttribute(
      'aria-label',
      callbacks.onlineAvailable ? 'Top 10 leaderboard' : 'Booth Top 10 leaderboard',
    )
    lbCard.append(
      createElement(
        'h3',
        'leaderboard-heading',
        callbacks.onlineAvailable ? 'TOP 10 LEADERBOARD' : 'BOOTH TOP 10',
      ),
    )

    this.savePromptEl = createElement('div', 'save-score-prompt')
    this.savePromptEl.setAttribute('data-testid', 'save-score-prompt')
    const promptHeading = createElement(
      'p',
      'save-score-prompt-heading',
      'Save your record to the Leaderboard?',
    )
    const promptSubtext = createElement(
      'p',
      'save-score-prompt-subtext',
      callbacks.onlineAvailable
        ? 'Optional · Enter 3 initials to compete on the Leaderboard'
        : 'Optional · Enter 3 initials for Booth Top 10',
    )
    this.savePromptEl.append(promptHeading, promptSubtext)

    this.saveForm = createElement('form', 'save-score-form')
    this.saveForm.setAttribute('autocomplete', 'off')
    this.initialsInput = createElement('input', 'save-score-input')
    this.initialsInput.type = 'text'
    this.initialsInput.maxLength = 3
    this.initialsInput.placeholder = 'C9X'
    this.initialsInput.setAttribute('aria-label', 'Player 3-letter initials')
    this.initialsInput.setAttribute('data-testid', 'input-initials')
    this.initialsInput.addEventListener('input', this.handleInputChange)

    this.saveBtn = createElement('button', 'mc-btn mc-btn-primary save-score-btn', 'SAVE')
    this.saveBtn.type = 'submit'
    this.saveBtn.setAttribute('data-testid', 'btn-save-score')
    this.saveForm.append(this.initialsInput, this.saveBtn)
    this.saveForm.addEventListener('submit', this.handleFormSubmit)

    this.savedNoticeEl = createElement('div', 'save-score-done is-hidden', 'Saved to Leaderboard!')
    this.savedNoticeEl.setAttribute('data-testid', 'saved-notice')
    this.savedNoticeEl.setAttribute('role', 'status')

    this.lbListEl = createElement('ol', 'lb-list')
    lbCard.append(this.savePromptEl, this.saveForm, this.savedNoticeEl, this.community.element, this.lbListEl)

    layout.append(this.vaultCard, lbCard)
    this.element.append(layout)
  }

  get isFinalePlaying(): boolean {
    return this.finaleController.isPlaying
  }

  setSaveNotice(message: string): void {
    this.savedNoticeEl.textContent = message
  }

  update(state: GameViewState): void {
    const shouldShow = state.phase === 'victory' || state.phase === 'gameover'
    if (!shouldShow) {
      this.hide()
      return
    }

    if (!this.isVisible) {
      this.show(state.phase)
    }

    this.updateHeader(state.phase, state.endReason)
    this.updateVaultGrid(state.rescuedToolIds)
    this.updateTelemetry(state)
    this.updateSaveForm(state.entrySavedForRun)
    this.updateLeaderboard(state.leaderboard)
  }

  dispose(): void {
    this.finaleController.cancel()
    this.playAgainBtn.removeEventListener('click', this.handlePlayAgain)
    this.homeBtn.removeEventListener('click', this.handleHome)
    this.skipFinaleBtn.removeEventListener('click', this.handleSkipFinale)
    this.initialsInput.removeEventListener('input', this.handleInputChange)
    this.saveForm.removeEventListener('submit', this.handleFormSubmit)
  }

  private show(phase: 'victory' | 'gameover'): void {
    this.isVisible = true
    this.initialsInput.value = ''
    this.element.classList.remove('is-hidden')
    if (phase === 'victory') {
      this.startFinale()
      return
    }
    this.showGameOverResults()
  }

  private hide(): void {
    if (!this.isVisible && !this.finaleController.isPlaying) {
      return
    }
    this.finaleController.cancel()
    this.isVisible = false
    this.lastCountdownSeconds = -1
    this.element.classList.add('is-hidden')
    this.element.classList.remove('has-finale', 'is-finale-playing', 'is-results-revealed')
    this.setFinaleCtaVisible(false)
  }

  private startFinale(): void {
    this.lastCountdownSeconds = -1
    this.finaleController.start(prefersReducedMotion())
    this.element.focus()
  }

  private showGameOverResults(): void {
    this.finaleController.cancel()
    this.element.classList.remove('has-finale', 'is-finale-playing')
    this.element.classList.add('is-results-revealed')
    this.setFinaleCtaVisible(false)
    this.playAgainBtn.focus()
  }

  private applyFinaleSnapshot(snapshot: VictoryFinaleSnapshot): void {
    if (snapshot.stage === 'restoring') {
      this.element.classList.add('has-finale', 'is-finale-playing')
      this.element.classList.remove('is-results-revealed')
      this.setFinaleCtaVisible(false)
      this.syncCountdownDisplay(snapshot)
      return
    }
    if (snapshot.stage === 'countdown') {
      this.setFinaleCtaVisible(true)
      this.syncCountdownDisplay(snapshot)
      return
    }
    if (snapshot.stage === 'revealed') {
      this.element.classList.remove('is-finale-playing')
      this.element.classList.add('is-results-revealed')
      this.setFinaleCtaVisible(false)
      this.element.focus()
      return
    }
    this.element.classList.remove('has-finale', 'is-finale-playing', 'is-results-revealed')
    this.setFinaleCtaVisible(false)
  }

  private setFinaleCtaVisible(visible: boolean): void {
    this.finaleCtaEl.classList.toggle('is-hidden', !visible)
    this.skipFinaleBtn.classList.toggle('is-hidden', !visible)
    this.skipFinaleBtn.disabled = !visible
  }

  private syncCountdownDisplay(snapshot: VictoryFinaleSnapshot): void {
    if (snapshot.remainingSeconds === this.lastCountdownSeconds) {
      return
    }
    this.lastCountdownSeconds = snapshot.remainingSeconds
    this.countdownTextEl.textContent = `Continuing in ${snapshot.remainingSeconds}s`
    this.countdownFillEl.style.width = `${Math.round(snapshot.remainingRatio * 100)}%`
  }

  private updateHeader(phase: 'victory' | 'gameover', endReason: EndReason): void {
    const key = `${phase}:${endReason ?? ''}`
    if (key === this.lastHeaderKey) {
      return
    }
    this.lastHeaderKey = key
    const isVictory = phase === 'victory'
    this.vaultCard.classList.toggle('is-gameover', !isVictory)
    this.vaultCard.classList.toggle('is-victory', isVictory)

    if (isVictory) {
      this.statusBadgeEl.textContent = '100% STACK RESTORED'
      this.titleEl.textContent = 'VICTORY — SKY VAULT COMPLETE'
      return
    }

    this.statusBadgeEl.textContent = resolveGameOverBadge(endReason)
    this.titleEl.textContent = 'RUN OVER — VAULT LOCKED'
  }

  private updateVaultGrid(rescuedToolIds: readonly JetBrainsToolId[]): void {
    const key = rescuedToolIds.join(',')
    if (key === this.lastRescuedKey) {
      return
    }
    this.lastRescuedKey = key
    const rescuedSet = new Set(rescuedToolIds)
    for (const [id, tile] of this.tileEls.entries()) {
      const rescued = rescuedSet.has(id)
      tile.classList.toggle('is-rescued', rescued)
      tile.classList.toggle('is-locked', !rescued)
      tile.setAttribute('aria-label', `${tile.textContent ?? id} — ${rescued ? 'rescued' : 'locked'}`)
    }
  }

  private updateTelemetry(state: GameViewState): void {
    const rescuedCount = state.rescuedToolIds.length
    const key = `${rescuedCount}:${state.totalTools}:${state.collectionPercent}:${Math.floor(state.elapsedMs / 1000)}:${state.score}:${state.wave}`
    if (key === this.lastTelemetryKey) {
      return
    }
    this.lastTelemetryKey = key
    this.collectionEl.textContent = `${rescuedCount}/${state.totalTools} (${state.collectionPercent}%)`
    this.timeEl.textContent = formatDuration(state.elapsedMs)
    this.scoreEl.textContent = formatScore(state.score)
    this.wavesEl.textContent = String(state.wave)
  }

  private updateSaveForm(entrySaved: boolean): void {
    if (entrySaved === this.lastSavedState) {
      return
    }
    this.lastSavedState = entrySaved
    this.savePromptEl.classList.toggle('is-hidden', entrySaved)
    this.saveForm.classList.toggle('is-hidden', entrySaved)
    this.savedNoticeEl.classList.toggle('is-hidden', !entrySaved)
  }

  private updateLeaderboard(entries: readonly LeaderboardEntry[]): void {
    const key = entries.map((e) => `${e.id}:${e.score}:${e.collectionPercent}`).join('|')
    if (key === this.lastLeaderboardKey) {
      return
    }
    this.lastLeaderboardKey = key
    this.lbListEl.replaceChildren()

    if (entries.length === 0) {
      this.lbListEl.append(createElement('li', 'lb-empty', 'Be the first on the board!'))
      return
    }

    entries.forEach((entry, index) => {
      const rankClass = index < 3 ? ` is-rank-${index + 1}` : ''
      const row = createElement('li', `lb-row${rankClass}`)
      row.append(
        createElement('span', 'lb-rank-badge', formatRank(index)),
        createElement('span', 'lb-initials', entry.initials),
        createElement('span', 'lb-pct', `${entry.collectionPercent}%`),
        createElement('span', 'lb-score', formatScore(entry.score)),
        createElement('span', 'lb-time', formatDuration(entry.elapsedMs)),
      )
      this.lbListEl.append(row)
    })
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function createTelemetryChip(
  parent: HTMLElement,
  label: string,
  testId: string,
  initialValue: string,
): HTMLElement {
  const chip = createElement('div', 'vault-chip')
  chip.append(createElement('span', 'vault-chip-label', label))
  const value = createElement('span', 'vault-chip-value', initialValue)
  value.setAttribute('data-testid', testId)
  chip.append(value)
  parent.append(chip)
  return value
}

function resolveGameOverBadge(reason: EndReason): string {
  if (reason === 'lives-depleted') {
    return 'Out of Lives'
  }
  if (reason === 'time-expired') {
    return 'Clock Expired'
  }
  return 'Run Ended'
}
