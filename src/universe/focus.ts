import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { clamp, smoothstep, Spring } from '../core/math.ts'
import { nextEyeId } from '../core/realms.ts'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'
import { shared } from '../core/uniforms.ts'
import { switchEye } from '../fx/eyeLoader.ts'
import { blackHole, planets, type FocusId, type Planet } from './catalog.ts'

/** Travel to a planet or the black hole and back, layered on top of the scroll camera. */
const travel = new Spring(0)
let currentId: FocusId | undefined
let drift = 0
const turnYaw = new Spring(0)
const turnPitch = new Spring(0)
const zoomSpring = new Spring(1)
const at = new Vector3()
const centre = new Vector3()
const aim = new Vector3()
const side = new Vector3()
const up = new Vector3(0, 1, 0)
const turn = new Quaternion()
const matrix = new Matrix4()
let singularityLock = false
export const focusState = { amount: 0 }

function targetRadius(id: FocusId, planet?: Planet) {
  if (id === 'core') return blackHole.radius * 3.1
  if (!planet) return 10
  return planet.radius * (planet.ring ? 1.75 : planet.id === 'echo' ? 1.6 : 1)
}

export function focusCamera(camera: PerspectiveCamera, dt: number, deep: number) {
  const id = get().planet
  // Scrolling away from the universe lets go of the focus target.
  if (id && deep < 0.55) set({ planet: null })
  const wanted = id ?? undefined
  if (wanted && wanted !== currentId) {
    currentId = wanted
    drift = 0
    singularityLock = false
    session.orbit.yaw = session.orbit.pitch = 0
    session.orbit.zoom = 1
    turnYaw.value = turnPitch.value = 0
    zoomSpring.value = 1
  }
  const k = clamp(travel.step(wanted ? 1 : 0, wanted ? 1.9 : 2.4, dt))
  focusState.amount = k
  if (!currentId || k < 0.0005) return

  const planet = currentId === 'core' ? undefined : planets.find((p) => p.id === currentId)
  if (currentId !== 'core' && !planet) return

  if (!session.orbit.dragging) drift += dt * (currentId === 'core' ? 0.032 : 0.05)
  const { orbit } = session
  const minZoom = currentId === 'core' ? 0.28 : 0.42
  orbit.zoom = clamp(orbit.zoom, minZoom, 1.35)
  const z = zoomSpring.step(orbit.zoom, 7, dt)

  // Diving deep into any core singularity flashes and loops into the NEXT human eye & universe!
  if (currentId === 'core' && wanted === 'core' && z < 0.34 && k > 0.7 && !singularityLock) {
    singularityLock = true
    shared.uSingularity.value = 1
    session.reactor.emit('touch', 1.2)
    set({ planet: null, tour: false })
    void switchEye(nextEyeId(get().eye), true)
    session.travel?.(0)
  }

  const size = targetRadius(currentId, planet)
  if (currentId === 'core') centre.set(blackHole.x, blackHole.y, blackHole.z)
  else centre.set(...planet!.position)

  const yaw = (currentId === 'core' ? 0.22 : 0.55) + drift + turnYaw.step(orbit.yaw, 9, dt)
  const pitch = clamp((currentId === 'core' ? 0.14 : 0.24) + turnPitch.step(orbit.pitch, 9, dt), -1.2, 1.2)
  at.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    // Narrow screens need more room at the sides; zoom lets visitors skim right over craters/rings.
    .multiplyScalar(size * 3.5 * z * Math.max(1, 0.86 / camera.aspect))
    .add(centre)
  // Leave room for the caption on wide screens, centering cleanly as the visitor zooms in.
  const captionShift = smoothstep(0.52, 0.95, z)
  side.subVectors(centre, at).cross(up).normalize()
  aim.copy(centre).addScaledVector(side, camera.aspect > 1 ? -size * 0.62 * captionShift : 0)
  if (camera.aspect <= 1) aim.y -= size * 0.85 * captionShift
  const e = smoothstep(0, 1, k)
  // Swing wide instead of cutting straight through other planets.
  const arc = Math.sin(e * Math.PI) * 9
  camera.position.lerp(at, e)
  camera.position.y += arc
  turn.setFromRotationMatrix(matrix.lookAt(camera.position, aim, up))
  camera.quaternion.slerp(turn, smoothstep(0, 0.75, k))
  camera.fov = MathUtils.lerp(camera.fov, 40, e)
}
