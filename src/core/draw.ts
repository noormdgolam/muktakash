import type { Card } from './types'
export type { Card } from './types'

export function dailyCard(seed: string, isoDay: string): Card {
  // FNV-1a followed by a final avalanche to mix neighboring dates.
  let h = 2166136261
  const key = seed + '\0' + isoDay
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  const slot = ((h ^ (h >>> 16)) >>> 0) % 156
  return { id: slot % 78, reversed: slot >= 78 }
}

export function cryptoRng(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
}

export function spread(count: number, rng: () => number): Card[] {
  if (!Number.isInteger(count) || count < 0 || count > 78) throw new RangeError('Choose 0 to 78 cards')
  const deck = Array.from({ length: 78 }, (_, i) => i)
  return Array.from({ length: count }, () => {
    const index = Math.floor(rng() * deck.length)
    const id = deck[index]
    deck[index] = deck.pop()!
    return { id, reversed: rng() < 0.5 }
  })
}
