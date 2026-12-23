import { Demo } from '../audio/demo.ts'
import type { Hearing, HitKind } from '../audio/ear.ts'
import { Reactor } from './reactor.ts'
import type { EyeId } from './realms.ts'

/** Values that change every frame. Kept out of React on purpose. */
export const session = {
  reactor: new Reactor(),
  demo: undefined as unknown as Demo,
  hearing: undefined as Hearing | undefined,
  micLive: false,
  musicLive: false,
  hits: 0,
  lastHit: undefined as HitKind | undefined,
  /** Smoothed scroll progress, 0 to 1. Only the scroller writes it. */
  progress: 0,
  pointer: { x: 0, y: 0, inside: false, speed: 0 },
  /** Drag & zoom offset while a planet or black hole is in focus. */
  orbit: { yaw: 0, pitch: 0, zoom: 1, dragging: false },
  /** Decaying harmonic replay pulse on Echo (0..1). */
  echoPulse: 0,
  /** Triggers a crisp post-render PNG capture on the next frame. */
  captureRequested: false,
  /** Eye queued to swap silently at the peak of the next blink closure. */
  pendingEye: null as EyeId | null,
  /** Callback registered by Scroller to jump cleanly without circular imports. */
  travel: undefined as ((progress: number) => void) | undefined,
  calm: false,
}
session.demo = new Demo((kind, level) => {
  session.hits++
  session.lastHit = kind
  session.reactor.hit(kind, level)
})
