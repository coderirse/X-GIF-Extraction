#!/usr/bin/env python3
"""Generate the extension icons (16/32/48/128 px) with Pillow.

Usage: python tools/generate_icons.py
"""

from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "icons"
SIZES = (16, 32, 48, 128)
TOP_COLOR = (29, 155, 240)
BOTTOM_COLOR = (124, 58, 237)


def find_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts" / "arialbd.ttf",
        Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts" / "segoeuib.ttf",
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
        Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
        Path("/Library/Fonts/Arial Bold.ttf"),
    ]
    for candidate in candidates:
        if candidate.is_file():
            try:
                return ImageFont.truetype(str(candidate), size)
            except OSError:
                continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10.1
        return ImageFont.load_default()


def build_master() -> Image.Image:
    size = 1024
    gradient = Image.new("RGB", (size, size), TOP_COLOR)
    draw_grad = ImageDraw.Draw(gradient)
    for y in range(size):
        t = y / (size - 1)
        color = tuple(round(TOP_COLOR[i] * (1 - t) + BOTTOM_COLOR[i] * t) for i in range(3))
        draw_grad.line([(0, y), (size - 1, y)], fill=color)

    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, size - 1, size - 1], radius=int(size * 0.23), fill=255
    )
    icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    icon.paste(gradient, (0, 0), mask)

    # Soft highlight in the top-left corner.
    highlight = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(highlight).ellipse(
        [-int(size * 0.35), -int(size * 0.55), int(size * 0.75), int(size * 0.35)],
        fill=(255, 255, 255, 34),
    )
    icon = Image.alpha_composite(icon, Image.composite(highlight, Image.new("RGBA", (size, size), (0, 0, 0, 0)), mask))

    text = "GIF"
    font = find_font(int(size * 0.37))
    draw = ImageDraw.Draw(icon)
    bbox = draw.textbbox((0, 0), text, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    x = (size - text_w) / 2 - bbox[0]
    y = (size - text_h) / 2 - bbox[1] - int(size * 0.005)
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text((x, y + int(size * 0.022)), text, font=font, fill=(0, 0, 0, 70))
    icon = Image.alpha_composite(icon, shadow)
    ImageDraw.Draw(icon).text((x, y), text, font=font, fill=(255, 255, 255, 255))
    return icon


def main() -> int:
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    master = build_master()
    for size in SIZES:
        resized = master.resize((size, size), Image.Resampling.LANCZOS)
        out = ICON_DIR / f"icon{size}.png"
        resized.save(out, format="PNG", optimize=True)
        print(f"wrote {out} ({out.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
