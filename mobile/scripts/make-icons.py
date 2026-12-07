"""Generate the PresensiLab app icon and splash image (DESIGN "Stempel" style).

A rubber stamp: "PL" in Archivo Black inside a double rounded border, riso blue (#0078BF)
on newsprint (#F4EFE4), slightly rotated, with ink gaps like a real stamp impression.

Run from mobile/ after `npm install` (the font comes from @expo-google-fonts/archivo-black):
    python scripts/make-icons.py
Needs Pillow. Writes into assets/images/. Output is deterministic (fixed random seed).
"""

import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "images"
FONT = ROOT / "node_modules/@expo-google-fonts/archivo-black/400Regular/ArchivoBlack_400Regular.ttf"

BLUE = (0x00, 0x78, 0xBF)
NEWSPRINT = (0xF4, 0xEF, 0xE4)
WHITE = (0xFF, 0xFF, 0xFF)

SS = 4  # supersampling factor
SIZE = 1024
ROTATE_DEG = -6


def stamp_mask(px: int) -> Image.Image:
    """Grayscale mask (255 = ink) of the stamp, px x px, before rotation."""
    big = px * SS
    mask = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(mask)

    outer = int(big * 0.06)
    d.rounded_rectangle(
        [outer, outer, big - outer, big - outer],
        radius=int(big * 0.14),
        outline=255,
        width=int(big * 0.06),
    )
    inner = int(big * 0.165)
    d.rounded_rectangle(
        [inner, inner, big - inner, big - inner],
        radius=int(big * 0.08),
        outline=255,
        width=int(big * 0.02),
    )

    font = ImageFont.truetype(str(FONT), int(big * 0.40))
    text = "PL"
    left, top, right, bottom = d.textbbox((0, 0), text, font=font)
    w, h = right - left, bottom - top
    d.text(((big - w) / 2 - left, (big - h) / 2 - top), text, font=font, fill=255)

    # Ink gaps: small irregular specks where the stamp did not print.
    rng = random.Random(7)
    gaps = Image.new("L", (big, big), 0)
    g = ImageDraw.Draw(gaps)
    for _ in range(int(px * 0.9)):
        x, y = rng.uniform(0, big), rng.uniform(0, big)
        r = rng.uniform(big * 0.002, big * 0.007)
        g.ellipse([x - r, y - r, x + r * rng.uniform(0.6, 1.6), y + r], fill=255)
    gaps = gaps.filter(ImageFilter.GaussianBlur(SS))
    mask = ImageChops.subtract(mask, gaps)

    mask = mask.rotate(ROTATE_DEG, resample=Image.BICUBIC, expand=False)
    return mask.resize((px, px), Image.LANCZOS)


def mark(px: int, color) -> Image.Image:
    layer = Image.new("RGBA", (px, px), color + (0,))
    layer.putalpha(stamp_mask(px))
    return layer


def centered(canvas: Image.Image, fraction: float, color) -> Image.Image:
    px = int(SIZE * fraction)
    m = mark(px, color)
    canvas.alpha_composite(m, ((SIZE - px) // 2, (SIZE - px) // 2))
    return canvas


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # Legacy/full icon: the mark on newsprint.
    centered(Image.new("RGBA", (SIZE, SIZE), NEWSPRINT + (255,)), 0.80, BLUE).save(OUT / "icon.png")

    # Adaptive icon (108 dp canvas, launcher masks may crop to the inner 66%): keep the
    # rotated mark inside that safe zone.
    centered(Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), 0.50, BLUE).save(OUT / "android-icon-foreground.png")
    Image.new("RGBA", (SIZE, SIZE), NEWSPRINT + (255,)).save(OUT / "android-icon-background.png")
    # Themed (monochrome) icon: Android tints the alpha, so white on transparent.
    centered(Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), 0.50, WHITE).save(OUT / "android-icon-monochrome.png")

    # Splash image on the newsprint splash background (app.json expo-splash-screen).
    centered(Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), 0.96, BLUE).save(OUT / "splash-icon.png")
    print("Wrote", ", ".join(p.name for p in sorted(OUT.glob("*.png"))))


if __name__ == "__main__":
    main()
