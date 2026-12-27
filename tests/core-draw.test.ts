import { expect, it } from 'vitest'
import { dailyCard, spread, cryptoRng } from '../src/core/draw'

it('is repeatable and spreads both orientations evenly over dates', () => {
  const counts = Array<number>(156).fill(0)
  for (let i = 0; i < 31200; i++) {
    const date = new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10)
    const { id, reversed } = dailyCard('sample', date)
    counts[id + (reversed ? 78 : 0)]++
  }
  expect(counts.reduce((sum, n) => sum + (n - 200) ** 2 / 200, 0)).toBeLessThan(240)
  expect(dailyCard('sample', '2024-01-01')).toEqual(dailyCard('sample', '2024-01-01'))
  expect(dailyCard('sample', '2024-01-01')).not.toEqual(dailyCard('other', '2024-01-01'))
})

it('draws without replacement even with a constant random source', () => {
  expect(new Set(spread(78, () => 0).map(c => c.id)).size).toBe(78)
  expect(spread(0, cryptoRng)).toEqual([])
  expect(() => spread(79, cryptoRng)).toThrow(RangeError)
  expect(cryptoRng()).toBeGreaterThanOrEqual(0)
  expect(cryptoRng()).toBeLessThan(1)
})
