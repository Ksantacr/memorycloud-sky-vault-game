import type { GamePhaseName } from '../../domain/types'

export class SkyRestoration {
  private stage = 3
  private target = 3

  sync(phase: GamePhaseName, rescued: number): void {
    if (phase === 'pick') return
    this.target = phase === 'title' ? 3 : Math.floor(rescued / 5)
    if (rescued === 0 || phase === 'title') this.stage = this.target
  }

  advance(seconds: number): number {
    this.stage = Math.min(this.target, this.stage + seconds / 0.85)
    return this.stage
  }
}
