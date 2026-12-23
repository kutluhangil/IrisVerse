import { blackHole } from '../core/journey.ts'
import { common, irisWaves, pbr, spaceEnv, spaceWaves, volume } from '../glsl/common.ts'

export const starVertex = /* glsl */ `
#define HOLE_R ${blackHole.radius.toFixed(1)}
${common}
${spaceWaves}
uniform float uPixel;
uniform vec3 uHole;
attribute vec4 aStar; // position, random
varying vec3 vColor;
varying float vAlpha;
varying float vFlare;
void main() {
  float h = aStar.w;
  vec3 p = aStar.xyz;
  vec3 away = p - uWaveOrigin;
  float d = length(away);
  vec4 w = spaceWaves(d);
  p += away / max(d, 1.0) * w.w * 1.5;
  float band = fract(h * 7.0);
  float voice = band < 0.33 ? uBands.x : band < 0.66 ? uBands.y : uBands.z;
  float tw = 0.75 + 0.25 * sin(uTime * (0.4 + fract(h * 31.0) * 2.0) + h * 90.0);
  float t = fract(h * 13.0);
  // Physical O/B/A/F/G/K/M spectral class star temperatures subtly shifted by the active realm.
  vColor = t < 0.20 ? vec3(0.58, 0.78, 1.00)
         : t < 0.44 ? vec3(0.76, 0.90, 1.00)
         : t < 0.66 ? vec3(1.00, 0.96, 0.90)
         : t < 0.80 ? vec3(1.00, 0.84, 0.58)
         : t < 0.90 ? vec3(1.00, 0.60, 0.32)
         : t < 0.96 ? vec3(0.95, 0.52, 1.00)
         :            vec3(0.28, 0.96, 0.90);
  if (uCoreKind > 0.5 && uCoreKind < 1.5) vColor = mix(vColor, mix(vec3(0.62, 0.88, 1.0), vec3(0.92, 0.98, 1.0), t), 0.45);
  else if (uCoreKind > 1.5 && uCoreKind < 2.5) vColor = mix(vColor, mix(vec3(1.0, 0.86, 0.56), vec3(1.0, 0.58, 0.28), t), 0.42);
  else if (uCoreKind > 2.5 && uCoreKind < 3.5) vColor = mix(vColor, mix(vec3(0.84, 0.64, 1.0), vec3(0.42, 0.96, 1.0), t), 0.40);
  else if (uCoreKind > 3.5) vColor = mix(vColor, mix(vec3(0.45, 0.84, 1.0), vec3(1.0, 0.72, 0.34), smoothstep(-80.0, 80.0, p.x)), 0.48);
  float mag = pow(fract(h * 101.0), 10.5);
  float bright = (0.32 + 5.8 * mag) * tw * (1.0 + voice * 2.2 + uLoud * 1.2 + uCharge * 0.6);
  vColor = vColor * bright + w.rgb * (0.65 + 2.8 * mag);
  // Nothing shines out of the hole, and behind it the lens draws the sky.
  vec3 ray = p - cameraPosition, sight = uHole - cameraPosition;
  float reach = length(ray), along = dot(sight, ray / reach);
  float miss = length(sight - ray / reach * along) / HOLE_R;
  float clear = along < 0.0 ? 1.0 : reach > along ? smoothstep(8.6, 10.0, miss) : smoothstep(2.4, 3.4, miss);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float near = -mv.z;
  float px = uPixel * (0.036 + 0.36 * mag) * (1.0 + voice * 0.35 + sat(w.w) * 0.45) / max(near, 0.1);
  float floorPx = 0.80 + 1.85 * mag;
  vAlpha = smoothstep(0.4, 4.0, near) * uCosmos * min(1.0, 0.22 + px) * clear;
  vFlare = step(0.62, mag);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(max(px, floorPx) * (1.0 + vFlare * 2.6), 44.0);
}
`
export const starFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vFlare;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float d = length(q);
  float core = exp(-d * d * mix(4.2, 38.0, vFlare)) + exp(-d * 4.8) * 0.14 * vFlare;
  // Crisp optical diffraction spikes + delicate chromatic Airy halo on brightest stars.
  float spikes = vFlare * 0.34 * (exp(-abs(q.x) * 38.0) + exp(-abs(q.y) * 38.0)) * exp(-d * 3.4);
  float diag = vFlare * 0.10 * (exp(-abs(q.x + q.y) * 32.0) + exp(-abs(q.x - q.y) * 32.0)) * exp(-d * 4.5);
  vec3 tint = vec3(1.0);
  if (vFlare > 0.5) {
    float airy = exp(-pow((d - 0.24) * 16.0, 2.0)) * 0.14;
    tint += vec3(airy * 0.4, airy * 0.75, airy * 1.15);
  }
  float mask = smoothstep(1.0, 0.78, d);
  gl_FragColor = finite(vec4(vColor * tint * (core + spikes + diag) * vAlpha * mask, 0.0));
}
`

/** Ray-marched volumetric nebula with dark dust pillars, ionization fronts and galactic plane. */
export const nebulaFragment = /* glsl */ `
${common}
${spaceWaves}
${volume}
uniform vec3 uCam, uRight, uUp, uForward, uHole;
uniform vec2 uView; // tan half fov, aspect
varying vec2 vUv;
/** n: broad shapes. m: folds within them. */
float gas(vec3 p, out vec4 n, out vec4 m) {
  vec3 q = p * 0.0031 + vec3(0.13, uTime * 0.0005, uFlow * 0.0010);
  n = noise3(q);
  m = noise3(q * 2.75 + n.rgb * 0.32);
  float body = n.r * 0.68 + m.g * 0.32;
  // Keep the route open and the black hole in the clear.
  float axis = length(p.xy - vec2(0.0, 6.0));
  body -= 0.13 * exp(-axis * axis / 1500.0) + 0.21 * exp(-dot(p - uHole, p - uHole) / 12000.0);
  return smoothstep(0.488, 0.652, body);
}
void main() {
  vec2 q = (vUv * 2.0 - 1.0) * vec2(uView.x * uView.y, uView.x);
  vec3 rd = normalize(uForward + uRight * q.x + uUp * q.y);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float through = 1.0, last = 3.0;
  vec3 holeDir = normalize(uHole - uCam);
  float cosHole = dot(rd, holeDir);
  // Subtle Henyey-Greenstein forward scattering when looking toward the black hole.
  float hg = 0.75 + 0.85 * pow(sat(cosHole), 4.0);
  for (int i = 0; i < STEPS; i++) {
    float k = (float(i) + jitter) / float(STEPS);
    float t = 3.0 + 620.0 * k * k;
    float dt = t - last; last = t;
    vec3 p = uCam + rd * t;
    vec4 n, m;
    float d = gas(p, n, m);
    if (d > 0.004) {
      vec4 fine = noise3(p * 0.029 + m.rgb * 0.24);
      // Sharp ridged pillars and ionized filaments.
      float fold = m.b * 0.58 + fine.b * 0.42;
      d *= smoothstep(0.49, 0.90, fold + d * 0.15);
      vec3 toHole = uHole - p;
      float dist = length(toHole);
      vec3 lDir = toHole / max(dist, 1.0);
      // Two-step directional self-shadowing creates crisp dark dust pillars & glowing ionization rims.
      vec4 n2, m2, n3, m3;
      float occNear = gas(p + lDir * 17.0, n2, m2);
      float occFar = gas(p + lDir * 44.0, n3, m3);
      float shade = exp(-(occNear * 1.95 + occFar * 1.35));
      float ionFront = smoothstep(0.58, 0.95, fold) * exp(-occNear * 4.5);
      float hue = n.g * 0.7 + m.r * 0.3;
      // Realm-specific JWST volumetric nebula palette (5 completely distinct cosmic skies).
      vec3 c;
      if (uCoreKind < 0.5) {
        c = mix(vec3(0.005, 0.058, 0.088), vec3(0.036, 0.015, 0.078), smoothstep(0.42, 0.56, hue));
        c = mix(c, vec3(0.145, 0.045, 0.036), smoothstep(0.55, 0.68, hue));
      } else if (uCoreKind < 1.5) {
        // Cryo-Pulsar: arctic cyan, glacial sapphire & midnight polar aurora curtains.
        c = mix(vec3(0.004, 0.032, 0.095), vec3(0.012, 0.092, 0.145), smoothstep(0.38, 0.56, hue));
        c = mix(c, vec3(0.085, 0.165, 0.220), smoothstep(0.54, 0.72, hue));
      } else if (uCoreKind < 2.5) {
        // Helios: Carina-style molten copper, burnt ochre & solar gold dust pillars.
        c = mix(vec3(0.055, 0.018, 0.008), vec3(0.145, 0.048, 0.012), smoothstep(0.40, 0.56, hue));
        c = mix(c, vec3(0.210, 0.112, 0.024), smoothstep(0.55, 0.70, hue));
      } else if (uCoreKind < 3.5) {
        // Quantum White Hole: silky amethyst, deep magenta & bioluminescent cyan clouds.
        c = mix(vec3(0.038, 0.010, 0.092), vec3(0.118, 0.022, 0.125), smoothstep(0.40, 0.56, hue));
        c = mix(c, vec3(0.018, 0.115, 0.148), smoothstep(0.56, 0.72, hue));
      } else {
        // Binary Colliding Galaxies: left hemisphere glacial sapphire, right hemisphere molten amber!
        float split = smoothstep(-0.24, 0.24, rd.x + (n.r - 0.5) * 0.42);
        vec3 leftCol = mix(vec3(0.006, 0.044, 0.112), vec3(0.020, 0.118, 0.165), smoothstep(0.42, 0.66, hue));
        vec3 rightCol = mix(vec3(0.085, 0.024, 0.010), vec3(0.185, 0.075, 0.018), smoothstep(0.42, 0.66, hue));
        c = mix(leftCol, rightCol, split);
      }
      // Dense foreground dark dust lanes silhouetted against subtle ionized gas.
      float dust = smoothstep(0.48, 0.65, m.g * 0.56 + n.b * 0.34 + 0.02);
      float lit = shade * (0.30 + 1.55 * smoothstep(0.60, 0.93, fold)) * hg;
      c *= 0.08 + 2.1 * lit * (1.0 - dust * 0.92);
      // Realm-tinted ionization rims facing the central core + high-energy filaments.
      vec3 rimIon = uCoreKind > 3.5 ? mix(uRealmTintB, uRealmTintA, smoothstep(-0.2, 0.2, rd.x)) : uRealmTintA;
      c += rimIon * ionFront * exp(-dist * 0.0082) * 1.45 * (1.0 - dust * 0.68);
      c += uRealmTintB * pow(sat(fine.b * m.b * 1.22), 9.0) * 0.28 * (1.0 - dust);
      c *= 1.0 + uLevel * 0.75 * (0.4 + fine.b) + uLoud * 1.2 + uBands.x * 0.55 + uCharge * 0.32;
      vec3 w = spaceWaves(length(p - uWaveOrigin)).rgb;
      c += (c * 2.4 + w * 0.045 * fold * fold) * dot(w, vec3(0.45)) + w * c * 1.3;
      float a = 1.0 - exp(-d * dt * (0.0165 + 0.024 * dust));
      sum += c * a * through;
      through *= 1.0 - a;
      if (through < 0.025) break;
    }
  }
  // Distant tilted Milky Way dust & starlight band across a pure obsidian deep-space void.
  float galLat = abs(rd.y * 0.88 - rd.x * 0.38 + rd.z * 0.22);
  vec4 gNoise = noise3(rd * 3.8 + vec3(0.2, 0.5, 0.1));
  vec4 gFine = noise3(rd * 11.5 + gNoise.rgb * 0.35);
  float galGlow = exp(-galLat * galLat * 20.0) * (0.40 + 0.60 * gNoise.r) * (1.0 - smoothstep(0.48, 0.70, gFine.b) * 0.74);
  vec3 back = uRealmTintC * mix(0.010, 0.022, smoothstep(-0.6, 0.6, rd.y));
  back += mix(uRealmTintB * 0.055, uRealmTintA * 0.052, gNoise.g) * galGlow * 0.90;
  // Two distant tilted spiral galaxies tucked into the deep background void for cosmic scale.
  for (int g = 0; g < 2; g++) {
    vec3 gDir = g == 0 ? normalize(vec3(-0.56, 0.38, -0.73)) : normalize(vec3(0.64, -0.26, -0.72));
    float dCos = dot(rd, gDir);
    if (dCos > 0.96) {
      vec3 gRight = normalize(cross(vec3(0.0, 1.0, 0.0), gDir));
      vec3 gUp = cross(gDir, gRight);
      vec2 gp = vec2(dot(rd, gRight), dot(rd, gUp)) * (g == 0 ? 11.5 : 16.0);
      gp = rot(g == 0 ? 0.55 : -0.82) * gp;
      gp.y *= g == 0 ? 2.6 : 2.1; // inclination
      float gr = length(gp);
      if (gr < 1.0) {
        float ga = atan(gp.y, gp.x);
        float spiral = 0.5 + 0.5 * cos(ga * 2.0 - log(max(gr, 0.02)) * 5.2 + (g == 0 ? 0.0 : 1.8));
        float arm = pow(spiral, 2.2) * smoothstep(1.0, 0.10, gr) * smoothstep(0.02, 0.18, gr);
        float bulge = exp(-gr * gr * 22.0);
        vec3 armCol = g == 0 ? mix(vec3(0.32, 0.58, 0.96), uRealmTintB, 0.45) : mix(vec3(0.68, 0.52, 0.96), uRealmTintA, 0.45);
        vec3 coreCol = mix(vec3(1.0, 0.88, 0.72), uRealmTintA, 0.35);
        back += (coreCol * bulge * 0.55 + armCol * arm * 0.26) * (1.0 - smoothstep(0.6, 1.0, gr));
      }
    }
  }
  gl_FragColor = finite(vec4(sum + back * through, 1.0));
}
`
/** Smooth edge-aware filter: removes ray-march dither cleanly while keeping broad nebula pillars crisp. */
export const softenFragment = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
void main() {
  vec2 e = 1.3 / vec2(textureSize(uMap, 0));
  vec3 center = texture2D(uMap, vUv).rgb;
  vec3 acc = center * 0.24;
  float wSum = 0.24;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      vec3 s = texture2D(uMap, vUv + vec2(float(x), float(y)) * e).rgb;
      vec3 diff = s - center;
      float spatial = (x == 0 || y == 0) ? 0.13 : 0.075;
      float range = exp(-dot(diff, diff) * 3.2);
      float w = spatial * range;
      acc += s * w;
      wSum += w;
    }
  }
  gl_FragColor = finite(vec4(acc / wSum, 1.0));
}
`
export const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }
`
export const backdropFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uCosmos;
varying vec2 vUv;
void main() { gl_FragColor = finite(vec4(texture2D(uMap, vUv).rgb * uCosmos, 1.0)); }
`

/**
 * Light bent by a Schwarzschild black hole, integrated per pixel. The disc
 * wears the iris: from the front, the universe looks back.
 */
export const holeVertex = /* glsl */ `
uniform vec3 uHole;
uniform float uReach;
varying vec3 vWorld;
void main() {
  vec3 f = cameraPosition - uHole;
  float away = length(f);
  f /= away;
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
  // Seen from nearby, a sphere covers more than its diameter.
  float cover = uReach / sqrt(max(0.05, 1.0 - uReach * uReach / (away * away)));
  vWorld = uHole + (r * position.x + u * position.y) * cover * 1.06;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  if (away < uReach * 1.08) {
    // Within its reach the lens is all around: cover the screen instead.
    vec4 q = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
    vWorld = cameraPosition + mat3(inverse(viewMatrix)) * (q.xyz / q.w);
    vec4 h = projectionMatrix * viewMatrix * vec4(uHole, 1.0);
    gl_Position = vec4(position.xy, h.w > 0.0 ? clamp(h.z / h.w, -1.0, 0.9999) : 0.9999, 1.0);
  }
}
`
export const holeFragment = /* glsl */ `
${common}
${irisWaves}
${pbr}
${volume}
uniform sampler2D uIris, uDetail, uMap;
uniform vec3 uHole;
uniform float uScale;   // world size of the horizon
uniform mat3 uDisc;     // world to disc
uniform mat4 uSpace;    // world direction to clip
varying vec3 vWorld;
const float INNER = 2.25, OUTER = 7.9, BOUND = 10.0;
vec3 sky(vec3 d) {
  vec4 c = uSpace * vec4(d, 0.0);
  // Off screen the picture is folded back, so the gas never smears.
  vec2 at = abs(mod(c.xy / max(abs(c.w), 1e-3) * 0.5 + 1.5, 2.0) - 1.0);
  vec3 map = texture2D(uMap, at).rgb;
  // Two-layer procedural starfield so Einstein arcs stretch into crisp light threads.
  vec3 g1 = floor(d * 95.0), o1 = hash33(g1);
  float s1 = step(0.980, o1.x) * exp(-dot(fract(d * 95.0) - 0.5, fract(d * 95.0) - 0.5) * 32.0);
  vec3 col1 = mix(vec3(0.66, 0.86, 1.0), vec3(1.0, 0.84, 0.62), o1.z);
  vec3 g2 = floor(d * 210.0), o2 = hash33(g2);
  float s2 = step(0.986, o2.x) * exp(-dot(fract(d * 210.0) - 0.5, fract(d * 210.0) - 0.5) * 28.0);
  vec3 col2 = mix(vec3(0.55, 0.80, 1.0), vec3(1.0, 0.72, 0.45), o2.z);
  return map + col1 * s1 * 2.4 * o1.y + col2 * s2 * 1.4 * o2.y;
}
/** Relativistic Doppler beaming factor + subtle blue/red shift. */
vec3 doppler(vec3 p, vec3 v, out float beam) {
  vec3 spin = normalize(vec3(-p.z, 0.0, p.x));
  float beta = clamp(0.46 / sqrt(max(length(p.xz) * 0.42, 0.6)), 0.12, 0.46);
  beam = pow(1.0 / (1.0 - beta * dot(spin, -normalize(v))), 2.35);
  return mix(vec3(1.0, 0.72, 0.50), vec3(0.84, 0.95, 1.14), sat((beam - 0.55) * 0.85)) * beam;
}
/** Realm-specific thermal plasma ramp for each of the 5 cosmic cores. */
vec3 realmPlasma(float t) {
  t = sat(t);
  if (uCoreKind < 0.5) return blackbody(t);
  if (uCoreKind < 1.5) {
    // Cryo-Pulsar: deep cobalt -> electric sapphire -> arctic cyan -> blinding ice-white.
    vec3 c = mix(vec3(0.02, 0.08, 0.26), vec3(0.08, 0.45, 0.95), smoothstep(0.0, 0.36, t));
    c = mix(c, vec3(0.36, 0.88, 1.0), smoothstep(0.32, 0.70, t));
    return mix(c, vec3(0.92, 0.98, 1.08), smoothstep(0.66, 1.0, t));
  }
  if (uCoreKind < 2.5) {
    // Helios Supergiant: deep solar crimson -> blazing copper -> white-gold photosphere.
    vec3 c = mix(vec3(0.36, 0.02, 0.004), vec3(1.0, 0.28, 0.02), smoothstep(0.0, 0.36, t));
    c = mix(c, vec3(1.0, 0.72, 0.16), smoothstep(0.32, 0.72, t));
    return mix(c, vec3(1.05, 0.96, 0.76), smoothstep(0.68, 1.0, t));
  }
  if (uCoreKind < 3.5) {
    // Quantum White Hole: deep indigo -> luminous amethyst -> electric cyan -> pearl white.
    vec3 c = mix(vec3(0.14, 0.02, 0.28), vec3(0.62, 0.20, 0.96), smoothstep(0.0, 0.38, t));
    c = mix(c, vec3(0.30, 0.88, 1.0), smoothstep(0.34, 0.72, t));
    return mix(c, vec3(0.98, 0.94, 1.08), smoothstep(0.68, 1.0, t));
  }
  return blackbody(t);
}
/** Midplane accretion disc (adapts into Dyson rings for Helios and binary tidal plasma for Heterochromia). */
vec4 disc(vec3 p, vec3 v) {
  if (uCoreKind > 1.5 && uCoreKind < 2.5) {
    // HELIOS: 3 concentric segmented ancient gold-obsidian Dyson collector rings orbiting the supergiant!
    float r = length(p.xz);
    float a = atan(p.z, p.x);
    float d1 = smoothstep(0.18, 0.06, abs(r - 3.35));
    float d2 = smoothstep(0.22, 0.07, abs(r - 4.75));
    float d3 = smoothstep(0.16, 0.05, abs(r - 6.15));
    float seg1 = step(0.14, fract((a + uTime * 0.12) / TAU * 18.0));
    float seg2 = step(0.18, fract((a - uTime * 0.08) / TAU * 24.0));
    float seg3 = step(0.22, fract((a + uTime * 0.05) / TAU * 32.0));
    float ringMask = max(d1 * seg1, max(d2 * seg2, d3 * seg3));
    float glowTrack = exp(-pow((r - 3.35) * 4.5, 2.0)) * 0.35 + exp(-pow((r - 4.75) * 3.8, 2.0)) * 0.30 + exp(-pow((r - 6.15) * 4.2, 2.0)) * 0.22;
    if (ringMask < 0.02 && glowTrack < 0.02) return vec4(0.0);
    float panelGrid = 0.55 + 0.45 * sin(r * 42.0) * sin(a * 96.0);
    vec3 goldMetal = mix(vec3(0.16, 0.08, 0.03), vec3(1.0, 0.72, 0.24), 0.35 + 0.65 * panelGrid);
    vec3 rimHeat = vec3(1.0, 0.82, 0.34) * (1.25 + uLevel * 0.9 + uLoud * 1.4) * (glowTrack + ringMask * 0.65);
    vec3 c = goldMetal * ringMask * 1.4 + rimHeat;
    return vec4(c, sat(ringMask * 0.92 + glowTrack * 0.55));
  }
  if (uCoreKind > 3.5) {
    // HETEROCHROMIA: Twin orbiting sapphire & amber discs + glowing S-shaped relativistic plasma bridge!
    float oa = uTime * 0.32;
    vec2 c1 = vec2(cos(oa), sin(oa)) * 2.15;
    vec2 c2 = -c1;
    float r1 = length(p.xz - c1), r2 = length(p.xz - c2), rc = length(p.xz);
    float d1 = smoothstep(0.95, 1.30, r1) * (1.0 - smoothstep(2.25, 3.35, r1));
    float d2 = smoothstep(0.95, 1.30, r2) * (1.0 - smoothstep(2.25, 3.35, r2));
    float a1 = atan(p.z - c1.y, p.x - c1.x) + uTime * 0.45 - log(max(r1, 0.4)) * 1.2;
    float a2 = atan(p.z - c2.y, p.x - c2.x) + uTime * 0.45 - log(max(r2, 0.4)) * 1.2;
    float s1 = texture2D(uDetail, vec2(r1 * 0.55, a1 / TAU)).r;
    float s2 = texture2D(uDetail, vec2(r2 * 0.55, a2 / TAU)).r;
    // Relativistic tidal plasma bridge curving between the two black holes.
    vec2 seg = c2 - c1;
    float proj = clamp(dot(p.xz - c1, seg) / dot(seg, seg), 0.0, 1.0);
    vec2 perp = vec2(-seg.y, seg.x) * 0.14 * sin(proj * 3.14159265 * 2.0);
    float bDist = length((p.xz - (c1 + seg * proj)) - perp);
    float bridge = exp(-bDist * bDist * 5.2) * smoothstep(0.05, 0.25, proj) * smoothstep(0.95, 0.75, proj);
    // Outer circumbinary iris filament ring.
    float outerK = (rc - 3.6) / (OUTER - 3.6);
    float outerM = smoothstep(0.0, 0.18, outerK) * (1.0 - smoothstep(0.55, 1.0, outerK));
    float outerA = atan(p.z, p.x) + uTime * 0.06 - 0.55 * log(max(rc, 0.8));
    vec3 irisC = texture2D(uIris, 0.5 + vec2(cos(outerA), sin(outerA)) * mix(0.28, 0.94, sat(outerK)) * 0.476).rgb;
    vec3 col1 = mix(vec3(0.08, 0.48, 1.0), vec3(0.76, 0.96, 1.08), s1) * d1 * (1.1 + 0.9 * s1);
    vec3 col2 = mix(vec3(1.0, 0.34, 0.06), vec3(1.05, 0.86, 0.44), s2) * d2 * (1.1 + 0.9 * s2);
    vec3 bCol = mix(vec3(0.25, 0.85, 1.0), vec3(1.0, 0.65, 0.22), proj) * bridge * 2.4;
    vec3 c = (col1 + col2 + bCol + irisC * outerM * 0.95) * (1.0 + uLevel * 0.75 + uLoud * 1.4 + uSnap * 0.8);
    float alpha = sat(d1 * (0.55 + 0.45 * s1) + d2 * (0.55 + 0.45 * s2) + bridge * 0.85 + outerM * 0.45);
    return vec4(c, alpha);
  }
  float r = length(p.xz), k = (r - INNER) / (OUTER - INNER);
  if (k < 0.0 || k > 1.0) return vec4(0.0);
  float a = atan(p.z, p.x);
  float swirl = a + uTime * (uCoreKind > 0.5 && uCoreKind < 1.5 ? 0.14 : 0.048) + uFlow * 0.055 - 0.62 * log(r);
  float ref = mix(0.245, 0.96, k);
  vec4 wave = irisWaves(ref);
  vec3 irisC = texture2D(uIris, 0.5 + vec2(cos(swirl), sin(swirl)) * (ref - wave.w) * 0.476).rgb;
  vec4 d = texture2D(uDetail, vec2(k * 0.95, a / TAU + uTime * 0.022 / pow(r, 1.5) * 8.0));
  float streak = texture2D(uDetail, vec2(r * 0.62, a / TAU - uTime * 0.015)).r;
  // Thermal temperature gradient tinted per active cosmic core.
  float temp = pow(1.0 - k, 1.35) * (0.58 + 0.55 * streak + 0.25 * d.r);
  vec3 plasma = realmPlasma(sat(temp)) * (0.45 + 1.85 * pow(1.0 - k, 2.2));
  vec3 c = mix(irisC * (0.50 + irisC) * (0.75 + 1.65 * streak), plasma, 0.34 + 0.48 * pow(1.0 - k, 2.4));
  c += realmPlasma(0.84) * pow(1.0 - k, 5.2) * (0.35 + 1.65 * d.r * d.r);
  c *= 1.0 + uLevel * 0.7 + uLoud * 1.45 + uSnap * 0.85;
  c += wave.rgb * 0.95;
  float beam;
  c *= doppler(p, v, beam);
  float alpha = smoothstep(0.0, 0.055, k) * (1.0 - smoothstep(0.56, 1.0, k)) * (0.52 + 0.48 * streak);
  return vec4(c, alpha);
}
/** 3D volumetric plasma torus / solar corona flanking the midplane. */
vec4 discVolume(vec3 p, vec3 v, float hStep) {
  float r = length(p.xz);
  float k = (r - INNER * 0.95) / (OUTER * 1.05 - INNER * 0.95);
  if (k <= 0.0 || k >= 1.0) return vec4(0.0);
  float thickness = (0.14 + 0.58 * pow(k, 0.75)) * (1.0 - smoothstep(0.75, 1.0, k));
  float yNorm = abs(p.y) / max(thickness, 0.02);
  if (yNorm >= 1.0) return vec4(0.0);
  float a = atan(p.z, p.x);
  float shear = a + uTime * 0.055 / pow(max(r * 0.35, 0.6), 1.2) - 0.50 * log(r);
  vec3 q = vec3(cos(shear) * r * 0.16, p.y * 0.65, sin(shear) * r * 0.16);
  vec4 n = noise3(q + vec3(0.0, uTime * 0.015, 0.0));
  float dens = (1.0 - yNorm * yNorm) * smoothstep(0.0, 0.10, k) * (1.0 - smoothstep(0.62, 1.0, k));
  dens *= smoothstep(0.32, 0.84, n.r * 0.62 + n.b * 0.38);
  float beam;
  vec3 col = realmPlasma(sat(pow(1.0 - k, 1.25) * (0.52 + 0.48 * n.b))) * doppler(p, v, beam);
  if (uCoreKind > 3.5) col = mix(vec3(0.18, 0.68, 1.0), vec3(1.0, 0.56, 0.18), smoothstep(-3.0, 3.0, p.x)) * (0.7 + 0.6 * n.b);
  col *= (uCoreKind > 1.5 && uCoreKind < 2.5 ? 0.32 : 0.85) + uLevel * 0.6 + uLoud * 1.1;
  float alpha = 1.0 - exp(-dens * hStep * 0.72);
  return vec4(col, alpha);
}
void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  vec3 p = uDisc * ((cameraPosition - uHole) / uScale), v = uDisc * dir;
  float b = dot(p, v), e = b * b - dot(p, p) + BOUND * BOUND;
  if (e < 0.0) discard;
  float miss = sqrt(max(0.0, dot(p, p) - b * b));
  p += v * max(0.0, -b - sqrt(e));
  float h2 = dot(cross(p, v), cross(p, v));
  vec3 light = vec3(0.0);
  float through = 1.0, fell = 0.0, closest = 99.0;
  float closest1 = 99.0, closest2 = 99.0;
  float oa = uTime * 0.32;
  vec3 bPos1 = vec3(cos(oa) * 2.15, 0.0, sin(oa) * 2.15);
  vec3 bPos2 = -bPos1;
  // Core surface radius: 2.05 for Helios supergiant, 1.12 for Cryo-Pulsar / White Hole, 1.0 for Black Hole.
  float coreR = (uCoreKind > 1.5 && uCoreKind < 2.5) ? 2.05 : (uCoreKind > 0.5 && uCoreKind < 3.5) ? 1.12 : 1.0;

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p), r = sqrt(r2);
    closest = min(closest, r);
    if (uCoreKind > 3.5) {
      vec3 d1 = p - bPos1, d2 = p - bPos2;
      float r1 = length(d1), r2b = length(d2);
      closest1 = min(closest1, r1);
      closest2 = min(closest2, r2b);
      if (r1 < 0.78 || r2b < 0.78) { fell = 1.0; break; }
      if (r > BOUND + 0.2 && dot(p, v) > 0.0) break;
      float h = clamp(min(r1, r2b) * 0.22, 0.045, 0.72) * (60.0 / float(STEPS));
      vec3 q = p;
      vec3 h1v = cross(d1, v), h2v = cross(d2, v);
      float m1 = dot(h1v, h1v), m2 = dot(h2v, h2v);
      v += (-0.75 * m1 * d1 / pow(max(r1, 0.5), 5.0) - 0.75 * m2 * d2 / pow(max(r2b, 0.5), 5.0)) * h;
      p += v * h;
      if (abs(p.y) < 0.70 && r > 1.0 && r < OUTER * 1.05) {
        vec4 vol = discVolume(p, v, h);
        light += vol.rgb * vol.a * through * 0.65;
        through *= 1.0 - vol.a * 0.45;
      }
      if (q.y * p.y < 0.0) {
        vec3 x = mix(q, p, q.y / (q.y - p.y));
        vec4 d = disc(x, v);
        light += d.rgb * d.a * through;
        through *= 1.0 - d.a * 0.88;
      }
      if (through < 0.015) break;
      continue;
    }

    if (r < coreR) {
      if (uCoreKind < 0.5) {
        fell = 1.0;
      } else if (uCoreKind < 1.5) {
        // CRYO-PULSAR: blazing spinning neutron star with oblique magnetic polar hotspots!
        vec3 nHit = normalize(p);
        float ndv = max(dot(nHit, -normalize(v)), 0.0);
        float spinA = uTime * 2.4;
        vec3 magAxis = normalize(vec3(sin(spinA) * 0.55, 0.82, cos(spinA) * 0.55));
        float cap = pow(abs(dot(nHit, magAxis)), 5.5);
        float crust = noise3(nHit * 4.2 + vec3(uTime * 0.3, 0.0, 0.0)).b;
        vec3 starCol = mix(vec3(0.18, 0.62, 1.0), vec3(0.95, 0.99, 1.15), sat(0.45 + 0.55 * ndv + cap * 1.4));
        starCol += vec3(0.45, 0.92, 1.15) * (pow(1.0 - ndv, 2.2) * 1.2 + crust * 0.45);
        light += starCol * (1.85 + uLevel * 0.9 + uLoud * 1.4) * through;
        fell = 1.0;
      } else if (uCoreKind < 2.5) {
        // HELIOS SUPERGIANT: boiling 3D solar convection granulation & fiery limb darkening!
        vec3 nHit = normalize(p);
        float ndv = max(dot(nHit, -normalize(v)), 0.0);
        vec3 sP = nHit * 2.2 + vec3(uTime * 0.045, -uTime * 0.025, uTime * 0.03);
        vec4 g1 = noise3(sP);
        vec4 g2 = noise3(sP * 2.9 + g1.rgb * 0.45);
        float gran = sat(g1.a * 0.55 + g2.b * 0.45);
        float sunspot = smoothstep(0.18, 0.34, g1.r);
        float temp = sat((0.32 + 0.68 * gran) * (0.52 + 0.48 * pow(ndv, 0.55)) * mix(0.45, 1.0, sunspot));
        vec3 photosphere = realmPlasma(temp) * (1.55 + 0.85 * gran + uLevel * 0.6 + uLoud * 0.9);
        // Chromospheric crimson-gold prominence limb.
        photosphere += vec3(1.0, 0.36, 0.06) * pow(1.0 - ndv, 3.0) * 1.45;
        light += photosphere * through;
        fell = 1.0;
      } else {
        // QUANTUM WHITE HOLE: radiant pearl-violet core emitting blinding reverse-singularity light!
        vec3 nHit = normalize(p);
        float ndv = max(dot(nHit, -normalize(v)), 0.0);
        float ripple = 0.5 + 0.5 * sin(ndv * 14.0 - uTime * 4.5 + noise3(nHit * 3.0).r * 4.0);
        vec3 coreGlow = mix(vec3(0.68, 0.34, 1.0), vec3(1.05, 0.98, 1.15), pow(ndv, 0.65));
        coreGlow += vec3(0.28, 0.96, 1.0) * pow(1.0 - ndv, 2.0) * (0.9 + 0.6 * ripple);
        light += coreGlow * (2.1 + uLevel * 0.8 + uLoud * 1.3) * through;
        fell = 1.0;
      }
      break;
    }
    if (r > BOUND + 0.2 && dot(p, v) > 0.0) break;
    float h = clamp(r * 0.19, 0.045, 0.80) * (60.0 / float(STEPS));
    vec3 q = p;
    // White Hole gently pushes rays outward (reverse lensing); Helios has softer solar gravity; Black Hole/Pulsar bend strongly!
    float grav = (uCoreKind > 2.5 && uCoreKind < 3.5) ? 0.55 : (uCoreKind > 1.5 && uCoreKind < 2.5) ? -0.35 : -1.5;
    v += grav * h2 * p / (r2 * r2 * r) * h;
    p += v * h;
    // Volumetric plasma / solar corona around the equatorial slab.
    if (abs(p.y) < 0.75 && r > INNER * 0.9 && r < OUTER * 1.08) {
      vec4 vol = discVolume(p, v, h);
      light += vol.rgb * vol.a * through * 0.85;
      through *= 1.0 - vol.a * 0.55;
    }
    if (q.y * p.y < 0.0) {
      vec3 x = mix(q, p, q.y / (q.y - p.y));
      vec4 d = disc(x, v);
      light += d.rgb * d.a * through;
      through *= 1.0 - d.a * 0.90;
    }
    if (through < 0.015) break;
  }

  vec3 c = light;
  vec3 out3 = transpose(uDisc) * normalize(v);
  float horizonClear = uCoreKind > 3.5 ? smoothstep(0.90, 1.25, min(closest1, closest2)) : smoothstep(coreR + 0.14, coreR + 0.56, closest);
  if (fell < 0.5) c += sky(out3) * through * horizonClear;

  // Core-specific luminous photon rings, solar corona, pulsar magnetosphere, or binary Einstein rings!
  if (uCoreKind < 0.5) {
    float ring1 = exp(-pow((closest - 1.52) * 10.5, 2.0));
    float ring2 = exp(-pow((closest - 1.40) * 28.0, 2.0));
    c += (blackbody(0.76) * ring1 * 0.72 + blackbody(0.95) * ring2 * 0.92) * (1.0 - fell) * (1.0 + uLoud * 1.85 + uSnap * 0.7);
  } else if (uCoreKind < 1.5) {
    float pHalo = exp(-pow((closest - 1.38) * 6.5, 2.0));
    float magLoop = exp(-pow((closest - 2.35) * 3.8, 2.0)) * (0.45 + 0.55 * sin(uTime * 3.5 + closest * 8.0));
    c += (vec3(0.45, 0.90, 1.08) * pHalo * 1.35 + vec3(0.24, 0.68, 1.0) * magLoop * 0.42) * (1.0 - fell) * (1.0 + uLoud * 1.6 + uSnap * 0.8);
  } else if (uCoreKind < 2.5) {
    float corona = exp(-(closest - 2.05) * 1.35) * step(2.04, closest);
    c += mix(vec3(1.0, 0.68, 0.16), vec3(1.0, 0.30, 0.05), sat((closest - 2.05) * 0.4)) * corona * 1.45 * (1.0 - fell) * (1.0 + uLoud * 1.2);
  } else if (uCoreKind < 3.5) {
    float qRing = exp(-pow((closest - 1.38) * 6.0, 2.0));
    float waveRing = pow(0.5 + 0.5 * sin(closest * 6.5 - uTime * 3.2), 6.0) * exp(-(closest - 1.15) * 0.55);
    c += (vec3(0.96, 0.82, 1.12) * qRing * 1.35 + mix(vec3(0.74, 0.36, 1.0), vec3(0.25, 0.95, 1.0), 0.5 + 0.5 * sin(closest * 3.0)) * waveRing * 0.85) * (1.0 - fell) * (1.0 + uLoud * 1.5);
  } else {
    float r1Glow = exp(-pow((closest1 - 1.12) * 11.0, 2.0));
    float r2Glow = exp(-pow((closest2 - 1.12) * 11.0, 2.0));
    c += (vec3(0.32, 0.86, 1.08) * r1Glow * 1.15 + vec3(1.0, 0.66, 0.24) * r2Glow * 1.15) * (1.0 - fell) * (1.0 + uLoud * 1.7 + uSnap * 0.8);
  }
  float alpha = (1.0 - smoothstep(BOUND * 0.72, BOUND * 0.99, miss)) * smoothstep(0.0, 3.0, -b);
  gl_FragColor = finite(vec4(c * alpha * uCosmos, alpha));
}
`

export const planetVertex = /* glsl */ `
${common}
${volume}
uniform sampler2D uHistory;
uniform float uHead;
varying vec3 vObject;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vTrace;
varying float vBright;
void main() {
  vec3 dir = normalize(position);
  vec3 p = position;
  vObject = dir;
  vTrace = vBright = 0.0;
  #if KIND == 0
  // Subtle rugged volcanic crust relief on silhouette.
  float crust = noise3(dir * 0.75 + 0.2).r * 0.65 + noise3(dir * 2.4 + 0.4).b * 0.35;
  p *= 1.0 + (crust - 0.5) * 0.024;
  #elif KIND == 3
  // Crisp crystalline geological plate step relief.
  float plate = noise3(dir * 1.4 + 0.3).a;
  p *= 1.0 + (plate - 0.5) * 0.022;
  #elif KIND == 4
  // Recent speech wraps the planet, newest at the north pole.
  float lat = acos(clamp(dir.y, -1.0, 1.0)) / 3.14159265;
  vec4 h = texture2D(uHistory, vec2(fract(uHead - lat * 0.94), 0.5));
  vTrace = h.r;
  vBright = h.g;
  p *= 1.0 + h.r * 0.095 * smoothstep(0.0, 0.10, lat) * smoothstep(1.0, 0.9, lat);
  #endif
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const planetFragment = /* glsl */ `
${common}
${pbr}
${spaceEnv}
${spaceWaves}
${volume}
uniform sampler2D uPlanetMap, uPlanetData, uPlanetClouds;
uniform vec3 uHole, uAir, uMoonPos, uSurfaceTint, uAccentTint;
uniform float uHover, uSize;
uniform mat3 uBody; // object to world
varying vec3 vObject;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vTrace;
varying float vBright;
#if KIND == 2
uniform vec3 uRingAxis, uCentreP;
#endif
/** Seamless equirectangular sampling using continuous derivatives (zero atan +-PI seam!). */
vec2 eqUv(vec3 p) {
  return vec2(atan(p.z, p.x) / TAU + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.14159265 + 0.5);
}
vec4 sampleEq(sampler2D tex, vec3 p) {
  vec2 uv = eqUv(p);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  // Fix derivative jump across the longitude seam at u = 0 / 1.
  if (abs(dx.x) > 0.5) dx.x -= sign(dx.x);
  if (abs(dy.x) > 0.5) dy.x -= sign(dy.x);
  return textureGrad(tex, uv, dx, dy);
}
/** Tangent-space bump normal computed from the 2K height channel (.g) of uPlanetData. */
vec3 bumpNormal(vec3 p, vec3 baseN, float strength) {
  vec2 uv = eqUv(p);
  float e = 0.0014;
  float hL = texture2D(uPlanetData, vec2(fract(uv.x - e), uv.y)).g;
  float hR = texture2D(uPlanetData, vec2(fract(uv.x + e), uv.y)).g;
  float hD = texture2D(uPlanetData, vec2(uv.x, clamp(uv.y - e, 0.002, 0.998))).g;
  float hU = texture2D(uPlanetData, vec2(uv.x, clamp(uv.y + e, 0.002, 0.998))).g;
  vec3 T = normalize(cross(uBody * vec3(0.0, 1.0, 0.0), baseN) + vec3(1e-4, 0.0, 0.0));
  vec3 B = normalize(cross(baseN, T));
  return normalize(baseN + T * (hL - hR) * strength + B * (hD - hU) * strength);
}
void main() {
  vec3 p = normalize(vObject);
  vec3 smooth3 = normalize(vNormalW);
  vec3 n = smooth3;
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 l = normalize(uHole - vWorld + vec3(38.0, 82.0, 210.0));
  vec3 lFill = normalize(vec3(-l.z, 0.32, l.x));
  vec3 albedo = vec3(0.0), glow = vec3(0.0);
  vec3 F0 = vec3(0.04);
  float roughness = 0.72;
  float specWeight = 1.0;
  float shadow = 1.0;
  float airDepth = 0.85;
  float ndlSmooth = dot(smooth3, l);

  #if KIND == 0
    // EMBER: 2K NASA/Io-grade cratered basalt crust + razor-sharp molten magma fault lines.
    vec3 tex = sampleEq(uPlanetMap, p).rgb;
    vec3 dat = sampleEq(uPlanetData, p).rgb;
    float magma = dat.r;
    float obsidian = dat.b;
    n = bumpNormal(p, n, 4.2 * (1.0 - magma * 0.85));
    // Dark charred matte basalt rock with fine micro-grit; realm-graded for Glacia/Ignis/Aether/Paradox.
    float grit = microFbm(p * 42.0);
    albedo = tex * uSurfaceTint * (1.0 - magma * 0.75) * (0.72 + 0.45 * grit);
    roughness = mix(0.90, 0.56, obsidian);
    F0 = vec3(0.04);
    float pulse = 0.72 + 0.20 * sin(uTime * 0.9 + noise3(p * 1.4).r * 12.0) + uBands.x * 2.2 + uLoud * 1.5;
    vec3 baseLava = blackbody(sat(0.30 + magma * 0.68 * (0.75 + 0.25 * pulse)));
    vec3 fissureCol = uCoreKind < 0.5 ? baseLava
                    : uCoreKind > 3.5 ? mix(mix(vec3(0.14, 0.86, 1.0), baseLava, smoothstep(-0.25, 0.25, p.x)), uAccentTint, 0.25)
                    : mix(baseLava, uAccentTint * (0.75 + 0.9 * magma), 0.76);
    glow = fissureCol * (0.85 + 2.3 * magma * magma) * magma * pulse * 1.85;
    airDepth = 0.55;
  #elif KIND == 1
    // VIRIDIAN: 2K NASA Blue Marble-grade ocean/continent exoplanet + parallax satellite cloud shadows.
    vec3 tex = sampleEq(uPlanetMap, p).rgb;
    vec3 dat = sampleEq(uPlanetData, p).rgb;
    float land = dat.r;
    float coastGlow = dat.b;
    // Ocean wave micro-ripple vs sharp continental mountain bump.
    vec3 landN = bumpNormal(p, n, 3.8);
    vec3 waveN = (noise3(p * 20.0 + vec3(uTime * 0.015, 0.0, -uTime * 0.010)).rgb - 0.5) * 0.07;
    n = normalize(mix(n + uBody * waveN, landN, land));
    albedo = tex * uSurfaceTint;
    roughness = mix(0.14, 0.86, land);
    F0 = mix(vec3(0.028), vec3(0.04), land);
    // Real parallax shadow projected from the separate 3D satellite cloud sphere down along light vector.
    vec3 lLocal = transpose(uBody) * l;
    vec3 cSampleP = normalize(p + lLocal * 0.024);
    vec2 cUv = eqUv(cSampleP);
    cUv.x = fract(cUv.x + uTime * 0.0022);
    float cShadow = texture2D(uPlanetClouds, cUv).r;
    shadow = 1.0 - smoothstep(0.12, 0.78, cShadow) * 0.68 * smoothstep(-0.08, 0.25, ndlSmooth);
    // Real lunar eclipse shadow cast by Viridian's orbiting moon across oceans and continents.
    float eclipse = sphereShadow(vWorld, l, uMoonPos, uSize * 0.11);
    shadow *= mix(0.12, 1.0, eclipse);
    // Delicate night-side coastal bioluminescence (subtle at rest, wakes vividly as you speak) + polar aurora.
    float night = smoothstep(-0.02, -0.32, ndlSmooth);
    float fineCoast = pow(coastGlow, 1.8) * (0.45 + 0.55 * noise3(p * 12.0).b);
    glow = uAccentTint * fineCoast * (1.0 - cShadow * 0.72) * night * (0.24 + uLevel * 2.2 + uLoud * 2.2);
    float latAbs = abs(p.y);
    float aurBand = exp(-pow((latAbs - 0.82) / 0.048, 2.0));
    float aurWave = smoothstep(0.48, 0.92, sin(atan(p.z, p.x) * 7.0 + uTime * 0.85 + noise3(p * 4.5 + uTime * 0.04).r * 6.0) * 0.5 + 0.5);
    glow += mix(uAccentTint, uRealmTintB, smoothstep(0.79, 0.88, latAbs)) * aurBand * aurWave * night * (0.38 + uLevel * 1.3 + uBands.z * 1.5);
    airDepth = 1.05;
  #elif KIND == 2
    // AMETHYST: 2K NASA Juno/Cassini gas giant bands graded per eye realm + dual ring shadows.
    vec3 tex = sampleEq(uPlanetMap, p).rgb;
    vec3 coolTint = mix(vec3(0.84, 0.80, 1.04), vec3(1.02, 0.94, 0.96), smoothstep(0.28, 0.72, tex.r));
    albedo = tex * coolTint * uSurfaceTint;
    // Soft cloud-deck relief along zonal bands.
    float bandH = noise3(p * vec3(2.8, 12.0, 2.8) + vec3(uTime * 0.002, 0.0, 0.0)).g;
    n = normalize(n + uBody * vec3(0.0, (bandH - 0.5) * 0.14, 0.0));
    roughness = 0.82;
    F0 = vec3(0.03);
    glow = uAccentTint * (0.12 + 0.25 * tex.b) * (uBands.y * 0.22 + uLoud * 0.18);
    // Multi-band ring shadow with Cassini & Encke gaps projected onto the cloud tops.
    vec3 axis = uRingAxis;
    float denom = dot(axis, l);
    if (abs(denom) > 1e-4) {
      float s = dot(axis, -(vWorld - uCentreP)) / denom;
      if (s > 0.0) {
        float at = length(vWorld + l * s - uCentreP) / uSize;
        float kRing = (at - 1.45) / (2.5 - 1.45);
        if (kRing > 0.0 && kRing < 1.0) {
          float rLanes = noise3(vec3(kRing * 2.3, 0.37, 0.61)).r * 0.6 + noise3(vec3(kRing * 9.0, 0.13, 0.27)).g * 0.55;
          float cassini = smoothstep(0.012, 0.032, abs(kRing - 0.62));
          float encke = smoothstep(0.006, 0.016, abs(kRing - 0.84));
          float dens = smoothstep(0.0, 0.05, kRing) * smoothstep(1.0, 0.88, kRing) * smoothstep(0.25, 0.74, rLanes) * cassini * encke;
          shadow *= 1.0 - 0.78 * dens;
        }
      }
    }
    airDepth = 0.90;
  #elif KIND == 3
    // MIRROR: 2K Europa-style obsidian & sapphire plates + live realm cosmic IBL + RGB prism dispersion.
    vec3 tex = sampleEq(uPlanetMap, p).rgb;
    vec3 dat = sampleEq(uPlanetData, p).rgb;
    float goldVein = dat.r;
    float iceSheen = dat.b;
    n = bumpNormal(p, n, 4.6);
    float fr = pow(1.0 - sat(dot(n, v)), 4.0);
    vec3 bentR = refract(-v, n, 0.61);
    vec3 bentG = refract(-v, n, 0.64);
    vec3 bentB = refract(-v, n, 0.67);
    vec3 dispEnv = vec3(spaceEnv(bentR).r, spaceEnv(bentG).g, spaceEnv(bentB).b);
    albedo = tex * uSurfaceTint * 0.82;
    roughness = mix(0.24, 0.09, iceSheen);
    F0 = mix(vec3(0.06), vec3(0.11), iceSheen);
    glow = spaceEnv(reflect(-v, n)) * (0.14 + 0.95 * fr) * (0.60 + 0.40 * iceSheen);
    glow += dispEnv * tex * uSurfaceTint * (0.58 + 0.95 * fr) * (0.85 + uBands.y * 1.2 + uLoud * 1.1);
    vec3 prismBeam = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + dot(n, v) * 1.8 + uTime * 0.15));
    glow += prismBeam * goldVein * (0.25 + 1.45 * fr) * (uSnap * 3.4 + uBands.z * 1.1);
    glow += uAccentTint * goldVein * (0.28 + 0.85 * fr + uLevel * 1.1 + uSnap * 2.2);
    airDepth = 0.45;
  #else
    // ECHO: dark aerospace brushed metallic grooved acoustic sphere + 3D Chladni cymatics + replay pulse.
    vec4 a = noise3(p * 0.85), b = noise3(p * 3.2);
    float micro = microFbm(p * 42.0);
    float lat = acos(clamp(p.y, -1.0, 1.0)) / 3.14159265;
    float lon = atan(p.z, p.x);
    float turns = lat * 58.0 + (b.r - 0.5) * 0.06, wide = fwidth(turns);
    float groove = mix(1.0 - smoothstep(0.0, 0.14 + wide, abs(fract(turns) - 0.5)), 0.25, smoothstep(0.4, 1.0, wide));
    albedo = mix(vec3(0.008, 0.010, 0.014), vec3(0.036, 0.032, 0.034), smoothstep(0.35, 0.65, a.r)) * uSurfaceTint * (0.65 + 0.65 * b.g + 0.20 * micro);
    n = normalize(n + uBody * vec3(0.0, 1.0, 0.0) * (fract(turns) - 0.5) * 0.44 * (1.0 - smoothstep(0.4, 1.0, wide)));
    roughness = 0.20;
    F0 = vec3(0.62, 0.56, 0.50) * uSurfaceTint;
    specWeight = 0.0;
    vec3 T = normalize(cross(uBody * vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 0.0));
    vec3 B = normalize(cross(n, T));
    vec3 aniso = anisoSpecular(n, T, B, v, l, 0.12, 0.48, F0) * mix(vec3(1.0, 0.90, 0.78), uRealmTintA, 0.35) * 2.2;
    aniso += anisoSpecular(n, T, B, v, lFill, 0.16, 0.52, F0) * uRealmTintB * 0.55;
    vec3 tone = mix(uAccentTint, mix(uRealmTintA, uRealmTintB, smoothstep(0.35, 0.7, vBright)), smoothstep(0.12, 0.4, vBright));
    // Live 3D Chladni / cymatics nodal lines driven by low/mid/high audio bands.
    float th = lat * 3.14159265;
    float c1 = cos(4.0 * th) * cos(3.0 * lon + uTime * 0.35) - cos(3.0 * th) * cos(4.0 * lon - uTime * 0.25);
    float c2 = cos(7.0 * th) * cos(5.0 * lon - uTime * 0.50) - cos(5.0 * th) * cos(7.0 * lon + uTime * 0.40);
    float chladni = exp(-abs(c1) * 9.0) * (0.28 + uBands.x * 1.5 + uBands.y * 1.1)
                  + exp(-abs(c2) * 11.0) * (0.14 + uBands.z * 1.8 + uSnap * 1.5);
    float echoActivity = 0.14 + uLevel * 1.65 + uLoud * 1.1 + uEchoPulse * 2.2;
    // Sweeping pole-to-pole harmonic replay pulse when the visitor triggers Echo.
    float pulseWave = exp(-pow((lat - (1.0 - uEchoPulse)) * 12.0, 2.0)) * smoothstep(0.0, 0.12, uEchoPulse) * uEchoPulse;
    vec3 cymCol = uCoreKind > 3.5
      ? mix(uRealmTintB, uRealmTintA, smoothstep(-0.3, 0.3, p.x))
      : mix(uAccentTint, uRealmTintB, smoothstep(0.2, 0.75, uBright + uBands.z * 0.5));
    glow = aniso
         + tone * vTrace * (0.14 + 2.4 * groove)
         + cymCol * chladni * echoActivity * (0.35 + 0.65 * groove)
         + mix(uAccentTint, uRealmTintB, 0.45) * pulseWave * (0.65 + 1.4 * groove) * 2.4
         + uAccentTint * groove * (0.025 + 0.045 * smoothstep(0.68, 0.95, b.b));
    airDepth = 0.45;
  #endif

  float day = max(dot(n, l), 0.0) * smoothstep(-0.14, 0.10, ndlSmooth) * shadow;
  float soft = sat(ndlSmooth * 0.5 + 0.5);
  float rim = pow(1.0 - sat(dot(smooth3, v)), 3.8);
  // Crisp space lighting: deep shadowed night hemisphere + restrained ambient starlight fill.
  vec3 ambient = mix(vec3(0.020, 0.016, 0.032), vec3(0.010, 0.028, 0.042), n.x * 0.5 + 0.5) * 0.38;
  ambient += vec3(0.018, 0.032, 0.052) * max(dot(n, lFill), 0.0) * 0.32;
  vec3 twilight = rayleighTwilight(ndlSmooth, uAir) * shadow * 0.28 * airDepth;
  vec3 lit = albedo * (vec3(1.0, 0.90, 0.76) * day * 2.75 + twilight + ambient);
  if (specWeight > 0.0) {
    lit += ggxSpecular(n, v, l, roughness, F0) * vec3(1.0, 0.90, 0.74) * 2.4 * shadow * smoothstep(-0.08, 0.12, ndlSmooth) * specWeight;
    lit += ggxSpecular(n, v, lFill, min(0.95, roughness + 0.18), F0) * vec3(0.22, 0.44, 0.65) * 0.22 * specWeight;
  }
  // Thin realistic atmospheric aerial perspective on the sunlit limb.
  vec3 limbCol = mix(uAir, vec3(1.0, 0.44, 0.18), smoothstep(0.20, -0.08, ndlSmooth) * 0.45);
  lit += limbCol * rim * (0.015 + 1.05 * soft * soft) * airDepth * (1.0 + uLevel * 0.55);
  vec4 w = spaceWaves(length(vWorld - uWaveOrigin));
  lit += w.rgb * (0.015 + rim * 0.95 + albedo * 1.25);
  lit += uAir * uHover * rim * 0.65;
  gl_FragColor = finite(vec4((lit + glow) * smoothstep(0.0, 0.6, uCosmos), 1.0));
}
`
/** Separate rotating 3D satellite cloud shell for Viridian (kind 1) and thin volcanic ash veil for Ember (kind 0). */
export const cloudFragment = /* glsl */ `
${common}
${pbr}
${spaceWaves}
${volume}
uniform sampler2D uPlanetClouds, uPlanetData;
uniform vec3 uHole, uAir, uMoonPos;
uniform float uKind, uSize;
varying vec3 vObject;
varying vec3 vWorld;
varying vec3 vNormalW;
vec2 eqUv(vec3 p) {
  return vec2(atan(p.z, p.x) / TAU + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.14159265 + 0.5);
}
void main() {
  vec3 p = normalize(vObject);
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 l = normalize(uHole - vWorld + vec3(38.0, 82.0, 210.0));
  float ndl = dot(n, l);
  float rim = pow(1.0 - sat(dot(n, v)), 2.8);
  if (uKind < 0.5) {
    // Ember: thin volcanic ash plumes gently illuminated by magma + crackling volcanic lightning on loud hits.
    vec3 drift = vec3(uTime * 0.0045, uTime * 0.0012, -uTime * 0.003);
    vec4 a = noise3(p * 1.25 + drift);
    vec4 b = noise3(p * 3.6 + a.rgb * 0.5 - drift * 1.2);
    float dens = smoothstep(0.60, 0.84, a.r * 0.52 + b.g * 0.48);
    if (dens < 0.01) discard;
    float magmaBelow = texture2D(uPlanetData, eqUv(p)).r;
    vec3 ashLit = vec3(0.11, 0.08, 0.07) * max(ndl, 0.0) * 1.0;
    vec3 underglow = blackbody(0.40 + 0.42 * magmaBelow) * (0.14 + 0.85 * magmaBelow) * (0.65 + uBands.x * 1.6 + uLoud * 1.1);
    // Localized volcanic ash lightning cell flashing on claps/snaps.
    float boltCell = floor(uTime * 7.5);
    vec3 boltPos = normalize(hash33(vec3(boltCell, 11.3, 4.7)) - 0.5);
    float bolt = exp(-dot(p - boltPos, p - boltPos) * 42.0) * smoothstep(0.12, 0.55, uPunch + uSnap * 0.9 + uLoud * 0.45);
    vec3 c = ashLit + underglow * (0.38 + 0.62 * rim) + vec3(1.0, 0.78, 0.55) * bolt * 4.5;
    float alpha = dens * 0.30 * uCosmos;
    gl_FragColor = finite(vec4(c * alpha, alpha));
  } else {
    // Viridian: 2K satellite weather systems + lunar eclipse shadow + night-side cloud thunderstorms.
    vec2 uv = eqUv(p);
    uv.x = fract(uv.x + uTime * 0.0022);
    float dens = smoothstep(0.10, 0.82, texture2D(uPlanetClouds, uv).r);
    if (dens < 0.01) discard;
    float eclipse = sphereShadow(vWorld, l, uMoonPos, uSize * 0.11);
    float day = smoothstep(-0.14, 0.24, ndl) * mix(0.15, 1.0, eclipse);
    float night = smoothstep(0.02, -0.26, ndl);
    float forward = pow(sat(dot(-v, l)), 4.0) * rim * 0.85 * eclipse;
    vec3 sunCol = mix(vec3(1.0, 0.42, 0.16), vec3(0.95, 0.97, 1.0), smoothstep(-0.08, 0.30, ndl));
    vec3 nightBounce = vec3(0.01, 0.07, 0.09) * (0.25 + uLevel * 0.75);
    // Crisp localized thunderstorm flashes inside dense night-side cloud anvil cells.
    float sTick = floor(uTime * 5.2);
    float sGate = step(0.68 - 0.45 * sat(uLevel + uSnap + uPunch), hash11(sTick * 17.3));
    vec3 stormDir = normalize(hash33(vec3(sTick, 3.1, 9.7)) - 0.5);
    float stormFlash = sGate * exp(-dot(p - stormDir, p - stormDir) * 65.0) * smoothstep(0.45, 0.85, dens) * night;
    vec3 c = sunCol * (0.06 + 1.52 * day) + vec3(1.0, 0.94, 0.86) * forward + nightBounce * (1.0 - day)
           + vec3(0.62, 0.86, 1.0) * stormFlash * (2.6 + uPunch * 3.5 + uSnap * 2.5);
    c += spaceWaves(length(vWorld - uWaveOrigin)).rgb * 0.28;
    float alpha = dens * 0.88 * smoothstep(0.0, 0.6, uCosmos);
    gl_FragColor = finite(vec4(c * alpha, alpha));
  }
}
`
/** Physically thin, orbital-photography Rayleigh + Mie atmosphere rim (+ grazing meteors on Viridian). */
export const airFragment = /* glsl */ `
${common}
${pbr}
uniform vec3 uAir, uHole;
uniform float uHover, uKind;
varying vec3 vObject;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec3 v = normalize(cameraPosition - vWorld), n = normalize(vNormalW);
  vec3 l = normalize(uHole - vWorld + vec3(38.0, 82.0, 210.0));
  float d = max(dot(-n, v), 0.0);
  // Crisp thin exponential limb profile matching orbital space photography.
  float rayleigh = pow(d * 2.28, 5.2);
  float ndl = dot(n, l);
  float day = smoothstep(-0.22, 0.40, ndl);
  float mie = pow(sat(dot(-v, l)), 6.0) * smoothstep(-0.30, 0.22, ndl) * 0.75;
  vec3 twilight = rayleighTwilight(ndl, uAir) * 0.48;
  vec3 col = uAir * (0.06 + 0.92 * day) + twilight + mix(uAir, vec3(1.0, 0.86, 0.66), 0.55) * mie;
  float glow = rayleigh * (0.26 + 0.34 * uLevel + 0.45 * uHover) * uCosmos;
  // Rare grazing atmospheric shooting stars streaking across Viridian's upper night limb.
  if (uKind > 0.5 && uKind < 1.5) {
    float cyc = floor(uTime * 0.35);
    float phase = fract(uTime * 0.35);
    if (phase < 0.22) {
      vec3 o = normalize(vObject);
      vec3 mStart = normalize(hash33(vec3(cyc, 19.1, 7.3)) - 0.5);
      vec3 mDir = normalize(cross(mStart, vec3(0.2, 1.0, -0.3)));
      float t = phase / 0.22;
      vec3 head = normalize(mStart + mDir * (t - 0.5) * 0.36);
      float along = dot(o - head, -mDir);
      float perp = length((o - head) - (-mDir) * along);
      float streak = exp(-perp * perp * 6800.0) * smoothstep(0.0, 0.015, along) * exp(-along * 22.0) * sin(t * 3.14159265);
      col += vec3(0.72, 0.96, 1.0) * streak * 6.5;
      glow = max(glow, streak * uCosmos);
    }
  }
  gl_FragColor = finite(vec4(col * glow, 0.0));
}
`
export const ringFragment = /* glsl */ `
${common}
${pbr}
${spaceWaves}
${volume}
uniform vec3 uHole, uCentreP;
uniform float uInner, uOuter, uSize, uShepherd;
varying vec3 vObject;
varying vec3 vWorld;
void main() {
  float r = length(vObject.xy), k = (r - uInner) / (uOuter - uInner);
  float a = atan(vObject.y, vObject.x);
  // Subtle gravitational density wake carved behind Amethyst's shepherd moon near the Encke gap.
  float dAng = fract((uShepherd - a) / TAU);
  float wakeEnv = exp(-dAng * 6.5) * exp(-pow((k - 0.84) * 24.0, 2.0));
  float wakeWave = sin(dAng * 75.0 - abs(k - 0.84) * 140.0) * wakeEnv * 0.016;
  float kr = k + wakeWave;
  float lanes = noise3(vec3(kr * 2.3, 0.37, 0.61)).r * 0.6 + noise3(vec3(kr * 9.0, 0.13, 0.27)).g * 0.55;
  float fine = microValue3(vec3(kr * 54.0, a * 2.0, 0.5));
  float grain = noise3(vec3(vObject.xy * 0.95, 0.4)).b;
  float sparkle = pow(microValue3(vObject * 16.0), 8.0) * 0.9;
  // Cassini Division + narrow Encke Gap.
  float cassini = smoothstep(0.012, 0.032, abs(kr - 0.62));
  float encke = smoothstep(0.005, 0.015, abs(kr - 0.84));
  float alpha = smoothstep(0.0, 0.055, k) * smoothstep(1.0, 0.86, k) * smoothstep(0.24, 0.72, lanes + (fine - 0.5) * 0.18) * cassini * encke;
  vec3 l = normalize(uHole - vWorld + vec3(38.0, 82.0, 210.0));
  vec3 v = normalize(cameraPosition - vWorld);
  // Real geometric planetary shadow cast by Amethyst across its own rings.
  float pShadow = sphereShadow(vWorld, l, uCentreP, uSize);
  // Mie forward + back-scatter phase along icy ring particles.
  float phase = 0.62 + 0.68 * pow(sat(dot(-v, l)), 3.2) + 0.25 * pow(sat(dot(v, l)), 5.0);
  vec3 ringInner = uCoreKind < 0.5 ? vec3(0.24, 0.14, 0.38) : uCoreKind > 3.5 ? vec3(0.95, 0.62, 0.24) : mix(uRealmTintC * 1.4, uRealmTintB * 0.6, 0.5);
  vec3 ringOuter = uCoreKind < 0.5 ? vec3(0.95, 0.68, 0.44) : uCoreKind > 3.5 ? vec3(0.28, 0.76, 1.0) : mix(uRealmTintA, uRealmTintB, 0.4);
  vec3 c = mix(ringInner, ringOuter, uCoreKind > 3.5 ? smoothstep(0.45, 0.72, k) : smoothstep(0.32, 0.76, lanes)) * (0.40 + grain * 0.55 + fine * 0.18);
  c += vec3(0.88, 0.82, 1.0) * (sparkle + wakeEnv * 0.45);
  c *= phase * mix(0.09, 1.15, pShadow);
  // A snap runs once around the ring.
  for (int i = 0; i < WAVES; i++) {
    vec4 w = uWaves[i];
    if (w.x < 0.0) continue;
    float at = abs(fract((a / TAU) - w.x * 0.75 + 0.5) - 0.5);
    c += waveTint(w.z) * exp(-at * at * 900.0) * w.y * (1.0 - w.x / w.w) * 3.2;
  }
  c += c * (uLevel * 0.38 + uLoud * 0.75);
  vec4 s = spaceWaves(length(vWorld - uWaveOrigin));
  c += s.rgb * 0.5;
  gl_FragColor = finite(vec4(c * alpha * uCosmos, alpha * 0.88 * uCosmos));
}
`
/** A ring of points written by the visitor's voice, sample by sample. */
export const traceVertex = /* glsl */ `
${common}
uniform float uPixel, uRadius;
attribute vec4 aTrace; // angle, level, brightness, time written (negative: empty)
attribute float aSpread;
varying vec3 vColor;
void main() {
  float age = uTime - aTrace.w;
  float live = step(0.0, aTrace.w);
  float level = aTrace.y;
  float side = aSpread * 2.0 - 1.0;
  // Mirrored around a base line, like a waveform bent into an orbit.
  float r = uRadius * (1.85 + side * level * 0.55) + (1.0 - live) * (hash11(aTrace.x * 91.0) - 0.5) * 1.6;
  float a = aTrace.x + uTime * 0.02;
  vec3 p = vec3(cos(a) * r, (hash11(aTrace.x * 57.0 + aSpread) - 0.5) * 0.5, sin(a) * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float fresh = live * exp(-age * 0.9);
  vec3 tone = mix(vec3(1.0, 0.52, 0.16), mix(vec3(0.95, 0.35, 0.95), vec3(0.25, 0.92, 1.0), smoothstep(0.45, 0.85, aTrace.z)), smoothstep(0.22, 0.55, aTrace.z));
  vColor = mix(vec3(0.35, 0.28, 0.22) * 0.35, tone * (0.55 + level * 1.5), live) * (1.0 + fresh * 5.0) * uCosmos;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixel * (0.13 + 0.26 * live * level + fresh * 0.45) / -mv.z, 1.4, 26.0);
}
`
export const traceFragment = /* glsl */ `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = finite(vec4(vColor * exp(-d * d * 4.0) * smoothstep(1.0, 0.7, d), 0.0));
}
`
/** Near-field 3D drifting cosmic dust motes: adds depth parallax and scale around planets and flight path. */
export const dustVertex = /* glsl */ `
${common}
${spaceWaves}
uniform float uPixel;
attribute vec4 aDust; // position, random
varying vec3 vColor;
varying float vAlpha;
void main() {
  float h = aDust.w;
  vec3 p = aDust.xyz;
  // Gentle 3D Brownian drift in space.
  p.x += sin(uTime * (0.18 + h * 0.25) + h * 41.0) * 1.8;
  p.y += cos(uTime * (0.15 + h * 0.22) + h * 29.0) * 1.4;
  p.z += sin(uTime * 0.14 + h * 67.0) * 1.8;
  vec3 away = p - uWaveOrigin;
  float d = length(away);
  vec4 w = spaceWaves(d);
  p += away / max(d, 1.0) * w.w * 2.2;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  float nearFade = smoothstep(2.5, 14.0, dist) * (1.0 - smoothstep(125.0, 210.0, dist));
  float twinkle = 0.45 + 0.55 * sin(uTime * (0.6 + h * 1.8) + h * 90.0);
  vec3 base = mix(uRealmTintB, uRealmTintA, step(0.48, fract(h * 7.3)));
  vColor = base * (0.45 + 0.85 * uLevel + 0.7 * uLoud) + w.rgb * 1.2;
  vAlpha = nearFade * twinkle * uCosmos * 0.48;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixel * (0.045 + 0.12 * h * h) / max(dist, 0.5), 1.0, 14.0);
}
`
export const dustFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float s = exp(-d * d * 4.5) * smoothstep(1.0, 0.65, d);
  gl_FragColor = finite(vec4(vColor * s * vAlpha, 0.0));
}
`
export const armillaryFragment = /* glsl */ `
${common}
${pbr}
${spaceEnv}
${spaceWaves}
uniform vec3 uHole;
#define HOLE_R ${blackHole.radius.toFixed(1)}
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
float line(float v, float at, float w, float e) { return 1.0 - smoothstep(w, w + e, abs(v - at)); }
void main() {
  float k = sat((length(vLocal.xy) - 0.974) / 0.026);
  float a = atan(vLocal.y, vLocal.x) / TAU + 0.5;
  float ek = fwidth(k) * 1.2, ea = min(fwidth(a), fwidth(fract(a + 0.5)));
  float isFace = smoothstep(0.35, 0.75, abs(vLocal.z) / 0.0052);
  float rims = line(k, 0.08, 0.022, ek) + line(k, 0.92, 0.022, ek);
  float marks = 0.0;
  for (int i = 0; i < 3; i++) {
    float n = i == 0 ? 720.0 : i == 1 ? 144.0 : 24.0;
    float reach = i == 0 ? 0.66 : i == 1 ? 0.42 : 0.12;
    float c = abs(fract(a * n + 0.5) - 0.5), e = ea * n, w = 0.055 * n / 720.0;
    marks = max(marks, mix(1.0 - smoothstep(w, w + e * 1.3, c), 0.12, smoothstep(0.25, 0.7, e)) * step(reach, k) * step(k, 0.92));
  }
  vec3 n = normalize(vNormalW), v = normalize(cameraPosition - vWorld), l = normalize(uHole - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  float grain = microValue3(vLocal * 420.0);
  // Realm-graded metallic armillary alloy (antique bronze / silver-platinum / solar gold / violet titanium).
  vec3 brassF0 = uArmillaryTint;
  float rough = mix(0.26, 0.42, grain);
  vec3 spec = ggxSpecular(n, v, l, rough, brassF0) * mix(vec3(1.0, 0.92, 0.82), uRealmTintA, 0.35) * 2.6;
  vec3 envRefl = spaceEnv(reflect(-v, n)) * fresnelSchlick(max(dot(n, v), 0.0), brassF0) * 0.58;
  vec3 baseMetal = (uArmillaryTint * 0.088) * (0.45 + 1.35 * max(dot(n, l), 0.0)) + spec + envRefl;
  float run = pow(0.5 + 0.5 * cos((a - uTime * 0.02 - uFlow * 0.05) * TAU), 24.0);
  float ink = sat(rims + marks) * isFace;
  vec3 engravedCol = uCoreKind > 3.5 ? mix(uRealmTintB, uRealmTintA, smoothstep(-0.3, 0.3, vLocal.x)) : mix(uRealmTintA, uRealmTintB, 0.18);
  vec3 engraved = engravedCol * ink * (0.34 + 0.85 * run + uLevel * 0.7 + uSnap * 1.4);
  vec3 c = baseMetal * (1.0 - ink * 0.35) + engraved;
  c += spaceWaves(length(vWorld - uWaveOrigin)).rgb * (0.14 + ink) * 0.55;
  vec3 ray = normalize(vWorld - cameraPosition), sight = uHole - cameraPosition;
  float miss = length(sight - ray * dot(sight, ray)) / HOLE_R;
  float fade = smoothstep(18.0, 60.0, length(cameraPosition - vWorld)) * uCosmos * mix(0.0, 1.0, smoothstep(6.0, 10.5, miss));
  gl_FragColor = finite(vec4(c * fade, (0.42 + ink * 0.42) * fade));
}
`

/** Twin relativistic polar plasma jets shooting from the black hole spin axis. */
export const jetVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const jetFragment = /* glsl */ `
${common}
${volume}
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormalW);
  // Soft cylindrical beam falloff: bright spine in center, zero hard silhouette edge.
  float edge = pow(abs(dot(n, v)), 1.55);
  float along = vUv.y;
  float baseFade = smoothstep(0.0, 0.14, along) * pow(1.0 - along, 1.65);
  // Helical collimated magnetic plasma filaments racing outward.
  float flow = along * 4.5 - uTime * (1.45 + uLoud * 1.6) - uFlow * 0.6;
  vec4 n1 = noise3(vec3(vUv.x * 3.0 + along * 1.2, flow * 0.35, 0.25));
  vec4 n2 = noise3(vec3(vUv.x * 7.0 - along * 2.4, flow * 0.72, 0.62));
  float helix = 0.5 + 0.5 * sin(vUv.x * TAU * 3.0 + along * 11.0 - uTime * 2.8 + n1.r * 3.0);
  float plasma = (0.35 + 0.65 * n1.b) * (0.45 + 0.55 * n2.r) * (0.55 + 0.45 * helix);
  vec3 coreCol;
  float boost = 1.0;
  if (uCoreKind < 0.5) {
    coreCol = mix(vec3(0.45, 0.78, 1.0), vec3(0.78, 0.48, 1.0), smoothstep(0.15, 0.85, along));
  } else if (uCoreKind < 1.5) {
    // Cryo-Pulsar: intense razor-bright arctic lighthouse beams.
    coreCol = mix(vec3(0.58, 0.94, 1.10), vec3(0.20, 0.62, 1.0), smoothstep(0.12, 0.88, along));
    boost = 1.75;
  } else if (uCoreKind < 2.5) {
    // Helios: warm coronal mass ejection flame plumes.
    coreCol = mix(vec3(1.05, 0.82, 0.30), vec3(1.0, 0.28, 0.06), smoothstep(0.10, 0.85, along));
    boost = 0.85;
  } else if (uCoreKind < 3.5) {
    // White Hole: ultraviolet-cyan quantum plasma discharge.
    coreCol = mix(vec3(0.82, 0.42, 1.05), vec3(0.24, 0.96, 1.0), smoothstep(0.15, 0.85, along));
    boost = 1.35;
  } else {
    // Binary Singularities: sapphire north jet + molten amber south jet!
    coreCol = vWorld.y > 20.0 ? vec3(0.32, 0.86, 1.05) : vec3(1.0, 0.58, 0.18);
    boost = 1.25;
  }
  coreCol = mix(coreCol, vec3(1.0, 0.96, 0.92), pow(edge, 2.2) * (1.0 - along * 0.55));
  float energy = (0.62 + 0.65 * uLevel + 1.55 * uLoud + 1.85 * uPunch + 0.95 * uSnap) * boost;
  vec3 c = coreCol * (0.28 + 0.72 * plasma) * edge * baseFade * energy * uCosmos;
  gl_FragColor = finite(vec4(c, 0.0));
}
`

/** Rising 3D volcanic embers & glowing ash sparks venting off Ember's magma fissures. */
export const emberPlumeVertex = /* glsl */ `
${common}
uniform float uPixel;
attribute vec4 aPlume; // theta, sinPhi, phase, seed
varying float vLife;
varying float vTemp;
void main() {
  float h = aPlume.w;
  float speed = 0.16 + h * 0.20 + uBands.x * 0.12;
  float life = fract(aPlume.z + uTime * speed);
  float sinP = aPlume.y;
  float cosP = sqrt(max(0.0, 1.0 - sinP * sinP));
  float th = aPlume.x + life * (0.18 + h * 0.25) * (h > 0.5 ? 1.0 : -1.0);
  vec3 dir = vec3(cos(th) * cosP, sinP, sin(th) * cosP);
  float lift = 1.015 + pow(life, 0.82) * (0.24 + 0.22 * h + uBands.x * 0.26 + uPunch * 0.30);
  vec3 p = dir * lift;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vLife = sin(life * 3.14159265);
  vTemp = sat((1.0 - life) * 0.82 + uBands.x * 0.35 + uLoud * 0.25);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixel * (0.045 + 0.075 * h) * (1.0 - life * 0.45) / max(-mv.z, 0.5), 1.2, 16.0);
}
`
export const emberPlumeFragment = /* glsl */ `
${common}
${pbr}
varying float vLife;
varying float vTemp;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float s = exp(-d * d * 5.0) * smoothstep(1.0, 0.6, d);
  vec3 col = uCoreKind < 0.5 ? blackbody(vTemp) : mix(blackbody(vTemp), uRealmTintA, 0.72);
  col *= (1.2 + uBands.x * 1.5 + uLoud * 1.0);
  gl_FragColor = finite(vec4(col * s * vLife * uCosmos * 0.85, 0.0));
}
`

/** 3D instanced faceted icy boulders orbiting in Amethyst's ring plane. */
export const ringRockVertex = /* glsl */ `
${common}
attribute vec4 aRock; // angle, radius, yOffset, seed
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vSeed;
void main() {
  float h = aRock.w;
  float orbitSpeed = 0.022 / pow(aRock.y, 1.5);
  float a = aRock.x + uTime * orbitSpeed;
  vec3 centre = vec3(cos(a) * aRock.y, sin(a) * aRock.y, aRock.z);
  // Tumble each boulder slowly in 3D.
  float s = uTime * (0.18 + h * 0.45) + h * 50.0;
  vec3 q = position * (0.0055 + 0.015 * h * h * h);
  q.xy = rot(s) * q.xy;
  q.yz = rot(s * 0.72 + h * 7.0) * q.yz;
  vec3 n = normal;
  n.xy = rot(s) * n.xy;
  n.yz = rot(s * 0.72 + h * 7.0) * n.yz;
  vec4 w = modelMatrix * vec4(centre + q, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  vSeed = h;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const ringRockFragment = /* glsl */ `
${common}
${pbr}
uniform vec3 uHole, uCentreP;
uniform float uSize;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vSeed;
void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 l = normalize(uHole - vWorld + vec3(38.0, 82.0, 210.0));
  float pShadow = sphereShadow(vWorld, l, uCentreP, uSize);
  float d = max(dot(n, l), 0.0) * pShadow;
  float rim = pow(1.0 - sat(dot(n, v)), 3.0);
  vec3 ice = uCoreKind < 0.5
    ? mix(vec3(0.46, 0.38, 0.62), vec3(0.88, 0.78, 0.72), vSeed)
    : mix(uRealmTintB * 0.72, uRealmTintA * 0.92, vSeed);
  vec3 spec = ggxSpecular(n, v, l, 0.34, vec3(0.06)) * vec3(1.0, 0.92, 0.84) * 2.2 * pShadow;
  vec3 c = ice * (vec3(1.0, 0.88, 0.74) * d * 2.1 + vec3(0.05, 0.04, 0.09)) + spec + vec3(0.65, 0.58, 0.95) * rim * 0.25 * pShadow;
  // Fade boulders gently into the continuous ring shader at extreme distance to prevent pixel shimmer.
  float near = 1.0 - smoothstep(140.0, 270.0, length(cameraPosition - vWorld));
  gl_FragColor = finite(vec4(c * uCosmos * near, near * uCosmos));
}
`

/** Passing deep-space comet: glowing coma + anti-black-hole blue ion tail + warm curved dust tail. */
export const cometVertex = /* glsl */ `
uniform vec3 uCometPos;
uniform vec3 uIonDir;
uniform vec3 uDustDir;
uniform float uTailLen;
varying vec2 vUv;
varying float vDust;
void main() {
  float t = position.z; // 0 at coma -> 1 at far tail tip
  float halfW = mix(0.42, 4.6, pow(t, 0.72));
  // Blend straight anti-hole ion tail with trailing curved dust tail.
  vec3 dir = normalize(mix(uIonDir, uDustDir, t * 0.42));
  vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.05)));
  vec3 up = normalize(cross(side, dir));
  vec3 world = uCometPos + dir * (t * uTailLen) + (side * position.x + up * position.y) * halfW;
  vUv = uv;
  vDust = t;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`
export const cometFragment = /* glsl */ `
${common}
${volume}
varying vec2 vUv;
varying float vDust;
void main() {
  float t = vUv.x;
  float across = abs(vUv.y - 0.5) * 2.0;
  // Blazing pinpoint coma at head (t ~ 0).
  float coma = exp(-(t * t * 380.0 + across * across * 16.0));
  // Narrow high-velocity cerulean ion streamer + broader warm golden dust fan.
  float stream = 0.65 + 0.35 * noise3(vec3(t * 4.5 - uTime * 0.65, across * 2.0, 0.3)).r;
  float ion = exp(-across * across * 14.0) * pow(1.0 - t, 1.65) * stream;
  float dust = exp(-pow(across - 0.18 * t, 2.0) * 4.2) * pow(1.0 - t, 1.25) * 0.55;
  vec3 col = vec3(0.95, 0.98, 1.0) * coma * 3.8
           + mix(vec3(0.24, 0.72, 1.0), uRealmTintB, 0.55) * ion * 1.15
           + mix(vec3(1.0, 0.78, 0.50), uRealmTintA, 0.55) * dust * 0.62;
  col *= 1.0 + uLevel * 0.45 + uSnap * 0.7;
  gl_FragColor = finite(vec4(col * uCosmos, 0.0));
}
`

/** Gossamer orbital track lines showing Keplerian paths around the black hole. */
export const orbitVertex = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const orbitFragment = /* glsl */ `
${common}
#define HOLE_R ${blackHole.radius.toFixed(1)}
uniform vec3 uTint, uHole;
uniform float uFocus;
varying vec3 vWorld;
void main() {
  float dist = length(cameraPosition - vWorld);
  float fade = smoothstep(8.0, 38.0, dist) * (1.0 - smoothstep(420.0, 720.0, dist));
  // Never draw orbital tracks across the black hole's obsidian event horizon.
  vec3 ray = normalize(vWorld - cameraPosition), sight = uHole - cameraPosition;
  float miss = length(sight - ray * dot(sight, ray)) / HOLE_R;
  float clearHole = smoothstep(3.0, 7.5, miss);
  float a = mix(0.055, 0.30, uFocus) * fade * clearHole * smoothstep(0.35, 0.9, uCosmos);
  gl_FragColor = finite(vec4(uTint * a, a));
}
`
