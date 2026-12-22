import anatomy from '../eye/anatomy.json' with { type: 'json' }
import { clamp } from './math.ts'
import { restDistance, restZ } from './journey.ts'

const { width, height, irisX, irisY, irisPx } = anatomy.image
/** The camera the skin map was unprojected from. */
export const portrait = {
  x: (width / 2 - irisX) / irisPx,
  y: (irisY - height / 2) / irisPx,
  z: restZ,
}
const halfW = width / 2 / irisPx
const halfH = height / 2 / irisPx
/** Fills the viewport like object-fit: cover, with room for parallax. */
export function frame(aspect: number, out = { x: 0, y: 0, fov: 24 }) {
  const inset = 0.955
  const halfV = Math.min(halfH, halfW / aspect) * inset
  const halfU = halfV * aspect
  out.fov = (Math.atan(halfV / restDistance) * 360) / Math.PI
  // Slide towards the iris as far as the photograph allows.
  out.x = clamp(0, portrait.x - (halfW - halfU) * 0.92, portrait.x + (halfW - halfU) * 0.92)
  out.y = clamp(0, portrait.y - (halfH - halfV) * 0.6, portrait.y + (halfH - halfV) * 0.6)
  return out
}
