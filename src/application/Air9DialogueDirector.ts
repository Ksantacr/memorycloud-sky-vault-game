import type { Air9Mood, Air9SpeechDto, DomainEvent, JetBrainsToolId } from '../domain/types'

const DEFAULT_DURATION_MS = 2200
const END_SCREEN_DURATION_MS = 5000

const PRIORITY_AMBIENT = 1
const PRIORITY_NORMAL = 2
const PRIORITY_HIGH = 3
const PRIORITY_CRITICAL = 4
const PRIORITY_TERMINAL = 5

const FAST_DRIFT_LINES: readonly string[] = [
  'Turbo drift — stay locked!',
  'Speed up! Hold focus!',
  'Pro pace! Keep watching!',
]

const PICK_START_LINES: readonly string[] = [
  'Pick 3 crates. Go!',
  "Clock's live — choose 3!",
]

const GENERIC_RESCUE_LINES: readonly string[] = [
  'Tool restored! Keep rolling.',
  'Sharp eyes! Stack growing.',
  'Locked in! Nice grab.',
]

const SPECIAL_TOOL_LINES: Partial<Record<JetBrainsToolId, string>> = {
  rider: 'Rider rescued! Game dev online.',
  junie: 'Junie synced! Agent ready.',
  'jetbrains-air': 'JetBrains Air! Sky cleared.',
  'ai-assistant': 'AI Assistant unlocked!',
  kotlin: 'Kotlin secured! Clean catch.',
}

interface SpeechCandidate {
  readonly line: string
  readonly mood: Air9Mood
  readonly priority: number
  readonly durationMs: number
}

export class Air9DialogueDirector {
  private _current: Air9SpeechDto | null = null
  private _remainingMs = 0
  private _priority = 0
  private _sequence = 0
  private _fastDriftIndex = 0
  private _pickStartIndex = 0
  private _genericRescueIndex = 0

  constructor() {
    this.showTitleGreeting()
  }

  handleEvent = (event: DomainEvent): void => {
    if (event.type === 'reset-to-title') {
      this.reset()
      return
    }
    const candidate = this.resolveCandidate(event)
    if (!candidate) {
      return
    }
    this.tryPresent(candidate)
  }

  tick(dtMs: number): void {
    if (this._remainingMs <= 0 || dtMs <= 0) {
      return
    }
    this._remainingMs = Math.max(0, this._remainingMs - dtMs)
    if (this._remainingMs === 0 && this._priority < PRIORITY_TERMINAL) {
      this._current = null
      this._priority = 0
    }
  }

  getCurrentSpeech(): Air9SpeechDto | null {
    return this._current
  }

  reset(): void {
    this._fastDriftIndex = 0
    this._pickStartIndex = 0
    this._genericRescueIndex = 0
    this.showTitleGreeting()
  }

  private showTitleGreeting(): void {
    this._sequence += 1
    this._priority = PRIORITY_AMBIENT
    this._remainingMs = 0
    this._current = {
      line: 'Vault locked. Ready to track?',
      mood: 'happy',
      durationMs: DEFAULT_DURATION_MS,
      sequence: this._sequence,
    }
  }

  private tryPresent(candidate: SpeechCandidate): void {
    const hasActiveHigherLine = this._remainingMs > 0 && candidate.priority < this._priority
    if (hasActiveHigherLine) {
      return
    }
    this._sequence += 1
    this._priority = candidate.priority
    this._remainingMs = candidate.durationMs
    this._current = {
      line: candidate.line,
      mood: candidate.mood,
      durationMs: candidate.durationMs,
      sequence: this._sequence,
    }
  }

  private resolveCandidate(event: DomainEvent): SpeechCandidate | null {
    switch (event.type) {
      case 'wave-started':
        return this.forWaveStarted(event.isFirstWave)
      case 'drift-started':
        return this.forDriftStarted(event.wave, event.tempo)
      case 'drift-tempo-changed':
        return event.tempo === 'fast' ? this.nextFastDriftLine() : null
      case 'pick-phase-started':
        return this.nextPickStartLine()
      case 'crate-picked':
        return this.forCratePicked(event.content.kind, event.content.toolId)
      case 'final-stretch':
        return speech('Final tools! Finish the stack!', 'focused', PRIORITY_HIGH)
      case 'xray-charge-ready':
        return speech('X-Ray Scan ready! [SPACE]', 'scanning', PRIORITY_HIGH)
      case 'xray-activated':
        return event.source === 'scan'
          ? speech('Scanning vault — look inside!', 'scanning', PRIORITY_HIGH)
          : null
      case 'overclock-activated':
        return speech('Overclocked! Scan + 3s!', 'alarmed', PRIORITY_CRITICAL)
      case 'bug-hit':
        return this.forBugHit(event.livesRemaining)
      case 'wave-cleared':
        return event.flawless
          ? speech('Flawless wave! Combo boost!', 'celebrating', PRIORITY_HIGH)
          : null
      case 'run-ended':
        return this.forRunEnded(event.reason)
      case 'run-started':
      case 'crates-wrapped':
      case 'countdown-tick':
      case 'leaderboard-updated':
      case 'reset-to-title':
        return null
    }
  }

  private forWaveStarted(isFirstWave: boolean): SpeechCandidate | null {
    if (!isFirstWave) {
      return null
    }
    return speech('Eyes on the 20 tools!', 'focused', PRIORITY_AMBIENT)
  }

  private forDriftStarted(wave: number, tempo: 'slow' | 'fast'): SpeechCandidate | null {
    if (tempo === 'fast') {
      return this.nextFastDriftLine()
    }
    if (wave === 1) {
      return speech('Track your targets...', 'focused', PRIORITY_AMBIENT)
    }
    return null
  }

  private forCratePicked(
    kind: 'collectible' | 'coin' | 'time' | 'life' | 'bug',
    toolId?: JetBrainsToolId,
  ): SpeechCandidate | null {
    if (kind === 'time') {
      return speech('+Time locked! Next wave boosted.', 'happy', PRIORITY_NORMAL)
    }
    if (kind === 'life') {
      return speech('Heart restored! Back in fight.', 'happy', PRIORITY_NORMAL)
    }
    if (kind !== 'collectible') {
      return null
    }
    const special = toolId ? SPECIAL_TOOL_LINES[toolId] : undefined
    if (special) {
      return speech(special, 'celebrating', PRIORITY_HIGH)
    }
    const line = GENERIC_RESCUE_LINES[this._genericRescueIndex % GENERIC_RESCUE_LINES.length]
    this._genericRescueIndex += 1
    return speech(line, 'happy', PRIORITY_NORMAL)
  }

  private forBugHit(livesRemaining: number): SpeechCandidate | null {
    if (livesRemaining <= 0) {
      return null
    }
    const line =
      livesRemaining === 1 ? 'Bug hit! Last heart — focus!' : 'Bug hit! Stay sharp!'
    return speech(line, 'alarmed', PRIORITY_CRITICAL)
  }

  private forRunEnded(
    reason: 'vault-complete' | 'lives-depleted' | 'time-expired',
  ): SpeechCandidate {
    if (reason === 'vault-complete') {
      return speech(
        '100% STACK RESTORED! LEGEND!',
        'celebrating',
        PRIORITY_TERMINAL,
        END_SCREEN_DURATION_MS,
      )
    }
    if (reason === 'time-expired') {
      return speech(
        'Clock zeroed! Almost had it.',
        'alarmed',
        PRIORITY_TERMINAL,
        END_SCREEN_DURATION_MS,
      )
    }
    return speech(
      'Vault overloaded. Run it back!',
      'alarmed',
      PRIORITY_TERMINAL,
      END_SCREEN_DURATION_MS,
    )
  }

  private nextFastDriftLine(): SpeechCandidate {
    const line = FAST_DRIFT_LINES[this._fastDriftIndex % FAST_DRIFT_LINES.length]
    this._fastDriftIndex += 1
    return speech(line, 'focused', PRIORITY_AMBIENT)
  }

  private nextPickStartLine(): SpeechCandidate {
    const line = PICK_START_LINES[this._pickStartIndex % PICK_START_LINES.length]
    this._pickStartIndex += 1
    return speech(line, 'focused', PRIORITY_AMBIENT)
  }
}

function speech(
  line: string,
  mood: Air9Mood,
  priority: number,
  durationMs = DEFAULT_DURATION_MS,
): SpeechCandidate {
  return { line, mood, priority, durationMs }
}
