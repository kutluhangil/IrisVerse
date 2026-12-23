"""Bakes photorealistic human eye PBR maps from reference/human-iris.jpg and reference/eye-skin.jpg.

Produces:
  - public/textures/iris.webp       (2048x2048 aligned human iris albedo)
  - public/textures/iris-data.webp  (1024x1024 R=amber/collarette, G=3D height, B=ciliary stroma)
  - public/textures/sclera.webp     (2048x2048 pearl-ivory sclera with fine crimson capillaries)
  - public/textures/skin.webp       (2508x1412 natural matte pore-textured eyelid skin + caruncle)

Run with:
  uv run --with numpy --with scipy --with pillow python3 scripts/bake-textures.py
"""
import json
import math
import random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

root = Path(__file__).resolve().parent.parent
A = json.loads((root / "src/eye/anatomy.json").read_text())
I = A["image"]
W, H, CX, CY, PX = I["width"], I["height"], I["irisX"], I["irisY"], I["irisPx"]
out = root / "public/textures"
out.mkdir(parents=True, exist_ok=True)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def save(name, rgb, q=92):
    Image.fromarray((np.clip(rgb, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)).save(out / name, quality=q, method=6)
    print(name, rgb.shape, (out / name).stat().st_size // 1024, "KB")


# ================================================================ 1. REAL HUMAN IRIS
# Align reference/human-iris.jpg so:
#   - outer iris rim maps to radius 1.00 / 1.05 in discUv space
#   - pupil radius maps cleanly to REST_PUPIL = 107 / 480 ~= 0.2229
iris_src = np.asarray(Image.open(root / "reference/human-iris.jpg").convert("RGB"), np.float32) / 255.0
ih, iw = iris_src.shape[:2]
iy, ix = np.mgrid[0:ih, 0:iw].astype(np.float32)
ilum = iris_src[..., 0] * 0.30 + iris_src[..., 1] * 0.55 + iris_src[..., 2] * 0.15

# Locate dark pupil centroid near center
center_mask = (np.hypot(ix - iw * 0.5, iy - ih * 0.5) < iw * 0.22) & (ilum < 0.06)
cy_i, cx_i = nd.center_of_mass(center_mask)
pupil_r_src = math.sqrt(float(center_mask.sum()) / math.pi)

# Locate outer iris radius against the uniform dark charcoal backdrop
# Background sits at corners; measure radial profile of distance from background color
bg_col = np.median(np.concatenate([iris_src[:24, :24].reshape(-1, 3), iris_src[-24:, -24:].reshape(-1, 3)]), axis=0)
diff_bg = np.linalg.norm(iris_src - bg_col[None, None, :], axis=-1)
r_src_grid = np.hypot(ix - cx_i, iy - cy_i)
# Outer iris edge is where diff_bg drops near 0 beyond r > 0.35*iw
iris_mask = (diff_bg > 0.055) & (r_src_grid > pupil_r_src * 1.1)
outer_r_src = float(np.percentile(r_src_grid[iris_mask], 99.3))
print(f"Detected iris center=({cx_i:.1f},{cy_i:.1f}), pupil_r={pupil_r_src:.1f}px, outer_r={outer_r_src:.1f}px (ratio={pupil_r_src/outer_r_src:.4f})")

# Resample into 2048x2048 with radial remapping so pupil sits at exact REST_PUPIL (0.2229)
# and outer iris sits at 1.00 inside discUv radius 1.05.
REST_PUPIL = I["pupilPx"] / I["irisPx"]  # 107 / 480 = 0.22291667
SIZE = 2048
v, u = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
dx = (u + 0.5) / SIZE * 2.0 - 1.0
dy = 1.0 - (v + 0.5) / SIZE * 2.0
r_target = np.hypot(dx, dy) * 1.05
ang = np.arctan2(dy, dx)

# Map r_target in [REST_PUPIL, 1.0] -> [pupil_r_src, outer_r_src]
t_norm = np.clip((r_target - REST_PUPIL) / (1.0 - REST_PUPIL), 0.0, 1.05)
r_sample = pupil_r_src + t_norm * (outer_r_src - pupil_r_src)
# Inside pupil: softly clamp into dark pupillary ruff so shader edge jitter never sees hard step
inside_p = r_target < REST_PUPIL
r_sample = np.where(inside_p, pupil_r_src * (0.85 + 0.15 * np.clip(r_target / REST_PUPIL, 0.0, 1.0)), r_sample)
sx = cx_i + np.cos(ang) * r_sample
sy = cy_i - np.sin(ang) * r_sample
iris_rgb = np.stack([nd.map_coordinates(iris_src[..., c], [sy, sx], order=1, mode="nearest") for c in range(3)], axis=-1)

# Softly darken beyond outer iris rim (r_target > 0.99) into natural limbal charcoal
outer_fade = smooth(0.96, 1.03, r_target)[..., None]
iris_rgb = iris_rgb * (1.0 - outer_fade * 0.65) + np.array([0.045, 0.058, 0.068], np.float32) * (outer_fade * 0.65)
# Subtle crispness preserving authentic fiber micro-detail
soft_i = np.stack([nd.gaussian_filter(iris_rgb[..., c], 1.1) for c in range(3)], axis=-1)
iris_rgb = np.clip(iris_rgb + (iris_rgb - soft_i) * 0.28, 0.0, 1.0)
save("iris.webp", iris_rgb, 93)

# Extract aligned anatomical iris-data.webp (1024x1024):
#   R = warm amber/collarette melanin mask
#   G = 3D trabeculae height / crypt depth map (for Parallax Occlusion Mapping)
#   B = cool ciliary stroma / fiber mask
r_c, g_c, b_c = iris_rgb[..., 0], iris_rgb[..., 1], iris_rgb[..., 2]
lum_i = 0.30 * r_c + 0.55 * g_c + 0.15 * b_c
# Warm amber/gold collarette region has strong R > B
gold = np.clip((r_c - b_c) * 2.4 - 0.08, 0.0, 1.0) * smooth(0.10, 0.42, lum_i) * (1.0 - smooth(0.75, 0.95, r_target))
# 3D Height: raised sunlit collagen fibers + collarette ridge vs dark recessed Fuchs crypts
h_fine = nd.gaussian_filter(lum_i, 1.4)
h_mid = nd.gaussian_filter(lum_i, 5.5)
h_broad = nd.gaussian_filter(lum_i, 16.0)
relief = h_fine * 0.48 + h_mid * 0.34 + h_broad * 0.18 + nd.gaussian_filter(gold, 2.0) * 0.16
# Normalize relief across the active iris ring [REST_PUPIL..0.95]
ring_m = (r_target > REST_PUPIL + 0.02) & (r_target < 0.94)
lo_r, hi_r = np.percentile(relief[ring_m], 2.0), np.percentile(relief[ring_m], 99.2)
relief = np.clip((relief - lo_r) / max(hi_r - lo_r, 1e-5), 0.0, 1.0)
# Stroma mask: high in the blue-green ciliary zone outside collarette
stroma = np.clip((b_c + g_c * 0.6 - r_c * 0.9) * 1.9 + 0.18, 0.0, 1.0) * smooth(0.32, 0.55, r_target) * (1.0 - smooth(0.88, 0.98, r_target))
data_full = np.stack([gold, relief, stroma], axis=-1)
data_1024 = np.asarray(Image.fromarray((np.clip(data_full, 0.0, 1.0) * 255.0).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS), np.float32) / 255.0
save("iris-data.webp", data_1024, 92)

# ================================================================ 2. HUMAN SCLERA & DATA MAP
# High-density UV mapping in surface.glsl.ts:
#   uv = 0.5 + dir * phi / 2.05  =>  r_norm = hypot(dx, dy) = phi / 1.025
#   Visible sclera spans phi = 0.50..0.95 rad  =>  r_norm = 0.49..0.93! (2.35x sharper pixels!)
# Produces:
#   - sclera.webp      (2048x2048 luminous ivory-white fibrous sclera + subtle pinguecula + corner blush + limbal bevel)
#   - sclera-data.webp (2048x2048 R=razor-sharp superficial conjunctival capillaries, G=deep episcleral veins, B=collagen relief)
S = 2048
v, u = np.mgrid[0:S, 0:S].astype(np.float32)
dx = (u + 0.5) / S * 2.0 - 1.0
dy = 1.0 - (v + 0.5) / S * 2.0
r_norm = np.hypot(dx, dy)
phi = r_norm * 1.025


def smooth_noise2d(sig, seed, res=512):
    n = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((res, res)).astype(np.float32), sig)
    n = (n - n.min()) / max(n.max() - n.min(), 1e-5)
    return np.asarray(Image.fromarray(n).resize((S, S), Image.BICUBIC))


# Clean luminous healthy pearl-ivory collagen base (crisp white contrast so fine ruby capillaries read authentically)
tone = np.array([0.935, 0.925, 0.916], dtype=np.float32)
base = np.ones((S, S, 3), dtype=np.float32) * tone
broad_mottle = smooth_noise2d(20, 10, 512)
mid_mottle = smooth_noise2d(5.5, 11, 512)
fine_weave = smooth_noise2d(1.4, 12, 1024)
rad_fiber = smooth_noise2d(2.0, 14, 1024)
collagen = broad_mottle * 0.40 + mid_mottle * 0.30 + fine_weave * 0.30
base *= (0.950 + (collagen - 0.5) * 0.095)[..., None]

# Very subtle anatomical warm ivory pinguecula tint along the exposed horizontal meridian
horiz_band = np.exp(-((dy / 0.28) ** 2)) * smooth(0.55, 0.72, r_norm) * (1.0 - smooth(0.84, 0.98, r_norm))
ping_noise = smooth(0.38, 0.80, mid_mottle)
base = base * (1.0 - (horiz_band * ping_noise * 0.08)[..., None]) + np.array([0.94, 0.88, 0.79], np.float32) * (horiz_band * ping_noise * 0.08)[..., None]

# Moist coral-rose vascular blush concentrated specifically toward the inner nasal corner (dx < -0.62) & far temporal corner
nasal_bias = smooth(-0.56, -0.94, dx) * np.exp(-((dy / 0.42) ** 2))
temporal_bias = smooth(0.62, 0.96, dx) * np.exp(-((dy / 0.42) ** 2))
corner_pink = np.clip(smooth(0.76, 0.98, r_norm) * 0.45 + nasal_bias * 0.58 + temporal_bias * 0.32, 0.0, 1.0)
blush_col = np.array([0.88, 0.52, 0.50], np.float32)
base = base * (1.0 - (corner_pink * 0.30)[..., None]) + blush_col * (corner_pink * 0.30)[..., None]

# Translucent cool blue-slate perilimbal sclera thinning where cornea overlaps the globe (r_norm ~ 0.49..0.58)
limbus_cool = (1.0 - smooth(0.495, 0.595, r_norm))[..., None]
base = base * (1.0 - limbus_cool * 0.16) + np.array([0.70, 0.78, 0.85], np.float32) * (limbus_cool * 0.16)

# 2x supersampled 4096x4096 vascular synthesis across the high-density visible sclera (r_norm = 0.51..0.96)
rng = random.Random(31)
OS = S * 2  # 4096
CX_S = S    # 2048
deep_img = Image.new("L", (OS, OS), 0)
sup_img = Image.new("L", (OS, OS), 0)
dv, sv = ImageDraw.Draw(deep_img), ImageDraw.Draw(sup_img)


def draw_tortuous_vessel(draw, x, y, angle, width, steps, inward_pull, stop_r, branch_prob, intensity, depth=0):
    w = width
    for s in range(steps):
        # Organic sinusoidal tortuosity characteristic of real macro human conjunctival vessels
        wiggle = math.sin(s * 0.38 + depth * 2.3 + x * 0.008) * 0.17
        angle += rng.gauss(0.0, 0.21) + wiggle
        inward = math.atan2(CX_S - y, CX_S - x)
        angle += math.sin(inward - angle) * inward_pull
        step_len = rng.uniform(11.0, 20.0)
        x2 = x + math.cos(angle) * step_len
        y2 = y + math.sin(angle) * step_len
        dist_c = math.hypot(x2 - CX_S, y2 - CX_S)
        r_here = dist_c / S
        if r_here < stop_r:
            # Fine terminal perilimbal capillary arcades curving along the corneal edge
            if depth < 2 and rng.random() < 0.72:
                tang = inward + rng.choice([-1, 1]) * (math.pi * 0.47)
                draw_tortuous_vessel(draw, x, y, tang, max(1.0, w * 0.60), rng.randint(6, 13), -0.02, stop_r * 0.985, 0.0, intensity * 0.75, depth + 1)
            return
        limbal_taper = np.clip((r_here - stop_r) / 0.12, 0.0, 1.0)
        alpha = int(min(255, max(22, intensity * (0.45 + 0.55 * limbal_taper) * (0.68 + 0.32 * (1.0 - s / max(steps, 1))))))
        draw.line([(x, y), (x2, y2)], fill=alpha, width=max(1, round(w)))
        x, y = x2, y2
        w = max(0.85, w * 0.980)
        if depth < 3 and rng.random() < branch_prob and s > 3 and steps - s > 6:
            fork = rng.choice([-1, 1]) * rng.uniform(0.32, 0.90)
            draw_tortuous_vessel(
                draw, x, y, angle + fork, max(0.9, w * rng.uniform(0.56, 0.76)),
                int((steps - s) * rng.uniform(0.55, 0.88)), inward_pull * 0.65, stop_r,
                branch_prob * 0.58, intensity * 0.88, depth + 1,
            )


# 1) Deep episcleral veins: broader, softer rose-mauve vessels emerging from corners (r_norm = 0.53..0.96)
for i in range(42):
    side = math.pi if i < 24 else 0.0
    ang0 = side + rng.gauss(0.0, 0.40)
    r0 = rng.uniform(0.76, 0.98) * S
    x0, y0 = CX_S + math.cos(ang0) * r0, CX_S + math.sin(ang0) * r0
    draw_tortuous_vessel(
        dv, x0, y0, ang0 + math.pi + rng.gauss(0.0, 0.28),
        width=rng.uniform(3.4, 6.2), steps=rng.randint(36, 58),
        inward_pull=0.14, stop_r=0.535, branch_prob=0.08, intensity=215,
    )

# Superior & inferior deep episcleral trunks
for _ in range(14):
    side = rng.choice([math.pi * 0.5, -math.pi * 0.5])
    ang0 = side + rng.gauss(0.0, 0.42)
    r0 = rng.uniform(0.74, 0.96) * S
    draw_tortuous_vessel(
        dv, CX_S + math.cos(ang0) * r0, CX_S + math.sin(ang0) * r0,
        ang0 + math.pi + rng.gauss(0.0, 0.32),
        width=rng.uniform(2.8, 4.8), steps=rng.randint(28, 44),
        inward_pull=0.12, stop_r=0.54, branch_prob=0.06, intensity=175,
    )

# 2) Superficial conjunctival arterioles & fine tortuous capillaries across visible sclera (r_norm = 0.515..0.94)
for i in range(54):
    side = math.pi if i < 31 else 0.0
    ang0 = side + rng.gauss(0.0, 0.44)
    r0 = rng.uniform(0.74, 0.96) * S
    x0, y0 = CX_S + math.cos(ang0) * r0, CX_S + math.sin(ang0) * r0
    draw_tortuous_vessel(
        sv, x0, y0, ang0 + math.pi + rng.gauss(0.0, 0.34),
        width=rng.uniform(1.8, 3.6), steps=rng.randint(42, 68),
        inward_pull=0.16, stop_r=0.515, branch_prob=0.11, intensity=238,
    )

# Fine capillary web in mid-sclera for crisp macro detail without looking bloodshot
for i in range(110):
    side = math.pi if i < 64 else 0.0
    ang0 = side + rng.gauss(0.0, 0.55)
    r0 = rng.uniform(0.58, 0.86) * S
    draw_tortuous_vessel(
        sv, CX_S + math.cos(ang0) * r0, CX_S + math.sin(ang0) * r0,
        ang0 + math.pi + rng.gauss(0.0, 0.92),
        width=rng.uniform(1.0, 1.9), steps=rng.randint(15, 30),
        inward_pull=0.06, stop_r=0.512, branch_prob=0.065, intensity=175, depth=1,
    )


def down_mask(img, blur_px):
    return np.asarray(img.filter(ImageFilter.GaussianBlur(blur_px)).resize((S, S), Image.LANCZOS), np.float32) / 255.0


limbus_keep = smooth(0.505, 0.555, r_norm)
m_deep = np.clip(down_mask(deep_img, 6.5) * 1.18, 0.0, 1.0) * limbus_keep
m_sup = np.clip(down_mask(sup_img, 0.9) * 1.25, 0.0, 1.0) * limbus_keep
m_sup_halo = np.clip(down_mask(sup_img, 3.8) * 0.58, 0.0, 1.0) * limbus_keep

base = base * (1.0 - (m_deep * 0.18)[..., None]) + np.array([0.80, 0.46, 0.49], np.float32) * (m_deep * 0.18)[..., None]
base = base * (1.0 - (m_sup_halo * 0.12)[..., None]) + np.array([0.86, 0.50, 0.50], np.float32) * (m_sup_halo * 0.12)[..., None]
save("sclera.webp", base, 93)

micro_relief = np.clip(fine_weave * 0.55 + rad_fiber * 0.25 + mid_mottle * 0.20, 0.0, 1.0)
sclera_data = np.stack([m_sup, m_deep, micro_relief], axis=-1)
save("sclera-data.webp", sclera_data, 93)

# ================================================================ 3. CLEAN NATURAL EYELID SKIN + CARUNCLE
skin_src_img = Image.open(root / "reference/eye-skin.jpg").convert("RGB").resize((W, H), Image.LANCZOS)
skin_src = np.asarray(skin_src_img, np.float32) / 255.0

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
top = np.interp(np.arange(W), *zip(*A["upper"]))[None, :]
bottom = np.interp(np.arange(W), *zip(*A["lower"]))[None, :]
inside = (yy > top) & (yy < bottom)
depth = nd.distance_transform_edt(inside)

# Bleed clean eyelid margin color slightly inward so lid rim mesh stays seamless
idx = nd.distance_transform_edt(inside, return_distances=False, return_indices=True)
bleed = skin_src[idx[0], idx[1]]
bleed = np.stack([nd.gaussian_filter(bleed[..., c], 5.0) for c in range(3)], axis=-1)
m_in = smooth(0.0, 5.0, depth)[..., None]
skin_out = skin_src * (1.0 - m_in) + bleed * m_in

big = np.asarray(Image.fromarray((np.clip(skin_out, 0.0, 1.0) * 255.0).astype(np.uint8)).resize((2508, 1412), Image.LANCZOS), np.float32) / 255.0
save("skin.webp", big, 92)
