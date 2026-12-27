import { expect, it } from 'vitest'
import { binomialTail, patterns, type Entry } from '../src/core/patterns'

function entry(at: string, data: Partial<Entry> = {}): Entry {
  return { id: at, at, saved: '2026-01-01', kind: 'note', ...data }
}

it('calculates inclusive binomial tails including endpoints', () => {
  expect(binomialTail(5, 4, 0.5)).toBeCloseTo(6 / 32, 12)
  expect(binomialTail(5, 1, 0.5)).toBeCloseTo(31 / 32, 12)
  expect(binomialTail(10, 0, 0)).toBe(1)
  expect(binomialTail(10000, 10000, 1)).toBe(1)
  expect(binomialTail(10000, 5000, 0.5)).toBeCloseTo(0.50398932, 7)
})

it('requires five entries and corrects even for unreported tests', () => {
  const cards = [0, 0, 2, 3, 4].map((id, i) => entry('2024-01-0' + (i + 1), { kind: 'card', card: { id, reversed: false } }))
  expect(patterns(cards.slice(0, 4))).toEqual([])
  const pair = patterns(cards).find(f => f.kind === 'card')!
  expect(pair.expected).toBeCloseTo(5 / 78)
  expect(pair.tail).toBeLessThan(0.05)
  expect(pair.strength).toBe('just a count')
  const all = patterns(cards.map(e => ({ ...e, card: { id: 0, reversed: true } }))).find(f => f.kind === 'card')!
  expect(all.strength).toBe('worth a look')
  expect(all.adjusted).toBeCloseTo((78 + 7 + 366) / 78 ** 5, 12)
})

it('uses occurrence times and counts repeated words and symbols once per entry', () => {
  const dreams = ['2024-03-25T07:00Z', '2024-04-23T23:49Z', '2024-05-23T13:53Z', '2024-06-22T01:08Z', '2024-07-21T10:17Z']
    .map(at => entry(at, { kind: 'dream', symbols: ['key', 'key'], feelings: ['calm'], text: 'River, river' }))
  const numbers = dreams.map(d => entry(new Date(Date.parse(d.at) + 86400000).toISOString(), { kind: 'number', number: '0110' }))
  const results = patterns([...numbers, ...dreams])
  for (const kind of ['symbol', 'feeling', 'word', 'number', 'fullMoon', 'pair']) {
    expect(results.find(f => f.kind === kind)?.count).toBe(5)
  }
  expect(results.find(f => f.kind === 'number')?.label).toBe('0110')
  expect(results.every(f => f.adjusted >= f.tail && f.baseline.length > 0)).toBe(true)
})

it('uses the recorded date for weekdays and anniversaries across years', () => {
  const results = patterns(['2023-01-01', '2024-01-01', '2024-01-08', '2024-01-15', '2024-01-22']
    .map(d => entry(d + 'T00:05:00+06:00')))
  expect(results.find(f => f.kind === 'weekday')).toMatchObject({ count: 4, label: 'note on Monday' })
  expect(results.find(f => f.kind === 'anniversary')?.count).toBe(2)
})

it('links specific symbols to numbers on the same or next day without double counting', () => {
  const entries = [1, 2, 3, 4, 5].flatMap(d => [
    entry('2024-01-0' + d + 'T06:00Z', { kind: 'dream', symbols: ['bird'] }),
    entry('2024-01-0' + (d + 1) + 'T08:00Z', { kind: 'number', number: '123' })
  ])
  const pair = patterns(entries).find(f => f.kind === 'pair' && f.label.startsWith('number 123'))
  expect(pair).toMatchObject({ count: 5, entries: 5, expected: 5, tail: 1 })
})

it('never calls two things inside the same dream, or two habits of opening the app, a coincidence', () => {
  const list = Array.from({ length: 40 }, (_, i) => {
    const at = new Date(Date.UTC(2026, 0, 1 + i * 3, 6)).toISOString()
    return [
      entry(at, { kind: 'dream', symbols: i % 5 ? ['house'] : ['river', 'mother'], feelings: i % 5 ? ['wonder'] : ['calm'] }),
      entry(at, { kind: 'card', card: { id: (i * 7) % 78, reversed: false } })
    ]
  }).flat()
  expect(patterns(list).filter(f => f.kind === 'pair')).toEqual([])
})

it('finds a number that really follows one kind of dream, and stays quiet when it follows all of them', () => {
  const make = (when: (i: number) => boolean) => patterns(Array.from({ length: 60 }, (_, i) => {
    const at = (n: number) => new Date(Date.UTC(2026, 0, 1 + i * 4 + n, 6)).toISOString()
    return [entry(at(0), { kind: 'dream', symbols: [i % 6 ? 'house' : 'water'] }), ...(when(i) ? [entry(at(1), { kind: 'number', number: '1111' })] : [])]
  }).flat()).find(f => f.kind === 'pair' && f.label === 'number 1111 on the same day as symbol water or the next day')
  expect(make(i => i % 6 === 0)).toMatchObject({ count: 10, entries: 10, strength: 'worth a look' })
  expect(make(() => true)).toMatchObject({ count: 10, entries: 60, strength: 'just a count' })
})
