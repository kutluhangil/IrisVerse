import { common, irisWaves, lids, studio, volume } from '../glsl/common.ts'

export const irisVertex = /* glsl */ `
${common}
uniform vec3 uEyeCam;
varying vec3 vLocal;
varying vec3 vWorld;
void main() {
  vLocal = position;
  // Without the lens the iris becomes a shallow bowl that receives the camera.
  float r = length(position.xy);
  float away = smoothstep(uPupil, uPupil + 0.5, r);
  vLocal.z += (1.0 - uLens) * 0.30 * away * away;
  vWorld = (modelMatrix * vec4(vLocal, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`

/**
 * Physically based human iris & corneal optics shader (MetaHuman / Pixar Eye architecture):
 * - True corneal dome refraction (IOR = 1.376) with anterior-chamber depth magnification
 * - Steep Parallax Occlusion Mapping (POM) + self-shadowing across trabeculae fibers & Fuchs crypts
 * - Dynamic corneal caustic crescent focusing light onto the opposite iris hemisphere
 * - 100% photorealistic human eye at rest; cosmic depths awaken organically on voice or zoom-in
 */
export const irisFragment = /* glsl */ `
${common}
${lids}
${irisWaves}
${studio}
${volume}
uniform sampler2D uIris, uIrisData, uDetail;
uniform vec3 uEyeCam;
uniform mat3 uEyeToWorld;
varying vec3 vLocal;
varying vec3 vWorld;

vec2 discUv(float a, float r) { return 0.5 + vec2(cos(a), sin(a)) * r * (0.5 / 1.05); }

/** Deep cosmic stars hidden below the stroma, waking only with voice or zoom-in. */
vec3 deepStars(vec2 p, float scale, float seed) {
  vec2 g = p * scale, id = floor(g), f = fract(g) - 0.5;
  vec2 h = hash22(id + seed);
  float live = step(0.84, h.x);
  vec2 o = (hash22(id + seed + 5.3) - 0.5) * 0.7;
  float d = length(f - o);
  float tw = 0.55 + 0.45 * sin(uTime * (0.6 + h.y * 2.4) + h.y * 40.0);
  tw *= 1.0 + uBands.z * 4.0 * step(0.5, h.y) + uCharge * 1.8;
  float s = exp(-d * d * 240.0) + exp(-d * 14.0) * 0.08;
  return mix(vec3(0.35, 0.82, 1.0), mix(vec3(1.0, 0.72, 0.38), vec3(0.82, 0.92, 1.0), step(0.68, h.y)), step(0.42, h.y)) * s * live * tw;
}

void main() {
  vec3 rd = normalize(vLocal - uEyeCam);
  vec3 q = vLocal;
  vec3 inside = rd;
  vec4 lensWave = vec4(0.0);
  float surface = length(vLocal.xy);
  vec3 oc = uEyeCam - vec3(0.0, 0.0, CORNEA_Z);
  float b = dot(oc, rd), disc = b * b - dot(oc, oc) + CORNEA_R * CORNEA_R;
  if (uLens > 0.001 && disc > 0.0) {
    float t = -b - sqrt(disc);
    vec3 hit = uEyeCam + rd * t;
    float hr = length(hit.xy);
    if (t > 0.0 && hr < 1.05) {
      surface = hr;
      vec3 n = (hit - vec3(0.0, 0.0, CORNEA_Z)) / CORNEA_R;
      lensWave = irisWaves(hr);
      n = normalize(n + vec3(hit.xy / max(hr, 1e-3), 0.0) * lensWave.w * 4.5 * uLens);
      // True human corneal refractive index (IOR = 1.376).
      inside = refract(rd, n, 1.0 / mix(1.0, 1.376, uLens));
      // Subtle concave iris bowl: collarette sits slightly proud, outer ciliary slopes deeper.
      float irisDepth = IRIS_Z - 0.045 * hr * hr;
      q = hit + inside * ((irisDepth - hit.z) / inside.z);
    }
  }
  float rho = length(q.xy);
  // Undo resting corneal magnification so iris radius maps 1:1 with anatomy.
  float r = rho * (1.132 - 0.105 * min(rho * rho, 1.2));
  float a = atan(q.y, q.x);
  // Subtle organic serrated pupillary ruff border; smoothly dilates open like a macro lens during entry.
  float edge = (texture2D(uDetail, vec2(a / TAU * 4.0, 0.21)).r - 0.5) * 0.75 + (texture2D(uDetail, vec2(a / TAU * 11.0, 0.45)).r - 0.5) * 0.25;
  float rpBase = uPupil * (1.0 + edge * 0.038);
  float apertureOpen = pow(sat(uDissolve), 1.32);
  float silkEdge = (texture2D(uDetail, vec2(a / TAU * 2.0, 0.35 + uDissolve * 0.2)).b - 0.5) * 0.028 * sat(uDissolve * 2.0);
  float rp = mix(rpBase, 1.04, apertureOpen) + silkEdge;
  if (r < rp) discard;

  vec4 wave = irisWaves(r);
  float s = sat((r - rp) / (1.0 - rp));
  float body = s * (1.0 - s) * 4.0;
  // Stroma muscle fibres contract and shiver subtly with the voice.
  float drift = texture2D(uDetail, vec2(a / TAU * 2.0, s * 0.35 - uFlow * 0.11)).b - 0.5;
  float a2 = a + drift * body * (0.004 + 0.042 * uLevel + 0.048 * uLoud);
  float s2 = sat(s - wave.w * 1.5 + drift * body * 0.025 * uLevel);
  float ref = mix(REST_PUPIL, 1.0, s2);

  vec2 slope = inside.xy / max(0.28, -inside.z);
  vec2 uv = discUv(a2, ref);
  float h = texture2D(uIrisData, uv).g;
  #if RELIEF > 0
  // Steep Parallax Occlusion Mapping with linear interpolation across trabeculae & Fuchs crypts.
  vec2 stepUv = slope * 0.095 / float(RELIEF) * (0.5 / 1.05);
  float layer = 1.0;
  float prevH = h;
  float prevLayer = 1.0;
  for (int i = 0; i < RELIEF; i++) {
    if (h >= layer) break;
    prevH = h;
    prevLayer = layer;
    uv += stepUv;
    layer -= 1.0 / float(RELIEF);
    h = texture2D(uIrisData, uv).g;
  }
  float afterD = h - layer;
  float beforeD = prevLayer - prevH;
  float wLerp = afterD / max(afterD + beforeD, 1e-4);
  uv -= stepUv * clamp(wLerp, 0.0, 1.0);
  h = mix(h, prevH, clamp(wLerp, 0.0, 1.0));
  #endif

  vec3 base = texture2D(uIris, uv).rgb;
  vec3 data = texture2D(uIrisData, uv).rgb;
  float gold = data.r, stroma = data.b;

  // Fine radial collagen micro-detail that comes into focus as the camera nears the iris.
  float turn = a2 / TAU;
  vec4 d1 = texture2D(uDetail, vec2(turn * 2.0, ref * 0.55 + 0.1));
  vec4 d2 = texture2D(uDetail, vec2(turn * 5.0 + 0.13, ref * 1.7));
  vec4 d3 = texture2D(uDetail, vec2(turn * 14.0 + 0.41, ref * 5.2));
  float close = 1.0 - uLens;
  float wake = sat(close * 1.35 + uLevel * 0.85 + uLoud * 1.2 + uSnap * 1.4 + uCharge * 0.5);
  float fibre = (d1.r - 0.48) * 0.45 + (d2.r - 0.48) * 0.55 + (d3.r - 0.48) * (0.35 + 0.75 * close);
  float darkMask = smoothstep(1.01, 0.34, ref);
  base *= 1.0 + fibre * mix(0.14, 0.95, close) * darkMask;
  float net = max(d2.g * 0.85, d3.g * 0.72) * smoothstep(0.96, 0.52, ref);
  vec3 goldTint = mix(vec3(0.95, 0.45, 0.08), vec3(1.0, 0.76, 0.34), d2.b);
  // Filament glow stays invisible on the resting human eye and awakens with zoom or voice.
  base += goldTint * net * (0.04 + gold * 0.28) * (close * 1.85 + uLevel * 0.35 + uLoud * 0.65);

  // True 3D normal from height map + collagen micro-fibres + local self-shadowing inside crypts.
  float e = 0.0028;
  float hRight = texture2D(uIrisData, uv + vec2(e, 0.0)).g;
  float hLeft  = texture2D(uIrisData, uv - vec2(e, 0.0)).g;
  float hUp    = texture2D(uIrisData, uv + vec2(0.0, e)).g;
  float hDown  = texture2D(uIrisData, uv - vec2(0.0, e)).g;
  float fx = texture2D(uDetail, vec2(turn * 5.0 + 0.133, ref * 1.7)).r - d2.r;
  vec2 around = vec2(-sin(a), cos(a));
  vec3 nLocal = normalize(vec3(-vec2(hRight - hLeft, hUp - hDown) * 3.8 - around * fx * 0.9, 1.0));
  vec3 n = uEyeToWorld * nLocal;

  vec3 key = normalize(vec3(0.58, 0.46, 0.67)), fill = normalize(vec3(-0.72, -0.30, 0.62));
  // Micro self-shadowing: raised collarette & trabeculae cast delicate shadow into deep Fuchs crypts.
  float hTowardKey = texture2D(uIrisData, uv + normalize(key.xy) * 0.011).g;
  float cryptAO = mix(0.62, 1.06, smoothstep(0.10, 0.88, h));
  float microShadow = 1.0 - clamp((hTowardKey - h) * 1.45, 0.0, 0.42);
  // Warm diffuse wrap simulating organic subsurface light scattering through stroma tissue.
  float ndlKey = dot(n, key);
  float wrapKey = sat((ndlKey + 0.32) / 1.32);
  float lit = (0.42 + 0.78 * wrapKey * microShadow + 0.22 * sat((dot(n, fill) + 0.35) / 1.35)) * cryptAO;

  // Dynamic corneal caustic focusing: light refracted by the curved cornea pools warmly
  // on the opposite (lower-left) side of the iris, illuminating fibers from within.
  vec2 causticAxis = -normalize(key.xy);
  float opposite = smoothstep(-0.15, 0.92, dot(normalize(q.xy + 1e-4), causticAxis));
  float ringBand = smoothstep(0.24, 0.52, r) * (1.0 - smoothstep(0.76, 0.98, r));
  float caustic = opposite * ringBand * (0.42 + 0.36 * h) * uLens;
  vec3 causticCol = mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.78, 0.48), gold) * caustic;
  vec3 color = base * (vec3(lit) + causticCol * 1.15);

  // Subtle wet stroma sheen (never glittering; only soft fiber catch as eye turns).
  vec3 v = normalize(cameraPosition - vWorld);
  float fiberSheen = pow(max(dot(reflect(-v, n), key), 0.0), 28.0) * (0.08 + 0.14 * h);
  color += base * fiberSheen * (1.0 + uBands.y * 1.8 + uLoud * 1.5);

  // Hidden cosmic depth beneath the stroma: silent at rest, wakes organically on sound or close zoom.
  float gap = smoothstep(0.36, 0.76, ref) * (1.0 - smoothstep(0.90, 0.99, ref)) * (1.0 - h * 0.75);
  if (wake > 0.02) {
    vec2 deep = q.xy + slope * 0.42;
    vec4 mist = noise3(vec3(deep * 0.55, uTime * 0.012 + uFlow * 0.02));
    vec3 nebula = mix(vec3(0.02, 0.22, 0.32), vec3(0.38, 0.16, 0.48), smoothstep(0.42, 0.68, mist.g)) * smoothstep(0.42, 0.78, mist.r);
    color += nebula * gap * wake * (0.45 * uBands.z + 0.32 * uCharge + 0.65 * close);
    color += (deepStars(deep, 22.0, 1.0) + deepStars(q.xy + slope * 0.75, 36.0, 9.0) * 0.55) * gap * wake * 0.85;
  }

  // Voice reactivity: warm amber collarette & stroma pulse cleanly with audio bands.
  float collar = exp(-pow(s / 0.24, 2.0)), mid = exp(-pow((s - 0.42) / 0.24, 2.0));
  float pulse = pow(0.5 + 0.5 * sin(s * 21.0 - uFlow * 9.0 + d1.b * 7.0), 5.0);
  vec3 energy = uGoldLight * uGoldLight * 1.25 * (0.25 + gold) * (uBands.x * collar * 1.15 + uLevel * pulse * 0.85 + uLoud * (0.18 + pulse * 0.95));
  energy += base * stroma * mid * (uBands.y * 0.85 + uLoud * 0.70 * (0.4 + 0.6 * pulse));
  energy += goldTint * net * (uLevel * 0.10 + uLoud * 0.45) * (0.4 + pulse);
  energy += base * smoothstep(0.52, 0.88, s) * uBands.z * 0.95;
  color += energy;

  // Snap & clap optical waves travelling radially across the iris fibres.
  color += uGoldLight * uGoldLight * uSnap * (gold * 1.45 + collar * 0.22 + net * 0.38);
  color += uPunch * base * (0.12 + 0.32 * stroma);
  color += wave.rgb * (0.032 + data.g * 0.24 + gold * 0.44 + net * 0.30) + base * dot(wave.rgb, vec3(0.38));

  // Smooth optical aperture feathering & subtle realm-tinted caustic rim as camera glides through the pupil.
  float irisAlpha = 1.0;
  if (uDissolve > 0.001) {
    float rimDist = max(r - rp, 0.0);
    float feather = smoothstep(0.0, 0.04 + 0.28 * uDissolve, rimDist);
    float rimGlow = exp(-rimDist * rimDist * 140.0) * smoothstep(0.0, 0.22, uDissolve) * (1.0 - smoothstep(0.75, 1.0, uDissolve));
    vec3 rimCol = mix(uRealmTintA, uRealmTintB, 0.5 + 0.5 * sin(a * 3.0 + uTime * 0.5));
    color *= mix(1.0, 0.26, smoothstep(0.0, 0.90, uDissolve));
    color += rimCol * rimGlow * 0.42;
    irisAlpha = feather * (1.0 - smoothstep(0.72, 1.0, uDissolve));
  }

  // Soft pupillary ruff thickness & velvety depth at the pupil border.
  color *= mix(0.28, 1.0, smoothstep(0.0, 0.065, s));

  // Realistic optical limbus: soft dark slate-blue scleral wedge overlap around the outer iris.
  float limbalInner = 1.0 - smoothstep(0.79, 0.965, surface);
  float limbalBand = smoothstep(0.82, 0.94, surface) * (1.0 - smoothstep(0.95, 1.02, surface));
  color *= mix(1.0 - smoothstep(0.92, 1.02, r), 0.32 + 0.68 * limbalInner, uLens);
  color += vec3(0.022, 0.036, 0.048) * limbalBand * uLens;
  color *= mix(1.0, lidShade(vWorld), uLens);
  gl_FragColor = finite(vec4(color, irisAlpha));
}
`
