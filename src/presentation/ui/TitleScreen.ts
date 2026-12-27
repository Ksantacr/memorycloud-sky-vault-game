import { JETBRAINS_BRAND_LOGO_URL } from '../../infrastructure/assets/jetbrainsIcons'
import { createElement } from './format'

export interface TitleScreenCallbacks {
  readonly onPlay: () => void
}

export class TitleScreen {
  readonly element: HTMLElement

  private readonly callbacks: TitleScreenCallbacks
  private readonly playBtn: HTMLButtonElement
  private readonly creditsBtn: HTMLButtonElement
  private readonly modalBackdrop: HTMLElement
  private readonly modalCloseBtn: HTMLButtonElement
  private readonly modalCard: HTMLElement
  private modalOpen = false

  private readonly handlePlayClick = (): void => {
    this.callbacks.onPlay()
  }

  private readonly handleOpenCredits = (): void => {
    this.openCredits()
  }

  private readonly handleCloseCredits = (): void => {
    this.closeCredits()
  }

  private readonly handleBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.modalBackdrop) {
      this.closeCredits()
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.modalOpen) {
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.closeCredits()
      return
    }
    if (event.key === 'Tab') {
      this.trapFocus(event)
    }
  }

  constructor(callbacks: TitleScreenCallbacks) {
    this.callbacks = callbacks
    this.element = createElement('section', 'title-screen')
    this.element.setAttribute('data-testid', 'title-screen')
    this.element.setAttribute('aria-label', 'MemoryCloud: Sky Vault title screen')

    // Top hero framing — leaves center sky arena wide open
    const hero = createElement('header', 'title-hero')
    const wordmarkRow = createElement('div', 'title-wordmark-row')
    const heading = createElement('h1', 'title-heading', 'MEMORYCLOUD')
    const badge = createElement('span', 'title-badge', 'SKY VAULT')
    wordmarkRow.append(heading, badge)

    const hook = createElement(
      'p',
      'title-hook',
      "A storm glitch locked all 20 JetBrains tools in Cloud9's Sky Vault. Track the crates. Dodge the Bugs. Restore 100%.",
    )
    hero.append(wordmarkRow, hook)

    // Bottom docked action strip
    const dock = createElement('div', 'title-dock')
    const actionsCard = createElement('div', 'title-actions-card')

    this.playBtn = createElement('button', 'mc-btn mc-btn-primary title-btn-play', 'PLAY')
    this.playBtn.type = 'button'
    this.playBtn.setAttribute('data-testid', 'btn-play')
    this.playBtn.addEventListener('click', this.handlePlayClick)

    const boardLink = createElement('a', 'title-secondary-link', 'Spectator Board')
    boardLink.href = '?view=board'
    boardLink.setAttribute('data-testid', 'link-board')

    this.creditsBtn = createElement('button', 'title-secondary-link', 'Credits & Licenses')
    this.creditsBtn.type = 'button'
    this.creditsBtn.setAttribute('data-testid', 'btn-credits')
    this.creditsBtn.setAttribute('aria-haspopup', 'dialog')
    this.creditsBtn.setAttribute('aria-expanded', 'false')
    this.creditsBtn.addEventListener('click', this.handleOpenCredits)

    actionsCard.append(this.playBtn, boardLink, this.creditsBtn)

    const controlsStrip = buildControlsStrip()
    dock.append(actionsCard, controlsStrip)

    // Credits & Licenses Modal
    const modal = buildCreditsModal()
    this.modalBackdrop = modal.backdrop
    this.modalCard = modal.card
    this.modalCloseBtn = modal.closeBtn
    this.modalCloseBtn.addEventListener('click', this.handleCloseCredits)
    this.modalBackdrop.addEventListener('click', this.handleBackdropClick)
    window.addEventListener('keydown', this.handleKeyDown, true)

    this.element.append(hero, dock, this.modalBackdrop)
  }

  setVisible(visible: boolean): void {
    this.element.classList.toggle('is-hidden', !visible)
    if (!visible && this.modalOpen) {
      this.closeCredits(false)
    }
  }

  focusPrimaryAction(): void {
    if (!this.element.classList.contains('is-hidden') && !this.modalOpen) {
      this.playBtn.focus()
    }
  }

  isCreditsOpen(): boolean {
    return this.modalOpen
  }

  openCredits(): void {
    if (this.modalOpen) {
      return
    }
    this.modalOpen = true
    this.creditsBtn.setAttribute('aria-expanded', 'true')
    this.modalBackdrop.classList.remove('is-hidden')
    this.modalCloseBtn.focus()
  }

  closeCredits(restoreFocus = true): void {
    if (!this.modalOpen) {
      return
    }
    this.modalOpen = false
    this.creditsBtn.setAttribute('aria-expanded', 'false')
    this.modalBackdrop.classList.add('is-hidden')
    if (restoreFocus && !this.element.classList.contains('is-hidden')) {
      this.creditsBtn.focus()
    }
  }

  dispose(): void {
    this.playBtn.removeEventListener('click', this.handlePlayClick)
    this.creditsBtn.removeEventListener('click', this.handleOpenCredits)
    this.modalCloseBtn.removeEventListener('click', this.handleCloseCredits)
    this.modalBackdrop.removeEventListener('click', this.handleBackdropClick)
    window.removeEventListener('keydown', this.handleKeyDown, true)
  }

  private trapFocus(event: KeyboardEvent): void {
    const focusables = this.modalCard.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
    )
    if (focusables.length === 0) {
      return
    }
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
      return
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }
}

function buildControlsStrip(): HTMLElement {
  const strip = createElement('div', 'title-controls-strip')
  const items = [
    'Click / Tap 3 Crates',
    'Space: X-Ray Scan',
    'E: Overclock (-1♥)',
    'M: Mute',
  ]
  items.forEach((label, index) => {
    if (index > 0) {
      strip.append(createElement('span', 'title-controls-sep', '·'))
    }
    strip.append(createElement('span', '', label))
  })
  return strip
}

function buildCreditsModal(): {
  backdrop: HTMLElement
  card: HTMLElement
  closeBtn: HTMLButtonElement
} {
  const backdrop = createElement('div', 'mc-modal-backdrop is-hidden')
  const card = createElement('div', 'mc-modal-card')
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-modal', 'true')
  card.setAttribute('aria-labelledby', 'mc-credits-title')
  card.setAttribute('data-testid', 'credits-modal')

  const header = createElement('div', 'mc-modal-header')
  const title = createElement('h2', 'mc-modal-title', 'Credits & Licenses')
  title.id = 'mc-credits-title'
  const closeBtn = createElement('button', 'mc-modal-close', '×')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', 'Close credits dialog')
  closeBtn.setAttribute('data-testid', 'btn-close-credits')
  header.append(title, closeBtn)

  const brandSection = createElement('div', 'credits-section')
  brandSection.append(createElement('p', 'credits-section-label', 'Official Product Marks'))
  const brandLink = createElement('a', 'credits-brand-box')
  brandLink.href = 'https://www.jetbrains.com'
  brandLink.target = '_blank'
  brandLink.rel = 'noopener noreferrer'
  brandLink.setAttribute('aria-label', 'Visit JetBrains website')
  const logoImg = document.createElement('img')
  logoImg.className = 'credits-brand-logo'
  logoImg.src = JETBRAINS_BRAND_LOGO_URL
  logoImg.alt = 'JetBrains'
  brandLink.append(logoImg)
  brandSection.append(
    brandLink,
    createElement(
      'p',
      'credits-text',
      'Copyright © 2026 JetBrains s.r.o. JetBrains, the JetBrains logo, and all JetBrains product names and logos are trademarks of JetBrains s.r.o.',
    ),
  )

  const audioSection = createElement('div', 'credits-section')
  audioSection.append(
    createElement('p', 'credits-section-label', 'Music & Audio'),
    createElement(
      'p',
      'credits-text',
      '"5 Chiptunes (Action)" by Juhani Junkala (CC0 1.0 Public Domain). Procedural Web Audio SFX.',
    ),
  )

  const licenseSection = createElement('div', 'credits-section')
  licenseSection.append(
    createElement('p', 'credits-section-label', 'Source Code'),
    createElement('p', 'credits-text', 'MIT License — MemoryCloud Contributors.'),
  )

  card.append(header, brandSection, audioSection, licenseSection)
  backdrop.append(card)
  return { backdrop, card, closeBtn }
}
