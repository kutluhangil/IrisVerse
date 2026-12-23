import { realms } from '../core/realms.ts'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'
import { shared } from '../core/uniforms.ts'

/**
 * Optional procedural Web Audio cosmic soundscape.
 * Strictly lazy: creates its AudioContext only when enabled and closes it on stop/pagehide.
 */
class CosmicSynth {
  private ctx?: AudioContext
  private master?: GainNode
  private filter?: BiquadFilterNode
  private panner?: StereoPannerNode
  private subOsc?: OscillatorNode
  private subGain?: GainNode
  private padOscs: OscillatorNode[] = []
  private padGain?: GainNode
  private windGain?: GainNode
  private windFilter?: BiquadFilterNode
  private delaySend?: GainNode
  private active = false

  get live() {
    return this.active
  }

  start() {
    if (this.active) return
    const ctx = (this.ctx = new AudioContext())
    this.active = true
    void ctx.resume()

    const master = (this.master = ctx.createGain())
    master.gain.value = 0.0001
    const filter = (this.filter = ctx.createBiquadFilter())
    filter.type = 'lowpass'
    filter.frequency.value = 420
    filter.Q.value = 1.2
    const panner = (this.panner = ctx.createStereoPanner())
    panner.pan.value = 0

    // Lush algorithmic stereo cosmic delay network.
    const delaySend = (this.delaySend = ctx.createGain())
    delaySend.gain.value = 0.42
    const dL = ctx.createDelay(1.0)
    const dR = ctx.createDelay(1.0)
    dL.delayTime.value = 0.34
    dR.delayTime.value = 0.49
    const fbL = ctx.createGain()
    const fbR = ctx.createGain()
    fbL.gain.value = 0.38
    fbR.gain.value = 0.36
    const damp = ctx.createBiquadFilter()
    damp.type = 'lowpass'
    damp.frequency.value = 1400
    const panL = ctx.createStereoPanner()
    const panR = ctx.createStereoPanner()
    panL.pan.value = -0.75
    panR.pan.value = 0.75

    filter.connect(panner)
    panner.connect(master)
    filter.connect(delaySend)
    delaySend.connect(dL)
    delaySend.connect(dR)
    dL.connect(panL).connect(master)
    dR.connect(panR).connect(master)
    dL.connect(fbL).connect(damp).connect(dR)
    dR.connect(fbR).connect(dL)
    master.connect(ctx.destination)

    // Deep sub-bass core drone (tuned to active eye realm).
    const audio = realms[get().eye].audio
    const subOsc = (this.subOsc = ctx.createOscillator())
    subOsc.type = 'sine'
    subOsc.frequency.value = audio.sub
    const subGain = (this.subGain = ctx.createGain())
    subGain.gain.value = 0.24
    subOsc.connect(subGain).connect(filter)
    subOsc.start()

    // 3-voice harmonic planetary pad.
    const padGain = (this.padGain = ctx.createGain())
    padGain.gain.value = 0.08
    padGain.connect(filter)
    this.padOscs = audio.chords.space.map((freq, i) => {
      const osc = ctx.createOscillator()
      osc.type = i === 0 ? 'triangle' : 'sine'
      osc.frequency.value = freq
      osc.detune.value = (i - 1) * 5
      osc.connect(padGain)
      osc.start()
      return osc
    })

    // Filtered noise bed for passage whoosh & Ember volcanic rumble.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const ch = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < ch.length; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04
      ch[i] = last * 3.2
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    noise.loop = true
    const windFilter = (this.windFilter = ctx.createBiquadFilter())
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 180
    windFilter.Q.value = 0.9
    const windGain = (this.windGain = ctx.createGain())
    windGain.gain.value = 0.02
    noise.connect(windFilter).connect(windGain).connect(filter)
    noise.start()

    set({ soundscape: true })
  }

  /** Updates harmonic character, black-hole depth, stereo pan and echo-safe ducking every frame. */
  update() {
    if (!this.active || !this.ctx || !this.master || !this.filter || !this.panner || !this.subGain || !this.padGain || !this.windGain || !this.windFilter) return
    const now = this.ctx.currentTime
    const p = session.progress
    const focus = get().planet
    const cosmos = Math.max(0, Math.min(1, (p - 0.35) / 0.45))

    // Auto-duck when live microphone is active so speaker output never feeds back into the mic.
    const duck = session.micLive ? 0.14 : session.musicLive ? 0.25 : 1.0
    const baseGain = (0.14 + cosmos * 0.12) * duck
    this.master.gain.setTargetAtTime(baseGain, now, 0.25)

    // Open filter brightness with depth, voice energy, active eye realm and planet character.
    const audio = realms[get().eye].audio
    const chord = audio.chords[focus ?? 'space']
    this.padOscs.forEach((osc, i) => osc.frequency.setTargetAtTime(chord[i], now, 0.85))

    const brightBoost = focus === 'mirror' ? 680 : focus === 'viridian' ? 420 : focus === 'ember' ? -110 : focus === 'core' ? -160 : 120
    const cutoff = Math.max(140, 240 + cosmos * 480 + brightBoost + session.reactor.level * 520 + shared.uScrollSpeed.value * 900)
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.18)

    // Deepen sub-bass as the visitor nears the core.
    const holeDepth = focus === 'core' ? 0.42 : 0.14 + Math.max(0, (p - 0.65) / 0.35) * 0.24
    this.subGain.gain.setTargetAtTime(holeDepth, now, 0.35)
    this.subOsc?.frequency.setTargetAtTime(focus === 'ember' ? audio.sub * 1.22 : audio.sub, now, 0.6)

    // Passage wind whoosh & Ember volcanic rumble.
    const whoosh = Math.min(0.28, shared.uScrollSpeed.value * 0.45 + (focus === 'ember' ? 0.09 : 0.015))
    this.windGain.gain.setTargetAtTime(whoosh, now, 0.12)
    this.windFilter.frequency.setTargetAtTime(focus === 'ember' ? 95 : 220 + shared.uScrollSpeed.value * 820, now, 0.15)

    // Gentle stereo pan following pointer/orbit movement.
    const pan = Math.max(-0.65, Math.min(0.65, session.pointer.x * 0.35 + Math.sin(session.orbit.yaw) * 0.25))
    this.panner.pan.setTargetAtTime(pan, now, 0.25)
  }

  /** Delicate crystalline chime on space touch ripples or Echo harmonic pulse. */
  chime(bright = 0.5) {
    if (!this.active || !this.ctx || !this.delaySend) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    const notes = realms[get().eye].audio.chimes
    const freq = notes[Math.min(notes.length - 1, Math.floor(bright * notes.length))]
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)
    env.gain.setValueAtTime(0.0001, now)
    env.gain.exponentialRampToValueAtTime(0.11, now + 0.02)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.4)
    osc.connect(env).connect(this.delaySend)
    osc.start(now)
    osc.stop(now + 1.45)
  }

  toggle() {
    if (this.active) this.stop()
    else this.start()
  }

  stop() {
    const ctx = this.ctx
    this.active = false
    this.ctx = this.master = this.filter = this.panner = this.subOsc = this.subGain = this.padGain = this.windGain = this.windFilter = this.delaySend = undefined
    this.padOscs = []
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
    if (get().soundscape) set({ soundscape: false })
  }
}

export const soundscape = new CosmicSynth()
