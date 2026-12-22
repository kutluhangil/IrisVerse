import { Demo } from '../audio/demo.ts'
import type { Hearing, HitKind } from '../audio/ear.ts'
import { Reactor } from './reactor.ts'

/** Values that change every frame. Kept out of React on purpose. */
export const session = {
  reactor: new Reactor(),
  demo: undefined as unknown as Demo,
  hearing: undefined as Hearing | undefined,
  micLive: false,
  hits: 0,
  lastHit: undefined as HitKind | undefined,
  /** Smoothed scroll progress, 0 to 1. Only the scroller writes it. */
  progress: 0,
  pointer: { x: 0, y: 0, inside: false },
  /** Drag offset while a planet is in focus. */
  orbit: { yaw: 0, pitch: 0, dragging: false },
  calm: false,
}
session.demo = new Demo((kind, level) => {
  session.hits++
  session.lastHit = kind
  session.reactor.hit(kind, level)
})
