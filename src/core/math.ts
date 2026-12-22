export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Frame-rate independent approach. `tau` is the time to cover 63 percent. */
export const approach = (value: number, target: number, tau: number, dt: number) =>
  target + (value - target) * Math.exp(-dt / tau)
/** Attack and release smoothing. */
export const follow = (v: number, target: number, attack: number, release: number, dt: number) =>
  approach(v, target, target > v ? attack : release, dt)

/** Critically damped spring. Never overshoots, and its velocity is continuous. */
export class Spring {
  value: number
  velocity = 0
  constructor(value = 0) {
    this.value = value
  }
  step(target: number, omega: number, dt: number) {
    const x = this.value - target
    const e = Math.exp(-omega * dt)
    const k = (this.velocity + omega * x) * dt
    this.value = target + (x + k) * e
    this.velocity = (this.velocity - omega * k) * e
    return this.value
  }
}

/** Monotone cubic interpolation (Fritsch and Carlson). C1 and free of overshoot. */
export function monotone(points: readonly (readonly [number, number])[]) {
  const n = points.length
  const x = points.map((p) => p[0])
  const y = points.map((p) => p[1])
  const slope = Array.from({ length: n - 1 }, (_, i) => (y[i + 1] - y[i]) / (x[i + 1] - x[i]))
  const m = Array.from({ length: n }, (_, i) => {
    if (i === 0 || i === n - 1) return 0
    const a = slope[i - 1]
    const b = slope[i]
    if (a * b <= 0) return 0
    const w1 = 2 * (x[i + 1] - x[i]) + (x[i] - x[i - 1])
    const w2 = x[i + 1] - x[i] + 2 * (x[i] - x[i - 1])
    return (w1 + w2) / (w1 / a + w2 / b)
  })
  return (at: number) => {
    if (at <= x[0]) return y[0]
    if (at >= x[n - 1]) return y[n - 1]
    let i = 0
    while (at > x[i + 1]) i++
    const h = x[i + 1] - x[i]
    const t = (at - x[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * y[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * y[i + 1] +
      (t3 - t2) * h * m[i + 1]
    )
  }
}
export function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
