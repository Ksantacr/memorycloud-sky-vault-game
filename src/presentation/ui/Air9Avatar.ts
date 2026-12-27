import type { Air9Mood } from '../../domain/types'

export interface Air9AvatarHandle {
  readonly element: HTMLElement
  setMood(mood: Air9Mood): void
}

const EYE_MARKUP: Readonly<Record<Air9Mood, string>> = {
  happy: `
    <path d="M23.5 34.5 C24.8 31.2, 28.2 31.2, 29.5 34.5" fill="none" stroke="#5EF6FF" stroke-width="2.6" stroke-linecap="round" />
    <path d="M34.5 34.5 C35.8 31.2, 39.2 31.2, 40.5 34.5" fill="none" stroke="#5EF6FF" stroke-width="2.6" stroke-linecap="round" />
    <circle cx="21.5" cy="36.8" r="1.4" fill="#7CEBFF" opacity="0.55" />
    <circle cx="42.5" cy="36.8" r="1.4" fill="#7CEBFF" opacity="0.55" />
  `,
  focused: `
    <rect x="23" y="30.8" width="6.2" height="5.2" rx="2.4" fill="#5EF6FF" />
    <rect x="34.8" y="30.8" width="6.2" height="5.2" rx="2.4" fill="#5EF6FF" />
    <rect x="24.2" y="31.8" width="2" height="1.5" rx="0.7" fill="#FFFFFF" opacity="0.9" />
    <rect x="36" y="31.8" width="2" height="1.5" rx="0.7" fill="#FFFFFF" opacity="0.9" />
  `,
  scanning: `
    <g class="air9-scan-line">
      <rect x="21" y="32" width="22" height="2.6" rx="1.3" fill="#33F5E6" />
      <rect x="23.5" y="35.6" width="17" height="1.6" rx="0.8" fill="#7CCBFF" opacity="0.75" />
    </g>
  `,
  alarmed: `
    <path d="M23 30.8 L28.5 33.4 L23 36" fill="none" stroke="#FF5E8E" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M41 30.8 L35.5 33.4 L41 36" fill="none" stroke="#FF5E8E" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
  `,
  celebrating: `
    <polygon points="26,28.8 27.2,31.7 30.3,32 27.9,34 28.6,37 26,35.4 23.4,37 24.1,34 21.7,32 24.8,31.7" fill="#FFD24C" />
    <polygon points="38,28.8 39.2,31.7 42.3,32 39.9,34 40.6,37 38,35.4 35.4,37 36.1,34 33.7,32 36.8,31.7" fill="#5EF6FF" />
  `,
}

const DRONE_BASE_SVG = `
  <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="air9-pearl" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#FFFFFF" />
        <stop offset="68%" stop-color="#E7F2FD" />
        <stop offset="100%" stop-color="#B9D5F2" />
      </radialGradient>
      <linearGradient id="air9-blue" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#33D2FF" />
        <stop offset="100%" stop-color="#0E6CE0" />
      </linearGradient>
      <linearGradient id="air9-visor" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#1E3554" />
        <stop offset="100%" stop-color="#0B182C" />
      </linearGradient>
    </defs>
    <g class="air9-halo">
      <ellipse cx="32" cy="14" rx="14" ry="3.8" fill="none" stroke="#66F4FF" stroke-width="2.4" />
      <ellipse cx="32" cy="14" rx="14" ry="3.8" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.85" />
    </g>
    <g class="air9-drone-body">
      <path d="M12 31 C8 25, 11 21, 17 24 L18 39 C12 41, 8 38, 12 31 Z" fill="url(#air9-blue)" stroke="#FFFFFF" stroke-width="1.2" />
      <path d="M52 31 C56 25, 53 21, 47 24 L46 39 C52 41, 56 38, 52 31 Z" fill="url(#air9-blue)" stroke="#FFFFFF" stroke-width="1.2" />
      <rect x="29.5" y="18.5" width="5" height="4.5" rx="2" fill="url(#air9-blue)" />
      <ellipse cx="32" cy="34.5" rx="16.5" ry="14" fill="url(#air9-pearl)" stroke="#9BD7FA" stroke-width="1.5" />
      <path d="M19 42.5 C24 46, 40 46, 45 42.5 C42 48, 22 48, 19 42.5 Z" fill="url(#air9-blue)" opacity="0.85" />
      <rect x="17.5" y="25.8" width="29" height="15.2" rx="7.6" fill="url(#air9-visor)" stroke="#74D9FF" stroke-width="1.3" />
      <path d="M21 28.4 C24 26.8, 30 26.8, 33 27.6" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.35" />
      <g class="air9-eyes"></g>
    </g>
  </svg>
`

export function createAir9Avatar(): Air9AvatarHandle {
  const element = document.createElement('div')
  element.className = 'air9-avatar'
  element.setAttribute('role', 'img')
  element.setAttribute('aria-label', 'Air-9 companion drone')
  element.innerHTML = DRONE_BASE_SVG

  const eyesLayer = element.querySelector('.air9-eyes')
  let currentMood: Air9Mood | null = null

  const setMood = (mood: Air9Mood): void => {
    if (currentMood === mood) {
      return
    }
    currentMood = mood
    element.setAttribute('data-mood', mood)
    if (eyesLayer !== null) {
      eyesLayer.innerHTML = EYE_MARKUP[mood]
    }
  }

  setMood('happy')

  return { element, setMood }
}
