import { useEffect } from 'react'
import { blinker } from '../core/Director.tsx'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'

/** Pointer position for the gaze, dragging around a planet, and touch waves. */
export function usePointer() {
  useEffect(() => {
    const { pointer, orbit } = session
    let grab: { id: number; x: number; y: number; moved: number } | undefined
    const onScene = (e: Event) => e.target instanceof HTMLCanvasElement
    const move = (e: PointerEvent) => {
      pointer.x = (e.clientX / innerWidth) * 2 - 1
      pointer.y = 1 - (e.clientY / innerHeight) * 2
      pointer.inside = true
      if (grab?.id !== e.pointerId) return
      const dx = e.clientX - grab.x
      const dy = e.clientY - grab.y
      grab.moved += Math.hypot(dx, dy)
      grab.x = e.clientX
      grab.y = e.clientY
      if (!get().planet) return
      orbit.dragging = true
      orbit.yaw -= dx * 0.0055
      orbit.pitch = Math.min(1.1, Math.max(-1.3, orbit.pitch + dy * 0.0045))
    }
    const down = (e: PointerEvent) => {
      move(e)
      if (onScene(e) && e.isPrimary && e.button === 0) grab = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
    }
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'touch') pointer.inside = false
      if (grab?.id !== e.pointerId) return
      const tap = e.type === 'pointerup' && grab.moved < 7
      grab = undefined
      orbit.dragging = false
      if (!tap) return
      // A click on a planet selects it. Anywhere else it sends out a ripple.
      if (!get().hover) session.reactor.emit('touch', 0.8)
      if (session.progress < 0.1) blinker.now()
    }
    const leave = () => {
      pointer.inside = false
    }
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.key === 'Escape') set(get().panel ? { panel: null } : { planet: null })
      else if (e.key === '1') session.demo.say('soft')
      else if (e.key === '2') session.demo.say('loud')
      else if (e.key === '3') session.demo.hit('snap')
      else if (e.key === '4') session.demo.hit('clap')
    }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('keydown', key)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('keydown', key)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])
}
