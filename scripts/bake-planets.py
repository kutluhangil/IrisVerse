"""Processes photorealistic 2:1 equirectangular planet maps into seamless WebP PBR assets.

Reads from reference/planets/{viridian,viridian-clouds,ember,amethyst,mirror}.jpg
Outputs to public/textures/planets/:
  - viridian.webp        (2048x1024 seamless albedo)
  - viridian-data.webp   (1024x512 R=land/ocean mask, G=terrain height, B=coast biolum mask)
  - viridian-clouds.webp (2048x1024 seamless cloud density)
  - ember.webp           (2048x1024 seamless basalt + magma albedo)
  - ember-data.webp      (1024x512 R=magma heat mask, G=basalt height, B=obsidian gloss)
  - amethyst.webp        (2048x1024 seamless gas-giant bands albedo)
  - mirror.webp          (2048x1024 seamless dark glacial-obsidian albedo)
  - mirror-data.webp     (1024x512 R=gold vein mask, G=fracture height, B=ice/crystal sheen)

Run with:
  uv run --with numpy --with scipy --with pillow python3 scripts/bake-planets.py
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root = Path(__file__).resolve().parent.parent
src_dir = root / "reference/planets"
out_dir = root / "public/textures/planets"
out_dir.mkdir(parents=True, exist_ok=True)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_horizontally_seamless(img: np.ndarray, blend_frac: float = 0.09) -> np.ndarray:
    """Cross-fades left and right edges seamlessly along longitude so spheres have zero seam."""
    h, w = img.shape[:2]
    bw = max(8, int(w * blend_frac))
    # Shift half-width so original seam lands in center, blend with mirrored overlap, then shift back
    rolled = np.roll(img, w // 2, axis=1)
    # Also roll by half - bw to cross-fade the seam cleanly
    left_strip = img[:, :bw]
    right_strip = img[:, -bw:]
    t = np.linspace(0.0, 1.0, bw, dtype=np.float32)
    t = t * t * (3.0 - 2.0 * t)
    if img.ndim == 3:
        t = t[None, :, None]
    else:
        t = t[None, :]
    out = img.copy()
    # Blend both ends toward their average so x=0 and x=w-1 match identically
    mid = 0.5 * (left_strip[:, :1] + right_strip[:, -1:])
    # Smooth periodic blend using shifted copy near boundary
    half = bw // 2
    seam = np.concatenate([img[:, -half:], img[:, :half]], axis=1)
    seam_blur = np.stack([nd.gaussian_filter(seam[..., c], (1.5, half * 0.35)) for c in range(img.shape[2])], axis=-1) if img.ndim == 3 else nd.gaussian_filter(seam, (1.5, half * 0.35))
    # Distance from seam (0 at seam edge, 1 at half pixels inside)
    d = np.abs(np.linspace(-1.0, 1.0, 2 * half, dtype=np.float32))
    w_mask = (1.0 - smooth(0.0, 1.0, d))
    if img.ndim == 3:
        w_mask = w_mask[None, :, None]
    else:
        w_mask = w_mask[None, :]
    fixed = seam * (1.0 - w_mask) + seam_blur * w_mask
    out[:, -half:] = fixed[:, :half]
    out[:, :half] = fixed[:, half:]
    # Smooth extreme pole rows (top/bottom 6 rows) to prevent pinch artifacts
    for r in range(6):
        k = smooth(0.0, 6.0, float(r))
        top_avg = out[r].mean(axis=0, keepdims=True)
        bot_avg = out[h - 1 - r].mean(axis=0, keepdims=True)
        out[r] = top_avg * (1.0 - k) + out[r] * k
        out[h - 1 - r] = bot_avg * (1.0 - k) + out[h - 1 - r] * k
    return np.clip(out, 0.0, 1.0)


def load_eq(name: str, w: int = 2048, h: int = 1024) -> np.ndarray:
    im = Image.open(src_dir / name).convert("RGB").resize((w, h), Image.LANCZOS)
    arr = np.asarray(im, np.float32) / 255.0
    return make_horizontally_seamless(arr)


def save_webp(name: str, arr: np.ndarray, q: int = 90):
    img = Image.fromarray((np.clip(arr, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8))
    img.save(out_dir / name, quality=q, method=6)
    print(f"{name}: {arr.shape} -> {(out_dir / name).stat().st_size // 1024} KB")


def down_half(arr: np.ndarray) -> np.ndarray:
    im = Image.fromarray((np.clip(arr, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8))
    return np.asarray(im.resize((1024, 512), Image.LANCZOS), np.float32) / 255.0


# 1. VIRIDIAN (Ocean + Continents + Clouds)
vir = load_eq("viridian.jpg")
save_webp("viridian.webp", vir, 90)
r, g, b = vir[..., 0], vir[..., 1], vir[..., 2]
lum = 0.30 * r + 0.55 * g + 0.15 * b
# Ocean has distinctly higher blue than red and lower brightness than polar ice/snow
is_ocean = smooth(0.01, 0.10, b - r) * (1.0 - smooth(0.62, 0.82, lum))
land_mask = 1.0 - is_ocean
# Terrain elevation: bright snow/mountains highest, lowlands mid, deep ocean lowest
height_v = np.clip(land_mask * (0.35 + 0.65 * smooth(0.08, 0.72, lum)) + is_ocean * 0.12, 0.0, 1.0)
height_v = nd.gaussian_filter(height_v, (1.2, 1.2), mode=("nearest", "wrap"))
# Coastal bioluminescence mask: right along the coastline edge between ocean & land
grad_coast = np.hypot(nd.sobel(land_mask, axis=0), nd.sobel(land_mask, axis=1))
coast_glow = np.clip(nd.gaussian_filter(grad_coast, (3.0, 3.0), mode=("nearest", "wrap")) * 1.8, 0.0, 1.0)
vir_data = np.stack([land_mask, height_v, coast_glow], axis=-1)
save_webp("viridian-data.webp", down_half(vir_data), 90)

clouds = load_eq("viridian-clouds.jpg")
c_lum = np.clip((clouds[..., 0] * 0.33 + clouds[..., 1] * 0.34 + clouds[..., 2] * 0.33 - 0.05) / 0.90, 0.0, 1.0)
# Store crisp monochrome cloud density in RGB WebP
save_webp("viridian-clouds.webp", np.repeat(c_lum[..., None], 3, axis=-1), 88)

# 2. EMBER (Cratered Basalt + Magma Faults)
emb = load_eq("ember.jpg")
save_webp("ember.webp", emb, 90)
er, eg, eb = emb[..., 0], emb[..., 1], emb[..., 2]
elum = 0.30 * er + 0.55 * eg + 0.15 * eb
# Glowing magma has strong warm red-orange excess over blue
magma = np.clip((er - eb) * 2.2 - 0.16, 0.0, 1.0) * smooth(0.14, 0.45, er)
# Basalt crust height: craters/ridges high, magma rifts recessed
emb_h = np.clip(smooth(0.05, 0.42, elum) * (1.0 - magma * 0.85), 0.0, 1.0)
emb_h = nd.gaussian_filter(emb_h, (1.0, 1.0), mode=("nearest", "wrap"))
obsidian = np.clip((1.0 - magma) * (1.0 - smooth(0.12, 0.36, elum)), 0.0, 1.0)
save_webp("ember-data.webp", down_half(np.stack([magma, emb_h, obsidian], axis=-1)), 90)

# 3. AMETHYST (Cassini Gas Giant Bands)
ame = load_eq("amethyst.jpg")
save_webp("amethyst.webp", ame, 91)

# 4. MIRROR (Dark Glacial-Obsidian & Golden Linea Fractures)
mir = load_eq("mirror.jpg")
save_webp("mirror.webp", mir, 91)
mr, mg, mb = mir[..., 0], mir[..., 1], mir[..., 2]
mlum = 0.30 * mr + 0.55 * mg + 0.15 * mb
gold_vein = np.clip((mr - mb) * 2.6 - 0.12, 0.0, 1.0) * smooth(0.16, 0.55, mr)
mir_h = np.clip(smooth(0.04, 0.55, mlum), 0.0, 1.0)
ice_sheen = np.clip((mb + mg * 0.5 - mr * 0.6) * 1.8 + 0.2, 0.0, 1.0)
save_webp("mirror-data.webp", down_half(np.stack([gold_vein, mir_h, ice_sheen], axis=-1)), 90)
