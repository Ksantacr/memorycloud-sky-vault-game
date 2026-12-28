import { ALL_TOOL_IDS } from '../catalog/JetBrainsCatalog.js'
import type { JetBrainsToolId } from '../types'

const TOTAL_TOOLS = ALL_TOOL_IDS.length

export class CollectibleVault {
  private readonly _rescued: readonly JetBrainsToolId[]
  private readonly _rescuedSet: ReadonlySet<JetBrainsToolId>

  private constructor(rescued: readonly JetBrainsToolId[]) {
    this._rescued = rescued
    this._rescuedSet = new Set(rescued)
  }

  static empty(): CollectibleVault {
    return new CollectibleVault([])
  }

  rescue(id: JetBrainsToolId): CollectibleVault {
    if (this._rescuedSet.has(id)) {
      return this
    }
    return new CollectibleVault([...this._rescued, id])
  }

  has(id: JetBrainsToolId): boolean {
    return this._rescuedSet.has(id)
  }

  unrescuedIds(): readonly JetBrainsToolId[] {
    return ALL_TOOL_IDS.filter((id) => !this._rescuedSet.has(id))
  }

  rescuedIds(): readonly JetBrainsToolId[] {
    return this._rescued
  }

  rescuedCount(): number {
    return this._rescued.length
  }

  totalCount(): number {
    return TOTAL_TOOLS
  }

  completionPercent(): number {
    return Math.round((this._rescued.length / TOTAL_TOOLS) * 100)
  }

  isComplete(): boolean {
    return this._rescued.length === TOTAL_TOOLS
  }
}
