import { expect, it } from 'vitest'
import { zonedToUtc } from '../src/core/localtime'

it('uses historical offsets including local mean time with seconds', () => {
  expect(zonedToUtc(1900, 1, 1, 12, 0, 'Europe/Paris').toISOString()).toBe('1900-01-01T11:50:39.000Z')
  expect(zonedToUtc(2009, 7, 1, 0, 5, 'Asia/Dhaka').toISOString()).toBe('2009-06-30T17:05:00.000Z')
  expect(zonedToUtc(2024, 7, 1, 0, 5, 'Asia/Dhaka').toISOString()).toBe('2024-06-30T18:05:00.000Z')
})

it('advances by the gap and chooses the earlier repeated time', () => {
  expect(zonedToUtc(2024, 3, 10, 2, 30, 'America/New_York').toISOString()).toBe('2024-03-10T07:30:00.000Z')
  expect(zonedToUtc(2024, 11, 3, 1, 30, 'America/New_York').toISOString()).toBe('2024-11-03T05:30:00.000Z')
  expect(zonedToUtc(2024, 10, 6, 2, 15, 'Australia/Lord_Howe').toISOString()).toBe('2024-10-05T15:45:00.000Z')
  expect(zonedToUtc(2011, 12, 30, 12, 0, 'Pacific/Apia').toISOString()).toBe('2011-12-30T22:00:00.000Z')
})
