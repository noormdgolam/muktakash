import { PitchDetector } from 'pitchy'
import { freqToPitchClass, NOTE_NAMES } from './notes'

export function analyseVoice(samples: Float32Array, sampleRate: number, a4 = 440) {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new RangeError('Invalid sample rate')
  const size = Math.max(4, Math.round(sampleRate * 0.05))
  const hop = Math.floor(size / 2)
  const detector = PitchDetector.forFloat32Array(size)
  const counts = NOTE_NAMES.map(() => 0)
  const pitches: number[] = []
  let voiced = 0
  // Give each frame the time up to the midpoint between adjacent frame centers.
  const last = Math.floor((samples.length - size) / hop)
  let left = 0
  for (let i = 0; i <= last; i++) {
    const start = i * hop
    const right = i === last ? samples.length : start + Math.floor((size + hop) / 2)
    const [hz, clarity] = detector.findPitch(samples.subarray(start, start + size), sampleRate)
    if (clarity > 0.9 && hz >= 65 && hz <= 1100) {
      counts[freqToPitchClass(hz, a4).pc] += right - left
      voiced += right - left
      pitches.push(hz)
    }
    left = right
  }
  pitches.sort((a, b) => a - b)
  const n = pitches.length
  const share = counts.map(count => voiced ? count / voiced : 0)
  const classes = share.map((_, i) => i)
  const ranked = classes.filter(i => counts[i]).sort((a, b) => counts[b] - counts[a])
  return {
    share, seconds: samples.length / sampleRate, voicedSeconds: voiced / sampleRate,
    medianHz: n ? (pitches[Math.floor((n - 1) / 2)] + pitches[Math.floor(n / 2)]) / 2 : 0,
    lowHz: pitches[0] ?? 0, highHz: pitches[n - 1] ?? 0,
    strongest: ranked.slice(0, 3), quietest: ranked.slice(-3).reverse(),
    missing: classes.filter(i => share[i] < 0.01),
    tooShort: voiced < sampleRate,
  }
}
