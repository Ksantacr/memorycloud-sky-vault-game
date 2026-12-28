import type { CommunityProgress, CommunitySyncStatus } from '../../application/CommunityVault'
import { createElement } from './format'

const SKIES = ['Storm', 'First Light', 'Clear Skies', 'Sunset', 'Golden Sky']

export class CommunityMeter {
  readonly element = createElement('section', 'community-meter')
  private readonly count = createElement('strong', 'community-count')
  private readonly label = createElement('strong', 'community-label', 'Cloud9 Community Vault')
  private readonly track = document.createElement('progress')
  private readonly hint = createElement('span', 'community-hint')

  constructor() {
    this.element.dataset.testid = 'community-vault'
    this.track.setAttribute('aria-label', 'Community tools rescued')
    this.element.append(
      this.label,
      this.count,
      this.track,
      this.hint,
    )
  }

  update(progress: CommunityProgress, temporary: boolean): void {
    const { total, goal, milestones, next } = progress
    const previous = this.element.dataset.sky
    this.element.dataset.sky = String(milestones)
    this.count.textContent = total.toLocaleString('en-US') + ' / ' + goal.toLocaleString('en-US')
    this.track.max = goal
    this.track.value = Math.min(total, goal)
    const status = total >= goal
      ? 'Golden Sky unlocked · Mission complete!'
      : SKIES[milestones] + ' · ' + (next - total) + ' rescues to ' + SKIES[milestones + 1]
    this.hint.textContent = temporary ? 'This window only · ' + status : status
    this.element.classList.toggle('is-unlocked', previous !== undefined && Number(previous) < milestones)
  }

  updateGlobal(progress: CommunityProgress | undefined, status: CommunitySyncStatus): void {
    this.label.textContent = 'Global Community Vault'
    const notice = syncNotice(status)
    if (!progress) {
      this.count.textContent = '—'
      this.hint.textContent = notice || 'Connecting…'
      return
    }
    this.update(progress, false)
    const active = status.offline || status.retrying || status.pending > 0
    if (active) {
      this.hint.textContent = notice
      return
    }
    const suffix = status.rejected ? ` · ${status.rejected} rejected` : ''
    this.hint.textContent = 'Anonymous · ' + this.hint.textContent + suffix
  }
}

function syncNotice(status: CommunitySyncStatus): string {
  const parts = []
  if (status.offline) parts.push('Offline')
  if (status.retrying && !status.offline) parts.push('Retrying')
  if (status.pending) parts.push(`${status.pending} pending`)
  if (status.pending && status.temporary) parts.push('this tab only')
  if (status.rejected) parts.push(`${status.rejected} rejected`)
  return parts.join(' · ')
}
