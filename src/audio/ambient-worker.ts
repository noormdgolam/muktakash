import { synth, type Piece } from './ambient-synth'

interface Setup { piece: number | Piece, rate: number, seed?: number }

// A dedicated timer keeps requesting clock checks when the page is hidden.
// Only the context clock determines whether another block is needed.
let render: ReturnType<typeof synth>
self.onmessage = ({ data }: MessageEvent<Setup | number>) => {
  if (typeof data !== 'number') {
    render = synth(data.piece, data.rate, data.seed)
    setInterval(() => self.postMessage(null), 1000)
    return
  }
  const channels = render(data)
  self.postMessage(channels, { transfer: channels.map(c => c.buffer) })
}
