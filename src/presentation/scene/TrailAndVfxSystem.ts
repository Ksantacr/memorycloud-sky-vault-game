import * as THREE from 'three'
import type { CrateKind, CrateViewDto, DriftTempo, GamePhaseName } from '../../domain/types'

const MAX_TRAILS = 8
const TRAIL_SAMPLES = 18
const TRAIL_Y = 0.055
const TRAIL_BASE_HALF_WIDTH = 0.26
const PARTICLE_POOL_SIZE = 220
const CONFETTI_COUNT = 140

const TRAIL_VERTEX_SHADER = `
  attribute float aAlpha;
  varying float vAlpha;
  varying vec2 vUv;

  void main() {
    vAlpha = aAlpha;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const TRAIL_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uColor;
  uniform float uIntensity;

  varying float vAlpha;
  varying vec2 vUv;

  void main() {
    float edge = 1.0 - abs(vUv.y * 2.0 - 1.0);
    float core = pow(clamp(edge, 0.0, 1.0), 1.6);
    float alpha = vAlpha * core * uIntensity;
    gl_FragColor = vec4(uColor * (1.25 + core * 0.55), alpha);
  }
`

interface TrailSlot {
  crateId: string | null
  readonly mesh: THREE.Mesh
  readonly geometry: THREE.BufferGeometry
  readonly material: THREE.ShaderMaterial
  readonly positions: Float32Array
  readonly alphas: Float32Array
  readonly historyX: Float32Array
  readonly historyZ: Float32Array
  count: number
  sampleTimer: number
  fade: number
}

interface BurstParticle {
  active: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  vrx: number
  vry: number
  age: number
  life: number
  scale: number
  gravity: number
  readonly color: THREE.Color
}

interface ConfettiPiece {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  rz: number
  spinX: number
  spinY: number
  swayPhase: number
  readonly color: THREE.Color
}

const KIND_COLORS: Readonly<Record<CrateKind, string>> = {
  collectible: '#40F0FF',
  coin: '#FFD24C',
  life: '#FF477E',
  time: '#33F5E6',
  bug: '#FF1A66',
}

const CONFETTI_PALETTE: readonly string[] = [
  '#FFD24C',
  '#00C2FF',
  '#F0FAFF',
  '#52F7FF',
  '#38E89A',
]

export class TrailAndVfxSystem {
  readonly root = new THREE.Group()

  private readonly trails: TrailSlot[] = []
  private readonly particles: BurstParticle[] = []
  private readonly particleMesh: THREE.InstancedMesh
  private readonly particleGeo: THREE.OctahedronGeometry
  private readonly particleMat: THREE.MeshBasicMaterial

  private readonly confetti: ConfettiPiece[] = []
  private readonly confettiMesh: THREE.InstancedMesh
  private readonly confettiGeo: THREE.PlaneGeometry
  private readonly confettiMat: THREE.MeshBasicMaterial

  private readonly dummy = new THREE.Object3D()
  private readonly tempColor = new THREE.Color()
  private readonly slowTrailColor = new THREE.Color('#00C8FF')
  private readonly fastTrailColor = new THREE.Color('#5EF8FF')

  private victoryActive = false
  private confettiAlpha = 0

  constructor() {
    this.root.name = 'trail-and-vfx-system'

    for (let i = 0; i < MAX_TRAILS; i += 1) {
      const slot = this.createTrailSlot()
      this.trails.push(slot)
      this.root.add(slot.mesh)
    }

    this.particleGeo = new THREE.OctahedronGeometry(0.085, 0)
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    })
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, PARTICLE_POOL_SIZE)
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.particleMesh.frustumCulled = false
    this.root.add(this.particleMesh)

    for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vrx: 0,
        vry: 0,
        age: 0,
        life: 1,
        scale: 0,
        gravity: 9.8,
        color: new THREE.Color('#ffffff'),
      })
      this.dummy.position.set(0, -100, 0)
      this.dummy.scale.setScalar(0)
      this.dummy.updateMatrix()
      this.particleMesh.setMatrixAt(i, this.dummy.matrix)
      this.particleMesh.setColorAt(i, this.tempColor.set('#ffffff'))
    }
    this.particleMesh.instanceMatrix.needsUpdate = true
    if (this.particleMesh.instanceColor !== null) {
      this.particleMesh.instanceColor.needsUpdate = true
    }

    this.confettiGeo = new THREE.PlaneGeometry(0.16, 0.09)
    this.confettiMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    })
    this.confettiMesh = new THREE.InstancedMesh(this.confettiGeo, this.confettiMat, CONFETTI_COUNT)
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.confettiMesh.frustumCulled = false
    this.confettiMesh.visible = false
    this.root.add(this.confettiMesh)

    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      const piece = this.createConfettiPiece(i)
      this.confetti.push(piece)
      this.confettiMesh.setColorAt(i, piece.color)
      this.dummy.position.set(piece.x, piece.y, piece.z)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix)
    }
    this.confettiMesh.instanceMatrix.needsUpdate = true
    if (this.confettiMesh.instanceColor !== null) {
      this.confettiMesh.instanceColor.needsUpdate = true
    }
  }

  emitRevealBurst(x: number, z: number, kind: CrateKind, accentHex?: string): void {
    const baseHex = kind === 'collectible' && accentHex !== undefined ? accentHex : KIND_COLORS[kind]
    this.spawnBurst(x, 0.92, z, 22, baseHex, '#FFFFFF', 2.8, 4.4, 4.2, 0.72)
  }

  emitBugShatter(x: number, z: number): void {
    this.spawnBurst(x, 0.85, z, 22, '#FF1A66', '#211132', 3.4, 5.2, 9.2, 0.85)
    this.spawnBurst(x, 0.9, z, 12, '#FF5C96', '#FF1A66', 4.2, 4.6, 7.0, 0.65)
  }

  emitXRayPulse(x: number, z: number): void {
    this.spawnBurst(x, 0.45, z, 6, '#3EF8FF', '#B8FFFF', 1.5, 1.4, -0.4, 0.55)
  }

  triggerVictory(active: boolean): void {
    if (active && !this.victoryActive) {
      for (let i = 0; i < this.confetti.length; i += 1) {
        const piece = this.confetti[i]
        piece.y = 4.6 + (i % 20) * 0.42
      }
    }
    this.victoryActive = active
  }

  reset(): void {
    this.victoryActive = false
    this.confettiAlpha = 0
    this.confettiMesh.visible = false
    this.confettiMat.opacity = 0

    for (const slot of this.trails) {
      slot.crateId = null
      slot.count = 0
      slot.fade = 0
      slot.mesh.visible = false
    }

    for (let i = 0; i < this.particles.length; i += 1) {
      this.particles[i].active = false
      this.dummy.position.set(0, -100, 0)
      this.dummy.scale.setScalar(0)
      this.dummy.updateMatrix()
      this.particleMesh.setMatrixAt(i, this.dummy.matrix)
    }
    this.particleMesh.instanceMatrix.needsUpdate = true
  }

  update(
    dtSec: number,
    crates: readonly CrateViewDto[],
    phase: GamePhaseName,
    driftTempo: DriftTempo,
  ): void {
    const safeDt = Math.min(Math.max(dtSec, 0), 0.05)
    this.updateTrails(safeDt, crates, phase, driftTempo)
    this.updateParticles(safeDt)
    this.updateConfetti(safeDt)
  }

  dispose(): void {
    for (const slot of this.trails) {
      slot.geometry.dispose()
      slot.material.dispose()
    }
    this.trails.length = 0
    this.particleGeo.dispose()
    this.particleMat.dispose()
    this.confettiGeo.dispose()
    this.confettiMat.dispose()
  }

  private createTrailSlot(): TrailSlot {
    const vertexCount = TRAIL_SAMPLES * 2
    const positions = new Float32Array(vertexCount * 3)
    const uvs = new Float32Array(vertexCount * 2)
    const alphas = new Float32Array(vertexCount)
    const indices: number[] = []

    for (let i = 0; i < TRAIL_SAMPLES; i += 1) {
      const u = i / (TRAIL_SAMPLES - 1)
      uvs[i * 4] = u
      uvs[i * 4 + 1] = 0
      uvs[i * 4 + 2] = u
      uvs[i * 4 + 3] = 1
      if (i < TRAIL_SAMPLES - 1) {
        const a = i * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1))
    geometry.setIndex(indices)

    const material = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERTEX_SHADER,
      fragmentShader: TRAIL_FRAGMENT_SHADER,
      uniforms: {
        uColor: { value: new THREE.Color('#00C8FF') },
        uIntensity: { value: 0.45 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.visible = false
    mesh.frustumCulled = false

    return {
      crateId: null,
      mesh,
      geometry,
      material,
      positions,
      alphas,
      historyX: new Float32Array(TRAIL_SAMPLES),
      historyZ: new Float32Array(TRAIL_SAMPLES),
      count: 0,
      sampleTimer: 0,
      fade: 0,
    }
  }

  private updateTrails(
    dtSec: number,
    crates: readonly CrateViewDto[],
    phase: GamePhaseName,
    driftTempo: DriftTempo,
  ): void {
    const drifting = phase === 'drift'
    const activeIds = new Set<string>()
    for (const crate of crates) {
      activeIds.add(crate.id)
    }

    for (const slot of this.trails) {
      if (slot.crateId !== null && !activeIds.has(slot.crateId)) {
        slot.crateId = null
        slot.count = 0
        slot.fade = 0
        slot.mesh.visible = false
      }
    }

    for (const crate of crates) {
      const slot = this.findOrClaimTrail(crate.id)
      if (slot === null) {
        continue
      }

      if (!drifting) {
        slot.fade = Math.max(0, slot.fade - dtSec * 3.8)
        if (slot.fade <= 0.01) {
          slot.count = 0
          slot.mesh.visible = false
          continue
        }
        slot.material.uniforms.uIntensity.value = slot.fade * 0.55
        continue
      }

      slot.fade = Math.min(1, slot.fade + dtSec * 5.0)
      slot.sampleTimer += dtSec
      const sampleInterval = driftTempo === 'fast' ? 0.018 : 0.028
      if (slot.count === 0) {
        this.pushSample(slot, crate.position.x, crate.position.z)
        slot.sampleTimer = 0
      } else if (slot.sampleTimer >= sampleInterval) {
        slot.sampleTimer = 0
        this.pushSample(slot, crate.position.x, crate.position.z)
      } else {
        slot.historyX[0] = crate.position.x
        slot.historyZ[0] = crate.position.z
      }

      const targetIntensity = (driftTempo === 'fast' ? 0.85 : 0.42) * slot.fade
      slot.material.uniforms.uColor.value.copy(
        driftTempo === 'fast' ? this.fastTrailColor : this.slowTrailColor,
      )
      slot.material.uniforms.uIntensity.value = targetIntensity
      this.writeRibbonGeometry(slot, driftTempo === 'fast' ? 1.18 : 0.88)
      slot.mesh.visible = slot.count >= 2
    }
  }

  private findOrClaimTrail(crateId: string): TrailSlot | null {
    for (const slot of this.trails) {
      if (slot.crateId === crateId) {
        return slot
      }
    }
    for (const slot of this.trails) {
      if (slot.crateId === null) {
        slot.crateId = crateId
        slot.count = 0
        slot.sampleTimer = 0
        return slot
      }
    }
    return null
  }

  private pushSample(slot: TrailSlot, x: number, z: number): void {
    const upper = Math.min(slot.count, TRAIL_SAMPLES - 1)
    for (let i = upper; i > 0; i -= 1) {
      slot.historyX[i] = slot.historyX[i - 1]
      slot.historyZ[i] = slot.historyZ[i - 1]
    }
    slot.historyX[0] = x
    slot.historyZ[0] = z
    slot.count = Math.min(TRAIL_SAMPLES, slot.count + 1)
  }

  private writeRibbonGeometry(slot: TrailSlot, widthScale: number): void {
    const count = Math.max(slot.count, 2)
    for (let i = 0; i < TRAIL_SAMPLES; i += 1) {
      const idx = Math.min(i, slot.count - 1)
      const prevIdx = Math.max(0, idx - 1)
      const nextIdx = Math.min(slot.count - 1, idx + 1)
      let tx = slot.historyX[prevIdx] - slot.historyX[nextIdx]
      let tz = slot.historyZ[prevIdx] - slot.historyZ[nextIdx]
      const len = Math.hypot(tx, tz)
      if (len < 1e-4) {
        tx = 1
        tz = 0
      } else {
        tx /= len
        tz /= len
      }
      const nx = -tz
      const nz = tx
      const taper = 1 - i / (count - 1)
      const halfWidth = TRAIL_BASE_HALF_WIDTH * widthScale * Math.max(0, taper)
      const cx = slot.historyX[idx]
      const cz = slot.historyZ[idx]

      const vOffset = i * 6
      slot.positions[vOffset] = cx + nx * halfWidth
      slot.positions[vOffset + 1] = TRAIL_Y
      slot.positions[vOffset + 2] = cz + nz * halfWidth
      slot.positions[vOffset + 3] = cx - nx * halfWidth
      slot.positions[vOffset + 4] = TRAIL_Y
      slot.positions[vOffset + 5] = cz - nz * halfWidth

      const alpha = i < slot.count ? taper * taper : 0
      slot.alphas[i * 2] = alpha
      slot.alphas[i * 2 + 1] = alpha
    }

    ;(slot.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(slot.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    amount: number,
    primaryHex: string,
    secondaryHex: string,
    radialSpeed: number,
    upSpeed: number,
    gravity: number,
    lifeBase: number,
  ): void {
    let spawned = 0
    for (let i = 0; i < this.particles.length && spawned < amount; i += 1) {
      const p = this.particles[i]
      if (p.active) {
        continue
      }
      const angle = Math.random() * Math.PI * 2
      const speed = radialSpeed * (0.45 + Math.random() * 0.75)
      p.active = true
      p.x = x + (Math.random() - 0.5) * 0.28
      p.y = y + (Math.random() - 0.5) * 0.22
      p.z = z + (Math.random() - 0.5) * 0.28
      p.vx = Math.cos(angle) * speed
      p.vy = upSpeed * (0.45 + Math.random() * 0.7)
      p.vz = Math.sin(angle) * speed
      p.rx = Math.random() * Math.PI
      p.ry = Math.random() * Math.PI
      p.vrx = (Math.random() - 0.5) * 12
      p.vry = (Math.random() - 0.5) * 12
      p.age = 0
      p.life = lifeBase * (0.65 + Math.random() * 0.65)
      p.scale = 0.65 + Math.random() * 0.9
      p.gravity = gravity
      p.color.set(spawned % 3 === 0 ? secondaryHex : primaryHex)
      this.particleMesh.setColorAt(i, p.color)
      spawned += 1
    }
    if (this.particleMesh.instanceColor !== null && spawned > 0) {
      this.particleMesh.instanceColor.needsUpdate = true
    }
  }

  private updateParticles(dtSec: number): void {
    let dirty = false
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i]
      if (!p.active) {
        continue
      }
      dirty = true
      p.age += dtSec
      if (p.age >= p.life) {
        p.active = false
        this.dummy.position.set(0, -100, 0)
        this.dummy.scale.setScalar(0)
        this.dummy.updateMatrix()
        this.particleMesh.setMatrixAt(i, this.dummy.matrix)
        continue
      }
      p.vy -= p.gravity * dtSec
      p.x += p.vx * dtSec
      p.y += p.vy * dtSec
      p.z += p.vz * dtSec
      p.rx += p.vrx * dtSec
      p.ry += p.vry * dtSec

      const norm = p.age / p.life
      const scale = p.scale * (1 - norm * norm)
      this.dummy.position.set(p.x, p.y, p.z)
      this.dummy.rotation.set(p.rx, p.ry, 0)
      this.dummy.scale.setScalar(scale)
      this.dummy.updateMatrix()
      this.particleMesh.setMatrixAt(i, this.dummy.matrix)
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true
    }
  }

  private createConfettiPiece(seed: number): ConfettiPiece {
    const color = new THREE.Color(CONFETTI_PALETTE[seed % CONFETTI_PALETTE.length])
    return {
      x: ((seed * 1.73) % 1 - 0.5) * 11.5,
      y: 4.8 + (seed % 14) * 0.55,
      z: ((seed * 2.41) % 1 - 0.5) * 8.5,
      vx: (((seed * 3.17) % 1) - 0.5) * 0.55,
      vy: -(1.25 + ((seed * 5.03) % 1) * 1.15),
      vz: (((seed * 4.31) % 1) - 0.5) * 0.45,
      rx: seed * 0.7,
      ry: seed * 1.1,
      rz: seed * 0.4,
      spinX: 2.2 + (seed % 5) * 0.55,
      spinY: 1.8 + (seed % 4) * 0.65,
      swayPhase: seed * 0.9,
      color,
    }
  }

  private updateConfetti(dtSec: number): void {
    const goalAlpha = this.victoryActive ? 0.95 : 0
    this.confettiAlpha += (goalAlpha - this.confettiAlpha) * (1 - Math.exp(-5 * dtSec))
    this.confettiMesh.visible = this.confettiAlpha > 0.02
    if (!this.confettiMesh.visible) {
      return
    }
    this.confettiMat.opacity = this.confettiAlpha

    for (let i = 0; i < this.confetti.length; i += 1) {
      const c = this.confetti[i]
      c.swayPhase += dtSec * 2.4
      c.x += (c.vx + Math.sin(c.swayPhase) * 0.65) * dtSec
      c.y += c.vy * dtSec
      c.z += c.vz * dtSec
      c.rx += c.spinX * dtSec
      c.ry += c.spinY * dtSec
      if (c.y < -1.5) {
        c.y = 7.4
      }
      this.dummy.position.set(c.x, c.y, c.z)
      this.dummy.rotation.set(c.rx, c.ry, c.rz)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix)
    }
    this.confettiMesh.instanceMatrix.needsUpdate = true
  }
}
