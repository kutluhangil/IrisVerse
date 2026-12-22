import { Ear } from './ear.ts'

declare const sampleRate: number
declare const registerProcessor: (name: string, ctor: unknown) => void
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
export type WorkletCommand = 'calibrate' | 'cancel' | 'reset' | 'stop'

/**
 * Runs the whole analysis on the audio thread. A slow frame on the GPU cannot
 * delay or drop a clap, and no PCM ever crosses to the page.
 */
class EarProcessor extends AudioWorkletProcessor {
  private ear: Ear
  private alive = true
  constructor() {
    super()
    const listen = () => new Ear(sampleRate, (message) => this.port.postMessage(message))
    this.ear = listen()
    this.port.onmessage = ({ data }: MessageEvent<WorkletCommand>) => {
      if (data === 'calibrate') this.ear.calibrate()
      else if (data === 'cancel') this.ear.cancelCalibration()
      else if (data === 'reset') this.ear = listen()
      else this.alive = false
    }
  }
  process(inputs: Float32Array[][]) {
    const mono = inputs[0]?.[0]
    if (mono) this.ear.process(mono)
    return this.alive
  }
}
registerProcessor('irisverse-ear', EarProcessor)
