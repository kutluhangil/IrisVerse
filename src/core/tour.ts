import { session } from './session.ts'
import { get, set } from './store.ts'
import type { FocusId } from '../universe/catalog.ts'

const tourStops: readonly FocusId[] = ['ember', 'viridian', 'amethyst', 'mirror', 'echo', 'core']

let phase: 'dive' | 'showcase' | 'drift' = 'dive'
let stopIndex = 0
let elapsed = 0

export function startTour() {
  if (get().tour) return
  stopIndex = 0
  elapsed = 0
  phase = session.progress < 0.72 ? 'dive' : 'showcase'
  set({ tour: true, panel: null })
  if (phase === 'showcase') {
    set({ planet: tourStops[0] })
  }
}

export function stopTour() {
  if (!get().tour) return
  set({ tour: false })
}

export function toggleTour() {
  if (get().tour) stopTour()
  else startTour()
}

/**
 * Advances the cinematic autopilot tour frame by frame.
 * Gently scrolls from the eye through the pupil into space, then showcases
 * each planet and the black hole with smooth close-up orbital sweeps.
 */
export function stepTour(dt: number) {
  if (!get().tour) return
  elapsed += dt
  if (phase === 'dive') {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    const targetY = 0.78 * maxScroll
    const stepY = maxScroll * 0.068 * dt
    if (window.scrollY < targetY - 4) {
      window.scrollTo(0, Math.min(targetY, window.scrollY + stepY))
    } else if (session.progress > 0.74) {
      phase = 'showcase'
      elapsed = 0
      stopIndex = 0
      set({ planet: tourStops[0] })
    }
    return
  }
  if (phase === 'showcase') {
    const id = tourStops[stopIndex]
    if (get().planet !== id) set({ planet: id })
    // Gentle cinematic zoom-in over the planet surface, then pull back smoothly.
    const cycle = Math.min(1, elapsed / 8.5)
    session.orbit.zoom = id === 'core'
      ? 1.0 - Math.sin(cycle * Math.PI) * 0.42
      : 1.0 - Math.sin(cycle * Math.PI) * 0.34
    if (elapsed > 8.5) {
      elapsed = 0
      stopIndex++
      if (stopIndex >= tourStops.length) {
        phase = 'drift'
        set({ planet: null })
      } else {
        set({ planet: tourStops[stopIndex] })
      }
    }
    return
  }
  // Brief 4-second wide vista in deep space before restarting the planetary tour.
  if (elapsed > 4.0) {
    elapsed = 0
    stopIndex = 0
    phase = 'showcase'
    set({ planet: tourStops[0] })
  }
}
