import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { getToolMeta } from '../../domain/catalog/JetBrainsCatalog'
import type { CrateViewDto, DomainEvent, DriftTempo, GamePhaseName, GameViewState } from '../../domain/types'
import { disposeLogoTextures } from '../../infrastructure/assets/jetbrainsLogoTextures'
import { CrateMeshFactory, type CrateVisual } from './CrateMeshFactory'
import { CratePointerController } from './CratePointerController'
import { SkyVaultEnvironment } from './SkyVaultEnvironment'
import { TrailAndVfxSystem } from './TrailAndVfxSystem'

export interface SkyVaultSceneCallbacks {
  readonly onPickCrate: (crateId: string) => void
}

export interface CrateScreenPosition {
  readonly x: number
  readonly y: number
  readonly visible: boolean
}

const CAM_FOV = 40
const CAM_BASE_POS = new THREE.Vector3(0, 8.2, 11.4)
const CAM_BASE_TARGET = new THREE.Vector3(0, 0.72, -0.25)
const BLOOM_STRENGTH = 0.14
const BLOOM_RADIUS = 0.18
const BLOOM_THRESHOLD = 1.18

export class SkyVaultScene {
  private readonly container: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly composer: EffectComposer
  private readonly renderPass: RenderPass
  private readonly bloomPass: UnrealBloomPass
  private readonly outputPass: OutputPass
  private readonly environmentMap: THREE.WebGLRenderTarget

  private readonly vaultEnvironment: SkyVaultEnvironment
  private readonly crateFactory: CrateMeshFactory
  private readonly vfx: TrailAndVfxSystem
  private readonly pointerController: CratePointerController
  private readonly cratesGroup = new THREE.Group()

  private readonly crateVisuals = new Map<string, CrateVisual>()
  private readonly hitMeshes: THREE.Mesh[] = []

  private currentPhase: GamePhaseName = 'title'
  private driftTempo: DriftTempo = 'slow'
  private xRayRemainingMs = 0
  private latestCrates: readonly CrateViewDto[] = []
  private hoveredCrateId: string | null = null

  private elapsedSec = 0
  private scanPhase = 0
  private scanDirection = 1
  private trauma = 0
  private orbitAngle = 0
  private finaleTime = 0
  private victoryBlend = 0
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  private viewportWidth = 1
  private viewportHeight = 1
  private disposed = false

  private readonly projScratch = new THREE.Vector3()
  private readonly targetScratch = new THREE.Vector3()

  constructor(container: HTMLElement, callbacks: SkyVaultSceneCallbacks) {
    this.container = container
    this.viewportWidth = Math.max(1, container.clientWidth || window.innerWidth || 1280)
    this.viewportHeight = Math.max(1, container.clientHeight || window.innerHeight || 720)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(this.viewportWidth, this.viewportHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.92
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    const canvas = this.renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.touchAction = 'none'
    this.container.appendChild(canvas)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#2884E6')

    this.camera = new THREE.PerspectiveCamera(
      CAM_FOV,
      this.viewportWidth / this.viewportHeight,
      0.2,
      160,
    )
    this.camera.position.copy(CAM_BASE_POS)
    this.camera.lookAt(CAM_BASE_TARGET)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const roomEnv = new RoomEnvironment()
    this.environmentMap = pmrem.fromScene(roomEnv, 0.04)
    this.scene.environment = this.environmentMap.texture
    this.scene.environmentIntensity = 0.28
    roomEnv.dispose()
    pmrem.dispose()

    this.addLights()

    this.vaultEnvironment = new SkyVaultEnvironment()
    this.scene.add(this.vaultEnvironment.root)

    this.cratesGroup.name = 'crates-layer'
    this.scene.add(this.cratesGroup)

    this.vfx = new TrailAndVfxSystem()
    this.scene.add(this.vfx.root)

    this.crateFactory = new CrateMeshFactory()

    this.composer = new EffectComposer(this.renderer)
    this.renderPass = new RenderPass(this.scene, this.camera)
    this.composer.addPass(this.renderPass)

    const bloomRes = new THREE.Vector2(this.viewportWidth, this.viewportHeight)
    this.bloomPass = new UnrealBloomPass(bloomRes, BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)
    this.composer.addPass(this.bloomPass)

    this.outputPass = new OutputPass()
    this.composer.addPass(this.outputPass)

    this.pointerController = new CratePointerController({
      domElement: canvas,
      camera: this.camera,
      getHitMeshes: () => this.hitMeshes,
      isPickEnabled: () => this.currentPhase === 'pick',
      onHoverChange: (crateId) => {
        this.hoveredCrateId = crateId
        this.applyHoverState()
      },
      onPickCrate: (crateId) => {
        callbacks.onPickCrate(crateId)
      },
    })
  }

  syncState(state: GameViewState): void {
    if (this.disposed) {
      return
    }
    this.currentPhase = state.phase
    this.vaultEnvironment.restoration.sync(state.phase, state.rescuedToolIds.length)
    this.driftTempo = state.driftTempo
    this.xRayRemainingMs = state.xRayRemainingMs
    this.latestCrates = state.crates

    if (state.phase !== 'pick') {
      this.pointerController.clearHover()
      this.hoveredCrateId = null
    }

    this.vfx.triggerVictory(state.phase === 'victory')
    this.reconcileCrates(state.crates, state.phase)
    this.applyHoverState()
  }

  handleEvent(event: DomainEvent): void {
    if (this.disposed) {
      return
    }

    switch (event.type) {
      case 'run-started':
      case 'reset-to-title':
        this.vfx.reset()
        this.trauma = 0
        this.pointerController.clearHover()
        this.hoveredCrateId = null
        return

      case 'crate-picked': {
        const visual = this.crateVisuals.get(event.crateId)
        visual?.triggerPop()
        if (event.content.kind === 'bug') {
          this.vfx.emitBugShatter(event.position.x, event.position.z)
          return
        }
        const accentHex =
          event.content.toolId !== undefined
            ? getToolMeta(event.content.toolId).accentHex
            : undefined
        this.vfx.emitRevealBurst(event.position.x, event.position.z, event.content.kind, accentHex)
        this.vaultEnvironment.triggerDeckFlash(accentHex ?? '#42F6FF')
        return
      }

      case 'bug-hit':
        this.trauma = Math.min(1, this.trauma + 0.85)
        this.vaultEnvironment.triggerDeckFlash('#FF1A66')
        this.vfx.emitBugShatter(event.position.x, event.position.z)
        return

      case 'xray-activated':
        this.vaultEnvironment.triggerDeckFlash('#00F0FF')
        this.emitXRayPulses()
        return

      case 'wave-cleared':
        this.vaultEnvironment.triggerDeckFlash(event.flawless ? '#FFD24C' : '#40F0FF')
        return

      case 'run-ended':
        this.vfx.triggerVictory(event.reason === 'vault-complete')
        if (event.reason === 'vault-complete') {
          this.vaultEnvironment.triggerDeckFlash('#FFD24C')
        }
        return

      default:
        return
    }
  }

  render(dtSec: number): void {
    if (this.disposed) {
      return
    }
    const safeDt = Math.min(Math.max(dtSec, 0), 0.1)
    this.elapsedSec += safeDt

    const xRayActive = this.xRayRemainingMs > 0
    if (xRayActive) {
      this.scanPhase += safeDt * 1.45 * this.scanDirection
      if (this.scanPhase >= 1) {
        this.scanPhase = 1
        this.scanDirection = -1
      } else if (this.scanPhase <= 0) {
        this.scanPhase = 0
        this.scanDirection = 1
      }
    }

    this.vaultEnvironment.update(safeDt, this.elapsedSec, this.driftTempo, xRayActive)
    this.updateCamera(safeDt)

    const pickable = this.currentPhase === 'pick'
    for (const visual of this.crateVisuals.values()) {
      visual.setXRay(xRayActive, this.scanPhase)
      visual.update(safeDt, this.elapsedSec, this.camera.position, pickable)
    }

    this.vfx.update(safeDt, this.latestCrates, this.currentPhase, this.driftTempo)
    this.composer.render()
  }

  resize(width: number, height: number): void {
    if (this.disposed) {
      return
    }
    this.viewportWidth = Math.max(1, Math.floor(width))
    this.viewportHeight = Math.max(1, Math.floor(height))
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    this.camera.aspect = this.viewportWidth / this.viewportHeight
    this.camera.updateProjectionMatrix()

    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(this.viewportWidth, this.viewportHeight)
    this.composer.setPixelRatio(dpr)
    this.composer.setSize(this.viewportWidth, this.viewportHeight)
    this.bloomPass.setSize(this.viewportWidth, this.viewportHeight)
  }

  getCrateScreenPosition(crateId: string): CrateScreenPosition | null {
    const visual = this.crateVisuals.get(crateId)
    if (visual === undefined) {
      return null
    }
    visual.getWorldCenter(this.projScratch)
    this.camera.updateMatrixWorld()
    this.projScratch.project(this.camera)

    const x = (this.projScratch.x * 0.5 + 0.5) * this.viewportWidth
    const y = (-this.projScratch.y * 0.5 + 0.5) * this.viewportHeight
    const visible =
      this.projScratch.z >= -1 &&
      this.projScratch.z <= 1 &&
      x >= 0 &&
      x <= this.viewportWidth &&
      y >= 0 &&
      y <= this.viewportHeight

    return { x, y, visible }
  }

  getSceneNodeCount(): number {
    let count = 0
    this.scene.traverse(() => {
      count += 1
    })
    return count
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true

    this.pointerController.dispose()
    this.clearAllCrates()
    this.crateFactory.dispose()
    this.vfx.dispose()
    this.vaultEnvironment.dispose()

    this.environmentMap.dispose()
    this.renderPass.dispose()
    this.bloomPass.dispose()
    this.outputPass.dispose()
    this.composer.dispose()

    disposeLogoTextures()

    const canvas = this.renderer.domElement
    this.renderer.dispose()
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas)
    }
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight(0xaad8ff, 0x265f9e, 0.56)
    hemi.name = 'sky-hemi-light'
    this.scene.add(hemi)

    const key = new THREE.DirectionalLight(0xfff4e0, 1.25)
    key.name = 'sun-key-light'
    key.position.set(7.5, 13.5, 8.0)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.near = 2
    key.shadow.camera.far = 30
    key.shadow.camera.left = -6.2
    key.shadow.camera.right = 6.2
    key.shadow.camera.top = 6.2
    key.shadow.camera.bottom = -6.2
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.025
    this.scene.add(key)

    const rim = new THREE.DirectionalLight(0x36c8ff, 0.58)
    rim.name = 'cyan-rim-light'
    rim.position.set(-8.0, 6.5, -7.5)
    this.scene.add(rim)
  }

  private reconcileCrates(crates: readonly CrateViewDto[], phase: GamePhaseName): void {
    const incomingIds = new Set<string>()
    for (const dto of crates) {
      incomingIds.add(dto.id)
      const existing = this.crateVisuals.get(dto.id)
      if (existing !== undefined) {
        existing.applyState(dto, phase)
        continue
      }
      const created = this.crateFactory.create(dto)
      created.applyState(dto, phase)
      this.crateVisuals.set(dto.id, created)
      this.cratesGroup.add(created.root)
      this.hitMeshes.push(created.hitMesh)
    }

    for (const [id, visual] of Array.from(this.crateVisuals.entries())) {
      if (incomingIds.has(id)) {
        continue
      }
      this.removeCrateVisual(id, visual)
    }
  }

  private removeCrateVisual(id: string, visual: CrateVisual): void {
    this.cratesGroup.remove(visual.root)
    visual.dispose()
    this.crateVisuals.delete(id)
    const meshIndex = this.hitMeshes.indexOf(visual.hitMesh)
    if (meshIndex !== -1) {
      this.hitMeshes.splice(meshIndex, 1)
    }
  }

  private clearAllCrates(): void {
    for (const [id, visual] of Array.from(this.crateVisuals.entries())) {
      this.removeCrateVisual(id, visual)
    }
  }

  private applyHoverState(): void {
    for (const [id, visual] of this.crateVisuals.entries()) {
      visual.setHovered(this.currentPhase === 'pick' && id === this.hoveredCrateId)
    }
  }

  private emitXRayPulses(): void {
    for (const dto of this.latestCrates) {
      if (!dto.isOpen) {
        this.vfx.emitXRayPulse(dto.position.x, dto.position.z)
      }
    }
  }

  private updateCamera(dtSec: number): void {
    const isVictory = this.currentPhase === 'victory'
    const reduced = this.reducedMotion.matches
    const fullMotionVictory = isVictory && !reduced

    this.victoryBlend = isVictory
      ? Math.min(1, this.victoryBlend + dtSec / 1.4)
      : Math.max(0, this.victoryBlend - dtSec / 0.6)
    this.finaleTime = fullMotionVictory ? Math.min(1, this.finaleTime + dtSec / 2.2) : 0
    const sweep = fullMotionVictory ? Math.sin(Math.PI * this.finaleTime) : 0

    if (fullMotionVictory) {
      this.orbitAngle += dtSec * (0.46 + sweep * 0.44)
    }
    if (isVictory && reduced) {
      this.orbitAngle += dtSec * 0.36
    }
    if (!isVictory) {
      const returnEase = 1 - Math.exp(-3.5 * dtSec)
      const wrapped = Math.atan2(Math.sin(this.orbitAngle), Math.cos(this.orbitAngle))
      this.orbitAngle = wrapped * (1 - returnEase)
    }

    this.trauma = Math.max(0, this.trauma - dtSec * 2.4)

    const aspectFactor = this.camera.aspect < 1.35
      ? Math.min(1.62, 1.35 / Math.max(this.camera.aspect, 0.55))
      : 1.0
    const isPortrait = this.camera.aspect < 1.0
    const portraitZoom = isPortrait && !reduced ? 0.14 * this.victoryBlend : 0
    const portraitDrop = isPortrait && !reduced ? 0.16 * this.victoryBlend : 0
    const distScale = aspectFactor * (1 - portraitZoom - 0.1 * sweep)
    const heightScale = aspectFactor * (1 - portraitDrop - 0.08 * sweep)

    const breathX = Math.sin(this.elapsedSec * 0.45) * 0.14
    const breathY = Math.cos(this.elapsedSec * 0.62) * 0.09

    const baseRadius = Math.hypot(CAM_BASE_POS.x, CAM_BASE_POS.z) * distScale
    const cx = Math.sin(this.orbitAngle) * baseRadius + breathX
    const cz = Math.cos(this.orbitAngle) * baseRadius
    const cy = CAM_BASE_POS.y * heightScale + breathY

    const shakeMag = this.trauma * this.trauma * 0.42
    const shakeX = Math.sin(this.elapsedSec * 52.0) * shakeMag
    const shakeY = Math.cos(this.elapsedSec * 47.0) * shakeMag * 0.72
    const shakeZ = Math.sin(this.elapsedSec * 39.0) * shakeMag * 0.4

    this.camera.position.set(cx + shakeX, cy + shakeY, cz + shakeZ)
    this.targetScratch.set(
      CAM_BASE_TARGET.x + shakeX * 0.4,
      CAM_BASE_TARGET.y + shakeY * 0.35,
      CAM_BASE_TARGET.z,
    )
    this.camera.lookAt(this.targetScratch)
  }
}
