// Interpret a local calendar reading with "compatible" disambiguation.
// In a fold use the earlier instant. In a gap preserve minutes into the gap.
export function zonedToUtc(y: number, m: number, d: number, hh: number, mm: number, ianaZone: string): Date {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaZone, year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23'
  })
  function wallTime(year: number, month: number, date: number, hour: number, minute: number, second = 0) {
    const t = new Date(0)
    t.setUTCFullYear(year, month - 1, date)
    return t.setUTCHours(hour, minute, second, 0)
  }
  const target = wallTime(y, m, d, hh, mm)
  function local(ms: number) {
    const parts = Object.fromEntries(format.formatToParts(ms).map(p => [p.type, Number(p.value)]))
    return wallTime(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second)
  }
  const candidates = [-36, 0, 36].map(hours => {
    const sample = target + hours * 3600000
    const time = target - (local(sample) - sample)
    return { time, gap: local(time) - target }
  })
  const valid = candidates.filter(c => c.gap >= 0)
  valid.sort((a, b) => a.gap - b.gap || a.time - b.time)
  if (!valid.length) throw new RangeError('Invalid local time')
  return new Date(valid[0].time)
}
