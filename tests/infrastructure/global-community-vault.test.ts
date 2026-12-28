import { afterEach, expect, it, vi } from 'vitest'
import type { CommunitySyncStatus } from '../../src/application/CommunityVault'
import { GlobalCommunityVault } from '../../src/infrastructure/GlobalCommunityVault'

afterEach(() => vi.unstubAllGlobals())

function startVault(write: () => Promise<Response>) {
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval, clearInterval }))
  vi.stubGlobal('fetch', (_url: string, request: RequestInit) =>
    request.method === 'GET' ? Response.json({ total: 10 }) : write())
  const vault = new GlobalCommunityVault()
  const updates: { total?: number; status: CommunitySyncStatus }[] = []
  const stop = vault.watch((progress, status) => {
    updates.push({ total: progress?.total, status })
  })
  return { vault, updates, stop }
}

it('continues with the next rescue after a permanently invalid receipt', async () => {
  const write = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ total: 11 }))
  const { vault, updates, stop } = startVault(write)
  try {
    vault.contribute()
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 11, status: { pending: 0, rejected: 1 },
    }))
  } finally {
    stop()
  }
})

it('shows each confirmed rescue while the next delivery is still in flight', async () => {
  let finish!: (response: Response) => void
  const slow = new Promise<Response>(resolve => { finish = resolve })
  const write = vi.fn().mockResolvedValueOnce(Response.json({ total: 11 })).mockReturnValueOnce(slow)
  const { vault, updates, stop } = startVault(write)
  try {
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({ total: 10 }))
    vault.contribute()
    vault.contribute()
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 11, status: { pending: 1 },
    }))
    finish(Response.json({ total: 12 }))
    await vi.waitFor(() => expect(updates.at(-1)).toMatchObject({
      total: 12, status: { pending: 0 },
    }))
  } finally {
    stop()
  }
})
