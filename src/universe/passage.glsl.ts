import { common, irisWaves, volume } from '../glsl/common.ts'

/**
 * Silky optical wormhole throat behind the pupil:
 * smooth dark-velvet aperture with laminar volumetric caustics and feather-soft space exit.
 */
export const tunnelVertex = /* glsl */ `
${common}
uniform mat3 uGaze; // the throat turns with the eye it belongs to
varying vec3 vWorld;
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying float vDepth;
varying float vAngle;
void main() {
  float d = position.z; // distance behind the iris
  vAngle = position.x;
  float a = position.x * TAU;
  // Monotonic optical cone (no quadratic flare-backfold silhouette!) widening gently into deep space.
  float r = uPupil * 1.06 + 0.34 * pow(d, 0.78);
  float drdd = 0.34 * 0.78 * pow(max(d, 0.01), -0.22);
  r *= 1.0 + (uLevel * 0.010 + uLoud * 0.018) * sin(d * 2.0 - uTime * 3.2);
  vec3 p = vec3(cos(a) * r, sin(a) * r, IRIS_Z - 0.005 - d);
  // Inward-facing analytical surface normal for smooth Fresnel / grazing silhouette feathering.
  vec3 nLocal = normalize(vec3(-cos(a), -sin(a), -drdd));
  vDepth = d;
  vWorld = p;
  vec4 mv = viewMatrix * vec4(uGaze * p, 1.0);
  vViewPos = mv.xyz;
  vViewNormal = normalize((viewMatrix * vec4(uGaze * nLocal, 0.0)).xyz);
  gl_Position = projectionMatrix * mv;
}
`

export const tunnelFragment = /* glsl */ `
${common}
${irisWaves}
${volume}
uniform sampler2D uDetail, uIris;
varying vec3 vWorld;
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying float vDepth;
varying float vAngle;
void main() {
  float run = uTime * 0.026 + uFlow * 0.08;
  float depth = log(1.0 + vDepth * 1.25);
  float warp = sat(uScrollSpeed * 1.9);

  // Smooth, low-frequency 3D volumetric silk turbulence (zero harsh spaghetti noise).
  vec4 m1 = noise3(vec3(vWorld.xy * 0.09, vWorld.z * 0.05 + run * 0.22));
  vec4 m2 = noise3(vec3(vWorld.xy * 0.18 + vec2(m1.r - 0.5, m1.g - 0.5) * 0.38, vWorld.z * 0.095 - run * 0.34));
  float angle = vAngle * TAU + depth * 0.20 + (m1.r - 0.5) * 0.26;

  // Mouth zone: borrows the active eye's real iris pigment in deep, dark velvety optical shadow.
  float mouth = exp(-vDepth * 1.25);
  float ref = mix(0.24, 0.78, smoothstep(0.0, 1.8, vDepth));
  vec2 irisDir = vec2(cos(angle), sin(angle));
  vec3 irisPigment = (
    texture2D(uIris, 0.5 + irisDir * ref * 0.465).rgb * 0.50 +
    texture2D(uIris, 0.5 + vec2(cos(angle + 0.10), sin(angle + 0.10)) * clamp(ref + 0.04, 0.24, 0.84) * 0.465).rgb * 0.25 +
    texture2D(uIris, 0.5 + vec2(cos(angle - 0.10), sin(angle - 0.10)) * clamp(ref - 0.04, 0.24, 0.84) * 0.465).rgb * 0.25
  );
  // Rich deep obsidian-velvet substrate so bright cosmos pops with IMAX contrast.
  vec3 velvet = uRealmTintC * (0.045 + 0.085 * m1.r) + irisPigment * mouth * 0.22;

  // Laminar optical caustics: silky liquid-light ribbons flowing down the wormhole throat.
  float sheetA = sin(angle * 4.0 - depth * 2.4 + m1.g * 5.0 + run * 2.5) * 0.5 + 0.5;
  float sheetB = sin(angle * 7.0 + depth * 1.7 - m2.r * 4.4 - run * 1.8) * 0.5 + 0.5;
  float causticRibbon = pow(sheetA * sheetB, 2.6) * (0.45 + 0.55 * m2.g);
  float silkVeil = smoothstep(0.42, 0.88, m1.r * 0.55 + m2.g * 0.45) * smoothstep(0.20, 2.2, vDepth);

  vec3 causticCol = mix(uRealmTintA, uRealmTintB, smoothstep(0.24, 0.78, m1.g + 0.18 * sin(angle + depth)));
  vec3 c = velvet;
  c += causticCol * causticRibbon * (0.30 + 0.24 * uLevel + 0.34 * uLoud) * smoothstep(0.08, 1.5, vDepth);
  c += mix(uRealmTintB, uRealmTintA, m2.b) * silkVeil * 0.085;

  // Delicate, speed-reactive laminar light filaments (calm when still, fluid streaks when diving fast).
  float streamPhase = depth * mix(0.22, 0.055, warp) - run * (1.5 + warp * 4.0);
  float stream = pow(texture2D(uDetail, vec2(vAngle * 2.0 + m1.r * 0.08, streamPhase)).r, mix(8.2, 5.0, warp));
  vec3 streamCol = mix(uRealmTintB, uRealmTintA, smoothstep(0.35, 0.72, m2.r));
  c += streamCol * stream * (0.45 + warp * 1.65) * uTunnel * smoothstep(0.25, 2.2, vDepth);

  // Soft gravitational Einstein-ring horizon glow dissolved smoothly into the void.
  float exitRing = exp(-pow((vDepth - 3.8) / 2.6, 2.0)) * (0.45 + 0.55 * m2.g);
  c += mix(uRealmTintA, uRealmTintB, 0.5 + 0.5 * sin(angle * 2.0 + m1.b * 3.0)) * exitRing * (0.14 + 0.20 * warp) * uTunnel;

  // Audio waves travelling smoothly down the optical throat.
  vec4 w = irisWaves(REST_PUPIL + vDepth * 0.35);
  c += w.rgb * (0.16 + causticRibbon * 0.42) * 0.60;

  // Grazing-angle optical feathering eliminates any circular portal horizon edge.
  float facing = abs(dot(normalize(vViewNormal), normalize(-vViewPos)));
  float horizonSoft = smoothstep(0.03, 0.42, facing);
  float depthFade = 1.0 - smoothstep(1.2, 11.8, vDepth + (m1.g - 0.5) * 4.2);

  // At rest the pupil interior stays pitch-black (0% leak). Opens smoothly as camera approaches.
  float rest = exp(-vDepth * 5.0) * 0.04;
  float wake = uTunnel * uTunnel;
  float light = mix(rest, (0.42 + 0.58 * smoothstep(0.18, 0.82, m1.r + 0.14)) * depthFade * (0.25 + 0.75 * horizonSoft), wake);
  c *= light;
  c += uRealmTintA * (uSnap * 0.18 * exp(-vDepth * 3.5) + uPunch * 0.06 * exp(-vDepth * 2.2)) * depthFade;

  // Feather-soft alpha envelope: smoothstep over both depth and grazing view angle => ZERO circular cutout.
  float wall = (1.0 - smoothstep(1.0, 12.2, vDepth + (m1.r - 0.5) * 5.0))
             * mix(1.0, horizonSoft, wake * 0.88)
             * (1.0 - smoothstep(0.68, 0.94, uCosmos));
  gl_FragColor = finite(vec4(c, wall));
}
`

/** The iris light motes drifting past the lens as silky out-of-focus optical bokeh discs. */
export const moteVertex = /* glsl */ `
${common}
${irisWaves}
uniform sampler2D uIris;
uniform float uPixel;
attribute vec4 aMote; // angle, radius, delay, random
varying vec3 vColor;
varying float vAlpha;
varying float vBokeh;
void main() {
  float h = aMote.w;
  float t = sat((uDissolve * 1.45 - aMote.z * 0.62) / 0.75);
  float r0 = mix(uPupil, 0.98, aMote.y);
  float lift = smoothstep(0.0, 0.45, t);
  float pull = smoothstep(0.32, 1.0, t);
  float a = aMote.x + lift * 0.28 + pull * (1.1 + h * 0.85) + uTime * 0.025 * lift;
  vec3 n = hash33(vec3(aMote.x, aMote.y, h) * 41.0) - 0.5;
  float z = IRIS_Z + lift * (0.08 + 0.42 * h * h) * (1.0 - pull);
  float d = pull * (0.35 + 17.0 * h * h);
  z -= d;
  float throat = uPupil * 0.96 + 0.14 * pow(d, 0.84) + 0.022 * d * d;
  float r = mix(r0 * (1.0 + 0.10 * lift), throat * (0.58 + 0.42 * fract(h * 13.0)), pull);
  vec3 p = vec3(cos(a) * r, sin(a) * r, z) + n * 0.14 * lift;
  p += n * uLevel * 0.04 * lift;
  vec4 w = irisWaves(r0);
  p.xy += normalize(p.xy + 1e-4) * w.w * lift * 1.4;
  vec2 dir = vec2(cos(aMote.x), sin(aMote.x));
  vec3 irisSample = texture2D(uIris, 0.5 + dir * mix(REST_PUPIL, 1.0, aMote.y) * 0.476).rgb;
  vec3 realmAccent = mix(uRealmTintA, uRealmTintB, step(0.48, fract(h * 5.0)));
  vColor = mix(irisSample * 1.35, realmAccent, 0.42 + 0.35 * pull);
  vColor *= 0.85 + uLevel * 0.55 + uLoud * 0.95 + uSnap * 0.95;
  vColor += w.rgb * 0.55;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float near = -mv.z;
  vBokeh = smoothstep(0.45, 0.06, near) * (0.35 + 0.65 * fract(h * 7.0));
  vAlpha = lift * smoothstep(0.03, 0.24, near) * (0.28 + 0.55 * fract(h * 9.0)) * exp(-d * 0.055) * (1.0 - smoothstep(0.75, 0.98, uCosmos));
  gl_Position = projectionMatrix * mv;
  float px = uPixel * (0.0042 + 0.0115 * h * h * h) / max(near, 0.02);
  vAlpha *= sat(px);
  gl_PointSize = clamp(px, 1.5, 42.0);
}
`
export const moteFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vBokeh;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float d = length(p);
  if (d > 1.0) discard;
  // Blend between crisp pinpoint starlight and soft circular macro camera bokeh disc.
  float pinpoint = exp(-d * d * 5.5) * smoothstep(1.0, 0.65, d);
  float disc = smoothstep(1.0, 0.72, d) * (0.58 + 0.42 * smoothstep(0.55, 0.86, d)) * 0.55;
  float shape = mix(pinpoint, disc, vBokeh);
  // Subtle lens chromatic fringe on larger bokeh circles.
  vec3 tint = vColor * mix(vec3(1.0), vec3(1.0 + p.x * 0.14, 1.0, 1.0 - p.x * 0.14), vBokeh * 0.7);
  gl_FragColor = finite(vec4(tint * shape * vAlpha, 0.0));
}
`

/** Subtle cosmic sparks deep inside the pupil. Dormant at rest, waking softly with sound. */
export const inkVertex = /* glsl */ `
${common}
${irisWaves}
uniform mat3 uGaze;
uniform float uPixel;
attribute vec4 aMote;
varying vec3 vColor;
varying float vAlpha;
varying float vBokeh;
void main() {
  float h = aMote.w;
  float d = 0.22 + aMote.y * 4.2;
  float a = aMote.x + uTime * 0.018 + uFlow * 0.10 / (0.5 + d);
  float r = (uPupil * 1.02 + 0.12 * d) * sqrt(fract(h * 17.0)) * (1.0 + uPunch * 0.30);
  vec3 p = vec3(cos(a) * r, sin(a) * r, IRIS_Z - d + uPunch * 0.25 * h);
  vec4 mv = viewMatrix * vec4(uGaze * p, 1.0);
  float tw = 0.5 + 0.5 * sin(uTime * (0.5 + h * 2.0) + h * 70.0);
  vColor = mix(uRealmTintB, uRealmTintA, step(0.45, fract(h * 11.0)));
  float wake = 0.02 + 0.36 * uLevel + 0.65 * uCharge + 1.45 * uPunch + 0.45 * uSnap;
  vBokeh = 0.0;
  vAlpha = tw * wake * exp(-d * 0.38) * smoothstep(0.02, 0.3, -mv.z) * (1.0 - uDissolve * 0.7);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixel * (0.0038 + 0.0095 * h * h) / max(-mv.z, 0.02), 1.5, 22.0);
}
`
