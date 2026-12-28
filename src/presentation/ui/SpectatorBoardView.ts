import type { BoardBroadcastPort } from '../../application/ports'
import { CommunityMeter } from './CommunityMeter'
import type { BoothBroadcastMessage, LeaderboardEntry } from '../../domain/types'
import { JETBRAINS_BRAND_LOGO_URL } from '../../infrastructure/assets/jetbrainsIcons'
import { createElement, formatDuration, formatRank, formatScore, isActivePhase } from './format'

export interface SpectatorBoardOptions {
  readonly soundControl: HTMLButtonElement
  readonly initialEntries: readonly LeaderboardEntry[]
  readonly broadcast: BoardBroadcastPort
}

const LIVE_STATUS_STALE_MS = 15_000

export class SpectatorBoardView {
  readonly community = new CommunityMeter()
  readonly element: HTMLElement

  private readonly liveBarEl: HTMLElement
  private readonly liveTextEl: HTMLElement
  private readonly tbodyEl: HTMLTableSectionElement
  private readonly unsubscribe: () => void
  private staleTimerId: number | null = null

  constructor(options: SpectatorBoardOptions) {
    this.element = createElement('main', 'board-screen')
    this.element.setAttribute('data-testid', 'spectator-board')

    // Soft sunlit sky clouds backdrop
    const clouds = createElement('div', 'board-clouds')
    clouds.setAttribute('aria-hidden', 'true')
    clouds.append(
      createElement('div', 'board-cloud board-cloud-1'),
      createElement('div', 'board-cloud board-cloud-2'),
      createElement('div', 'board-cloud board-cloud-3'),
    )

    const content = createElement('div', 'board-content')

    const header = createElement('header', 'board-header')
    const titleGroup = createElement('div', 'board-title-group')
    titleGroup.append(
      createElement('h1', 'board-heading', 'MEMORYCLOUD: SKY VAULT — LIVE BOOTH BOARD'),
    )
    const metaRow = createElement('div', 'board-meta-row')
    metaRow.append(createElement('span', 'board-sync-pill', 'OFFLINE LOCAL SYNC'))
    metaRow.append(options.soundControl)
    titleGroup.append(metaRow)

    const backLink = createElement('a', 'mc-btn mc-btn-primary board-back-link', '← Back to Play')
    backLink.dataset.backPlay = ''
    backLink.href = './'
    backLink.setAttribute('data-testid', 'link-back-play')

    header.append(titleGroup, backLink)

    this.liveBarEl = createElement('div', 'board-live-bar')
    this.liveBarEl.setAttribute('data-testid', 'board-live-status')
    this.liveBarEl.setAttribute('aria-live', 'polite')
    const dot = createElement('span', 'board-live-dot')
    dot.setAttribute('aria-hidden', 'true')
    this.liveTextEl = createElement('span', '', 'WAITING FOR NEXT CHALLENGER')
    this.liveBarEl.append(dot, this.liveTextEl)

    const tableCard = createElement('section', 'board-table-card')
    tableCard.setAttribute('aria-label', 'Top 10 players')
    const table = createElement('table', 'board-table')
    table.setAttribute('data-testid', 'board-table')
    const thead = createElement('thead')
    const headerRow = createElement('tr')
    for (const label of ['Rank', 'Player', 'Vault %', 'Score', 'Time', 'Waves']) {
      headerRow.append(createElement('th', '', label))
    }
    thead.append(headerRow)
    this.tbodyEl = createElement('tbody')
    table.append(thead, this.tbodyEl)
    tableCard.append(table)

    content.append(header, this.liveBarEl, this.community.element, tableCard)

    const footer = createElement('footer', 'board-footer')
    const jbLink = createElement('a', 'board-jb-link')
    jbLink.href = 'https://www.jetbrains.com'
    jbLink.target = '_blank'
    jbLink.rel = 'noopener noreferrer'
    jbLink.setAttribute('aria-label', 'Visit JetBrains website')
    const jbImg = document.createElement('img')
    jbImg.className = 'board-jb-logo'
    jbImg.src = JETBRAINS_BRAND_LOGO_URL
    jbImg.alt = 'JetBrains'
    jbLink.append(jbImg)

    const footerNote = createElement(
      'p',
      'board-footer-note',
      'Copyright © 2026 JetBrains s.r.o. All JetBrains product names and logos are trademarks of JetBrains s.r.o.',
    )
    footer.append(jbLink, footerNote)

    this.element.append(clouds, content, footer)
    this.renderEntries(options.initialEntries)

    this.unsubscribe = options.broadcast.subscribe((message) => {
      this.handleMessage(message)
    })
  }

  showEntries(entries: readonly LeaderboardEntry[]): void {
    this.renderEntries(entries)
  }

  dispose(): void {
    this.unsubscribe()
    this.clearStaleTimer()
  }

  private handleMessage(message: BoothBroadcastMessage): void {
    if (message.type === 'leaderboard-updated') {
      this.renderEntries(message.entries)
      return
    }
    if (message.type === 'live-run-status') {
      this.renderLiveStatus(message)
    }
  }

  private renderLiveStatus(
    message: Extract<BoothBroadcastMessage, { readonly type: 'live-run-status' }>,
  ): void {
    this.clearStaleTimer()
    if (!isActivePhase(message.phase)) {
      this.setIdleStatus()
      return
    }
    this.liveBarEl.classList.add('is-live')
    this.liveTextEl.textContent = `LIVE: Wave ${message.wave} · ${message.rescuedCount}/${message.totalTools} rescued · Score ${formatScore(message.score)}`
    this.staleTimerId = window.setTimeout(() => {
      this.setIdleStatus()
    }, LIVE_STATUS_STALE_MS)
  }

  private setIdleStatus(): void {
    this.liveBarEl.classList.remove('is-live')
    this.liveTextEl.textContent = 'WAITING FOR NEXT CHALLENGER'
  }

  private clearStaleTimer(): void {
    if (this.staleTimerId !== null) {
      window.clearTimeout(this.staleTimerId)
      this.staleTimerId = null
    }
  }

  private renderEntries(entries: readonly LeaderboardEntry[]): void {
    this.tbodyEl.replaceChildren()
    if (entries.length === 0) {
      const row = createElement('tr')
      const empty = createElement(
        'td',
        'board-empty-cell',
        'No scores recorded yet. Step up and claim #1!',
      )
      empty.colSpan = 6
      row.append(empty)
      this.tbodyEl.append(row)
      return
    }

    entries.slice(0, 10).forEach((entry, index) => {
      const rankClass = index < 3 ? `is-rank-${index + 1}` : ''
      const row = createElement('tr', rankClass)

      const rankCell = createElement('td')
      rankCell.append(createElement('span', 'lb-rank-badge', formatRank(index)))

      const playerCell = createElement('td', '', entry.initials)

      const vaultCell = createElement('td')
      if (entry.collectionPercent >= 100) {
        vaultCell.append(createElement('span', 'board-vault-full', '100%'))
      } else {
        vaultCell.textContent = `${entry.collectionPercent}%`
      }

      row.append(
        rankCell,
        playerCell,
        vaultCell,
        createElement('td', '', formatScore(entry.score)),
        createElement('td', '', formatDuration(entry.elapsedMs)),
        createElement('td', '', String(entry.wavesSurvived)),
      )
      this.tbodyEl.append(row)
    })
  }
}
