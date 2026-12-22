import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { clamp, smoothstep } from '../core/math.ts'
import { Spring } from '../core/math.ts'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'
import { planets, type Planet } from './catalog.ts'

/** Travel to a planet and back, layered on top of the scroll camera. */
const travel = new Spring(0)
let planet: Planet | undefined
let drift = 0
const turnYaw = new Spring(0)
const turnPitch = new Spring(0)
const at = new Vector3()
const centre = new Vector3()
const aim = new Vector3()
const side = new Vector3()
const up = new Vector3(0, 1, 0)
const turn = new Quaternion()
const matrix = new Matrix4()
export const focusState = { amount: 0 }

export function focusCamera(camera: PerspectiveCamera, dt: number, deep: number) {
  const id = get().planet
  // Scrolling away from the universe lets go of the planet.
  if (id && deep < 0.55) set({ planet: null })
  const wanted = id ? planets.find((p) => p.id === id) : undefined
  if (wanted && wanted !== planet) {
    planet = wanted
    drift = 0
    session.orbit.yaw = session.orbit.pitch = 0
    turnYaw.value = turnPitch.value = 0
  }
  const k = clamp(travel.step(wanted ? 1 : 0, wanted ? 1.9 : 2.4, dt))
  focusState.amount = k
  if (!planet || k < 0.0005) return
  if (!session.orbit.dragging) drift += dt * 0.05
  const { orbit } = session
  const size = planet.radius * (planet.ring ? 1.75 : planet.id === 'echo' ? 1.6 : 1)
  centre.set(...planet.position)
  const yaw = 0.55 + drift + turnYaw.step(orbit.yaw, 9, dt)
  const pitch = clamp(0.24 + turnPitch.step(orbit.pitch, 9, dt), -1.2, 1.2)
  at.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    // Narrow screens need more room at the sides.
    .multiplyScalar(size * 3.5 * Math.max(1, 0.86 / camera.aspect))
    .add(centre)
  // Leave room for the caption on wide screens.
  side.subVectors(centre, at).cross(up).normalize()
  aim.copy(centre).addScaledVector(side, camera.aspect > 1 ? -size * 0.62 : 0)
  if (camera.aspect <= 1) aim.y -= size * 0.85
  const e = smoothstep(0, 1, k)
  // Swing wide instead of cutting straight through other planets.
  const arc = Math.sin(e * Math.PI) * 9
  camera.position.lerp(at, e)
  camera.position.y += arc
  turn.setFromRotationMatrix(matrix.lookAt(camera.position, aim, up))
  camera.quaternion.slerp(turn, smoothstep(0, 0.75, k))
  camera.fov = MathUtils.lerp(camera.fov, 40, e)
}
