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
import * as THREE from 'three'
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

const TEXTURE_SIZE = 256
const CLEAR_SPACE_PADDING = 52
const BACKDROP_INSET = 6
const BACKDROP_RADIUS = 38
const TEXTURE_ANISOTROPY = 4

const texturePromiseCache = new Map<JetBrainsToolId, Promise<THREE.CanvasTexture>>()
const resolvedTextures = new Map<JetBrainsToolId, THREE.CanvasTexture>()
let cacheGeneration = 0

export function getJetBrainsLogoUrl(id: JetBrainsToolId): string {
  return LOGO_URLS[id]
}

export function loadLogoCanvasTexture(id: JetBrainsToolId): Promise<THREE.CanvasTexture> {
  const existing = texturePromiseCache.get(id)
  if (existing !== undefined) {
    return existing
  }

  const generationAtStart = cacheGeneration
  const promise = buildLogoTexture(id, generationAtStart).catch((error: unknown) => {
    if (generationAtStart === cacheGeneration) {
      texturePromiseCache.delete(id)
    }
    throw error
  })

  texturePromiseCache.set(id, promise)
  return promise
}

export function disposeLogoTextures(): void {
  cacheGeneration += 1
  for (const texture of resolvedTextures.values()) {
    texture.dispose()
  }
  resolvedTextures.clear()
  texturePromiseCache.clear()
}

async function buildLogoTexture(
  id: JetBrainsToolId,
  generationAtStart: number,
): Promise<THREE.CanvasTexture> {
  const image = await loadSvgImage(getJetBrainsLogoUrl(id))
  const canvas = document.createElement('canvas')
  canvas.width = TEXTURE_SIZE
  canvas.height = TEXTURE_SIZE

  const ctx = canvas.getContext('2d')
  if (ctx === null) {
    throw new Error(`Unable to acquire 2D canvas context for logo texture "${id}".`)
  }

  drawFrostedBackdrop(ctx)
  drawCenteredLogo(ctx, image)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = TEXTURE_ANISOTROPY
  texture.needsUpdate = true

  if (generationAtStart !== cacheGeneration) {
    texture.dispose()
    throw new Error(`Logo texture "${id}" was disposed before finishing load.`)
  }

  resolvedTextures.set(id, texture)
  return texture
}

function drawFrostedBackdrop(ctx: CanvasRenderingContext2D): void {
  const size = TEXTURE_SIZE - BACKDROP_INSET * 2
  const gradient = ctx.createLinearGradient(0, BACKDROP_INSET, 0, TEXTURE_SIZE - BACKDROP_INSET)
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.96)')
  gradient.addColorStop(1, 'rgba(241, 245, 252, 0.94)')

  ctx.save()
  traceRoundedRect(ctx, BACKDROP_INSET, BACKDROP_INSET, size, size, BACKDROP_RADIUS)
  ctx.fillStyle = gradient
  ctx.fill()

  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)'
  ctx.stroke()

  traceRoundedRect(ctx, BACKDROP_INSET + 2, BACKDROP_INSET + 2, size - 4, size - 4, BACKDROP_RADIUS - 2)
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.stroke()
  ctx.restore()
}

function drawCenteredLogo(ctx: CanvasRenderingContext2D, image: HTMLImageElement): void {
  const maxBox = TEXTURE_SIZE - CLEAR_SPACE_PADDING * 2
  const aspectRatio = resolveAspectRatio(image)
  const drawWidth = aspectRatio >= 1 ? maxBox : maxBox * aspectRatio
  const drawHeight = aspectRatio >= 1 ? maxBox / aspectRatio : maxBox
  const drawX = (TEXTURE_SIZE - drawWidth) / 2
  const drawY = (TEXTURE_SIZE - drawHeight) / 2

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight)
}

function resolveAspectRatio(image: HTMLImageElement): number {
  if (image.naturalWidth > 0 && image.naturalHeight > 0) {
    return image.naturalWidth / image.naturalHeight
  }
  return 1
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + width - radius, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius)
  ctx.lineTo(x + width, y + height - radius)
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  ctx.lineTo(x + radius, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

async function loadSvgImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.decoding = 'async'
  image.width = TEXTURE_SIZE
  image.height = TEXTURE_SIZE

  await waitForImageLoad(image, url)
  await decodeImageSafely(image)
  return image
}

function waitForImageLoad(image: HTMLImageElement, url: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    image.onload = () => {
      image.onload = null
      image.onerror = null
      resolve()
    }
    image.onerror = () => {
      image.onload = null
      image.onerror = null
      reject(new Error(`Failed to load JetBrains logo SVG: ${url}`))
    }
    image.src = url
  })
}

async function decodeImageSafely(image: HTMLImageElement): Promise<void> {
  if (typeof image.decode !== 'function') {
    return
  }
  try {
    await image.decode()
  } catch {
    // Some headless SVG decoders reject decode() even after onload succeeds.
  }
}
