import type { AudioPort, AudioUiState } from '../../application/ports'
import type { CrateContent, DomainEvent, DriftTempo, EndReason } from '../../domain/types'

type MusicTrackName = 'title' | 'gameplay' | 'victory'
type TrackState = 'none' | MusicTrackName

interface ActiveMusicVoice {
  readonly track: MusicTrackName
  readonly source: AudioBufferSourceNode
  readonly gain: GainNode
}

const MUSIC_TRACKS: readonly MusicTrackName[] = ['title', 'gameplay', 'victory']
const PENTATONIC_PICK_RATIOS: readonly number[] = [1, 1.122462, 1.259921, 1.498307, 1.681793]

const MASTER_LINEAR_GAIN = 0.85
const MUSIC_BUS_GAIN = 0.36
const SFX_BUS_GAIN = 0.74
const CROSSFADE_SECONDS = 0.65
const GAMEOVER_FILTER_HZ = 950
const GAMEOVER_MUSIC_GAIN = 0.42
const MIN_EXPONENTIAL_GAIN = 0.0001
const NOISE_DURATION_SECONDS = 1.2

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function resolveAudioBaseUrl(): string {
  const base = import.meta.env.BASE_URL ?? '/'
  return base.endsWith('/') ? base : `${base}/`
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') {
    return null
  }
  const win = window as Window & { webkitAudioContext?: new () => AudioContext }
  if (typeof window.AudioContext === 'function') {
    return window.AudioContext
  }
  if (typeof win.webkitAudioContext === 'function') {
    return win.webkitAudioContext
  }
  return null
}

export class HybridAudioEngine implements AudioPort {
  private context: AudioContext | null = null
  private masterGain: GainNode | null = null
  private musicBusGain: GainNode | null = null
  private musicDuckGain: GainNode | null = null
  private musicFilter: BiquadFilterNode | null = null
  private sfxCompressor: DynamicsCompressorNode | null = null
  private sfxBusGain: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null

  private readonly musicBuffers = new Map<MusicTrackName, AudioBuffer>()
  private readonly trackLoads = new Map<MusicTrackName, Promise<void>>()
  private activeMusic: ActiveMusicVoice | null = null
  private currentTrack: TrackState = 'none'
  private desiredTrack: TrackState = 'none'
  private driftTempo: DriftTempo = 'slow'
  private driftUrgency = 0
  private inGameOverMellow = false

  private unlocked = false
  private muted = false
  private disposed = false
  private sfxPlayedCount = 0
  private oscillatorsStarted = 0

  unlock(): void {
    if (this.disposed) {
      return
    }
    this.ensureAudioGraph()
    if (this.context === null) {
      return
    }
    if (this.desiredTrack === 'none') {
      this.desiredTrack = 'title'
      this.currentTrack = 'title'
    }
    this.preloadMusicTracks()

    if (this.context.state === 'running') {
      this.handleContextRunning()
      return
    }
    this.resumeContextSafely(this.context)
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    this.syncMasterGain()
  }

  isMuted(): boolean {
    return this.muted
  }

  isRunning(): boolean {
    return this.context !== null && this.context.state === 'running'
  }

  getUiState(): AudioUiState {
    if (this.muted) {
      return 'muted'
    }
    if (this.isRunning()) {
      return 'on'
    }
    return 'locked'
  }

  toggleMute(): boolean {
    if (this.disposed) {
      return this.muted
    }
    this.ensureAudioGraph()
    if (!this.muted && this.context !== null && this.context.state !== 'running') {
      this.unlock()
      return false
    }
    const nextMuted = !this.muted
    this.setMuted(nextMuted)
    if (!nextMuted) {
      this.unlock()
    }
    return this.muted
  }

  handleEvent(event: DomainEvent): void {
    if (this.disposed) {
      return
    }
    switch (event.type) {
      case 'run-started':
        this.handleRunStarted()
        break
      case 'crates-wrapped':
        this.playCratesWrapped()
        break
      case 'drift-tempo-changed':
        if (event.tempo === 'fast') this.playFastDriftWhoosh()
        break
      case 'crate-picked':
        this.playCratePicked(event.content, event.pickIndex)
        break
      case 'xray-charge-ready':
        this.playXRayChargeReady()
        break
      case 'xray-activated':
        if (event.source === 'scan') this.playXRayActivated()
        break
      case 'overclock-activated':
        this.playOverclockActivated()
        break
      case 'bug-hit':
        this.playBugHit()
        break
      case 'wave-cleared':
        this.playWaveCleared(event.flawless)
        break
      case 'countdown-tick':
        this.playCountdownTick(event.secondsLeft)
        break
      case 'run-ended':
        this.handleRunEnded(event.reason)
        break
      case 'reset-to-title':
        this.handleResetToTitle()
        break
      default:
        break
    }
  }

  setDriftIntensity(tempo: DriftTempo, urgency: number): void {
    // Small filter steps glide together without scheduling a new target every frame.
    const level = Math.round(clamp(urgency, 0, 1) * 20) / 20
    if (this.driftTempo === tempo && this.driftUrgency === level) return
    this.driftTempo = tempo
    this.driftUrgency = level
    this.applyDriftModulation()
  }

  getDiagnostics(): {
    readonly unlocked: boolean
    readonly muted: boolean
    readonly musicLoaded: boolean
    readonly currentTrack: string
    readonly sfxPlayedCount: number
    readonly oscillatorsStarted: number
  } {
    return {
      unlocked: this.unlocked,
      muted: this.muted,
      musicLoaded: this.musicBuffers.size > 0,
      currentTrack: this.currentTrack,
      sfxPlayedCount: this.sfxPlayedCount,
      oscillatorsStarted: this.oscillatorsStarted,
    }
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.stopActiveMusicImmediately()
    this.musicBuffers.clear()
    this.trackLoads.clear()
    this.noiseBuffer = null

    if (this.context !== null) {
      const ctx = this.context
      this.context = null
      ctx.removeEventListener('statechange', this.handleContextStateChange)
      ctx.close().catch(() => {})
    }
    this.masterGain?.disconnect()
    this.musicBusGain?.disconnect()
    this.musicDuckGain?.disconnect()
    this.musicFilter?.disconnect()
    this.sfxCompressor?.disconnect()
    this.sfxBusGain?.disconnect()
    this.masterGain = null
    this.musicBusGain = null
    this.musicDuckGain = null
    this.musicFilter = null
    this.sfxCompressor = null
    this.sfxBusGain = null
  }

  private ensureAudioGraph(): void {
    if (this.context !== null) {
      return
    }
    const Ctor = getAudioContextConstructor()
    if (Ctor === null) {
      return
    }
    try {
      const ctx = new Ctor()
      const masterGain = ctx.createGain()
      masterGain.gain.value = this.muted ? 0 : MASTER_LINEAR_GAIN
      masterGain.connect(ctx.destination)

      const musicBusGain = ctx.createGain()
      musicBusGain.gain.value = MUSIC_BUS_GAIN
      musicBusGain.connect(masterGain)

      const musicDuckGain = ctx.createGain()
      musicDuckGain.gain.value = 1
      musicDuckGain.connect(musicBusGain)

      const musicFilter = ctx.createBiquadFilter()
      musicFilter.type = 'lowpass'
      musicFilter.frequency.value = 14000
      musicFilter.Q.value = 0.7
      musicFilter.connect(musicDuckGain)

      const sfxBusGain = ctx.createGain()
      sfxBusGain.gain.value = SFX_BUS_GAIN
      sfxBusGain.connect(masterGain)

      const sfxCompressor = ctx.createDynamicsCompressor()
      sfxCompressor.threshold.value = -14
      sfxCompressor.knee.value = 18
      sfxCompressor.ratio.value = 6
      sfxCompressor.attack.value = 0.004
      sfxCompressor.release.value = 0.18
      sfxCompressor.connect(sfxBusGain)

      this.context = ctx
      ctx.addEventListener('statechange', this.handleContextStateChange)
      this.masterGain = masterGain
      this.musicBusGain = musicBusGain
      this.musicDuckGain = musicDuckGain
      this.musicFilter = musicFilter
      this.sfxBusGain = sfxBusGain
      this.sfxCompressor = sfxCompressor
      this.noiseBuffer = this.buildNoiseBuffer(ctx)
    } catch {
      this.context = null
    }
  }

  private readonly handleContextStateChange = (): void => {
    if (this.context?.state === 'running') {
      this.handleContextRunning()
    }
  }

  private handleContextRunning(): void {
    if (this.disposed || this.context === null || this.context.state !== 'running') {
      return
    }
    this.unlocked = true
    this.syncMasterGain()
    const targetTrack = this.desiredTrack === 'none' ? 'title' : this.desiredTrack
    if (this.activeMusic?.track !== targetTrack) {
      this.transitionToTrack(targetTrack)
    }
  }

  private syncMasterGain(): void {
    if (this.context === null || this.masterGain === null) {
      return
    }
    const target = this.muted ? 0 : MASTER_LINEAR_GAIN
    const now = this.context.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(target, now, 0.015)
  }

  private resumeContextSafely(ctx: AudioContext): void {
    if (ctx.state === 'running') {
      this.handleContextRunning()
      return
    }
    if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
      ctx.resume()
        .then(() => this.handleContextRunning())
        .catch(() => {})
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleCount = Math.floor(ctx.sampleRate * NOISE_DURATION_SECONDS)
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
    const channel = buffer.getChannelData(0)
    for (let i = 0; i < sampleCount; i += 1) {
      channel[i] = Math.random() * 2 - 1
    }
    return buffer
  }

  private preloadMusicTracks(): void {
    for (const track of MUSIC_TRACKS) {
      this.loadTrack(track)
    }
  }

  private loadTrack(track: MusicTrackName): void {
    if (this.musicBuffers.has(track) || this.trackLoads.has(track)) {
      return
    }
    if (this.context === null || typeof fetch !== 'function') {
      return
    }
    const url = `${resolveAudioBaseUrl()}audio/${track}.mp3`
    const loadPromise = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} loading ${url}`)
        }
        return response.arrayBuffer()
      })
      .then((bytes) => {
        if (this.disposed || this.context === null) {
          return null
        }
        return this.context.decodeAudioData(bytes)
      })
      .then((decoded) => {
        if (decoded === null || this.disposed) {
          return
        }
        this.musicBuffers.set(track, decoded)
        if (this.desiredTrack === track && this.activeMusic?.track !== track) {
          this.transitionToTrack(track)
        }
      })
      .catch(() => {
        // Silent fallback in headless or offline environments.
      })

    this.trackLoads.set(track, loadPromise)
  }

  private handleRunStarted(): void {
    this.inGameOverMellow = false
    this.driftTempo = 'slow'
    this.driftUrgency = 0
    this.transitionToTrack('gameplay')
  }

  private handleResetToTitle(): void {
    this.inGameOverMellow = false
    this.driftTempo = 'slow'
    this.driftUrgency = 0
    this.transitionToTrack('title')
  }

  private handleRunEnded(reason: Exclude<EndReason, null>): void {
    if (reason === 'vault-complete') {
      this.inGameOverMellow = false
      this.duckMusic(-5, 0.35)
      this.playVictoryFanfare()
      this.transitionToTrack('victory')
      return
    }
    this.inGameOverMellow = true
    this.applyGameOverMellowFade()
    this.playGameOverGlide()
  }

  private transitionToTrack(track: MusicTrackName): void {
    this.desiredTrack = track
    this.currentTrack = track

    if (this.context === null || this.musicFilter === null) {
      return
    }
    const buffer = this.musicBuffers.get(track)
    if (buffer === undefined) {
      this.loadTrack(track)
      return
    }
    if (this.context.state !== 'running') {
      return
    }
    if (this.activeMusic?.track === track) {
      this.restoreTrackPresence(track)
      return
    }

    const now = this.context.currentTime
    this.fadeOutActiveMusic(now)

    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.loop = true

    const gain = this.context.createGain()
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(1, now + CROSSFADE_SECONDS)

    source.connect(gain)
    gain.connect(this.musicFilter)
    source.start(now)

    this.activeMusic = { track, source, gain }
    this.restoreTrackPresence(track, true)
  }

  private restoreTrackPresence(track: MusicTrackName, fadingIn = false): void {
    if (this.context === null || this.musicFilter === null || this.activeMusic === null) {
      return
    }
    const now = this.context.currentTime
    if (this.inGameOverMellow) {
      this.applyGameOverMellowFade()
      return
    }
    const targetCutoff = track === 'victory' ? 16000 : track === 'title' ? 14000 : this.resolveGameplayFilterHz()
    this.musicFilter.frequency.setTargetAtTime(targetCutoff, now, 0.16)
    if (!fadingIn) this.activeMusic.gain.gain.setTargetAtTime(1, now, 0.18)
  }

  private fadeOutActiveMusic(now: number): void {
    const previous = this.activeMusic
    if (previous === null) {
      return
    }
    this.activeMusic = null
    try {
      const gain = previous.gain.gain
      const current = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(current, now)
      gain.linearRampToValueAtTime(0, now + CROSSFADE_SECONDS)
      previous.source.stop(now + CROSSFADE_SECONDS + 0.05)
      previous.source.onended = () => {
        previous.source.disconnect()
        previous.gain.disconnect()
      }
    } catch {
      previous.source.disconnect()
      previous.gain.disconnect()
    }
  }

  private stopActiveMusicImmediately(): void {
    const active = this.activeMusic
    if (active === null) {
      return
    }
    this.activeMusic = null
    try {
      active.source.stop()
    } catch {
      // Ignore already-stopped source.
    }
    active.source.disconnect()
    active.gain.disconnect()
  }

  private resolveGameplayFilterHz(): number {
    const baseHz = this.driftTempo === 'fast' ? 11500 : 10000
    return baseHz + this.driftUrgency * 1500
  }

  private applyDriftModulation(): void {
    if (this.context === null || this.musicFilter === null || this.inGameOverMellow) {
      return
    }
    if (this.activeMusic?.track !== 'gameplay') {
      return
    }
    const now = this.context.currentTime
    this.musicFilter.frequency.setTargetAtTime(this.resolveGameplayFilterHz(), now, 0.24)
  }

  private applyGameOverMellowFade(): void {
    if (this.context === null || this.musicFilter === null) {
      return
    }
    const now = this.context.currentTime
    this.musicFilter.frequency.setTargetAtTime(GAMEOVER_FILTER_HZ, now, 0.25)
    if (this.activeMusic !== null) {
      this.activeMusic.gain.gain.setTargetAtTime(GAMEOVER_MUSIC_GAIN, now, 0.25)
    }
  }

  private duckMusic(depthDb: number, recoverySeconds: number): void {
    if (this.context === null || this.musicDuckGain === null || this.muted) {
      return
    }
    const now = this.context.currentTime
    const duckLinear = dbToLinear(depthDb)
    const gain = this.musicDuckGain.gain
    const current = gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(current, now)
    gain.linearRampToValueAtTime(duckLinear, now + 0.035)
    gain.setTargetAtTime(1, now + 0.05, recoverySeconds / 3)
  }

  private canPlaySfx(): boolean {
    if (this.muted || this.context === null || this.sfxCompressor === null) {
      return false
    }
    this.resumeContextSafely(this.context)
    return true
  }

  private recordSfxPlay(): void {
    this.sfxPlayedCount += 1
  }

  private startTone(options: {
    readonly type: OscillatorType
    readonly startFreq: number
    readonly endFreq?: number
    readonly startTime: number
    readonly duration: number
    readonly peakGain: number
    readonly attack?: number
    readonly detuneCents?: number
    readonly destination?: AudioNode
    readonly onEnded?: () => void
  }): void {
    if (this.context === null || this.sfxCompressor === null) {
      return
    }
    const osc = this.context.createOscillator()
    const env = this.context.createGain()
    osc.type = options.type
    osc.frequency.setValueAtTime(Math.max(20, options.startFreq), options.startTime)
    if (options.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, options.endFreq),
        options.startTime + options.duration,
      )
    }
    if (options.detuneCents !== undefined) {
      osc.detune.setValueAtTime(options.detuneCents, options.startTime)
    }

    const attack = Math.max(0.006, options.attack ?? 0.012)
    const releaseEnd = options.startTime + options.duration
    env.gain.setValueAtTime(MIN_EXPONENTIAL_GAIN, options.startTime)
    env.gain.linearRampToValueAtTime(options.peakGain, options.startTime + attack)
    env.gain.exponentialRampToValueAtTime(MIN_EXPONENTIAL_GAIN, releaseEnd)

    osc.connect(env)
    env.connect(options.destination ?? this.sfxCompressor)
    osc.start(options.startTime)
    osc.stop(releaseEnd + 0.03)
    osc.onended = () => {
      osc.disconnect()
      env.disconnect()
      options.onEnded?.()
    }
    this.oscillatorsStarted += 1
  }

  private startNoiseBurst(options: {
    readonly startTime: number
    readonly duration: number
    readonly filterType: BiquadFilterType
    readonly startFreq: number
    readonly endFreq?: number
    readonly q?: number
    readonly peakGain: number
  }): void {
    if (this.context === null || this.sfxCompressor === null || this.noiseBuffer === null) {
      return
    }
    const source = this.context.createBufferSource()
    source.buffer = this.noiseBuffer

    const filter = this.context.createBiquadFilter()
    filter.type = options.filterType
    filter.frequency.setValueAtTime(Math.max(40, options.startFreq), options.startTime)
    if (options.endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, options.endFreq),
        options.startTime + options.duration,
      )
    }
    filter.Q.value = options.q ?? 1.2

    const env = this.context.createGain()
    env.gain.setValueAtTime(MIN_EXPONENTIAL_GAIN, options.startTime)
    env.gain.linearRampToValueAtTime(options.peakGain, options.startTime + 0.01)
    env.gain.exponentialRampToValueAtTime(MIN_EXPONENTIAL_GAIN, options.startTime + options.duration)

    source.connect(filter)
    filter.connect(env)
    env.connect(this.sfxCompressor)
    source.start(options.startTime, 0, options.duration + 0.02)
    source.onended = () => {
      source.disconnect()
      filter.disconnect()
      env.disconnect()
    }
  }

  private playCratesWrapped(): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime

    this.startTone({
      type: 'triangle',
      startFreq: 145,
      endFreq: 52,
      startTime: now,
      duration: 0.16,
      peakGain: 0.24,
      attack: 0.005,
    })
    this.startNoiseBurst({
      startTime: now + 0.01,
      duration: 0.075,
      filterType: 'bandpass',
      startFreq: 2450,
      endFreq: 1400,
      q: 3.5,
      peakGain: 0.14,
    })
    this.startTone({
      type: 'triangle',
      startFreq: 980,
      endFreq: 480,
      startTime: now + 0.012,
      duration: 0.045,
      peakGain: 0.045,
      attack: 0.002,
    })
  }

  private playFastDriftWhoosh(): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const intensityBoost = 1 + this.driftUrgency * 0.22

    this.startNoiseBurst({
      startTime: now,
      duration: 0.42,
      filterType: 'bandpass',
      startFreq: 320,
      endFreq: 1950 * intensityBoost,
      q: 2.4,
      peakGain: 0.16,
    })
    this.startTone({
      type: 'sine',
      startFreq: 260,
      endFreq: 620 * intensityBoost,
      startTime: now + 0.02,
      duration: 0.36,
      peakGain: 0.045,
      attack: 0.04,
    })
  }

  private playCratePicked(content: CrateContent, pickIndex: number): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    switch (content.kind) {
      case 'collectible':
        this.playCollectiblePop(pickIndex)
        break
      case 'coin':
        this.playCoinPing()
        break
      case 'time':
        this.playTimeChime()
        break
      case 'life':
        this.playLifePulse()
        break
      case 'bug':
        break
    }
  }

  private playCollectiblePop(pickIndex: number): void {
    if (this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const step = clamp(pickIndex - 1, 0, PENTATONIC_PICK_RATIOS.length - 1)
    const rootFreq = 587.33 * PENTATONIC_PICK_RATIOS[step]
    const fifthFreq = rootFreq * 1.498307

    this.startTone({
      type: 'sine',
      startFreq: rootFreq,
      startTime: now,
      duration: 0.32,
      peakGain: 0.18,
    })
    this.startTone({
      type: 'sine',
      startFreq: fifthFreq,
      startTime: now + 0.035,
      duration: 0.26,
      peakGain: 0.07,
    })
  }

  private playCoinPing(): void {
    if (this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime

    this.startTone({
      type: 'sine',
      startFreq: 987.77,
      startTime: now,
      duration: 0.11,
      peakGain: 0.14,
      attack: 0.004,
    })
    this.startTone({
      type: 'triangle',
      startFreq: 1479.98,
      startTime: now + 0.055,
      duration: 0.22,
      peakGain: 0.14,
      attack: 0.004,
    })
    this.startTone({
      type: 'sine',
      startFreq: 2959.96,
      startTime: now + 0.055,
      duration: 0.16,
      peakGain: 0.06,
      attack: 0.003,
    })
  }

  private playTimeChime(): void {
    if (this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const notes: readonly number[] = [659.25, 880, 1318.51]

    notes.forEach((freq, idx) => {
      const onset = now + idx * 0.05
      this.startTone({
        type: 'sine',
        startFreq: freq,
        startTime: onset,
        duration: 0.34,
        peakGain: 0.11,
        detuneCents: idx * 2 - 2,
      })
      this.startTone({
        type: 'triangle',
        startFreq: freq * 2,
        startTime: onset,
        duration: 0.2,
        peakGain: 0.04,
      })
    })
  }

  private playLifePulse(): void {
    if (this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const chord: readonly number[] = [392, 493.88, 587.33, 783.99]

    chord.forEach((freq, idx) => {
      this.startTone({
        type: idx === 0 ? 'sine' : 'triangle',
        startFreq: freq,
        startTime: now + idx * 0.045,
        duration: 0.36,
        peakGain: idx === 0 ? 0.16 : 0.1,
        attack: 0.015,
      })
    })
  }

  private playXRayChargeReady(): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime

    this.startTone({
      type: 'triangle',
      startFreq: 740,
      startTime: now,
      duration: 0.1,
      peakGain: 0.12,
      attack: 0.004,
    })
    this.startTone({
      type: 'sine',
      startFreq: 1108.73,
      startTime: now + 0.085,
      duration: 0.16,
      peakGain: 0.14,
      attack: 0.004,
    })
  }

  private playXRayActivated(): void {
    if (!this.canPlaySfx() || this.context === null || this.sfxCompressor === null) {
      return
    }
    this.recordSfxPlay()
    this.duckMusic(-3, 0.4)
    const now = this.context.currentTime

    const filter = this.context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 6
    filter.frequency.setValueAtTime(240, now)
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.24)
    filter.frequency.exponentialRampToValueAtTime(680, now + 0.56)
    filter.connect(this.sfxCompressor)

    this.startTone({
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 880,
      startTime: now,
      duration: 0.5,
      peakGain: 0.18,
      attack: 0.02,
      destination: filter,
      onEnded: () => filter.disconnect(),
    })
    this.startTone({
      type: 'sine',
      startFreq: 1320,
      endFreq: 660,
      startTime: now + 0.06,
      duration: 0.42,
      peakGain: 0.1,
      attack: 0.02,
    })
    this.startNoiseBurst({
      startTime: now,
      duration: 0.48,
      filterType: 'bandpass',
      startFreq: 520,
      endFreq: 2900,
      q: 4,
      peakGain: 0.12,
    })
  }

  private playOverclockActivated(): void {
    if (!this.canPlaySfx() || this.context === null || this.sfxCompressor === null) {
      return
    }
    this.recordSfxPlay()
    this.duckMusic(-3, 0.4)
    const now = this.context.currentTime

    const surgeFilter = this.context.createBiquadFilter()
    surgeFilter.type = 'lowpass'
    surgeFilter.Q.value = 5
    surgeFilter.frequency.setValueAtTime(180, now)
    surgeFilter.frequency.exponentialRampToValueAtTime(3200, now + 0.28)
    surgeFilter.connect(this.sfxCompressor)

    this.startTone({
      type: 'sawtooth',
      startFreq: 140,
      endFreq: 560,
      startTime: now,
      duration: 0.34,
      peakGain: 0.19,
      attack: 0.012,
      destination: surgeFilter,
      onEnded: () => surgeFilter.disconnect(),
    })
    this.startTone({
      type: 'sine',
      startFreq: 1046.5,
      startTime: now + 0.12,
      duration: 0.28,
      peakGain: 0.13,
    })
    this.startTone({
      type: 'triangle',
      startFreq: 1567.98,
      startTime: now + 0.15,
      duration: 0.28,
      peakGain: 0.1,
    })
  }

  private playBugHit(): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    this.duckMusic(-3, 0.4)
    const now = this.context.currentTime

    this.startTone({
      type: 'sine',
      startFreq: 165,
      endFreq: 38,
      startTime: now,
      duration: 0.24,
      peakGain: 0.32,
      attack: 0.004,
    })
    this.startNoiseBurst({
      startTime: now,
      duration: 0.16,
      filterType: 'bandpass',
      startFreq: 1300,
      endFreq: 340,
      q: 1.8,
      peakGain: 0.26,
    })

    const glitchPitches: readonly number[] = [420, 195, 510, 140]
    glitchPitches.forEach((freq, idx) => {
      this.startTone({
        type: 'square',
        startFreq: freq,
        startTime: now + idx * 0.032,
        duration: 0.03,
        peakGain: 0.08,
        attack: 0.001,
      })
    })
  }

  private playWaveCleared(flawless: boolean): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const notes: readonly number[] = flawless
      ? [523.25, 659.25, 783.99, 1046.5]
      : [523.25, 659.25]

    notes.forEach((freq, idx) => {
      const onset = now + idx * 0.075
      this.startTone({
        type: 'triangle',
        startFreq: freq,
        startTime: onset,
        duration: flawless ? 0.42 : 0.28,
        peakGain: flawless ? 0.13 : 0.1,
        detuneCents: -3,
      })
      this.startTone({
        type: 'sine',
        startFreq: freq * 2,
        startTime: onset,
        duration: flawless ? 0.28 : 0.18,
        peakGain: flawless ? 0.065 : 0.04,
        detuneCents: 4,
      })
    })
  }

  private playCountdownTick(secondsLeft: number): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const urgency = clamp(3 - secondsLeft, 0, 2)
    const pitch = 520 + urgency * 180

    this.startTone({
      type: 'sine',
      startFreq: 118 + urgency * 24,
      endFreq: 56,
      startTime: now,
      duration: 0.11,
      peakGain: 0.14 + urgency * 0.03,
      attack: 0.003,
    })
    this.startTone({
      type: 'triangle',
      startFreq: pitch,
      endFreq: pitch * 0.72,
      startTime: now,
      duration: 0.07,
      peakGain: 0.09 + urgency * 0.02,
      attack: 0.002,
    })
  }

  private playVictoryFanfare(): void {
    if (!this.canPlaySfx() || this.context === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime
    const arpeggio: readonly number[] = [523.25, 659.25, 783.99, 987.77, 1174.66]

    arpeggio.forEach((freq, idx) => {
      const onset = now + idx * 0.08
      this.startTone({
        type: 'triangle',
        startFreq: freq,
        startTime: onset,
        duration: 0.65,
        peakGain: 0.12,
        detuneCents: idx % 2 === 0 ? -4 : 4,
      })
      this.startTone({
        type: 'sine',
        startFreq: freq,
        startTime: onset,
        duration: 0.72,
        peakGain: 0.11,
      })
    })
  }

  private playGameOverGlide(): void {
    if (!this.canPlaySfx() || this.context === null || this.sfxCompressor === null) {
      return
    }
    this.recordSfxPlay()
    const now = this.context.currentTime

    const filter = this.context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(1400, now)
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.65)
    filter.connect(this.sfxCompressor)

    let remaining = 2
    const releaseFilter = () => {
      remaining -= 1
      if (remaining <= 0) {
        filter.disconnect()
      }
    }

    this.startTone({
      type: 'sawtooth',
      startFreq: 392,
      endFreq: 98,
      startTime: now,
      duration: 0.65,
      peakGain: 0.14,
      attack: 0.015,
      detuneCents: -6,
      destination: filter,
      onEnded: releaseFilter,
    })
    this.startTone({
      type: 'sawtooth',
      startFreq: 392,
      endFreq: 98,
      startTime: now,
      duration: 0.65,
      peakGain: 0.14,
      attack: 0.015,
      detuneCents: 6,
      destination: filter,
      onEnded: releaseFilter,
    })
    this.startTone({
      type: 'sine',
      startFreq: 196,
      endFreq: 52,
      startTime: now,
      duration: 0.72,
      peakGain: 0.18,
      attack: 0.015,
    })
  }
}
