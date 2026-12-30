import { afterEach, expect, it, vi } from 'vitest'
import { CommunityVault, type CommunitySyncStatus } from '../../src/application/CommunityVault'
import { GlobalCommunityVault, type CommunityVaultWatchOptions } from '../../src/infrastructure/GlobalCommunityVault'
import { CommunityMeter } from '../../src/presentation/ui/CommunityMeter'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function createStorageStub() {
  const data = new Map<string, string>()
  const methods: Record<string, unknown> = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
    clear: () => { data.clear() },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
  }
  const storage = new Proxy(methods, {
    get(target, prop) {
      if (prop === 'length') return data.size
      if (typeof prop === 'string' && prop in target) return target[prop]
      return typeof prop === 'string' ? data.get(prop) : undefined
    },
    ownKeys: () => Array.from(data.keys()),
    getOwnPropertyDescriptor: (_target, prop) =>
      typeof prop === 'string' && data.has(prop)
        ? { value: data.get(prop), enumerable: true, configurable: true }
        : undefined,
  })
  return { storage, data }
}

interface FakeElement {
  className: string
  textContent: string
  dataset: Record<string, string>
  max: number
  value: number
  readonly children: FakeElement[]
  setAttribute: () => void
  append: (...nodes: FakeElement[]) => void
  classList: { toggle: (name: string, force?: boolean) => boolean }
}

function createFakeElement(): FakeElement {
  const children: FakeElement[] = []
  const classes = new Set<string>()
  return {
    className: '',
    textContent: '',
    dataset: {},
    max: 0,
    value: 0,
    children,
    setAttribute: () => {},
    append: (...nodes: FakeElement[]) => { children.push(...nodes) },
    classList: {
      toggle: (name: string, force?: boolean) => {
        if (force === undefined) {
          if (classes.has(name)) {
            classes.delete(name)
            return false
          }
          classes.add(name)
          return true
        }
        if (force) {
          classes.add(name)
          return true
        }
        classes.delete(name)
        return false
      },
    },
  }
}

function startVault(
  write: () => Promise<Response>,
  read: () => Promise<Response> = () => Promise.resolve(Response.json({ total: 10 })),
  options?: CommunityVaultWatchOptions,
) {
  const { storage, data } = createStorageStub()
  const win = Object.assign(new EventTarget(), { setInterval, clearInterval })
  vi.stubGlobal('window', win)
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('fetch', (_url: string, request: RequestInit) =>
    request.method === 'GET' ? read() : write())
  const vault = new GlobalCommunityVault()
  const updates: { total?: number; status: CommunitySyncStatus }[] = []
  const stop = vault.watch((progress, status) => {
    updates.push({ total: progress?.total, status })
  }, options)
  return { vault, updates, stop, storage: data, window: win }
}

it('continues with the next rescue after a permanently invalid receipt', async () => {
  const write = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ total: 11 }))
  const { vault, updates, stop, storage } = startVault(write)
  try {
    vault.contribute()
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 11, status: { pending: 0, rejected: 1, offline: false, retrying: false, temporary: false },
    }))
    expect(storage.size).toBe(0)
  } finally {
    stop()
  }
})

it('shows each confirmed rescue while the next delivery is still in flight', async () => {
  let finish!: (response: Response) => void
  const slow = new Promise<Response>(resolve => { finish = resolve })
  const write = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ total: 11 }))
    .mockReturnValueOnce(slow)
  const { vault, updates, stop, storage } = startVault(write)
  try {
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({ total: 10 }))
    vault.contribute()
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 11, status: { pending: 1, offline: false, retrying: false, temporary: false },
    }))
    expect(storage.size).toBe(1)
    finish(Response.json({ total: 12 }))
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 12, status: { pending: 0, offline: false, retrying: false, temporary: false },
    }))
    expect(storage.size).toBe(0)
  } finally {
    stop()
  }
})

it('keeps reads online on 429 retries and clears stored receipts after recovery', async () => {
  const write = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ total: 16 }))
  const read = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ total: 15 }))
    .mockResolvedValue(Response.json({ total: 16 }))
  const { vault, updates, stop, storage, window: win } = startVault(write, read)
  try {
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({ total: 15, status: { offline: false } }))
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 15, status: { pending: 1, offline: false, retrying: true, temporary: false },
    }))
    expect(storage.size).toBe(1)
    win.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 16, status: { pending: 0, offline: false, retrying: false, temporary: false },
    }))
    expect(storage.size).toBe(0)
  } finally {
    stop()
  }
})

it('ignores a stale failing read after a newer confirmation until a later read fails', async () => {
  let failInitialRead!: (reason: unknown) => void
  const initialRead = new Promise<Response>((_resolve, reject) => { failInitialRead = reject })
  const read = vi.fn<() => Promise<Response>>()
    .mockReturnValueOnce(initialRead)
    .mockRejectedValueOnce(new TypeError('network down'))
  const write = vi.fn<() => Promise<Response>>().mockResolvedValueOnce(Response.json({ total: 11 }))
  const { vault, updates, stop, window: win } = startVault(write, read)
  try {
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 11, status: { pending: 0, offline: false },
    }))
    failInitialRead(new TypeError('stale timeout'))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(updates.at(-1)).toMatchObject({ total: 11, status: { offline: false } })
    win.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 11, status: { offline: true },
    }))
  } finally {
    stop()
  }
})

it('keeps retrying visible after an HTTP 400 when another receipt is still queued', async () => {
  let finishSecond!: (response: Response) => void
  const second = new Promise<Response>(resolve => { finishSecond = resolve })
  const write = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockReturnValueOnce(second)
  const { vault, updates, stop, storage, window: win } = startVault(write)
  try {
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({ total: 10 }))
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      status: { pending: 1, retrying: true },
    }))
    vault.contribute()
    expect(storage.size).toBe(2)
    win.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      status: { pending: 1, rejected: 1 },
    }))
    expect(updates.at(-1)?.status.retrying).toBe(true)
    finishSecond(Response.json({ total: 12 }))
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 12, status: { pending: 0, rejected: 1, retrying: false },
    }))
    expect(storage.size).toBe(0)
  } finally {
    stop()
  }
})

it('renders active notices and keeps milestone hints alongside rejected counts', () => {
  vi.stubGlobal('document', { createElement: () => createFakeElement() })
  const meter = new CommunityMeter()
  const hint = (meter.element as unknown as FakeElement).children[3]
  const progress = new CommunityVault(12).progress()

  meter.updateGlobal(undefined, { pending: 0, rejected: 0, offline: false, retrying: false, temporary: false })
  expect(hint.textContent).toBe('Connecting…')

  meter.updateGlobal(progress, { pending: 1, rejected: 0, offline: true, retrying: true, temporary: false })
  expect(hint.textContent).toBe('Offline · 1 pending')

  meter.updateGlobal(progress, { pending: 0, rejected: 1, offline: false, retrying: false, temporary: false })
  expect(hint.textContent).toBe('Anonymous · Storm · 238 rescues to First Light · 1 rejected')
})

it('keeps immediate PUT writes while disabling GET polling during gameplay', async () => {
  vi.useFakeTimers()
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('document', doc)
  const read = vi.fn<() => Promise<Response>>(() => Promise.resolve(Response.json({ total: 10 })))
  const write = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ total: 11 }))
    .mockResolvedValueOnce(Response.json({ total: 12 }))
  const { vault, updates, stop, storage, window: win } = startVault(write, read, { pollIntervalMs: 0 })
  try {
    await vi.advanceTimersByTimeAsync(0)
    expect(read).toHaveBeenCalledTimes(1)

    vault.contribute()
    vault.contribute()
    await vi.advanceTimersByTimeAsync(0)

    expect(write).toHaveBeenCalledTimes(2)
    expect(storage.size).toBe(0)
    expect(updates.at(-1)).toMatchObject({ total: 12, status: { pending: 0 } })

    win.dispatchEvent(new Event('online'))
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    doc.visibilityState = 'visible'
    doc.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(30_000)

    expect(read).toHaveBeenCalledTimes(1)
  } finally {
    stop()
  }
})

it('polls dashboard every 10s while visible and retries failed pending writes without periodic GETs', async () => {
  vi.useFakeTimers()
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('document', doc)

  const read = vi.fn<() => Promise<Response>>(() => Promise.resolve(Response.json({ total: 10 })))
  const write = vi.fn<() => Promise<Response>>()
  const board = startVault(write, read, { pollIntervalMs: 10_000 })
  try {
    await vi.advanceTimersByTimeAsync(0)
    expect(read).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(5_000)
    expect(read).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(5_000)
    expect(read).toHaveBeenCalledTimes(2)

    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(20_000)
    expect(read).toHaveBeenCalledTimes(2)

    doc.visibilityState = 'visible'
    doc.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(read).toHaveBeenCalledTimes(3)
  } finally {
    board.stop()
  }

  const retryRead = vi.fn<() => Promise<Response>>(() => Promise.resolve(Response.json({ total: 10 })))
  const retryWrite = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ total: 11 }))
  const game = startVault(retryWrite, retryRead, { pollIntervalMs: 0, retryIntervalMs: 5_000 })
  try {
    await vi.advanceTimersByTimeAsync(0)
    expect(retryRead).toHaveBeenCalledTimes(1)

    game.vault.contribute()
    await vi.advanceTimersByTimeAsync(0)
    expect(retryWrite).toHaveBeenCalledTimes(1)
    expect(game.updates.at(-1)?.status).toMatchObject({ pending: 1, retrying: true })

    await vi.advanceTimersByTimeAsync(5_000)
    expect(retryWrite).toHaveBeenCalledTimes(2)
    expect(game.updates.at(-1)).toMatchObject({ total: 11, status: { pending: 0, retrying: false } })

    await vi.advanceTimersByTimeAsync(30_000)
    expect(retryRead).toHaveBeenCalledTimes(1)
    expect(retryWrite).toHaveBeenCalledTimes(2)
  } finally {
    game.stop()
  }
})
