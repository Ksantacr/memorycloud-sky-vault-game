import * as THREE from 'three'
import type { DriftTempo } from '../../domain/types'
import { SkyRestoration } from './SkyRestoration'

const SKY_VERTEX_SHADER = `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const SKY_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uLower;
  uniform vec3 uSunDir;
  uniform float uStage;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elev = clamp(dir.y, -1.0, 1.0);

    float upMid = smoothstep(-0.04, 0.32, elev);
    float midZenith = smoothstep(0.24, 0.85, elev);
    vec3 sky = mix(uHorizon, uMid, upMid);
    sky = mix(sky, uZenith, midZenith);

    float below = 1.0 - smoothstep(-0.55, -0.02, elev);
    sky = mix(sky, uLower, below * 0.65);

    vec2 cloudUv = dir.xz / max(abs(dir.y) + 0.38, 0.38) * 1.45 + vec2(uTime * 0.006, 0.0);
    float wisps = valueNoise(cloudUv * 2.1) * 0.6 + valueNoise(cloudUv * 4.7) * 0.4;
    float wispBand = smoothstep(0.0, 0.25, elev) * (1.0 - smoothstep(0.45, 0.82, elev));
    float wispMask = smoothstep(0.56, 0.86, wisps) * wispBand * 0.22;
    sky = mix(sky, vec3(0.76, 0.89, 0.98), wispMask);

    float sunDot = clamp(dot(dir, normalize(uSunDir)), 0.0, 1.0);
    float sunHalo = pow(sunDot, 10.0) * 0.1 + pow(sunDot, 64.0) * 0.08;
    sky += vec3(0.45, 0.72, 1.0) * sunHalo;

    // The camera looks down, so carry the weather below the horizon too.
    float clearing = smoothstep(0.0, 2.0, uStage);
    vec3 storm = mix(vec3(0.025, 0.035, 0.12), vec3(0.18, 0.12, 0.38), wisps);
    sky = mix(storm, sky, 0.12 + 0.88 * clearing);
    float dawn = smoothstep(1.0, 2.0, uStage) - smoothstep(2.0, 3.0, uStage);
    sky += vec3(0.42, 0.19, 0.04) * dawn * (1.0 - below * 0.72);
    float restored = smoothstep(3.0, 4.0, uStage);
    float auroraBand = smoothstep(-0.15, 0.55, elev);
    sky += vec3(0.11, 0.36, 0.24) * restored * (0.62 + wisps);
    sky += vec3(0.24, 0.2, 0.05) * restored * auroraBand * (0.35 + sunHalo * 2.5);
    gl_FragColor = vec4(sky, 1.0);
  }
`

const RING_VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const RING_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    float band = smoothstep(0.68, 0.82, dist) * (1.0 - smoothstep(0.84, 1.0, dist));
    float angle = atan(centered.y, centered.x);
    float shimmer = 0.55 + 0.45 * sin(angle * 3.0 + uTime * 0.45);
    float alpha = band * shimmer * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`

const BEAM_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    float verticalFade = 1.0 - smoothstep(0.0, 1.0, vUv.y);
    float stream = 0.65 + 0.35 * sin(vUv.y * 28.0 - uTime * 3.5);
    float alpha = verticalFade * verticalFade * stream * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`

const DECK_TOP_RADIUS = 4.38
const DECK_THICKNESS = 0.16
const OCT_ROTATION = Math.PI / 8

interface FloatingCloud {
  readonly group: THREE.Group
  readonly baseY: number
  readonly baseX: number
  readonly speed: number
  readonly amp: number
  readonly phase: number
}

interface HoverPadRef {
  readonly group: THREE.Group
  readonly baseY: number
  readonly phase: number
}

export class SkyVaultEnvironment {
  readonly root = new THREE.Group()
  readonly restoration = new SkyRestoration()

  private readonly geometries: THREE.BufferGeometry[] = []
  private readonly materials: THREE.Material[] = []
  private readonly textures: THREE.Texture[] = []
  private readonly clouds: FloatingCloud[] = []
  private readonly cloudRings: THREE.Mesh[] = []
  private readonly hoverPads: HoverPadRef[] = []

  private readonly skyMat: THREE.ShaderMaterial
  private readonly ringMats: THREE.ShaderMaterial[] = []
  private readonly beamMats: THREE.ShaderMaterial[] = []
  private readonly energyRailMat: THREE.MeshStandardMaterial
  private readonly pylonBeaconMat: THREE.MeshStandardMaterial
  private readonly deckPulseMat: THREE.MeshBasicMaterial
  private readonly deckPulseRing: THREE.Mesh

  private flashTimer = 0
  private readonly flashColor = new THREE.Color('#00D8FF')
  private readonly basePulseColor = new THREE.Color('#00C8FF')
  private readonly fastPulseColor = new THREE.Color('#42F6FF')
  private readonly workingColor = new THREE.Color()

  constructor() {
    this.root.name = 'sky-vault-environment'

    this.skyMat = this.buildSkyDome()
    this.energyRailMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#00AEEF'),
        emissive: new THREE.Color('#00B8FF'),
        emissiveIntensity: 1.15,
        roughness: 0.22,
        metalness: 0.15,
      }),
    )
    this.pylonBeaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#4AE8FF'),
        emissive: new THREE.Color('#00D4FF'),
        emissiveIntensity: 1.32,
        roughness: 0.18,
        metalness: 0.08,
      }),
    )
    this.deckPulseMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#00C8FF'),
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )

    this.deckPulseRing = this.buildArenaDeck()
    this.buildSideBarrierRails()
    this.buildHoverPads()
    this.buildDistantSpires()
    this.buildCloudClusters()
    this.buildCloudRings()
  }

  triggerDeckFlash(hexColor: string): void {
    this.flashColor.set(hexColor)
    this.flashTimer = 1.0
  }

  update(dtSec: number, elapsedSec: number, driftTempo: DriftTempo, xRayActive: boolean): void {
    const safeDt = Math.min(Math.max(dtSec, 0), 0.1)
    this.skyMat.uniforms.uTime.value = elapsedSec
    const stage = this.restoration.advance(safeDt)
    this.skyMat.uniforms.uStage.value = stage

    for (const cloud of this.clouds) {
      const descent = Math.min(stage, 3) * 0.55
      cloud.group.position.y = cloud.baseY - descent + Math.sin(elapsedSec * cloud.speed + cloud.phase) * cloud.amp
      cloud.group.position.x = cloud.baseX + Math.cos(elapsedSec * cloud.speed * 0.4 + cloud.phase) * 0.28
    }

    for (let i = 0; i < this.cloudRings.length; i += 1) {
      const ring = this.cloudRings[i]
      ring.rotation.z = elapsedSec * (i === 0 ? 0.09 : -0.07)
      this.ringMats[i].uniforms.uTime.value = elapsedSec
    }

    for (const pad of this.hoverPads) {
      pad.group.position.y = pad.baseY + Math.sin(elapsedSec * 1.35 + pad.phase) * 0.16
    }

    for (const beamMat of this.beamMats) {
      beamMat.uniforms.uTime.value = elapsedSec
    }

    this.flashTimer = Math.max(0, this.flashTimer - safeDt * 2.2)

    const targetRailIntensity = xRayActive ? 1.5 : driftTempo === 'fast' ? 1.35 : 1.05
    const pulse = Math.sin(elapsedSec * (driftTempo === 'fast' ? 5.6 : 2.3)) * 0.12
    this.energyRailMat.emissiveIntensity = targetRailIntensity + pulse
    this.pylonBeaconMat.emissiveIntensity = (xRayActive ? 1.55 : 1.25) + pulse * 0.6

    if (this.flashTimer > 0.02) {
      this.workingColor.copy(this.basePulseColor).lerp(this.flashColor, this.flashTimer)
      this.deckPulseMat.color.copy(this.workingColor)
      this.deckPulseMat.opacity = 0.24 + this.flashTimer * 0.48
      this.deckPulseRing.scale.setScalar(1 + (1 - this.flashTimer) * 0.18)
      return
    }

    this.deckPulseMat.color.copy(driftTempo === 'fast' ? this.fastPulseColor : this.basePulseColor)
    this.deckPulseMat.opacity = (driftTempo === 'fast' ? 0.34 : 0.18) + (xRayActive ? 0.22 : 0) + pulse * 0.12
    const breathScale = 1 + Math.sin(elapsedSec * (driftTempo === 'fast' ? 4.2 : 1.8)) * 0.025
    this.deckPulseRing.scale.setScalar(breathScale)
  }

  dispose(): void {
    for (const geometry of this.geometries) {
      geometry.dispose()
    }
    for (const material of this.materials) {
      material.dispose()
    }
    for (const texture of this.textures) {
      texture.dispose()
    }
    this.geometries.length = 0
    this.materials.length = 0
    this.textures.length = 0
  }

  private buildSkyDome(): THREE.ShaderMaterial {
    const geo = this.trackGeo(new THREE.SphereGeometry(88, 32, 22))
    const mat = this.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: {
          uZenith: { value: new THREE.Color('#0A45A3') },
          uStage: { value: 3 },
          uMid: { value: new THREE.Color('#1974DA') },
          uHorizon: { value: new THREE.Color('#3B9EEB') },
          uLower: { value: new THREE.Color('#2178D1') },
          uSunDir: { value: new THREE.Vector3(0.38, 0.54, -0.75) },
          uTime: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    )
    const sky = new THREE.Mesh(geo, mat)
    sky.name = 'sky-dome'
    this.root.add(sky)
    return mat
  }

  private buildArenaDeck(): THREE.Mesh {
    const deckGroup = new THREE.Group()
    deckGroup.name = 'octagonal-arena-deck'
    this.root.add(deckGroup)

    const tileTexture = this.trackTex(createDeckTileTexture())
    const glassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: tileTexture,
        color: new THREE.Color('#5089BC'),
        emissive: new THREE.Color('#0F6BB8'),
        emissiveMap: tileTexture,
        emissiveIntensity: 0.12,
        roughness: 0.42,
        metalness: 0.14,
        clearcoat: 0.55,
        clearcoatRoughness: 0.22,
        transparent: true,
        opacity: 0.92,
      }),
    )

    const deckGeo = this.trackGeo(new THREE.CylinderGeometry(DECK_TOP_RADIUS, DECK_TOP_RADIUS, DECK_THICKNESS, 8))
    const deckMesh = new THREE.Mesh(deckGeo, glassMat)
    deckMesh.rotation.y = OCT_ROTATION
    deckMesh.position.y = -DECK_THICKNESS / 2
    deckMesh.receiveShadow = true
    deckGroup.add(deckMesh)

    const pulseGeo = this.trackGeo(new THREE.RingGeometry(2.05, 2.38, 48))
    const pulseRing = new THREE.Mesh(pulseGeo, this.deckPulseMat)
    pulseRing.rotation.x = -Math.PI / 2
    pulseRing.position.y = 0.004
    deckGroup.add(pulseRing)

    const outerPulseGeo = this.trackGeo(new THREE.RingGeometry(3.45, 3.62, 8))
    const outerPulse = new THREE.Mesh(outerPulseGeo, this.deckPulseMat)
    outerPulse.rotation.x = -Math.PI / 2
    outerPulse.rotation.z = OCT_ROTATION
    outerPulse.position.y = 0.004
    deckGroup.add(outerPulse)

    const pearlHullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#D5E4F3'),
        metalness: 0.24,
        roughness: 0.36,
      }),
    )
    const slateHullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#3C5470'),
        metalness: 0.48,
        roughness: 0.4,
      }),
    )

    const rimGeo = this.trackGeo(new THREE.CylinderGeometry(4.78, 4.35, 0.46, 8))
    const rimMesh = new THREE.Mesh(rimGeo, pearlHullMat)
    rimMesh.rotation.y = OCT_ROTATION
    rimMesh.position.y = -0.3
    rimMesh.receiveShadow = true
    deckGroup.add(rimMesh)

    const underTrimGeo = this.trackGeo(new THREE.CylinderGeometry(4.2, 2.65, 1.4, 8))
    const underTrim = new THREE.Mesh(underTrimGeo, slateHullMat)
    underTrim.rotation.y = OCT_ROTATION
    underTrim.position.y = -1.2
    deckGroup.add(underTrim)

    const underSpireGeo = this.trackGeo(new THREE.CylinderGeometry(2.55, 0.9, 2.4, 8))
    const underSpire = new THREE.Mesh(underSpireGeo, pearlHullMat)
    underSpire.rotation.y = OCT_ROTATION
    underSpire.position.y = -3.05
    deckGroup.add(underSpire)

    const conduitGeo = this.trackGeo(new THREE.BoxGeometry(0.1, 2.6, 0.14))
    const railRadius = 4.52
    const edgeLength = 2 * railRadius * Math.sin(Math.PI / 8)
    const railGeo = this.trackGeo(new THREE.BoxGeometry(edgeLength + 0.08, 0.1, 0.11))
    const pylonBaseGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 8))
    const pylonBeaconGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 16))
    const pylonCapGeo = this.trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.07, 16))

    for (let index = 0; index < 8; index += 1) {
      const vertexAngle = OCT_ROTATION + (index * Math.PI) / 4
      const vx = Math.sin(vertexAngle) * railRadius
      const vz = Math.cos(vertexAngle) * railRadius

      const pylonGroup = new THREE.Group()
      pylonGroup.position.set(vx, 0, vz)

      const base = new THREE.Mesh(pylonBaseGeo, pearlHullMat)
      base.position.y = 0.06
      pylonGroup.add(base)

      const beacon = new THREE.Mesh(pylonBeaconGeo, this.pylonBeaconMat)
      beacon.position.y = 0.32
      pylonGroup.add(beacon)

      const cap = new THREE.Mesh(pylonCapGeo, slateHullMat)
      cap.position.y = 0.52
      pylonGroup.add(cap)
      deckGroup.add(pylonGroup)

      const conduit = new THREE.Mesh(conduitGeo, this.energyRailMat)
      conduit.position.set(vx * 0.66, -1.6, vz * 0.66)
      conduit.rotation.y = vertexAngle
      deckGroup.add(conduit)

      const edgeAngle = vertexAngle + Math.PI / 8
      const apothem = railRadius * Math.cos(Math.PI / 8)
      const rail = new THREE.Mesh(railGeo, this.energyRailMat)
      rail.position.set(Math.sin(edgeAngle) * apothem, 0.05, Math.cos(edgeAngle) * apothem)
      rail.rotation.y = edgeAngle
      deckGroup.add(rail)
    }

    return pulseRing
  }

  private buildSideBarrierRails(): void {
    const railFrameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#D9E8F6'),
        metalness: 0.32,
        roughness: 0.3,
      }),
    )

    const arcConfigs: readonly { angleCenter: number; yOffset: number; radius: number; span: number }[] = [
      { angleCenter: Math.PI * 0.72, yOffset: 0.68, radius: 5.5, span: 0.52 },
      { angleCenter: -Math.PI * 0.72, yOffset: 0.68, radius: 5.5, span: 0.52 },
      { angleCenter: Math.PI * 0.28, yOffset: -0.58, radius: 5.75, span: 0.46 },
      { angleCenter: -Math.PI * 0.28, yOffset: -0.58, radius: 5.75, span: 0.46 },
    ]

    for (const cfg of arcConfigs) {
      const points: THREE.Vector3[] = []
      const glowPoints: THREE.Vector3[] = []
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12
        const a = cfg.angleCenter + (t - 0.5) * cfg.span * 2
        const arch = Math.sin(t * Math.PI) * 0.12
        points.push(new THREE.Vector3(Math.sin(a) * cfg.radius, cfg.yOffset + arch, Math.cos(a) * cfg.radius))
        glowPoints.push(
          new THREE.Vector3(Math.sin(a) * (cfg.radius - 0.12), cfg.yOffset + arch, Math.cos(a) * (cfg.radius - 0.12)),
        )
      }

      const outerCurve = new THREE.CatmullRomCurve3(points)
      const frameGeo = this.trackGeo(new THREE.TubeGeometry(outerCurve, 24, 0.14, 10, false))
      const frameMesh = new THREE.Mesh(frameGeo, railFrameMat)
      this.root.add(frameMesh)

      const glowCurve = new THREE.CatmullRomCurve3(glowPoints)
      const glowGeo = this.trackGeo(new THREE.TubeGeometry(glowCurve, 24, 0.055, 8, false))
      const glowMesh = new THREE.Mesh(glowGeo, this.energyRailMat)
      this.root.add(glowMesh)
    }
  }

  private buildHoverPads(): void {
    const pearlMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#DCEAF8'),
        metalness: 0.26,
        roughness: 0.32,
      }),
    )
    const slateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#425974'),
        metalness: 0.5,
        roughness: 0.38,
      }),
    )
    const bodyGeo = this.trackGeo(new THREE.CylinderGeometry(1.12, 0.92, 0.28, 8))
    const trimGeo = this.trackGeo(new THREE.CylinderGeometry(0.86, 0.62, 0.22, 8))
    const coreGeo = this.trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 24))
    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(0.72, 0.54, 2.35, 24, 1, true))

    const placements: readonly [number, number, number, number][] = [
      [-6.15, -0.32, -0.65, 0],
      [6.15, -0.32, -0.65, Math.PI],
    ]

    for (const [x, y, z, phase] of placements) {
      const group = new THREE.Group()
      group.position.set(x, y, z)

      const pad = new THREE.Mesh(bodyGeo, pearlMat)
      pad.rotation.y = OCT_ROTATION
      group.add(pad)

      const trim = new THREE.Mesh(trimGeo, slateMat)
      trim.rotation.y = OCT_ROTATION
      trim.position.y = -0.22
      group.add(trim)

      const core = new THREE.Mesh(coreGeo, this.pylonBeaconMat)
      core.position.y = 0.14
      group.add(core)

      const beamMat = this.trackMat(
        new THREE.ShaderMaterial({
          vertexShader: RING_VERTEX_SHADER,
          fragmentShader: BEAM_FRAGMENT_SHADER,
          uniforms: {
            uColor: { value: new THREE.Color('#4EE8FF') },
            uOpacity: { value: 0.34 },
            uTime: { value: 0 },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        }),
      )
      this.beamMats.push(beamMat)

      const beam = new THREE.Mesh(beamGeo, beamMat)
      beam.position.y = 1.32
      group.add(beam)

      this.root.add(group)
      this.hoverPads.push({ group, baseY: y, phase })
    }
  }

  private buildDistantSpires(): void {
    const spireMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#8FBCE0'),
        metalness: 0.18,
        roughness: 0.58,
      }),
    )
    const accentMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#6CE8FF'),
      }),
    )
    const colGeo = this.trackGeo(new THREE.CylinderGeometry(0.45, 0.72, 6.2, 6))
    const crownGeo = this.trackGeo(new THREE.CylinderGeometry(0.68, 0.48, 1.35, 6))
    const needleGeo = this.trackGeo(new THREE.CylinderGeometry(0.06, 0.16, 2.8, 6))
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.75, 0.05, 8, 20))

    const placements: readonly [number, number, number, number][] = [
      [-10.2, -3.6, -15.5, 0.88],
      [10.8, -3.0, -14.8, 0.96],
      [-3.2, -4.6, -21.5, 0.62],
    ]

    for (const [x, y, z, scale] of placements) {
      const spire = new THREE.Group()
      spire.position.set(x, y, z)
      spire.scale.setScalar(scale)

      const col = new THREE.Mesh(colGeo, spireMat)
      spire.add(col)

      const crown = new THREE.Mesh(crownGeo, spireMat)
      crown.position.y = 3.2
      spire.add(crown)

      const needle = new THREE.Mesh(needleGeo, spireMat)
      needle.position.y = 5.0
      spire.add(needle)

      const beaconRing = new THREE.Mesh(ringGeo, accentMat)
      beaconRing.rotation.x = Math.PI / 2
      beaconRing.position.y = 2.65
      spire.add(beaconRing)

      this.root.add(spire)
    }
  }

  private buildCloudClusters(): void {
    const puffGeo = this.trackGeo(new THREE.IcosahedronGeometry(1, 2))
    const cloudTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#DCEEFB'),
        roughness: 0.9,
        metalness: 0.0,
      }),
    )

    const clusters: readonly { x: number; y: number; z: number; scale: number; puffs: number }[] = [
      { x: -10.5, y: -3.1, z: -13.5, scale: 1.9, puffs: 6 },
      { x: 10.9, y: -2.4, z: -13.2, scale: 2.0, puffs: 6 },
      { x: 2.8, y: -4.2, z: -18.5, scale: 1.65, puffs: 5 },
      { x: -9.8, y: -4.2, z: -6.5, scale: 2.4, puffs: 6 },
      { x: 10.2, y: -3.9, z: -5.5, scale: 2.5, puffs: 6 },
      { x: -6.5, y: -5.6, z: 3.2, scale: 2.2, puffs: 5 },
      { x: 6.9, y: -5.8, z: 2.8, scale: 2.2, puffs: 5 },
      { x: 0.0, y: -6.8, z: -8.5, scale: 2.8, puffs: 7 },
      { x: -2.6, y: -6.1, z: 5.5, scale: 2.0, puffs: 5 },
      { x: 2.9, y: -6.2, z: 5.2, scale: 2.1, puffs: 5 },
      { x: -15.5, y: -3.5, z: -2.5, scale: 2.8, puffs: 6 },
      { x: 16.0, y: -2.8, z: -1.8, scale: 2.6, puffs: 6 },
    ]

    for (let c = 0; c < clusters.length; c += 1) {
      const cfg = clusters[c]
      const group = new THREE.Group()
      group.position.set(cfg.x, cfg.y, cfg.z)

      for (let p = 0; p < cfg.puffs; p += 1) {
        const puff = new THREE.Mesh(puffGeo, cloudTopMat)
        const angle = (p / cfg.puffs) * Math.PI * 2 + c * 0.7
        const spread = p === 0 ? 0 : cfg.scale * 0.72
        const puffScale = p === 0 ? cfg.scale * 1.15 : cfg.scale * (0.58 + ((p * 37) % 10) * 0.03)
        puff.position.set(
          Math.cos(angle) * spread,
          p === 0 ? cfg.scale * 0.2 : Math.sin(p * 1.9) * cfg.scale * 0.18,
          Math.sin(angle) * spread * 0.65,
        )
        puff.scale.set(puffScale * 1.25, puffScale * 0.78, puffScale)
        group.add(puff)
      }

      this.root.add(group)
      this.clouds.push({
        group,
        baseX: cfg.x,
        baseY: cfg.y,
        speed: 0.32 + (c % 4) * 0.08,
        amp: 0.16 + (c % 3) * 0.07,
        phase: c * 1.13,
      })
    }
  }

  private buildCloudRings(): void {
    const ringGeo = this.trackGeo(new THREE.PlaneGeometry(11.5, 11.5))
    const placements: readonly { x: number; y: number; z: number; rx: number; ry: number }[] = [
      { x: -10.5, y: -2.6, z: -13.8, rx: 1.18, ry: 0.25 },
      { x: 10.9, y: -2.1, z: -13.5, rx: 1.22, ry: -0.28 },
    ]

    for (const cfg of placements) {
      const mat = this.trackMat(
        new THREE.ShaderMaterial({
          vertexShader: RING_VERTEX_SHADER,
          fragmentShader: RING_FRAGMENT_SHADER,
          uniforms: {
            uColor: { value: new THREE.Color('#DDF5FF') },
            uOpacity: { value: 0.42 },
            uTime: { value: 0 },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      )
      this.ringMats.push(mat)

      const ring = new THREE.Mesh(ringGeo, mat)
      ring.position.set(cfg.x, cfg.y, cfg.z)
      ring.rotation.set(cfg.rx, cfg.ry, 0)
      this.root.add(ring)
      this.cloudRings.push(ring)
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo)
    return geo
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat)
    return mat
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex)
    return tex
  }
}

function createDeckTileTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 24, size / 2, size / 2, size * 0.65)
    grad.addColorStop(0, '#B5DEF7')
    grad.addColorStop(0.55, '#86B5DB')
    grad.addColorStop(0.72, '#315388')
    grad.addColorStop(1, '#233F63')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)

    const cell = 64
    ctx.save()
    ctx.translate(size / 2, size / 2)
    ctx.rotate(Math.PI / 4)
    for (let x = -size; x <= size; x += cell) {
      for (let y = -size; y <= size; y += cell) {
        ctx.fillStyle = ((Math.floor(x / cell) + Math.floor(y / cell)) & 1) === 0
          ? 'rgba(255, 255, 255, 0.22)'
          : 'rgba(130, 185, 224, 0.14)'
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4)
        ctx.strokeStyle = 'rgba(232, 248, 255, 0.19)'
        ctx.lineWidth = 2
        ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4)
      }
    }
    ctx.fillStyle = 'rgba(0, 224, 255, 0.72)'
    for (let x = -size; x <= size; x += cell) {
      for (let y = -size; y <= size; y += cell) {
        ctx.beginPath()
        ctx.arc(x, y, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
    paintDeckTrim(ctx, size / 2)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function paintDeckTrim(ctx: CanvasRenderingContext2D, radius: number): void {
  ctx.save()
  ctx.translate(radius, radius)
  // Align the cylinder cap's UV axes with the front edge of the rotated octagon.
  ctx.rotate(OCT_ROTATION - Math.PI / 2)
  ctx.fillStyle = '#E6FAFF'
  ctx.font = '900 18px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('CLOUD9', 0, 224)
  for (let side = 0; side < 8; side += 1) {
    ctx.fillStyle = '#64EDFF'
    ctx.fillRect(-79, 216, 31, 3)
    ctx.fillRect(48, 216, 31, 3)
    ctx.rotate(Math.PI / 4)
  }
  ctx.restore()
}
