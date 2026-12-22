import workletUrl from './worklet.ts?worker&url'
import type { EarMessage } from './ear.ts'
import type { WorkletCommand } from './worklet.ts'

export type MicError = 'denied' | 'missing' | 'busy' | 'insecure' | 'unsupported' | 'embedded' | 'failed'
export class MicFailure extends Error {
  readonly reason: MicError
  constructor(reason: MicError) {
    super(reason)
    this.reason = reason
  }
}
function reasonFor(error: unknown): MicError {
  const name = error instanceof DOMException || error instanceof Error ? error.name : ''
  // Pages shown inside another app often cannot ask for a microphone at all.
  if (name === 'NotAllowedError' || name === 'SecurityError') return /Electron\/|Claude\//.test(navigator.userAgent) ? 'embedded' : 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy'
  return 'failed'
}

/**
 * Owns one microphone session. Every await checks that the session is still
 * the current one, so closing the mic while the permission prompt is open
 * releases the stream as soon as the browser hands it over.
 */
export class AudioEngine {
  private context?: AudioContext
  private stream?: MediaStream
  private source?: MediaStreamAudioSourceNode
  private node?: AudioWorkletNode
  /** The input that is really open, which may differ from the one asked for. */
  input: { id: string; label: string } = { id: '', label: '' }
  private onMessage: (message: EarMessage) => void
  private onLost: () => void

  constructor(onMessage: (message: EarMessage) => void, onLost: () => void) {
    this.onMessage = onMessage
    this.onLost = onLost
  }

  get live() {
    return !!this.stream?.active && !!this.node
  }

  /** Resolves true once audio is flowing, or false if stop() was called first. */
  async start(deviceId?: string): Promise<boolean> {
    this.stop()
    if (!window.isSecureContext) throw new MicFailure('insecure')
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined')
      throw new MicFailure('unsupported')
    const context = (this.context = new AudioContext({ latencyHint: 'interactive' }))
    const current = () => this.context === context
    const ask = (id?: string) =>
      navigator.mediaDevices.getUserMedia({
        // Browser speech processing would flatten claps and pump the noise floor.
        audio: {
          deviceId: id ? { exact: id } : undefined,
          channelCount: 1,
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false,
        },
      })
    try {
      const [stream] = await Promise.all([
        ask(deviceId)
          .catch((error: unknown) => {
            // A remembered microphone may be unplugged by now. Any other will do.
            if (deviceId && current() && reasonFor(error) === 'missing') return ask()
            throw error
          })
          .then((stream) => {
            if (current()) this.stream = stream
            else for (const track of stream.getTracks()) track.stop()
            return stream
          }),
        context.audioWorklet.addModule(workletUrl),
        context.resume(),
      ])
      if (!current()) return false
      const lost = () => {
        if (!current()) return
        this.stop()
        this.onLost()
      }
      for (const track of stream.getTracks()) track.onended = lost
      const [track] = stream.getAudioTracks()
      this.input = { id: track.getSettings().deviceId ?? '', label: track.label }
      const node = (this.node = new AudioWorkletNode(context, 'irisverse-ear', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: 'explicit',
      }))
      node.onprocessorerror = lost
      node.port.onmessage = ({ data }: MessageEvent<EarMessage>) => {
        if (current()) this.onMessage(data)
      }
      this.source = context.createMediaStreamSource(stream)
      this.source.connect(node)
      // The processor writes nothing, so this keeps it running in silence.
      node.connect(context.destination)
      return true
    } catch (error) {
      if (!current()) return false
      this.stop()
      throw new MicFailure(reasonFor(error))
    }
  }

  send(command: WorkletCommand) {
    this.node?.port.postMessage(command)
  }

  stop() {
    const { context, node, stream, source } = this
    this.context = this.node = this.stream = this.source = undefined
    if (node) {
      node.port.postMessage('stop' satisfies WorkletCommand)
      node.port.onmessage = null
      node.onprocessorerror = null
      node.disconnect()
      node.port.close()
    }
    source?.disconnect()
    for (const track of stream?.getTracks() ?? []) {
      track.onended = null
      track.stop()
    }
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
}
