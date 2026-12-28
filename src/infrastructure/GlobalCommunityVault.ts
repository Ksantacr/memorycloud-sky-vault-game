import { CommunityVault, type CommunityProgress } from '../application/CommunityVault'

const PREFIX = 'memorycloud.rescue.v1.'
const KEY = /^memorycloud\.rescue\.v1\.[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const ENDPOINT = '/api/community'
type Render = (progress: CommunityProgress | undefined, status: string) => void

// Generate a fresh receipt per pickup, including on HTTP LAN previews.
function receipt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export class GlobalCommunityVault {
  private readonly pending = new Set<string>()
  private total?: number
  private syncing = false
  private offline = false
  private temporary = false
  private render?: Render

  constructor() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (KEY.test(key)) this.pending.add(key.slice(PREFIX.length))
      }
    } catch {
      this.temporary = true
    }
  }

  watch(render: Render): () => void {
    this.render = render
    this.publish()
    void this.sync()
    const timer = window.setInterval(this.sync, 5000)
    window.addEventListener('online', this.sync)
    return () => {
      this.render = undefined
      window.clearInterval(timer)
      window.removeEventListener('online', this.sync)
    }
  }

  contribute(): void {
    const id = receipt()
    this.pending.add(id)
    // One key per receipt prevents simultaneous player tabs overwriting a queue.
    try {
      localStorage.setItem(PREFIX + id, '1')
    } catch {
      this.temporary = true
    }
    this.publish()
    void this.sync()
  }

  private readonly sync = async (): Promise<void> => {
    if (this.syncing) return
    this.syncing = true
    try {
      if (!this.pending.size) await this.exchange()
      for (const id of this.pending) await this.deliver(id)
    } catch {
      this.offline = true
    } finally {
      this.syncing = false
      this.publish()
    }
  }

  private async deliver(id: string): Promise<void> {
    await this.exchange(id)
    this.pending.delete(id)
    try {
      localStorage.removeItem(PREFIX + id)
    } catch {
      this.temporary = true
    }
  }

  private async exchange(id?: string): Promise<void> {
    const response = await fetch(ENDPOINT, {
      method: id ? 'PUT' : 'GET',
      headers: id ? { 'X-Rescue-Id': id } : {},
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      cache: 'no-store', signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error('Vault unavailable')
    const { total } = await response.json()
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid total')
    this.total = Math.max(this.total ?? 0, total)
    this.offline = false
  }

  private publish(): void {
    const pending = this.pending.size
    const state = this.offline ? 'Offline' : 'Anonymous'
    const suffix = this.temporary ? ' · this tab only' : ''
    const status = pending ? `${state} · ${pending} pending${suffix}` : state
    const progress = this.total === undefined ? undefined : new CommunityVault(this.total).progress()
    this.render?.(progress, status)
  }
}
