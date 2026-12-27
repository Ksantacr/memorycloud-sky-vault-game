import type { BoardBroadcastPort } from '../../application/ports'
import type { BoothBroadcastMessage } from '../../domain/types'

export const BOOTH_BROADCAST_CHANNEL_NAME = 'memorycloud.booth.v1'

type BroadcastHandler = (message: BoothBroadcastMessage) => void

function openChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null
  }
  try {
    return new BroadcastChannel(BOOTH_BROADCAST_CHANNEL_NAME)
  } catch {
    return null
  }
}

export class BroadcastChannelSync implements BoardBroadcastPort {
  private readonly channel: BroadcastChannel | null
  private readonly handlers = new Set<BroadcastHandler>()
  private readonly onMessage: (event: MessageEvent<BoothBroadcastMessage>) => void
  private disposed = false

  constructor() {
    this.channel = openChannel()
    this.onMessage = (event: MessageEvent<BoothBroadcastMessage>) => {
      for (const handler of this.handlers) {
        handler(event.data)
      }
    }
    this.channel?.addEventListener('message', this.onMessage)
  }

  publish(message: BoothBroadcastMessage): void {
    if (this.disposed || this.channel === null) {
      return
    }
    try {
      this.channel.postMessage(message)
    } catch {
      // Ignore broadcast failures across restricted browsing contexts.
    }
  }

  subscribe(handler: BroadcastHandler): () => void {
    if (this.disposed || this.channel === null) {
      return () => {}
    }
    this.handlers.add(handler)
    return () => {
      this.handlers.delete(handler)
    }
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.handlers.clear()
    if (this.channel === null) {
      return
    }
    this.channel.removeEventListener('message', this.onMessage)
    this.channel.close()
  }
}
