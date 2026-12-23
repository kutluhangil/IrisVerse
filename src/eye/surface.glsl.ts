import { common, irisWaves, lids, pbr, studio, volume } from '../glsl/common.ts'

export const ballVertex = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const scleraFragment = /* glsl */ `
${common}
${lids}
${pbr}
${volume}
uniform sampler2D uSclera, uScleraData;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;

vec2 scleraUv(vec3 p) {
  float phi = acos(clamp(p.z, -1.0, 1.0));
  vec2 dir = p.xy / max(length(p.xy), 1e-4);
  return 0.5 + dir * phi / 3.14159265;
}

void main() {
  vec3 p = normalize(vLocal);
  float phi = acos(clamp(p.z, -1.0, 1.0));
  vec2 dir = p.xy / max(length(p.xy), 1e-4);
  vec2 uv = clamp(0.5 + dir * phi / 2.05, 0.002, 0.998);
  vec3 nGeom = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);

  // Tangent frame on the eyeball for episcleral depth parallax & vessel micro-bump.
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), nGeom) + vec3(1e-4, 0.0, 0.0));
  vec3 B = normalize(cross(nGeom, T));
  // View-dependent parallax offset: deeper sclera & episcleral veins shift subtly behind clear conjunctiva!
  vec2 para = vec2(dot(v, T), dot(v, B)) * 0.0068;
  vec2 deepUv = clamp(uv - para, 0.002, 0.998);

  // Sample deep fibrous sclera albedo & deep episcleral veins at parallax-shifted depth.
  vec3 base = texture2D(uSclera, deepUv).rgb;
  vec3 datDeep = texture2D(uScleraData, deepUv).rgb;
  // Sample crisp superficial conjunctival capillaries & tissue micro-relief at the surface.
  vec3 datSup = texture2D(uScleraData, uv).rgb;
  float supVein = datSup.r;
  float deepVein = datDeep.g;
  float tissue = datSup.b;

  // Compute crisp micro-bump normal from raised superficial capillaries + collagen grain.
  float e = 0.00095;
  vec3 dL = texture2D(uScleraData, uv - vec2(e, 0.0)).rgb;
  vec3 dR = texture2D(uScleraData, uv + vec2(e, 0.0)).rgb;
  vec3 dD = texture2D(uScleraData, uv - vec2(0.0, e)).rgb;
  vec3 dU = texture2D(uScleraData, uv + vec2(0.0, e)).rgb;
  float hL = dL.r * 0.82 + dL.b * 0.18;
  float hR = dR.r * 0.82 + dR.b * 0.18;
  float hD = dD.r * 0.82 + dD.b * 0.18;
  float hU = dU.r * 0.82 + dU.b * 0.18;
  vec3 n = normalize(nGeom + T * (hL - hR) * 0.65 + B * (hD - hU) * 0.65);

  // Infinite-resolution Type-I collagen micro-weave so extreme macro zoom never looks airbrushed.
  float microCol = microFbm(p * 48.0);
  vec3 c = base * uScleraTint * (0.955 + (tissue - 0.5) * 0.065 + (microCol - 0.5) * 0.058);

  // Composite multi-depth biological blood vessels:
  // 1) Deep episcleral veins (soft dusty rose-mauve veiled beneath translucent Tenon's capsule).
  vec3 deepCol = vec3(0.74, 0.36, 0.42);
  c = mix(c, c * mix(vec3(1.0), deepCol, 0.88), sat(deepVein * 0.52));
  // 2) Crisp superficial conjunctival arterioles & capillaries (oxygenated ruby-crimson).
  vec3 supCol = mix(vec3(0.78, 0.22, 0.24), vec3(0.56, 0.08, 0.10), smoothstep(0.18, 0.82, supVein));
  c = mix(c, supCol, sat(supVein * 0.78));

  // Pre-integrated hemoglobin subsurface scattering: red wraps deeper than blue while preserving clean ivory white.
  vec3 key = normalize(vec3(0.58, 0.46, 0.67)), fill = normalize(vec3(-0.74, -0.22, 0.62));
  float k = dot(n, key);
  vec3 wrap = vec3(0.84, 0.58, 0.48);
  vec3 lit = max((k + wrap) / (1.0 + wrap), 0.0) * vec3(1.00, 0.99, 0.98);
  lit += max((dot(n, fill) + wrap) / (1.0 + wrap), 0.0) * vec3(0.42, 0.36, 0.35);
  // Subtle warm hemoglobin blush only at the shadow terminator.
  float sssBand = smoothstep(-0.42, 0.10, k) * (1.0 - smoothstep(0.10, 0.68, k));
  lit += vec3(0.10, 0.024, 0.020) * sssBand;

  float shade = lidShade(vWorld);
  // Light scattering through thin eyelid skin tints contact shadows warm rose-amber.
  lit *= mix(vec3(shade * 0.85 + 0.15, shade * 0.93 + 0.04, shade * 0.91 + 0.04), vec3(shade), smoothstep(0.16, 0.86, shade));
  c = pow(c, vec3(1.02)) * lit * 0.95;

  // Moist vascularized plica semilunaris / medial caruncle transition right in the inner corner (left) & outer corner.
  vec2 planeQ = toPlane(vWorld);
  float corner = smoothstep(1.24, 1.62, length(planeQ));
  float nasal = smoothstep(-1.14, -1.52, planeQ.x) * smoothstep(0.56, 0.04, abs(planeQ.y + 0.06));
  c = mix(c, c * vec3(0.92, 0.46, 0.45) + vec3(0.05, 0.01, 0.01) * shade, nasal * 0.52);
  c *= mix(vec3(1.0), vec3(0.64, 0.30, 0.26), corner * 0.62);

  // Wet conjunctival capillary specular sheen catching both key and nasal fill lights on raised vessel edges.
  vec3 vesselSpec = ggxSpecular(n, v, key, mix(0.24, 0.09, supVein), vec3(0.032)) * vec3(1.0, 0.97, 0.95) * shade;
  vesselSpec += ggxSpecular(n, v, fill, mix(0.26, 0.11, supVein), vec3(0.030)) * vec3(0.92, 0.96, 1.0) * shade * 0.72;
  c += vesselSpec * (0.34 + supVein * 1.15);

  // Subconjunctival warm glow when sound energises the iris.
  float near = exp(-(phi - 0.52) * 5.5);
  c += uGoldLight * near * (uSnap * 0.34 + uLoud * 0.10 + uPunch * 0.22) * shade;

  // Anatomical watch-crystal corneal-scleral limbus bevel with subtle radial Palisades of Vogt.
  float ang = atan(dir.y, dir.x);
  float palisades = (sin(ang * 92.0 + noise3(vec3(dir * 6.0, 0.3)).r * 4.0) * 0.5 + 0.5) * exp(-pow((phi - 0.545) / 0.028, 2.0));
  float limbalNoise = (noise3(vec3(dir * 1.4, 0.2)).r - 0.5) * 0.020;
  float ring = smoothstep(0.495, 0.575, phi + limbalNoise);
  c *= mix(vec3(0.64, 0.74, 0.82), vec3(1.0), smoothstep(0.525, 0.655, phi));
  c *= 1.0 - palisades * 0.075;
  c = mix(vec3(0.024, 0.038, 0.050) * shade, c, ring);
  gl_FragColor = finite(vec4(c, 1.0));
}
`

/** The wet tear film, raised-vessel micro-glint & curved tear meniscus: one seamless optical surface over cornea and sclera. */
export const filmFragment = /* glsl */ `
${common}
${lids}
${irisWaves}
${studio}
${volume}
uniform sampler2D uScleraData;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormalW);
  float r = length(vLocal.xy);
  float white = smoothstep(0.95, 1.10, r);

  // Sample raised superficial blood vessels & conjunctival tissue grain to ripple the wet tear film organically.
  vec3 pLocal = normalize(vLocal);
  float phi = acos(clamp(pLocal.z, -1.0, 1.0));
  vec2 dir = pLocal.xy / max(length(pLocal.xy), 1e-4);
  vec2 sUv = clamp(0.5 + dir * phi / 2.05, 0.002, 0.998);
  float e = 0.00095;
  vec3 dL = texture2D(uScleraData, sUv - vec2(e, 0.0)).rgb;
  vec3 dR = texture2D(uScleraData, sUv + vec2(e, 0.0)).rgb;
  vec3 dD = texture2D(uScleraData, sUv - vec2(0.0, e)).rgb;
  vec3 dU = texture2D(uScleraData, sUv + vec2(0.0, e)).rgb;
  float vGradX = (dL.r - dR.r) * 0.78 + (dL.b - dR.b) * 0.22;
  float vGradY = (dD.r - dU.r) * 0.78 + (dD.b - dU.b) * 0.22;
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 0.0));
  vec3 B = normalize(cross(n, T));

  // Conjunctiva has gentle moist organic micro-relief + raised vessel ridges; cornea stays optically glass-smooth.
  vec3 wob = noise3(vLocal * 0.75 + vec3(0.0, uTime * 0.003, 0.0)).rgb - 0.48;
  vec3 fine = noise3(vLocal * 3.8).rgb - 0.48;
  n = normalize(
    n
    + wob * mix(0.005, 0.085, white)
    + fine * mix(0.0, 0.062, white)
    + (T * vGradX + B * vGradY) * 0.72 * white
  );
  vec4 w = irisWaves(r);
  n = normalize(n + vec3(vLocal.xy / max(r, 1e-3), 0.0) * w.w * 2.0 * (1.0 - white));

  vec2 q = toPlane(vWorld);
  vec2 eLid = lidEdges(q.x);
  // Crisp realistic curved tear-film meniscus hugging lower lid, upper lid, and pooling in the inner lacrimal lake!
  float distLow = q.y - eLid.y;
  float distUp = eLid.x - q.y;
  float pool = exp(-pow((distLow - 0.017) / 0.026, 2.0)) * smoothstep(-1.62, -1.10, q.x) * smoothstep(1.75, 1.15, q.x);
  float poolUp = exp(-pow((distUp - 0.013) / 0.019, 2.0)) * 0.58;
  float cornerPool = exp(-dot((q - vec2(-1.38, -0.14)) / vec2(0.20, 0.14), (q - vec2(-1.38, -0.14)) / vec2(0.20, 0.14))) * 0.90;
  n = normalize(n + vec3(-0.32 * cornerPool, 0.72 * pool - 0.40 * poolUp, 0.24 * (pool + poolUp + cornerPool)));

  // Real corneal/tear-film Fresnel (F0 ~= 0.026 for IOR 1.376).
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = 0.026 + 0.974 * pow(1.0 - ndv, 5.0);
  vec3 env = studio(reflect(-v, n));
  float open = smoothstep(0.0, 0.10, distUp) * smoothstep(-0.024, 0.014, distLow);
  // Upper lashes softly shadow the top of the reflection.
  float lash = 1.0 - 0.56 * (1.0 - smoothstep(0.06, 0.35, distUp));
  vec3 c = env * fres * mix(2.75, 2.35, white) * open * lash;

  // Dual-lobe wet catchlights: crisp studio specular on cornea/vessels + bright liquid tear meniscus on BOTH corners!
  vec3 keyDir = normalize(vec3(0.58, 0.46, 0.67));
  vec3 fillDir = normalize(vec3(-0.62, 0.42, 0.66));
  vec3 rVec = reflect(-v, n);
  float glintCornea = pow(max(dot(rVec, keyDir), 0.0), 320.0) * (1.0 - white * 0.35);
  float glintWetSclera = (pow(max(dot(rVec, keyDir), 0.0), 92.0) * 0.32 + pow(max(dot(rVec, fillDir), 0.0), 54.0) * 0.28) * white;
  float glintMeniscus = (pow(max(dot(rVec, normalize(vec3(0.32, 0.68, 0.66))), 0.0), 64.0) + pow(max(dot(rVec, normalize(vec3(-0.42, 0.64, 0.64))), 0.0), 52.0) * 0.85) * (pool + cornerPool * 0.90);
  float glintUpper = pow(max(dot(rVec, normalize(vec3(0.25, -0.58, 0.76))), 0.0), 64.0) * poolUp;
  c += vec3(1.0, 0.97, 0.94) * (glintCornea * 1.15 + glintWetSclera + glintMeniscus * 0.72 + glintUpper * 0.34) * open * lash;
  // Soft warm-neutral tear liquid sheen in the meniscus & inner corner lake.
  c += vec3(0.96, 0.88, 0.85) * (pool + cornerPool * 0.85) * open * 0.045;
  c += uGoldLight * uSnap * 0.04 * open;
  float near = smoothstep(0.02, 0.5, length(cameraPosition - vWorld));
  float fade = near * smoothstep(0.0, 0.35, uLens);
  gl_FragColor = finite(vec4(c * fade, sat(fres * 0.80 + (pool + cornerPool * 0.6) * 0.16) * open * fade));
}
`

/** Places points on the closed skin around the eye. Shared with the lashes. */
export const lidGeometry = /* glsl */ `
uniform mat3 uGaze;
/**
 * Ray from the portrait camera through q, lifted onto the lid surface. The skin
 * rests on the eye as it stands now: when the eye turns, the bulge of the
 * cornea travels below the lid and lifts it somewhere else.
 */
vec3 onLid(vec2 q, float thick, float floorZ) {
  vec3 o = uRest, d = normalize(vec3(q, IRIS_Z) - uRest);
  float R = EYE_R + thick;
  float b = dot(o, d), k = b * b - dot(o, o) + R * R;
  float zBall = k > 0.0 ? (o + d * (-b - sqrt(k))).z : -1.0;
  vec3 axis = uGaze[2];
  vec3 oc = o - axis * CORNEA_Z;
  float Rc = CORNEA_R + thick;
  float bc = dot(oc, d), kc = bc * bc - dot(oc, oc) + Rc * Rc;
  float zCornea = kc > 0.0 ? (o + d * (-bc - sqrt(kc))).z : -1.0;
  // Skin drapes over the bulge of the cornea without showing its rim.
  float z = mix(zBall, max(zBall, zCornea), 1.0 - smoothstep(0.72, 1.30, length(q - axis.xy * IRIS_Z)));
  float s = 0.18, h = sat(0.5 + 0.5 * (z - floorZ) / s);
  z = mix(floorZ, z, h) + s * h * (1.0 - h);
  return o + d * ((z - o.z) / d.z);
}
`

export const lidVertex = /* glsl */ `
${common}
${lids}
${lidGeometry}
attribute vec3 aLid; // plane y at rest, v (0 at the margin), side
varying vec2 vPlane;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vV;
varying float vSide;
vec3 place(vec2 q0, float v, float side) {
  vec2 rest = texture2D(uMargins, vec2((q0.x + 3.0) / 6.0, 0.5)).rg;
  vec2 now = lidEdges(q0.x);
  float moved = side > 0.0 ? now.x - rest.x : now.y - rest.y;
  float rest1 = 1.0 - sat(v) * sat(v);
  float hold = rest1 * rest1 * rest1;
  vec2 q = q0 + vec2(0.0, moved * hold);
  vPlane = q;
  float thick = 0.045 + 0.13 * smoothstep(0.0, 0.35, v) + 0.02 * sin(sat(v * 6.0) * 3.14159);
  // Beyond the corners the lids are one skin, so there they lie equally deep.
  float apart = smoothstep(0.0, 0.32, rest.x - rest.y);
  // Closed, the upper lid lies over the lower one.
  thick += 0.030 * uBlink * apart * step(0.0, side) * (1.0 - smoothstep(0.0, 0.3, v));
  vec3 p = onLid(q, thick, 1.12 + 0.10 * side * mix(apart, 1.0, smoothstep(0.0, 0.5, v)) + 0.25 * smoothstep(0.1, 0.9, v));
  // The rim turns inwards and rests on the eye.
  p.z -= max(-v, 0.0) * 0.16 * apart;
  // Skin takes the shock a moment after the eye.
  p.z += uPunch * 0.012 * sin(v * 14.0 - uTime * 26.0) * exp(-v * 2.0) * step(0.0, v);
  return p;
}
void main() {
  vec2 q = vec2(position.x, aLid.x);
  vec3 p = place(q, aLid.y, aLid.z);
  float e = 0.02;
  vec3 px = place(q + vec2(e, 0.0), aLid.y, aLid.z);
  vec3 py = place(q + vec2(0.0, e * aLid.z), aLid.y + e, aLid.z);
  place(q, aLid.y, aLid.z);
  vec3 n = normalize(cross(px - p, py - p)) * aLid.z;
  vNormalW = n.z < 0.0 ? -n : n;
  vWorld = p;
  vV = aLid.y;
  vSide = aLid.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

export const lidFragment = /* glsl */ `
${common}
${lids}
${volume}
uniform sampler2D uSkin, uLidSkin, uLidTone, uCorner;
uniform mat3 uGaze;
varying vec2 vPlane;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vV;
varying float vSide;
const vec3 GREY = vec3(0.3, 0.55, 0.15);
vec2 photo(vec2 q) { return vec2((q.x * PHOTO_PX + PHOTO_X) / PHOTO_W, 1.0 - (PHOTO_Y - q.y * PHOTO_PX) / PHOTO_H); }
/** The crease of the upper lid, traced in the photograph and continued above it. */
float creaseLine(float x) { float d = x - 0.1; return 1.30 - (d < 0.0 ? 0.2426 : 0.139) * d * d; }
/** Natural matte-to-satin photographed human skin with subtle pore normal & SSS (zero glitter). */
vec3 photographed(vec2 uv, vec3 ng, vec3 v) {
  vec3 c = texture2D(uSkin, uv).rgb;
  float l = dot(c, GREY);
  vec2 e = vec2(0.0010, 0.0016);
  float gx = dot(texture2D(uSkin, uv + vec2(e.x, 0.0)).rgb - texture2D(uSkin, uv - vec2(e.x, 0.0)).rgb, GREY);
  float gy = dot(texture2D(uSkin, uv + vec2(0.0, e.y)).rgb - texture2D(uSkin, uv - vec2(0.0, e.y)).rgb, GREY);
  vec3 micro = noise3(vWorld * vec3(3.4, 3.4, 1.8)).rga - 0.5;
  vec3 n = normalize(ng + vec3(-gx, -gy, 0.0) * 1.45 + micro * 0.16);
  vec3 key = normalize(vec3(0.55, 0.62, 0.56)), rim = normalize(vec3(-0.85, 0.12, 0.42));
  float ndl = dot(n, key);
  // Subtle warm subsurface hemoglobin wrap on skin curves.
  float sss = smoothstep(-0.25, 0.25, ndl) * (1.0 - smoothstep(0.25, 0.85, ndl));
  vec3 color = c * (0.98 + 0.16 * max(ndl, 0.0)) + c * vec3(0.18, 0.032, 0.022) * sss;
  // Dual-lobe natural skin specular: soft broad satin lobe + gentle pore sebum sheen (no sparkle).
  float oil = smoothstep(0.14, 0.68, l);
  float ndh = max(dot(n, normalize(key + v)), 0.0);
  color += vec3(1.0, 0.90, 0.82) * (pow(ndh, 14.0) * 0.055 + pow(ndh, 58.0) * 0.13) * oil;
  color += vec3(1.0, 0.68, 0.48) * pow(max(dot(n, normalize(rim + v)), 0.0), 26.0) * oil * 0.14;
  return color;
}

/**
 * Unfolded upper-eyelid skin with pre-integrated SSS, natural pores, palpebral crease depth
 * and dual-lobe satin skin specular (eliminates flat sandpaper look when blinking).
 */
vec3 unfolded(vec2 s, float soft, vec3 tone, vec3 ng, vec3 v) {
  vec2 uv = s * 0.52;
  float e = 0.0010;
  float blur = soft * 3.0;
  vec4 t = texture2D(uLidSkin, uv, blur);
  vec2 tx = texture2D(uLidSkin, uv + vec2(e, 0.0), blur).rg, ty = texture2D(uLidSkin, uv + vec2(0.0, e), blur).rg;
  float loose = 0.72;
  vec2 slope = vec2(tx.r - t.r, ty.r - t.r) * 0.95 - vec2(tx.g - t.g, ty.g - t.g) * 1.45 * loose;
  vec3 n = normalize(ng - vec3(slope, 0.0));
  vec3 g = normalize(n + vec3(fract(t.a * 7.0) - 0.5, fract(t.a * 13.0) - 0.5, 0.0) * 0.36);
  vec3 key = normalize(vec3(-0.38, 0.68, 0.62)), rim = normalize(vec3(-0.90, 0.12, 0.40)), cool = normalize(vec3(0.84, 0.24, 0.48));

  vec3 skin = tone * mix(0.90, 1.07, smoothstep(0.25, 0.75, t.b));
  // Subtle translucent sub-dermal capillary blush on thin eyelid skin.
  float vein = smoothstep(0.88, 0.98, noise3(vec3(s.x * 0.44 + s.y * 0.1, s.y * 0.38, 0.63)).b);
  skin = mix(skin, skin * vec3(0.86, 0.74, 0.88), vein * 0.14);
  float cavity = mix(0.85, 1.0, smoothstep(0.10, 0.70, t.r)) * (1.0 - 0.14 * smoothstep(0.18, 1.0, t.g) * loose);

  float d = dot(n, key), wrap = sat((d + 0.38) / 1.38);
  vec3 c = skin * (vec3(1.0, 0.91, 0.82) * wrap * wrap * 1.42 + vec3(1.0, 0.56, 0.34) * sat(dot(n, rim)) * 0.52 + vec3(0.76, 0.56, 0.68) * sat(dot(n, cool)) * 0.26);
  // Pre-integrated hemoglobin subsurface scatter across the curved lid bulge.
  float sss = smoothstep(-0.28, 0.28, d) * (1.0 - smoothstep(0.28, 0.88, d));
  c += skin * vec3(0.52, 0.095, 0.055) * sss * 0.85;
  c *= cavity;
  // Soft natural dual-lobe satin skin sheen (calm, photographic, non-sparkly).
  float ndh = sat(dot(n, normalize(key + v)));
  float gdh = sat(dot(g, normalize(key + v)));
  float satin = pow(ndh, 12.0) * 0.14 + pow(gdh, 44.0) * 0.48 * smoothstep(0.32, 0.80, t.r);
  float side = pow(sat(dot(g, normalize(rim + v))), 32.0) * 0.38;
  c += (vec3(1.0, 0.88, 0.78) * satin + vec3(1.0, 0.64, 0.44) * side) * (1.0 - smoothstep(0.0, 0.55, soft));
  return c;
}
/** Colour of the skin in the photograph where lashes cover it. */
vec3 toneAt(vec2 q, float lod) { return textureLod(uLidTone, clamp(photo(q), 0.006, 0.985), lod).rgb; }
/** 1 on a painted lash. raw: the photograph, tone: the skin behind. */
float strand(vec3 raw, vec3 tone) {
  float l = dot(raw, GREY);
  return smoothstep(0.62, 0.30, l / max(dot(tone, GREY), 1e-3)) * smoothstep(0.16, 0.08, l);
}
/** Lit colour of the inner corner, without lashes and without their shadow. */
vec3 cornerTone(vec2 q) { return vec3(0.68, 0.79, 0.94) * texture2D(uCorner, clamp(vec2((q.x * PHOTO_PX + PHOTO_X) / 800.0, 1.0 - (PHOTO_Y - q.y * PHOTO_PX) / 780.0), 0.004, 0.996)).rgb; }
/** The side of the nose, out of focus in the photograph. */
vec3 beside(vec2 q) { return cornerTone(q) * (1.18 + 0.12 * texture2D(uLidSkin, q * 0.23).b); }
float outOfFocus(float x) { return smoothstep(-1.42, -1.90, x); }
/** The same sheet where it is held: beside the inner corner. */
vec3 cornerSkin(vec2 q, vec3 ng, vec3 v) { return unfolded(q, outOfFocus(q.x), cornerTone(q), ng, v); }
/** The eyeball bulges into the closed lid: lit from the upper left, darker at the sides. */
float bulge(vec2 q) { vec2 off = q - vec2(-0.25, 0.10); return 0.24 + 0.98 * exp(-dot(off, off * vec2(0.42, 0.62))); }
/** The short fold in which the closed lids run out towards the nose. */
float canthus(vec2 q, float line) {
  float d = (q.y - line) / (0.034 + 0.07 * sat(-1.5 - q.x));
  return 1.0 - 0.80 * exp(-d * d) * smoothstep(-2.02, -1.66, q.x) * smoothstep(-1.36, -1.54, q.x);
}
/** The photograph with its upper lashes taken off. */
vec3 bare(vec2 q, vec3 ng, vec3 v) {
  vec2 uv = photo(q);
  vec3 tone = toneAt(q, 0.0);
  float lash = 0.0;
  // A strand is soft at its sides, so look a little around it.
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0.0) : vec2(i < 3 ? 0.0022 : 0.0, i < 3 ? 0.0 : 0.0036) * (i % 2 == 0 ? 1.0 : -1.0);
    lash = max(lash, strand(texture2D(uSkin, uv + o).rgb, tone));
  }
  vec4 t = texture2D(uLidSkin, q * 0.5);
  vec3 filled = tone * (0.66 + 0.50 * t.r) * (1.0 - 0.12 * t.g);
  return mix(photographed(uv, ng, v), filled, lash);
}
void main() {
  // The rim ends where it meets the eye, on the white and on the cornea alike.
  if (vV < 0.0 && min(length(vWorld) - EYE_R, length(vWorld - uGaze[2] * CORNEA_Z) - CORNEA_R) < 0.0 && uLens > 0.5) discard;
  vec3 ng = normalize(vNormalW), v = normalize(cameraPosition - vWorld);
  float x = vPlane.x, y = vPlane.y;

  vec2 rest = texture2D(uMargins, vec2((x + 3.0) / 6.0, 0.5)).rg, now = lidEdges(x);
  float opening = smoothstep(0.0, 0.12, rest.x - rest.y);
  vec3 color;
  if (vSide < 0.0) {
    // The lower lid only moves by a hair, so it stays the photograph.
    float moved = (now.y - rest.y) * exp(-max(now.y - y, 0.0) * 2.5);
    color = photographed(photo(vec2(x, y - moved)), ng, v);
    // Lashes and the lid above keep the light away as they arrive.
    color *= 1.0 - 0.80 * smoothstep(0.35, 1.0, uBlink) * opening * exp(-max(now.y - y, 0.0) * 3.6);
    // Where the lids touch there is no light at all.
    color *= 1.0 - 0.92 * smoothstep(0.80, 1.0, uBlink) * opening * smoothstep(0.115, 0.05, now.y - y);
    // Beside the corner the two lids are one skin, so what changes above the
    // line between them runs on below it.
    float along = smoothstep(0.05, 0.36, uBlink) * smoothstep(-1.40, -1.62, x) * smoothstep(-0.70, -0.22, y);
    if (along > 0.0) color = mix(color, cornerSkin(vPlane, ng, v) * bulge(vPlane) * canthus(vPlane, now.x), along);
    if (vV < 0.0) {
      // Lower moist pink waterline (meibomian rim) blending seamlessly into the skin without a dark hairline.
      float under = sat(-vV);
      vec3 wetRim = mix(vec3(0.46, 0.27, 0.25), vec3(0.24, 0.14, 0.13), smoothstep(0.0, 0.90, under));
      wetRim += vec3(0.32, 0.28, 0.27) * pow(max(dot(ng, normalize(vec3(0.45, 0.62, 0.64) + v)), 0.0), 42.0) * (1.0 - under * 0.7);
      color = mix(color, mix(color * 0.92, wetRim, 0.36), opening);
    }
    // Moist lacrimal caruncle wetness & vascular warmth in the medial canthus (inner corner).
    float caruncleMask = exp(-dot((vPlane - vec2(-1.46, -0.19)) / vec2(0.18, 0.11), (vPlane - vec2(-1.46, -0.19)) / vec2(0.18, 0.11))) * (1.0 - uBlink);
    if (caruncleMask > 0.01) {
      float carGloss = pow(max(dot(ng, normalize(vec3(0.55, 0.62, 0.56) + v)), 0.0), 64.0);
      color = mix(color, color * vec3(1.12, 0.82, 0.82) + vec3(0.52, 0.42, 0.42) * carGloss, caruncleMask * 0.48);
    }
  } else {
    float moved = now.x - rest.x, up = y - now.x;
    // Around the eye nothing moves. Below the crease the skin slides down as a
    // sheet, and what comes out from under the crease continues it.
    float isLid = smoothstep(-0.02, 0.02, creaseLine(x) - y);
    // While the eye only looks around, the skin gives way by a hair and is at rest
    // again before the photograph ends.
    float rigid = mix(1.0 - smoothstep(rest.x, 0.90, y), 1.0, smoothstep(0.0, 0.05, uBlink));
    vec2 on = vec2(x, y - moved * isLid * rigid);
    color = photographed(photo(on), ng, v);
    float going = smoothstep(0.0, 0.05, uBlink);
    if (going > 0.0) {
      color = mix(color, bare(on, ng, v), going);
      // As the lid comes down its skin takes over everywhere below the crease,
      // from one corner to the other. Towards the nose it takes on the colour and
      // the light of what lies beside it, so it has no edge of its own.
      float leaving = smoothstep(0.05, 0.36, uBlink);
      float nose = smoothstep(-0.86, -1.62, x);
      float fresh = max(smoothstep(0.86, 0.97, photo(on).y), leaving) * isLid;
      if (fresh > 0.0) {
        vec3 tone = (toneAt(vec2(x * 0.80 - 0.42, 0.84), 5.0) + toneAt(vec2(x * 0.80, 0.84), 5.0) + toneAt(vec2(x * 0.80 + 0.42, 0.84), 5.0)) * 0.36;
        // One sheet from the outer corner to the nose. In the middle it travels with
        // the margin, and it is held at the inner corner, where the lids are tied
        // to the bone, so it gives way little by little in between.
        vec2 sheet = vec2(x, y - now.x * (1.0 - nose));
        color = mix(color, unfolded(sheet, outOfFocus(x), mix(tone, cornerTone(vPlane), nose), ng, v), fresh);
      }
      // Tips of the painted lashes reach over the crease onto the nose.
      color = mix(color, beside(vPlane), leaving * (1.0 - isLid) * smoothstep(-1.20, -1.60, x) * smoothstep(1.00, 0.62, y));
      // The painted lashes fold down onto the edge of the lid, and are gone
      // before the modelled ones point towards the viewer.
      float upright = 1.0 - smoothstep(0.0, 0.42, uBlink);
      if (upright > 0.04) {
        vec2 q = vec2(x, rest.x + up / upright);
        float k = strand(texture2D(uSkin, photo(q)).rgb, toneAt(q, 0.0)) * smoothstep(0.99, 0.84, photo(q).y) * smoothstep(0.04, 0.30, upright) * smoothstep(-1.80, -1.50, x);
        color = mix(color, vec3(0.010, 0.005, 0.004), k * 0.92 * going);
      }
      // Soft palpebral crease depth across the closed upper eyelid.
      float creaseD = abs(y - (creaseLine(x) - 0.14 * uBlink));
      color *= 1.0 - 0.18 * exp(-pow(creaseD / 0.12, 2.0)) * smoothstep(0.1, 0.7, uBlink) * isLid;
      // Thin eyelid edge hemoglobin translucency right above the closed lash line.
      color += vec3(0.065, 0.014, 0.010) * exp(-max(up, 0.0) * 5.0) * smoothstep(0.15, 0.85, uBlink) * isLid;
      color *= mix(1.0, bulge(vPlane), smoothstep(0.0, 0.8, uBlink) * isLid);
      color *= mix(1.0, canthus(vPlane, now.x), leaving);
      // Rounded towards the lashes, which shade their own roots.
      color *= mix(1.0, mix(0.26, 1.0, smoothstep(-0.01, 0.22, up)), leaving * smoothstep(-1.60, -1.22, x));
    }
    if (vV < 0.0) {
      // The rim of the lid turns under: moist and pink outside, lost in its own
      // shadow where it touches the eye.
      float under = sat(-vV);
      vec3 rim = mix(vec3(0.060, 0.018, 0.012), vec3(0.003, 0.001, 0.001), smoothstep(0.0, 0.85, under));
      rim += vec3(0.10, 0.06, 0.05) * pow(max(dot(ng, normalize(vec3(0.3, -0.5, 0.8))), 0.0), 24.0) * (1.0 - under);
      color = mix(color, rim, opening);
    }
  }
  // Light leaving the iris falls on the margins first, unless the eye is shut.
  vec3 to = vec3(0.0, 0.0, 1.9) - vWorld;
  float bounce = max(dot(ng, normalize(to + vec3(0.0, 0.0, 1.6))), 0.0) / (0.5 + dot(to, to) * 1.7) * (1.0 - 0.9 * uBlink);
  color += (color * 1.4 + 0.02) * uGoldLight * bounce * (uSnap * 3.6 + uPunch * 2.2 + uLoud * 0.9 + uLevel * 0.22);
  // Beyond the photograph the frame falls into shadow.
  vec2 o = max(abs(photo(vPlane) - 0.5) - 0.5, 0.0);
  color *= uSkinTint * exp(-dot(o, o) * 40.0);
  gl_FragColor = finite(vec4(color, 1.0));
}
`

export const lashVertex = /* glsl */ `
${common}
${lids}
${lidGeometry}
attribute vec4 aLash; // root x, side, length, seed
attribute vec2 aAt;   // along, across
varying float vT;
varying float vAcross;
varying vec3 vTangent;
varying vec3 vWorld;
varying float vSoft;
vec3 curve(vec3 a, vec3 b, vec3 c, vec3 d, float t) {
  float u = 1.0 - t;
  return a * u * u * u + b * 3.0 * u * u * t + c * 3.0 * u * t * t + d * t * t * t;
}
void main() {
  // A side beyond one marks strands that the photograph supplies while the eye is open.
  float x = aLash.x, side = sign(aLash.y), len = aLash.z, seed = aLash.w, spare = step(1.5, aLash.y);
  vec2 e = lidEdges(x);
  float depth = hash11(seed + 3.0) * 0.045;
  // They grow out of the very edge once the lid is on its way.
  vec3 root = onLid(vec2(x, side > 0.0 ? e.x + depth * (1.0 - smoothstep(0.0, 0.3, uBlink)) + 0.016 * smoothstep(0.0, 0.3, uBlink) : e.y - depth - 0.045), 0.055, 1.0);
  float fan = clamp((x + 0.02) * 0.78, -1.25, 1.25) + (hash11(seed) - 0.5) * 0.34;
  float lift = hash11(seed + 1.0) - 0.5;
  vec3 b, c, d;
  if (side > 0.0) {
    b = vec3(fan * 0.20, -0.10, 0.30); c = vec3(fan * 0.66, 0.02 + lift * 0.10, 0.62); d = vec3(fan * 1.02, 0.52 + lift * 0.26, 0.74);
  } else {
    b = vec3(fan * 0.14, 0.02, 0.20); c = vec3(fan * 0.52, -0.22, 0.30); d = vec3(fan * 1.05 + lift * 0.25, -0.74 + lift * 0.20, 0.16);
  }
  // Lashes turn with the lid they grow from: down as it comes down.
  float turn = side > 0.0 ? uLidUp * 0.6 - 0.95 * smoothstep(0.0, 0.62, uBlink) : -uBlink * 0.10;
  turn += (sin(uTime * 0.9 + x * 2.0) * 0.006 + uPunch * 0.10 * sin(uTime * 34.0 + seed * 9.0));
  mat2 m = rot(turn);
  b.yz = m * b.yz; c.yz = m * c.yz; d.yz = m * d.yz;
  float t = aAt.x;
  vec3 p = curve(root, root + b * len, root + c * len, root + d * len, t);
  vec3 p2 = curve(root, root + b * len, root + c * len, root + d * len, t + 0.02);
  vec3 tangent = normalize(p2 - p);
  vec3 view = cameraPosition - p;
  float dist = length(view);
  vec3 across = normalize(cross(tangent, view / dist));
  float focus = abs(dist - (uRest.z - 2.0)) * 0.0040;
  float width = (0.0056 + 0.0026 * hash11(seed + 2.0)) * (side > 0.0 ? 1.0 : 0.48) * pow(1.0 - t * 0.98, 0.85);
  if (side > 0.0) width *= mix(1.0, 0.82, uBlink) * (1.0 - 1.1 * uBlink * (1.0 - uBlink)) * mix(1.0, smoothstep(0.26, 0.66, uBlink), spare);
  float blur = focus * (0.3 + 0.7 * t) + dist * uPixelSize;
  vSoft = blur / (width + blur);
  p += across * aAt.y * (width + blur);
  vT = t;
  vAcross = aAt.y;
  vTangent = tangent;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

export const lashFragment = /* glsl */ `
${common}
uniform float uBlink;
varying float vT;
varying float vAcross;
varying vec3 vTangent;
varying vec3 vWorld;
varying float vSoft;
void main() {
  vec3 v = normalize(cameraPosition - vWorld), t = normalize(vTangent);
  float edge = 1.0 - smoothstep(1.0 - min(vSoft * 1.65 + 0.10, 0.98), 1.0, abs(vAcross));
  float alpha = edge * (1.0 - vSoft * 0.52 * (1.0 - 0.7 * uBlink)) * smoothstep(1.0, 0.84, vT) * smoothstep(0.0, 0.03 + 0.09 * uBlink, vT);
  // Marschner-inspired hair strand shading: primary R reflection + warm backlit TT translucency.
  vec3 key = normalize(vec3(0.55, 0.62, 0.56)), rim = normalize(vec3(-0.85, 0.05, 0.30));
  float k = pow(max(0.0, sqrt(max(0.0, 1.0 - pow(abs(dot(t, normalize(key + v))), 2.0)))), 84.0);
  float r = pow(max(0.0, sqrt(max(0.0, 1.0 - pow(abs(dot(t, normalize(rim + v))), 2.0)))), 48.0);
  // Subtle dark-brown keratin base modulated per eye phenotype, tapering warmer toward translucent tips.
  vec3 c = mix(vec3(0.011, 0.0072, 0.0055), vec3(0.024, 0.014, 0.009), vT * 0.65) * uLashTint;
  c += vec3(0.52, 0.44, 0.36) * uLashTint * k * 0.18 * (1.0 - 0.88 * smoothstep(0.0, 0.35, uBlink));
  // Marschner TT backlit rim glow along the fine strand edge.
  float tt = (0.35 + 0.65 * abs(vAcross)) * smoothstep(0.2, 0.9, vT);
  c += vec3(0.42, 0.19, 0.08) * uLashTint * r * tt * smoothstep(0.6, -1.4, vWorld.x) * 0.48;
  c *= 1.0 - 0.42 * uBlink;
  c += uGoldLight * (uSnap * 0.28 + uPunch * 0.15) * smoothstep(0.9, 0.0, vT) * 0.32;
  alpha *= smoothstep(0.10, 0.9, length(cameraPosition - vWorld));
  gl_FragColor = finite(vec4(c, alpha));
}
`
