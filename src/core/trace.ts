/**
 * Remembers the shape of the visitor's voice, never the voice itself: a
 * loudness and a brightness value about forty times a second. It lives in
 * memory and is gone when the page closes.
 */
export const TRACE = 760
export const HISTORY = 256

export class VoiceTrace {
  /** angle, level, brightness, time written. Two points per sample. */
  readonly points = new Float32Array(TRACE * 2 * 4)
  readonly history = new Uint8Array(HISTORY * 4)
  head = 0
  written = 0
  historyHead = 0
  private wait = 0
  private slow = 0
  private peak = 0

  constructor() {
    for (let i = 0; i < TRACE * 2; i++) {
      this.points[i * 4] = ((i >> 1) / TRACE) * Math.PI * 2
      this.points[i * 4 + 3] = -1
    }
  }
  /** Returns true when a new sample was written to the ring. */
  step(dt: number, time: number, level: number, bright: number) {
    this.peak = Math.max(this.peak, level)
    // The planet turns its page only while there is something to write.
    this.slow += dt * (this.peak > 0.04 ? 1 : 0.12)
    if (this.slow > 0.07) {
      this.slow = 0
      this.historyHead = (this.historyHead + 1) % HISTORY
      this.history[this.historyHead * 4] = Math.round(this.peak * 255)
      this.history[this.historyHead * 4 + 1] = Math.round(bright * 255)
      this.peak = 0
    }
    this.wait -= dt
    if (level < 0.05 || this.wait > 0) return false
    this.wait = 0.024
    const i = this.head
    for (let k = 0; k < 2; k++) {
      const o = (i * 2 + k) * 4
      this.points[o + 1] = level
      this.points[o + 2] = bright
      this.points[o + 3] = time
    }
    this.head = (i + 1) % TRACE
    this.written++
    return true
  }
}
export const trace = new VoiceTrace()
