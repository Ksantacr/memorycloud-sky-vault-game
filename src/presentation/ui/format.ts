const ORDINALS = ['1st', '2nd', '3rd'] as const

export function formatDuration(elapsedMs: number): string {
  const safeSeconds = Math.max(0, Math.floor(elapsedMs / 1000))
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatScore(score: number): string {
  return Math.max(0, Math.round(score)).toLocaleString('en-US')
}

export function formatRank(index: number): string {
  return ORDINALS[index] ?? `${index + 1}th`
}

export function sanitizeInitials(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
}

export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (className !== undefined) {
    element.className = className
  }
  if (text !== undefined) {
    element.textContent = text
  }
  return element
}

export function isActivePhase(phase: string): boolean {
  return (
    phase === 'reveal' ||
    phase === 'wrap' ||
    phase === 'drift' ||
    phase === 'pick' ||
    phase === 'wave-clear'
  )
}
