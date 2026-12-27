export const bodies = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const
export type Body = typeof bodies[number]
export const signs = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'] as const
export type SignName = typeof signs[number]
export const phases = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'] as const
export type PhaseName = typeof phases[number]
export type AspectType = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition'
export type Point = { id: string; lon: number }
export type Aspect = { a: string; b: string; type: AspectType; orb: number }
export type Planet = { body: Body; lon: number; sign: SignName; degree: number; house: number; retro: boolean }
export type NatalChart = { planets: Planet[]; asc: number; mc: number; aspects: Aspect[] }
export type Transit = { body: Body; type: AspectType; natal: string; exact: Date }
export type Card = { id: number; reversed: boolean }
export type Entry = {
  id: string
  kind: 'dream' | 'sync' | 'gratitude' | 'card' | 'number' | 'voice' | 'note'
  at: string
  saved: string
  title?: string
  text?: string
  feelings?: string[]
  symbols?: string[]
  card?: Card
  number?: string
  voice?: number[]
}
export type Finding = {
  kind: 'card' | 'number' | 'symbol' | 'feeling' | 'word' | 'pair' | 'fullMoon' | 'weekday' | 'anniversary'
  label: string
  count: number
  entries: number
  expected: number
  baseline: string
  tail: number
  adjusted: number
  strength: 'worth a look' | 'just a count'
}
