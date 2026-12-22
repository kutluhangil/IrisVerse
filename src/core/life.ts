import { Spring, clamp, mulberry, smoothstep } from './math.ts'

/** Blinks on its own: quick to close, slower to open, now and then twice. */
export class Blinker {
  value = 0
  count = 0
  private next: number
  private phase = -1
  /** Frames spent fully closed in this blink. */
  private shut = 0
  private again = false
  private random: () => number
  constructor(seed = 3) {
    this.random = mulberry(seed)
    this.next = 2.4 + this.random() * 2
  }
  now() {
    if (this.phase < 0) this.phase = 0
  }
  step(dt: number, allowed: boolean) {
    if (this.phase < 0) {
      if (!allowed) return (this.value = 0)
      this.next -= dt
      if (this.next <= 0) this.phase = 0
      return (this.value = 0)
    }
    // A blink takes about as long as a real one: down fast, up a little slower.
    const close = 0.075
    const held = 0.035
    const open = 0.17
    // However slow the device, two frames show the eye fully closed.
    if (this.phase >= close && this.shut < 2) {
      this.shut++
      this.phase = Math.max(this.phase, Math.min(this.phase + dt, close + held * 0.99))
      return (this.value = 1)
    }
    this.phase += dt
    const t = this.phase
    if (t < close) this.value = smoothstep(0, close, t)
    else if (t < close + held || !this.shut) this.value = 1
    else this.value = 1 - smoothstep(0, 1, Math.pow((t - close - held) / open, 0.85))
    if (t > close + held + open) {
      this.phase = -1
      this.shut = 0
      this.value = 0
      this.count++
      this.again = !this.again && this.random() < 0.16
      this.next = this.again ? 0.09 : 2.8 + this.random() * 4.4
    }
    return this.value
  }
}

export interface Look {
  yaw: number
  pitch: number
}
/** Largest rotation in radians. Beyond this the lids would have to deform. */
export const maxYaw = 0.215
export const maxPitch = 0.125

/** Follows the pointer with a little inertia and tiny fixational movements. */
export class Gaze {
  readonly look: Look = { yaw: 0, pitch: 0 }
  private yaw = new Spring()
  private pitch = new Spring()
  private jump = { x: 0, y: 0, wait: 0.8 }
  private random: () => number
  constructor(seed = 9) {
    this.random = mulberry(seed)
  }
  /** x and y are the pointer relative to the pupil, in half viewports. */
  step(dt: number, x: number, y: number, freedom: number) {
    this.jump.wait -= dt
    if (this.jump.wait < 0) {
      this.jump = {
        x: (this.random() - 0.5) * 0.016,
        y: (this.random() - 0.5) * 0.010,
        wait: 0.35 + this.random() * 1.5,
      }
    }
    // A soft limit: the eye slows down as it nears the end of its range.
    const reach = (v: number) => Math.tanh(v * 1.25)
    const yaw = clamp(reach(x) * maxYaw + this.jump.x, -maxYaw, maxYaw) * freedom
    const pitch = clamp(-reach(y) * maxPitch + this.jump.y, -maxPitch, maxPitch) * freedom
    this.look.yaw = this.yaw.step(yaw, 11, dt)
    this.look.pitch = this.pitch.step(pitch, 11, dt)
    return this.look
  }
}
