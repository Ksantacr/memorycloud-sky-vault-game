import { CommunityVault, type CommunityProgress, type CommunitySyncStatus } from '../application/CommunityVault'

const PREFIX = 'memorycloud.rescue.v1.'
const KEY = /^memorycloud\.rescue\.v1\.[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const ENDPOINT = '/api/community'
const DEFAULT_POLL_INTERVAL_MS = 10_000
const DEFAULT_RETRY_INTERVAL_MS = 5_000
type Render = (progress: CommunityProgress | undefined, status: CommunitySyncStatus) => void

export interface CommunityVaultWatchOptions {
  readonly pollIntervalMs?: number
  readonly retryIntervalMs?: number
}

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
  private confirmed = 0
  private reading = false
  private sending = false
  private retrying = false
  private rejected = 0
  private offline = false
  private temporary = false
  private retryTimer?: ReturnType<typeof setTimeout>
  private retryIntervalMs = DEFAULT_RETRY_INTERVAL_MS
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

  watch(render: Render, options: CommunityVaultWatchOptions = {}): () => void {
    const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
    this.retryIntervalMs = options.retryIntervalMs ?? DEFAULT_RETRY_INTERVAL_MS
    this.render = render
    this.publish()
    this.sync()

    const doc = typeof document === 'undefined' ? undefined : document
    const isHidden = (): boolean => doc?.visibilityState === 'hidden'
    const pollTimer = pollIntervalMs > 0
      ? window.setInterval(() => {
          if (isHidden()) return
          this.sync()
        }, pollIntervalMs)
      : undefined
    const handleOnline = (): void => {
      if (pollIntervalMs > 0) {
        this.sync()
        return
      }
      void this.flush()
    }
    const handleVisibility = (): void => {
      if (doc?.visibilityState !== 'visible') return
      if (pollIntervalMs > 0) {
        this.sync()
        return
      }
      if (this.pending.size > 0) void this.flush()
    }
    window.addEventListener('online', handleOnline)
    const listenVisibility = doc !== undefined && typeof doc.addEventListener === 'function'
    if (listenVisibility) doc.addEventListener('visibilitychange', handleVisibility)

    return () => {
      this.render = undefined
      this.clearRetryTimer()
      if (pollTimer !== undefined) window.clearInterval(pollTimer)
      window.removeEventListener('online', handleOnline)
      if (listenVisibility) doc.removeEventListener('visibilitychange', handleVisibility)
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
    if (!this.retrying) void this.flush()
  }

  private readonly sync = (): void => {
    void this.refresh()
    void this.flush()
  }

  private async refresh(): Promise<void> {
    if (this.reading) return
    this.reading = true
    const baseline = this.confirmed
    try {
      await this.exchange()
    } catch {
      if (this.confirmed === baseline) this.offline = true
    } finally {
      this.reading = false
      this.publish()
    }
  }

  private async flush(): Promise<void> {
    if (this.sending || !this.pending.size) return
    this.sending = true
    this.clearRetryTimer()
    try {
      while (this.pending.size > 0) {
        const next = this.pending.values().next().value
        if (next === undefined) break
        await this.deliver(next)
      }
    } catch {
      this.retrying = true
      this.publish()
      this.scheduleRetry()
    } finally {
      this.sending = false
    }
  }

  private scheduleRetry(): void {
    if (!this.pending.size || this.retryTimer !== undefined) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      if (!this.pending.size) return
      void this.flush()
    }, this.retryIntervalMs)
  }

  private clearRetryTimer(): void {
    if (this.retryTimer === undefined) return
    clearTimeout(this.retryTimer)
    this.retryTimer = undefined
  }

  private async deliver(id: string): Promise<void> {
    const result = await this.exchange(id)
    if (result === 'rejected') this.rejected += 1
    this.pending.delete(id)
    if (result === 'confirmed' || !this.pending.size) this.retrying = false
    try {
      localStorage.removeItem(PREFIX + id)
    } catch {
      this.temporary = true
    }
    this.publish()
  }

  private async exchange(id?: string): Promise<'confirmed' | 'rejected'> {
    const response = await fetch(ENDPOINT, {
      method: id ? 'PUT' : 'GET',
      headers: id ? { 'X-Rescue-Id': id } : {},
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      cache: 'no-store', signal: AbortSignal.timeout(4000),
    })
    // Only a malformed receipt is terminal. Keep throttled and failed writes for retry.
    if (id && response.status === 400) return 'rejected'
    if (!response.ok) throw new Error('Vault unavailable')
    const { total } = await response.json()
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid total')
    this.total = Math.max(this.total ?? 0, total)
    this.confirmed += 1
    this.offline = false
    return 'confirmed'
  }

  private publish(): void {
    const progress = this.total === undefined ? undefined : new CommunityVault(this.total).progress()
    this.render?.(progress, {
      pending: this.pending.size,
      rejected: this.rejected,
      offline: this.offline,
      retrying: this.retrying,
      temporary: this.temporary,
    })
  }
}
