import { blackHole } from '../core/journey.ts'
import { common, irisWaves, pbr, spaceWaves, studio, volume } from '../glsl/common.ts'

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
  // Physical O/B/A/F/G/K/M spectral class star temperatures with subtle cosmic accents.
  vColor = t < 0.20 ? vec3(0.58, 0.78, 1.00)
         : t < 0.44 ? vec3(0.76, 0.90, 1.00)
         : t < 0.66 ? vec3(1.00, 0.96, 0.90)
         : t < 0.80 ? vec3(1.00, 0.84, 0.58)
         : t < 0.90 ? vec3(1.00, 0.60, 0.32)
         : t < 0.96 ? vec3(0.95, 0.52, 1.00)
         :            vec3(0.28, 0.96, 0.90);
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
      // Restrained James Webb / Interstellar cosmic dust palette (deep midnight teal, smoky indigo, warm dust amber).
      vec3 c = mix(vec3(0.005, 0.058, 0.088), vec3(0.036, 0.015, 0.078), smoothstep(0.42, 0.56, hue));
      c = mix(c, vec3(0.145, 0.045, 0.036), smoothstep(0.55, 0.68, hue));
      // Dense foreground dark dust lanes silhouetted against subtle ionized gas.
      float dust = smoothstep(0.48, 0.65, m.g * 0.56 + n.b * 0.34 + 0.02);
      float lit = shade * (0.30 + 1.55 * smoothstep(0.60, 0.93, fold)) * hg;
      c *= 0.08 + 2.1 * lit * (1.0 - dust * 0.92);
      // Warm amber ionization rims facing the black hole + delicate O-III cyan highlights.
      c += vec3(0.95, 0.46, 0.16) * ionFront * exp(-dist * 0.0082) * 1.45 * (1.0 - dust * 0.68);
      c += vec3(0.18, 0.68, 0.85) * pow(sat(fine.b * m.b * 1.22), 9.0) * 0.26 * (1.0 - dust);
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
  vec3 back = mix(vec3(0.0007, 0.0015, 0.0034), vec3(0.0022, 0.0014, 0.0048), smoothstep(-0.6, 0.6, rd.y));
  back += mix(vec3(0.010, 0.022, 0.042), vec3(0.042, 0.025, 0.016), gNoise.g) * galGlow * 0.85;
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
/** Midplane iris-filament accretion disc. */
vec4 disc(vec3 p, vec3 v) {
  float r = length(p.xz), k = (r - INNER) / (OUTER - INNER);
  if (k < 0.0 || k > 1.0) return vec4(0.0);
  float a = atan(p.z, p.x);
  float swirl = a + uTime * 0.048 + uFlow * 0.055 - 0.62 * log(r);
  float ref = mix(0.245, 0.96, k);
  vec4 wave = irisWaves(ref);
  vec3 irisC = texture2D(uIris, 0.5 + vec2(cos(swirl), sin(swirl)) * (ref - wave.w) * 0.476).rgb;
  vec4 d = texture2D(uDetail, vec2(k * 0.95, a / TAU + uTime * 0.022 / pow(r, 1.5) * 8.0));
  float streak = texture2D(uDetail, vec2(r * 0.62, a / TAU - uTime * 0.015)).r;
  // Blackbody thermal temperature gradient: blazing blue-white ISCO -> golden iris -> crimson dust rim.
  float temp = pow(1.0 - k, 1.35) * (0.58 + 0.55 * streak + 0.25 * d.r);
  vec3 plasma = blackbody(sat(temp)) * (0.45 + 1.85 * pow(1.0 - k, 2.2));
  vec3 c = mix(irisC * (0.50 + irisC) * (0.75 + 1.65 * streak), plasma, 0.34 + 0.48 * pow(1.0 - k, 2.4));
  c += blackbody(0.82) * pow(1.0 - k, 5.2) * (0.35 + 1.65 * d.r * d.r);
  c *= 1.0 + uLevel * 0.7 + uLoud * 1.45 + uSnap * 0.85;
  c += wave.rgb * 0.95;
  float beam;
  c *= doppler(p, v, beam);
  float alpha = smoothstep(0.0, 0.055, k) * (1.0 - smoothstep(0.56, 1.0, k)) * (0.52 + 0.48 * streak);
  return vec4(c, alpha);
}
/** 3D volumetric plasma torus flanking the midplane for genuine Interstellar-grade thickness. */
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
  vec3 col = blackbody(sat(pow(1.0 - k, 1.25) * (0.52 + 0.48 * n.b))) * doppler(p, v, beam);
  col *= 0.85 + uLevel * 0.6 + uLoud * 1.1;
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
  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p), r = sqrt(r2);
    closest = min(closest, r);
    if (r < 1.0) { fell = 1.0; break; }
    if (r > BOUND + 0.2 && dot(p, v) > 0.0) break;
    float h = clamp(r * 0.19, 0.045, 0.80) * (60.0 / float(STEPS));
    vec3 q = p;
    v += -1.5 * h2 * p / (r2 * r2 * r) * h;
    p += v * h;
    // Volumetric 3D plasma thickness around the equatorial slab.
    if (abs(p.y) < 0.75 && r > INNER * 0.9 && r < OUTER * 1.08) {
      vec4 vol = discVolume(p, v, h);
      light += vol.rgb * vol.a * through * 0.85;
      through *= 1.0 - vol.a * 0.55;
    }
    // Crisp equatorial iris filament disc crossing.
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
  // Suppress noisy near-horizon sky smear right at the photon capture edge so the void stays obsidian black.
  float horizonClear = smoothstep(1.16, 1.56, closest);
  if (fell < 0.5) c += sky(out3) * through * horizonClear;
  // Double relativistic photon ring: primary n=1 golden halo + razor-sharp n=2 inner Einstein ring.
  float ring1 = exp(-pow((closest - 1.52) * 10.5, 2.0));
  float ring2 = exp(-pow((closest - 1.40) * 28.0, 2.0));
  c += (blackbody(0.76) * ring1 * 0.72 + blackbody(0.95) * ring2 * 0.92) * (1.0 - fell) * (1.0 + uLoud * 1.85 + uSnap * 0.7);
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
${spaceWaves}
${studio}
${volume}
uniform sampler2D uPlanetMap, uPlanetData, uPlanetClouds;
uniform vec3 uHole, uAir;
uniform float uHover;
uniform mat3 uBody; // object to world
varying vec3 vObject;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vTrace;
varying float vBright;
#if KIND == 2
uniform vec3 uRingAxis, uCentreP;
uniform float uSize;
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
    // Dark charred matte basalt rock with fine micro-grit; zero fake gloss spots.
    float grit = microFbm(p * 42.0);
    albedo = tex * (1.0 - magma * 0.75) * (0.72 + 0.45 * grit);
    roughness = mix(0.90, 0.56, obsidian);
    F0 = vec3(0.04);
    float pulse = 0.72 + 0.20 * sin(uTime * 0.9 + noise3(p * 1.4).r * 12.0) + uBands.x * 2.2 + uLoud * 1.5;
    vec3 lavaCol = blackbody(sat(0.30 + magma * 0.68 * (0.75 + 0.25 * pulse))) * (0.85 + 2.3 * magma * magma);
    glow = lavaCol * magma * pulse * 1.85;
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
    albedo = tex;
    roughness = mix(0.14, 0.86, land);
    F0 = mix(vec3(0.028), vec3(0.04), land);
    // Real parallax shadow projected from the separate 3D satellite cloud sphere down along light vector.
    vec3 lLocal = transpose(uBody) * l;
    vec3 cSampleP = normalize(p + lLocal * 0.024);
    vec2 cUv = eqUv(cSampleP);
    cUv.x = fract(cUv.x + uTime * 0.0022);
    float cShadow = texture2D(uPlanetClouds, cUv).r;
    shadow = 1.0 - smoothstep(0.12, 0.78, cShadow) * 0.68 * smoothstep(-0.08, 0.25, ndlSmooth);
    // Delicate night-side coastal bioluminescence (subtle at rest, wakes vividly as you speak) + polar aurora.
    float night = smoothstep(-0.02, -0.32, ndlSmooth);
    float fineCoast = pow(coastGlow, 1.8) * (0.45 + 0.55 * noise3(p * 12.0).b);
    glow = vec3(0.08, 0.92, 0.78) * fineCoast * (1.0 - cShadow * 0.72) * night * (0.22 + uLevel * 2.2 + uLoud * 2.2);
    float latAbs = abs(p.y);
    float aurBand = exp(-pow((latAbs - 0.82) / 0.048, 2.0));
    float aurWave = smoothstep(0.48, 0.92, sin(atan(p.z, p.x) * 7.0 + uTime * 0.85 + noise3(p * 4.5 + uTime * 0.04).r * 6.0) * 0.5 + 0.5);
    glow += mix(vec3(0.08, 0.96, 0.58), vec3(0.42, 0.32, 1.0), smoothstep(0.79, 0.88, latAbs)) * aurBand * aurWave * night * (0.35 + uLevel * 1.3 + uBands.z * 1.5);
    airDepth = 1.05;
  #elif KIND == 2
    // AMETHYST: 2K NASA Juno/Cassini gas giant bands with subtle indigo-lavender balance & dual ring shadows.
    vec3 tex = sampleEq(uPlanetMap, p).rgb;
    // Gently shift cool highlights toward refined astronomical indigo-lavender while keeping ochre storm bands authentic.
    vec3 coolTint = mix(vec3(0.84, 0.80, 1.04), vec3(1.02, 0.94, 0.96), smoothstep(0.28, 0.72, tex.r));
    albedo = tex * coolTint;
    // Soft cloud-deck relief along zonal bands.
    float bandH = noise3(p * vec3(2.8, 12.0, 2.8) + vec3(uTime * 0.002, 0.0, 0.0)).g;
    n = normalize(n + uBody * vec3(0.0, (bandH - 0.5) * 0.14, 0.0));
    roughness = 0.82;
    F0 = vec3(0.03);
    glow = vec3(0.46, 0.34, 0.78) * (0.12 + 0.25 * tex.b) * (uBands.y * 0.22 + uLoud * 0.18);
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
    // MIRROR: 2K Europa-style dark smoked-obsidian & glacial-sapphire plates + RGB prism dispersion + golden fault lines.
    vec3 tex = sampleEq(uPlanetMap, p).rgb;
    vec3 dat = sampleEq(uPlanetData, p).rgb;
    float goldVein = dat.r;
    float iceSheen = dat.b;
    n = bumpNormal(p, n, 4.6);
    float fr = pow(1.0 - sat(dot(n, v)), 4.0);
    // Subtle prismatic RGB refraction inside dark smoked-quartz plates.
    vec3 bentR = refract(-v, n, 0.61);
    vec3 bentG = refract(-v, n, 0.64);
    vec3 bentB = refract(-v, n, 0.67);
    vec3 dispEnv = vec3(studio(bentR).r, studio(bentG).g, studio(bentB).b);
    albedo = tex * 0.82;
    roughness = mix(0.24, 0.09, iceSheen);
    F0 = mix(vec3(0.06), vec3(0.11), iceSheen);
    glow = studio(reflect(-v, n)) * (0.06 + 0.52 * fr) * (0.55 + 0.45 * iceSheen);
    glow += dispEnv * tex * (0.42 + 0.65 * fr) * (0.85 + uBands.y * 1.2 + uLoud * 1.1);
    glow += uGoldLight * goldVein * (0.28 + 0.85 * fr + uLevel * 1.1 + uSnap * 2.2);
    airDepth = 0.45;
  #else
    // ECHO: dark aerospace brushed titanium / obsidian grooved acoustic sphere with anisotropic GGX sheen.
    vec4 a = noise3(p * 0.85), b = noise3(p * 3.2);
    float micro = microFbm(p * 42.0);
    float lat = acos(clamp(p.y, -1.0, 1.0)) / 3.14159265;
    float turns = lat * 58.0 + (b.r - 0.5) * 0.06, wide = fwidth(turns);
    float groove = mix(1.0 - smoothstep(0.0, 0.14 + wide, abs(fract(turns) - 0.5)), 0.25, smoothstep(0.4, 1.0, wide));
    albedo = mix(vec3(0.008, 0.010, 0.014), vec3(0.036, 0.032, 0.034), smoothstep(0.35, 0.65, a.r)) * (0.65 + 0.65 * b.g + 0.20 * micro);
    n = normalize(n + uBody * vec3(0.0, 1.0, 0.0) * (fract(turns) - 0.5) * 0.44 * (1.0 - smoothstep(0.4, 1.0, wide)));
    roughness = 0.20;
    F0 = vec3(0.62, 0.56, 0.50);
    specWeight = 0.0;
    vec3 T = normalize(cross(uBody * vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 0.0));
    vec3 B = normalize(cross(n, T));
    vec3 aniso = anisoSpecular(n, T, B, v, l, 0.12, 0.48, F0) * vec3(1.0, 0.88, 0.72) * 2.2;
    aniso += anisoSpecular(n, T, B, v, lFill, 0.16, 0.52, F0) * vec3(0.24, 0.46, 0.68) * 0.45;
    vec3 tone = mix(vec3(1.0, 0.48, 0.14), mix(vec3(0.88, 0.36, 0.78), vec3(0.22, 0.86, 1.0), smoothstep(0.35, 0.7, vBright)), smoothstep(0.12, 0.4, vBright));
    glow = aniso + tone * vTrace * (0.14 + 2.4 * groove) + uGoldLight * groove * (0.025 + 0.045 * smoothstep(0.68, 0.95, b.b));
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
uniform vec3 uHole, uAir;
uniform float uKind;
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
    // Ember: subtle thin volcanic ash plumes gently illuminated from below by active magma fissures.
    vec3 drift = vec3(uTime * 0.0045, uTime * 0.0012, -uTime * 0.003);
    vec4 a = noise3(p * 1.25 + drift);
    vec4 b = noise3(p * 3.6 + a.rgb * 0.5 - drift * 1.2);
    float dens = smoothstep(0.60, 0.84, a.r * 0.52 + b.g * 0.48);
    if (dens < 0.01) discard;
    float magmaBelow = texture2D(uPlanetData, eqUv(p)).r;
    vec3 ashLit = vec3(0.11, 0.08, 0.07) * max(ndl, 0.0) * 1.0;
    vec3 underglow = blackbody(0.40 + 0.42 * magmaBelow) * (0.14 + 0.85 * magmaBelow) * (0.65 + uBands.x * 1.6 + uLoud * 1.1);
    vec3 c = ashLit + underglow * (0.38 + 0.62 * rim);
    float alpha = dens * 0.30 * uCosmos;
    gl_FragColor = finite(vec4(c * alpha, alpha));
  } else {
    // Viridian: crisp 2K NASA satellite weather systems with sunset reddening & silver lining.
    vec2 uv = eqUv(p);
    uv.x = fract(uv.x + uTime * 0.0022);
    float dens = smoothstep(0.10, 0.82, texture2D(uPlanetClouds, uv).r);
    if (dens < 0.01) discard;
    float day = smoothstep(-0.14, 0.24, ndl);
    float forward = pow(sat(dot(-v, l)), 4.0) * rim * 0.85;
    vec3 sunCol = mix(vec3(1.0, 0.42, 0.16), vec3(0.95, 0.97, 1.0), smoothstep(-0.08, 0.30, ndl));
    vec3 nightBounce = vec3(0.01, 0.07, 0.09) * (0.25 + uLevel * 0.75);
    vec3 c = sunCol * (0.06 + 1.52 * day) + vec3(1.0, 0.94, 0.86) * forward + nightBounce * (1.0 - day);
    c += spaceWaves(length(vWorld - uWaveOrigin)).rgb * 0.28;
    float alpha = dens * 0.88 * smoothstep(0.0, 0.6, uCosmos);
    gl_FragColor = finite(vec4(c * alpha, alpha));
  }
}
`
/** Physically thin, orbital-photography Rayleigh + Mie atmosphere rim (no bloated neon bubble). */
export const airFragment = /* glsl */ `
${common}
${pbr}
uniform vec3 uAir, uHole;
uniform float uHover;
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
  gl_FragColor = finite(vec4(col * glow, 0.0));
}
`
export const ringFragment = /* glsl */ `
${common}
${pbr}
${spaceWaves}
${volume}
uniform vec3 uHole, uCentreP;
uniform float uInner, uOuter, uSize;
varying vec3 vObject;
varying vec3 vWorld;
void main() {
  float r = length(vObject.xy), k = (r - uInner) / (uOuter - uInner);
  float a = atan(vObject.y, vObject.x);
  float lanes = noise3(vec3(k * 2.3, 0.37, 0.61)).r * 0.6 + noise3(vec3(k * 9.0, 0.13, 0.27)).g * 0.55;
  float fine = microValue3(vec3(k * 54.0, a * 2.0, 0.5));
  float grain = noise3(vec3(vObject.xy * 0.95, 0.4)).b;
  float sparkle = pow(microValue3(vObject * 16.0), 8.0) * 0.9;
  // Cassini Division + narrow Encke Gap.
  float cassini = smoothstep(0.012, 0.032, abs(k - 0.62));
  float encke = smoothstep(0.005, 0.015, abs(k - 0.84));
  float alpha = smoothstep(0.0, 0.055, k) * smoothstep(1.0, 0.86, k) * smoothstep(0.24, 0.72, lanes + (fine - 0.5) * 0.18) * cassini * encke;
  vec3 l = normalize(uHole - vWorld + vec3(38.0, 82.0, 210.0));
  vec3 v = normalize(cameraPosition - vWorld);
  // Real geometric planetary shadow cast by Amethyst across its own rings.
  float pShadow = sphereShadow(vWorld, l, uCentreP, uSize);
  // Mie forward + back-scatter phase along icy ring particles.
  float phase = 0.62 + 0.68 * pow(sat(dot(-v, l)), 3.2) + 0.25 * pow(sat(dot(v, l)), 5.0);
  vec3 c = mix(vec3(0.24, 0.14, 0.38), vec3(0.95, 0.68, 0.44), smoothstep(0.32, 0.76, lanes)) * (0.40 + grain * 0.55 + fine * 0.18);
  c += vec3(0.88, 0.82, 1.0) * sparkle;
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
  vec3 base = mix(vec3(0.45, 0.82, 0.95), vec3(1.0, 0.72, 0.36), step(0.48, fract(h * 7.3)));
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
${spaceWaves}
${studio}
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
  // Dark patinated antique bronze/brass with delicate warm-gold engraved marks.
  vec3 brassF0 = vec3(0.76, 0.54, 0.28);
  float rough = mix(0.28, 0.44, grain);
  vec3 spec = ggxSpecular(n, v, l, rough, brassF0) * vec3(1.0, 0.84, 0.60) * 2.6;
  vec3 envRefl = studio(reflect(-v, n)) * fresnelSchlick(max(dot(n, v), 0.0), brassF0) * 0.35;
  vec3 baseMetal = vec3(0.065, 0.042, 0.022) * (0.45 + 1.35 * max(dot(n, l), 0.0)) + spec + envRefl;
  float run = pow(0.5 + 0.5 * cos((a - uTime * 0.02 - uFlow * 0.05) * TAU), 24.0);
  float ink = sat(rims + marks) * isFace;
  vec3 engraved = vec3(0.96, 0.64, 0.28) * ink * (0.32 + 0.85 * run + uLevel * 0.7 + uSnap * 1.4);
  vec3 c = baseMetal * (1.0 - ink * 0.35) + engraved;
  c += spaceWaves(length(vWorld - uWaveOrigin)).rgb * (0.14 + ink) * 0.55;
  vec3 ray = normalize(vWorld - cameraPosition), sight = uHole - cameraPosition;
  float miss = length(sight - ray * dot(sight, ray)) / HOLE_R;
  float fade = smoothstep(18.0, 60.0, length(cameraPosition - vWorld)) * uCosmos * mix(0.0, 1.0, smoothstep(6.0, 10.5, miss));
  gl_FragColor = finite(vec4(c * fade, (0.42 + ink * 0.42) * fade));
}
`
