import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { HalfFloatType, Uniform, Vector2, type WebGLRenderer } from 'three'
import {
  BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass,
} from 'postprocessing'
import { settings, type Tier } from '../core/quality.ts'
import { session } from '../core/session.ts'
import { get } from '../core/store.ts'
import { shared } from '../core/uniforms.ts'
import { smoothstep } from '../core/math.ts'
import { pose } from '../core/Director.tsx'

/**
 * Lateral lens aberration + subtle cursor micro-gravitational lensing in deep space.
 * Strongest in the corners, during fast warp passage, and after a clap.
 */
class Prism extends Effect {
  constructor() {
    super('Prism', /* glsl */ `
      uniform float amount;
      uniform vec2 lensPos;
      uniform float lensPull;
      uniform float aspect;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 sampleUv = uv;
        // Whisper-subtle micro-gravitational Einstein ripple around cursor movement in space.
        if (lensPull > 0.0005) {
          vec2 delta = uv - lensPos;
          vec2 scaled = vec2(delta.x * aspect, delta.y);
          float r2 = dot(scaled, scaled);
          float falloff = exp(-r2 * 26.0) / (r2 + 0.014);
          sampleUv -= delta * falloff * lensPull * 0.0022;
        }
        vec2 d = sampleUv - 0.5;
        vec2 o = d * dot(d, d) * amount;
        vec3 base = texture2D(inputBuffer, sampleUv).rgb;
        outputColor = vec4(
          texture2D(inputBuffer, sampleUv + o).r,
          base.g,
          texture2D(inputBuffer, sampleUv - o).b,
          inputColor.a
        );
      }`, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ['amount', new Uniform(0)],
        ['lensPos', new Uniform(new Vector2(0.5, 0.5))],
        ['lensPull', new Uniform(0)],
        ['aspect', new Uniform(1.6)],
      ]),
    })
  }
}
/**
 * Hybrid tone curve, vignette, singularity flash and film grain.
 * Keeps the eye portrait untouched and uses a zero-black-lift cinematic curve in space.
 */
class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      uniform float clock; uniform float dark; uniform float cosmos; uniform float flash; uniform vec2 pixels;
      float g(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + clock * 43.1) * 43758.5453); }
      vec3 spaceTone(vec3 x) {
        vec3 c = max(x, vec3(0.0));
        float startCompression = 0.78;
        float desaturation = 0.16;
        float mn = min(c.r, min(c.g, c.b));
        float offset = mn < 0.08 ? mn - 6.25 * mn * mn : 0.04;
        c -= offset;
        float peak = max(c.r, max(c.g, c.b));
        if (peak >= startCompression) {
          float d = 1.0 - startCompression;
          float newPeak = 1.0 - d * d / (peak + d - startCompression);
          c *= newPeak / peak;
          float gDesat = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
          c = mix(c, vec3(newPeak), gDesat);
        }
        return max(c, vec3(0.0));
      }
      vec3 eyeTone(vec3 c) {
        float peak = max(c.r, max(c.g, c.b)), shoulder = 0.72;
        if (peak > shoulder) {
          float k = 1.0 - shoulder, top = 1.0 - k * k / (peak + k - shoulder);
          c = mix(c * top / peak, vec3(top), 1.0 - 1.0 / (0.09 * (peak - top) + 1.0));
        }
        return c;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        vec2 d = (uv - 0.5) * vec2(1.0, 0.86);
        c *= mix(1.0, smoothstep(0.86, 0.22, length(d)), dark);
        vec3 eTone = eyeTone(c);
        vec3 sTone = spaceTone(c * 1.06);
        c = mix(eTone, sTone, smoothstep(0.05, 0.85, cosmos));
        // Brief golden-white photon flash when diving through the event horizon.
        c = mix(c, vec3(1.0, 0.93, 0.80), clamp(flash, 0.0, 1.0));
        float n = g(floor(uv * pixels)) - 0.5;
        c += n * (0.005 + 0.008 * sqrt(clamp(dot(c, vec3(0.333)), 0.0, 1.0)));
        outputColor = vec4(max(c, 0.0), inputColor.a);
      }`, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['clock', new Uniform(0)],
        ['dark', new Uniform(0.5)],
        ['cosmos', new Uniform(0)],
        ['flash', new Uniform(0)],
        ['pixels', new Uniform(new Vector2(1, 1))],
      ]),
    })
  }
}

export function Post({ tier }: { tier: Tier }) {
  const { gl, scene, camera, size, viewport } = useThree()
  const quality = settings[tier]
  const chain = useMemo(() => {
    const composer = new EffectComposer(gl as WebGLRenderer, {
      frameBufferType: HalfFloatType,
      multisampling: quality.samples,
      stencilBuffer: false,
    })
    const bloom = new BloomEffect({
      mipmapBlur: true, levels: quality.bloom, intensity: 0.5, radius: 0.6,
      luminanceThreshold: 0.82, luminanceSmoothing: 0.28,
    })
    const prism = new Prism()
    const finish = new Finish()
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(new EffectPass(camera, prism, bloom, finish))
    return { composer, bloom, prism, finish }
  }, [gl, scene, camera, quality.samples, quality.bloom])
  useEffect(() => () => chain.composer.dispose(), [chain])
  useEffect(() => {
    chain.composer.setSize(size.width, size.height, false)
    ;(chain.finish.uniforms.get('pixels')!.value as Vector2).set(size.width * viewport.dpr, size.height * viewport.dpr)
    chain.prism.uniforms.get('aspect')!.value = size.width / Math.max(1, size.height)
  }, [chain, size, viewport.dpr])

  useFrame((_, delta) => {
    const { reactor } = session
    const speed = smoothstep(0.42, 0.56, session.progress) * (1 - smoothstep(0.58, 0.74, session.progress))
    const warpPull = Math.min(1, shared.uScrollSpeed.value * 1.8) * speed
    chain.bloom.intensity =
      0.40 + 0.12 * pose.cosmos + 0.22 * pose.tunnel * (1 - pose.cosmos) + 0.12 * reactor.snap - 0.16 * reactor.loud * (1 - pose.cosmos)
    chain.prism.uniforms.get('amount')!.value = session.calm ? 0.004 : 0.008 + 0.09 * reactor.punch + 0.022 * speed + 0.045 * warpPull
    ;(chain.prism.uniforms.get('lensPos')!.value as Vector2).copy(shared.uLensPos.value)
    chain.prism.uniforms.get('lensPull')!.value = session.calm ? 0 : shared.uLensPull.value
    chain.finish.uniforms.get('clock')!.value = shared.uTime.value % 10
    chain.finish.uniforms.get('dark')!.value = 0.28 + 0.3 * pose.cosmos
    chain.finish.uniforms.get('cosmos')!.value = pose.cosmos
    chain.finish.uniforms.get('flash')!.value = shared.uSingularity.value
    chain.composer.render(delta)

    // Capture a clean full-resolution PNG right after render while the drawing buffer is fresh.
    if (session.captureRequested) {
      session.captureRequested = false
      const tag = get().planet ?? get().chapter
      gl.domElement.toBlob((blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `IrisVerse-${tag}-${Date.now()}.png`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 4000)
      }, 'image/png')
    }
  }, 1)
  return null
}
