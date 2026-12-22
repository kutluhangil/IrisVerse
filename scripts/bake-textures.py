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

# ================================================================ 2. HUMAN SCLERA
S = 2048
v, u = np.mgrid[0:S, 0:S].astype(np.float32)
dx = (u + 0.5) / S * 2.0 - 1.0
dy = 1.0 - (v + 0.5) / S * 2.0
phi = np.hypot(dx, dy) * (math.pi / 2.0)


def smooth_noise2d(sig, seed):
    n = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((S // 4, S // 4)).astype(np.float32), sig)
    n = (n - n.min()) / max(n.max() - n.min(), 1e-5)
    return np.asarray(Image.fromarray(n).resize((S, S), Image.BICUBIC))


tone = np.array([0.865, 0.840, 0.822], dtype=np.float32)
base = np.ones((S, S, 3), dtype=np.float32) * tone
mottle = smooth_noise2d(22, 10) * 0.070 + smooth_noise2d(5, 11) * 0.028
base *= (0.950 + mottle)[..., None]
# Warm vascular pink-rose undertone toward nasal/temporal corners
corner_pink = smooth(0.68, 1.18, phi)[..., None]
base = base * (1.0 - corner_pink * 0.26) + np.array([0.85, 0.52, 0.49], np.float32) * (corner_pink * 0.26)
# Faint translucent cool grey-blue right next to the corneal limbus
limbus_cool = (1.0 - smooth(0.50, 0.65, phi))[..., None]
base = base * (1.0 - limbus_cool * 0.14) + np.array([0.68, 0.75, 0.81], np.float32) * (limbus_cool * 0.14)

rng = random.Random(19)
deep_v = Image.new("L", (S * 2, S * 2))
fine_v = Image.new("L", (S * 2, S * 2))
dv, df = ImageDraw.Draw(deep_v), ImageDraw.Draw(fine_v)


def grow_vessel(draw, x, y, angle, width, steps, pull):
    for _ in range(steps):
        angle += rng.gauss(0.0, 0.24)
        inward = math.atan2(S - y, S - x)
        angle += math.sin(inward - angle) * pull
        step_len = rng.uniform(7.0, 15.0)
        x2 = x + math.cos(angle) * step_len
        y2 = y + math.sin(angle) * step_len
        dist_c = math.hypot(x2 - S, y2 - S)
        if dist_c < S * 0.375:
            return
        alpha = int(min(255, max(25, (62 + 30 * width) * min(1.0, (dist_c - S * 0.375) / (S * 0.18)))))
        draw.line([(x, y), (x2, y2)], fill=alpha, width=max(1, round(width)))
        x, y = x2, y2
        width = max(0.75, width * 0.975)
        if rng.random() < 0.085 and steps > 8:
            grow_vessel(df, x, y, angle + rng.choice([-1, 1]) * rng.uniform(0.35, 1.05), width * 0.65, int(steps * 0.55), pull * 0.5)


for _ in range(44):
    side_ang = rng.choice([0.0, math.pi]) + rng.gauss(0.0, 0.52)
    rad_start = S * rng.uniform(0.68, 0.98)
    grow_vessel(dv, S + math.cos(side_ang) * rad_start, S + math.sin(side_ang) * rad_start, side_ang + math.pi + rng.gauss(0.0, 0.45), rng.uniform(1.6, 3.0), 42, 0.06)

for _ in range(380):
    a = rng.uniform(0.0, 2.0 * math.pi)
    q = S * rng.uniform(0.46, 0.92)
    grow_vessel(df, S + math.cos(a) * q, S + math.sin(a) * q, rng.uniform(0.0, 6.28), rng.uniform(0.7, 1.3), 14, 0.02)


def layer_mask(img, blur):
    return np.asarray(img.filter(ImageFilter.GaussianBlur(blur)).resize((S, S), Image.LANCZOS), np.float32)[..., None] / 255.0


m_deep = layer_mask(deep_v, 6.5) * smooth(0.55, 0.80, phi)[..., None]
m_fine = layer_mask(fine_v, 0.9) * smooth(0.54, 0.76, phi)[..., None]
m_core = layer_mask(deep_v, 1.2) * smooth(0.58, 0.85, phi)[..., None]
base = base * (1.0 - m_deep * 0.26) + np.array([0.82, 0.42, 0.40], np.float32) * (m_deep * 0.26)
base = base * (1.0 - m_fine * 0.34) + np.array([0.74, 0.24, 0.25], np.float32) * (m_fine * 0.34)
base = base * (1.0 - m_core * 0.40) + np.array([0.66, 0.16, 0.17], np.float32) * (m_core * 0.40)
save("sclera.webp", base, 92)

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
