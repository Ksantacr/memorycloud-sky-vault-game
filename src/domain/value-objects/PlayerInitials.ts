const DEFAULT_INITIALS = 'C9X'
const MAX_INITIALS_LENGTH = 3

export class PlayerInitials {
  private readonly _value: string

  private constructor(value: string) {
    this._value = value
  }

  static from(raw: string): PlayerInitials {
    const cleaned = raw
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, MAX_INITIALS_LENGTH)
    if (cleaned.length === 0) {
      return new PlayerInitials(DEFAULT_INITIALS)
    }
    return new PlayerInitials(cleaned)
  }

  get value(): string {
    return this._value
  }
}
