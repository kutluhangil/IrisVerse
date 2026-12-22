import { Detector } from './detector.ts'
import { Loudness } from './loudness.ts'
import type { SoundEvent } from './events.ts'
import type { Calibration } from './voice.ts'

export interface Hearing {
  type: 'frame'
  /** Seconds of audio analysed since the input opened. */
  time: number
  level: number
  loud: number
  speaking: boolean
  /** Low, middle and high band strength while there is voice or music, 0 to 1. */
  bands: [number, number, number]
  /** Spectral centroid mapped to 0 (dark vowel) through 1 (hiss). */
  bright: number
  db: number
  floor: number
  calibration: Calibration
}
export type HitKind = 'snap' | 'clap' | 'beat'
export interface Hit {
  type: 'hit'
  kind: HitKind
  level: number
  time: number
}
export type EarMessage = Hearing | Hit

const FRAME = 0.01
/** Seconds a class stays closed after a hit, so an echo is not a second gesture. */
const COOLDOWN = { snap: 0.14, clap: 0.24, beat: 0.2 } as const
const clamp = (v: number) => Math.min(1, Math.max(0, v))

/**
 * Everything the scene hears, with no Web Audio dependency. It runs inside the
 * AudioWorklet in the app and directly in Node for the tests.
 */
export class Ear {
  private detector: Detector
  private loudness = new Loudness()
  private samples = 0
  private due = FRAME - 1e-6
  private rate: number
  private post: (message: EarMessage) => void
  private voice = { level: 0, loud: 0, speaking: false }
  private lastVoice = -1
  private music = 0
  private closedUntil = { snap: 0, clap: 0, beat: 0 }
  private calibrated = false

  constructor(rate: number, post: (message: EarMessage) => void) {
    this.rate = rate
    this.post = post
    this.detector = new Detector(rate, (event) => this.hear(event))
  }

  calibrate() {
    this.calibrated = false
    this.detector.calibrate()
  }
  cancelCalibration() {
    this.detector.cancelCalibration()
  }

  process(samples: Float32Array) {
    // Feed at most 5 ms at a time so frame times do not depend on packet size.
    const step = Math.max(1, Math.round(this.rate * 0.005))
    for (let i = 0; i < samples.length; ) {
      const room = step - (this.samples % step)
      const n = Math.min(room, samples.length - i)
      this.detector.process(samples.subarray(i, i + n))
      this.samples += n
      i += n
      const now = this.samples / this.rate
      if (this.samples % step === 0 && now >= this.due) {
        this.due = now + FRAME - 1e-6
        this.report(now)
      }
    }
  }

  private hear(event: SoundEvent) {
    const { kind, level, time, db } = event
    if (kind === 'speech') {
      const dt = this.lastVoice < 0 ? 0.015 : Math.min(0.05, time - this.lastVoice)
      this.lastVoice = time
      this.voice = this.loudness.update(db, this.detector.noiseDb, true, Math.max(0.005, dt))
      this.music = 0
    } else if (kind === 'music') {
      this.music = level
    } else if (kind === 'snap' || kind === 'clap' || kind === 'beat' || kind === 'drop') {
      const as: HitKind = kind === 'drop' ? 'clap' : kind
      if (time < this.closedUntil[as]) return
      this.closedUntil[as] = time + COOLDOWN[as]
      // The room's reflection of a clap is short and bright, much like a snap.
      if (as === 'clap') this.closedUntil.snap = Math.max(this.closedUntil.snap, time + 0.26)
      this.post({ type: 'hit', kind: as, level, time })
    } else {
      this.voice = this.loudness.update(db, this.detector.noiseDb, false, 0.015)
      if (kind === 'silence') this.music = 0
    }
  }

  private report(time: number) {
    const { detector } = this
    const calibration = detector.calibration
    if (calibration.phase === 'done' && !this.calibrated) {
      this.calibrated = true
      this.loudness.anchor(calibration.voiceDb ?? -30)
    }
    const s = detector.spectrumNow
    const drive = Math.max(this.voice.level, this.music * 0.7)
    this.post({
      type: 'frame',
      time,
      level: drive,
      loud: this.voice.loud,
      speaking: this.voice.speaking,
      bands: [
        clamp(drive * s.bass * 1.25),
        clamp(drive * s.mid * 1.7),
        // Consonants are weak but carry the top band, so it gets more gain.
        clamp(drive * Math.sqrt(s.treble) * 1.5),
      ],
      bright: clamp(Math.log2(Math.max(200, s.center) / 200) / 4.6),
      db: detector.smoothDb,
      floor: detector.noiseDb,
      calibration: { ...calibration },
    })
  }
}
