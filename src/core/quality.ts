export type Tier = 'low' | 'medium' | 'high' | 'ultra'
export type QualityMode = 'auto' | Tier
export interface Settings {
  /** Upper limits: pixel ratio, and pixels drawn on large displays. */
  dpr: number
  pixels: number
  samples: number
  stars: number
  motes: number
  crystals: number
  shards: number
  lashes: number
  nebulaScale: number
  nebulaSteps: number
  lensSteps: number
  relief: number
  bloom: number
  planetDetail: number
  detailSize: number
}
export const tiers: readonly Tier[] = ['low', 'medium', 'high', 'ultra']
export const settings: Record<Tier, Settings> = {
  low: { dpr: 0.85, pixels: 0.9e6, samples: 0, stars: 10000, motes: 5000, crystals: 90, shards: 500, lashes: 0.6, nebulaScale: 0.24, nebulaSteps: 16, lensSteps: 30, relief: 0, bloom: 5, planetDetail: 64, detailSize: 1024 },
  medium: { dpr: 1, pixels: 1.9e6, samples: 2, stars: 22000, motes: 11000, crystals: 150, shards: 1100, lashes: 0.8, nebulaScale: 0.36, nebulaSteps: 24, lensSteps: 46, relief: 5, bloom: 6, planetDetail: 96, detailSize: 1024 },
  high: { dpr: 1.5, pixels: 3.8e6, samples: 4, stars: 40000, motes: 20000, crystals: 240, shards: 2200, lashes: 1, nebulaScale: 0.48, nebulaSteps: 34, lensSteps: 64, relief: 9, bloom: 7, planetDetail: 144, detailSize: 2048 },
  ultra: { dpr: 2, pixels: 7e6, samples: 4, stars: 56000, motes: 28000, crystals: 300, shards: 3000, lashes: 1, nebulaScale: 0.58, nebulaSteps: 44, lensSteps: 80, relief: 12, bloom: 8, planetDetail: 176, detailSize: 2048 },
}

/** Pixel ratio for a tier, kept within its budget on very large windows. */
export function ratioFor(tier: Tier, width: number, height: number, device: number, scale = 1) {
  const { dpr, pixels } = settings[tier]
  return Math.max(0.4, Math.min(dpr, device, Math.sqrt(pixels / Math.max(1, width * height))) * scale)
}

export interface Rung {
  tier: Tier
  /** Share of the tier's resolution. Changing it costs nothing, changing the tier rebuilds buffers. */
  scale: number
}
/** Every step the picture can take, from the weakest device upwards. */
export const ladder: readonly Rung[] = [
  { tier: 'low', scale: 0.55 },
  { tier: 'low', scale: 0.75 },
  { tier: 'low', scale: 1 },
  { tier: 'medium', scale: 0.8 },
  { tier: 'medium', scale: 1 },
  { tier: 'high', scale: 0.8 },
  { tier: 'high', scale: 1 },
  { tier: 'ultra', scale: 1 },
]
const rungOf = (tier: Tier, scale = 1) => ladder.findIndex((r) => r.tier === tier && r.scale === scale)

/**
 * Lowers quality quickly when frames run long and raises it with reluctance.
 * After a failed step up it stops trying, so the picture never oscillates.
 */
export class Governor {
  private index: number
  private average = 0
  private slow = 0
  private fast = 0
  private hold = 2.5
  /** Ultra is a choice, never a guess: a capped display hides how close to the limit it runs. */
  private ceiling = rungOf('high')
  private raised = false

  constructor(tier: Tier, scale = 1) {
    this.index = Math.max(0, rungOf(tier, scale))
  }
  get tier() {
    return ladder[this.index].tier
  }
  get scale() {
    return ladder[this.index].scale
  }
  /** Feed the frame time in seconds. Returns the new step when it changes. */
  sample(dt: number): Rung | undefined {
    // Tab switches and shader compilation are not a sign of a slow device.
    if (dt > 0.25) {
      this.hold = Math.max(this.hold, 1.5)
      return
    }
    this.average = this.average ? this.average + (dt - this.average) * 0.05 : dt
    if (this.hold > 0) {
      this.hold -= dt
      return
    }
    this.slow = this.average > 1 / 46 ? this.slow + dt : Math.max(0, this.slow - dt * 2)
    this.fast = this.average < 1 / 57 ? this.fast + dt : 0
    if (this.slow > 1.2 && this.index > 0) {
      if (this.raised) this.ceiling = this.index - 1
      // Far too slow: a little less resolution will not do, so take the whole tier.
      let next = this.index - 1
      if (this.average > 1 / 28) while (next > 0 && ladder[next].tier === this.tier) next--
      return this.move(next, false)
    }
    if (this.fast > 9 && this.index < this.ceiling) return this.move(this.index + 1, true)
  }
  private move(index: number, raised: boolean) {
    this.index = index
    this.raised = raised
    this.slow = this.fast = 0
    this.average = 0
    this.hold = 1.6
    return ladder[index]
  }
}

/** First guess from what the browser reveals. The governor corrects it. */
export function guessTier(gpu: string, cores: number, coarsePointer: boolean, memory = 8): Tier {
  const name = gpu.toLowerCase()
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low'
  if (coarsePointer) return cores >= 6 && memory > 4 ? 'medium' : 'low'
  if (/apple m\d|rtx|radeon rx|radeon pro|arc\W* a\d/.test(name)) return 'high'
  // Integrated chips: Iris and Arc manage the medium tier, HD and UHD do not.
  if (/intel/.test(name)) return /iris|arc/.test(name) ? 'medium' : 'low'
  if (/mali|adreno|powervr/.test(name) || memory <= 4) return 'low'
  return cores >= 8 ? 'high' : 'medium'
}
