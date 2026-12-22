import { clamp, monotone, smoothstep } from './math.ts'
import anatomy from '../eye/anatomy.json' with { type: 'json' }

/**
 * The whole trip as a pure function of scroll progress. Nothing here depends
 * on time or direction, so scrolling back retraces the same path exactly.
 */
export interface Pose {
  /** Camera position before pointer parallax. */
  x: number
  y: number
  z: number
  /** Point the camera faces. */
  tx: number
  ty: number
  tz: number
  roll: number
  /** 0 keeps the framing of the portrait, 1 uses `fov`. */
  widen: number
  fov: number
  near: number
  /** How much the eye may follow the pointer. */
  gaze: number
  /** Extra pupil opening as the camera arrives. */
  open: number
  /** Corneal refraction. Fades before the camera touches the tear film. */
  lens: number
  /** Iris fibres rising into crystals. */
  crystal: number
  /** Iris breaking into light. */
  dissolve: number
  /** Light on the tunnel walls. */
  tunnel: number
  /** Visibility of the universe. */
  cosmos: number
}

export const irisZ = anatomy.irisZ
export const restDistance =
  anatomy.image.height / 2 / anatomy.image.irisPx / Math.tan((anatomy.restFov * Math.PI) / 360)
export const restZ = irisZ + restDistance
/** Progress at which the camera crosses the plane of the iris. */
export const threshold = 0.5
export const stops = { eye: 0, iris: 0.3, passage: 0.5, universe: 0.74, core: 1 } as const

const z = monotone([
  [0, restZ],
  [0.14, irisZ + 3.0],
  [0.27, irisZ + 1.42],
  [0.38, irisZ + 0.62],
  [0.45, irisZ + 0.24],
  [threshold, irisZ],
  [0.56, irisZ - 0.75],
  [0.62, -2.6],
  [0.68, -9.5],
  [0.74, -26],
  [0.82, -70],
  [0.91, -140],
  [1, -205],
])
const fov = monotone([
  [0, 24],
  [0.2, 32],
  [0.38, 52],
  [0.5, 68],
  [0.64, 74],
  [0.78, 58],
  [1, 50],
])
const near = monotone([
  [0, 0.05],
  [0.3, 0.02],
  [0.44, 0.006],
  [0.56, 0.006],
  [0.66, 0.05],
  [0.78, 0.2],
  [1, 0.3],
])
// Past the pupil the path leaves the axis, so near and far objects separate.
const x = monotone([
  [0, 0],
  [0.68, 0],
  [0.8, 9],
  [0.9, 2],
  [1, -10],
])
const y = monotone([
  [0, 0],
  [0.68, 0],
  [0.82, 5],
  [1, 11],
])
export const blackHole = { x: 6, y: 20, z: -380, radius: 13 } as const

export function sampleJourney(progress: number, pose: Pose = {} as Pose): Pose {
  const p = clamp(progress)
  const beyond = smoothstep(0.64, 0.84, p)
  pose.x = x(p)
  pose.y = y(p)
  pose.z = z(p)
  // Straight ahead inside the eye, then towards the black hole.
  const ahead = pose.z - 40
  pose.tx = beyond * blackHole.x * 0.8 + (1 - beyond) * pose.x
  pose.ty = beyond * blackHole.y * 0.75 + (1 - beyond) * pose.y
  pose.tz = ahead + (blackHole.z - ahead) * beyond
  pose.roll = 0.5 * smoothstep(0.42, 0.7, p) - 0.5 * smoothstep(0.66, 0.92, p)
  pose.widen = smoothstep(0, 0.36, p)
  pose.fov = fov(p)
  pose.near = near(p)
  pose.gaze = 1 - smoothstep(0.03, 0.32, p)
  pose.open = smoothstep(0.22, 0.47, p)
  pose.lens = 1 - smoothstep(0.17, 0.33, p)
  pose.crystal = smoothstep(0.2, 0.5, p)
  pose.dissolve = smoothstep(0.31, 0.53, p)
  pose.tunnel = smoothstep(0.24, 0.5, p)
  pose.cosmos = smoothstep(0.44, 0.7, p)
  return pose
}
