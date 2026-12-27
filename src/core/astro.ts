import * as A from 'astronomy-engine'
import { bodies, signs, phases } from './types'
import type { Aspect, AspectType, Body, NatalChart, PhaseName, Point, SignName, Transit } from './types'
export type { Aspect, AspectType, Body, NatalChart, PhaseName, SignName, Transit } from './types'

const day = 86400000
const rad = Math.PI / 180
const wrap = (x: number) => ((x % 360) + 360) % 360
const signed = (x: number) => wrap(x + 180) - 180
const direction = (y: number, x: number) => wrap(Math.atan2(y, x) / rad)

export function longitude(body: Body, date: Date): number {
  // GeoVector corrects for light time and aberration. Ecliptic rotates
  // the J2000 vector through precession and nutation to the true ecliptic.
  return A.Ecliptic(A.GeoVector(A.Body[body], date, true)).elon
}

export function isRetrograde(body: Body, date: Date): boolean {
  const at = (dt: number) => longitude(body, new Date(+date + dt))
  return signed(at(1800000) - at(-1800000)) < 0
}

export function signOf(lon: number) {
  const angle = wrap(lon)
  const index = Math.floor(angle / 30)
  return { index, name: signs[index], degree: angle % 30 }
}

export function angles(date: Date, latDeg: number, lonDeg: number) {
  const t = new A.AstroTime(date)
  const theta = (15 * A.SiderealTime(t) + lonDeg) * rad
  const eps = A.e_tilt(t).tobl * rad
  const lat = latDeg * rad
  const s = Math.sin(theta), c = Math.cos(theta)
  const mc = direction(s, c * Math.cos(eps))
  // Horizon plane intersected with the ecliptic. Select the eastern
  // intersection explicitly, including where the ecliptic dips below the pole.
  const x = -(s * Math.cos(eps) * Math.cos(lat) + Math.sin(eps) * Math.sin(lat))
  const y = c * Math.cos(lat)
  const east = -s * x + c * Math.cos(eps) * y
  return { asc: wrap(direction(y, x) + (east < 0 ? 180 : 0)), mc }
}

const aspects: [AspectType, number, number][] = [
  ['conjunction', 0, 8], ['sextile', 60, 4], ['square', 90, 6], ['trine', 120, 6], ['opposition', 180, 8]
]
export function aspectsBetween(a: readonly Point[], b: readonly Point[],
  orbs: number | Partial<Record<AspectType, number>> = {}): Aspect[] {
  const result: Aspect[] = []
  for (const [i, p] of a.entries()) {
    for (let j = a === b ? i + 1 : 0; j < b.length; j++) {
      const q = b[j]
      const distance = Math.abs(signed(p.lon - q.lon))
      for (const [type, angle, limit] of aspects) {
        const orb = Math.abs(distance - angle)
        if (orb <= (typeof orbs === 'number' ? orbs : orbs[type] ?? limit))
          result.push({ a: p.id, b: q.id, type, orb })
      }
    }
  }
  return result
}

export function natalChart(date: Date, lat: number, lon: number): NatalChart {
  const { asc, mc } = angles(date, lat, lon)
  const planets = bodies.map(body => {
    const lon = longitude(body, date)
    const { index, name: sign, degree } = signOf(lon)
    const house = (index - signOf(asc).index + 12) % 12 + 1
    return { body, lon, sign, degree, house, retro: isRetrograde(body, date) }
  })
  const points = planets.map(p => ({ id: p.body, lon: p.lon }))
  return { planets, asc, mc, aspects: aspectsBetween(points, points) }
}

export function altAz(body: Body, date: Date, lat: number, lon: number) {
  const observer = new A.Observer(lat, lon, 0)
  const { ra, dec } = A.Equator(A.Body[body], date, observer, true, true)
  const { altitude, azimuth } = A.Horizon(date, observer, ra, dec, 'normal')
  return { altitude, azimuth }
}

type Track = (ms: number) => number

// The bracket spans less than half a turn. Keep the first millisecond
// on the new side so a subsequent search can start at the returned instant.
function crossing(track: Track, target: number, lo: number, hi: number, forward: boolean) {
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    const offset = signed(track(mid) - target)
    if (forward ? offset >= 0 : offset <= 0) hi = mid
    else lo = mid
  }
  return new Date(hi)
}

const elongation: Track = ms => {
  const date = new Date(ms)
  return wrap(longitude('Moon', date) - longitude('Sun', date))
}

export function nextPhases(date: Date, count: number) {
  const result: { name: PhaseName; date: Date }[] = []
  let start = +date
  let quarter = Math.floor(elongation(start) / 90) + 1
  for (let i = 0; i < count; i++, quarter++) {
    // A quarter takes 6 to 9 days. Ten days brackets even the slowest one.
    const exact = crossing(elongation, (quarter % 4) * 90, start, start + 10 * day, true)
    result.push({ name: phases[(quarter % 4) * 2], date: exact })
    start = +exact
  }
  return result
}

export function moonPhase(date: Date) {
  const angle = elongation(+date)
  const quadrant = Math.floor(angle / 90)
  let name: PhaseName = phases[quadrant * 2 + 1]
  if (signed(elongation(+date - day / 2) - quadrant * 90) <= 0)
    name = phases[quadrant * 2]
  else if (signed(elongation(+date + day / 2) - (quadrant + 1) * 90) >= 0)
    name = phases[(quadrant * 2 + 2) % 8]
  let hi = +date
  let upper = angle
  // Step backward until the angle wraps through the previous new moon.
  for (let i = 0; i < 6; i++) {
    const lower = elongation(hi - 5 * day)
    if (lower > upper) break
    hi -= 5 * day
    upper = lower
  }
  const last = crossing(elongation, 0, hi - 5 * day, hi, true)
  return { angle, illumination: A.Illumination(A.Body.Moon, date).phase_fraction, name, ageDays: (+date - +last) / day }
}

type Target = { lon: number; visit: (date: Date, forward: boolean) => void }

// Sample once per body for all targets. Refine local extrema before
// looking for crossings, so even short return passes get their own bracket.
function scan(body: Body, start: number, end: number, step: number, targets: Target[]) {
  const track: Track = t => longitude(body, new Date(t))
  const times = [start, end]
  let prev = track(start - step), current = track(start)
  for (let t = start; t < end + step; t += step) {
    const next = track(t + step)
    const before = signed(current - prev), after = signed(next - current)
    if (before * after <= 0) {
      let l = t - step, r = t + step
      while (r - l > 1000) {
        const a = Math.floor((2 * l + r) / 3), b = Math.floor((l + 2 * r) / 3)
        if (signed(track(b) - track(a)) * before > 0) l = a
        else r = b
      }
      const station = Math.round((l + r) / 2)
      if (station > start && station < end) times.push(station)
    }
    if (t > start && t < end) times.push(t)
    prev = current
    current = next
  }
  times.sort((a, b) => a - b)
  let x = track(start)
  for (let i = 1; i < times.length; i++) {
    const y = track(times[i])
    const delta = signed(y - x)
    for (const target of targets) {
      const offset = signed(target.lon - x)
      if (delta > 0 ? offset > 0 && offset <= delta : offset < 0 && offset >= delta) {
        const exact = crossing(track, target.lon, times[i - 1], times[i], delta > 0)
        target.visit(exact, delta > 0)
      }
    }
    x = y
  }
}

export function skyToday(date: Date) {
  const points = bodies.map(id => ({ id, lon: longitude(id, date) }))
  const ingress: { body: Body; sign: SignName; date: Date }[] = []
  for (const body of bodies) {
    scan(body, +date, +date + 7 * day, day / 2, signs.map((_, i) => ({
      lon: i * 30,
      visit: (date, forward) => ingress.push({ body, sign: signs[forward ? i : (i + 11) % 12], date })
    })))
  }
  ingress.sort((a, b) => +a.date - +b.date)
  return {
    sunSign: signOf(points[0].lon).name, moonSign: signOf(points[1].lon).name,
    phase: moonPhase(date), retrogrades: bodies.filter(body => isRetrograde(body, date)),
    aspects: aspectsBetween(points, points, 2), ingress
  }
}

// UTC calendar buckets, starting at the requested instant in the first month.
export function yearAhead(natal: NatalChart, from: Date, months = 12) {
  const boundary = (i: number) => Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1)
  const result = Array.from({ length: months }, (_, i) => ({
    month: new Date(boundary(i)).toISOString().slice(0, 7), events: [] as Transit[]
  }))
  if (!result.length) return result
  const points: Point[] = [{ id: 'Asc', lon: natal.asc }, { id: 'MC', lon: natal.mc }]
  for (const { body, lon } of natal.planets)
    if (['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'].includes(body)) points.push({ id: body, lon })
  for (const body of ['Sun', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const) {
    const targets: Target[] = []
    for (const point of points) {
      for (const [type, angle] of aspects) {
        for (const offset of angle === 0 || angle === 180 ? [angle] : [angle, -angle]) {
          targets.push({
            lon: point.lon + offset, visit(exact) {
              const i = (exact.getUTCFullYear() - from.getUTCFullYear()) * 12 + exact.getUTCMonth() - from.getUTCMonth()
              result[i].events.push({ body, type, natal: point.id, exact })
            }
          })
        }
      }
    }
    scan(body, +from - 1, boundary(result.length) - 1, 3 * day, targets)
  }
  for (const bucket of result) bucket.events.sort((a, b) => +a.exact - +b.exact)
  return result
}
