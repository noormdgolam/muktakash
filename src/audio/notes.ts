export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export function freqToPitchClass(f: number, a4 = 440) {
  if (!(f > 0 && a4 > 0 && Number.isFinite(f) && Number.isFinite(a4))) {
    throw new RangeError('Frequencies must be finite and positive')
  }
  const note = 69 + 12 * Math.log2(f / a4)
  const nearest = Math.round(note)
  return { pc: ((nearest % 12) + 12) % 12, cents: (note - nearest) * 100 }
}
