import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const JETBRAINS_ATTRIBUTION = [
  'JetBrains Trademark & Brand Attribution',
  '=======================================',
  'Copyright (c) 2026 JetBrains s.r.o.',
  'JetBrains, the JetBrains logo, and all JetBrains product names and logos',
  '(IntelliJ IDEA, PyCharm, WebStorm, PhpStorm, Rider, CLion, GoLand, RubyMine,',
  'RustRover, DataGrip, JetBrains Air, Junie, AI Assistant, TeamCity, YouTrack,',
  'Qodana, Datalore, Kotlin, Toolbox App, and ReSharper) are trademarks of',
  'JetBrains s.r.o. Used to refer to JetBrains products in accordance with',
  'JetBrains Brand Guidelines — https://www.jetbrains.com',
].join('\n')

function readLicenseIfPresent(filePath) {
  if (!existsSync(filePath)) {
    return null
  }
  return `${filePath}\n${'='.repeat(filePath.length)}\n${readFileSync(filePath, 'utf8').trim()}`
}

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) {
            return 'vendor-three'
          }
        },
      },
    },
  },
  plugins: [
    {
      name: 'distribution-notices',
      apply: 'build',
      generateBundle() {
        const candidates = [
          'LICENSE',
          'node_modules/three/LICENSE',
          'node_modules/vite/LICENSE.md',
          'node_modules/@fontsource/outfit/LICENSE',
          'node_modules/@fontsource/space-grotesk/LICENSE',
          'public/audio/LICENSE.txt',
        ]
        const sections = candidates
          .map(readLicenseIfPresent)
          .filter((entry) => entry !== null)
        sections.push(JETBRAINS_ATTRIBUTION)
        this.emitFile({
          type: 'asset',
          fileName: 'NOTICES.txt',
          source: `${sections.join('\n\n---\n\n')}\n`,
        })
      },
    },
  ],
})
