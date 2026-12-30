import aiAssistantUrl from '@jetbrains/logos/ai/ai.svg?url'
import jetbrainsAirUrl from '@jetbrains/logos/air/air.svg?url'
import clionUrl from '@jetbrains/logos/clion/clion.svg?url'
import datagripUrl from '@jetbrains/logos/datagrip/datagrip.svg?url'
import dataloreUrl from '@jetbrains/logos/datalore/datalore.svg?url'
import golandUrl from '@jetbrains/logos/goland/goland.svg?url'
import intellijIdeaUrl from '@jetbrains/logos/intellij-idea/intellij-idea.svg?url'
import jetbrainsBrandUrl from '@jetbrains/logos/jetbrains/jetbrains.svg?url'
import junieUrl from '@jetbrains/logos/junie/junie.svg?url'
import kotlinUrl from '@jetbrains/logos/kotlin/kotlin.svg?url'
import phpstormUrl from '@jetbrains/logos/phpstorm/phpstorm.svg?url'
import pycharmUrl from '@jetbrains/logos/pycharm/pycharm.svg?url'
import qodanaUrl from '@jetbrains/logos/qodana/qodana.svg?url'
import resharperUrl from '@jetbrains/logos/resharper/resharper.svg?url'
import riderUrl from '@jetbrains/logos/rider/rider.svg?url'
import rubymineUrl from '@jetbrains/logos/rubymine/rubymine.svg?url'
import rustroverUrl from '@jetbrains/logos/rustrover/rustrover.svg?url'
import teamcityUrl from '@jetbrains/logos/teamcity/teamcity.svg?url'
import toolboxAppUrl from '@jetbrains/logos/toolbox/toolbox.svg?url'
import webstormUrl from '@jetbrains/logos/webstorm/webstorm.svg?url'
import youtrackUrl from '@jetbrains/logos/youtrack/youtrack.svg?url'
import type { JetBrainsToolId } from '../../domain/types'

export const JETBRAINS_BRAND_LOGO_URL: string = jetbrainsBrandUrl

const LOGO_URLS: Readonly<Record<JetBrainsToolId, string>> = {
  'intellij-idea': intellijIdeaUrl,
  pycharm: pycharmUrl,
  webstorm: webstormUrl,
  phpstorm: phpstormUrl,
  rider: riderUrl,
  clion: clionUrl,
  goland: golandUrl,
  rubymine: rubymineUrl,
  rustrover: rustroverUrl,
  datagrip: datagripUrl,
  'jetbrains-air': jetbrainsAirUrl,
  junie: junieUrl,
  'ai-assistant': aiAssistantUrl,
  teamcity: teamcityUrl,
  youtrack: youtrackUrl,
  qodana: qodanaUrl,
  datalore: dataloreUrl,
  kotlin: kotlinUrl,
  'toolbox-app': toolboxAppUrl,
  resharper: resharperUrl,
}

export function getJetBrainsLogoUrl(id: JetBrainsToolId): string {
  return LOGO_URLS[id]
}
