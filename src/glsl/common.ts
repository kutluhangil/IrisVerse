import anatomy from '../eye/anatomy.json' with { type: 'json' }
import { WAVES } from '../core/reactor.ts'

const f = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v))
/** Corneal sphere: its centre sits on the gaze axis so both surfaces meet at the limbus. */
export const limbusZ = Math.sqrt(anatomy.eyeRadius ** 2 - anatomy.limbus ** 2)
export const corneaZ = limbusZ - Math.sqrt(anatomy.corneaRadius ** 2 - anatomy.limbus ** 2)

/** Uniforms fed once per frame by the director and shared by every material. */
export const common = /* glsl */ `
#define WAVES ${WAVES}
#define IRIS_Z ${f(anatomy.irisZ)}
#define EYE_R ${f(anatomy.eyeRadius)}
#define CORNEA_R ${f(anatomy.corneaRadius)}
#define CORNEA_Z ${f(corneaZ)}
#define REST_PUPIL 0.2229
#define TAU 6.28318530718
uniform float uTime, uLevel, uLoud, uBright, uSnap, uPunch, uFlow, uCharge;
uniform vec3 uBands;
uniform vec4 uWaves[WAVES]; // age, strength, kind, life
uniform float uPupil, uLens, uCrystal, uDissolve, uTunnel, uCosmos, uScrollSpeed, uEchoPulse, uCoreKind;
uniform vec3 uGoldLight, uRealmTintA, uRealmTintB, uRealmTintC, uSkinTint, uLashTint, uScleraTint, uArmillaryTint;

float sat(float v) { return clamp(v, 0.0, 1.0); }
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 waveTint(float kind) {
  return kind < 0.5 ? vec3(0.30, 0.95, 0.92) : kind < 1.5 ? vec3(1.0, 0.66, 0.20)
    : kind < 2.5 ? vec3(1.0, 0.86, 0.62) : kind < 3.5 ? vec3(0.62, 0.45, 1.0) : vec3(0.55, 0.85, 1.0);
}
`

/** Eyelid margins, shared by the lids, the lashes and everything they shade. */
export const lids = /* glsl */ `
uniform sampler2D uMargins;
uniform vec3 uRest;
uniform float uBlink, uLidUp, uLidLow;
vec2 lidEdges(float x) {
  vec2 m = texture2D(uMargins, vec2((x + 3.0) / 6.0, 0.5)).rg;
  float open = smoothstep(0.0, 0.55, m.x - m.y);
  float low = m.y + (uLidLow + 0.055 * uBlink) * open;
  float up = m.x + uLidUp * open;
  // Past the lower margin and its film of tears, or a strip of the eye stays visible.
  up = mix(up, low - 0.060 * open, uBlink);
  return vec2(up, low);
}
/** Projects a point from the portrait camera onto the plane of the iris. */
vec2 toPlane(vec3 p) {
  return uRest.xy + (p.xy - uRest.xy) * (uRest.z - IRIS_Z) / (uRest.z - p.z);
}
/** Ambient occlusion and contact shadow under the lids and lashes. */
float lidShade(vec3 world) {
  vec2 q = toPlane(world);
  vec2 e = lidEdges(q.x);
  float up = smoothstep(-0.01, 0.40, e.x - q.y);
  float down = smoothstep(-0.03, 0.17, q.y - e.y);
  float comb = sin(q.x * 61.0 + sin(q.x * 23.0) * 2.0) * 0.5 + 0.5;
  up *= 1.0 - 0.10 * comb * (1.0 - smoothstep(0.1, 0.5, e.x - q.y));
  // Close to the edge of the lid hardly any light gets in: here it touches the eye.
  float touch = mix(0.22, 1.0, smoothstep(0.02, 0.17, e.x - q.y));
  return mix(0.10, 1.0, up) * touch * mix(0.42, 1.0, down);
}
`

/** Rings that travel over the iris. Radius is in iris units from the pupil. */
export const irisWaves = /* glsl */ `
/** xyz: light. w: signed radial displacement. */
vec4 irisWaves(float r) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < WAVES; i++) {
    vec4 w = uWaves[i];
    if (w.x < 0.0) continue;
    float clap = step(1.5, w.z) * step(w.z, 2.5);
    float snap = step(0.5, w.z) * step(w.z, 1.5);
    float speed = 0.62 + 0.75 * snap + 0.55 * clap;
    float width = 0.075 + 0.075 * clap - 0.042 * snap + w.x * 0.05;
    float fade = pow(1.0 - w.x / w.w, 1.6) * w.y;
    float d = (r - REST_PUPIL - w.x * speed) / width;
    float ring = exp(-d * d);
    float tail = exp(-abs(d) * 0.55) * step(d, 0.0) * 0.32;
    sum.rgb += waveTint(w.z) * (ring * (1.0 + clap * 0.6 + snap * 0.8) + tail) * fade * (0.50 + 0.45 * snap + 0.35 * clap);
    sum.w += -d * ring * fade * (0.010 + 0.030 * clap + 0.004 * snap);
    // A clap rings: a second, weaker crest follows the first.
    float e = d + 3.4;
    sum.w += -e * exp(-e * e) * fade * 0.014 * clap;
    sum.rgb += waveTint(w.z) * vec3(0.5, 0.8, 1.2) * exp(-e * e) * fade * 0.4 * clap;
  }
  return sum;
}
`

/** The same waves seen from inside, as shells around a point in space. */
export const spaceWaves = /* glsl */ `
uniform vec3 uWaveOrigin;
float shellSpeed(float kind) { return kind > 1.5 && kind < 2.5 ? 120.0 : kind > 0.5 && kind < 1.5 ? 150.0 : kind > 3.5 ? 90.0 : 80.0; }
/** xyz: light. w: outward push. */
vec4 spaceWaves(float dist) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < WAVES; i++) {
    vec4 w = uWaves[i];
    if (w.x < 0.0) continue;
    float clap = step(1.5, w.z) * step(w.z, 2.5);
    float width = 5.0 + 10.0 * clap + w.x * 10.0;
    float d = (dist - w.x * shellSpeed(w.z)) / width;
    float ring = exp(-d * d) * w.y * pow(1.0 - w.x / w.w, 1.2);
    sum.rgb += waveTint(w.z) * ring * (0.8 + 1.4 * clap);
    sum.w += ring * (0.6 + 3.4 * clap);
  }
  return sum;
}
`

export const volume = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
/** r, g: independent fbm. b: ridged. a: cellular. All tile every unit. */
vec4 noise3(vec3 p) { return texture(uNoise, p); }
`

/** Studio light seen in wet and crystalline surfaces. */
export const studio = /* glsl */ `
uniform sampler2D uEnv;
vec3 studio(vec3 d) {
  vec2 uv = vec2(atan(d.x, d.z) / TAU + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec3 c = textureGrad(uEnv, uv, vec2(0.0006, 0.0), vec2(0.0, 0.0006)).rgb;
  return c * c * 7.0 + c * 0.35;
}
`

/** Deep-space procedural cosmic IBL adapting dynamically to the active eye realm. */
export const spaceEnv = /* glsl */ `
vec3 spaceEnv(vec3 d) {
  vec3 dir = normalize(d);
  // Central core glare tinted by the active realm's primary radiance.
  vec3 holeDir = normalize(vec3(0.06, 0.14, -0.98));
  float hd = max(dot(dir, holeDir), 0.0);
  vec3 coreGlare = uRealmTintA * pow(hd, 14.0) * 2.2
                 + mix(uRealmTintA, uRealmTintB, 0.35) * pow(hd, 3.5) * 0.34;
  // Tilted Milky Way dusty starlight band.
  float galLat = abs(dir.y * 0.88 - dir.x * 0.38 + dir.z * 0.22);
  float band = exp(-galLat * galLat * 14.0);
  vec3 milky = mix(uRealmTintB * 0.24, uRealmTintA * 0.20, dir.x * 0.5 + 0.5) * band * 0.85;
  // Subtle realm-tinted nebula lobes.
  vec3 neb = uRealmTintB * pow(max(dot(dir, normalize(vec3(-0.75, 0.25, -0.45))), 0.0), 3.0) * 0.26
           + uRealmTintA * pow(max(dot(dir, normalize(vec3(0.68, -0.30, 0.52))), 0.0), 3.0) * 0.22;
  // Crisp pinpoint specular reflection stars.
  vec3 cell = floor(dir * 64.0);
  vec3 rnd = hash33(cell);
  float star = step(0.968, rnd.x) * exp(-dot(fract(dir * 64.0) - 0.5, fract(dir * 64.0) - 0.5) * 34.0);
  vec3 starCol = mix(mix(vec3(0.75, 0.90, 1.0), uRealmTintB, 0.35), mix(vec3(1.0, 0.88, 0.68), uRealmTintA, 0.35), rnd.z) * star * 3.8 * rnd.y;
  return uRealmTintC * 0.09 + coreGlare + milky + neb + starCol;
}
`

/** Physically inspired BRDF, blackbody radiation, Rayleigh twilight and infinite-resolution micro-noise. */
export const pbr = /* glsl */ `
float microValue3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash33(i + vec3(0.0, 0.0, 0.0)).x;
  float n100 = hash33(i + vec3(1.0, 0.0, 0.0)).x;
  float n010 = hash33(i + vec3(0.0, 1.0, 0.0)).x;
  float n110 = hash33(i + vec3(1.0, 1.0, 0.0)).x;
  float n001 = hash33(i + vec3(0.0, 0.0, 1.0)).x;
  float n101 = hash33(i + vec3(1.0, 0.0, 1.0)).x;
  float n011 = hash33(i + vec3(0.0, 1.0, 1.0)).x;
  float n111 = hash33(i + vec3(1.0, 1.0, 1.0)).x;
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}
/** Two-octave analytical micro-noise: stays crisp at close orbit without 3D-texture blur. */
float microFbm(vec3 p) {
  float a = microValue3(p);
  float b = microValue3(p * 2.13 + vec3(13.7, 5.1, 9.3));
  return a * 0.65 + b * 0.35;
}
vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(sat(1.0 - cosTheta), 5.0);
}
vec3 ggxSpecular(vec3 N, vec3 V, vec3 L, float roughness, vec3 F0) {
  vec3 H = normalize(V + L);
  float ndl = max(dot(N, L), 0.0);
  float ndv = max(dot(N, V), 1e-4);
  float ndh = max(dot(N, H), 0.0);
  float vdh = max(dot(V, H), 0.0);
  float a = max(roughness * roughness, 0.002);
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159265 * denom * denom + 1e-6);
  float k = (roughness + 1.0);
  k = (k * k) * 0.125;
  float G = (ndv / (ndv * (1.0 - k) + k)) * (ndl / (ndl * (1.0 - k) + k));
  vec3 F = fresnelSchlick(vdh, F0);
  return (D * G * F) / max(4.0 * ndv * ndl, 1e-4) * ndl;
}
/** Anisotropic GGX specular for brushed / micro-grooved metallic surfaces. */
vec3 anisoSpecular(vec3 N, vec3 T, vec3 B, vec3 V, vec3 L, float ax, float ay, vec3 F0) {
  vec3 H = normalize(V + L);
  float ndl = max(dot(N, L), 0.0);
  float ndv = max(dot(N, V), 1e-4);
  float ndh = max(dot(N, H), 1e-4);
  float tdh = dot(T, H) / max(ax, 0.01);
  float bdh = dot(B, H) / max(ay, 0.01);
  float e = tdh * tdh + bdh * bdh + ndh * ndh;
  float D = 1.0 / (3.14159265 * ax * ay * e * e + 1e-5);
  vec3 F = fresnelSchlick(max(dot(V, H), 0.0), F0);
  return D * F * ndl * 0.25 / max(sqrt(ndv * ndl), 0.08);
}
/** Physical blackbody temperature ramp: 0 dark crimson -> 0.45 molten orange -> 0.78 gold -> 1 blue-white. */
vec3 blackbody(float t) {
  t = sat(t);
  vec3 c = mix(vec3(0.24, 0.008, 0.002), vec3(1.0, 0.15, 0.012), smoothstep(0.0, 0.34, t));
  c = mix(c, vec3(1.0, 0.56, 0.12), smoothstep(0.30, 0.66, t));
  c = mix(c, vec3(1.0, 0.90, 0.72), smoothstep(0.62, 0.88, t));
  c = mix(c, vec3(0.88, 0.95, 1.05), smoothstep(0.84, 1.0, t));
  return c;
}
/** Warm sunset reddening across a planet's day-night terminator. */
vec3 rayleighTwilight(float ndl, vec3 air) {
  float band = exp(-pow((ndl - 0.04) / 0.24, 2.0));
  vec3 sunset = mix(vec3(1.0, 0.32, 0.09), air * vec3(1.2, 0.75, 0.65), 0.35);
  return sunset * band;
}
/** Smooth soft-shadowed spherical occluder (planet casting shadow on its own rings). */
float sphereShadow(vec3 ro, vec3 rd, vec3 center, float radius) {
  vec3 oc = ro - center;
  float b = dot(oc, rd);
  if (b > 0.0) return 1.0;
  float h2 = dot(oc, oc) - b * b;
  float r = sqrt(max(h2, 0.0)) / radius;
  return smoothstep(0.955, 1.035, r);
}
`
