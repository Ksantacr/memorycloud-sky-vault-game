import * as THREE from 'three'

export interface CratePointerOptions {
  readonly domElement: HTMLCanvasElement
  readonly camera: THREE.PerspectiveCamera
  readonly getHitMeshes: () => THREE.Mesh[]
  readonly isPickEnabled: () => boolean
  readonly onHoverChange: (crateId: string | null) => void
  readonly onPickCrate: (crateId: string) => void
}

export class CratePointerController {
  private readonly domElement: HTMLCanvasElement
  private readonly camera: THREE.PerspectiveCamera
  private readonly getHitMeshes: () => THREE.Mesh[]
  private readonly isPickEnabled: () => boolean
  private readonly onHoverChange: (crateId: string | null) => void
  private readonly onPickCrate: (crateId: string) => void

  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()
  private hoveredCrateId: string | null = null
  private activePointerId: number | null = null
  private downCrateId: string | null = null

  constructor(options: CratePointerOptions) {
    this.domElement = options.domElement
    this.camera = options.camera
    this.getHitMeshes = options.getHitMeshes
    this.isPickEnabled = options.isPickEnabled
    this.onHoverChange = options.onHoverChange
    this.onPickCrate = options.onPickCrate

    this.domElement.addEventListener('pointermove', this.handlePointerMove)
    this.domElement.addEventListener('pointerdown', this.handlePointerDown)
    this.domElement.addEventListener('pointerup', this.handlePointerUp)
    this.domElement.addEventListener('pointercancel', this.handlePointerCancel)
    this.domElement.addEventListener('pointerleave', this.handlePointerLeave)
  }

  clearHover(): void {
    this.setHovered(null)
  }

  dispose(): void {
    this.domElement.removeEventListener('pointermove', this.handlePointerMove)
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown)
    this.domElement.removeEventListener('pointerup', this.handlePointerUp)
    this.domElement.removeEventListener('pointercancel', this.handlePointerCancel)
    this.domElement.removeEventListener('pointerleave', this.handlePointerLeave)
    this.domElement.style.cursor = 'default'
    this.hoveredCrateId = null
    this.activePointerId = null
    this.downCrateId = null
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.isPickEnabled()) {
      this.setHovered(null)
      return
    }
    this.setHovered(this.pickCrateIdAt(event.clientX, event.clientY))
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') {
      return
    }
    if (!this.isPickEnabled()) {
      return
    }
    this.activePointerId = event.pointerId
    this.downCrateId = this.pickCrateIdAt(event.clientX, event.clientY)
    this.setHovered(this.downCrateId)
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) {
      return
    }
    const startCrate = this.downCrateId
    this.activePointerId = null
    this.downCrateId = null

    if (!this.isPickEnabled()) {
      this.setHovered(null)
      return
    }
    const endCrate = this.pickCrateIdAt(event.clientX, event.clientY)
    if (endCrate !== null && (startCrate === null || startCrate === endCrate)) {
      this.onPickCrate(endCrate)
    }
  }

  private readonly handlePointerCancel = (): void => {
    this.activePointerId = null
    this.downCrateId = null
  }

  private readonly handlePointerLeave = (): void => {
    this.setHovered(null)
  }

  private pickCrateIdAt(clientX: number, clientY: number): string | null {
    const rect = this.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) {
      return null
    }
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)

    const meshes = this.getHitMeshes()
    if (meshes.length === 0) {
      return null
    }
    const hits = this.raycaster.intersectObjects(meshes, false)
    if (hits.length === 0) {
      return null
    }
    const crateId = hits[0].object.userData.crateId
    return typeof crateId === 'string' ? crateId : null
  }

  private setHovered(crateId: string | null): void {
    if (this.hoveredCrateId === crateId) {
      return
    }
    this.hoveredCrateId = crateId
    this.domElement.style.cursor = crateId !== null ? 'pointer' : 'default'
    this.onHoverChange(crateId)
  }
}
