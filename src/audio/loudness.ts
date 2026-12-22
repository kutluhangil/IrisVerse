const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Decibels above the habitual level where a voice starts to count as raised, and where it counts in full. */
const LOUD = [4, 10] as const

/**
 * Separates "speaking" from "speaking up".
 *
 * The detector normalises speech to the current talker within about a second,
 * which is ideal for motion but hides effort: a shout soon reads as normal.
 * This keeps a slow estimate of the talker's habitual level instead. It rises
 * by at most 1.4 dB per second of speech, so a raised voice stays visible.
 */
export class Loudness {
  habit = -30
  private heard = 0
  private gate = false
  private quietFor = 1
  /** Mean power over roughly a syllable, so a stressed vowel is not a shout. */
  private power = 0

  update(rms: number, floor: number, voiced: boolean, dt: number) {
    const now = voiced ? 10 ** (rms / 10) : 0
    this.power += (now - this.power) * (1 - Math.exp(-dt / (now > this.power ? 0.16 : 0.24)))
    const effort = 10 * Math.log10(this.power + 1e-9)
    if (voiced) {
      this.quietFor = 0
      this.heard += dt
      if (this.heard <= dt * 1.5) this.habit = clamp(rms, -44, -24)
      // Settle quickly on a new talker, then follow slowly. Rising twice as fast
      // as falling makes this the level of the stronger syllables, not the mean.
      const pace = this.heard < 2.4 ? 8 : 0.7
      this.habit += clamp(effort - this.habit, -pace * dt, pace * 2 * dt)
      this.habit = clamp(this.habit, Math.max(-58, floor + 8), -15)
    } else this.quietFor += dt
    // Hysteresis: open on the first voiced frame, close after a real pause.
    this.gate = voiced || (this.gate && this.quietFor < 0.16)
    if (!voiced) return { level: 0, loud: 0, speaking: this.gate }
    const bottom = Math.max(floor + 3, this.habit - 20)
    const level = clamp(0.12 + 0.88 * ((rms - bottom) / Math.max(6, this.habit + 5 - bottom)), 0, 1)
    // The first words of a new talker cannot be loud yet: there is nothing to compare.
    const known = 0.35 + 0.65 * smooth(0.6, 2.4, this.heard)
    return { level, loud: known * smooth(LOUD[0], LOUD[1], effort - this.habit), speaking: this.gate }
  }

  /** Uses a finished calibration as the talker's normal level. */
  anchor(voiceDb: number) {
    this.habit = clamp(voiceDb - 3, -58, -17)
    this.heard = 3
  }
}
