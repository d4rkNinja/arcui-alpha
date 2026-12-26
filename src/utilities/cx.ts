export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ')

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export const money = (value: number, currency = 'USD', digits = 0) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)

export const compact = (value: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

/** Deterministic pseudo-random series for demo data: same seed, same numbers. */
export function seeded(seed: number) {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
