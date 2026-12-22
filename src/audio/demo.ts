import type { HitKind } from './ear.ts'

export type DemoVoice = 'soft' | 'loud'
export interface VoiceFrame {
  level: number
  loud: number
  speaking: boolean
  bands: [number, number, number]
  bright: number
}
interface Syllable {
  start: number
  length: number
  gain: number
  bright: number
}
export type Cue = { at: number; voice: DemoVoice; seconds: number } | { at: number; hit: HitKind }

/** A 16 second scene that shows every reaction once, then repeats. */
export const showcase: readonly Cue[] = [
  { at: 0.6, voice: 'soft', seconds: 2.6 },
  { at: 4.4, hit: 'snap' },
  { at: 6.0, voice: 'loud', seconds: 2.4 },
  { at: 9.6, hit: 'clap' },
  { at: 11.8, voice: 'soft', seconds: 1.8 },
  { at: 14.4, hit: 'snap' },
]
export const showcaseLength = 16.5

/** Simulated input that enters the scene at the same point as the microphone. */
export class Demo {
  private time = 0
  private syllables: Syllable[] = []
  private until = 0
  private kind: DemoVoice = 'soft'
  private loop = false
  private cue = 0
  private origin = 0
  private random: () => number
  private onHit: (kind: HitKind, level: number) => void

  constructor(onHit: (kind: HitKind, level: number) => void, random: () => number = Math.random) {
    this.onHit = onHit
    this.random = random
  }
  get busy() {
    return this.loop || this.time < this.until + 0.4
  }
  get looping() {
    return this.loop
  }

  say(kind: DemoVoice, seconds = 2.4) {
    this.kind = kind
    this.until = this.time + seconds
    this.syllables = []
    let t = this.time + 0.02
    while (t < this.until) {
      const length = 0.11 + this.random() * 0.14
      this.syllables.push({
        start: t,
        length,
        gain: 0.55 + this.random() * 0.45,
        bright: this.random(),
      })
      // Words, with an occasional breath between them.
      t += length + (this.random() < 0.28 ? 0.13 + this.random() * 0.12 : 0.025)
    }
  }
  hit(kind: HitKind) {
    this.onHit(kind, kind === 'clap' ? 0.85 : 0.75)
  }
  play(on: boolean) {
    this.loop = on
    this.cue = 0
    this.origin = this.time
    if (!on) this.until = Math.min(this.until, this.time)
  }
  stop() {
    this.loop = false
    this.until = this.time - 1
    this.syllables = []
  }

  step(dt: number): VoiceFrame {
    this.time += dt
    if (this.loop) {
      const local = this.time - this.origin
      while (this.cue < showcase.length && showcase[this.cue].at <= local) {
        const cue = showcase[this.cue++]
        if ('hit' in cue) this.hit(cue.hit)
        else this.say(cue.voice, cue.seconds)
      }
      if (local > showcaseLength) {
        this.origin = this.time
        this.cue = 0
      }
    }
    const loud = this.kind === 'loud'
    let level = 0
    let bright = 0.4
    if (this.time < this.until) {
      for (const s of this.syllables) {
        const t = (this.time - s.start) / s.length
        if (t < 0 || t > 1) continue
        const envelope = Math.min(1, t / 0.18) * Math.min(1, (1 - t) / 0.45)
        if (envelope * s.gain > level) {
          level = envelope * s.gain
          bright = s.bright
        }
      }
    }
    const drive = level * (loud ? 1 : 0.7)
    return {
      level: drive,
      loud: loud ? level * 0.95 : 0,
      speaking: this.time < this.until,
      bands: [drive * (1.05 - bright * 0.75), drive * 0.9, drive * (0.15 + bright * 0.95)],
      bright: 0.2 + bright * 0.6,
    }
  }
}
