import { useEffect } from 'react'
import { soundscape } from '../audio/synth.ts'
import { blinker } from '../core/Director.tsx'
import { clamp } from '../core/math.ts'
import { nextEyeId, prevEyeId } from '../core/realms.ts'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'
import { stopTour, toggleTour } from '../core/tour.ts'
import { switchEye } from '../fx/eyeLoader.ts'
import { planets, type FocusId } from '../universe/catalog.ts'

const focusOrder: readonly FocusId[] = [...planets.map((p) => p.id), 'core']

/** Pointer gaze, planet dragging + close-up zoom, pinch zoom, micro-lensing & shortcuts. */
export function usePointer() {
  useEffect(() => {
    const { pointer, orbit } = session
    let grab: { id: number; x: number; y: number; moved: number } | undefined
    const touches = new Map<number, { x: number; y: number }>()
    let pinchDist = 0
    let lastX = 0
    let lastY = 0
    const onScene = (e: Event) => e.target instanceof HTMLCanvasElement

    const move = (e: PointerEvent) => {
      const nx = (e.clientX / innerWidth) * 2 - 1
      const ny = 1 - (e.clientY / innerHeight) * 2
      const moveDelta = Math.hypot(nx - lastX, ny - lastY)
      lastX = nx
      lastY = ny
      pointer.x = nx
      pointer.y = ny
      pointer.inside = true
      pointer.speed = Math.min(1.8, pointer.speed + moveDelta * 6.5)

      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (touches.size === 2 && get().planet) {
          const [a, b] = [...touches.values()]
          const dist = Math.hypot(a.x - b.x, a.y - b.y)
          if (pinchDist > 0) {
            const minZ = get().planet === 'core' ? 0.28 : 0.42
            orbit.zoom = clamp(orbit.zoom * (pinchDist / Math.max(10, dist)), minZ, 1.35)
          }
          pinchDist = dist
          return
        }
      }
      if (grab?.id !== e.pointerId) return
      const dx = e.clientX - grab.x
      const dy = e.clientY - grab.y
      grab.moved += Math.hypot(dx, dy)
      grab.x = e.clientX
      grab.y = e.clientY
      if (!get().planet) return
      stopTour()
      orbit.dragging = true
      orbit.yaw -= dx * 0.0055
      orbit.pitch = Math.min(1.1, Math.max(-1.3, orbit.pitch + dy * 0.0045))
    }

    const down = (e: PointerEvent) => {
      move(e)
      if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) {
        const [a, b] = [...touches.values()]
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
      }
      if (onScene(e) && e.isPrimary && e.button === 0) grab = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
    }

    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      if (touches.size < 2) pinchDist = 0
      if (e.pointerType === 'touch') pointer.inside = false
      if (grab?.id !== e.pointerId) return
      const tap = e.type === 'pointerup' && grab.moved < 7
      grab = undefined
      orbit.dragging = false
      if (!tap) return
      stopTour()
      // A click on a planet selects it. Anywhere else sends out a ripple & gentle chime.
      if (!get().hover) {
        session.reactor.emit('touch', 0.8)
        soundscape.chime(0.35 + (pointer.y * 0.5 + 0.5) * 0.55)
      }
      if (session.progress < 0.1) blinker.now()
    }

    const wheel = (e: WheelEvent) => {
      stopTour()
      const focused = get().planet
      if (!focused) return
      const minZ = focused === 'core' ? 0.28 : 0.42
      // Scroll up zooms smoothly into craters/rings; scroll down zooms back out first,
      // then once back at default distance lets the page scroll naturally to leave the planet.
      if (e.deltaY < 0) {
        e.preventDefault()
        orbit.zoom = clamp(orbit.zoom + e.deltaY * 0.0008, minZ, 1.35)
      } else if (orbit.zoom < 0.96) {
        e.preventDefault()
        orbit.zoom = clamp(orbit.zoom + e.deltaY * 0.0008, minZ, 1.0)
      }
    }

    const leave = () => {
      pointer.inside = false
    }

    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      const state = get()
      if (e.key === 'Escape') {
        if (state.photoMode) set({ photoMode: false })
        else if (state.tour) stopTour()
        else set(state.panel ? { panel: null } : { planet: null })
      } else if (e.key === '1') session.demo.say('soft')
      else if (e.key === '2') session.demo.say('loud')
      else if (e.key === '3') session.demo.hit('snap')
      else if (e.key === '4') session.demo.hit('clap')
      else if (e.key === 'h' || e.key === 'H') set({ photoMode: !state.photoMode, panel: null })
      else if (e.key === 'p' || e.key === 'P') session.captureRequested = true
      else if (e.key === 't' || e.key === 'T') toggleTour()
      else if (e.key === 'm' || e.key === 'M') soundscape.toggle()
      else if ((e.key === '+' || e.key === '=') && state.planet) {
        const minZ = state.planet === 'core' ? 0.28 : 0.42
        orbit.zoom = clamp(orbit.zoom - 0.14, minZ, 1.35)
      } else if ((e.key === '-' || e.key === '_') && state.planet) {
        orbit.zoom = clamp(orbit.zoom + 0.14, 0.28, 1.35)
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && state.chapter === 'eye') {
        e.preventDefault()
        void switchEye(e.key === 'ArrowRight' ? nextEyeId(state.eye) : prevEyeId(state.eye))
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && (state.chapter === 'universe' || state.chapter === 'core')) {
        e.preventDefault()
        stopTour()
        const step = e.key === 'ArrowRight' ? 1 : -1
        const idx = state.planet ? focusOrder.indexOf(state.planet) : (step > 0 ? -1 : 0)
        const next = focusOrder[(idx + step + focusOrder.length) % focusOrder.length]
        set({ planet: next, hover: null })
      }
    }

    addEventListener('pointermove', move)
    addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('wheel', wheel, { passive: false })
    addEventListener('keydown', key)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('wheel', wheel)
      removeEventListener('keydown', key)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])
}
