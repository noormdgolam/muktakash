import { expect, it } from 'vitest'
import FFT from 'fft.js'
import { encodeWav, retune } from '../src/audio/retune'

function peakHz(x: Float32Array, rate: number) {
  const n = 65536
  const fft = new FFT(n)
  const spectrum = fft.createComplexArray()
  const window = new Float32Array(n)
  const start = Math.floor((x.length - n) / 2)
  for (let i = 0; i < n; i++) window[i] = x[start + i] * (1 - Math.cos(2 * Math.PI * i / n))
  fft.realTransform(spectrum, window)
  const level = (i: number) => Math.log(Math.hypot(spectrum[2*i], spectrum[2*i+1]))
  let k = 1
  for (let i = 2; i < n / 2; i++) if (level(i) > level(k)) k = i
  const a = level(k-1), b = level(k), c = level(k+1)
  return (k + 0.5 * (a - c) / (a - 2*b + c)) * rate / n
}

it('retunes stereo by the requested interval within one cent and preserves duration', async () => {
  const rate = 44100
  const input = [440, 660].map(hz => Float32Array.from({length: 2*rate + 7},
    (_, i) => 0.5 * Math.sin(2*Math.PI*hz*i/rate)))
  const progress: number[] = []
  const result = await retune(input, rate, 440, 432, p => progress.push(p))
  expect(result).toHaveLength(2)
  result.forEach((channel, i) => {
    expect(channel.length).toBe(input[i].length)
    expect(Math.abs(1200 * Math.log2(peakHz(channel, rate) / [432, 648][i]))).toBeLessThan(1)
  })
  expect(progress[0]).toBe(0)
  expect(progress.at(-1)).toBe(1)
  expect(progress).toEqual([...progress].sort((a,b) => a-b))
})

it('preserves mono silence', async () => {
  const [channel] = await retune([new Float32Array(16000)], 16000)
  expect(channel.every(x => x === 0)).toBe(true)
})

it('writes RIFF PCM16 and interleaves channels with saturation', async () => {
  const wav = encodeWav([Float32Array.of(-2,0), Float32Array.of(1,0.5)], 48000)
  const data = new DataView(await wav.arrayBuffer())
  const header = new TextDecoder().decode(data.buffer)
  expect(wav.type).toBe('audio/wav')
  expect(wav.size).toBe(52)
  expect(header.slice(0,4)).toBe('RIFF')
  expect(header.slice(8,16)).toBe('WAVEfmt ')
  expect(header.slice(36,40)).toBe('data')
  expect([4,16,24,28,40].map(i => data.getUint32(i,true))).toEqual([44,16,48000,192000,8])
  expect([20,22,32,34].map(i => data.getUint16(i,true))).toEqual([1,2,4,16])
  expect([44,46,48,50].map(i => data.getInt16(i,true))).toEqual([-32768,32767,0,16384])
})

it('uses the default tuning on mono input at 48 kHz without modifying it', async () => {
  const rate = 48000
  const input = Float32Array.from({ length: 2 * rate }, (_, i) => Math.sin(2 * Math.PI * 440 * i / rate))
  const before = input.slice()
  const [out] = await retune([input], rate)
  expect(input.every((x, i) => x === before[i])).toBe(true)
  expect(out.length).toBe(input.length)
  expect(Math.abs(1200 * Math.log2(peakHz(out, rate) / 432))).toBeLessThan(1)
})
