export const COINS_PER_CHARGE = 3
export const MAX_SCAN_CHARGES = 2

export interface AddCoinResult {
  readonly charge: ScanCharge
  readonly unlockedCharge: boolean
}

export class ScanCharge {
  private readonly _charges: number
  private readonly _coinProgress: number

  private constructor(charges: number, coinProgress: number) {
    const clampedCharges = Math.max(0, Math.min(MAX_SCAN_CHARGES, Math.floor(charges)))
    const clampedProgress =
      clampedCharges >= MAX_SCAN_CHARGES
        ? 0
        : Math.max(0, Math.min(COINS_PER_CHARGE - 1, Math.floor(coinProgress)))
    this._charges = clampedCharges
    this._coinProgress = clampedProgress
  }

  static initial(): ScanCharge {
    return new ScanCharge(0, 0)
  }

  addCoin(): AddCoinResult {
    if (this._charges >= MAX_SCAN_CHARGES) {
      return { charge: this, unlockedCharge: false }
    }
    const nextProgress = this._coinProgress + 1
    if (nextProgress >= COINS_PER_CHARGE) {
      return {
        charge: new ScanCharge(this._charges + 1, 0),
        unlockedCharge: true,
      }
    }
    return {
      charge: new ScanCharge(this._charges, nextProgress),
      unlockedCharge: false,
    }
  }

  consume(): ScanCharge {
    if (!this.isReady()) {
      return this
    }
    return new ScanCharge(this._charges - 1, this._coinProgress)
  }

  isReady(): boolean {
    return this._charges > 0
  }

  get charges(): number {
    return this._charges
  }

  get coinProgress(): number {
    return this._coinProgress
  }

  get maxCharges(): number {
    return MAX_SCAN_CHARGES
  }

  get coinsPerCharge(): number {
    return COINS_PER_CHARGE
  }
}
