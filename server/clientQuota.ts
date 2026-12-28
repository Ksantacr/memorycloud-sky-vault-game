export function clientQuota() {
  const counts = new Map<string, number>()
  let resetAt = 0
  return (client: string) => {
    const now = Date.now()
    if (now >= resetAt) {
      resetAt = now + 60_000
      counts.clear()
    }
    const count = counts.get(client) ?? 0
    if (count >= 120 || (count === 0 && counts.size >= 4096)) return false
    counts.set(client, count + 1)
    return true
  }
}
