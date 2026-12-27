import { expect, it } from 'vitest'
import { angles, altAz, aspectsBetween, isRetrograde, longitude, moonPhase, natalChart, nextPhases, signOf, skyToday, yearAhead } from '../src/core/astro'

const date = (iso: string) => new Date(iso)
const near = (actual: Date, iso: string, minutes = 1) =>
  expect(Math.abs(+actual - Date.parse(iso))).toBeLessThan(minutes * 60000)

it('puts the Sun at the tropical equinoxes, including precession since J2000', () => {
  for (const [iso, expected] of [['2024-03-20T03:06Z', 0], ['2024-09-22T12:44Z', 180], ['2024-06-20T20:51Z', 90]] as const) {
    const error = longitude('Sun', date(iso)) - expected
    expect(Math.abs((error + 540) % 360 - 180)).toBeLessThan(0.002)
  }
  expect(signOf(-1)).toEqual({ index: 11, name: 'Pisces', degree: 29 })
  expect(signOf(390).name).toBe('Taurus')
})

it('brackets both April 2024 Mercury stations', () => {
  const retro = (iso: string) => isRetrograde('Mercury', date(iso))
  expect(retro('2024-04-01T18:00Z')).toBe(false)
  expect(retro('2024-04-02T02:00Z')).toBe(true)
  expect(retro('2024-04-25T10:00Z')).toBe(true)
  expect(retro('2024-04-25T16:00Z')).toBe(false)
})

// USNO phase tables, UTC. The March and April eclipses occur at
// opposition and conjunction, respectively, away from greatest eclipse.
it('finds four consecutive phases across the 2024 spring eclipses', () => {
  const list = nextPhases(date('2024-03-24'), 4)
  expect(list.map(p => p.name)).toEqual(['Full Moon', 'Last Quarter', 'New Moon', 'First Quarter'])
  const stamps = ['2024-03-25T07:00Z', '2024-04-02T03:15Z', '2024-04-08T18:21Z', '2024-04-15T19:13Z']
  list.forEach((p, i) => near(p.date, stamps[i]))
  expect(nextPhases(list[0].date, 1)[0]).toEqual(list[1])
  const t = +list[2].date
  const phase = (hours: number) => moonPhase(new Date(t + hours * 3600000))
  expect(phase(-12.01).name).toBe('Waning Crescent')
  expect(phase(-11.99).name).toBe('New Moon')
  expect(phase(11.99).name).toBe('New Moon')
  expect(phase(12.01).name).toBe('Waxing Crescent')
  expect(phase(0).illumination).toBeLessThan(0.001)
  expect(phase(24).ageDays).toBeCloseTo(1, 6)
  expect(phase(-24).ageDays).toBeGreaterThan(28)
})

it('selects the rising intersection in either hemisphere at local sidereal zero', () => {
  // J2000 Greenwich apparent sidereal angle ~280.457 degrees.
  const t = date('2000-01-01T12:00Z')
  for (const lat of [45, -45, 0]) {
    const { asc, mc } = angles(t, lat, 79.543)
    expect(Math.min(mc, 360 - mc)).toBeLessThan(0.01)
    expect(asc).toBeCloseTo(lat === 0 ? 90 : lat > 0 ? 111.69 : 68.31, 1)
  }
  expect(angles(t, -33, 169.543).mc).toBeCloseTo(90, 1)
  expect(altAz('Sun', date('2024-03-20T12:07Z'), 0, 0).altitude).toBeGreaterThan(89)
})

it('uses whole signs and counts each pair once within one set', () => {
  const chart = natalChart(date('2024-04-08'), 23, 90)
  expect(chart.planets).toHaveLength(10)
  for (const p of chart.planets) expect(p.house).toBe((signOf(p.lon).index - signOf(chart.asc).index + 12) % 12 + 1)
  const points = [{ id: 'a', lon: 359 }, { id: 'b', lon: 1 }]
  expect(aspectsBetween(points, points)).toEqual([{ a: 'a', b: 'b', type: 'conjunction', orb: 2 }])
  expect(aspectsBetween(points, points, { conjunction: 1 })).toEqual([])
  expect(aspectsBetween([points[0]], [{ id: 'a', lon: 179 }])[0].type).toBe('opposition')
})

it('reports the Aries ingress and tight aspects including the Moon', () => {
  const sky = skyToday(date('2024-03-18'))
  near(sky.ingress.find(e => e.body === 'Sun')!.date, '2024-03-20T03:06Z')
  const eclipse = skyToday(date('2024-04-08T18:21Z'))
  expect(eclipse.aspects.every(a => a.orb <= 2)).toBe(true)
  expect(eclipse.aspects).toContainEqual(expect.objectContaining({ a: 'Sun', b: 'Moon', type: 'conjunction' }))
})

it('finds a year of exact crossings including repeated passes within budget', () => {
  const chart = natalChart(date('1992-10-09T12:00Z'), -33, 151)
  chart.asc = 0
  chart.mc = 349.39 // near the June 2024 Saturn station in Pisces
  const start = performance.now()
  const year = yearAhead(chart, date('2024-01-01'))
  expect(performance.now() - start).toBeLessThan(1500)
  expect(year).toHaveLength(12)
  const events = year.flatMap(m => m.events)
  expect(events.filter(e => e.body === 'Sun')).toHaveLength(56)
  near(events.find(e => e.body === 'Sun' && e.natal === 'Asc' && e.type === 'conjunction')!.exact, '2024-03-20T03:06Z')
  expect(events.filter(e => e.body === 'Saturn' && e.natal === 'MC' && e.type === 'conjunction')).toHaveLength(2)
  const targets = new Map<string, number>(chart.planets.map(p => [p.body, p.lon]))
  targets.set('Asc', chart.asc).set('MC', chart.mc)
  for (const e of events) {
    const delta = longitude(e.body, e.exact) - targets.get(e.natal)!
    const expected = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 }[e.type]
    expect(Math.abs((delta + 540) % 360 - 180)).toBeCloseTo(expected, 6)
  }
})

it('chooses the eastern horizon even beyond the polar circles', () => {
  const t = date('2000-01-01T12:00Z')
  // At sidereal 270 degrees in the far north, Aries is due east.
  // At sidereal 90 degrees in the far south, Libra is due east.
  const north = angles(t, 75, -10.457).asc
  expect(Math.min(north, 360 - north)).toBeLessThan(0.05)
  expect(angles(t, -75, 169.543).asc).toBeCloseTo(180, 1)
})
