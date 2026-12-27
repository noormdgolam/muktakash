import type { Entry, Finding } from './types'
import { moonPhase } from './astro'
export type { Entry, Finding } from './types'

const day = 86400000

// P(X >= k). Start at k in log space and sum toward the smaller tail.
// The recurrence avoids factorial overflow and cancellation for rare events.
export function binomialTail(n: number, k: number, p: number): number {
  if (k <= 0) return 1
  if (k > n || p === 0) return 0
  if (p === 1) return 1
  if (k < n * p) return 1 - binomialTail(n, n - k + 1, 1 - p)
  let log = k * Math.log(p) + (n - k) * Math.log1p(-p)
  for (let i = 1; i <= Math.min(k, n - k); i++) log += Math.log((n - i + 1) / i)
  let sum = 1, term = 1
  for (let i = k; i < n; i++) {
    term *= (n - i) / (i + 1) * p / (1 - p)
    sum += term
    if (term < sum * Number.EPSILON) break
  }
  return Math.min(1, Math.exp(log) * sum)
}

function tally(items: readonly string[]) {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
  return counts
}

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
// Everyday words say nothing about a person, so they are never counted.
const stop = new Set(('the and that this with from was were have had has for into there they you but not about when then just what which who how why '
  + 'her his him she our your their them its are been being did does done don didn wasn isn could would should will can may might must some any all '
  + 'one two very really still again also too even only out off over under back down after before while where here now than like because said say '
  + 'went going came come got get see saw seen felt feel feeling know knew think thought made make more much many most other another something '
  + 'someone thing things day today yesterday morning night time dream dreamt dreamed dreaming myself around through every never always').split(' '))

const open = new Set<Finding['kind']>(['symbol','feeling','number','word'])

export function patterns(entries: readonly Entry[]): Finding[] {
  if (entries.length < 5) return []
  const results: Finding[] = []
  let tests = 0
  function test(kind: Finding['kind'], label: string, count: number, n: number, p: number, baseline: string) {
    tests++
    if (count < 2 || n < 5) return
    const tail = binomialTail(n, count, p)
    results.push({ kind, label, count, entries: n, expected: n * p, baseline, tail, adjusted: 1, strength: 'just a count' })
  }

  const cards = entries.flatMap(e => e.card ? [String(e.card.id)] : [])
  const cardCounts = tally(cards)
  if (cards.length >= 5) {
    for (let i = 0; i < 78; i++) {
      test('card', 'Card ' + i, cardCounts.get(String(i)) ?? 0, cards.length, 1 / 78, 'Each of 78 cards is equally likely.')
    }
  }

  // Nobody knows how often a symbol, a feeling, a number or a word "should" come up, and people do not use words evenly.
  // So these stay a plain count and are never called hard to explain by chance.
  // For open vocabularies the comparison is descriptive. Under uniform
  // sampling without replacement within an entry, P(hit) = mean size / vocabulary.
  function repeats(kind: Finding['kind'], rows: string[][]) {
    if (rows.length < 5) return
    const tokens = rows.flatMap(row => [...new Set(row.map(s => s.trim().toLowerCase()).filter(Boolean))])
    const counts = tally(tokens)
    const p = tokens.length / (rows.length * counts.size)
    for (const [label, count] of counts) {
      test(kind, label, count, rows.length, p, 'Equal frequency across the ' + counts.size + ' distinct values in your entries, using the average number per entry.')
    }
  }
  const dreams = entries.filter(e => e.kind === 'dream')
  repeats('symbol', dreams.map(e => e.symbols ?? []))
  repeats('feeling', dreams.map(e => e.feelings ?? []))
  repeats('number', entries.flatMap(e => e.number ? [[e.number]] : []))
  // Only words the person wrote: cards and voice carry titles made by the app.
  repeats('word', entries.filter(e => e.kind !== 'card' && e.kind !== 'voice' && !e.id.startsWith('line-')).map(e => ((e.title ?? '') + ' ' + (e.text ?? '')).toLowerCase()
    .match(/\p{L}{4,}/gu)?.filter(w => !stop.has(w)) ?? []))

  if (dreams.length >= 5) {
    const full = dreams.filter(e => moonPhase(new Date(e.at)).name === 'Full Moon')
    test('fullMoon', 'Dreams within 12 hours of a full moon', full.length, dreams.length, 1 / 29.53059,
      'One day per average lunar month, with dream times spread evenly.')
  }

  // Use the civil date as recorded, including for timestamps with an offset.
  const dates = entries.map(e => e.at.slice(0, 10))
  const days = dates.map(d => Date.parse(d) / day)
  const last = days.reduce((a, b) => Math.max(a, b))
  const byKind = new Map<string, number[]>()
  const features = new Map<string, number[]>()
  function record(groups: Map<string, number[]>, label: string, date: number) {
    const group = groups.get(label) ?? []
    group.push(date)
    groups.set(label, group)
  }
  entries.forEach((e, i) => {
    record(byKind, e.kind, days[i])
    const labels = [
      ...(e.card ? ['card ' + e.card.id] : []),
      ...(e.number ? ['number ' + e.number] : []),
      ...(e.symbols ?? []).map(s => 'symbol ' + s.trim().toLowerCase()),
      ...(e.feelings ?? []).map(s => 'feeling ' + s.trim().toLowerCase())
    ]
    for (const label of new Set(labels)) record(features, label, days[i])
  })

  for (const [kind, group] of byKind) {
    if (group.length >= 5) {
      const counts = tally(group.map(d => weekdays[new Date(d * day).getUTCDay()]))
      for (const name of weekdays)
        test('weekday', kind + ' on ' + name, counts.get(name) ?? 0, group.length, 1 / 7, 'All seven weekdays are equally likely.')
    }
  }

  // A dream and something from outside it: did a card or a number turn up on the day of a certain kind of dream, or the day after?
  // Two things inside one dream always share a day, and a person who opens the app does several things at once. Neither is a
  // coincidence. So only separate things are compared, and only on days that follow a written dream: of those days, how many
  // follow a dream with this symbol or feeling?
  const reach = (list: number[]) => new Set(list.flatMap(d => d === last ? [d] : [d, d + 1]))
  const dreamDays = reach(byKind.get('dream') ?? [])
  for (const [label, group] of features) {
    if (!/^(symbol|feeling) /.test(label) || group.length < 2) continue
    const covered = reach(group)
    for (const [other, seen] of features) {
      if (!/^(card|number) /.test(other)) continue
      const near = seen.filter(d => dreamDays.has(d))
      if (near.length < 5) continue
      test('pair', other + ' on the same day as ' + label + ' or the next day', near.filter(d => covered.has(d)).length, near.length,
        covered.size / dreamDays.size, 'Of the days that follow a written dream, the share that follows a dream with this in it.')
    }
  }

  const years = new Map<string, Set<string>>()
  for (const date of dates) {
    const key = date.slice(5)
    const set = years.get(key) ?? new Set<string>()
    set.add(date.slice(0, 4))
    years.set(key, set)
  }
  const counts = tally(dates.map(d => d.slice(5)))
  // Account for all calendar dates, including those with no repeats.
  tests += 366 - [...years.values()].filter(set => set.size >= 2).length
  for (const [key, set] of years) {
    if (set.size < 2) continue
    test('anniversary', key + ' across ' + set.size + ' years', counts.get(key)!, entries.length,
      (key === '02-29' ? 97 / 400 : 1) / 365.2425, 'Each day in the Gregorian calendar cycle is equally likely.')
  }

  for (const item of results) {
    item.adjusted = Math.min(1, item.tail * tests)
    if (item.adjusted < 0.05 && !open.has(item.kind)) item.strength = 'worth a look'
  }
  return results.sort((a, b) => a.tail - b.tail || b.count - a.count)
}

export const findPatterns = patterns
