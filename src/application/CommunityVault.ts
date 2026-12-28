import type { DomainEvent } from '../domain/types'

const GOAL = 1000
const MILESTONE_SIZE = 250

export class CommunityVault {
  constructor(private total = 0) {}

  accept(event: DomainEvent): boolean {
    if (event.type !== 'crate-picked' || event.content.kind !== 'collectible') return false
    this.total += 1
    return true
  }

  progress() {
    const filled = Math.min(this.total, GOAL)
    return {
      total: this.total,
      goal: GOAL,
      milestones: Math.floor(filled / MILESTONE_SIZE),
      next: Math.min(GOAL, (Math.floor(filled / MILESTONE_SIZE) + 1) * MILESTONE_SIZE),
    }
  }
}

export type CommunityProgress = ReturnType<CommunityVault['progress']>

export interface CommunitySyncStatus {
  readonly pending: number
  readonly rejected: number
  readonly offline: boolean
  readonly retrying: boolean
  readonly temporary: boolean
}
