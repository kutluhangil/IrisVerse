import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CustomBlending, DoubleSide, Matrix3, OneFactor, OneMinusSrcAlphaFactor, Vector3, type Group, type Texture } from 'three'
import anatomy from './anatomy.json' with { type: 'json' }
import { settings, type Tier } from '../core/quality.ts'
import { eyePose, pose } from '../core/Director.tsx'
import { useGeometry, useMaterial } from '../fx/useMaterial.ts'
import { filmGeometry, irisGeometry, lashMesh, lidMesh, scleraGeometry } from './geometry.ts'
import { irisFragment, irisVertex } from './iris.glsl.ts'
import { ballVertex, filmFragment, lashFragment, lashVertex, lidFragment, lidVertex, scleraFragment } from './surface.glsl.ts'

const { image } = anatomy
export function Eye({ tier, skin, sclera }: { tier: Tier; skin: Texture; sclera: Texture }) {
  const quality = settings[tier]
  const ball = useRef<Group>(null)
  const face = useRef<Group>(null)
  const { size } = useThree()
  const local = useMemo(() => ({ uEyeCam: { value: new Vector3() }, uEyeToWorld: { value: new Matrix3() } }), [])
  const pixel = useMemo(() => ({ value: 0.001 }), [])

  const iris = useMaterial(
    () => ({
      vertexShader: irisVertex,
      fragmentShader: irisFragment,
      transparent: true,
      depthWrite: false,
      uniforms: local,
      defines: { RELIEF: quality.relief },
    }),
    [quality.relief],
  )
  const white = useMaterial(() => ({
    vertexShader: ballVertex,
    fragmentShader: scleraFragment,
    uniforms: { uSclera: { value: sclera } },
  }))
  const film = useMaterial(() => ({
    vertexShader: ballVertex,
    fragmentShader: filmFragment,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  }))
  const lid = useMaterial(() => ({
    vertexShader: lidVertex,
    fragmentShader: lidFragment,
    side: DoubleSide,
    uniforms: { uSkin: { value: skin } },
    defines: {
      PHOTO_PX: image.irisPx.toFixed(1),
      PHOTO_X: image.irisX.toFixed(1),
      PHOTO_Y: image.irisY.toFixed(1),
      PHOTO_W: image.width.toFixed(1),
      PHOTO_H: image.height.toFixed(1),
    },
  }))
  const lash = useMaterial(() => ({
    vertexShader: lashVertex.replace('attribute vec4 aLash;', 'uniform float uPixelSize;\nattribute vec4 aLash;'),
    fragmentShader: lashFragment,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uPixelSize: pixel },
  }))

  const irisShape = useGeometry(irisGeometry)
  const whiteShape = useGeometry(scleraGeometry)
  const filmShape = useGeometry(filmGeometry)
  const lidShape = useGeometry(lidMesh)
  const lashShape = useGeometry(() => lashMesh(quality.lashes), [quality.lashes])

  useFrame(({ camera }) => {
    const group = ball.current
    if (!group || !face.current) return
    group.rotation.set(eyePose.pitch, eyePose.yaw, 0, 'YXZ')
    group.updateMatrixWorld()
    local.uEyeCam.value.copy(camera.position)
    group.worldToLocal(local.uEyeCam.value)
    local.uEyeToWorld.value.setFromMatrix4(group.matrixWorld)
    // Once the camera is through, the eye is behind it.
    iris.depthWrite = pose.dissolve < 0.002
    group.visible = eyePose.visible
    face.current.visible = eyePose.faceVisible
    pixel.value = (Math.tan((eyePose.fov * Math.PI) / 360) * 1.1) / size.height
  })

  return (
    <>
      <group ref={ball}>
        <mesh geometry={irisShape} material={iris} renderOrder={3} frustumCulled={false} />
        <mesh geometry={whiteShape} material={white} frustumCulled={false} />
        <mesh geometry={filmShape} material={film} renderOrder={20} frustumCulled={false} />
      </group>
      <group ref={face}>
        <mesh geometry={lidShape} material={lid} frustumCulled={false} />
        <mesh geometry={lashShape} material={lash} renderOrder={30} frustumCulled={false} />
      </group>
    </>
  )
}
