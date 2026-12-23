import { common, irisWaves, spaceEnv, spaceWaves, studio, volume } from '../glsl/common.ts'

/**
 * Cut crystal without a transmission pass. Two refracted lookups into the
 * studio light stand in for the interior and the edges carry the gold.
 */
const cut = /* glsl */ `
uniform sampler2D uIris;
/** Flat normal from derivatives. Slivers have none, so they face the viewer. */
vec3 facet(vec3 world, vec3 v) {
  vec3 g = cross(dFdx(world), dFdy(world));
  float l = length(g);
  if (l < 1e-14) return v;
  g /= l;
  return dot(g, v) < 0.0 ? -g : g;
}
/** Centre angle and inner radius of the bright petals painted in the iris. */
vec3 petal(vec2 at, float seed) {
  float k = floor(fract(seed * 57.3) * 6.0);
  vec2 q = k < 1.0 ? vec2(-0.72, 0.44) : k < 2.0 ? vec2(-0.29, 0.52) : k < 3.0 ? vec2(-1.12, 0.46) : k < 4.0 ? vec2(0.95, 0.44) : k < 5.0 ? vec2(3.42, 0.52) : vec2(0.42, 0.50);
  float a = q.x + at.x * 0.115, r = q.y + at.y * 0.30;
  return texture2D(uIris, 0.5 + vec2(cos(a), sin(a)) * r * 0.476).rgb;
}
/** at: position across and along the crystal. Includes RGB chromatic dispersion. */
vec3 crystal(vec3 n, vec3 v, vec3 body, vec2 at, float edge, float seed, float spaceMix) {
  float f = pow(1.0 - sat(dot(n, v)), 3.2);
  // Prismatic RGB chromatic dispersion across 3 distinct refractive indices.
  vec3 bentR = refract(-v, n, 0.62);
  vec3 bent = refract(-v, n, 0.66);
  vec3 bentB = refract(-v, n, 0.70);
  // The interior slides against the facet in front of it.
  vec3 near = vec3(
    petal(at + bentR.xy * 0.56, seed).r,
    petal(at + bent.xy * 0.56, seed).g,
    petal(at + bentB.xy * 0.56, seed).b
  );
  vec3 far = petal(at * 0.8 - bent.xy * 1.15 + 0.1, seed + 0.37);
  vec4 grain = noise3(bent * 0.38 + seed);
  vec3 key = normalize(vec3(0.45, 0.55, 0.70));
  float face = 0.24 + 0.98 * pow(max(dot(n, key), 0.0), 1.5) + 0.32 * max(dot(n, normalize(vec3(-0.7, -0.4, 0.4))), 0.0);
  vec3 c = (near * near * 1.75 + near * 0.36) * face + far * far * 0.78 * (0.4 + grain.r);
  c = mix(c, c * (body * 2.25 + 0.25), 0.44);
  vec3 reflDir = reflect(-v, n);
  vec3 envRefl = mix(studio(reflDir), spaceEnv(reflDir) * 1.5, spaceMix);
  c += envRefl * (0.12 + 0.98 * f);
  vec3 dR = normalize(bentR + (grain.rgb - 0.45) * 0.65);
  vec3 dG = normalize(bent + (grain.rgb - 0.45) * 0.65);
  vec3 dB = normalize(bentB + (grain.rgb - 0.45) * 0.65);
  vec3 refrEnv = mix(
    vec3(studio(dR).r, studio(dG).g, studio(dB).b),
    vec3(spaceEnv(dR).r, spaceEnv(dG).g, spaceEnv(dB).b) * 1.5,
    spaceMix
  );
  c += refrEnv * 0.20;
  // Thin-film spectral iridescence, strongest at glancing angles.
  c += (0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + f * 1.35 + grain.g))) * f * 0.20;
  c += uGoldLight * edge * (0.38 + near.r) * (0.58 + 1.65 * uLoud + 2.5 * uSnap + 0.75 * uLevel);
  return c;
}
`

/** Iris fibres that stand up, grow and line the way in. */
export const growthVertex = /* glsl */ `
${common}
uniform sampler2D uIris;
attribute vec4 aSeed;  // angle, place, size, random
attribute float aZone; // 0 iris, 1 tunnel
attribute vec3 aEdge;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vEdge;
varying float vSeed;
varying vec2 vAt;
varying float vRadius;
varying float vGrow;
void main() {
  float a = aSeed.x, k = aSeed.y, size = aSeed.z, h = aSeed.w;
  vec3 p = position;
  vec3 radial = vec3(cos(a), sin(a), 0.0);
  vec3 root, dir;
  float grow, r;
  if (aZone < 0.5) {
    r = mix(uPupil + 0.05, 1.02, k);
    grow = smoothstep(0.02 + h * 0.42, 0.50 + h * 0.45, uCrystal);
    root = radial * r + vec3(0.0, 0.0, IRIS_Z - 0.06 * grow);
    // Near the pupil they lean with the traveller, further out they open up.
    dir = normalize(radial * mix(-0.10, 0.75, k) + vec3(0.0, 0.0, 0.85) + (hash33(vec3(h, k, 2.0) * 37.0) - 0.5) * 0.35);
    size *= mix(0.55, 1.25, k);
  } else {
    float d = 0.25 + pow(k, 1.6) * 13.0;
    r = uPupil * 1.18 + 0.12 * pow(d, 0.8) + 0.018 * d * d;
    grow = smoothstep(0.35 + 0.3 * k, 0.75 + 0.2 * k, uCrystal);
    root = radial * r * 1.05 + vec3(0.0, 0.0, IRIS_Z - d);
    // They grow along the wall and leave the middle open.
    dir = normalize(-radial * (0.24 + 0.22 * h) + vec3(0.0, 0.0, h < 0.5 ? 0.8 : -0.8));
    size *= (0.24 + 0.17 * d);
  }
  vec3 side = normalize(cross(dir, vec3(0.31, 0.72, 0.62)));
  vec3 up = cross(side, dir);
  vAt = vec2(p.x + p.y * 0.4, p.z);
  float spin = h * 40.0;
  p.xy = rot(spin) * p.xy;
  float tremble = 1.0 + 0.10 * uLevel * sin(uTime * 9.0 + h * 50.0) + 0.16 * uLoud;
  vec3 world = root + (side * p.x * 0.16 + up * p.y * 0.16 + dir * p.z * tremble) * size * grow;
  float wr = REST_PUPIL + (r - uPupil) * 0.9;
  vColor = texture2D(uIris, 0.5 + radial.xy * clamp(wr, 0.26, 0.9) * 0.476).rgb;
  vColor = mix(vColor, mix(vec3(0.03, 0.42, 0.44), vec3(0.32, 0.10, 0.55), step(0.62, h)), aZone < 0.5 ? 0.25 : 0.55);
  vWorld = world;
  vEdge = aEdge;
  vSeed = h;
  vRadius = r;
  vGrow = grow;
  gl_Position = grow < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`
export const growthFragment = /* glsl */ `
${common}
${irisWaves}
${studio}
${spaceEnv}
${volume}
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vEdge;
varying float vSeed;
varying vec2 vAt;
varying float vRadius;
varying float vGrow;
${cut}
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = facet(vWorld, v);
  vec3 w = fwidth(vEdge);
  vec3 e = 1.0 - smoothstep(w * 0.4, w * 1.5 + 0.004, vEdge);
  float edge = max(e.x, max(e.y, e.z));
  float depth = max(0.0, IRIS_Z - vWorld.z);
  float spaceMix = sat(smoothstep(0.6, 5.5, depth) * uTunnel);
  vec3 c = crystal(n, v, vColor, vAt, edge * 0.8, vSeed, spaceMix);
  vec4 wave = irisWaves(vRadius);
  c += wave.rgb * (0.35 + vColor);
  c *= mix(0.20, 1.0, uTunnel) * exp(-depth * 0.035) * (1.0 + uCharge * 0.6);
  // Passing within arm's reach would fill the frame, so the nearest tips melt.
  float near = length(cameraPosition - vWorld);
  float melt = smoothstep(0.03, 0.16, near);
  if (melt < hash21(gl_FragCoord.xy)) discard;
  gl_FragColor = finite(vec4(c, 1.0));
}
`

/** Shards in open space: the belt around the black hole. */
export const beltVertex = /* glsl */ `
${common}
${spaceWaves}
attribute vec4 aSeed; // angle, radius, height, random
attribute vec3 aEdge;
uniform vec3 uCentre;
uniform mat3 uTilt;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vEdge;
varying vec3 vWave;
varying float vSeed;
varying vec2 vAt;
void main() {
  float h = aSeed.w;
  float a = aSeed.x + uTime * 0.012 * pow(110.0 / aSeed.y, 1.5);
  vec3 c = vec3(cos(a) * aSeed.y, aSeed.z, sin(a) * aSeed.y);
  vec3 centre = uCentre + uTilt * c;
  vec3 out3 = centre - uWaveOrigin;
  float d = length(out3);
  vec4 w = spaceWaves(d);
  centre += out3 / max(d, 1.0) * w.w * 1.6;
  vAt = vec2(position.x + position.y * 0.4, position.z + 0.5);
  vec3 q = position * vec3(0.42, 0.42, 1.0) * (0.35 + 2.5 * h * h * h);
  float s = uTime * (0.08 + 0.25 * fract(h * 7.0)) + h * 60.0;
  q.xz = rot(s) * q.xz; q.yz = rot(s * 0.7 + h * 9.0) * q.yz;
  vWorld = centre + q;
  vColor = mix(vec3(0.05, 0.45, 0.46), mix(vec3(0.75, 0.42, 0.12), vec3(0.35, 0.12, 0.62), step(0.6, fract(h * 5.0))), step(0.45, fract(h * 3.0)));
  vEdge = aEdge;
  vWave = w.rgb;
  vSeed = h;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`
export const beltFragment = /* glsl */ `
${common}
${studio}
${spaceEnv}
${volume}
uniform vec3 uCentre;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vEdge;
varying vec3 vWave;
varying float vSeed;
varying vec2 vAt;
${cut}
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = facet(vWorld, v);
  vec3 e = 1.0 - smoothstep(fwidth(vEdge) * 0.5, fwidth(vEdge) * 1.6 + 0.01, vEdge);
  vec3 c = crystal(n, v, vColor, vAt, max(e.x, max(e.y, e.z)) * 0.3, vSeed, 1.0) * 0.6;
  vec3 l = normalize(uCentre - vWorld);
  c += vColor * vec3(1.0, 0.72, 0.42) * max(dot(n, l), 0.0) * 1.5;
  c += vWave * (0.4 + vColor);
  gl_FragColor = finite(vec4(c * uCosmos, 1.0));
}
`
