import { expect, it, vi } from 'vitest'
import { PIECES, playAmbient, renderOffline } from '../src/audio/ambient'

const rate = 8000
function amplitude(data: Float32Array, hz: number) {
  let re = 0, im = 0
  for (let i = 2*rate; i < data.length - rate; i++) {
    const phase = 2*Math.PI*i*hz/rate
    re += data[i]*Math.cos(phase)
    im += data[i]*Math.sin(phase)
  }
  return 2*Math.hypot(re,im)/(data.length-3*rate)
}

it.each(PIECES)('renders piece $id with headroom, movement and a quiet $tone Hz component', piece => {
  const [l,r] = renderOffline(piece, 19, rate)
  expect(l.length).toBe(19*rate)
  expect(amplitude(l,piece.tone)).toBeGreaterThan(0.004)
  expect(amplitude(l,piece.tone)).toBeLessThan(0.02)
  expect(l.some((x,i) => Math.abs(x-r[i]) > 0.02)).toBe(true)
  for (const channel of [l,r]) {
    let peak = 0, jump = 0
    for (let i = 1; i < channel.length; i++) {
      peak = Math.max(peak,Math.abs(channel[i]))
      jump = Math.max(jump,Math.abs(channel[i]-channel[i-1]))
    }
    expect(Math.abs(channel[0])+Math.abs(channel[channel.length-1])).toBe(0)
    expect(peak).toBeLessThan(10**(-1/20))
    expect(peak).toBeGreaterThan(0.09)
    expect(jump).toBeLessThan(0.21)
  }
})

it('uses the seed reproducibly and tunes piece 8 to A=432', () => {
  const [first] = renderOffline(8, 10, rate, 8)
  expect(amplitude(first,108)).toBeGreaterThan(0.03)
  const [again] = renderOffline(8, 10, rate, 8)
  const [other] = renderOffline(8, 10, rate, 17)
  expect(first.every((x,i) => x === again[i])).toBe(true)
  expect(first.some((x,i) => Math.abs(x-other[i]) > 0.01)).toBe(true)
})

it('schedules continuous buffers ahead of a minute-long timer delay and stops cleanly', () => {
  vi.useFakeTimers()
  try {
    const starts: number[] = []
    const blocks: Float32Array[] = []
    const stop = vi.fn()
    const ctx = {
      currentTime: 0, sampleRate: rate,
      createGain: () => ({ connect() {}, gain: {cancelAndHoldAtTime() {}, linearRampToValueAtTime() {}} }),
      createBuffer: (_: number, size: number) => ({
        duration: size / rate, getChannelData(c: number) {
          const data = new Float32Array(size)
          if (!c) blocks.push(data)
          return data
        },
      }),
      createBufferSource: () => ({connect() {}, start(t: number) { starts.push(t) }, stop}),
    }
    const player = playAmbient(ctx as unknown as AudioContext, 4)
    vi.advanceTimersByTime(6000)
    expect(starts.at(-1)).toBeGreaterThan(65)
    ctx.currentTime = 61
    vi.advanceTimersByTime(1000)
    expect(starts.at(-1)).toBeGreaterThan(80)
    starts.forEach((time,i) => expect(time).toBeCloseTo(starts[0] + i*4))
    const [reference] = renderOffline(4, 13, rate)
    for (let b = 0; b < 3; b++) {
      expect(blocks[b].every((x,i) => x === reference[b*4*rate+i])).toBe(true)
    }
    player.stop()
    expect(stop).toHaveBeenCalledTimes(starts.length)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('queues exactly the offline context length and renders the supplied embedded tone', () => {
  const length = 7 * rate + 3
  const channels = [new Float32Array(length), new Float32Array(length)]
  const start = vi.fn()
  const ctx = {
    currentTime: 0, sampleRate: rate, length,
    createGain: () => ({ connect() {} }),
    createBuffer: (_: number, size: number) => ({
      duration: size / rate, getChannelData: (i: number) => channels[i],
    }),
    createBufferSource: () => ({connect() {}, start}),
  }
  playAmbient(ctx as unknown as OfflineAudioContext, { id: 1, tone: 963 })
  expect(start).toHaveBeenCalledTimes(1)
  expect(start).toHaveBeenCalledWith(0)
  expect(amplitude(channels[0],963)).toBeGreaterThan(0.006)
  expect(channels[1][length - 2]).not.toBe(0)
  expect(Math.abs(channels[1][length - 1])).toBe(0)
})
