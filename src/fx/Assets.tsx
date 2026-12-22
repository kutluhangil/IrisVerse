import { useMemo, type ReactNode } from 'react'
import { useLoader, useThree } from '@react-three/fiber'
import { MirroredRepeatWrapping, SRGBColorSpace, TextureLoader, type Texture, type WebGLRenderer } from 'three'
import { shared } from '../core/uniforms.ts'
import { detailTexture, lidTexture, marginTexture, noiseVolume, studioTexture } from './bake.ts'

const base = import.meta.env.BASE_URL + 'textures/'
const files = ['iris', 'iris-data', 'sclera', 'skin', 'lid-tone', 'corner'].map((name) => `${base}${name}.webp`)

/** Loads the six maps, bakes the procedural ones and fills the shared uniforms. */
export function Assets({ children }: { children: (maps: { skin: Texture; sclera: Texture }) => ReactNode }) {
  const gl = useThree((s) => s.gl) as WebGLRenderer
  const [iris, data, sclera, skin, tone, corner] = useLoader(TextureLoader, files)
  useMemo(() => {
    for (const map of [iris, sclera, skin, tone, corner]) map.colorSpace = SRGBColorSpace
    skin.wrapS = skin.wrapT = MirroredRepeatWrapping
    for (const map of [iris, data, sclera, skin, tone, corner]) {
      map.anisotropy = 8
      map.needsUpdate = true
    }
    shared.uIris.value = iris
    shared.uIrisData.value = data
    shared.uLidTone.value = tone
    shared.uCorner.value = corner
    shared.uMargins.value = marginTexture()
    shared.uNoise.value = noiseVolume()
    shared.uEnv.value = studioTexture()
    shared.uDetail.value = detailTexture(gl).texture
    shared.uLidSkin.value = lidTexture(gl).texture
  }, [gl, iris, data, sclera, skin, tone, corner])
  return children({ skin, sclera })
}
