import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { DoubleSide, type Group, type Points } from 'three'
import { settings, type Tier } from '../core/quality.ts'
import { pose } from '../core/Director.tsx'
import { shared } from '../core/uniforms.ts'
import { glow, useGeometry, useMaterial } from '../fx/useMaterial.ts'
import { growthFragment, growthVertex } from './crystal.glsl.ts'
import { growthGeometry, moteGeometry, tunnelGeometry } from './geometry.ts'
import { inkVertex, moteFragment, moteVertex, tunnelFragment, tunnelVertex } from './passage.glsl.ts'

/** Everything between the eye and the universe: crystals, throat, light. */
export function Passage({ tier }: { tier: Tier }) {
  const quality = settings[tier]
  const { size, viewport } = useThree()
  const group = useRef<Group>(null)
  const crystals = useRef<Group>(null)
  const motes = useRef<Points>(null)

  const throat = useMaterial(() => ({
    vertexShader: tunnelVertex, fragmentShader: tunnelFragment, side: DoubleSide, transparent: true, depthWrite: false,
  }))
  const growth = useMaterial(() => ({ vertexShader: growthVertex, fragmentShader: growthFragment, side: DoubleSide }))
  const mote = useMaterial(() => ({ vertexShader: moteVertex, fragmentShader: moteFragment, ...glow }))
  const ink = useMaterial(() => ({ vertexShader: inkVertex, fragmentShader: moteFragment, ...glow }))
  const throatShape = useGeometry(tunnelGeometry)
  const growthShape = useGeometry(() => growthGeometry(quality.crystals), [quality.crystals])
  const moteShape = useGeometry(() => moteGeometry(quality.motes), [quality.motes])
  const inkShape = useGeometry(() => moteGeometry(420, 71))

  useFrame(({ camera }) => {
    if (!group.current || !crystals.current || !motes.current) return
    const fov = (camera as unknown as { fov: number }).fov
    // Pixels covered by one world unit at a distance of one.
    shared.uPixel.value = (size.height * viewport.dpr) / (2 * Math.tan((fov * Math.PI) / 360))
    group.current.visible = pose.z > -24
    crystals.current.visible = pose.crystal > 0.002
    motes.current.visible = pose.dissolve > 0.002
  })
  return (
    <group ref={group}>
      <mesh geometry={throatShape} material={throat} renderOrder={2} frustumCulled={false} />
      <group ref={crystals}>
        <mesh geometry={growthShape} material={growth} frustumCulled={false} />
      </group>
      <points geometry={inkShape} material={ink} renderOrder={6} frustumCulled={false} />
      <points ref={motes} geometry={moteShape} material={mote} renderOrder={7} frustumCulled={false} />
    </group>
  )
}
