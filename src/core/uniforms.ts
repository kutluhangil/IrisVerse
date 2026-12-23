import { Color, DataTexture, Matrix3, Texture, Vector2, Vector3, Vector4 } from 'three'
import { WAVES, restPupil, waveCode, type Reactor } from './reactor.ts'

const blank = new Texture()
/**
 * One object per uniform, referenced by every material. The director writes
 * each value once per frame, so no material can lag behind another.
 */
export const shared = {
  uTime: { value: 0 },
  uLevel: { value: 0 },
  uLoud: { value: 0 },
  uBright: { value: 0.4 },
  uBands: { value: new Vector3() },
  uSnap: { value: 0 },
  uPunch: { value: 0 },
  uFlow: { value: 0 },
  uCharge: { value: 0 },
  uWaves: { value: Array.from({ length: WAVES }, () => new Vector4(-1, 0, 0, 1)) },
  uWaveOrigin: { value: new Vector3() },
  uPupil: { value: restPupil },
  uLens: { value: 1 },
  uCrystal: { value: 0 },
  uDissolve: { value: 0 },
  uTunnel: { value: 0 },
  uCosmos: { value: 0 },
  uScrollSpeed: { value: 0 },
  uEchoPulse: { value: 0 },
  uSingularity: { value: 0 },
  uLensPos: { value: new Vector2(0.5, 0.5) },
  uLensPull: { value: 0 },
  uCoreKind: { value: 0 },
  uRealmTintA: { value: new Color(1.0, 0.66, 0.28) },
  uRealmTintB: { value: new Color(0.24, 0.82, 0.96) },
  uRealmTintC: { value: new Color(0.10, 0.16, 0.30) },
  uSkinTint: { value: new Color(1.0, 1.0, 1.0) },
  uLashTint: { value: new Color(1.0, 1.0, 1.0) },
  uScleraTint: { value: new Color(1.0, 1.0, 1.0) },
  uArmillaryTint: { value: new Color(0.68, 0.50, 0.32) },
  uGoldLight: { value: new Color(1.0, 0.62, 0.22) },
  uBlink: { value: 0 },
  uLidUp: { value: 0 },
  uLidLow: { value: 0 },
  uRest: { value: new Vector3() },
  uMargins: { value: blank as Texture | DataTexture },
  uDetail: { value: blank },
  uLidSkin: { value: blank },
  uLidTone: { value: blank },
  uCorner: { value: blank },
  uNoise: { value: null as Texture | null },
  uEnv: { value: blank },
  uIris: { value: blank },
  uIrisData: { value: blank },
  uScleraData: { value: blank },
  uPixel: { value: 1 },
  /** Rotation of the eyeball. */
  uGaze: { value: new Matrix3() },
}
export type Shared = typeof shared

export function publish(r: Reactor, time: number) {
  shared.uTime.value = time
  shared.uLevel.value = r.level
  shared.uLoud.value = r.loud
  shared.uBright.value = r.bright
  shared.uBands.value.fromArray(r.bands)
  shared.uSnap.value = r.snap
  shared.uPunch.value = r.punch
  shared.uFlow.value = r.flow
  shared.uCharge.value = r.charge
  r.waves.forEach((w, i) => shared.uWaves.value[i].set(w.age, w.strength, waveCode[w.kind], w.life))
}
