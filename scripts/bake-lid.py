"""Colour of the upper eyelid without its lashes.

The lid that comes down in a blink has to carry on the skin of the photograph.
This finds the painted lashes, leaves them out and spreads the colour of the
skin between them into a smooth, small map. Relief and gloss are added at runtime.

    python3 scripts/bake-lid.py [debug.png]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

root = Path(__file__).resolve().parent.parent
size = (1672, 941)
photo = np.asarray(Image.open(root / 'public/textures/skin.webp').convert('RGB').resize(size, Image.LANCZOS), np.float32) / 255
linear = np.where(photo <= 0.04045, photo / 12.92, ((photo + 0.055) / 1.055) ** 2.4)
light = linear[..., 0] * 0.3 + linear[..., 1] * 0.55 + linear[..., 2] * 0.15

upper = np.array(json.loads((root / 'src/eye/anatomy.json').read_text())['upper'], float)
margin = np.interp(np.arange(size[0]), upper[:, 0], upper[:, 1])
rows, columns = np.arange(size[1])[:, None], np.arange(size[0])[None]
above = rows < margin[None] - 14
# Beside the inner corner both lids are one skin, so it counts as a whole.
above = above | ((columns < 205) & (rows < 760))

# A strand is almost black next to skin that is not.
around = nd.percentile_filter(light, 75, size=(45, 45))
strand = nd.binary_dilation((light < 0.34 * around) & (light < 0.10), iterations=2)
skin = above & ~strand
# Highlights are gloss, not colour.
colour = linear * np.minimum(1, 0.42 / np.maximum(light, 1e-4))[..., None]


def spread(sigma):
    weight = nd.gaussian_filter(skin.astype(np.float32), sigma)
    return np.stack([nd.gaussian_filter(colour[..., c] * skin, sigma) for c in range(3)], -1), weight


# Fine where there is skin to see, coarser where the lashes hide all of it.
result = np.zeros_like(linear)
total = np.zeros(light.shape, np.float32)
for sigma, trust in ((14, 1.0), (32, 0.12), (80, 0.01), (200, 0.0005)):
    values, weight = spread(sigma)
    result += values * trust
    total += weight * trust
tone = nd.gaussian_filter(result / np.maximum(total, 1e-7)[..., None], (9, 9, 0))


def encode(value):
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * np.maximum(value, 1e-6) ** (1 / 2.4) - 0.055)


coded = encode(tone)
out = Image.fromarray((np.clip(coded, 0, 1) * 255).round().astype('uint8'))
out.resize((627, 353), Image.LANCZOS).save(root / 'public/textures/lid-tone.webp', quality=92, method=6)
print('skin visible above the margin:', round(float(skin.sum() / above.sum()), 2))

# The inner corner once the lashes have gone down with the lid. Their shadow goes
# with them, so only skin that lies in the light counts, and the fold between the
# lid and the nose, traced in the photograph, keeps the two sides apart.
W, H = 800, 780
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
fold = np.interp(np.arange(H), [0, 25, 100, 160, 220, 270, 330, 420, 540, H], [392, 370, 270, 208, 150, 118, 92, 72, 60, 40])[:, None]
part, near = light[:H, :W], around[:H, :W]
tips = (np.abs(part - nd.median_filter(part, 21)) > 0.012) & (X < fold - 4) & (Y > 60)
free = ~nd.binary_dilation(strand[:H, :W], iterations=2) & ~nd.binary_dilation(tips, iterations=3)
sunlit = free & (part > 0.5 * near) & (part > 0.07) & (part < 0.50) & (Y < np.where(X > 130, margin[None, :W] - 150, 470))
sides = []
for mask, limits in ((sunlit & (X > fold + 14), ((26, 1.0), (60, 0.6), (130, 0.05), (260, 0.0005))), (free & (X < fold - 4) & (Y < 640), ((7, 1.0), (18, 0.1), (60, 0.002), (200, 0.00002)))):
    value, total = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
    for sigma, trust in limits:
        value += np.stack([nd.gaussian_filter(linear[:H, :W, c] * mask, sigma) for c in range(3)], -1) * trust
        total += nd.gaussian_filter(mask.astype(np.float32), sigma) * trust
    sides.append(value / np.maximum(total, 1e-9)[..., None])
# Sharp above, lost in the blur of the photograph towards the corner.
step = np.clip((X - fold + 4) / (22 + 0.30 * np.clip(Y - 250, 0, 300)), 0, 1)[..., None]
corner = (np.clip(encode(sides[1] + (sides[0] - sides[1]) * step * step * (3 - 2 * step)), 0, 1) * 255).round().astype('uint8')
Image.fromarray(corner).resize((W // 2, H // 2), Image.LANCZOS).save(root / 'public/textures/corner.webp', quality=92, method=6)
if len(sys.argv) > 1:
    marked = (photo[:H, :W] * 255).astype('uint8')
    marked[sunlit] = (0, 255, 0)
    Image.fromarray(np.concatenate([marked, corner], 1)).save(sys.argv[1])
