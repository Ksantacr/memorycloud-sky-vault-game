import { afterEach, describe, expect, it, vi } from 'vitest'
import { HybridAudioEngine } from '../../src/infrastructure/audio/HybridAudioEngine'

interface FakeAudioParam {
  value: number
  cancelScheduledValues: ReturnType<typeof vi.fn>
  setTargetAtTime: ReturnType<typeof vi.fn>
  setValueAtTime: ReturnType<typeof vi.fn>
  linearRampToValueAtTime: ReturnType<typeof vi.fn>
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>
}

interface FakeSourceNode {
  buffer: AudioBuffer | null
  loop: boolean
  onended: (() => void) | null
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
}

function createAudioParam(initial = 0): FakeAudioParam {
  return {
    value: initial,
    cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
}

function createFakeAudioContextClass(initialState: AudioContextState) {
  const listeners = new Set<EventListenerOrEventListenerObject>()
  const sources: FakeSourceNode[] = []
  let activeInstance: FakeAudioContext | null = null

  class FakeAudioContext {
    state: AudioContextState = initialState
    currentTime = 0
    sampleRate = 44100
    destination = {}
    resumeCalls = 0
    allowResume = initialState === 'running'
    closed = false

    constructor() {
      activeInstance = this
    }

    addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
      if (type === 'statechange') {
        listeners.add(listener)
      }
    }

    removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
      if (type === 'statechange') {
        listeners.delete(listener)
      }
    }

    createGain() {
      return {
        gain: createAudioParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      }
    }

    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: createAudioParam(14000),
        Q: createAudioParam(0.7),
        connect: vi.fn(),
        disconnect: vi.fn(),
      }
    }

    createDynamicsCompressor() {
      return {
        threshold: createAudioParam(-14),
        knee: createAudioParam(18),
        ratio: createAudioParam(6),
        attack: createAudioParam(0.004),
        release: createAudioParam(0.18),
        connect: vi.fn(),
        disconnect: vi.fn(),
      }
    }

    createBuffer(_channels: number, length: number, sampleRate: number) {
      const data = new Float32Array(length)
      return {
        sampleRate,
        length,
        getChannelData: () => data,
      }
    }

    createBufferSource(): FakeSourceNode {
      const source: FakeSourceNode = {
        buffer: null,
        loop: false,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      sources.push(source)
      return source
    }

    async decodeAudioData(): Promise<AudioBuffer> {
      return { duration: 10 } as AudioBuffer
    }

    resume(): Promise<void> {
      this.resumeCalls += 1
      if (!this.allowResume) {
        return Promise.resolve()
      }
      return new Promise<void>((resolve) => {
        this.state = 'running'
        for (const listener of listeners) {
          if (typeof listener === 'function') {
            listener(new Event('statechange'))
          }
        }
        resolve()
      })
    }

    close(): Promise<void> {
      this.closed = true
      this.state = 'closed'
      return Promise.resolve()
    }
  }

  return {
    AudioContext: FakeAudioContext,
    getInstance: () => activeInstance,
    getSources: () => sources,
    listenerCount: () => listeners.size,
  }
}

async function flushAsync(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve()
  }
}

describe('HybridAudioEngine', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts title music immediately when AudioContext starts running', async () => {
    const fake = createFakeAudioContextClass('running')
    vi.stubGlobal('window', { AudioContext: fake.AudioContext })
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
        }),
      ),
    )

    const engine = new HybridAudioEngine()
    engine.unlock()
    await flushAsync()

    expect(engine.isRunning()).toBe(true)
    expect(engine.getUiState()).toBe('on')
    expect(engine.getDiagnostics().currentTrack).toBe('title')
    expect(fake.getSources()).toHaveLength(1)
    expect(fake.getSources()[0]?.start).toHaveBeenCalledTimes(1)

    engine.playMenuMusic('board')
    expect(engine.getDiagnostics().currentTrack).toBe('victory')
    expect(fake.getSources()).toHaveLength(2)
    engine.playMenuMusic('title')
    expect(engine.getDiagnostics().currentTrack).toBe('title')
    expect(fake.getSources()).toHaveLength(3)
    expect(fetch).toHaveBeenCalledTimes(3)

    engine.dispose()
    expect(fake.listenerCount()).toBe(0)
  })

  it('enables sound on the first toggle when locked and toggles mute normally once running', async () => {
    const fake = createFakeAudioContextClass('suspended')
    vi.stubGlobal('window', { AudioContext: fake.AudioContext })
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
        }),
      ),
    )

    const engine = new HybridAudioEngine()
    engine.unlock()
    await flushAsync()

    // While browser autoplay gate keeps AudioContext suspended, no voice is started yet.
    expect(engine.isRunning()).toBe(false)
    expect(engine.getUiState()).toBe('locked')
    expect(fake.getSources()).toHaveLength(0)

    // Simulate user gesture granting autoplay permission on the first toggle press.
    fake.getInstance()!.allowResume = true
    expect(engine.toggleMute()).toBe(false)
    await flushAsync()

    expect(engine.isRunning()).toBe(true)
    expect(engine.isMuted()).toBe(false)
    expect(engine.getUiState()).toBe('on')
    expect(fake.getSources()).toHaveLength(1)

    // Once running, subsequent toggles flip mute cleanly.
    expect(engine.toggleMute()).toBe(true)
    expect(engine.getUiState()).toBe('muted')

    expect(engine.toggleMute()).toBe(false)
    expect(engine.getUiState()).toBe('on')
    expect(fake.getSources()).toHaveLength(1)

    engine.dispose()
  })
})
