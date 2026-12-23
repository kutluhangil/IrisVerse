import workletUrl from './worklet.ts?worker&url'
import type { EarMessage } from './ear.ts'
import type { WorkletCommand } from './worklet.ts'
import { closeMic } from '../core/mic.ts'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'

/**
 * Plays a user-dropped MP3/WAV/OGG/M4A file while piping it live through the
 * exact same AudioWorklet Ear DSP so the eye, nebula, planets and black hole
 * react in real time to any song.
 */
class MusicPlayer {
  private ctx?: AudioContext
  private audio?: HTMLAudioElement
  private source?: MediaElementAudioSourceNode
  private node?: AudioWorkletNode
  private url?: string

  async load(file: File) {
    this.stop()
    closeMic()
    session.demo.stop()
    set({ demo: false })

    const url = (this.url = URL.createObjectURL(file))
    const audio = (this.audio = new Audio(url))
    audio.crossOrigin = 'anonymous'
    audio.loop = true

    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
    const current = () => this.ctx === ctx
    try {
      await Promise.all([ctx.audioWorklet.addModule(workletUrl), ctx.resume()])
      if (!current()) return
      const source = (this.source = ctx.createMediaElementSource(audio))
      const node = (this.node = new AudioWorkletNode(ctx, 'irisverse-ear', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: 'explicit',
      }))
      node.port.onmessage = ({ data }: MessageEvent<EarMessage>) => {
        if (!current()) return
        if (data.type === 'hit') {
          session.hits++
          session.lastHit = data.kind
          session.reactor.hit(data.kind, data.level)
        } else {
          session.hearing = data
        }
      }
      source.connect(ctx.destination)
      source.connect(node)
      await audio.play()
      if (!current()) return
      session.musicLive = true
      const cleanName = file.name.replace(/\.[^.]+$/, '')
      set({ music: { playing: true, paused: false, name: cleanName } })
    } catch {
      this.stop()
    }
  }

  togglePause() {
    if (!this.audio || !this.ctx) return
    if (this.audio.paused) {
      void this.ctx.resume()
      void this.audio.play()
      session.musicLive = true
      set({ music: { ...get().music, paused: false } })
    } else {
      this.audio.pause()
      session.musicLive = false
      session.hearing = undefined
      set({ music: { ...get().music, paused: true } })
    }
  }

  stop() {
    const { ctx, audio, source, node, url } = this
    this.ctx = this.audio = this.source = this.node = this.url = undefined
    session.musicLive = false
    if (!session.micLive) session.hearing = undefined
    if (node) {
      node.port.postMessage('stop' satisfies WorkletCommand)
      node.port.onmessage = null
      node.disconnect()
      node.port.close()
    }
    source?.disconnect()
    if (audio) {
      audio.pause()
      audio.src = ''
    }
    if (url) URL.revokeObjectURL(url)
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
    if (get().music.playing) set({ music: { playing: false, paused: false, name: '' } })
  }
}

export const musicPlayer = new MusicPlayer()
