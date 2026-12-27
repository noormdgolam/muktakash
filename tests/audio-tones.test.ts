import { expect, it, vi } from 'vitest'
import { ToneMixer, type ToneLayer } from '../src/audio/tones'

function param() {
  return {
    value: 0,
    setValueAtTime: vi.fn().mockReturnThis(),
    cancelAndHoldAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  }
}
function graph() {
  const gain = () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() })
  const oscillator = () => ({ frequency: param(), start: vi.fn(), stop: vi.fn(), connect: vi.fn() })
  const gains: ReturnType<typeof gain>[] = []
  const sources: ReturnType<typeof oscillator>[] = []
  const limiter = { connect: vi.fn(), curve: new Float32Array() }
  const ctx = {
    currentTime: 1,
    createGain() { const g = gain(); gains.push(g); return g },
    createOscillator() { const o = oscillator(); sources.push(o); return o },
    createChannelMerger: gain,
    createWaveShaper: () => limiter,
  }
  const mixer = new ToneMixer(ctx as unknown as OfflineAudioContext)
  return { mixer, gains, sources, limiter, ctx }
}
const layer: ToneLayer = { id: 'a', hz: 432, gain: 0.3, beatHz: 6, mode: 'pure', wave: 'sine' }

it('separates binaural carriers and ramps changes from the current value', () => {
  const { mixer, gains, sources, ctx } = graph()
  mixer.add({ ...layer, mode: 'binaural' })
  expect(sources.map(s => s.frequency.value)).toEqual([432,438])
  expect(gains[1].connect.mock.calls[0][2]).toBe(0)
  expect(gains[2].connect.mock.calls[0][2]).toBe(1)
  expect(gains[0].gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.3,1.06)
  ctx.currentTime = 2
  mixer.update('a',{hz: 440, beatHz: 8})
  expect(sources[1].frequency.linearRampToValueAtTime).toHaveBeenCalledWith(448,2.06)
  mixer.remove('a')
  expect(gains[0].gain.cancelAndHoldAtTime).toHaveBeenCalledWith(2)
  expect(gains[0].gain.linearRampToValueAtTime).toHaveBeenCalledWith(0,2.06)
  sources.forEach(s => expect(s.stop).toHaveBeenCalledWith(2.06))
})

it('crossfades waveform changes, modulates pulse gain and fades every source', () => {
  const { mixer, sources, gains } = graph()
  mixer.add(layer)
  mixer.update('a', {wave:'triangle',mode:'pulse'})
  expect(sources[0].stop).toHaveBeenCalledWith(1.06)
  expect(sources[2].frequency.value).toBe(6)
  expect(gains[2].gain.value).toBe(0.5)
  expect(gains[3].connect).toHaveBeenCalledWith(gains[2].gain)
  mixer.fadeOut(3)
  sources.slice(1).forEach(s => expect(s.stop).toHaveBeenCalledWith(4))
})

it('limits summed amplitude and caps layers at twelve', () => {
  const { mixer, limiter } = graph()
  for (let i = 0; i < 12; i++) mixer.add({...layer,id:String(i)})
  expect(() => mixer.add(layer)).toThrow(RangeError)
  expect(limiter.curve.length).toBeGreaterThan(1)
  expect(limiter.curve.every(v => Math.abs(v) < 0.89)).toBe(true)
  mixer.remove('2')
  mixer.add(layer)
})
