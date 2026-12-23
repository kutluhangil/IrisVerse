import { SRGBColorSpace, TextureLoader, type Texture } from 'three'
import { blinker } from '../core/Director.tsx'
import { applyRealmUniforms, realms, type EyeId } from '../core/realms.ts'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'
import { shared } from '../core/uniforms.ts'

interface EyeTextures {
  iris: Texture
  data: Texture
}

const base = import.meta.env.BASE_URL
const loader = new TextureLoader()
const cache = new Map<EyeId, EyeTextures>()
const inflight = new Map<EyeId, Promise<EyeTextures>>()
let requestSeq = 0

/** Registers the boot eye ('hazel') loaded by Assets so it is never fetched twice. */
export function registerInitialEye(id: EyeId, iris: Texture, data: Texture) {
  cache.set(id, { iris, data })
}

function loadTexture(url: string, srgb: boolean): Promise<Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        if (srgb) tex.colorSpace = SRGBColorSpace
        tex.anisotropy = 8
        tex.needsUpdate = true
        resolve(tex)
      },
      undefined,
      reject,
    )
  })
}

/** Lazily loads and caches a single eye's 2K iris + 1K PBR data maps. */
export function loadEyeTextures(id: EyeId): Promise<EyeTextures> {
  const hit = cache.get(id)
  if (hit) return Promise.resolve(hit)
  const pending = inflight.get(id)
  if (pending) return pending
  const r = realms[id]
  const job = Promise.all([loadTexture(base + r.irisFile, true), loadTexture(base + r.dataFile, false)])
    .then(([iris, data]) => {
      const pair = { iris, data }
      cache.set(id, pair)
      inflight.delete(id)
      return pair
    })
    .catch((err) => {
      inflight.delete(id)
      throw err
    })
  inflight.set(id, job)
  return job
}

/** Silently prefetches an eye's maps on hover/focus so clicking triggers an instant 0 ms blink swap. */
export function prefetchEye(id: EyeId) {
  if (!cache.has(id) && !inflight.has(id)) void loadEyeTextures(id).catch(() => {})
}

/** Applies cached textures + realm uniforms synchronously (0 ms shader recompile). */
export function commitEye(id: EyeId) {
  const pair = cache.get(id)
  if (!pair) return
  shared.uIris.value = pair.iris
  shared.uIrisData.value = pair.data
  applyRealmUniforms(id)
  session.pendingEye = null
  set({ eye: id, eyeSwitching: false })
}

/**
 * Switches to a new human eye & universe.
 * On the eye portrait, triggers a natural blink and swaps at peak lid closure (uBlink > 0.92).
 * Inside the universe (or with reduced motion / immediate flag), swaps cleanly right away.
 */
export async function switchEye(id: EyeId, immediate = false) {
  if (id === get().eye && !session.pendingEye) return
  const seq = ++requestSeq
  set({ eyeSwitching: true })
  try {
    await loadEyeTextures(id)
    if (seq !== requestSeq) return
    if (immediate || session.calm || session.progress >= 0.16) {
      commitEye(id)
      return
    }
    session.pendingEye = id
    blinker.now()
    // Safety fallback in case blink is interrupted or already mid-cycle.
    setTimeout(() => {
      if (session.pendingEye === id) commitEye(id)
    }, 340)
  } catch {
    if (seq === requestSeq) set({ eyeSwitching: false })
  }
}
