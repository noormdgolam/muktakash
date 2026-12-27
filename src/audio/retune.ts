/// <reference types="node" />
// Longer analysis windows and overlapping 25 ms hops keep narrow peaks within one cent.
const config = { blockMs: 300, intervalMs: 25, splitComputation: false }
type Progress = (fraction: number) => void
type Segment = { active: boolean, input: number, output: number, rate: number, semitones: number }

function validate(channels: Float32Array[], rate: number) {
  if (!Number.isInteger(rate) || rate <= 0 || !channels.length ||
      channels.some(c => c.length !== channels[0].length)) throw new RangeError('Invalid channel layout or sample rate')
  return channels[0].length
}

// Node has no AudioWorkletGlobalScope. Load the package's UMD worklet in an
// isolated realm per render, with a synchronous message port and a sample clock.
async function renderNode(channels: Float32Array[], sampleRate: number, segment: Segment, progress: Progress) {
  const builtin = (name: string) => import(/* @vite-ignore */ name)
  const { createRequire }: typeof import('node:module') = await builtin('node:module')
  const { readFileSync }: typeof import('node:fs') = await builtin('node:fs')
  const { runInNewContext }: typeof import('node:vm') = await builtin('node:vm')
  const path = createRequire(import.meta.url).resolve('signalsmith-stretch')
  const output = channels.map(c => new Float32Array(c.length))
  let ready!: () => void
  const initialized = new Promise<void>(resolve => { ready = resolve })
  const port = {
    postMessage([id]: unknown[]) { if (id === 'ready') ready() },
    onmessage(_event: {data: unknown[]}) {},
  }
  interface Processor { process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean }
  let processor!: Processor
  const scope = {
    sampleRate, currentTime: 0, console, atob, TextDecoder,
    AudioWorkletProcessor: class { port = port },
    registerProcessor(_name: string, Type: new (options: AudioWorkletNodeOptions) => Processor) {
      processor = new Type({ numberOfOutputs: 1, outputChannelCount: [channels.length] })
    },
  }
  runInNewContext(readFileSync(path, 'utf8'), scope)
  await initialized
  port.onmessage({ data: [0, 'configure', config] })
  port.onmessage({ data: [1, 'addBuffers', channels] })
  port.onmessage({ data: [2, 'schedule', segment] })
  const length = output[0].length
  for (let i = 0; i < length; i += 128) {
    scope.currentTime = i / sampleRate
    processor.process([[]], [output.map(c => c.subarray(i, i + 128))])
    if (i && i % 16384 === 0) progress(i / length)
  }
  return output
}

export async function retune(channels: Float32Array[], sampleRate: number, from = 440, to = 432,
                             onProgress: Progress = () => {}) {
  const length = validate(channels, sampleRate)
  const semitones = 12 * Math.log2(to / from)
  if (!(from > 0 && Number.isFinite(semitones))) throw new RangeError('Invalid tuning')
  onProgress(0)
  const segment = { active: true, input: 0, output: 0, rate: 1, semitones }
  let result: Float32Array[]
  if (!length || from === to) {
    result = channels.map(c => c.slice())
  } else if (typeof OfflineAudioContext === 'undefined') {
    result = await renderNode(channels, sampleRate, segment, onProgress)
  } else {
    const { default: stretch } = await import('signalsmith-stretch')
    // Load the original worklet as an asset. Bundlers can otherwise hoist
    // helpers out of the function that the package serializes for addModule.
    const { default: moduleUrl } = await import('signalsmith-stretch?url')
    stretch.moduleUrl = moduleUrl
    const ctx = new OfflineAudioContext(channels.length, length, sampleRate)
    const node = await stretch(ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [channels.length] })
    node.connect(ctx.destination)
    let rendering = true
    try {
      await node.configure(config)
      await node.addBuffers(channels)
      await node.setUpdateInterval(0.25, () => {
        if (rendering) onProgress(Math.min(0.99, ctx.currentTime * sampleRate / length))
      })
      await node.schedule(segment)
      const buffer = await ctx.startRendering()
      result = channels.map((_, i) => buffer.getChannelData(i))
    } finally {
      rendering = false
      node.disconnect()
      node.port.close()
    }
  }
  onProgress(1)
  return result
}

export function encodeWav(channels: Float32Array[], sampleRate: number): Blob {
  const length = validate(channels, sampleRate)
  const stride = channels.length * 2
  const bytes = length * stride
  if (bytes > 0xffffffff - 36 || stride > 65535 || stride * sampleRate > 0xffffffff) {
    throw new RangeError('Audio exceeds PCM WAV limits')
  }
  const view = new DataView(new ArrayBuffer(44 + bytes))
  function tag(at: number, value: string) {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i))
  }
  tag(0, 'RIFF')
  view.setUint32(4, 36 + bytes, true)
  tag(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels.length, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * stride, true)
  view.setUint16(32, stride, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, bytes, true)
  let offset = 44
  for (let i = 0; i < length; i++) {
    for (const channel of channels) {
      const x = Math.max(-1, Math.min(1, channel[i]))
      view.setInt16(offset, Math.round(x * (x < 0 ? 32768 : 32767)), true)
      offset += 2
    }
  }
  return new Blob([view.buffer], { type: 'audio/wav' })
}
