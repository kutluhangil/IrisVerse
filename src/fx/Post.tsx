import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { HalfFloatType, Uniform, Vector2, type WebGLRenderer } from 'three'
import {
  BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass,
} from 'postprocessing'
import { settings, type Tier } from '../core/quality.ts'
import { session } from '../core/session.ts'
import { shared } from '../core/uniforms.ts'
import { smoothstep } from '../core/math.ts'
import { pose } from '../core/Director.tsx'

/** Lateral colour from the lens. Strongest in the corners and after a clap. */
class Prism extends Effect {
  constructor() {
    super('Prism', /* glsl */ `
      uniform float amount;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 d = uv - 0.5; vec2 o = d * dot(d, d) * amount;
        outputColor = vec4(texture2D(inputBuffer, uv + o).r, inputColor.g, texture2D(inputBuffer, uv - o).b, inputColor.a);
      }`, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([['amount', new Uniform(0)]]),
    })
  }
}
/**
 * Hybrid tone curve, vignette and film grain.
 * Keeps the eye portrait untouched and uses a zero-black-lift cinematic ACES/filmic
 * curve in space so deep black voids stay pure obsidian while bright plasma rolls off smoothly.
 */
class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      uniform float clock; uniform float dark; uniform float cosmos; uniform vec2 pixels;
      float g(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + clock * 43.1) * 43758.5453); }
      vec3 spaceTone(vec3 x) {
        // Subtle contrast anchor so deep space stays pure black while bright highlights preserve hue.
        vec3 c = max(x, vec3(0.0));
        // Khronos PBR Neutral-inspired highlight compression with slight filmic toe.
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
        // Rich micro-contrast punch strictly in space.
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
        float n = g(floor(uv * pixels)) - 0.5;
        c += n * (0.005 + 0.008 * sqrt(clamp(dot(c, vec3(0.333)), 0.0, 1.0)));
        outputColor = vec4(max(c, 0.0), inputColor.a);
      }`, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['clock', new Uniform(0)],
        ['dark', new Uniform(0.5)],
        ['cosmos', new Uniform(0)],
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
  }, [chain, size, viewport.dpr])

  useFrame((_, delta) => {
    const { reactor } = session
    const speed = smoothstep(0.42, 0.56, session.progress) * (1 - smoothstep(0.58, 0.74, session.progress))
    // The iris itself gets brighter with a loud voice. Its glow must not follow,
    // or a grey veil would settle over the black of the pupil.
    chain.bloom.intensity =
      0.42 + 0.12 * pose.cosmos + 0.45 * pose.tunnel * (1 - pose.cosmos) + 0.12 * reactor.snap - 0.16 * reactor.loud * (1 - pose.cosmos)
    chain.prism.uniforms.get('amount')!.value = session.calm ? 0.004 : 0.008 + 0.09 * reactor.punch + 0.022 * speed
    chain.finish.uniforms.get('clock')!.value = shared.uTime.value % 10
    chain.finish.uniforms.get('dark')!.value = 0.28 + 0.3 * pose.cosmos
    chain.finish.uniforms.get('cosmos')!.value = pose.cosmos
    chain.composer.render(delta)
  }, 1)
  return null
}
