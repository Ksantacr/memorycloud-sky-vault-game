import type { GamePhaseName } from '../../domain/types'

export class SkyRestoration {
  private stage = 3
  private target = 3

  sync(phase: GamePhaseName, rescued: number): void {
    if (phase === 'pick') return
    if (phase === 'title') {
      this.target = 3
      this.stage = 3
      return
    }
    const rawTarget = Math.floor(rescued / 5)
    this.target = phase === 'victory' ? rawTarget : Math.min(3, rawTarget)
    if (rescued === 0) this.stage = this.target
  }

  advance(seconds: number): number {
    const duration = this.target === 4 && this.stage >= 3 ? 1.1 : 0.85
    this.stage = Math.min(this.target, this.stage + seconds / duration)
    return this.stage
  }
}
