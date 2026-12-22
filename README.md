<div align="center">

<img src="docs/media/hero.svg" alt="IrisVerse — a living 3D human eye reacting to voice, opening its pupil into a five-world universe and a volumetric black hole" width="100%">

<p>
  <a href="https://irisverse.kutluhangil.dev"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-open%20the%20eye-d98b38?style=for-the-badge&labelColor=070b11"></a>
  <img alt="React Three Fiber" src="https://img.shields.io/badge/React%20Three%20Fiber-GLSL%20PBR-2fa89c?style=for-the-badge&labelColor=070b11">
  <img alt="Web Audio API" src="https://img.shields.io/badge/Web%20Audio-AudioWorklet-8e7be8?style=for-the-badge&labelColor=070b11">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-d98b38?style=for-the-badge&labelColor=070b11">
</p>

<p><em>A photorealistic 3D human eye that listens to your voice, snaps and claps in real time.<br>
Scroll straight through its pupil into a crystal passage, five 2K PBR worlds and a volumetric black hole.</em></p>

<a href="https://irisverse.kutluhangil.dev"><img src="docs/screenshots/eye-hero.webp" alt="Photorealistic hazel-emerald human eye with corneal refraction, caustic lighting, moist caruncle and Marschner eyelashes" width="100%"></a>

</div>

<img src="docs/media/divider.svg" width="100%" alt="">

## From a living human eye to five worlds

At rest, IrisVerse renders a macro human eye: physical corneal refraction (`IOR = 1.376`), steep 9–12 step Parallax Occlusion Mapping across interwoven trabeculae fibers and Fuchs crypts, a dynamic corneal caustic crescent, pre-integrated eyelid skin subsurface scattering, a moist lacrimal caruncle, a curved tear meniscus, and clumped Marschner eyelashes.

Speak, snap your fingers or clap, and an isolated `AudioWorklet` analyses sound locally in 10 ms frames. The pupil dilates on every syllable, golden energy wakes beneath the iris stroma, and radial shockwaves cross the cornea. Scroll forward and the iris rises into prismatic crystals, dissolves into light, and opens onto an explorable five-world universe orbiting a relativistic Schwarzschild black hole.

> **Sound changes how the scene looks; it never moves you.** `Reactor` holds no reference to scroll or camera navigation, so only scrolling and clicking guide your journey. All audio is analysed on-device and never recorded or transmitted.

<img src="docs/media/divider.svg" width="100%" alt="">

## Inside the pupil

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/universe.webp" alt="Five-world universe and volumetric black hole with antique brass armillary rings"></td>
    <td width="33%"><img src="docs/screenshots/viridian.webp" alt="Viridian ocean exoplanet with 2K satellite clouds, parallax shadows and thin Rayleigh atmosphere"></td>
    <td width="33%"><img src="docs/screenshots/ember.webp" alt="Ember cratered basalt volcanic world with blackbody magma fissures"></td>
  </tr>
  <tr>
    <td align="center"><code>universe</code> · five worlds &amp; armillary</td>
    <td align="center"><code>viridian</code> · 2K oceans, clouds &amp; aurora</td>
    <td align="center"><code>ember</code> · basalt crust &amp; blackbody magma</td>
  </tr>
  <tr>
    <td width="33%"><img src="docs/screenshots/amethyst.webp" alt="Amethyst gas giant with Cassini storm bands and planetary ring shadow"></td>
    <td width="33%"><img src="docs/screenshots/mirror.webp" alt="Mirror dark obsidian and glacial fracture world with RGB dispersion"></td>
    <td width="33%"><img src="docs/screenshots/core.webp" alt="Volumetric black hole with double photon rings and iris accretion plasma"></td>
  </tr>
  <tr>
    <td align="center"><code>amethyst</code> · storm bands &amp; ring shadow</td>
    <td align="center"><code>mirror</code> · dark obsidian &amp; gold linea</td>
    <td align="center"><code>core</code> · volumetric black hole</td>
  </tr>
</table>

Click any planet (or pick it from the atlas) to fly into a close orbit and drag around it. Press `Esc` or scroll back to retrace the entire camera path in reverse until the human eye looks back at you.

<img src="docs/media/divider.svg" width="100%" alt="">

## Features

| | |
|---|---|
| **Corneal optics & caustics** | Physical `IOR = 1.376` anterior-chamber refraction, soft daylight studio window catchlight, optical blue-grey limbus and dynamic caustic focusing opposite the key light. |
| **3D iris POM** | `2048×2048` anatomical hazel-emerald iris paired with an aligned height/collarette/stroma map; up to 12-step linear Parallax Occlusion Mapping with crypt self-shadowing. |
| **Skin SSS, caruncle & lashes** | De-glittered natural pore skin with hemoglobin subsurface wrap, palpebral crease depth on blink, moist pink lacrimal caruncle, curved lower waterline and clumped Marschner R+TT eyelashes. |
| **On-device AudioWorklet DSP** | Runs entirely on the audio thread (`src/audio/ear.ts`, `worklet.ts`): voice gate, self-calibrated loudness, 3 spectral bands, snap/clap transient discrimination and beat tracking. |
| **Room calibration & test sounds** | 12-second room/voice tuner, dead-microphone detection with device switcher, and built-in demo keys (`1`–`4` plus auto-showcase) when no mic is open. |
| **Crystal passage** | Iris fibers grow into RGB-dispersive prisms, dissolve into stars, and open a dual-layer fibrous throat with volumetric radial light shafts. |
| **Five 2K PBR worlds** | Seamless equirectangular 2K WebP albedo, height, cloud and mask maps (`scripts/bake-planets.py`) shaded with Cook-Torrance GGX, anisotropic metal BRDF and thin orbital Rayleigh/Mie atmospheres. |
| **Volumetric black hole** | Per-pixel Schwarzschild geodesic integration, 3D turbulent blackbody accretion plasma fused with the iris map, double relativistic photon rings (`n=1`, `n=2`) and lensed star arcs. |
| **Interstellar deep space** | Ray-marched dark molecular dust pillars with two-step self-shadowing, tilted Milky Way plane, pinpoint O/B/A/F/G/K/M stars, 3D drifting near-field dust and beveled antique-bronze armillary rings. |
| **Adaptive quality governor** | Automatic hardware guess plus four tiers (`low`, `medium`, `high`, `ultra`) with hysteresis resolution scaling so frame times stay smooth without oscillation. |
| **Bilingual HUD & reduced motion** | Full English and Turkish interface (`TR` / `EN`), keyboard chapter rail and `prefers-reduced-motion` support that disables camera jolt. |
| **Verified test suite** | 29 Node unit tests covering real recorded audio fixtures, reactor physics, monotonic camera path and quality governor, plus 19 Chrome WebGL 2 pixel and E2E checks. |

<img src="docs/media/divider.svg" width="100%" alt="">

## What it hears

| Input | Visual response | Demo key |
|---|---|:-:|
| **Speech** | Pupil dilates per syllable via critically damped spring; warm collarette filaments wake | `1` |
| **Raised voice** | Stronger dilation measured against your own baseline; outbound voice waves | `2` |
| **Finger snap** | Thin golden wave across the iris and around Amethyst's rings | `3` |
| **Hand clap** | Bright shockwave, brief camera trauma jolt, followed by a reflexive full blink | `4` |
| **Music** | Steady beat pulses through the iris, stars and volumetric nebula | Microphone |

<img src="docs/media/divider.svg" width="100%" alt="">

## Under the cornea

| Piece | Detail |
|---|---|
| **Eye pipeline** | Multi-mesh anatomy (`src/eye/geometry.ts`, `anatomy.json`): inner iris disc (`irisZ = 1.66`), pearl-ivory sclera with fine crimson capillaries, continuous wet cornea/tear-film lathe (`corneaRadius = 1.3`), draped eyelid sheet that follows the corneal bulge as the gaze shifts, and GPU-curved camera-facing lash strands. |
| **Planet PBR** | `scripts/bake-planets.py` builds 8 horizontally seamless WebP maps (`viridian`, `viridian-data`, `viridian-clouds`, `ember`, `ember-data`, `amethyst`, `mirror`, `mirror-data`). Derivative-corrected equirectangular sampling (`textureGrad`) removes the `atan` longitude seam. |
| **Atmosphere & shadows** | Thin orbital atmosphere shells (`4.8%`–`6.8%` radius) compute Rayleigh limb falloff, terminator sunset scatter and Mie forward glow. Viridian projects real parallax cloud shadows onto continents and oceans; Amethyst casts geometric `sphereShadow` across its rings while Cassini/Encke gaps shadow the cloud tops. |
| **Post-processing** | Single-pass `EffectComposer` (`HalfFloatType`, MSAA) running lens dispersion (`Prism`), mipmap HDR `BloomEffect` and hybrid `Finish` tone mapping (keeps skin untouched on the eye while compressing bright cosmos plasma without lifting deep-space blacks). |
| **Measured performance** | Verified on Apple Silicon (`high`, `2160×1350` canvas, `node tests/performance.ts`): eye `238 FPS`, iris `196 FPS`, passage `294 FPS`, universe `69 FPS`, black hole `74 FPS`, close planet orbit `72 FPS`, ready in `2.0 s`. |

<img src="docs/media/divider.svg" width="100%" alt="">

## Architecture

```mermaid
flowchart LR
  MIC[Microphone / Demo] --> AW[AudioWorklet · Ear<br/>10 ms frames & hits] --> RX[Reactor<br/>springs · 6 wave slots]
  SCR[Scroll / Wheel / Keys] --> ST[GSAP ScrollTrigger<br/>progress 0..1] --> JN[sampleJourney<br/>monotonic camera path]
  RX --> UNI[Shared Uniforms]
  JN --> DIR[Director · per-frame order]
  UNI --> EYE[Eye · Cornea · POM · Lids]
  UNI --> PAS[Passage · Prisms · Shafts]
  UNI --> COS[Universe · 5 Worlds · Black Hole]
  DIR --> POST[EffectComposer · Prism · Bloom · Finish]
```

<img src="docs/media/divider.svg" width="100%" alt="">

## Controls

| Input | Effect |
|---|---|
| **Scroll · Arrow keys · Right rail** | Travel smoothly from the eye through the pupil into deep space and back |
| **Mouse move** | The eyeball tracks the cursor; inside the universe it gently pans the view |
| **Click a planet (or atlas name)** | Fly into close orbit; drag to circle it, press `Esc` or scroll to leave |
| **Click open space / eye** | Sends out a touch ripple; on the eye triggers a full blink |
| **Keys `1`–`4`** | Trigger demo speech, loud voice, snap and clap without a microphone |
| **Settings** | Quality tier (`Auto` / `Low` / `Medium` / `High` / `Ultra`), microphone selector and room tuner |

<img src="docs/media/divider.svg" width="100%" alt="">

## Türkçe özet

**IrisVerse**, tarayıcıda çalışan ses tepkili, fotogerçekçi bir 3B insan gözü ve göz bebeğinin ardında açılan keşfedilebilir beş gezegenli bir evren deneyimi. Kornea kırılması (`IOR = 1.376`), 12 adımlı 3B iris POM derinliği, dinamik korneal kaustik, cilt altı saçılımı, ıslak göz pınarı ve kümeli Marschner kirpikleriyle gerçek bir makro göz portresi sunar; konuşma, parmak şıklatma ve alkışlar cihaz içi `AudioWorklet` ile 10 ms karelerde analiz edilir. Kaydırarak göz bebeğinden geçildiğinde kristal geçit, 2K kesintisiz PBR dokulu beş gezegen (**Kor**, **Zümrüt**, **Ametist**, **Ayna**, **Yankı**) ve hacimsel Schwarzschild kara deliği açılır. Tamamen Türkçe ve İngilizce desteklidir; ses kaydedilmez ve dışarı gönderilmez.

<img src="docs/media/divider.svg" width="100%" alt="">

## Development

Requires [Node.js](https://nodejs.org) `22.18+` and a WebGL 2 browser.

```sh
npm ci                    # install dependencies
npm run dev -- --open     # http://localhost:5173 (microphone works on localhost)
npm run typecheck         # tsc --noEmit
npm test                  # 29 unit tests (audio DSP, reactor, journey, gaze, blink, quality)
npm run build             # production bundle in dist/
npm run test:browser      # Playwright Chrome WebGL 2 pixel & E2E checks
node tests/performance.ts # per-station FPS benchmark
```

Texture rebaking (uses Python + `numpy`, `scipy`, `pillow` via `uv`):

```sh
uv run --with numpy --with scipy --with pillow python3 scripts/bake-textures.py
uv run --with numpy --with scipy --with pillow python3 scripts/bake-lid.py
uv run --with numpy --with scipy --with pillow python3 scripts/bake-planets.py
```

Live deployment runs on `macmini-server` behind Cloudflare Tunnel at [irisverse.kutluhangil.dev](https://irisverse.kutluhangil.dev) (`./scripts/deploy-server.sh`, `deploy/compose.yaml`, `deploy/nginx.conf`; `deploy/tunnel.env` stays local and gitignored).

```
src/audio/      AudioWorklet processor, voice/transient/rhythm DSP, demo synthesizer
src/core/       Director, monotonic journey, sound reactor, gaze/blink, quality governor, uniforms
src/eye/        anatomy.json, eyeball/lid/lash geometry, corneal optics & skin SSS shaders
src/universe/   crystal passage, volumetric nebula, Schwarzschild black hole, 5 PBR worlds
src/fx/         asset loader, procedural bakers, hybrid EffectComposer post-processing
src/ui/         bilingual TR/EN HUD, microphone dock, settings, chapter rail, planet atlas
scripts/        Python eye & 2K planet PBR texture bakers, server deploy script
tests/          29 Node DSP/scene tests, Chrome WebGL 2 E2E checks and FPS benchmark
```

<div align="center">
<br>
<a href="https://github.com/kutluhangil"><img src="docs/media/signature.svg" width="100%" alt="Built by kutluhangil"></a>
<sub>MIT licensed · derived from the MIT-licensed <a href="https://github.com/YildizDikme/eyeverse">Eyeverse</a> architecture · hero banner animation is illustrative.</sub>
</div>
