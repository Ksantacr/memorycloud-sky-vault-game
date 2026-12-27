export const COMMUNITY_KEY = 'memorycloud.community.v1'

export class LocalCommunityVault {
  private fallback: number | null = null

  load(): number {
    if (this.fallback !== null) return this.fallback
    try {
      const total = Number(localStorage.getItem(COMMUNITY_KEY))
      return Number.isSafeInteger(total) && total >= 0 ? total : 0
    } catch {
      this.fallback = 0
      return 0
    }
  }

  save(total: number): void {
    try {
      localStorage.setItem(COMMUNITY_KEY, String(total))
      this.fallback = null
    } catch {
      this.fallback = total
    }
  }

  get temporary(): boolean {
    return this.fallback !== null
  }
}
