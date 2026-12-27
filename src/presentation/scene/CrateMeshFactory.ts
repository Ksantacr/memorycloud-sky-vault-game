import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { getToolMeta } from '../../domain/catalog/JetBrainsCatalog'
import type { CrateContent, CrateKind, CrateViewDto, GamePhaseName, JetBrainsToolId } from '../../domain/types'
import { loadLogoCanvasTexture } from '../../infrastructure/assets/jetbrainsIcons'

const BODY_WIDTH = 0.78
const BODY_HEIGHT = 0.42
// Keep the dark floor above the shell and below the closed lid, even as the crate bobs.
const SHELL_HEIGHT = BODY_HEIGHT - 0.009
const FLOOR_HEIGHT = BODY_HEIGHT - 0.003
const FLOOR_THICKNESS = 0.08
const BODY_DEPTH = 0.78
const LID_HEIGHT = 0.28
const LID_WIDTH = 0.8
const LID_DEPTH = 0.8
const CORNER_RADIUS = 0.06
const CRATE_BASE_Y = 0.08
const LID_OPEN_ANGLE = -(110 * Math.PI) / 180
const LID_SPRING_STIFFNESS = 195
const LID_SPRING_DAMPING = 14.5
const ITEM_HIDDEN_Y = 0.36
const ITEM_REVEALED_Y = 1.06
const ITEM_XRAY_Y = 0.44
const XRAY_SHOW_THRESHOLD = 0.45

const HOLO_VERTEX_SHADER = `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const HOLO_FRAGMENT_SHADER = `
  precision highp float;

  uniform float uTime;
  uniform float uScanPhase;
  uniform float uIntensity;
  uniform vec3 uColor;
  uniform vec3 uLaserColor;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 n = normalize(vNormalView);
    vec3 v = normalize(vViewDir);
    float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.2);

    float fineLines = 0.5 + 0.5 * sin(vLocalPos.y * 82.0 - uTime * 7.5);
    float lineMask = 0.14 + 0.22 * smoothstep(0.65, 0.98, fineLines);

    float normalizedY = clamp((vLocalPos.y + 0.36) / 0.72, 0.0, 1.0);
    float scanDist = abs(normalizedY - uScanPhase);
    float scanBand = 1.0 - smoothstep(0.0, 0.11, scanDist);
    float scanCore = 1.0 - smoothstep(0.0, 0.025, scanDist);

    float baseAlpha = 0.08 + fresnel * 0.44 + lineMask * 0.22 + scanBand * 0.36;
    vec3 col = uColor * (0.45 + fresnel * 0.95 + lineMask * 0.32);
    col = mix(col, uLaserColor * 1.25, scanCore * 0.85 + scanBand * 0.3);

    gl_FragColor = vec4(col * uIntensity, clamp(baseAlpha * uIntensity, 0.0, 0.72));
  }
`

export interface CrateVisual {
  readonly id: string
  readonly kind: CrateKind
  readonly root: THREE.Group
  readonly hitMesh: THREE.Mesh
  applyState(dto: CrateViewDto, phase: GamePhaseName): void
  setHovered(hovered: boolean): void
  setXRay(active: boolean, scanPhase: number): void
  triggerPop(): void
  update(dtSec: number, elapsedSec: number, cameraPos: THREE.Vector3, pickable: boolean): void
  getWorldCenter(target: THREE.Vector3): THREE.Vector3
  dispose(): void
}

interface SharedResources {
  readonly bodyGeo: RoundedBoxGeometry
  readonly lidGeo: RoundedBoxGeometry
  readonly lowerCornerGeo: RoundedBoxGeometry
  readonly upperCornerGeo: RoundedBoxGeometry
  readonly seamBandGeo: THREE.BoxGeometry
  readonly claspFrameGeo: THREE.ExtrudeGeometry
  readonly claspCloudGeo: THREE.ExtrudeGeometry
  readonly innerRecessGeo: THREE.BoxGeometry
  readonly hitGeo: THREE.BoxGeometry
  readonly shadowGeo: THREE.PlaneGeometry
  readonly ringGeo: THREE.RingGeometry
  readonly holoBoxGeo: RoundedBoxGeometry
  readonly holoEdgesGeo: THREE.EdgesGeometry
  readonly scanFrameGeo: THREE.BufferGeometry
  readonly scanBeamGeo: THREE.CylinderGeometry
  readonly capsuleHaloGeo: THREE.TorusGeometry
  readonly capsuleShellGeo: THREE.OctahedronGeometry
  readonly logoPlaneGeo: THREE.PlaneGeometry
  readonly logoFrameGeo: RoundedBoxGeometry
  readonly coinDiskGeo: THREE.CylinderGeometry
  readonly coinRimGeo: THREE.TorusGeometry
  readonly coinStarGeo: THREE.ExtrudeGeometry
  readonly heartGeo: THREE.ExtrudeGeometry
  readonly hourglassBulbGeo: THREE.LatheGeometry
  readonly hourglassSandGeo: THREE.ConeGeometry
  readonly hourglassCapGeo: THREE.CylinderGeometry
  readonly hourglassRingGeo: THREE.TorusGeometry
  readonly hourglassStrutGeo: THREE.CylinderGeometry
  readonly bugChunkGeo: RoundedBoxGeometry
  readonly bugCoreGeo: THREE.OctahedronGeometry
  readonly bugShardGeo: THREE.BoxGeometry

  readonly pearlMat: THREE.MeshStandardMaterial
  readonly slateMat: THREE.MeshStandardMaterial
  readonly silverMat: THREE.MeshStandardMaterial
  readonly seamMat: THREE.MeshStandardMaterial
  readonly innerDarkMat: THREE.MeshStandardMaterial
  readonly claspGlowMat: THREE.MeshStandardMaterial
  readonly hitMat: THREE.MeshBasicMaterial
  readonly shadowTex: THREE.CanvasTexture
  readonly shadowMat: THREE.MeshBasicMaterial
  readonly holoEdgeMat: THREE.LineBasicMaterial
  readonly scanFrameMat: THREE.LineBasicMaterial
  readonly scanBeamMat: THREE.MeshBasicMaterial
  readonly goldMat: THREE.MeshStandardMaterial
  readonly rubyMat: THREE.MeshStandardMaterial
  readonly hourglassGlassMat: THREE.MeshPhysicalMaterial
  readonly hourglassSandMat: THREE.MeshStandardMaterial
  readonly hourglassCapMat: THREE.MeshStandardMaterial
  readonly bugObsidianMat: THREE.MeshStandardMaterial
  readonly bugCoreMat: THREE.MeshStandardMaterial
  readonly bugShardMat: THREE.MeshStandardMaterial
}

interface ItemRig {
  readonly group: THREE.Group
  readonly billboardTarget: THREE.Group | null
  readonly spinTarget: THREE.Object3D
  readonly bugChunks: THREE.Mesh[]
  readonly bugShards: THREE.Mesh[]
  readonly bugCore: THREE.Mesh | null
  readonly disposableMaterials: THREE.Material[]
}

export class CrateMeshFactory {
  private readonly resources: SharedResources
  private readonly activeVisuals = new Set<CrateVisual>()
  private disposed = false

  constructor() {
    this.resources = createSharedResources()
  }

  create(dto: CrateViewDto): CrateVisual {
    const res = this.resources
    const root = new THREE.Group()
    root.name = `crate-${dto.id}`
    root.position.set(dto.position.x, 0, dto.position.z)

    const bodyTiltGroup = new THREE.Group()
    bodyTiltGroup.position.y = CRATE_BASE_Y
    root.add(bodyTiltGroup)

    const shadowMesh = createGroundShadow(res)
    root.add(shadowMesh)

    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00D8FF'),
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    })
    const selectionRing = new THREE.Mesh(res.ringGeo, selectionRingMat)
    selectionRing.rotation.x = -Math.PI / 2
    selectionRing.position.y = 0.015
    root.add(selectionRing)

    const { solidGroup, lidPivot } = buildSolidCrate(res)
    bodyTiltGroup.add(solidGroup)

    const holoMaterial = new THREE.ShaderMaterial({
      vertexShader: HOLO_VERTEX_SHADER,
      fragmentShader: HOLO_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uScanPhase: { value: 0 },
        uIntensity: { value: 0 },
        uColor: { value: new THREE.Color('#00F0FF') },
        uLaserColor: { value: new THREE.Color('#9BFBFF') },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })
    const { holoGroup, scanFrame, scanBeam } = buildHoloShell(res, holoMaterial)
    bodyTiltGroup.add(holoGroup)

    let visualDisposed = false
    const itemRig = buildItemRig(res, dto.content, () => visualDisposed)
    itemRig.group.position.y = ITEM_HIDDEN_Y
    itemRig.group.visible = false
    bodyTiltGroup.add(itemRig.group)

    const hitMesh = new THREE.Mesh(res.hitGeo, res.hitMat)
    hitMesh.position.y = CRATE_BASE_Y + 0.36
    hitMesh.userData.crateId = dto.id
    root.add(hitMesh)

    let targetX = dto.position.x
    let targetZ = dto.position.z
    let velX = dto.velocity.x
    let velZ = dto.velocity.z
    let shouldOpen = dto.isOpen || dto.contentsVisible
    let isPickedOpen = dto.isOpen
    let isContentsVisible = dto.contentsVisible
    let hovered = false
    let xRayActive = false
    let scanPhase = 0
    let xRayFactor = 0
    let lidAngle = shouldOpen ? LID_OPEN_ANGLE : 0
    let lidVelocity = 0
    let popTimer = 0
    let hoverLift = 0
    let itemY = shouldOpen ? ITEM_REVEALED_Y : ITEM_HIDDEN_Y
    let itemScale = shouldOpen ? 1 : 0.72
    let currentPhase: GamePhaseName = 'reveal'

    const seedOffset = hashId(dto.id) * Math.PI * 2
    const worldCenterScratch = new THREE.Vector3()
    const billboardDirScratch = new THREE.Vector3()

    const visual: CrateVisual = {
      id: dto.id,
      kind: dto.content.kind,
      root,
      hitMesh,

      applyState(nextDto: CrateViewDto, phase: GamePhaseName): void {
        targetX = nextDto.position.x
        targetZ = nextDto.position.z
        velX = nextDto.velocity.x
        velZ = nextDto.velocity.z
        isPickedOpen = nextDto.isOpen
        isContentsVisible = nextDto.contentsVisible
        shouldOpen = nextDto.isOpen || nextDto.contentsVisible
        currentPhase = phase
      },

      setHovered(nextHovered: boolean): void {
        hovered = nextHovered
      },

      setXRay(active: boolean, nextScanPhase: number): void {
        xRayActive = active
        scanPhase = nextScanPhase
      },

      triggerPop(): void {
        popTimer = 1
      },

      update(dtSec: number, elapsedSec: number, cameraPos: THREE.Vector3, pickable: boolean): void {
        const safeDt = Math.min(Math.max(dtSec, 0), 0.05)

        root.position.x = targetX
        root.position.z = targetZ

        const smoothHover = 1 - Math.exp(-12 * safeDt)
        hoverLift += ((hovered && pickable ? 0.14 : 0) - hoverLift) * smoothHover

        const targetXRay = xRayActive && !isPickedOpen ? 1 : 0
        xRayFactor += (targetXRay - xRayFactor) * (1 - Math.exp(-14 * safeDt))

        popTimer = Math.max(0, popTimer - safeDt * 3.1)
        const popHop = Math.sin(popTimer * Math.PI) * 0.24
        const popScale = 1 + Math.sin(popTimer * Math.PI) * 0.14
        const bob = Math.sin(elapsedSec * 2.4 + seedOffset) * 0.025

        bodyTiltGroup.position.y = CRATE_BASE_Y + hoverLift + popHop + bob
        const squashY = popScale
        const squashXZ = 1 / Math.sqrt(squashY)
        bodyTiltGroup.scale.set(squashXZ, squashY, squashXZ)

        const bankX = THREE.MathUtils.clamp(velZ * 0.045, -0.14, 0.14)
        const bankZ = THREE.MathUtils.clamp(-velX * 0.045, -0.14, 0.14)
        const hoverTiltX = hovered && pickable ? -0.08 : 0
        const rotLerp = 1 - Math.exp(-10 * safeDt)
        bodyTiltGroup.rotation.x += (bankX + hoverTiltX - bodyTiltGroup.rotation.x) * rotLerp
        bodyTiltGroup.rotation.z += (bankZ - bodyTiltGroup.rotation.z) * rotLerp

        const targetLidAngle = shouldOpen ? LID_OPEN_ANGLE : 0
        const springForce = (targetLidAngle - lidAngle) * LID_SPRING_STIFFNESS
        const dampingForce = -lidVelocity * LID_SPRING_DAMPING
        lidVelocity += (springForce + dampingForce) * safeDt
        lidAngle += lidVelocity * safeDt
        lidPivot.rotation.x = THREE.MathUtils.clamp(lidAngle, LID_OPEN_ANGLE - 0.34, 0.08)

        const showHolo = xRayFactor > 0.02 && !isPickedOpen
        solidGroup.visible = xRayFactor < XRAY_SHOW_THRESHOLD || isPickedOpen
        holoGroup.visible = showHolo
        if (showHolo) {
          holoMaterial.uniforms.uTime.value = elapsedSec
          holoMaterial.uniforms.uScanPhase.value = scanPhase
          holoMaterial.uniforms.uIntensity.value = xRayFactor
          scanFrame.position.y = (scanPhase - 0.5) * 0.72 + 0.34
          scanBeam.scale.set(1, 0.4 + xRayFactor * 0.6, 1)
        }

        const itemVisible = isPickedOpen || isContentsVisible || xRayFactor > 0.22
        itemRig.group.visible = itemVisible
        if (itemVisible) {
          const revealed = isPickedOpen || (isContentsVisible && xRayFactor <= 0.22 && currentPhase !== 'pick')
          const goalY = revealed ? ITEM_REVEALED_Y : ITEM_XRAY_Y
          const goalScale = revealed ? 1.0 : 0.84
          const itemEase = 1 - Math.exp(-11 * safeDt)
          itemY += (goalY - itemY) * itemEase
          itemScale += (goalScale - itemScale) * itemEase
          const itemFloat = Math.sin(elapsedSec * 3.4 + seedOffset) * (revealed ? 0.065 : 0.025)
          itemRig.group.position.y = itemY + itemFloat
          itemRig.group.scale.setScalar(itemScale)
          animateItemRig(itemRig, elapsedSec, seedOffset, cameraPos, billboardDirScratch, dto.content.kind)
        }

        updateSelectionRing(selectionRing, selectionRingMat, pickable, hovered, xRayFactor, currentPhase, elapsedSec, seedOffset)
        const shadowScale = 1 - Math.min(0.28, (hoverLift + popHop) * 0.65)
        shadowMesh.scale.setScalar(shadowScale)
      },

      getWorldCenter(target: THREE.Vector3): THREE.Vector3 {
        worldCenterScratch.set(root.position.x, bodyTiltGroup.position.y + 0.36, root.position.z)
        return target.copy(worldCenterScratch)
      },

      dispose(): void {
        if (visualDisposed) {
          return
        }
        visualDisposed = true
        selectionRingMat.dispose()
        holoMaterial.dispose()
        for (const mat of itemRig.disposableMaterials) {
          mat.dispose()
        }
        activeVisuals.delete(visual)
      },
    }

    const activeVisuals = this.activeVisuals
    activeVisuals.add(visual)
    return visual
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    for (const visual of Array.from(this.activeVisuals)) {
      visual.dispose()
    }
    disposeSharedResources(this.resources)
  }
}

function buildSolidCrate(res: SharedResources): { solidGroup: THREE.Group; lidPivot: THREE.Group } {
  const solidGroup = new THREE.Group()

  const bodyMesh = new THREE.Mesh(res.bodyGeo, res.pearlMat)
  bodyMesh.position.y = SHELL_HEIGHT / 2
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  solidGroup.add(bodyMesh)

  const innerRecess = new THREE.Mesh(res.innerRecessGeo, res.innerDarkMat)
  innerRecess.position.y = FLOOR_HEIGHT - FLOOR_THICKNESS / 2
  solidGroup.add(innerRecess)

  const lowerSeam = new THREE.Mesh(res.seamBandGeo, res.seamMat)
  lowerSeam.position.y = BODY_HEIGHT - 0.03
  solidGroup.add(lowerSeam)

  addCornerBrackets(solidGroup, res.lowerCornerGeo, res.slateMat, BODY_WIDTH / 2, BODY_HEIGHT / 2, BODY_DEPTH / 2, true)
  addFrontCloudClasp(solidGroup, res)

  const lidPivot = new THREE.Group()
  lidPivot.position.set(0, BODY_HEIGHT, -BODY_DEPTH / 2)
  solidGroup.add(lidPivot)

  const lidMesh = new THREE.Mesh(res.lidGeo, res.pearlMat)
  lidMesh.position.set(0, LID_HEIGHT / 2, BODY_DEPTH / 2)
  lidMesh.castShadow = true
  lidMesh.receiveShadow = true
  lidPivot.add(lidMesh)

  const lidSeam = new THREE.Mesh(res.seamBandGeo, res.seamMat)
  lidSeam.position.set(0, 0.028, BODY_DEPTH / 2)
  lidPivot.add(lidSeam)

  addCornerBrackets(
    lidPivot,
    res.upperCornerGeo,
    res.slateMat,
    LID_WIDTH / 2,
    LID_HEIGHT / 2,
    LID_DEPTH / 2,
    false,
    BODY_DEPTH / 2,
  )

  const ridgeStrip = new THREE.Mesh(res.seamBandGeo, res.silverMat)
  ridgeStrip.position.set(0, LID_HEIGHT + 0.008, BODY_DEPTH / 2)
  ridgeStrip.scale.set(0.22, 0.55, 1.0)
  lidPivot.add(ridgeStrip)

  return { solidGroup, lidPivot }
}

function addCornerBrackets(
  parent: THREE.Group,
  geometry: RoundedBoxGeometry,
  material: THREE.Material,
  halfW: number,
  yCenter: number,
  halfD: number,
  isLower: boolean,
  zOffset = 0,
): void {
  const offsetX = halfW - 0.04
  const offsetZ = halfD - 0.04
  const signY = isLower ? -0.05 : 0.04
  const signs: readonly [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]
  for (const [sx, sz] of signs) {
    const bracket = new THREE.Mesh(geometry, material)
    bracket.position.set(sx * offsetX, yCenter + signY, zOffset + sz * offsetZ)
    bracket.castShadow = true
    parent.add(bracket)
  }
}

function addFrontCloudClasp(parent: THREE.Group, res: SharedResources): void {
  const frameMesh = new THREE.Mesh(res.claspFrameGeo, res.slateMat)
  frameMesh.position.set(0, BODY_HEIGHT - 0.05, BODY_DEPTH / 2 - 0.005)
  parent.add(frameMesh)

  const cloudMesh = new THREE.Mesh(res.claspCloudGeo, res.claspGlowMat)
  cloudMesh.position.set(0, BODY_HEIGHT - 0.05, BODY_DEPTH / 2 + 0.028)
  parent.add(cloudMesh)
}

function buildHoloShell(
  res: SharedResources,
  holoMaterial: THREE.ShaderMaterial,
): { holoGroup: THREE.Group; scanFrame: THREE.LineLoop; scanBeam: THREE.Mesh } {
  const holoGroup = new THREE.Group()
  holoGroup.visible = false

  const shellMesh = new THREE.Mesh(res.holoBoxGeo, holoMaterial)
  shellMesh.position.y = 0.35
  holoGroup.add(shellMesh)

  const edges = new THREE.LineSegments(res.holoEdgesGeo, res.holoEdgeMat)
  edges.position.y = 0.35
  holoGroup.add(edges)

  const scanFrame = new THREE.LineLoop(res.scanFrameGeo, res.scanFrameMat)
  scanFrame.position.y = 0.35
  holoGroup.add(scanFrame)

  const scanBeam = new THREE.Mesh(res.scanBeamGeo, res.scanBeamMat)
  scanBeam.position.y = 0.36
  holoGroup.add(scanBeam)

  return { holoGroup, scanFrame, scanBeam }
}

function createGroundShadow(res: SharedResources): THREE.Mesh {
  const mesh = new THREE.Mesh(res.shadowGeo, res.shadowMat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.006
  return mesh
}

function buildItemRig(
  res: SharedResources,
  content: CrateContent,
  isDisposed: () => boolean,
): ItemRig {
  if (content.kind === 'collectible') {
    return buildCollectibleRig(res, content.toolId, isDisposed)
  }
  if (content.kind === 'coin') {
    return buildCoinRig(res)
  }
  if (content.kind === 'life') {
    return buildLifeRig(res)
  }
  if (content.kind === 'time') {
    return buildTimeRig(res)
  }
  return buildBugRig(res)
}

function buildCollectibleRig(
  res: SharedResources,
  toolId: JetBrainsToolId | undefined,
  isDisposed: () => boolean,
): ItemRig {
  const group = new THREE.Group()
  const accentHex = toolId !== undefined ? getToolMeta(toolId).accentHex : '#00D8FF'
  const accentColor = new THREE.Color(accentHex)

  const haloMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.05,
    roughness: 0.24,
    metalness: 0.35,
  })
  const haloRing = new THREE.Mesh(res.capsuleHaloGeo, haloMat)
  group.add(haloRing)

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.42,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  })
  const shell = new THREE.Mesh(res.capsuleShellGeo, shellMat)
  shell.scale.set(1.22, 1.28, 0.52)
  shell.renderOrder = 0
  group.add(shell)

  const billboard = new THREE.Group()
  group.add(billboard)

  const frameMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.65,
  })
  const frameMesh = new THREE.Mesh(res.logoFrameGeo, frameMat)
  frameMesh.renderOrder = 1
  billboard.add(frameMesh)

  const cardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.95, 0.97, 0.99),
    transparent: true,
    side: THREE.DoubleSide,
  })
  const cardFront = new THREE.Mesh(res.logoPlaneGeo, cardMat)
  cardFront.position.z = 0.026
  cardFront.renderOrder = 2
  billboard.add(cardFront)

  const cardBack = new THREE.Mesh(res.logoPlaneGeo, cardMat)
  cardBack.position.z = -0.026
  cardBack.rotation.y = Math.PI
  cardBack.renderOrder = 2
  billboard.add(cardBack)

  if (toolId !== undefined) {
    loadLogoCanvasTexture(toolId)
      .then((texture) => {
        if (isDisposed()) {
          return
        }
        cardMat.map = texture
        cardMat.needsUpdate = true
      })
      .catch(() => {
        // Fallback accent card remains crisp if logo SVG fails to decode.
      })
  }

  return {
    group,
    billboardTarget: billboard,
    spinTarget: haloRing,
    bugChunks: [],
    bugShards: [],
    bugCore: null,
    disposableMaterials: [haloMat, shellMat, frameMat, cardMat],
  }
}

function buildCoinRig(res: SharedResources): ItemRig {
  const group = new THREE.Group()
  const coinPivot = new THREE.Group()
  group.add(coinPivot)

  const disk = new THREE.Mesh(res.coinDiskGeo, res.goldMat)
  disk.rotation.x = Math.PI / 2
  disk.castShadow = true
  coinPivot.add(disk)

  const rim = new THREE.Mesh(res.coinRimGeo, res.goldMat)
  coinPivot.add(rim)

  const starFront = new THREE.Mesh(res.coinStarGeo, res.goldMat)
  starFront.position.z = 0.042
  coinPivot.add(starFront)

  const starBack = new THREE.Mesh(res.coinStarGeo, res.goldMat)
  starBack.position.z = -0.042
  starBack.rotation.y = Math.PI
  coinPivot.add(starBack)

  return {
    group,
    billboardTarget: null,
    spinTarget: coinPivot,
    bugChunks: [],
    bugShards: [],
    bugCore: null,
    disposableMaterials: [],
  }
}

function buildLifeRig(res: SharedResources): ItemRig {
  const group = new THREE.Group()
  const heart = new THREE.Mesh(res.heartGeo, res.rubyMat)
  heart.castShadow = true
  group.add(heart)

  return {
    group,
    billboardTarget: null,
    spinTarget: heart,
    bugChunks: [],
    bugShards: [],
    bugCore: null,
    disposableMaterials: [],
  }
}

function buildTimeRig(res: SharedResources): ItemRig {
  const group = new THREE.Group()
  const pivot = new THREE.Group()
  pivot.rotation.z = 0.16
  group.add(pivot)

  const glass = new THREE.Mesh(res.hourglassBulbGeo, res.hourglassGlassMat)
  pivot.add(glass)

  const topCap = new THREE.Mesh(res.hourglassCapGeo, res.hourglassCapMat)
  topCap.position.y = 0.28
  pivot.add(topCap)

  const bottomCap = new THREE.Mesh(res.hourglassCapGeo, res.hourglassCapMat)
  bottomCap.position.y = -0.28
  pivot.add(bottomCap)

  const collar = new THREE.Mesh(res.hourglassRingGeo, res.seamMat)
  collar.rotation.x = Math.PI / 2
  pivot.add(collar)

  const lowerSand = new THREE.Mesh(res.hourglassSandGeo, res.hourglassSandMat)
  lowerSand.position.y = -0.17
  pivot.add(lowerSand)

  const upperSand = new THREE.Mesh(res.hourglassSandGeo, res.hourglassSandMat)
  upperSand.position.y = 0.13
  upperSand.rotation.x = Math.PI
  upperSand.scale.set(0.68, 0.56, 0.68)
  pivot.add(upperSand)

  const strutAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]
  for (const angle of strutAngles) {
    const strut = new THREE.Mesh(res.hourglassStrutGeo, res.hourglassCapMat)
    strut.position.set(Math.cos(angle) * 0.18, 0, Math.sin(angle) * 0.18)
    pivot.add(strut)
  }

  return {
    group,
    billboardTarget: null,
    spinTarget: pivot,
    bugChunks: [],
    bugShards: [],
    bugCore: null,
    disposableMaterials: [],
  }
}

function buildBugRig(res: SharedResources): ItemRig {
  const group = new THREE.Group()
  const pivot = new THREE.Group()
  group.add(pivot)

  const bugCore = new THREE.Mesh(res.bugCoreGeo, res.bugCoreMat)
  pivot.add(bugCore)

  const bugChunks: THREE.Mesh[] = []
  const offsets: readonly [number, number, number][] = [
    [-1, -1, -1],
    [1, -1, -1],
    [-1, 1, -1],
    [1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [-1, 1, 1],
    [1, 1, 1],
  ]
  for (const [ox, oy, oz] of offsets) {
    const chunk = new THREE.Mesh(res.bugChunkGeo, res.bugObsidianMat)
    chunk.position.set(ox * 0.135, oy * 0.135, oz * 0.135)
    chunk.userData.baseX = ox * 0.135
    chunk.userData.baseY = oy * 0.135
    chunk.userData.baseZ = oz * 0.135
    chunk.castShadow = true
    pivot.add(chunk)
    bugChunks.push(chunk)
  }

  const bugShards: THREE.Mesh[] = []
  for (let index = 0; index < 6; index += 1) {
    const shard = new THREE.Mesh(res.bugShardGeo, res.bugShardMat)
    pivot.add(shard)
    bugShards.push(shard)
  }

  return {
    group,
    billboardTarget: null,
    spinTarget: pivot,
    bugChunks,
    bugShards,
    bugCore,
    disposableMaterials: [],
  }
}

function animateItemRig(
  rig: ItemRig,
  elapsedSec: number,
  seedOffset: number,
  cameraPos: THREE.Vector3,
  dirScratch: THREE.Vector3,
  kind: CrateKind,
): void {
  if (kind === 'collectible') {
    rig.spinTarget.rotation.z = elapsedSec * 1.15 + seedOffset
    rig.spinTarget.rotation.x = Math.sin(elapsedSec * 1.6 + seedOffset) * 0.35
    if (rig.billboardTarget !== null) {
      dirScratch.copy(cameraPos)
      rig.billboardTarget.lookAt(dirScratch)
    }
    return
  }

  if (kind === 'bug') {
    rig.spinTarget.rotation.y = elapsedSec * 1.35 + seedOffset
    rig.spinTarget.rotation.x = Math.sin(elapsedSec * 2.1 + seedOffset) * 0.22
    const pulse = 1 + Math.sin(elapsedSec * 7.5 + seedOffset) * 0.14
    if (rig.bugCore !== null) {
      rig.bugCore.scale.setScalar(pulse)
    }
    const fracture = 1 + (Math.sin(elapsedSec * 5.2 + seedOffset) * 0.5 + 0.5) * 0.18
    for (const chunk of rig.bugChunks) {
      const bx = chunk.userData.baseX as number
      const by = chunk.userData.baseY as number
      const bz = chunk.userData.baseZ as number
      chunk.position.set(bx * fracture, by * fracture, bz * fracture)
    }
    for (let i = 0; i < rig.bugShards.length; i += 1) {
      const angle = elapsedSec * 2.6 + seedOffset + (i * Math.PI * 2) / rig.bugShards.length
      const radius = 0.38 + Math.sin(elapsedSec * 4.2 + i) * 0.06
      const shard = rig.bugShards[i]
      shard.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle * 1.8 + i) * 0.18,
        Math.sin(angle) * radius,
      )
      shard.rotation.set(angle * 2, angle * 1.5, angle)
    }
    return
  }

  rig.spinTarget.rotation.y = elapsedSec * 1.8 + seedOffset
}

function updateSelectionRing(
  ring: THREE.Mesh,
  material: THREE.MeshBasicMaterial,
  pickable: boolean,
  hovered: boolean,
  xRayFactor: number,
  phase: GamePhaseName,
  elapsedSec: number,
  seedOffset: number,
): void {
  if (xRayFactor > 0.1) {
    material.color.set('#44FAFF')
    material.opacity = 0.45 + 0.25 * xRayFactor
    ring.scale.setScalar(1.06 + Math.sin(elapsedSec * 8 + seedOffset) * 0.05)
    return
  }

  if (pickable && hovered) {
    material.color.set('#52FAFF')
    material.opacity = 0.92
    ring.scale.setScalar(1.12 + Math.sin(elapsedSec * 10) * 0.05)
    return
  }

  if (pickable && phase === 'pick') {
    material.color.set('#00C8FF')
    material.opacity = 0.32 + Math.sin(elapsedSec * 4 + seedOffset) * 0.09
    ring.scale.setScalar(1.02)
    return
  }

  material.color.set('#00AEEF')
  material.opacity = 0.16
  ring.scale.setScalar(0.95)
}

function createSharedResources(): SharedResources {
  const shadowTex = createContactShadowTexture()
  const holoBoxGeo = new RoundedBoxGeometry(0.84, 0.72, 0.84, 2, 0.07)
  const tempHoloBox = new THREE.BoxGeometry(0.83, 0.71, 0.83)
  const holoEdgesGeo = new THREE.EdgesGeometry(tempHoloBox)
  tempHoloBox.dispose()
  const scanFrameGeo = createScanFrameGeometry(0.45, 0.45)

  return {
    bodyGeo: new RoundedBoxGeometry(BODY_WIDTH, SHELL_HEIGHT, BODY_DEPTH, 3, CORNER_RADIUS),
    lidGeo: new RoundedBoxGeometry(LID_WIDTH, LID_HEIGHT, LID_DEPTH, 3, CORNER_RADIUS),
    lowerCornerGeo: new RoundedBoxGeometry(0.14, 0.2, 0.14, 2, 0.025),
    upperCornerGeo: new RoundedBoxGeometry(0.14, 0.15, 0.14, 2, 0.025),
    seamBandGeo: new THREE.BoxGeometry(BODY_WIDTH + 0.026, 0.036, BODY_DEPTH + 0.026),
    claspFrameGeo: createCloudGeometry(0.19, 0.032),
    claspCloudGeo: createCloudGeometry(0.15, 0.024),
    innerRecessGeo: new THREE.BoxGeometry(BODY_WIDTH - 0.12, FLOOR_THICKNESS, BODY_DEPTH - 0.12),
    hitGeo: new THREE.BoxGeometry(0.98, 0.96, 0.98),
    shadowGeo: new THREE.PlaneGeometry(1.18, 1.18),
    ringGeo: new THREE.RingGeometry(0.44, 0.54, 36),
    holoBoxGeo,
    holoEdgesGeo,
    scanFrameGeo,
    scanBeamGeo: new THREE.CylinderGeometry(0.47, 0.52, 1.1, 20, 1, true),
    capsuleHaloGeo: new THREE.TorusGeometry(0.45, 0.024, 12, 36),
    capsuleShellGeo: new THREE.OctahedronGeometry(0.36, 1),
    logoPlaneGeo: new THREE.PlaneGeometry(0.56, 0.56),
    logoFrameGeo: new RoundedBoxGeometry(0.62, 0.62, 0.044, 2, 0.06),
    coinDiskGeo: new THREE.CylinderGeometry(0.27, 0.27, 0.075, 28),
    coinRimGeo: new THREE.TorusGeometry(0.268, 0.032, 10, 32),
    coinStarGeo: createStarGeometry(0.145, 0.068, 0.026),
    heartGeo: createHeartGeometry(),
    hourglassBulbGeo: createHourglassBulbGeometry(),
    hourglassSandGeo: new THREE.ConeGeometry(0.11, 0.16, 18),
    hourglassCapGeo: new THREE.CylinderGeometry(0.21, 0.21, 0.045, 20),
    hourglassRingGeo: new THREE.TorusGeometry(0.085, 0.018, 8, 20),
    hourglassStrutGeo: new THREE.CylinderGeometry(0.016, 0.016, 0.54, 8),
    bugChunkGeo: new RoundedBoxGeometry(0.22, 0.22, 0.22, 1, 0.02),
    bugCoreGeo: new THREE.OctahedronGeometry(0.175, 0),
    bugShardGeo: new THREE.BoxGeometry(0.062, 0.062, 0.062),

    pearlMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#C8D9EC'),
      metalness: 0.24,
      roughness: 0.32,
    }),
    slateMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2C3E55'),
      metalness: 0.52,
      roughness: 0.38,
    }),
    silverMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#A8BCD0'),
      metalness: 0.68,
      roughness: 0.26,
    }),
    seamMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#00AEEF'),
      emissive: new THREE.Color('#00B8FF'),
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.14,
    }),
    innerDarkMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1F3047'),
      roughness: 0.72,
      metalness: 0.2,
    }),
    claspGlowMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#EFF8FF'),
      emissive: new THREE.Color('#38CBFF'),
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.12,
    }),
    hitMat: new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
    shadowTex,
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
    holoEdgeMat: new THREE.LineBasicMaterial({
      color: new THREE.Color('#5EF8FF'),
      transparent: true,
      opacity: 0.9,
    }),
    scanFrameMat: new THREE.LineBasicMaterial({
      color: new THREE.Color('#B8FFFF'),
      transparent: true,
      opacity: 0.95,
    }),
    scanBeamMat: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00E5FF'),
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
    goldMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFD24C'),
      emissive: new THREE.Color('#E89A0C'),
      emissiveIntensity: 0.34,
      metalness: 0.85,
      roughness: 0.22,
    }),
    rubyMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FF3B75'),
      emissive: new THREE.Color('#FF1E62'),
      emissiveIntensity: 0.55,
      metalness: 0.18,
      roughness: 0.16,
    }),
    hourglassGlassMat: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#98FFF8'),
      emissive: new THREE.Color('#19D4D4'),
      emissiveIntensity: 0.32,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
    }),
    hourglassSandMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#33F5E6'),
      emissive: new THREE.Color('#1CEFE0'),
      emissiveIntensity: 1.45,
      roughness: 0.5,
      metalness: 0.05,
    }),
    hourglassCapMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3ABFD8'),
      metalness: 0.72,
      roughness: 0.24,
    }),
    bugObsidianMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#180F26'),
      emissive: new THREE.Color('#3A0A26'),
      emissiveIntensity: 0.35,
      metalness: 0.48,
      roughness: 0.42,
    }),
    bugCoreMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FF387A'),
      emissive: new THREE.Color('#FF1A66'),
      emissiveIntensity: 2.5,
      roughness: 0.18,
      metalness: 0.1,
    }),
    bugShardMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FF1A66'),
      emissive: new THREE.Color('#FF2A7A'),
      emissiveIntensity: 1.9,
      roughness: 0.25,
      metalness: 0.25,
    }),
  }
}

function disposeSharedResources(res: SharedResources): void {
  res.bodyGeo.dispose()
  res.lidGeo.dispose()
  res.lowerCornerGeo.dispose()
  res.upperCornerGeo.dispose()
  res.seamBandGeo.dispose()
  res.claspFrameGeo.dispose()
  res.claspCloudGeo.dispose()
  res.innerRecessGeo.dispose()
  res.hitGeo.dispose()
  res.shadowGeo.dispose()
  res.ringGeo.dispose()
  res.holoBoxGeo.dispose()
  res.holoEdgesGeo.dispose()
  res.scanFrameGeo.dispose()
  res.scanBeamGeo.dispose()
  res.capsuleHaloGeo.dispose()
  res.capsuleShellGeo.dispose()
  res.logoPlaneGeo.dispose()
  res.logoFrameGeo.dispose()
  res.coinDiskGeo.dispose()
  res.coinRimGeo.dispose()
  res.coinStarGeo.dispose()
  res.heartGeo.dispose()
  res.hourglassBulbGeo.dispose()
  res.hourglassSandGeo.dispose()
  res.hourglassCapGeo.dispose()
  res.hourglassRingGeo.dispose()
  res.hourglassStrutGeo.dispose()
  res.bugChunkGeo.dispose()
  res.bugCoreGeo.dispose()
  res.bugShardGeo.dispose()

  res.pearlMat.dispose()
  res.slateMat.dispose()
  res.silverMat.dispose()
  res.seamMat.dispose()
  res.innerDarkMat.dispose()
  res.claspGlowMat.dispose()
  res.hitMat.dispose()
  res.shadowTex.dispose()
  res.shadowMat.dispose()
  res.holoEdgeMat.dispose()
  res.scanFrameMat.dispose()
  res.scanBeamMat.dispose()
  res.goldMat.dispose()
  res.rubyMat.dispose()
  res.hourglassGlassMat.dispose()
  res.hourglassSandMat.dispose()
  res.hourglassCapMat.dispose()
  res.bugObsidianMat.dispose()
  res.bugCoreMat.dispose()
  res.bugShardMat.dispose()
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, 'rgba(18, 42, 74, 0.56)')
    gradient.addColorStop(0.55, 'rgba(22, 58, 96, 0.24)')
    gradient.addColorStop(1, 'rgba(22, 58, 96, 0.0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function createScanFrameGeometry(halfX: number, halfZ: number): THREE.BufferGeometry {
  const points = [
    new THREE.Vector3(-halfX, 0, -halfZ),
    new THREE.Vector3(halfX, 0, -halfZ),
    new THREE.Vector3(halfX, 0, halfZ),
    new THREE.Vector3(-halfX, 0, halfZ),
  ]
  return new THREE.BufferGeometry().setFromPoints(points)
}

function createCloudGeometry(scale: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(-0.82 * scale, -0.25 * scale)
  shape.lineTo(0.8 * scale, -0.25 * scale)
  shape.absarc(0.58 * scale, 0.02 * scale, 0.34 * scale, -Math.PI * 0.45, Math.PI * 0.58, false)
  shape.absarc(0.05 * scale, 0.16 * scale, 0.42 * scale, 0.05, Math.PI * 0.92, false)
  shape.absarc(-0.5 * scale, 0.0 * scale, 0.34 * scale, Math.PI * 0.42, Math.PI * 1.48, false)
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geometry.center()
  return geometry
}

function createStarGeometry(outerR: number, innerR: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  const points = 5
  for (let index = 0; index < points * 2; index += 1) {
    const angle = (index * Math.PI) / points + Math.PI / 2
    const radius = index % 2 === 0 ? outerR : innerR
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (index === 0) {
      shape.moveTo(x, y)
      continue
    }
    shape.lineTo(x, y)
  }
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
  })
  geometry.center()
  return geometry
}

function createHeartGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  const s = 0.019
  shape.moveTo(0, -10 * s)
  shape.bezierCurveTo(6 * s, -6 * s, 14 * s, -0.5 * s, 14 * s, 6.5 * s)
  shape.bezierCurveTo(14 * s, 12.5 * s, 7.5 * s, 15.5 * s, 0, 8.8 * s)
  shape.bezierCurveTo(-7.5 * s, 15.5 * s, -14 * s, 12.5 * s, -14 * s, 6.5 * s)
  shape.bezierCurveTo(-14 * s, -0.5 * s, -6 * s, -6 * s, 0, -10 * s)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 12,
  })
  geometry.center()
  return geometry
}

function createHourglassBulbGeometry(): THREE.LatheGeometry {
  const profile = [
    new THREE.Vector2(0.0, -0.26),
    new THREE.Vector2(0.16, -0.25),
    new THREE.Vector2(0.14, -0.14),
    new THREE.Vector2(0.05, -0.025),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.05, 0.025),
    new THREE.Vector2(0.14, 0.14),
    new THREE.Vector2(0.16, 0.25),
    new THREE.Vector2(0.0, 0.26),
  ]
  return new THREE.LatheGeometry(profile, 20)
}

function hashId(id: string): number {
  let acc = 0
  for (let index = 0; index < id.length; index += 1) {
    acc = (acc * 31 + id.charCodeAt(index)) % 1000
  }
  return acc / 1000
}
