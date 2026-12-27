import { hold } from './tones'
import { renderOffline, synth, type Piece } from './ambient-synth'
export { PIECES, renderOffline, type Piece } from './ambient-synth'

/** The pieces are written quietly (peaks near 0.45); this brings them to the level of ordinary music. */
const LOUD = 1.7

type Stereo = ReturnType<typeof renderOffline>

export function playAmbient(ctx: BaseAudioContext, piece: number | Piece, seed?: number) {
  const rate = ctx.sampleRate
  const offlineFrames = 'length' in ctx && typeof ctx.length === 'number' ? ctx.length : 0
  const gain = ctx.createGain()
  if (!offlineFrames) gain.gain.value = LOUD
  gain.connect(ctx.destination)
  const active = new Set<AudioBufferSourceNode>()
  let next = 0, stopped = false
  let timer: ReturnType<typeof setInterval> | undefined
  let worker: Worker | undefined

  function queue(channels: Stereo) {
    const buffer = ctx.createBuffer(2, channels[0].length, rate)
    channels.forEach((channel, i) => buffer.getChannelData(i).set(channel))
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(gain)
    if (!offlineFrames && (!next || next < ctx.currentTime)) {
      // Resume gently if the OS suspended the renderer longer than the reserve.
      if (next) {
        gain.gain.setValueAtTime(0, ctx.currentTime).linearRampToValueAtTime(LOUD, ctx.currentTime + 0.2)
      }
      next = ctx.currentTime + 0.05
    }
    active.add(source)
    source.onended = () => {
      source.disconnect()
      active.delete(source)
      if (!active.size && (stopped || offlineFrames)) gain.disconnect()
    }
    source.start(next)
    next += buffer.duration
  }

  function stop(seconds = 1) {
    if (stopped) return
    stopped = true
    clearInterval(timer)
    worker?.terminate()
    const now = ctx.currentTime
    const end = now + Math.max(seconds, 0.06)
    hold(gain.gain, now)
    gain.gain.linearRampToValueAtTime(0, end)
    for (const source of active) source.stop(end)
    if (!active.size) gain.disconnect()
  }

  // Allow for a full minute between background timer callbacks. Keep at
  // most one render in flight, including during context suspension.
  const frames = rate * 4
  let busy = false
  function needsBlock() {
    if (ctx.state === 'closed') stop()
    return !stopped && !busy && next - ctx.currentTime < 72
  }
  function request() {
    if (needsBlock()) {
      busy = true
      worker?.postMessage(frames)
    }
  }
  function localPlayback() {
    const render = synth(piece, rate, seed)
    const tick = () => { if (needsBlock()) queue(render(frames)) }
    tick()
    if (!stopped) timer = setInterval(tick, 250)
  }
  if (offlineFrames) {
    queue(renderOffline(piece, offlineFrames / rate, rate, seed))
  } else if (typeof Worker === 'undefined') {
    localPlayback()
  } else {
    try {
      worker = new Worker(new URL('./ambient-worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<Stereo | null>) => {
        if (stopped) return
        if (data) {
          busy = false
          queue(data)
        }
        request()
      }
      worker.onerror = () => {
        worker?.terminate()
        if (next || stopped) return stop()
        busy = false
        localPlayback()
      }
      worker.postMessage({ piece, rate, seed })
      request()
    } catch {
      worker?.terminate()
      localPlayback()
    }
  }
  return { stop }
}
