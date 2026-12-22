import { blackHole } from '../core/journey.ts'
import type { Lang } from '../ui/text.ts'

export type PlanetId = 'ember' | 'viridian' | 'amethyst' | 'mirror' | 'echo'
export interface Planet {
  id: PlanetId
  kind: number
  position: [number, number, number]
  radius: number
  spin: number
  air: [number, number, number]
  ring?: { inner: number; outer: number; tilt: [number, number, number] }
  name: Record<Lang, string>
  note: Record<Lang, string>
}
export const planets: readonly Planet[] = [
  {
    id: 'ember', kind: 0, position: [-27, -5, -84], radius: 7, spin: 0.05, air: [1.0, 0.36, 0.1],
    name: { tr: 'Kor', en: 'Ember' },
    note: { tr: 'Kalın sesler çatlaklarını parlatır.', en: 'Low notes light its fissures.' },
  },
  {
    id: 'viridian', kind: 1, position: [37, 13, -128], radius: 10, spin: 0.035, air: [0.15, 0.85, 0.8],
    name: { tr: 'Zümrüt', en: 'Viridian' },
    note: { tr: 'Konuşunca gece yüzü ışıldar.', en: 'Its night side glows as you speak.' },
  },
  {
    id: 'amethyst', kind: 2, position: [-60, 27, -186], radius: 16, spin: 0.06, air: [0.6, 0.3, 1.0],
    ring: { inner: 1.45, outer: 2.5, tilt: [1.25, 0.25, 0.3] },
    name: { tr: 'Ametist', en: 'Amethyst' },
    note: { tr: 'Halkaları her şıklatmayla dalgalanır.', en: 'A snap runs around its rings.' },
  },
  {
    id: 'mirror', kind: 3, position: [31, -15, -214], radius: 6.5, spin: 0.09, air: [0.6, 0.85, 1.0],
    name: { tr: 'Ayna', en: 'Mirror' },
    note: { tr: 'İrisindeki kristallerle aynı taştan.', en: 'Cut from the same stone as the iris.' },
  },
  {
    id: 'echo', kind: 4, position: [-98, -34, -246], radius: 13, spin: 0.03, air: [1.0, 0.7, 0.35],
    name: { tr: 'Yankı', en: 'Echo' },
    note: { tr: 'Halkası senin sesin. Konuş, uzasın.', en: 'Its ring is your voice. Speak and it grows.' },
  },
]
export { blackHole }
