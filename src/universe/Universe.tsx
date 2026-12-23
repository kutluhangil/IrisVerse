import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import {
  BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DoubleSide, DynamicDrawUsage,
  Euler, Group, HalfFloatType, Line, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, RepeatWrapping, RingGeometry, SRGBColorSpace, Scene,
  SphereGeometry, Texture, TextureLoader, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import { blackHole } from '../core/journey.ts'
import { pose } from '../core/Director.tsx'
import { Spring, smoothstep } from '../core/math.ts'
import { settings, type Tier } from '../core/quality.ts'
import { realms } from '../core/realms.ts'
import { session } from '../core/session.ts'
import { get, set, useStore } from '../core/store.ts'
import { HISTORY, TRACE, trace } from '../core/trace.ts'
import { shared } from '../core/uniforms.ts'
import { glow, useGeometry, useMaterial } from '../fx/useMaterial.ts'
import { orbitTrackPoints, planets, stepOrbits, type Planet } from './catalog.ts'
import {
  airFragment, armillaryFragment, backdropFragment, cloudFragment, cometFragment, cometVertex, dustFragment, dustVertex,
  emberPlumeFragment, emberPlumeVertex, holeFragment, holeVertex, jetFragment, jetVertex, nebulaFragment, orbitFragment,
  orbitVertex, planetFragment, planetVertex, ringFragment, ringRockFragment, ringRockVertex, screenVertex, softenFragment,
  starFragment, starVertex, traceFragment, traceVertex,
} from './cosmos.glsl.ts'
import { beltFragment, beltVertex } from './crystal.glsl.ts'
import {
  armillaryGeometry, beltGeometry, cometTailGeometry, dustGeometry, emberPlumeGeometry, jetConeGeometry,
  ringRockGeometry, starGeometry,
} from './geometry.ts'

const holeAt = { value: new Vector3(blackHole.x, blackHole.y, blackHole.z) }
/** Premultiplied alpha: light and coverage are written separately. */
const layered = {
  transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
} as const
const plainVertex = /* glsl */ `
varying vec3 vObject, vWorld, vNormalW, vLocal;
void main() {
  vObject = vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz; vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`

/** Marches the gas into a small target that the backdrop and the lens read. */
function Nebula({ tier, map }: { tier: Tier; map: { value: WebGLRenderTarget['texture'] | null } }) {
  const quality = settings[tier]
  const gl = useThree((s) => s.gl) as WebGLRenderer
  const { size, viewport } = useThree()
  const view = useMemo(
    () => ({
      uCam: { value: new Vector3() }, uRight: { value: new Vector3() }, uUp: { value: new Vector3() },
      uForward: { value: new Vector3() }, uView: { value: new Vector2() }, uHole: holeAt,
    }),
    [],
  )
  const gas = useMaterial(
    () => ({
      vertexShader: screenVertex, fragmentShader: nebulaFragment, uniforms: view, depthTest: false, depthWrite: false,
      defines: { STEPS: quality.nebulaSteps },
    }),
    [quality.nebulaSteps],
  )
  const back = useMaterial(() => ({
    vertexShader: screenVertex, fragmentShader: backdropFragment, uniforms: { uMap: map }, depthTest: false, depthWrite: false,
  }))
  const plane = useGeometry(() => new PlaneGeometry(2, 2))
  const raw = useMemo(() => ({ value: null as WebGLRenderTarget['texture'] | null }), [])
  const soft = useMaterial(() => ({
    vertexShader: screenVertex, fragmentShader: softenFragment, uniforms: { uMap: raw }, depthTest: false, depthWrite: false,
  }))
  const [marched, target] = useMemo(
    () =>
      [0, 1].map(
        () => new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }),
      ),
    [],
  )
  useEffect(
    () => () => {
      marched.dispose()
      target.dispose()
    },
    [marched, target],
  )
  const stage = useMemo(() => {
    const mesh = new Mesh(plane, gas)
    mesh.frustumCulled = false
    return { mesh, scene: new Scene().add(mesh), camera: new OrthographicCamera() }
  }, [plane, gas])
  const screen = useRef<Mesh>(null)

  useFrame(({ camera }) => {
    const on = pose.cosmos > 0.002
    if (screen.current) screen.current.visible = on
    if (!on) return
    const lens = camera as PerspectiveCamera
    const k = quality.nebulaScale * Math.min(1.5, viewport.dpr)
    for (const t of [marched, target]) t.setSize(Math.round(size.width * k), Math.round(size.height * k))
    raw.value = marched.texture
    map.value = target.texture
    view.uCam.value.copy(lens.position)
    lens.matrixWorld.extractBasis(view.uRight.value, view.uUp.value, view.uForward.value)
    view.uForward.value.negate()
    view.uView.value.set(Math.tan((lens.fov * Math.PI) / 360), size.width / size.height)
    const previous = gl.getRenderTarget()
    stage.mesh.material = gas
    gl.setRenderTarget(marched)
    gl.render(stage.scene, stage.camera)
    stage.mesh.material = soft
    gl.setRenderTarget(target)
    gl.render(stage.scene, stage.camera)
    gl.setRenderTarget(previous)
  }, -50)
  return <mesh ref={screen} geometry={plane} material={back} renderOrder={-1000} frustumCulled={false} />
}

/** Ray-traced black hole + twin relativistic polar plasma jets + clickable core target. */
function Hole({ tier, map }: { tier: Tier; map: { value: WebGLRenderTarget['texture'] | null } }) {
  const quality = settings[tier]
  const lean = useMemo(() => ({ x: new Spring(), y: new Spring() }), [])
  const local = useMemo(
    () => ({
      uMap: map, uHole: holeAt, uScale: { value: blackHole.radius }, uReach: { value: blackHole.radius * 10 },
      uDisc: { value: new Matrix3() }, uSpace: { value: new Matrix4() },
    }),
    [map],
  )
  const material = useMaterial(
    () => ({
      vertexShader: holeVertex, fragmentShader: holeFragment, uniforms: local, defines: { STEPS: quality.lensSteps },
      ...layered,
    }),
    [quality.lensSteps],
  )
  const jetMat = useMaterial(() => ({
    vertexShader: jetVertex, fragmentShader: jetFragment, side: DoubleSide, ...glow,
  }))
  const plane = useGeometry(() => new PlaneGeometry(2, 2))
  const jetsGeo = useGeometry(() => jetConeGeometry(44, 32))
  const hitGeo = useGeometry(() => new SphereGeometry(blackHole.radius * 3.8, 16, 12))
  const jetMesh = useRef<Mesh>(null)
  const down = useRef({ x: 0, y: 0 })
  const scratch = useMemo(() => ({ m: new Matrix4(), e: new Euler() }), [])
  const active = () => pose.cosmos > 0.9 && session.progress > 0.68

  useFrame(({ camera }, dt) => {
    const face = smoothstep(0.80, 0.985, session.progress)
    const { pointer } = session
    const px = lean.x.step(pointer.inside ? pointer.x : 0, 2.5, Math.min(dt, 0.05))
    const py = lean.y.step(pointer.inside ? pointer.y : 0, 2.5, Math.min(dt, 0.05))
    scratch.e.set(0.17 + face * 1.12 - py * 0.22 * face, 0, 0.30 * (1 - face) - px * 0.26 * face, 'XYZ')
    scratch.m.makeRotationFromEuler(scratch.e)
    local.uDisc.value.setFromMatrix4(scratch.m).transpose()
    local.uSpace.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (jetMesh.current) {
      if (shared.uCoreKind.value > 0.5 && shared.uCoreKind.value < 1.5) {
        // Cryo-Pulsar: rapidly sweeping oblique magnetic lighthouse beams!
        jetMesh.current.rotation.set(0.46, shared.uTime.value * 1.9, 0.38, 'YXZ')
      } else {
        jetMesh.current.rotation.copy(scratch.e)
      }
    }
  })
  return (
    <>
      <mesh geometry={plane} material={material} renderOrder={1} frustumCulled={false} />
      <mesh ref={jetMesh} geometry={jetsGeo} material={jetMat} position={holeAt.value} scale={blackHole.radius} renderOrder={2} frustumCulled={false} />
      <mesh
        geometry={hitGeo}
        position={holeAt.value}
        visible={false}
        onPointerOver={(e) => {
          if (!active()) return
          e.stopPropagation()
          set({ hover: 'core' })
        }}
        onPointerOut={() => {
          if (get().hover === 'core') set({ hover: null })
        }}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY } }}
        onClick={(e) => {
          if (!active() || Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 7) return
          e.stopPropagation()
          set({ planet: 'core', tour: false })
        }}
      />
    </>
  )
}

interface CometSpec {
  rx: number
  rz: number
  yBase: number
  yAmp: number
  speed: number
  phase: number
  tailLen: number
}
const cometSpecs: readonly CometSpec[] = [
  { rx: 145, rz: 195, yBase: 32, yAmp: 28, speed: 0.055, phase: 0.4, tailLen: 42 },
  { rx: 185, rz: 140, yBase: -24, yAmp: 34, speed: -0.042, phase: 2.6, tailLen: 36 },
  { rx: 115, rz: 165, yBase: 14, yAmp: 22, speed: 0.068, phase: 4.5, tailLen: 30 },
]

/** Three passing comets with anti-black-hole cerulean ion tails & trailing dust fans. */
function Comets() {
  const geo = useGeometry(() => cometTailGeometry(34))
  return (
    <>
      {cometSpecs.map((spec, i) => (
        <Comet key={i} spec={spec} geometry={geo} />
      ))}
    </>
  )
}
function Comet({ spec, geometry }: { spec: CometSpec; geometry: BufferGeometry }) {
  const uniforms = useMemo(
    () => ({
      uCometPos: { value: new Vector3() },
      uIonDir: { value: new Vector3(0, 0, 1) },
      uDustDir: { value: new Vector3(0, 0, 1) },
      uTailLen: { value: spec.tailLen },
    }),
    [spec.tailLen],
  )
  const material = useMaterial(() => ({
    vertexShader: cometVertex, fragmentShader: cometFragment, uniforms, side: DoubleSide, ...glow,
  }))
  const prev = useMemo(() => new Vector3(), [])
  useFrame(() => {
    const t = shared.uTime.value * spec.speed + spec.phase
    const x = blackHole.x + Math.cos(t) * spec.rx
    const y = blackHole.y + spec.yBase + Math.sin(t * 1.5) * spec.yAmp
    const z = blackHole.z + 115 + Math.sin(t) * spec.rz
    // Previous position slightly earlier along orbit for dust trail tangent.
    const tp = t - 0.05 * Math.sign(spec.speed)
    prev.set(
      blackHole.x + Math.cos(tp) * spec.rx,
      blackHole.y + spec.yBase + Math.sin(tp * 1.5) * spec.yAmp,
      blackHole.z + 115 + Math.sin(tp) * spec.rz,
    )
    uniforms.uCometPos.value.set(x, y, z)
    // Ion tail points strictly away from the black hole's radiation pressure.
    uniforms.uIonDir.value.set(x - blackHole.x, y - blackHole.y, z - blackHole.z).normalize()
    // Dust tail curves backward along the comet's trajectory.
    uniforms.uDustDir.value.subVectors(prev, uniforms.uCometPos.value).normalize()
  })
  return <mesh geometry={geometry} material={material} renderOrder={4} frustumCulled={false} />
}

/** Gossamer orbital tracks around the black hole, highlighting hovered or focused worlds. */
function OrbitTracks() {
  return (
    <>
      {planets.map((p) => (
        <OrbitTrack key={p.id} planet={p} />
      ))}
    </>
  )
}
function OrbitTrack({ planet }: { planet: Planet }) {
  const geometry = useGeometry(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(orbitTrackPoints(planet, 160), 3))
    return g
  })
  const focus = useMemo(() => ({ value: 0 }), [])
  const tint = useMemo(() => ({ value: new Color(...planet.air).lerp(new Color(1, 0.9, 0.78), 0.45) }), [planet])
  const lastEye = useRef('')
  const material = useMaterial(() => ({
    vertexShader: orbitVertex, fragmentShader: orbitFragment, uniforms: { uTint: tint, uFocus: focus, uHole: holeAt }, ...layered,
  }))
  const line = useMemo(() => new Line(geometry, material), [geometry, material])
  useFrame((_, dt) => {
    const state = get()
    if (lastEye.current !== state.eye) {
      lastEye.current = state.eye
      const air = realms[state.eye].worlds[planet.id].air
      tint.value.setRGB(...air).lerp(new Color(1, 0.92, 0.84), 0.42)
    }
    const active = state.planet === planet.id || state.hover === planet.id ? 1 : 0
    focus.value += (active - focus.value) * Math.min(1, dt * 6)
  })
  return <primitive object={line} renderOrder={0} frustumCulled={false} />
}

function Structures({ tier }: { tier: Tier }) {
  const quality = settings[tier]
  const tilt = useMemo(() => new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0.42, 0, -0.24))), [])
  const belt = useMaterial(() => ({
    vertexShader: beltVertex, fragmentShader: beltFragment, side: DoubleSide,
    uniforms: { uCentre: holeAt, uTilt: { value: tilt } },
  }))
  const beltShape = useGeometry(() => beltGeometry(quality.shards), [quality.shards])
  const brass = useMaterial(() => ({ vertexShader: plainVertex, fragmentShader: armillaryFragment, uniforms: { uHole: holeAt }, side: DoubleSide, ...layered }))
  const hoop = useGeometry(() => armillaryGeometry(256, 0.974, 1.0, 0.0052))
  const rings = useRef<(Mesh | null)[]>([])
  useFrame((_, dt) => {
    const speed = Math.min(dt, 0.05) * (1 + session.reactor.level * 2)
    rings.current.forEach((ring, i) => ring?.rotateOnAxis(axes[i], speed * (0.022 - i * 0.005)))
  })
  return (
    <>
      <mesh geometry={beltShape} material={belt} frustumCulled={false} />
      {hoops.map((h, i) => (
        <mesh key={i} ref={(m) => { rings.current[i] = m }} geometry={hoop} material={brass}
          position={holeAt.value} rotation={h.rotation} scale={h.radius} renderOrder={2} frustumCulled={false} />
      ))}
    </>
  )
}
const hoops: { radius: number; rotation: [number, number, number] }[] = [
  { radius: 151, rotation: [1.25, 0.3, 0] },
  { radius: 163, rotation: [0.5, 0.9, 0.4] },
  { radius: 176, rotation: [1.9, -0.5, 0.2] },
]
const axes = [new Vector3(0.2, 1, 0).normalize(), new Vector3(1, 0.3, 0).normalize(), new Vector3(0.4, -1, 0.1).normalize()]

/** Echo's ring: luminous continuous voice ribbon + shimmering particle halo. */
function VoiceRing({ radius }: { radius: number }) {
  const pointsGeo = useGeometry(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(TRACE * 2 * 3), 3))
    const a = new BufferAttribute(trace.points, 4)
    a.setUsage(DynamicDrawUsage)
    g.setAttribute('aTrace', a)
    g.setAttribute('aSpread', new BufferAttribute(Float32Array.from({ length: TRACE * 2 }, (_, i) => i % 2), 1))
    return g
  })
  const ribbonGeo = useGeometry(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(TRACE * 2 * 3), 3))
    const a = new BufferAttribute(trace.points, 4)
    a.setUsage(DynamicDrawUsage)
    g.setAttribute('aTrace', a)
    g.setAttribute('aSpread', new BufferAttribute(Float32Array.from({ length: TRACE * 2 }, (_, i) => i % 2), 1))
    const idx: number[] = []
    for (let i = 0; i < TRACE - 1; i++) {
      const k = i * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    g.setIndex(idx)
    return g
  })
  const pointsMat = useMaterial(() => ({
    vertexShader: traceVertex, fragmentShader: traceFragment, uniforms: { uRadius: { value: radius } }, ...glow,
  }))
  const ribbonMat = useMaterial(() => ({
    vertexShader: traceVertex.replace('varying vec3 vColor;', 'varying vec3 vColor;\nvarying float vEdge;\nvarying float vLive;').replace('gl_PointSize =', 'vEdge = aSpread; vLive = live; gl_PointSize ='),
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vEdge;
      varying float vLive;
      void main() {
        float dist = abs(vEdge - 0.5) * 2.0;
        float core = exp(-dist * dist * 14.0);
        gl_FragColor = finite(vec4(vColor * core * 0.28 * smoothstep(0.5, 1.0, vLive), 0.0));
      }
    `,
    uniforms: { uRadius: { value: radius } },
    side: DoubleSide,
    ...glow,
  }))
  const seen = useRef(-1)
  useFrame(() => {
    if (seen.current === trace.written) return
    seen.current = trace.written
    pointsGeo.attributes.aTrace.needsUpdate = true
    ribbonGeo.attributes.aTrace.needsUpdate = true
  })
  // Rendered inside Echo's scaled planet group, so unscale radius to 1.0 world ratio.
  return (
    <group scale={1 / radius} rotation={[0.42, 0, 0.3]}>
      <mesh geometry={ribbonGeo} material={ribbonMat} renderOrder={4} frustumCulled={false} />
      <points geometry={pointsGeo} material={pointsMat} renderOrder={5} frustumCulled={false} />
    </group>
  )
}

const history = {
  map: { value: null as DataTexture | null },
  head: { value: 0 },
}
const turning = new Matrix4()
const ringAxis = ({ ring }: Planet) => new Vector3(0, 0, 1).applyEuler(new Euler(...(ring?.tilt ?? [0, 0, 0])))

const planetBase = import.meta.env.BASE_URL + 'textures/planets/'
const planetFiles = [
  'ember', 'ember-data',
  'viridian', 'viridian-data', 'viridian-clouds',
  'amethyst',
  'mirror', 'mirror-data',
].map((n) => `${planetBase}${n}.webp`)
const blankMap = new Texture()

interface PlanetMaps {
  map: Texture
  data: Texture
  clouds: Texture
}

function World({ planet, detail, maps, tier }: { planet: Planet; detail: number; maps: PlanetMaps; tier: Tier }) {
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const moon = useRef<Mesh>(null)
  const hover = useMemo(() => ({ value: 0 }), [])
  const air = useMemo(() => ({ value: new Vector3(...planet.air) }), [planet])
  const surfaceTint = useMemo(() => ({ value: new Vector3(1, 1, 1) }), [])
  const accentTint = useMemo(() => ({ value: new Vector3(...realms.hazel.worlds[planet.id].accentTint) }), [planet.id])
  const lastEye = useRef('')
  const centreP = useMemo(() => ({ value: new Vector3(...planet.position) }), [planet])
  const moonPos = useMemo(() => ({ value: new Vector3(0, 1e6, 0) }), [])
  const shepherd = useMemo(() => ({ value: 0 }), [])
  const turned = useMemo(() => ({ value: new Matrix3() }), [])
  const ringEuler = useMemo(() => new Euler(...(planet.ring?.tilt ?? [0, 0, 0])), [planet])
  const scratchMoon = useMemo(() => new Vector3(), [])
  const hasClouds = planet.kind === 0 || planet.kind === 1

  const surface = useMaterial(() => ({
    vertexShader: planetVertex, fragmentShader: planetFragment, defines: { KIND: planet.kind },
    uniforms: {
      uHole: holeAt, uAir: air, uSurfaceTint: surfaceTint, uAccentTint: accentTint,
      uHover: hover, uHistory: history.map, uHead: history.head, uBody: turned,
      uCentreP: centreP, uSize: { value: planet.radius }, uRingAxis: { value: ringAxis(planet) }, uMoonPos: moonPos,
      uPlanetMap: { value: maps.map }, uPlanetData: { value: maps.data }, uPlanetClouds: { value: maps.clouds },
    },
  }))
  const cloudMat = useMaterial(() => ({
    vertexShader: plainVertex, fragmentShader: cloudFragment, ...layered,
    uniforms: {
      uHole: holeAt, uAir: air, uKind: { value: planet.kind }, uMoonPos: moonPos, uSize: { value: planet.radius },
      uPlanetClouds: { value: maps.clouds }, uPlanetData: { value: maps.data },
    },
  }))
  const halo = useMaterial(() => ({
    vertexShader: plainVertex, fragmentShader: airFragment, side: BackSide,
    uniforms: { uHole: holeAt, uAir: air, uHover: hover, uKind: { value: planet.kind } }, ...glow,
  }))
  const plumeMat = useMaterial(() => ({
    vertexShader: emberPlumeVertex, fragmentShader: emberPlumeFragment, ...glow,
  }))
  const moonMat = useMaterial(() => ({
    vertexShader: plainVertex,
    fragmentShader: /* glsl */ `
      precision highp sampler3D;
      uniform sampler3D uNoise;
      uniform float uCosmos;
      uniform vec3 uHole;
      varying vec3 vObject;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 p = normalize(vObject);
        vec3 n = normalize(vNormalW), v = normalize(cameraPosition - vWorld);
        vec3 l = normalize(uHole - vWorld + vec3(0.0, 62.0, 128.0));
        vec4 m1 = texture(uNoise, p * 1.4 + 0.15);
        vec4 m2 = texture(uNoise, p * 4.6 + 0.52);
        float crater = smoothstep(0.25, 0.72, m1.a) * 0.65 + m2.r * 0.35;
        vec3 albedo = mix(vec3(0.18, 0.19, 0.22), vec3(0.56, 0.54, 0.52), crater);
        float d = max(dot(n, l), 0.0);
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
        vec3 c = albedo * (vec3(1.0, 0.90, 0.76) * d * 2.5 + vec3(0.05, 0.07, 0.11) * 0.5) + vec3(0.35, 0.45, 0.62) * rim * 0.18;
        gl_FragColor = finite(vec4(c * smoothstep(0.0, 0.6, uCosmos), 1.0));
      }
    `,
    uniforms: { uHole: holeAt },
  }))
  const ball = useGeometry(() => new SphereGeometry(1, detail, Math.round(detail * (planet.kind === 4 ? 1.5 : 0.72))), [detail])
  const cloudShell = useGeometry(() => new SphereGeometry(planet.kind === 0 ? 1.022 : 1.018, 64, 48))
  const shell = useGeometry(() => new SphereGeometry(planet.kind === 1 || planet.kind === 2 ? 1.068 : 1.048, 56, 40))
  const plumeGeo = useGeometry(() => emberPlumeGeometry(tier === 'low' ? 180 : 420), [tier])
  const moonGeo = useGeometry(() => new SphereGeometry(planet.kind === 2 ? 0.052 : 0.095, 24, 18))
  const target = useGeometry(() => new SphereGeometry(1.35, 12, 8))
  const down = useRef({ x: 0, y: 0 })
  const active = () => pose.cosmos > 0.9 && session.progress > 0.68

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05)
    const state = get()
    if (lastEye.current !== state.eye) {
      lastEye.current = state.eye
      const skin = realms[state.eye].worlds[planet.id]
      air.value.set(...skin.air)
      surfaceTint.value.set(...skin.surfaceTint)
      accentTint.value.set(...skin.accentTint)
    }
    // Sync planet group & shader uniforms to live Keplerian orbital position.
    if (root.current) root.current.position.set(...planet.position)
    centreP.value.set(...planet.position)
    if (body.current) {
      body.current.rotation.y += step * planet.spin
      turned.value.setFromMatrix4(turning.makeRotationFromEuler(body.current.rotation))
    }
    if (moon.current) {
      if (planet.kind === 2) {
        // Shepherd moon orbiting right inside Amethyst's tilted ring plane along the Encke gap!
        const a = shared.uTime.value * 0.24 + 1.4
        shepherd.value = a
        const r = 1.45 + 0.84 * (2.5 - 1.45) // exact Encke gap radius
        scratchMoon.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(ringEuler)
        moon.current.position.copy(scratchMoon)
      } else {
        // Viridian's eclipsing moon: orbits periodically across the sunlit face to cast a real eclipse shadow.
        const a = shared.uTime.value * 0.16 + 0.9
        const orbitR = 1.92
        moon.current.position.set(Math.cos(a) * orbitR, Math.sin(a * 0.65) * 0.34, Math.sin(a) * orbitR)
        moonPos.value.copy(moon.current.position).multiplyScalar(planet.radius).add(centreP.value)
      }
    }
    const on = get().hover === planet.id && get().planet !== planet.id
    hover.value += ((on ? 1 : 0) - hover.value) * Math.min(1, dt * 7)
  })
  const enter = (e: ThreeEvent<PointerEvent>) => {
    if (!active()) return
    e.stopPropagation()
    set({ hover: planet.id })
  }
  const leave = () => {
    if (get().hover === planet.id) set({ hover: null })
  }
  return (
    <group ref={root} position={planet.position} scale={planet.radius}>
      <group ref={body} rotation={[0.2, 0, 0.12]}>
        <mesh geometry={ball} material={surface} />
        {hasClouds && <mesh geometry={cloudShell} material={cloudMat} renderOrder={3} />}
        {planet.kind === 0 && <points geometry={plumeGeo} material={plumeMat} renderOrder={4} />}
      </group>
      <mesh geometry={shell} material={halo} renderOrder={4} />
      {(planet.kind === 1 || planet.kind === 2) && <mesh ref={moon} geometry={moonGeo} material={moonMat} renderOrder={4} />}
      {planet.ring && <PlanetRing {...planet.ring} centreP={centreP} size={planet.radius} shepherd={shepherd} tier={tier} />}
      {planet.kind === 4 && <VoiceRing radius={planet.radius} />}
      <mesh
        geometry={target}
        visible={false}
        onPointerOver={enter}
        onPointerOut={leave}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY } }}
        onClick={(e) => {
          if (!active() || Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 7) return
          e.stopPropagation()
          // Clicking Echo while already focused triggers a live pole-to-pole harmonic replay pulse!
          if (planet.id === 'echo' && get().planet === 'echo') {
            session.echoPulse = 1
            session.reactor.emit('touch', 0.9)
            return
          }
          set({ planet: planet.id, tour: false })
        }}
      />
    </group>
  )
}
function PlanetRing({
  inner, outer, tilt, centreP, size, shepherd, tier,
}: NonNullable<Planet['ring']> & {
  centreP: { value: Vector3 }
  size: number
  shepherd: { value: number }
  tier: Tier
}) {
  const shape = useGeometry(() => new RingGeometry(inner, outer, 192, 1))
  const material = useMaterial(() => ({
    vertexShader: plainVertex, fragmentShader: ringFragment, side: DoubleSide, ...layered,
    uniforms: { uHole: holeAt, uInner: { value: inner }, uOuter: { value: outer }, uCentreP: centreP, uSize: { value: size }, uShepherd: shepherd },
  }))
  const rockGeo = useGeometry(() => ringRockGeometry(tier === 'low' ? 320 : 850, inner, outer), [tier, inner, outer])
  const rockMat = useMaterial(() => ({
    vertexShader: ringRockVertex, fragmentShader: ringRockFragment, transparent: true,
    uniforms: { uHole: holeAt, uCentreP: centreP, uSize: { value: size } },
  }))
  return (
    <group rotation={tilt}>
      <mesh geometry={shape} material={material} renderOrder={5} />
      <mesh geometry={rockGeo} material={rockMat} renderOrder={5} frustumCulled={false} />
    </group>
  )
}

export function Universe({ tier }: { tier: Tier }) {
  const quality = settings[tier]
  const group = useRef<Group>(null)
  const map = useMemo(() => ({ value: null as WebGLRenderTarget['texture'] | null }), [])
  const [embMap, embData, virMap, virData, virClouds, ameMap, mirMap, mirData] = useLoader(TextureLoader, planetFiles)
  const planetMaps = useMemo<Record<number, PlanetMaps>>(() => {
    for (const t of [embMap, virMap, ameMap, mirMap]) t.colorSpace = SRGBColorSpace
    for (const t of [embMap, embData, virMap, virData, virClouds, ameMap, mirMap, mirData]) {
      t.wrapS = RepeatWrapping
      t.minFilter = LinearMipmapLinearFilter
      t.magFilter = LinearFilter
      t.anisotropy = 8
      t.needsUpdate = true
    }
    return {
      0: { map: embMap, data: embData, clouds: blankMap },
      1: { map: virMap, data: virData, clouds: virClouds },
      2: { map: ameMap, data: blankMap, clouds: blankMap },
      3: { map: mirMap, data: mirData, clouds: blankMap },
      4: { map: blankMap, data: blankMap, clouds: blankMap },
    }
  }, [embMap, embData, virMap, virData, virClouds, ameMap, mirMap, mirData])
  const star = useMaterial(() => ({ vertexShader: starVertex, fragmentShader: starFragment, uniforms: { uHole: holeAt }, ...glow }))
  const starShape = useGeometry(() => starGeometry(quality.stars), [quality.stars])
  const dust = useMaterial(() => ({ vertexShader: dustVertex, fragmentShader: dustFragment, ...glow }))
  const dustShape = useGeometry(() => dustGeometry(tier === 'low' ? 600 : 1500), [tier])
  const { gl } = useThree()
  const pointing = useStore((s) => s.hover !== null)
  useEffect(() => {
    gl.domElement.style.cursor = pointing ? 'pointer' : ''
  }, [gl, pointing])
  useMemo(() => {
    const t = new DataTexture(trace.history, HISTORY, 1)
    t.wrapS = RepeatWrapping
    t.magFilter = t.minFilter = LinearFilter
    t.needsUpdate = true
    history.map.value = t
  }, [])
  useEffect(() => () => history.map.value?.dispose(), [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const { reactor } = session
    // Advance Keplerian planetary orbits gently around the black hole.
    stepOrbits(shared.uTime.value)
    // Written from the first word on, long before the visitor sees the ring.
    const page = trace.historyHead
    trace.step(dt, shared.uTime.value, reactor.level, reactor.bright)
    if (page !== trace.historyHead) history.map.value!.needsUpdate = true
    history.head.value = (trace.historyHead + 0.5) / HISTORY
    if (group.current) group.current.visible = pose.cosmos > 0.002
  }, -60)
  return (
    <group ref={group}>
      <Nebula tier={tier} map={map} />
      <points geometry={starShape} material={star} renderOrder={3} frustumCulled={false} />
      <points geometry={dustShape} material={dust} renderOrder={4} frustumCulled={false} />
      <Hole tier={tier} map={map} />
      <OrbitTracks />
      <Comets />
      <Structures tier={tier} />
      {planets.map((p) => (
        <World key={p.id} planet={p} detail={quality.planetDetail} maps={planetMaps[p.kind]} tier={tier} />
      ))}
    </group>
  )
}
