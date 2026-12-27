import type { JetBrainsToolId, JetBrainsToolMeta } from '../types'

const CATALOG_MAP: Record<JetBrainsToolId, JetBrainsToolMeta> = {
  'intellij-idea': {
    id: 'intellij-idea',
    displayName: 'IntelliJ IDEA',
    category: 'ide',
    accentHex: '#fe315d',
  },
  pycharm: {
    id: 'pycharm',
    displayName: 'PyCharm',
    category: 'ide',
    accentHex: '#21d789',
  },
  webstorm: {
    id: 'webstorm',
    displayName: 'WebStorm',
    category: 'ide',
    accentHex: '#07c3f2',
  },
  phpstorm: {
    id: 'phpstorm',
    displayName: 'PhpStorm',
    category: 'ide',
    accentHex: '#b345f1',
  },
  rider: {
    id: 'rider',
    displayName: 'Rider',
    category: 'ide',
    accentHex: '#dd1265',
  },
  clion: {
    id: 'clion',
    displayName: 'CLion',
    category: 'ide',
    accentHex: '#22d88f',
  },
  goland: {
    id: 'goland',
    displayName: 'GoLand',
    category: 'ide',
    accentHex: '#00aedd',
  },
  rubymine: {
    id: 'rubymine',
    displayName: 'RubyMine',
    category: 'ide',
    accentHex: '#fe2857',
  },
  rustrover: {
    id: 'rustrover',
    displayName: 'RustRover',
    category: 'ide',
    accentHex: '#f74c00',
  },
  datagrip: {
    id: 'datagrip',
    displayName: 'DataGrip',
    category: 'ide',
    accentHex: '#48d1b5',
  },
  'jetbrains-air': {
    id: 'jetbrains-air',
    displayName: 'JetBrains Air',
    category: 'ai',
    accentHex: '#38bdf8',
  },
  junie: {
    id: 'junie',
    displayName: 'Junie',
    category: 'ai',
    accentHex: '#47e054',
  },
  'ai-assistant': {
    id: 'ai-assistant',
    displayName: 'AI Assistant',
    category: 'ai',
    accentHex: '#a855f7',
  },
  teamcity: {
    id: 'teamcity',
    displayName: 'TeamCity',
    category: 'team',
    accentHex: '#00d2ff',
  },
  youtrack: {
    id: 'youtrack',
    displayName: 'YouTrack',
    category: 'team',
    accentHex: '#0095ff',
  },
  qodana: {
    id: 'qodana',
    displayName: 'Qodana',
    category: 'team',
    accentHex: '#ff318c',
  },
  datalore: {
    id: 'datalore',
    displayName: 'Datalore',
    category: 'team',
    accentHex: '#3b82f6',
  },
  kotlin: {
    id: 'kotlin',
    displayName: 'Kotlin',
    category: 'core',
    accentHex: '#7f52ff',
  },
  'toolbox-app': {
    id: 'toolbox-app',
    displayName: 'Toolbox App',
    category: 'core',
    accentHex: '#ff7518',
  },
  resharper: {
    id: 'resharper',
    displayName: 'ReSharper',
    category: 'core',
    accentHex: '#e92b7f',
  },
}

export const JETBRAINS_CATALOG: readonly JetBrainsToolMeta[] = Object.values(CATALOG_MAP)

export const ALL_TOOL_IDS: readonly JetBrainsToolId[] = JETBRAINS_CATALOG.map(
  (tool) => tool.id,
)

export function getToolMeta(id: JetBrainsToolId): JetBrainsToolMeta {
  return CATALOG_MAP[id]
}
