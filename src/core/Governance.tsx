import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Governor } from './quality.ts'
import { get, set } from './store.ts'

/** Watches real frame times and moves resolution and tier while quality is automatic. */
export function Governance() {
  const governor = useRef(new Governor(get().tier))
  const { invalidate } = useThree()
  useFrame((_, delta) => {
    const { quality, ready, tier, scale } = get()
    if (!ready || quality !== 'auto' || document.hidden) return
    // The visitor may have chosen another tier in between.
    if (governor.current.tier !== tier || governor.current.scale !== scale) governor.current = new Governor(tier, scale)
    const next = governor.current.sample(delta)
    if (next) {
      set({ tier: next.tier, scale: next.scale })
      invalidate()
    }
  })
  return null
}
