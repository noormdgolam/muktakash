import { expect, it } from 'vitest'
import { lifePath, personalYear, personalMonth, personalDay, expression, soulUrge } from '../src/core/numerology'

it('reduces month, day and year separately and records the arithmetic', () => {
  // 12 -> 3, 29 -> 11, 1984 -> 22. 3 + 11 + 22 = 36 -> 9.
  expect(lifePath(1984, 12, 29)).toEqual({
    value: 9, steps: [
      '1 + 2 = 3', '2 + 9 = 11', '1 + 9 + 8 + 4 = 22', '3 + 11 + 22 = 36', '3 + 6 = 9'
    ]
  })
  expect(lifePath(2008, 11, 21).value).toBe(6)
  expect(lifePath(2008, 11, 19).value).toBe(4)
  expect(lifePath(2007, 11, 2).value).toBe(22)
})

it('keeps master numbers across the calendar calculations', () => {
  expect(personalYear(1, 2, 2024).value).toBe(11)
  expect(personalMonth(1, 2, 2024, 11).value).toBe(22)
  expect(personalDay(1, 2, 2024, 11, 29).value).toBe(33)
})

it('uses Pythagorean letters and only AEIOU for the vowel total', () => {
  // A + D + A + L + O + V + E + L + A + C + E = 36. Vowels total 19.
  expect(expression('Ada Lovelace').value).toBe(9)
  expect(soulUrge('Ada Lovelace').value).toBe(1)
  expect(expression('É-F').value).toBe(11)
  expect(soulUrge('Rhythm').value).toBe(0)
})
