import {
  CanvasTexture,
  Data3DTexture,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  RGFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import anatomy from '../eye/anatomy.json' with { type: 'json' }
import { mulberry } from '../core/math.ts'

/** Lid margins in iris-plane units, resampled for lookup by x in [-3, 3]. */
export function marginTexture() {
  const { irisX, irisY, irisPx } = anatomy.image
  const read = (line: number[][], x: number) => {
    let i = 0
    while (i < line.length - 2 && x > line[i + 1][0]) i++
    const [a, b] = [line[i], line[i + 1]]
    return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
  }
  const n = 512
  const raw = Array.from({ length: n }, (_, i) => {
    const px = irisX + (((i + 0.5) / n) * 6 - 3) * irisPx
    return [(irisY - read(anatomy.upper, px)) / irisPx, (irisY - read(anatomy.lower, px)) / irisPx]
  })
  const data = new Uint16Array(n * 2)
  for (let i = 0; i < n; i++) {
    // The traced polyline has corners. A short blur makes it a lid.
    for (let c = 0; c < 2; c++) {
      let sum = 0
      let weight = 0
      for (let k = -5; k <= 5; k++) {
        const w = Math.exp(-(k * k) / 10)
        sum += raw[Math.min(n - 1, Math.max(0, i + k))][c] * w
        weight += w
      }
      data[i * 2 + c] = DataUtils.toHalfFloat(sum / weight)
    }
  }
  const t = new DataTexture(data, n, 1, RGFormat, HalfFloatType)
  t.minFilter = t.magFilter = LinearFilter
  t.needsUpdate = true
  return t
}

/** Four tiling noises in one volume: fbm, fbm, ridged fbm, cellular. */
export function noiseVolume(size = 64) {
  const random = mulberry(11)
  const lattices = [4, 8, 16, 32].map((n) => ({
    n,
    v: Float32Array.from({ length: n * n * n * 3 }, () => random()),
  }))
  const cells = 7
  const seeds = Float32Array.from({ length: cells ** 3 * 3 }, () => random())
  const data = new Uint8Array(size ** 3 * 4)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const value = (l: (typeof lattices)[number], c: number, x: number, y: number, z: number) => {
    const { n, v } = l
    const X = x * n, Y = y * n, Z = z * n
    const x0 = Math.floor(X), y0 = Math.floor(Y), z0 = Math.floor(Z)
    const fx = ease(X - x0), fy = ease(Y - y0), fz = ease(Z - z0)
    const at = (i: number, j: number, k: number) =>
      v[(((z0 + k) % n) * n * n + ((y0 + j) % n) * n + ((x0 + i) % n)) * 3 + c]
    const mix = (a: number, b: number, t: number) => a + (b - a) * t
    return mix(
      mix(mix(at(0, 0, 0), at(1, 0, 0), fx), mix(at(0, 1, 0), at(1, 1, 0), fx), fy),
      mix(mix(at(0, 0, 1), at(1, 0, 1), fx), mix(at(0, 1, 1), at(1, 1, 1), fx), fy),
      fz,
    )
  }
  let o = 0
  for (let k = 0; k < size; k++)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = i / size, y = j / size, z = k / size
        let a = 0, b = 0, r = 0, gain = 0.5
        for (const l of lattices) {
          a += value(l, 0, x, y, z) * gain
          b += value(l, 1, x, y, z) * gain
          r += (1 - Math.abs(value(l, 2, x, y, z) * 2 - 1)) * gain
          gain *= 0.5
        }
        const cx = x * cells, cy = y * cells, cz = z * cells
        let near = 9
        for (let dz = -1; dz <= 1; dz++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const gx = Math.floor(cx) + dx, gy = Math.floor(cy) + dy, gz = Math.floor(cz) + dz
              const w = (v: number) => ((v % cells) + cells) % cells
              const s = (w(gz) * cells * cells + w(gy) * cells + w(gx)) * 3
              const d = (gx + seeds[s] - cx) ** 2 + (gy + seeds[s + 1] - cy) ** 2 + (gz + seeds[s + 2] - cz) ** 2
              if (d < near) near = d
            }
        data[o++] = Math.min(255, a * 272)
        data[o++] = Math.min(255, b * 272)
        data[o++] = Math.min(255, r * 272)
        data[o++] = Math.min(255, (1 - Math.min(1, Math.sqrt(near))) * 255)
      }
  const t = new Data3DTexture(data, size, size, size)
  t.format = RGBAFormat
  t.type = UnsignedByteType
  t.minFilter = t.magFilter = LinearFilter
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** Renders one tiling texture on the graphics card, with mipmaps. */
function bake(gl: WebGLRenderer, size: number, fragment: string) {
  const target = new WebGLRenderTarget(size, size, {
    type: UnsignedByteType,
    format: RGBAFormat,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    anisotropy: Math.min(8, gl.capabilities.getMaxAnisotropy()),
  })
  const material = new ShaderMaterial({
    depthTest: false,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: tiling + fragment,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const previous = gl.getRenderTarget()
  gl.setRenderTarget(target)
  gl.render(new Scene().add(quad), new OrthographicCamera())
  gl.setRenderTarget(previous)
  material.dispose()
  quad.geometry.dispose()
  return target
}
const tiling = /* glsl */ `
      varying vec2 vUv;
      vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float n2(vec2 p, vec2 per) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        #define H(o) h2(mod(i + o, per) + per.x * 0.37).x
        return mix(mix(H(vec2(0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1)), f.x), f.y);
      }
      vec2 cells(vec2 uv, vec2 per) {
        uv.x += (n2(uv * vec2(12.0, 8.0), vec2(12.0, 8.0)) - 0.5) * 0.05;
        uv.y += (n2(uv * vec2(20.0, 9.0) + 3.0, vec2(20.0, 9.0)) - 0.5) * 0.05;
        vec2 p = uv * per, i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), o = h2(mod(i + g, per) + 7.0); float d = length(g + o - f);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        return vec2(a, b - a);
      }
`

/**
 * Tiling polar detail for the iris: r fibres, g filaments, b crypts, a grain.
 * u runs around the pupil and v runs outwards.
 */
export const detailTexture = (gl: WebGLRenderer, size = 2048) =>
  bake(gl, size, /* glsl */ `
      float strands(vec2 uv, float n, float m) {
        float bend = (n2(uv * vec2(8.0, 6.0), vec2(8.0, 6.0)) - 0.5) * 0.05 + (n2(uv * vec2(24.0, 12.0), vec2(24.0, 12.0)) - 0.5) * 0.012;
        vec2 p = vec2(uv.x + bend, uv.y);
        return n2(p * vec2(n, m), vec2(n, m));
      }
      void main() {
        float a = strands(vUv, 48.0, 3.0), b = strands(vUv + 0.31, 110.0, 5.0), c = strands(vUv + 0.67, 240.0, 8.0);
        float ridge = 1.0 - abs(b * 2.0 - 1.0);
        float fibre = a * 0.35 + ridge * ridge * 0.40 + c * 0.25;
        vec2 w = cells(vUv, vec2(22.0, 5.0)), x = cells(vUv + 0.5, vec2(46.0, 11.0));
        float net = max(1.0 - smoothstep(0.0, 0.10, w.y), (1.0 - smoothstep(0.0, 0.11, x.y)) * 0.62);
        float crypt = smoothstep(0.15, 0.75, w.x) * 0.6 + n2(vUv * vec2(18.0, 9.0), vec2(18.0, 9.0)) * 0.4;
        float grain = n2(vUv * 256.0, vec2(256.0)) * 0.5 + h2(floor(vUv * 2048.0)).x * 0.5;
        gl_FragColor = vec4(fibre, net, crypt, grain);
      }`)

/**
 * The skin of an eyelid, two world units wide. r: height of the small plates
 * between its lines. g: long folds along the lid. b: colour. a: a random tilt
 * for every plate, so that they catch the light one by one.
 */
export const lidTexture = (gl: WebGLRenderer) =>
  bake(gl, 2048, /* glsl */ `
      // Distance to the border of the nearest cell, and a value for that cell.
      vec2 plates(vec2 uv, vec2 per, float warp) {
        vec2 w = vec2(n2(uv * vec2(14.0, 18.0), vec2(14.0, 18.0)), n2(uv * vec2(17.0, 13.0) + 5.0, vec2(17.0, 13.0))) - 0.5;
        vec2 p = (uv + w * warp) * per, i = floor(p), f = fract(p), id = vec2(0.0); float a = 9.0, b = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), k = mod(i + g, per), o = 0.12 + 0.76 * h2(k + 7.0); float d = length(g + o - f);
          if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d;
        }
        return vec2(b - a, h2(id + 31.0).x);
      }
      float fold(vec2 uv, vec2 per, float sharp) {
        uv.y += (n2(uv * vec2(5.0, 4.0), vec2(5.0, 4.0)) - 0.5) * 0.075;
        return pow(1.0 - abs(n2(uv * per, per) * 2.0 - 1.0), sharp);
      }
      void main() {
        vec2 a = plates(vUv, vec2(74.0, 118.0), 0.045), b = plates(vUv + 0.37, vec2(150.0, 214.0), 0.022), c = plates(vUv + 0.71, vec2(300.0, 340.0), 0.0);
        float height = 0.20 * smoothstep(0.0, 0.60, a.x) + 0.45 * smoothstep(0.0, 0.62, b.x) + 0.35 * smoothstep(0.0, 0.62, c.x);
        float folds = fold(vUv, vec2(4.0, 26.0), 4.0) * 0.55 + fold(vUv + 0.41, vec2(9.0, 64.0), 4.0) * 0.45;
        float tone = n2(vUv * vec2(6.0, 8.0), vec2(6.0, 8.0)) * 0.6 + n2(vUv * vec2(19.0, 23.0), vec2(19.0, 23.0)) * 0.4;
        gl_FragColor = vec4(height, folds, tone, a.y * 0.45 + b.y * 0.55);
      }`)

/**
 * Photorealistic natural-daylight studio environment reflected in the cornea:
 * a soft feathered upper-right daylight window clear of the pupil centre,
 * a subtle cool fill window on the left and warm ambient room bounce below.
 */
export function studioTexture() {
  const W = 2048, H = 1024
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  const X = (azimuth: number) => (azimuth / 360 + 0.5) * W
  const Y = (elevation: number) => (0.5 - elevation / 180) * H
  const sky = c.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#070a10')
  sky.addColorStop(0.38, '#10141c')
  sky.addColorStop(0.54, '#181311')
  sky.addColorStop(0.76, '#1f140f')
  sky.addColorStop(1, '#160d09')
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)

  const softGlow = (az: number, el: number, rx: number, ry: number, color: string) => {
    c.save()
    c.translate(X(az), Y(el))
    c.scale(1, ry / rx)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(-rx, -rx, rx * 2, rx * 2)
    c.restore()
  }
  // Subtle warm skin/room bounce and cool skylight ambient
  softGlow(-65, -24, 340, 200, 'rgba(220,130,85,0.22)')
  softGlow(125, -22, 320, 180, 'rgba(235,165,115,0.26)')
  softGlow(50, 32, 380, 260, 'rgba(135,175,215,0.18)')

  const softWindow = (
    az0: number,
    az1: number,
    el0: number,
    el1: number,
    panesX: number,
    panesY: number,
    topCol: string,
    botCol: string,
    blurPx: number,
    alpha = 1,
  ) => {
    const x0 = X(az0), x1 = X(az1), y0 = Y(el1), y1 = Y(el0)
    const w = x1 - x0, h = y1 - y0
    c.save()
    c.globalAlpha = alpha
    c.filter = `blur(${blurPx}px)`
    const g = c.createLinearGradient(0, y0, 0, y1)
    g.addColorStop(0, topCol)
    g.addColorStop(0.65, '#f2f7ff')
    g.addColorStop(1, botCol)
    c.fillStyle = g
    const pw = w / panesX, ph = h / panesY
    const bar = Math.max(4, Math.min(pw, ph) * 0.085)
    for (let ix = 0; ix < panesX; ix++) {
      for (let iy = 0; iy < panesY; iy++) {
        c.beginPath()
        c.roundRect(x0 + ix * pw + bar * 0.5, y0 + iy * ph + bar * 0.5, pw - bar, ph - bar, 8)
        c.fill()
      }
    }
    c.restore()
  }
  // Primary upper-right soft daylight studio window (authentic photographic eye catchlight)
  softWindow(36, 62, 16, 42, 2, 2, '#d8ecff', '#fff7ea', 3.5, 0.96)
  // Soft atmospheric halo around the main window
  softGlow(49, 29, 175, 145, 'rgba(210,232,255,0.28)')
  // Secondary dim cool fill window on the far left
  softWindow(-96, -80, 18, 38, 1, 2, '#8fb8df', '#bfd6ec', 6.0, 0.55)
  // Warm interior rim bounce behind and below viewer (never centered on the pupil!)
  softGlow(155, 8, 220, 140, 'rgba(180,150,120,0.16)')
  softGlow(-140, -14, 240, 140, 'rgba(210,135,90,0.18)')

  const t = new CanvasTexture(canvas)
  t.wrapS = RepeatWrapping
  t.minFilter = LinearMipmapLinearFilter
  t.anisotropy = 4
  return t
}
