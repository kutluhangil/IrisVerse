import { useEffect, useMemo } from 'react'
import { CustomBlending, OneFactor, ShaderMaterial, type BufferGeometry, type IUniform, type ShaderMaterialParameters } from 'three'
import { shared } from '../core/uniforms.ts'

/** Pure addition. The built-in additive mode would multiply by alpha first. */
export const glow = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneFactor,
} as const

/**
 * A single NaN or infinity would be smeared over the whole picture by the
 * bloom chain. Tested on the bits, since fast-math may drop isnan().
 */
const guard = /* glsl */ `
vec4 finite(vec4 c) {
  bvec4 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec4(0x7f800000u));
  return any(bad) ? vec4(0.0) : clamp(c, 0.0, 48.0);
}
`

/** A shader material wired to the shared uniforms and disposed on unmount. */
export function useMaterial(
  make: () => ShaderMaterialParameters & { uniforms?: Record<string, IUniform> },
  deps: unknown[] = [],
) {
  const material = useMemo(() => {
    const parameters = make()
    // Assign after construction: the constructor would otherwise be free to copy.
    const m = new ShaderMaterial({
      ...parameters,
      fragmentShader: guard + parameters.fragmentShader,
      uniforms: { ...shared, ...parameters.uniforms },
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => () => material.dispose(), [material])
  return material
}
export function useGeometry<T extends BufferGeometry>(make: () => T, deps: unknown[] = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(make, deps)
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}
