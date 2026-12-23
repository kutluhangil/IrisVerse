import { blackHole } from '../core/journey.ts'
import type { Lang } from '../ui/text.ts'

export type PlanetId = 'ember' | 'viridian' | 'amethyst' | 'mirror' | 'echo'
export type FocusId = PlanetId | 'core'

export interface Planet {
  id: PlanetId
  kind: number
  /** Canonical position at t = 0. */
  anchor: readonly [number, number, number]
  /** Live world position updated every frame along a slow Keplerian orbit. */
  position: [number, number, number]
  radius: number
  spin: number
  /** Gentle angular orbital speed (rad/s) around the black hole. */
  orbitSpeed: number
  /** Subtle vertical orbital wave amplitude. */
  orbitTilt: number
  air: [number, number, number]
  ring?: { inner: number; outer: number; tilt: [number, number, number] }
  name: Record<Lang, string>
  note: Record<Lang, string>
  telemetry: Record<Lang, readonly [string, string][]>
}

export const planets: readonly Planet[] = [
  {
    id: 'ember', kind: 0, anchor: [-27, -5, -84], position: [-27, -5, -84], radius: 7, spin: 0.05,
    orbitSpeed: 0.0052, orbitTilt: 4.5, air: [1.0, 0.36, 0.1],
    name: { tr: 'Kor', en: 'Ember' },
    note: { tr: 'Kalın sesler çatlaklarını parlatır ve köz püskürtür.', en: 'Low notes light its fissures and lift embers.' },
    telemetry: {
      tr: [['Tür', 'Volkanik bazalt'], ['Yüzey', '1.480 K'], ['Rezonans', 'Bas · 40–180 Hz']],
      en: [['Class', 'Volcanic basalt'], ['Surface', '1,480 K'], ['Resonance', 'Bass · 40–180 Hz']],
    },
  },
  {
    id: 'viridian', kind: 1, anchor: [37, 13, -128], position: [37, 13, -128], radius: 10, spin: 0.035,
    orbitSpeed: -0.0044, orbitTilt: 6.2, air: [0.15, 0.85, 0.8],
    name: { tr: 'Zümrüt', en: 'Viridian' },
    note: { tr: 'Konuşunca gece yüzü ışıldar; bulutlarında şimşek çakar.', en: 'Its night side glows as you speak; storms flash in its clouds.' },
    telemetry: {
      tr: [['Tür', 'Okyanus ötegezegeni'], ['Yüzey', '289 K'], ['Uydu', '1 (tutulmalı)']],
      en: [['Class', 'Oceanic exoplanet'], ['Surface', '289 K'], ['Moon', '1 (eclipsing)']],
    },
  },
  {
    id: 'amethyst', kind: 2, anchor: [-60, 27, -186], position: [-60, 27, -186], radius: 16, spin: 0.06,
    orbitSpeed: 0.0038, orbitTilt: 8.5, air: [0.6, 0.3, 1.0],
    ring: { inner: 1.45, outer: 2.5, tilt: [1.25, 0.25, 0.3] },
    name: { tr: 'Ametist', en: 'Amethyst' },
    note: { tr: 'Buz kayalarıyla dolu halkaları şıklatmayla dalgalanır.', en: 'Its icy ring boulders ripple on every snap.' },
    telemetry: {
      tr: [['Tür', 'Halkalı gaz devi'], ['Halkalar', 'Cassini & Encke'], ['Uydu', 'Çoban uydu']],
      en: [['Class', 'Ringed gas giant'], ['Rings', 'Cassini & Encke'], ['Moon', 'Shepherd moon']],
    },
  },
  {
    id: 'mirror', kind: 3, anchor: [31, -15, -214], position: [31, -15, -214], radius: 6.5, spin: 0.09,
    orbitSpeed: -0.0064, orbitTilt: 5.0, air: [0.6, 0.85, 1.0],
    name: { tr: 'Ayna', en: 'Mirror' },
    note: { tr: 'İrisindeki kristallerle aynı taştan; evreni kırarak yansıtır.', en: 'Cut from the iris stone; refracts the cosmos around it.' },
    telemetry: {
      tr: [['Tür', 'Obsidyen kristal'], ['Kırılma', 'RGB prizma'], ['Rezonans', 'Tiz & şıklatma']],
      en: [['Class', 'Obsidian crystal'], ['Refraction', 'RGB prism'], ['Resonance', 'Treble & snaps']],
    },
  },
  {
    id: 'echo', kind: 4, anchor: [-98, -34, -246], position: [-98, -34, -246], radius: 13, spin: 0.03,
    orbitSpeed: 0.0048, orbitTilt: 7.5, air: [1.0, 0.7, 0.35],
    name: { tr: 'Yankı', en: 'Echo' },
    note: { tr: 'Halkası senin sesin; yüzeyi ses dalgalarıyla titrer.', en: 'Its ring is your voice; Chladni waves ripple across its shell.' },
    telemetry: {
      tr: [['Tür', 'Akustik titanyum'], ['Desen', '3B Chladni'], ['Hafıza', 'Canlı ses izi']],
      en: [['Class', 'Acoustic titanium'], ['Pattern', '3D Chladni'], ['Memory', 'Live voice trace']],
    },
  },
]

export const coreInfo = {
  id: 'core' as const,
  name: { tr: 'Öteki Göz', en: 'The Other Eye' } as Record<Lang, string>,
  note: {
    tr: 'Işığı büken tekillik. Çok yaklaşırsan göze geri dönersin.',
    en: 'A light-bending singularity. Dive close to loop back to the eye.',
  } as Record<Lang, string>,
  telemetry: {
    tr: [['Tür', 'Kerr-Schwarzschild'], ['Disk', 'Akresyon + 2 jet'], ['Foton halkası', 'n=1 & n=2']],
    en: [['Class', 'Kerr-Schwarzschild'], ['Disc', 'Accretion + 2 jets'], ['Photon ring', 'n=1 & n=2']],
  } as Record<Lang, readonly [string, string][]>,
}

/**
 * Advances each planet along a majestic elliptical orbit around the black hole.
 * At time = 0 every planet sits at its exact canonical `anchor` position.
 */
export function stepOrbits(time: number) {
  for (const p of planets) {
    const dx = p.anchor[0] - blackHole.x
    const dy = p.anchor[1] - blackHole.y
    const dz = p.anchor[2] - blackHole.z
    const angle = time * p.orbitSpeed
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    p.position[0] = blackHole.x + dx * c - dz * s
    p.position[1] = blackHole.y + dy + Math.sin(angle * 2.0) * p.orbitTilt
    p.position[2] = blackHole.z + dx * s + dz * c
  }
}

/** Precomputes a closed orbital track ring for subtle deep-space navigation guides. */
export function orbitTrackPoints(p: Planet, segments = 160): Float32Array {
  const out = new Float32Array((segments + 1) * 3)
  const dx = p.anchor[0] - blackHole.x
  const dy = p.anchor[1] - blackHole.y
  const dz = p.anchor[2] - blackHole.z
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    out[i * 3] = blackHole.x + dx * c - dz * s
    out[i * 3 + 1] = blackHole.y + dy + Math.sin(a * 2.0) * p.orbitTilt
    out[i * 3 + 2] = blackHole.z + dx * s + dz * c
  }
  return out
}

export { blackHole }
