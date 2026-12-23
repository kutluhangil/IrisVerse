import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { soundscape } from '../audio/synth.ts'
import { frame, portrait } from './framing.ts'
import { sampleJourney, stops, type Pose } from './journey.ts'
import { Blinker, Gaze, maxPitch } from './life.ts'
import { Spring, lerp, smoothstep } from './math.ts'
import { restPupil } from './reactor.ts'
import { session } from './session.ts'
import { get, set, type Chapter } from './store.ts'
import { stepTour } from './tour.ts'
import { publish, shared } from './uniforms.ts'
import { commitEye } from '../fx/eyeLoader.ts'
import { focusCamera } from '../universe/focus.ts'

/** Written here once per frame, read by the eye. */
export const eyePose = { yaw: 0, pitch: 0, visible: true, faceVisible: true, fov: 24 }
export const pose: Pose = sampleJourney(0)
/** The live camera and gaze, for the browser tests. */
export const view = { camera: undefined as PerspectiveCamera | undefined, gaze: undefined as Gaze | undefined }
export const blinker = new Blinker()

/**
 * Stations rendered behind the loading screen, so every shader and buffer is
 * on the graphics card before the visitor can scroll to it.
 */
const stations = [0, 0.3, 0.46, 0.56, 0.72, 0.9, 1, 0]
const chapterAt = (p: number): Chapter =>
  p < 0.13 ? 'eye' : p < 0.42 ? 'iris' : p < 0.66 ? 'passage' : p < 0.92 ? 'universe' : 'core'

/** Runs before everything else: sound, scroll and pointer in, camera and uniforms out. */
export function Director() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  view.camera = camera
  const life = useMemo(
    () => ({
      gaze: new Gaze(),
      px: new Spring(),
      py: new Spring(),
      shot: { x: 0, y: 0, fov: 24 },
      eye: new Vector3(),
      target: new Vector3(),
      quaternion: new Quaternion(),
      up: new Vector3(),
      turn: new Matrix4(),
      euler: new Euler(0, 0, 0, 'YXZ'),
      time: 0,
      station: 0,
      lastProgress: 0,
    }),
    [],
  )
  view.gaze = life.gaze

  useFrame(({ size }, delta) => {
    const dt = Math.min(delta, 0.05)
    const { reactor, demo, pointer } = session
    const { time } = life
    life.time += dt

    // Autopilot cinematic tour (if active).
    stepTour(dt)

    // Sound. A live microphone or playing music track wins over a finished demo phrase.
    if (demo.busy) reactor.feed(demo.step(dt))
    else {
      demo.step(dt)
      if ((session.micLive || session.musicLive) && session.hearing) reactor.feed(session.hearing)
      else reactor.hush()
    }
    reactor.step(dt)
    publish(reactor, time)

    // Scroll & warp speed tracking.
    const warming = life.station < stations.length
    const p = warming ? stations[life.station++] : session.progress
    if (warming && life.station === stations.length) set({ ready: true })
    const rawSpeed = warming ? 0 : Math.abs(p - life.lastProgress) / Math.max(dt, 0.004)
    life.lastProgress = p
    shared.uScrollSpeed.value += (Math.min(1.5, rawSpeed * 3.8) - shared.uScrollSpeed.value) * Math.min(1, dt * 8)

    // Echo replay pulse & black-hole singularity return flash decay.
    session.echoPulse = Math.max(0, session.echoPulse - dt * 0.52)
    shared.uEchoPulse.value = session.echoPulse
    shared.uSingularity.value = Math.max(0, shared.uSingularity.value - dt * 1.15)

    sampleJourney(p, pose)
    const chapter = chapterAt(p)
    if (!warming && get().chapter !== chapter) set({ chapter })
    const shot = frame(size.width / size.height, life.shot)

    // Subtle cursor micro-gravitational lensing in open space.
    pointer.speed = Math.max(0, pointer.speed - dt * 4.5)
    shared.uLensPos.value.set(pointer.x * 0.5 + 0.5, pointer.y * 0.5 + 0.5)
    const wantLens = !warming && pointer.inside && pose.cosmos > 0.65 && !get().planet
      ? Math.min(1, pointer.speed * 0.9) * smoothstep(0.65, 0.95, pose.cosmos)
      : 0
    shared.uLensPull.value += (wantLens - shared.uLensPull.value) * Math.min(1, dt * 7)

    // Update optional procedural spatial soundscape.
    soundscape.update()

    // Pointer. In the portrait it is measured from the pupil on screen.
    const halfV = Math.tan(MathUtils.degToRad(shot.fov / 2)) * (portrait.z - 1.9)
    const pupilX = -shot.x / (halfV * (size.width / size.height))
    const pupilY = -shot.y / halfV
    const px = pointer.inside ? pointer.x : 0
    const py = pointer.inside ? pointer.y : 0
    const look = life.gaze.step(
      dt,
      pointer.inside ? (pointer.x - pupilX) * 1.05 : 0,
      pointer.inside ? (pointer.y - pupilY) * 1.05 : 0,
      pose.gaze,
    )
    const headX = life.px.step(px, 3.4, dt)
    const headY = life.py.step(py, 3.4, dt)
    eyePose.yaw = look.yaw
    eyePose.pitch = look.pitch
    life.euler.set(look.pitch, look.yaw, 0)
    shared.uGaze.value.setFromMatrix4(life.turn.makeRotationFromEuler(life.euler))

    // Lids.
    if (reactor.flinch) blinker.now()
    const blink = blinker.step(dt, !warming && p < 0.2)
    const calm = pose.gaze
    shared.uBlink.value = blink * smoothstep(0, 0.4, calm)
    // Swap to the queued eye seamlessly at peak eyelid closure (zero pop).
    if (session.pendingEye && (shared.uBlink.value > 0.92 || p > 0.16)) {
      commitEye(session.pendingEye)
    }
    const gazeUp = -look.pitch / maxPitch
    shared.uLidUp.value = gazeUp * 0.028 + reactor.loud * 0.022 * calm
    shared.uLidLow.value = gazeUp * 0.018 - reactor.loud * 0.012 * calm

    // Journey.
    shared.uLens.value = pose.lens
    shared.uCrystal.value = pose.crystal
    shared.uDissolve.value = pose.dissolve
    shared.uTunnel.value = pose.tunnel
    shared.uCosmos.value = pose.cosmos
    const voice = reactor.pupil - restPupil
    shared.uPupil.value = Math.min(0.62, restPupil + voice * (1 - pose.open * 0.5) + pose.open * 0.24)

    // Camera.
    const near = 1 - pose.widen
    const deep = smoothstep(stops.passage + 0.12, stops.universe, p)
    const sway = near * 0.17 + pose.widen * (1 - deep) * 0.02 + deep * 3.2
    life.eye.set(
      shot.x * near + pose.x + headX * sway,
      shot.y * near + pose.y + headY * sway * 0.7,
      pose.z,
    )
    life.target.set(
      shot.x * near + pose.tx + headX * (near * 0.05 + deep * 34),
      shot.y * near + pose.ty + headY * (near * 0.012 + deep * 18),
      pose.widen > 0 ? lerp(1.9, pose.tz, smoothstep(0, 0.2, pose.widen)) : 1.9,
    )
    camera.position.copy(life.eye)
    life.up.set(Math.sin(pose.roll), Math.cos(pose.roll), 0)
    camera.up.copy(life.up)
    camera.lookAt(life.target)
    // Hand-held breath, plus a short jolt after a clap.
    if (!session.calm) {
      const k = reactor.shake * reactor.shake
      const reach = lerp(0.011, 0.016, deep)
      camera.rotateX((Math.sin(time * 61) * 0.6 + Math.sin(time * 37 + 1)) * k * reach)
      camera.rotateY((Math.sin(time * 53 + 2) * 0.6 + Math.sin(time * 41)) * k * reach)
      camera.rotateZ(Math.sin(time * 47 + 4) * k * reach * 0.8 + Math.sin(time * 0.31) * 0.0025)
    }
    const punch = session.calm ? 0 : reactor.punch * lerp(0.35, 1.4, deep)
    camera.fov = lerp(shot.fov, pose.fov * (size.width < size.height ? 1.15 : 1), pose.widen) - punch
    camera.near = pose.near
    camera.far = 1800
    focusCamera(camera, dt, deep)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    eyePose.fov = camera.fov
    eyePose.visible = pose.z > 1.0
    eyePose.faceVisible = p < 0.40

    // Waves inside the universe start just ahead of the visitor.
    if (reactor.waves.every((w) => w.age < 0 || w.age > 0.05)) {
      life.target.set(0, 0, -1).applyQuaternion(camera.quaternion)
      shared.uWaveOrigin.value.copy(camera.position).addScaledVector(life.target, 6)
    }
  }, -100)
  return null
}
shared.uRest.value.set(portrait.x, portrait.y, portrait.z)
