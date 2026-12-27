export type Reduction = { value: number; steps: string[] }

function reduce(value: number, steps: string[]): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Expected a nonnegative integer')
  while (value > 9 && ![11, 22, 33].includes(value)) {
    const digits = Array.from(String(value), Number)
    value = digits.reduce((a, b) => a + b, 0)
    steps.push(digits.join(' + ') + ' = ' + value)
  }
  return value
}

function combine(parts: number[], steps: string[] = []): Reduction {
  const sum = parts.reduce((a, b) => a + b, 0)
  steps.push((parts.join(' + ') || '0') + ' = ' + sum)
  return { value: reduce(sum, steps), steps }
}

export function lifePath(y: number, m: number, d: number): Reduction {
  const steps: string[] = []
  return combine([m, d, y].map(n => reduce(n, steps)), steps)
}

// Birth month and day followed by the calendar year, month and day.
export function personalYear(birthMonth: number, birthDay: number, year: number) {
  return lifePath(year, birthMonth, birthDay)
}

function advance(previous: Reduction, n: number) {
  return combine([previous.value, reduce(n, previous.steps)], previous.steps)
}

export function personalMonth(birthMonth: number, birthDay: number, year: number, month: number) {
  return advance(personalYear(birthMonth, birthDay, year), month)
}

export function personalDay(birthMonth: number, birthDay: number, year: number, month: number, day: number) {
  return advance(personalMonth(birthMonth, birthDay, year, month), day)
}

function letters(name: string, vowelsOnly: boolean) {
  const latin = name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  const selected = latin.match(vowelsOnly ? /[AEIOU]/g : /[A-Z]/g) ?? []
  return combine(selected.map(c => (c.charCodeAt(0) - 65) % 9 + 1))
}

export const expression = (name: string) => letters(name, false)
export const soulUrge = (name: string) => letters(name, true)
