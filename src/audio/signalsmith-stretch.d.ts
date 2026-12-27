declare module 'signalsmith-stretch' {
  interface StretchNode extends AudioWorkletNode {
    configure(options: { blockMs: number, intervalMs: number, splitComputation: boolean }): Promise<void>
    addBuffers(channels: Float32Array[]): Promise<number>
    schedule(segment: { active: boolean, input: number, output: number, rate: number, semitones: number }): Promise<unknown>
    setUpdateInterval(seconds: number, callback: (time: number) => void): Promise<unknown>
  }
  const stretch: {
    (context: BaseAudioContext, options: AudioWorkletNodeOptions): Promise<StretchNode>
    moduleUrl?: string
  }
  export default stretch
}
