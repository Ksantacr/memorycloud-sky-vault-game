import { Crate, type CrateVelocity } from '../entities/Crate.js'
import type { CrateViewDto } from '../types'
import type { CratePosition } from '../value-objects/CratePosition'

const PICKS_PER_WAVE = 3

export interface PickResult {
  readonly crates: WaveCrates
  readonly pickedCrate: Crate
}

export class WaveCrates {
  private readonly _items: readonly Crate[]

  private constructor(items: readonly Crate[]) {
    this._items = items
  }

  static from(items: readonly Crate[]): WaveCrates {
    return new WaveCrates([...items])
  }

  static empty(): WaveCrates {
    return new WaveCrates([])
  }

  items(): readonly Crate[] {
    return this._items
  }

  findById(id: string): Crate | undefined {
    return this._items.find((crate) => crate.id === id)
  }

  pick(crateId: string): PickResult {
    if (this.hasPickedThree()) {
      throw new Error('Cannot pick more than three crates in a single wave.')
    }
    const target = this.findById(crateId)
    if (!target) {
      throw new Error(`Crate not found: ${crateId}`)
    }
    if (target.isPicked) {
      throw new Error(`Crate already picked: ${crateId}`)
    }
    const opened = target.open()
    const updated = this._items.map((crate) => (crate.id === crateId ? opened : crate))
    return {
      crates: new WaveCrates(updated),
      pickedCrate: opened,
    }
  }

  pickedCount(): number {
    return this._items.filter((crate) => crate.isPicked).length
  }

  picksRequired(): number {
    return PICKS_PER_WAVE
  }

  hasPickedThree(): boolean {
    return this.pickedCount() >= PICKS_PER_WAVE
  }

  pickedBugCount(): number {
    return this._items.filter(
      (crate) => crate.isPicked && crate.content.kind === 'bug',
    ).length
  }

  replacePositions(
    positions: ReadonlyMap<string, CratePosition>,
    velocities?: ReadonlyMap<string, CrateVelocity>,
  ): WaveCrates {
    const updated = this._items.map((crate) => moveCrateFromMaps(crate, positions, velocities))
    return new WaveCrates(updated)
  }

  revealAll(visible: boolean): WaveCrates {
    const updated = this._items.map((crate) => crate.setVisible(visible))
    return new WaveCrates(updated)
  }

  zeroVelocities(): WaveCrates {
    const zero: CrateVelocity = { x: 0, z: 0 }
    const updated = this._items.map((crate) => crate.moveTo(crate.position, zero))
    return new WaveCrates(updated)
  }

  toDtos(): readonly CrateViewDto[] {
    return this._items.map((crate) => crate.toDto())
  }
}

function moveCrateFromMaps(
  crate: Crate,
  positions: ReadonlyMap<string, CratePosition>,
  velocities?: ReadonlyMap<string, CrateVelocity>,
): Crate {
  const nextPosition = positions.get(crate.id)
  if (!nextPosition) {
    return crate
  }
  const nextVelocity = velocities?.get(crate.id) ?? { x: 0, z: 0 }
  return crate.moveTo(nextPosition, nextVelocity)
}
