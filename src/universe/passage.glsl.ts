import { common, irisWaves, volume } from '../glsl/common.ts'

/** The inside of the pupil: a throat of dark fibres that opens into space. */
export const tunnelVertex = /* glsl */ `
${common}
uniform mat3 uGaze; // the throat turns with the eye it belongs to
varying vec3 vWorld;
varying float vDepth;
varying float vAngle;
void main() {
  float d = position.z; // distance behind the iris
  vAngle = position.x;
  float a = position.x * TAU;
  float r = uPupil * 1.18 + 0.12 * pow(d, 0.8) + 0.018 * d * d;
  r *= 1.0 + uLoud * 0.03 * sin(d * 5.0 - uTime * 12.0);
  vec3 p = vec3(cos(a) * r, sin(a) * r, IRIS_Z - 0.004 - d);
  vDepth = d;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(uGaze * p, 1.0);
}
`
export const tunnelFragment = /* glsl */ `
${common}
${irisWaves}
${volume}
uniform sampler2D uDetail, uIris;
varying vec3 vWorld;
varying float vDepth;
varying float vAngle;
void main() {
  float run = uTime * 0.03 + uFlow * 0.10;
  float depth = log(1.0 + vDepth * 1.6);
  vec4 a = texture2D(uDetail, vec2(vAngle * 2.0, depth * 0.34 - run * 0.4));
  vec4 b = texture2D(uDetail, vec2(vAngle * 5.0 + 0.3, depth * 0.7 - run));
  vec4 bShift = texture2D(uDetail, vec2(vAngle * 5.0 + 0.308, depth * 0.7 - run));
  vec4 m = noise3(vec3(vWorld.xy * 0.12, vWorld.z * 0.06 + run * 0.3));
  float fibre = smoothstep(0.35, 0.85, a.r * 0.6 + b.r * 0.55);
  float ridgeGrad = abs(bShift.r - b.r) * 14.0;
  float net = b.g * 0.8 + a.g * 0.5;
  // The wall is the iris itself, folded back and forth along the depth with parallax relief.
  float angle = vAngle * TAU + depth * 0.35 + (a.b - 0.5) * 0.12;
  float fold = abs(fract(depth * 0.42 - run * 0.10) * 2.0 - 1.0);
  float ref = mix(0.245, 0.90, vDepth < 0.35 ? mix(0.0, fold, vDepth / 0.35) : fold);
  vec3 body = texture2D(uIris, 0.5 + vec2(cos(angle), sin(angle)) * ref * 0.476).rgb;
  // Second deeper translucent layer for crystalline wall depth.
  vec3 deepBody = texture2D(uIris, 0.5 + vec2(cos(angle + 0.08), sin(angle + 0.08)) * mix(0.26, 0.88, fract(fold + 0.35)) * 0.476).rgb;
  body = mix(body, deepBody, 0.22 * uTunnel);
  body *= (0.35 + 1.12 * fibre) * (0.45 + 1.1 * m.r);
  vec3 gold = uGoldLight * net * net * (0.35 + 0.9 * uLevel + 1.65 * uLoud);
  float mouth = exp(-vDepth * 1.3);
  vec3 c = body * mix(1.0, 1.38, smoothstep(0.0, 2.0, vDepth)) * (0.45 + body) + gold * mix(0.30, 1.0, mouth);
  // Grazing crystalline sheen along carved fibre walls.
  c += mix(vec3(0.45, 0.88, 1.0), uGoldLight, m.g) * ridgeGrad * (0.14 + 0.42 * uTunnel) * (1.0 + uLevel * 0.8);
  // Streaks of light run ahead of the traveller.
  float streak = pow(texture2D(uDetail, vec2(vAngle * 3.0 + 0.7, depth * 0.10 - run * 2.4)).r, 6.5);
  c += mix(vec3(0.5, 0.95, 1.0), vec3(1.0, 0.7, 0.3), m.b) * streak * 3.4 * uTunnel;
  // Volumetric radial light shafts streaming forward from the cosmos into the throat.
  float shaftPattern = pow(0.5 + 0.5 * sin(vAngle * TAU * 9.0 + m.r * 5.0 - uTime * 0.18), 4.0)
                     * (0.55 + 0.45 * sin(vAngle * TAU * 23.0 - depth * 1.6 + uTime * 0.3));
  float shaftReach = smoothstep(0.45, 4.2, vDepth) * exp(-vDepth * 0.14);
  vec3 shaftCol = mix(vec3(0.22, 0.78, 1.0), vec3(1.0, 0.66, 0.28), smoothstep(0.35, 0.72, m.g));
  c += shaftCol * shaftPattern * shaftReach * uTunnel * uTunnel * (0.95 + uLevel * 0.9 + uLoud * 1.2 + uSnap * 0.8);
  vec4 w = irisWaves(REST_PUPIL + vDepth * 0.35);
  c += w.rgb * (0.2 + net) * 0.75;
  // At rest only the first fibres catch light. Below them it is black.
  float rest = exp(-vDepth * 3.6) * 0.20 * (0.15 + fibre);
  float light = mix(rest, (0.30 + 0.70 * smoothstep(0.35, 0.75, m.r + 0.12)) * exp(-vDepth * 0.125), uTunnel * uTunnel);
  c *= light;
  c += uGoldLight * uSnap * 0.25 * exp(-vDepth * 4.0) * (0.3 + net) + uGoldLight * uPunch * 0.08 * exp(-vDepth * 2.5);
  // The far end thins out until the walls are space itself.
  float wall = 1.0 - smoothstep(2.0, 12.5, vDepth + (m.r - 0.45) * 7.0);
  gl_FragColor = finite(vec4(c, wall));
}
`

/** The iris as particles. Each one takes its colour from where it lay. */
export const moteVertex = /* glsl */ `
${common}
${irisWaves}
uniform sampler2D uIris;
uniform float uPixel;
attribute vec4 aMote; // angle, radius, delay, random
varying vec3 vColor;
varying float vAlpha;
void main() {
  float h = aMote.w;
  float t = sat((uDissolve * 1.45 - aMote.z * 0.62) / 0.75);
  float r0 = mix(uPupil, 0.98, aMote.y);
  float lift = smoothstep(0.0, 0.45, t);
  float pull = smoothstep(0.35, 1.0, t);
  float a = aMote.x + lift * 0.35 + pull * (1.4 + h) + uTime * 0.03 * lift;
  vec3 n = hash33(vec3(aMote.x, aMote.y, h) * 41.0) - 0.5;
  float z = IRIS_Z + lift * (0.10 + 0.55 * h * h) * (1.0 - pull);
  // Then the pupil draws them in, and they become the first stars.
  float d = pull * (0.3 + 16.0 * h * h);
  z -= d;
  float throat = uPupil * 0.92 + 0.10 * pow(d, 0.8) + 0.018 * d * d;
  float r = mix(r0 * (1.0 + 0.12 * lift), throat * (0.55 + 0.45 * fract(h * 13.0)), pull);
  vec3 p = vec3(cos(a) * r, sin(a) * r, z) + n * 0.16 * lift;
  p += n * uLevel * 0.05 * lift;
  vec4 w = irisWaves(r0);
  p.xy += normalize(p.xy + 1e-4) * w.w * lift * 1.6;
  vec2 dir = vec2(cos(aMote.x), sin(aMote.x));
  vColor = texture2D(uIris, 0.5 + dir * mix(REST_PUPIL, 1.0, aMote.y) * 0.476).rgb;
  vColor = vColor * 2.4 + mix(uGoldLight, vec3(0.2, 0.8, 1.0), step(0.5, fract(h * 5.0))) * 0.20;
  vColor *= 1.0 + uLevel * 0.8 + uLoud * 1.5 + uSnap * 1.5;
  vColor += w.rgb * 0.8;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float near = -mv.z;
  vAlpha = lift * smoothstep(0.03, 0.25, near) * (0.35 + 0.65 * fract(h * 9.0)) * exp(-d * 0.045);
  gl_Position = projectionMatrix * mv;
  float px = uPixel * (0.0035 + 0.0085 * h * h * h) / near;
  vAlpha *= sat(px);
  gl_PointSize = clamp(px, 1.0, 46.0);
}
`
export const moteFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float s = exp(-d * d * 5.0) * smoothstep(1.0, 0.7, d);
  gl_FragColor = finite(vec4(vColor * s * vAlpha, 0.0));
}
`

/** A few points of light far down the pupil. They wake with sound. */
export const inkVertex = /* glsl */ `
${common}
${irisWaves}
uniform mat3 uGaze;
uniform float uPixel;
attribute vec4 aMote;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float h = aMote.w;
  float d = 0.15 + aMote.y * 4.0;
  float a = aMote.x + uTime * 0.02 + uFlow * 0.12 / (0.5 + d);
  float r = (uPupil * 1.05 + 0.10 * d) * sqrt(fract(h * 17.0)) * (1.0 + uPunch * 0.35);
  vec3 p = vec3(cos(a) * r, sin(a) * r, IRIS_Z - d + uPunch * 0.3 * h);
  vec4 mv = viewMatrix * vec4(uGaze * p, 1.0);
  float tw = 0.5 + 0.5 * sin(uTime * (0.5 + h * 2.0) + h * 70.0);
  vColor = mix(vec3(0.30, 0.75, 1.0), mix(vec3(1.0, 0.65, 0.3), vec3(0.85, 0.4, 1.0), step(0.75, fract(h * 3.0))), step(0.5, fract(h * 11.0)));
  float wake = 0.05 + 0.40 * uLevel + 0.7 * uCharge + 1.6 * uPunch + 0.5 * uSnap;
  vAlpha = tw * wake * exp(-d * 0.35) * smoothstep(0.02, 0.3, -mv.z) * (1.0 - uDissolve * 0.6);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixel * (0.004 + 0.010 * h * h) / -mv.z, 1.5, 24.0);
}
`
