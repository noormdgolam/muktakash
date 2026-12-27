import { expect, it } from 'vitest'
import { findSymbols } from '../src/core/dreams'

const dictionary = [
  { id: 'water', match: ['water'] }, { id: 'room', match: ['room'] },
  { id: 'unknown', match: ['unknown room'] }, { id: 'chase', match: ['chase'] },
  { id: 'baby', match: ['baby'] }, { id: 'run', match: ['run'] }
]

it('uses whole words and consumes the longest phrase once', () => {
  expect(findSymbols('Watery unknown rooms, a ROOM and a bedroom.', dictionary)).toEqual([
    { id: 'unknown', count: 1, matched: ['unknown rooms'] },
    { id: 'room', count: 1, matched: ['room'] }
  ])
})

it('handles inflections and leaves out negated phrases', () => {
  expect(findSymbols('No water, not an unknown room. Babies chased me. Running, chasing.', dictionary)).toEqual([
    { id: 'baby', count: 1, matched: ['babies'] },
    { id: 'chase', count: 2, matched: ['chased', 'chasing'] },
    { id: 'run', count: 1, matched: ['running'] }
  ])
})
