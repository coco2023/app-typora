"""Generate the App Typora icon (PNG + multi-size ICO) with Pillow.

The artwork is deliberately simple and dependency-free: a rounded gradient tile,
a white Markdown "M", and a small down arrow. It is generated at 1024 px and
downsampled to keep the edges smooth at small icon sizes.
"""
from __future__ import annotations

import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
os.makedirs(ASSETS, exist_ok=True)
SIZE = 1024


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def build() -> Image.Image:
    # Diagonal gradient: blue -> violet.
    start = (37, 99, 235)
    end = (124, 58, 237)
    gradient = Image.new("RGB", (SIZE, SIZE))
    px = gradient.load()
    for y in range(SIZE):
        for x in range(SIZE):
            t = (x + y) / (2 * (SIZE - 1))
            # Soft diagonal bands, evaluated per row/column for a subtle sheen.
            t = min(1.0, max(0.0, t))
            px[x, y] = tuple(int(lerp(start[i], end[i], t)) for i in range(3))
    icon = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    icon.paste(gradient, (0, 0), rounded_mask(SIZE, 228))

    draw = ImageDraw.Draw(icon)
    # Subtle top highlight.
    highlight = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    hd = ImageDraw.Draw(highlight)
    hd.ellipse((-320, -820, 1344, 520), fill=(255, 255, 255, 34))
    icon.alpha_composite(Image.composite(highlight, Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), rounded_mask(SIZE, 228)))

    white = (255, 255, 255, 255)
    # The "M": a Markdown/Down-style mark, drawn with round caps and joins.
    m_points = [(214, 744), (214, 320), (438, 586), (662, 320), (662, 744)]
    width = 88
    draw.line(m_points, fill=white, width=width, joint="curve")
    for p in m_points:
        draw.ellipse((p[0] - width // 2, p[1] - width // 2, p[0] + width // 2, p[1] + width // 2), fill=white)

    # A compact down arrow to echo Markdown's "M↓".
    arrow_x = 832
    arrow_top, arrow_bottom = 446, 748
    draw.line([(arrow_x, arrow_top), (arrow_x, arrow_bottom)], fill=white, width=72)
    draw.line([(arrow_x - 104, arrow_bottom - 98), (arrow_x, arrow_bottom), (arrow_x + 104, arrow_bottom - 98)], fill=white, width=72, joint="curve")
    for p in [(arrow_x, arrow_bottom - 98), (arrow_x - 104, arrow_bottom - 98), (arrow_x + 104, arrow_bottom - 98), (arrow_x, arrow_bottom)]:
        draw.ellipse((p[0] - 32, p[1] - 32, p[0] + 32, p[1] + 32), fill=white)

    return icon


def main() -> None:
    icon = build()
    png_path = os.path.join(ASSETS, "icon.png")
    ico_path = os.path.join(ASSETS, "icon.ico")
    icon.resize((512, 512), Image.LANCZOS).save(png_path, "PNG")
    icon.save(ico_path, format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print(f"wrote {png_path}")
    print(f"wrote {ico_path}")


if __name__ == "__main__":
    main()
