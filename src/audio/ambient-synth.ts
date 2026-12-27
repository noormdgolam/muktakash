export interface Piece { id: number, tone: number }
export const PIECES: Piece[] = [174, 285, 396, 417, 528, 639, 741, 852, 963]
  .map((tone, i) => ({ id: i + 1, tone }))

type Weather = 'wind' | 'waves' | 'rain'
interface Score {
  root: number // semitones from A2
  mode: number[]
  bass: number[] // scale degrees
  bar: number
  weather: Weather
  bell: boolean
  shimmer: number
  rhythm: number[] // pluck positions in eighths of a bar
}

// Keep these in step with the words in src/content/pieces.json: whoever reads "rain" should hear rain.
const scores: Score[] = [
  { root: -4, mode: [0,2,3,5,7,8,10], bass: [0,5,3,0], bar: 14, weather: 'wind', bell: false, shimmer: 2, rhythm: [2,6] },
  { root: 1, mode: [0,2,4,7,9], bass: [0,3,4,1], bar: 9, weather: 'rain', bell: false, shimmer: 4, rhythm: [1,4,5] },
  { root: -2, mode: [0,2,3,5,7,9,10], bass: [0,3,6,3], bar: 11, weather: 'wind', bell: false, shimmer: 6, rhythm: [1,2,4,7] },
  { root: 5, mode: [0,2,4,6,7,9,11], bass: [0,1,4,0,5,1], bar: 12, weather: 'wind', bell: true, shimmer: 3, rhythm: [3,4,6] },
  { root: 3, mode: [0,2,4,5,7,9,11], bass: [0,4,5,3], bar: 8, weather: 'rain', bell: true, shimmer: 2, rhythm: [0,3,5,6] },
  { root: -1, mode: [0,3,5,7,10], bass: [0,2,1,4,3,2], bar: 15, weather: 'rain', bell: false, shimmer: 7, rhythm: [1,5] },
  { root: 7, mode: [0,2,4,5,7,9,10], bass: [0,6,3,0], bar: 10, weather: 'waves', bell: false, shimmer: 5, rhythm: [1,3,4,7] },
  { root: 0, mode: [0,1,5,7,8], bass: [0,2,3,2], bar: 13, weather: 'wind', bell: false, shimmer: 3, rhythm: [2,3,7] },
  { root: 4, mode: [0,2,4,7,9], bass: [0,1,4,3,0,4], bar: 16, weather: 'wind', bell: true, shimmer: 6, rhythm: [0,3,6,7] },
]

function generator(seed: number) {
  let state = seed >>> 0 || 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}

const tau = 2 * Math.PI
type Stereo = [Float32Array, Float32Array]

// Sparse, exponentially decaying noise impulse. Feed the reflections through
// a damped delay to soften the attacks and build a diffuse tail.
function room(rate: number, random: () => number) {
  const delay = new Float32Array(Math.round(rate * (0.31 + 0.05 * random())))
  const impulse = Array.from({ length: 32 }, (_, i) => {
    const time = 0.02 + (i + random()) * 0.008
    return { offset: Math.round(time * rate), gain: (random() - 0.5) * 0.19 * Math.exp(-time * 7) }
  })
  let cursor = 0, tail = 0
  return (input: number) => {
    tail += 0.28 * (delay[cursor] - tail)
    delay[cursor] = input + tail * 0.55
    let wet = 0
    for (const tap of impulse) {
      const index = cursor - tap.offset
      wet += delay[index < 0 ? index + delay.length : index] * tap.gain
    }
    cursor = (cursor + 1) % delay.length
    return wet + tail * 0.12
  }
}

interface Partial {
  start: number
  duration: number
  hz: number
  amplitude: number
  pan: number
  decay: number
}

// Sample indices are absolute. Rendering across a buffer boundary never
// retriggers a partial, resets a filter or consumes an extra random number.
export function synth(piece: number | Piece, rate: number, seed?: number) {
  const selected = typeof piece === 'number' ? PIECES[piece - 1] : piece
  const score = scores[selected?.id - 1]
  if (!score || !(selected.tone > 0 && selected.tone < rate / 2) || !Number.isInteger(rate)) {
    throw new RangeError('Invalid piece or sample rate')
  }
  const random = generator(seed ?? selected.id * 8719)
  const noise = generator(1741 * selected.id)
  const rooms = [room(rate, noise), room(rate, noise)]
  const { bar, mode, bass, weather, bell, shimmer } = score
  const voices: Partial[] = []
  let frame = 0, measure = 0, melody = 0
  let slow = 0, fast = 0, drop = 0
  function pitch(degree: number) {
    const steps = score.root + mode[degree % mode.length] + 12 * Math.floor(degree / mode.length)
    return 108 * 2 ** (steps / 12)
  }
  function note(time: number, seconds: number, hz: number, amplitude: number, pan: number, decay = 0) {
    if (hz < rate * 0.47) voices.push({
      start: Math.round(time * rate), duration: Math.round(seconds * rate), hz, amplitude, pan, decay,
    })
  }
  function phrase(m: number) {
    const time = m * bar
    const base = bass[m % bass.length]
    const fifth = mode.length === 5 ? 3 : 4
    const chord = [base, base + fifth, base + mode.length + (mode.length === 5 ? 1 : 2)]
    for (const [i, degree] of chord.entries()) {
      const hz = pitch(degree)
      const onset = time + i * 0.33
      const level = 0.083 / (1 + i * 0.4)
      const pan = (i - 1) * 0.24
      const detune = 2 ** ((shimmer + random()) / 1200)
      note(onset, bar * 1.7, hz, level, pan)
      note(onset, bar * 1.8, hz / detune, level * 0.49, pan - 0.32)
      note(onset, bar * 1.55, hz * detune, level * 0.49, pan + 0.32)
      note(onset + 0.8, bar * 1.3, hz * 2, level * 0.33, -pan)
      note(onset + 1.2, bar, hz * 3, level * 0.12, pan)
    }
    for (const beat of score.rhythm) {
      if (random() < 0.17) continue
      // Resolve to a chord tone on downbeats, walk by one or two steps between them.
      melody = beat === score.rhythm[0] ? chord[Math.floor(random() * 3)] % mode.length
        : Math.max(0, Math.min(mode.length, melody + [-2,-1,1,2][Math.floor(random() * 4)]))
      const hz = pitch(melody + mode.length * (bell ? 2 : 1))
      const at = time + beat * bar / 8 + 0.08 * random()
      const pan = random() * 1.2 - 0.6
      const gain = 0.06 + random() * 0.045
      const sustain = bell ? 6 : 3.6
      note(at, sustain, hz, gain, pan, 6)
      note(at, sustain, hz * (bell ? 2.01 : 2), gain * 0.35, pan, 10)
      note(at, sustain, hz * (bell ? 3.91 : 3), gain * 0.19, pan, 17)
    }
  }
  return (length: number): Stereo => {
    const end = frame + length
    const channels: Stereo = [new Float32Array(length), new Float32Array(length)]
    while (measure * bar * rate < end) phrase(measure++)
    for (const v of voices) {
      const step = tau * v.hz / rate
      const stop = Math.min(end, v.start + v.duration)
      for (let i = Math.max(v.start, frame); i < stop; i++) {
        const age = i - v.start
        const t = age / v.duration
        const envelope = v.decay
          ? Math.min(1, age / (0.014 * rate), (1 - t) * 10) * Math.exp(-v.decay * t)
          : Math.sin(Math.PI * t) ** 2
        const value = v.amplitude * envelope * Math.sin(step * age)
        channels[0][i - frame] += value * (1 - v.pan)
        channels[1][i - frame] += value * (1 + v.pan)
      }
    }
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i].start + voices[i].duration <= end) voices.splice(i, 1)
    }
    const cutoff = weather === 'rain' ? 3800 : weather === 'waves' ? 1150 : 410
    const alpha = 1 - Math.exp(-tau * cutoff / rate)
    const bassCut = 1 - Math.exp(-tau * (weather === 'rain' ? 950 : 90) / rate)
    for (let i = 0; i < length; i++) {
      const time = (frame + i) / rate
      const white = noise() * 2 - 1
      slow += bassCut * (white - slow)
      fast += alpha * (white - fast)
      drop *= 1 - 60 / rate
      if (weather === 'rain' && noise() < 32 / rate) drop += 0.055 * noise()
      const swell = weather === 'waves' ? 0.5 + 0.45 * Math.sin(0.74*time + Math.sin(0.17*time))
        : weather === 'wind' ? 0.85 + 0.35 * Math.sin(0.43*time) : 0.29
      const bed = (fast - slow) * (swell * 0.083 + drop)
      const tone = 0.009 * Math.sin(tau * selected.tone * time)
      const fade = Math.min(1, time / 1.8)
      for (let c = 0; c < 2; c++) {
        const dry = channels[c][i]
        channels[c][i] = fade * 0.86 * Math.tanh((dry + rooms[c](dry) + bed + tone) / 0.86)
      }
    }
    frame = end
    return channels
  }
}

export function renderOffline(piece: number | Piece, seconds: number, sampleRate: number, seed?: number): Stereo {
  const channels = synth(piece, sampleRate, seed)(Math.round(seconds * sampleRate))
  const fade = Math.min(channels[0].length, Math.round(sampleRate * 0.35))
  for (const channel of channels) {
    for (let i = 0; i < fade; i++) channel[channel.length - 1 - i] *= i / fade
  }
  return channels
}

