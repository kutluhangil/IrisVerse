"""Bakes all 5 photorealistic human iris PBR texture sets & UI thumbnails for IrisVerse V4.

Inputs (cross-polarized centered 1:1 macro human iris plates):
  - reference/human-iris.jpg        -> hazel (thumbnail only; iris.webp + iris-data.webp already baked)
  - reference/iris-sapphire.jpg     -> public/textures/eyes/sapphire-{iris,data,thumb}.webp
  - reference/iris-amber.jpg        -> public/textures/eyes/amber-{iris,data,thumb}.webp
  - reference/iris-violet.jpg       -> public/textures/eyes/violet-{iris,data,thumb}.webp
  - reference/iris-heterochromia.jpg -> public/textures/eyes/heterochromia-{iris,data,thumb}.webp

Run with:
  uv run --with numpy --with scipy --with pillow python3 scripts/bake-eyes.py
"""
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root = Path(__file__).resolve().parent.parent
A = json.loads((root / "src/eye/anatomy.json").read_text())
I = A["image"]
REST_PUPIL = I["pupilPx"] / I["irisPx"]  # 107 / 480 = 0.22291667
out_dir = root / "public/textures/eyes"
out_dir.mkdir(parents=True, exist_ok=True)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def save_webp(path: Path, rgb: np.ndarray, q=92):
    Image.fromarray((np.clip(rgb, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)).save(path, quality=q, method=6)
    print(f"  saved {path.name:<28} {rgb.shape}  {path.stat().st_size // 1024} KB")


def make_thumb(iris_rgb: np.ndarray, r_target: np.ndarray, dx: np.ndarray, dy: np.ndarray) -> np.ndarray:
    """Renders a crisp 128x128 circular eye preview icon with pitch-black pupil & subtle studio glint."""
    img = iris_rgb.copy()
    pupil = 1.0 - smooth(REST_PUPIL * 0.94, REST_PUPIL * 1.06, r_target)
    img *= (1.0 - pupil[..., None])
    # Subtle soft dark limbal vignette + realistic window catchlight for UI clarity
    rim = smooth(0.84, 1.02, r_target)[..., None]
    img *= (1.0 - rim * 0.55)
    glint = np.exp(-(((dx - 0.30) / 0.14) ** 2 + ((dy - 0.28) / 0.16) ** 2))
    img = np.clip(img + glint[..., None] * 0.48, 0.0, 1.0)
    pil = Image.fromarray((img * 255.0 + 0.5).astype(np.uint8)).resize((128, 128), Image.LANCZOS)
    return np.asarray(pil, np.float32) / 255.0


def bake_eye(eye_id: str, src_path: Path, limbal_col, write_maps: bool = True):
    print(f"\n[{eye_id}] <- {src_path.name}")
    iris_src = np.asarray(Image.open(src_path).convert("RGB"), np.float32) / 255.0
    ih, iw = iris_src.shape[:2]
    iy, ix = np.mgrid[0:ih, 0:iw].astype(np.float32)
    ilum = iris_src[..., 0] * 0.30 + iris_src[..., 1] * 0.55 + iris_src[..., 2] * 0.15

    # Locate dark pupil centroid near center using adaptive threshold
    near_center = np.hypot(ix - iw * 0.5, iy - ih * 0.5) < iw * 0.24
    min_lum = float(np.percentile(ilum[near_center], 5.0))
    pupil_thresh = max(0.055, min_lum + 0.045)
    center_mask = near_center & (ilum < pupil_thresh)
    # Keep largest connected component around center so crypts don't skew centroid
    labeled, n_lab = nd.label(center_mask)
    if n_lab > 1:
        sizes = nd.sum(center_mask, labeled, range(1, n_lab + 1))
        center_mask = labeled == (int(np.argmax(sizes)) + 1)
    cy_i, cx_i = nd.center_of_mass(center_mask)
    pupil_r_src = math.sqrt(float(center_mask.sum()) / math.pi)

    # Locate outer iris radius against the uniform dark charcoal backdrop
    bg_patches = np.concatenate([
        iris_src[:24, :24].reshape(-1, 3),
        iris_src[:24, -24:].reshape(-1, 3),
        iris_src[-24:, :24].reshape(-1, 3),
        iris_src[-24:, -24:].reshape(-1, 3),
    ], axis=0)
    bg_col = np.median(bg_patches, axis=0)
    diff_bg = np.linalg.norm(iris_src - bg_col[None, None, :], axis=-1)
    r_src_grid = np.hypot(ix - cx_i, iy - cy_i)
    iris_mask = (diff_bg > 0.052) & (r_src_grid > pupil_r_src * 1.15)
    outer_r_src = float(np.percentile(r_src_grid[iris_mask], 99.3))
    print(f"  center=({cx_i:.1f},{cy_i:.1f}), pupil_r={pupil_r_src:.1f}px, outer_r={outer_r_src:.1f}px (ratio={pupil_r_src/outer_r_src:.4f})")

    SIZE = 2048
    v, u = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    dx = (u + 0.5) / SIZE * 2.0 - 1.0
    dy = 1.0 - (v + 0.5) / SIZE * 2.0
    r_target = np.hypot(dx, dy) * 1.05
    ang = np.arctan2(dy, dx)

    t_norm = np.clip((r_target - REST_PUPIL) / (1.0 - REST_PUPIL), 0.0, 1.05)
    r_sample = pupil_r_src + t_norm * (outer_r_src - pupil_r_src)
    inside_p = r_target < REST_PUPIL
    r_sample = np.where(inside_p, pupil_r_src * (0.85 + 0.15 * np.clip(r_target / REST_PUPIL, 0.0, 1.0)), r_sample)
    sx = cx_i + np.cos(ang) * r_sample
    sy = cy_i - np.sin(ang) * r_sample
    iris_rgb = np.stack([nd.map_coordinates(iris_src[..., c], [sy, sx], order=1, mode="nearest") for c in range(3)], axis=-1)

    # Softly darken outer rim into each phenotype's natural dark limbal ring
    outer_fade = smooth(0.955, 1.03, r_target)[..., None]
    iris_rgb = iris_rgb * (1.0 - outer_fade * 0.68) + np.array(limbal_col, np.float32) * (outer_fade * 0.68)

    # Crisp natural fiber micro-contrast
    soft_i = np.stack([nd.gaussian_filter(iris_rgb[..., c], 1.1) for c in range(3)], axis=-1)
    iris_rgb = np.clip(iris_rgb + (iris_rgb - soft_i) * 0.28, 0.0, 1.0)

    thumb = make_thumb(iris_rgb, r_target, dx, dy)
    save_webp(out_dir / f"{eye_id}-thumb.webp", thumb, 92)

    if not write_maps:
        return

    save_webp(out_dir / f"{eye_id}-iris.webp", iris_rgb, 92)

    # Extract anatomical PBR data map (1024x1024):
    #   R = inner collarette / accent mask
    #   G = 3D trabeculae height / crypt depth map (for Parallax Occlusion Mapping)
    #   B = outer ciliary stroma / fiber mask
    r_c, g_c, b_c = iris_rgb[..., 0], iris_rgb[..., 1], iris_rgb[..., 2]
    lum_i = 0.30 * r_c + 0.55 * g_c + 0.15 * b_c
    chroma = np.max(iris_rgb, axis=-1) - np.min(iris_rgb, axis=-1)
    # Collarette/accent responds to both warm melanin & bright inner collar ring
    warm = np.clip((r_c - b_c) * 2.2 - 0.05, 0.0, 1.0)
    collar_ring = np.exp(-(((r_target - 0.44) / 0.17) ** 2)) * smooth(0.14, 0.55, lum_i)
    accent = np.clip(np.maximum(warm * smooth(0.10, 0.42, lum_i), collar_ring * (0.45 + chroma * 1.4)), 0.0, 1.0) * (1.0 - smooth(0.75, 0.95, r_target))

    h_fine = nd.gaussian_filter(lum_i, 1.4)
    h_mid = nd.gaussian_filter(lum_i, 5.5)
    h_broad = nd.gaussian_filter(lum_i, 16.0)
    relief = h_fine * 0.48 + h_mid * 0.34 + h_broad * 0.18 + nd.gaussian_filter(accent, 2.0) * 0.14
    ring_m = (r_target > REST_PUPIL + 0.02) & (r_target < 0.94)
    lo_r, hi_r = np.percentile(relief[ring_m], 2.0), np.percentile(relief[ring_m], 99.2)
    relief = np.clip((relief - lo_r) / max(hi_r - lo_r, 1e-5), 0.0, 1.0)

    stroma = np.clip(smooth(0.12, 0.65, lum_i) * (0.35 + chroma * 1.6), 0.0, 1.0) * smooth(0.32, 0.55, r_target) * (1.0 - smooth(0.88, 0.98, r_target))
    data_full = np.stack([accent, relief, stroma], axis=-1)
    data_1024 = np.asarray(Image.fromarray((np.clip(data_full, 0.0, 1.0) * 255.0).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS), np.float32) / 255.0
    save_webp(out_dir / f"{eye_id}-data.webp", data_1024, 92)


specs = [
    ("hazel", root / "reference/human-iris.jpg", [0.045, 0.058, 0.068], False),
    ("sapphire", root / "reference/iris-sapphire.jpg", [0.032, 0.048, 0.075], True),
    ("amber", root / "reference/iris-amber.jpg", [0.058, 0.036, 0.020], True),
    ("violet", root / "reference/iris-violet.jpg", [0.046, 0.034, 0.066], True),
    ("heterochromia", root / "reference/iris-heterochromia.jpg", [0.042, 0.044, 0.052], True),
]

for eye_id, src, limbal, write_maps in specs:
    if src.exists():
        bake_eye(eye_id, src, limbal, write_maps)
    else:
        print(f"SKIP {eye_id}: missing {src}")
