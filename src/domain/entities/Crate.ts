import type { CrateContent, CrateViewDto } from '../types'
import { CratePosition } from '../value-objects/CratePosition.js'

export interface CrateVelocity {
  readonly x: number
  readonly z: number
}

const ZERO_VELOCITY: CrateVelocity = { x: 0, z: 0 }

export interface CrateProps {
  readonly id: string
  readonly content: CrateContent
  readonly position: CratePosition
  readonly velocity?: CrateVelocity
  readonly isOpen?: boolean
  readonly isPicked?: boolean
  readonly contentsVisible?: boolean
}

export class Crate {
  private readonly _id: string
  private readonly _content: CrateContent
  private readonly _position: CratePosition
  private readonly _velocity: CrateVelocity
  private readonly _isOpen: boolean
  private readonly _isPicked: boolean
  private readonly _contentsVisible: boolean

  private constructor(props: CrateProps) {
    this._id = props.id
    this._content = props.content
    this._position = props.position
    this._velocity = props.velocity ?? ZERO_VELOCITY
    this._isOpen = props.isOpen ?? false
    this._isPicked = props.isPicked ?? false
    this._contentsVisible = props.contentsVisible ?? false
  }

  static create(props: CrateProps): Crate {
    return new Crate(props)
  }

  open(): Crate {
    if (this._isPicked) {
      return this
    }
    return new Crate({
      id: this._id,
      content: this._content,
      position: this._position,
      velocity: ZERO_VELOCITY,
      isOpen: true,
      isPicked: true,
      contentsVisible: true,
    })
  }

  setVisible(visible: boolean): Crate {
    if (this._isPicked) {
      return this
    }
    if (this._contentsVisible === visible) {
      return this
    }
    return new Crate({
      id: this._id,
      content: this._content,
      position: this._position,
      velocity: this._velocity,
      isOpen: this._isOpen,
      isPicked: this._isPicked,
      contentsVisible: visible,
    })
  }

  moveTo(position: CratePosition, velocity: CrateVelocity = ZERO_VELOCITY): Crate {
    return new Crate({
      id: this._id,
      content: this._content,
      position,
      velocity,
      isOpen: this._isOpen,
      isPicked: this._isPicked,
      contentsVisible: this._contentsVisible,
    })
  }

  toDto(): CrateViewDto {
    return {
      id: this._id,
      content: this._content,
      position: this._position.toPlain(),
      velocity: { x: this._velocity.x, z: this._velocity.z },
      isOpen: this._isOpen,
      isPicked: this._isPicked,
      contentsVisible: this._contentsVisible,
    }
  }

  get id(): string {
    return this._id
  }

  get content(): CrateContent {
    return this._content
  }

  get position(): CratePosition {
    return this._position
  }

  get velocity(): CrateVelocity {
    return this._velocity
  }

  get isOpen(): boolean {
    return this._isOpen
  }

  get isPicked(): boolean {
    return this._isPicked
  }

  get contentsVisible(): boolean {
    return this._contentsVisible
  }
}
