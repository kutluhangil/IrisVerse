import type { HitKind } from '../audio/ear.ts'
import type { VoiceFrame } from '../audio/demo.ts'
import { Spring, approach, clamp, follow, smoothstep } from './math.ts'

export type WaveKind = 'voice' | HitKind | 'touch'
export interface Wave {
  /** Seconds since it started. Negative means the slot is free. */
  age: number
  strength: number
  kind: WaveKind
  life: number
}
export const WAVES = 6
const lifetimes: Record<WaveKind, number> = { voice: 1.7, snap: 1.5, clap: 2.8, beat: 1.4, touch: 1.8 }
/** Order used by the shaders to tell waves apart. */
export const waveCode: Record<WaveKind, number> = { voice: 0, snap: 1, clap: 2, beat: 3, touch: 4 }
export const restPupil = 107 / 480

/**
 * Turns what is heard into motion. It has no access to scroll or navigation:
 * sound changes how the scene looks, never where the visitor is.
 */
export class Reactor {
  level = 0
  loud = 0
  bright = 0.4
  readonly bands: [number, number, number] = [0, 0, 0]
  /** Golden flash from a snap. */
  snap = 0
  /** Shock from a clap. */
  punch = 0
  /** Camera trauma. */
  shake = 0
  /** True for one step, a moment after a clap: time for a reflexive blink. */
  flinch = false
  /** Distance travelled by light along the fibres. Speeds up with the voice. */
  flow = 0
  /** Slowly collected excitement of the cosmic particles. */
  charge = 0
  speaking = false
  readonly waves: Wave[] = Array.from({ length: WAVES }, () => ({
    age: -1,
    strength: 0,
    kind: 'voice',
    life: 1,
  }))
  private pupilSpring = new Spring(restPupil)
  private input: VoiceFrame = { level: 0, loud: 0, speaking: false, bands: [0, 0, 0], bright: 0.4 }
  private base = 0
  private sinceWave = 1
  private flinchIn = -1
  private time = 0

  get pupil() {
    return this.pupilSpring.value
  }
  feed(frame: VoiceFrame) {
    this.input = frame
  }
  hush() {
    this.input = { level: 0, loud: 0, speaking: false, bands: [0, 0, 0], bright: 0.4 }
  }

  emit(kind: WaveKind, strength: number) {
    // Reuse a free slot, else the oldest wave that is not a clap.
    let slot = this.waves.find((w) => w.age < 0)
    slot ??= this.waves
      .filter((w) => w.kind !== 'clap' || kind === 'clap')
      .reduce<Wave | undefined>((a, b) => (!a || b.age / b.life > a.age / a.life ? b : a), undefined)
    if (!slot) return
    slot.age = 0
    slot.kind = kind
    slot.strength = clamp(strength)
    slot.life = lifetimes[kind]
  }

  hit(kind: HitKind, level: number) {
    const force = clamp(level)
    if (kind === 'snap') {
      this.snap = Math.max(this.snap, 0.7 + 0.3 * force)
      this.emit('snap', 0.65 + 0.35 * force)
    } else if (kind === 'clap') {
      this.punch = Math.max(this.punch, 0.72 + 0.28 * force)
      this.shake = Math.min(1, this.shake + 0.6 + 0.4 * force)
      this.charge = 1
      // Late enough for the shock to be seen crossing the iris first.
      this.flinchIn = 0.5
      this.emit('clap', 0.75 + 0.25 * force)
    } else {
      this.charge = Math.min(1, this.charge + 0.2)
      this.emit('beat', 0.3 + 0.5 * force)
    }
  }

  step(dt: number) {
    this.time += dt
    const { input } = this
    this.speaking = input.speaking
    this.level = follow(this.level, input.level, 0.045, 0.34, dt)
    this.loud = follow(this.loud, input.loud, 0.07, 0.5, dt)
    this.bright = approach(this.bright, input.bright, 0.09, dt)
    for (let i = 0; i < 3; i++)
      this.bands[i] = follow(this.bands[i], input.bands[i], 0.03, 0.24 - i * 0.05, dt)

    // A raised voice sends a wave outwards on each strong syllable.
    this.sinceWave += dt
    this.base = approach(this.base, this.level, 0.26, dt)
    if (this.loud > 0.18 && this.level > this.base + 0.05 && this.sinceWave > 0.24) {
      this.sinceWave = 0
      this.emit('voice', 0.3 + 0.7 * this.loud)
    }
    for (const wave of this.waves) {
      if (wave.age < 0) continue
      wave.age += dt
      if (wave.age > wave.life) wave.age = -1
    }
    this.snap = approach(this.snap, 0, 0.26, dt)
    this.punch = approach(this.punch, 0, 0.55, dt)
    this.shake = Math.max(0, this.shake - dt * 1.5)
    this.charge = follow(this.charge, this.level * 0.45 + this.loud * 0.4, 0.2, 1.8, dt)
    this.flinch = false
    if (this.flinchIn >= 0) {
      this.flinchIn -= dt
      this.flinch = this.flinchIn < 0
    }
    this.flow += dt * (0.1 + this.level * 0.9 + this.loud * 1.5)

    // Pupils are never quite still. The unrest fades while they are driven.
    const unrest =
      (Math.sin(this.time * 1.9) + Math.sin(this.time * 3.13 + 1) * 0.6) * 0.0022 * (1 - this.level)
    const target =
      restPupil +
      unrest +
      0.066 * smoothstep(0, 0.75, this.level) +
      0.088 * this.loud +
      0.045 * this.punch -
      0.012 * this.snap
    this.pupilSpring.step(target, target > this.pupil ? 11 : 4.2, dt)
  }
}
