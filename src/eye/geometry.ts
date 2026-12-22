import { BufferAttribute, BufferGeometry, LatheGeometry, RingGeometry, Vector2 } from 'three'
import anatomy from './anatomy.json' with { type: 'json' }
import { corneaZ, limbusZ } from '../glsl/common.ts'
import { mulberry, smoothstep } from '../core/math.ts'

const { eyeRadius: R, corneaRadius, irisZ, image } = anatomy

/** Turns a lathe around y into a surface of revolution around the gaze axis. */
const revolve = (points: Vector2[], segments: number) => {
  const g = new LatheGeometry(points, segments)
  g.rotateX(Math.PI / 2)
  g.computeVertexNormals()
  return g
}
export function scleraGeometry() {
  const points: Vector2[] = []
  // From the back of the visible ball to just inside the limbus.
  for (let i = 0; i <= 56; i++) {
    const phi = 1.75 + (0.502 - 1.75) * (i / 56)
    points.push(new Vector2(Math.sin(phi) * R, Math.cos(phi) * R))
  }
  return revolve(points, 128)
}
/** Cornea and sclera as one wet surface with a smooth transition. */
export function filmGeometry() {
  const points: Vector2[] = []
  const height = (r: number) => {
    const cornea = corneaZ + Math.sqrt(Math.max(0, corneaRadius ** 2 - r * r))
    const ball = Math.sqrt(Math.max(0, R * R - r * r))
    const k = 0.13
    const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (cornea - ball)) / k))
    return ball + (cornea - ball) * h + k * h * (1 - h) + 0.004
  }
  for (let i = 0; i <= 80; i++) {
    const r = 1.94 * (1 - i / 80)
    points.push(new Vector2(Math.max(r, 1e-4), height(r)))
  }
  return revolve(points, 144)
}
export function irisGeometry() {
  const g = new RingGeometry(0.12, 1.055, 220, 90)
  g.translate(0, 0, irisZ)
  return g
}

const toX = (px: number) => (px - image.irisX) / image.irisPx
const toY = (py: number) => (image.irisY - py) / image.irisPx
function read(line: number[][], x: number) {
  const px = x * image.irisPx + image.irisX
  let i = 0
  while (i < line.length - 2 && px > line[i + 1][0]) i++
  const [a, b] = [line[i], line[i + 1]]
  return toY(a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (px - a[0]) / (b[0] - a[0]))))
}

/** One sheet per lid: a rim that rests on the eye, then skin to the frame. */
export function lidMesh() {
  const columns = 220
  const rows = 64
  const rim = 3
  const left = toX(-360)
  const right = toX(2080)
  const position: number[] = []
  const lid: number[] = []
  const index: number[] = []
  for (const side of [1, -1]) {
    const start = position.length / 3
    const outer = side > 0 ? 1.7 : -1.8
    for (let i = 0; i <= columns; i++) {
      const x = left + ((right - left) * i) / columns
      // The runtime reads a blurred margin, so sample a small neighbourhood here too.
      let edge = 0
      for (let k = -3; k <= 3; k++) edge += read(side > 0 ? anatomy.upper : anatomy.lower, x + k * 0.012) / 7
      for (let j = -rim; j <= rows; j++) {
        const v = j < 0 ? j / rim : Math.pow(j / rows, 1.45)
        const y = j < 0 ? edge - side * 0.012 * -v : edge + (outer - edge) * v
        position.push(x, 0, 0)
        lid.push(y, v, side)
      }
    }
    const n = rows + rim + 1
    for (let i = 0; i < columns; i++)
      for (let j = 0; j < n - 1; j++) {
        const a = start + i * n + j
        index.push(a, a + n, a + 1, a + n, a + n + 1, a + 1)
      }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('aLid', new BufferAttribute(new Float32Array(lid), 3))
  g.setIndex(index)
  return g
}

/** Camera-facing strands. All shaping happens on the GPU. */
export function lashMesh(density: number) {
  const random = mulberry(21)
  const segments = 14
  const lash: number[] = []
  const at: number[] = []
  const index: number[] = []
  const add = (x: number, side: number, length: number) => {
    const seed = random() * 100
    const start = at.length / 2
    for (let i = 0; i <= segments; i++)
      for (const across of [-1, 1]) {
        at.push(i / segments, across)
        lash.push(x, side, length, seed)
      }
    for (let i = 0; i < segments; i++) {
      const a = start + i * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const upper = Math.round(176 * density)
  const upperClumps = 38
  for (let i = 0; i < upper; i++) {
    const clump = Math.floor((i / upper) * upperClumps)
    const clumpX = -1.42 + ((clump + 0.5) / upperClumps) * 3.1
    const x = clumpX + (random() - 0.5) * 0.068
    const taper = smoothstep(-1.55, -0.9, x) * (1 - smoothstep(1.35, 1.75, x) * 0.48)
    add(x, 1, (0.48 + random() * 0.24) * (0.46 + 0.54 * taper))
  }
  // Spare lashes emerge smoothly as the upper lid closes.
  const spare = Math.round(210 * density)
  for (let i = 0; i < spare; i++) {
    const x = -1.44 + ((i + random()) / spare) * 3.2
    add(x, 2, (0.42 + random() * 0.28) * (0.5 + 0.5 * smoothstep(-1.55, -0.9, x)))
  }
  const lower = Math.round(86 * density)
  const lowerClumps = 24
  for (let i = 0; i < lower; i++) {
    const clump = Math.floor((i / lower) * lowerClumps)
    const clumpX = -1.32 + ((clump + 0.5) / lowerClumps) * 2.95
    const x = clumpX + (random() - 0.5) * 0.075
    add(x, -1, (0.28 + random() * 0.24) * (0.55 + 0.45 * smoothstep(-1.5, -0.8, x)))
  }
  const g = new BufferGeometry()
  // three needs a position attribute for the draw range.
  g.setAttribute('position', new BufferAttribute(new Float32Array((at.length / 2) * 3), 3))
  g.setAttribute('aLash', new BufferAttribute(new Float32Array(lash), 4))
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 2))
  g.setIndex(index)
  return g
}
export { limbusZ }
