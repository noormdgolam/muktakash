import { expect, it } from 'vitest'
import { freqToPitchClass, NOTE_NAMES } from '../src/audio/notes'
import { analyseVoice } from '../src/audio/voice'

const rate = 16000
const signal = (fn: (t: number) => number, seconds = 2) =>
  Float32Array.from({length: rate * seconds}, (_, i) => fn(i / rate))
const sine = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t)

it('maps octaves and signed offsets relative to either tuning', () => {
  expect(NOTE_NAMES).toHaveLength(12)
  expect(NOTE_NAMES[freqToPitchClass(261.6256).pc]).toBe('C')
  expect(freqToPitchClass(108, 432)).toEqual({ pc: 9, cents: 0 })
  expect(freqToPitchClass(440, 432).cents).toBeCloseTo(31.77, 2)
  expect(freqToPitchClass(432).cents).toBeCloseTo(-31.77, 2)
  expect(() => freqToPitchClass(0)).toThrow()
})

it('tracks the fundamental in the presence of harmonics', () => {
  const result = analyseVoice(signal(t => 0.4*sine(216,t) + 0.35*sine(432,t) + 0.2*sine(648,t)), rate, 432)
  expect(result.medianHz).toBeCloseTo(216, 0)
  expect(result.voicedSeconds).toBe(2)
  expect(result.share[9]).toBe(1)
  expect(result.strongest).toEqual([9])
  expect(result.missing).toHaveLength(11)
  expect(result.tooShort).toBe(false)
})

it('weights notes by time and excludes silence', () => {
  const result = analyseVoice(signal(t => t < 1 ? sine(440,t) : t < 1.5 ? sine(523.25,t) : 0), rate)
  expect(result.seconds).toBe(2)
  expect(result.voicedSeconds).toBeCloseTo(1.5, 1)
  expect(result.share.reduce((a,b) => a+b)).toBeCloseTo(1)
  expect(result.share[9]).toBeCloseTo(2/3, 1)
  expect(result.quietest[0]).toBe(0)
})

it('covers a full octave on a smooth glide', () => {
  const result = analyseVoice(signal(t => sine(220 + 55*t, t)), rate)
  expect(result.lowHz).toBeLessThan(225)
  expect(result.medianHz).toBeCloseTo(330, -1)
  expect(result.highHz).toBeGreaterThan(435)
  expect(result.missing).toEqual([])
})

it('rejects noise, silence, short fragments and out-of-range tones', () => {
  let seed = 33
  const noise = signal(() => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) / 2**31))
  for (const samples of [noise, signal(() => 0), signal(t => sine(440,t),0.02),
    signal(t => sine(50,t)), signal(t => sine(1200,t))]) {
    const result = analyseVoice(samples, rate)
    expect(result.voicedSeconds).toBe(0)
    expect(result.share).toEqual(Array(12).fill(0))
    expect(result.missing).toHaveLength(12)
    expect(result.tooShort).toBe(true)
  }
})
