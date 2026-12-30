import type { BoardBroadcastPort } from '../../application/ports'
import { CommunityMeter } from './CommunityMeter'
import type { BoothBroadcastMessage, LeaderboardEntry } from '../../domain/types'
import { CLOUD9_BRAND_LOGO_URL } from '../../infrastructure/assets/cloud9Icons'
import { JETBRAINS_BRAND_LOGO_URL } from '../../infrastructure/assets/jetbrainsIcons'
import { createElement, formatDuration, formatRank, formatScore } from './format'

export interface SpectatorBoardOptions {
  readonly soundControl: HTMLButtonElement
  readonly initialEntries: readonly LeaderboardEntry[]
  readonly broadcast: BoardBroadcastPort
}

export class SpectatorBoardView {
  readonly community = new CommunityMeter()
  readonly element: HTMLElement

  private readonly tbodyEl: HTMLTableSectionElement
  private readonly unsubscribe: () => void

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
    header.append(
      createElement('h1', 'board-heading', 'MEMORYCLOUD: SKY VAULT — LIVE BOOTH BOARD'),
    )

    const actions = createElement('div', 'board-actions')
    const backLink = createElement('a', 'mc-btn mc-btn-primary board-back-link', '← Back to Play')
    backLink.dataset.backPlay = ''
    backLink.href = './'
    backLink.setAttribute('data-testid', 'link-back-play')
    actions.append(backLink, options.soundControl)

    header.append(actions)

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

    content.append(header, this.community.element, tableCard)

    const footer = createElement('footer', 'board-footer')
    const partnerLogos = createElement('div', 'board-partner-logos')

    const c9Link = createElement('a', 'board-c9-link')
    c9Link.href = 'https://cloud9.gg'
    c9Link.target = '_blank'
    c9Link.rel = 'noopener noreferrer'
    c9Link.setAttribute('aria-label', 'Visit Cloud9 website')
    const c9Img = document.createElement('img')
    c9Img.className = 'board-c9-logo'
    c9Img.src = CLOUD9_BRAND_LOGO_URL
    c9Img.alt = 'Cloud9'
    const c9Wordmark = createElement('span', 'board-c9-wordmark', 'Cloud9')
    c9Link.append(c9Img, c9Wordmark)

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

    partnerLogos.append(c9Link, jbLink)

    const footerNote = createElement(
      'p',
      'board-footer-note',
      'Cloud9 × JetBrains Hackathon. Cloud9 and the Cloud9 logo are trademarks of Cloud9 Esports, Inc. Copyright © 2026 JetBrains s.r.o. All JetBrains product names and logos are trademarks of JetBrains s.r.o.',
    )
    footer.append(partnerLogos, footerNote)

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
  }

  private handleMessage(message: BoothBroadcastMessage): void {
    if (message.type === 'leaderboard-updated') {
      this.renderEntries(message.entries)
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
