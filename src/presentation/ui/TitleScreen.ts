import { JETBRAINS_BRAND_LOGO_URL } from '../../infrastructure/assets/jetbrainsIcons'
import { createElement } from './format'

export interface TitleScreenCallbacks {
  readonly onPlay: () => void
}

interface TitleModal {
  readonly backdrop: HTMLElement
  readonly card: HTMLElement
  readonly closeBtn: HTMLButtonElement
  readonly opener: HTMLButtonElement
}

export class TitleScreen {
  readonly element: HTMLElement

  private readonly callbacks: TitleScreenCallbacks
  private readonly playBtn: HTMLButtonElement
  private readonly creditsBtn: HTMLButtonElement
  private readonly credits: TitleModal
  private readonly intro: TitleModal
  private readonly startBtn: HTMLButtonElement
  private activeModal: TitleModal | null = null

  private readonly handleStart = (): void => {
    if (this.activeModal !== this.intro) return
    this.closeModal(false)
    this.callbacks.onPlay()
  }

  readonly openIntro = (): void => {
    this.openModal(this.intro, this.startBtn)
  }

  private readonly handleOpenCredits = (): void => {
    this.openModal(this.credits, this.credits.closeBtn)
  }

  private readonly handleClose = (): void => {
    this.closeModal()
  }

  private readonly handleBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.activeModal?.backdrop) {
      this.closeModal()
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.activeModal) {
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.closeModal()
      return
    }
    if (event.key === 'Tab') {
      this.trapFocus(event, this.activeModal.card)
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
    this.playBtn.addEventListener('click', this.openIntro)

    const boardLink = createElement('a', 'title-secondary-link', 'Spectator Board')
    boardLink.href = '?view=board'
    boardLink.setAttribute('data-testid', 'link-board')

    this.creditsBtn = createElement('button', 'title-secondary-link', 'Credits & Licenses')
    this.creditsBtn.type = 'button'
    this.creditsBtn.setAttribute('data-testid', 'btn-credits')
    this.creditsBtn.addEventListener('click', this.handleOpenCredits)

    actionsCard.append(this.playBtn, boardLink, this.creditsBtn)

    const controlsStrip = buildControlsStrip()
    dock.append(actionsCard, controlsStrip)

    this.credits = buildModal(this.creditsBtn, 'credits', 'Credits & Licenses')
    appendCredits(this.credits.card)
    this.intro = buildModal(this.playBtn, 'intro', 'Collect all 20 tools in record time!')
    this.startBtn = appendIntro(this.intro.card)
    this.startBtn.addEventListener('click', this.handleStart)
    for (const modal of [this.credits, this.intro]) {
      modal.closeBtn.addEventListener('click', this.handleClose)
      modal.backdrop.addEventListener('click', this.handleBackdropClick)
    }
    window.addEventListener('keydown', this.handleKeyDown, true)

    this.element.append(hero, dock, this.credits.backdrop, this.intro.backdrop)
  }

  setVisible(visible: boolean): void {
    this.element.classList.toggle('is-hidden', !visible)
    if (!visible && this.activeModal) {
      this.closeModal(false)
    }
  }

  private openModal(modal: TitleModal, initialFocus: HTMLButtonElement): void {
    if (this.activeModal) return
    this.activeModal = modal
    modal.opener.setAttribute('aria-expanded', 'true')
    modal.backdrop.classList.remove('is-hidden')
    initialFocus.focus()
  }

  private closeModal(restoreFocus = true): void {
    const modal = this.activeModal
    if (!modal) return
    this.activeModal = null
    modal.opener.setAttribute('aria-expanded', 'false')
    modal.backdrop.classList.add('is-hidden')
    if (restoreFocus && !this.element.classList.contains('is-hidden')) {
      modal.opener.focus()
    }
  }

  dispose(): void {
    this.playBtn.removeEventListener('click', this.openIntro)
    this.startBtn.removeEventListener('click', this.handleStart)
    this.creditsBtn.removeEventListener('click', this.handleOpenCredits)
    for (const modal of [this.credits, this.intro]) {
      modal.closeBtn.removeEventListener('click', this.handleClose)
      modal.backdrop.removeEventListener('click', this.handleBackdropClick)
    }
    window.removeEventListener('keydown', this.handleKeyDown, true)
  }

  private trapFocus(event: KeyboardEvent, card: HTMLElement): void {
    const focusables = card.querySelectorAll<HTMLElement>(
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

function buildModal(opener: HTMLButtonElement, id: string, heading: string): TitleModal {
  opener.setAttribute('aria-haspopup', 'dialog')
  opener.setAttribute('aria-expanded', 'false')
  const backdrop = createElement('div', 'mc-modal-backdrop is-hidden')
  const card = createElement('div', `mc-modal-card ${id}-modal`)
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-modal', 'true')
  card.setAttribute('aria-labelledby', `mc-${id}-title`)
  card.setAttribute('data-testid', `${id}-modal`)

  const header = createElement('div', 'mc-modal-header')
  const title = createElement('h2', 'mc-modal-title', heading)
  title.id = `mc-${id}-title`
  const closeBtn = createElement('button', 'mc-modal-close', '×')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', `Close ${id} dialog`)
  closeBtn.setAttribute('data-testid', `btn-close-${id}`)
  header.append(title, closeBtn)
  card.append(header)
  backdrop.append(card)
  return { backdrop, card, closeBtn, opener }
}

function appendIntro(card: HTMLElement): HTMLButtonElement {
  const tips = createElement('p', 'intro-tips', 'Memorize the tools. Track the crates. Pick 3 each round and avoid the bugs!')
  tips.id = 'mc-intro-tips'
  card.setAttribute('aria-describedby', tips.id)
  const start = createElement('button', 'mc-btn mc-btn-primary title-btn-play', 'START')
  start.type = 'button'
  start.setAttribute('data-testid', 'btn-start')
  card.append(tips, start)
  return start
}

function appendCredits(card: HTMLElement): void {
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

  card.append(brandSection, audioSection, licenseSection)
}
