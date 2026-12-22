import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry } from 'three'
import { mulberry } from '../core/math.ts'
import { blackHole } from '../core/journey.ts'

const TAU = Math.PI * 2
/**
 * A six-sided crystal with an uneven shoulder and an off-centre tip. Every
 * triangle keeps its own corners so faces stay flat and edges can be drawn.
 */
function crystal(centred: boolean) {
  const random = mulberry(17)
  const ring = (z: number, r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * TAU + (random() - 0.5) * 0.35
      const k = r * (0.82 + random() * 0.36)
      return [Math.cos(a) * k, Math.sin(a) * k, z + (random() - 0.5) * 0.14 * (z > 0.3 ? 1 : 0)]
    })
  const foot = [0, 0, centred ? 0 : -0.05]
  const base = ring(centred ? 0.24 : 0, centred ? 0.95 : 0.7)
  const shoulder = ring(0.7, 1)
  const tip = [0.18, -0.12, 1]
  const position: number[] = []
  const edge: number[] = []
  const face = (a: number[], b: number[], c: number[], hideDiagonal = false) => {
    position.push(...a, ...b, ...c)
    // Barycentric coordinates; a hidden side never reaches zero.
    edge.push(1, hideDiagonal ? 1 : 0, 0, 0, 1, 0, 0, hideDiagonal ? 1 : 0, 1)
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6
    face(foot, base[j], base[i])
    face(base[i], base[j], shoulder[i], true)
    face(shoulder[i], base[j], shoulder[j], true)
    face(shoulder[i], shoulder[j], tip)
  }
  if (centred) for (let i = 2; i < position.length; i += 3) position[i] -= 0.5
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 3))
  return g
}

export function growthGeometry(count: number) {
  const random = mulberry(31)
  const g = crystal(false)
  const seed = new Float32Array(count * 4)
  const zone = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const tunnel = i % 5 < 2
    const h = random()
    seed.set([i * 2.399963 + random() * 0.4, random(), (tunnel ? 0.55 : 0.34) + 0.55 * h ** 3, h], i * 4)
    zone[i] = tunnel ? 1 : 0
  }
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4))
  g.setAttribute('aZone', new InstancedBufferAttribute(zone, 1))
  g.instanceCount = count
  return g
}
export function beltGeometry(count: number) {
  const random = mulberry(47)
  const g = crystal(true)
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const spread = random() + random() - 1
    seed.set([random() * TAU, 122 + spread * 24 + (random() < 0.2 ? 26 : 0), (random() + random() - 1) * 7, random()], i * 4)
  }
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4))
  g.instanceCount = count
  return g
}
/** Points on the iris, denser towards the pupil where the light is. */
export function moteGeometry(count: number, seedNumber = 53) {
  const random = mulberry(seedNumber)
  const data = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) data.set([random() * TAU, random() ** 0.8, random(), random()], i * 4)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aMote', new BufferAttribute(data, 4))
  return g
}
export function starGeometry(count: number) {
  const random = mulberry(61)
  const data = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    let x: number, y: number, z: number
    if (i < count * 0.42) {
      // Close enough to stream past the camera.
      const a = random() * TAU
      const r = 5 + 125 * Math.sqrt(random())
      x = Math.cos(a) * r
      y = Math.sin(a) * r * 0.8 + 6
      z = -8 - 380 * random()
    } else {
      const u = random() * 2 - 1
      const a = random() * TAU
      const r = 330 + 620 * random()
      const s = Math.sqrt(1 - u * u)
      x = Math.cos(a) * s * r
      // Gather some of them into a tilted band.
      y = (random() < 0.5 ? u : u * 0.22 + Math.cos(a) * 0.25) * r
      z = -200 + Math.sin(a) * s * r
      const hx = x - blackHole.x, hy = y - blackHole.y, hz = z - blackHole.z
      if (hx * hx + hy * hy + hz * hz < 140 * 140) z -= 300
    }
    data.set([x, y, z, random()], i * 4)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aStar', new BufferAttribute(data, 4))
  return g
}
/** x: turn, z: distance behind the iris, denser near the mouth. */
export function tunnelGeometry(length = 15) {
  const around = 96
  const along = 90
  const position: number[] = []
  const index: number[] = []
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= around; i++) position.push(i / around, 0, length * (j / along) ** 2)
  for (let j = 0; j < along; j++)
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i
      index.push(a, a + 1, a + around + 1, a + 1, a + around + 2, a + around + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setIndex(index)
  return g
}
/** 3D beveled metallic hoop for the armillary sphere (radius 0.956..1.0, real depth thickness). */
export function armillaryGeometry(segments = 256, inner = 0.956, outer = 1.0, halfDepth = 0.0085) {
  // 8-point chamfered rectangular cross-section in (r, z) space.
  const b = 0.0022
  const profile: [number, number, number, number][] = [
    [inner + b, halfDepth, 0, 1],
    [outer - b, halfDepth, 0, 1],
    [outer, halfDepth - b, 1, 0],
    [outer, -halfDepth + b, 1, 0],
    [outer - b, -halfDepth, 0, -1],
    [inner + b, -halfDepth, 0, -1],
    [inner, -halfDepth + b, -1, 0],
    [inner, halfDepth - b, -1, 0],
  ]
  const m = profile.length
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * TAU
    const ca = Math.cos(a), sa = Math.sin(a)
    for (let j = 0; j < m; j++) {
      const [r, z, nr, nz] = profile[j]
      position.push(ca * r, sa * r, z)
      normal.push(ca * nr, sa * nr, nz)
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < m; j++) {
      const jn = (j + 1) % m
      const a = i * m + j
      const b0 = (i + 1) * m + j
      const c = (i + 1) * m + jn
      const d = i * m + jn
      index.push(a, b0, c, a, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setIndex(index)
  return g
}
/** Floating near-field cosmic dust along the universe corridor & planet neighborhoods. */
export function dustGeometry(count = 1400) {
  const random = mulberry(83)
  const data = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const a = random() * TAU
    const r = 6 + 135 * Math.sqrt(random())
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r * 0.72 + 4
    const z = -14 - 270 * random()
    data.set([x, y, z, random()], i * 4)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aDust', new BufferAttribute(data, 4))
  return g
}
