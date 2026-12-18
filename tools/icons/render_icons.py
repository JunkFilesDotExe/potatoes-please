"""Draws the app icons for the home screen and the web manifest.

Run from the repository root: python3 tools/icons/render_icons.py
Needs Pillow. Writes PNGs into public/icons/.
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = Path("public/icons")
SUPERSAMPLE = 4

DESK = (36, 28, 23)
DESK_EDGE = (24, 18, 15)
SKIN = (181, 132, 76)
SKIN_SHADE = (140, 98, 54)
OUTLINE = (96, 64, 38)
FLESH = (240, 220, 160)
FLESH_SHADE = (214, 190, 128)
EYE = (82, 54, 32)


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))  # type: ignore[return-value]


def background(size: int) -> Image.Image:
    """A dark desk with a soft light from above, edge to edge."""
    img = Image.new("RGB", (size, size), DESK_EDGE)
    px = img.load()
    cx, cy = size * 0.5, size * 0.32
    reach = size * 0.85
    for y in range(size):
        for x in range(size):
            d = min(1.0, math.hypot(x - cx, y - cy) / reach)
            px[x, y] = lerp(DESK, DESK_EDGE, d * d)
    return img


def potato(size: int, scale: float) -> Image.Image:
    """A tilted potato with one peeled band across it and three eyes, on a transparent layer."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    w, h = size * 0.74 * scale, size * 0.52 * scale
    box = (size / 2 - w / 2, size / 2 - h / 2, size / 2 + w / 2, size / 2 + h / 2)
    stroke = max(2, round(size * 0.018 * scale))

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).ellipse(
        (box[0] + size * 0.02, box[1] + size * 0.05, box[2] + size * 0.02, box[3] + size * 0.05),
        fill=(0, 0, 0, 120),
    )
    layer.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(size * 0.03)))

    body = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(body)
    bdraw.ellipse(box, fill=SKIN)
    # Shade the lower right, leaving a lit crescent at the top left.
    bdraw.rectangle((0, 0, size, size), fill=SKIN_SHADE)
    bdraw.ellipse(
        (box[0] - w * 0.06, box[1] - h * 0.12, box[2] - w * 0.08, box[3] - h * 0.2),
        fill=SKIN,
    )

    # The peeled band: a wide stripe of pale flesh across the middle, clipped to the body.
    band = Image.new("L", (size, size), 0)
    ImageDraw.Draw(band).polygon(
        [
            (box[0] + w * 0.30, box[1] - h * 0.1),
            (box[0] + w * 0.62, box[1] - h * 0.1),
            (box[0] + w * 0.52, box[3] + h * 0.1),
            (box[0] + w * 0.20, box[3] + h * 0.1),
        ],
        fill=255,
    )
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse(box, fill=255)
    band = Image.composite(band, Image.new("L", (size, size), 0), mask)
    flesh = Image.new("RGBA", (size, size), FLESH_SHADE + (255,))
    ImageDraw.Draw(flesh).ellipse(
        (box[0] - w * 0.06, box[1] - h * 0.12, box[2] - w * 0.08, box[3] - h * 0.2),
        fill=FLESH,
    )
    body.paste(flesh, (0, 0), band)

    eye_r = size * 0.026 * scale
    for ex, ey in ((0.16, 0.38), (0.78, 0.30), (0.72, 0.68)):
        x, y = box[0] + w * ex, box[1] + h * ey
        bdraw.ellipse((x - eye_r, y - eye_r * 0.7, x + eye_r, y + eye_r * 0.7), fill=EYE)

    body.putalpha(Image.composite(body.getchannel("A"), Image.new("L", (size, size), 0), mask))
    ImageDraw.Draw(body).ellipse(box, outline=OUTLINE, width=stroke)
    layer.alpha_composite(body.rotate(-18, resample=Image.BICUBIC, center=(size / 2, size / 2)))
    return layer


def render(name: str, size: int, scale: float) -> None:
    big = size * SUPERSAMPLE
    img = background(big).convert("RGBA")
    img.alpha_composite(potato(big, scale))
    img.convert("RGB").resize((size, size), Image.LANCZOS).save(OUT_DIR / name, optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    render("icon-192.png", 192, 1.0)
    render("icon-512.png", 512, 1.0)
    render("apple-touch-icon.png", 180, 1.0)
    # Launchers may crop a maskable icon to a circle 80% wide, so the potato sits further in.
    render("maskable-512.png", 512, 0.78)


if __name__ == "__main__":
    main()
