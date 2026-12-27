export interface ToneLayer {
  id: string
  hz: number
  wave: Exclude<OscillatorType, 'custom'>
  gain: number
  mode: 'pure' | 'binaural' | 'pulse'
  beatHz: number
}

const ramp = 0.06

/** Freezes a moving value where it is. Firefox has no cancelAndHoldAtTime. */
export function hold(param: AudioParam, time: number) {
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(time)
  else { const value = param.value; param.cancelScheduledValues(time); param.setValueAtTime(value, time) }
}

function makeLayer(ctx: BaseAudioContext, master: AudioNode, spec: ToneLayer) {
  const now = ctx.currentTime
  const volume = ctx.createGain()
  volume.connect(master)
  volume.gain.value = 0
  const sources: OscillatorNode[] = []
  function oscillator(hz: number, type: ToneLayer['wave'], target: AudioNode) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = hz
    osc.connect(target)
    sources.push(osc)
    return osc
  }

  const carriers: OscillatorNode[] = []
  let modulator: OscillatorNode | undefined
  if (spec.mode === 'binaural') {
    const merger = ctx.createChannelMerger(2)
    merger.connect(volume)
    for (let i = 0; i < 2; i++) {
      const ear = ctx.createGain()
      ear.connect(merger, 0, i)
      carriers.push(oscillator(spec.hz + i * spec.beatHz, spec.wave, ear))
    }
  } else if (spec.mode === 'pulse') {
    // Keep modulation unipolar so the envelope never inverts the carrier.
    const pulse = ctx.createGain(), depth = ctx.createGain()
    pulse.gain.value = depth.gain.value = 0.5
    depth.connect(pulse.gain)
    pulse.connect(volume)
    carriers.push(oscillator(spec.hz, spec.wave, pulse))
    modulator = oscillator(spec.beatHz, 'sine', depth)
  } else {
    carriers.push(oscillator(spec.hz, spec.wave, volume))
  }
  for (const source of sources) source.start(now)
  volume.gain.setValueAtTime(0, now).linearRampToValueAtTime(spec.gain, now + ramp)
  function move(param: AudioParam, value: number, time: number, duration = ramp) {
    hold(param, time)
    param.linearRampToValueAtTime(value, time + duration)
  }
  return {
    spec,
    change(next: ToneLayer, time: number) {
      carriers.forEach((osc, i) => move(osc.frequency, next.hz + i * next.beatHz, time))
      if (modulator) move(modulator.frequency, next.beatHz, time)
      move(volume.gain, next.gain, time)
      this.spec = next
    },
    release(time: number, duration = ramp) {
      move(volume.gain, 0, time, duration)
      for (const source of sources) source.stop(time + duration)
      sources[0].onended = () => volume.disconnect()
    },
  }
}

export class ToneMixer {
  private readonly layers = new Map<string, ReturnType<typeof makeLayer>>()
  private readonly master: WaveShaperNode

  constructor(private readonly ctx: BaseAudioContext) {
    this.master = ctx.createWaveShaper()
    // Symmetric soft limiter with a bounded output even for coherent layers.
    this.master.curve = Float32Array.from({ length: 4097 }, (_, i) => 0.88 * Math.tanh((i / 2048 - 1) / 0.88))
    this.master.connect(ctx.destination)
  }

  add(layer: ToneLayer) {
    if (this.layers.has(layer.id)) throw new Error('Duplicate layer')
    if (this.layers.size >= 12) throw new RangeError('At most 12 layers')
    this.layers.set(layer.id, makeLayer(this.ctx, this.master, { ...layer }))
  }

  update(id: string, patch: Partial<Omit<ToneLayer, 'id'>>) {
    const current = this.layers.get(id)
    if (!current) return
    const next = { ...current.spec, ...patch, id }
    if (next.wave !== current.spec.wave || next.mode !== current.spec.mode) {
      const replacement = makeLayer(this.ctx, this.master, next)
      current.release(this.ctx.currentTime)
      this.layers.set(id, replacement)
    } else current.change(next, this.ctx.currentTime)
  }

  remove(id: string) {
    this.layers.get(id)?.release(this.ctx.currentTime)
    this.layers.delete(id)
  }

  fadeOut(seconds: number) {
    const time = this.ctx.currentTime
    for (const layer of this.layers.values()) layer.release(time, Math.max(ramp, seconds))
    this.layers.clear()
  }
}
