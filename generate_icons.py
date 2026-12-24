#!/usr/bin/env python3
"""Generate the FlagSmith toolbar icons (blue flag in front of a gear).

Usage:
    pip install Pillow
    python3 generate_icons.py

Writes icon16.png, icon32.png, icon48.png and icon128.png next to this script.
Shapes are drawn on a supersampled canvas and downscaled with Lanczos so edges
stay clean. The 16px and 32px icons drop the gear's small details, which would
otherwise turn to mush at toolbar size.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

SIZES = (16, 32, 48, 128)
SUPERSAMPLE = 16

TILE_TOP = (59, 130, 246)
TILE_BOTTOM = (29, 78, 216)
GEAR = (147, 197, 253, 255)
FLAG = (255, 255, 255, 255)
FLAG_FOLD = (219, 234, 254, 255)


def vertical_gradient(size, top, bottom):
    column = Image.new("RGB", (1, size))
    for y in range(size):
        t = y / max(1, size - 1)
        column.putpixel(
            (0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom))
        )
    return column.resize((size, size))


def gear_polygon(cx, cy, outer, inner, teeth):
    """Outline of a gear with trapezoidal teeth, starting at twelve o'clock."""
    step = 2 * math.pi / teeth
    profile = ((-0.31, inner), (-0.19, outer), (0.19, outer), (0.31, inner))
    points = []
    for tooth in range(teeth):
        centre = tooth * step - math.pi / 2
        for offset, radius in profile:
            angle = centre + offset * step
            points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return points


def draw_icon(size):
    canvas = size * SUPERSAMPLE

    def u(fraction):
        return fraction * canvas

    def box(x0, y0, x1, y1):
        return (u(x0), u(y0), u(x1), u(y1))

    small = size <= 32

    # Rounded blue tile.
    mask = Image.new("L", (canvas, canvas), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, canvas - 1, canvas - 1), radius=u(0.22), fill=255
    )
    icon = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    icon.paste(vertical_gradient(canvas, TILE_TOP, TILE_BOTTOM), (0, 0), mask)

    # Gear, bottom right.
    cx, cy = u(0.68), u(0.69)
    outer = u(0.27 if small else 0.25)
    gear_mask = Image.new("L", (canvas, canvas), 0)
    gear_draw = ImageDraw.Draw(gear_mask)
    gear_draw.polygon(gear_polygon(cx, cy, outer, outer * 0.76, 6 if small else 8), fill=255)
    hole = outer * (0.36 if small else 0.34)
    gear_draw.ellipse((cx - hole, cy - hole, cx + hole, cy + hole), fill=0)
    icon.paste(Image.new("RGBA", (canvas, canvas), GEAR), (0, 0), gear_mask)

    # Flag and pole, top left, on top of the gear.
    draw = ImageDraw.Draw(icon)
    draw.rounded_rectangle(box(0.17, 0.13, 0.26, 0.87), radius=u(0.045), fill=FLAG)
    draw.polygon(
        [
            (u(0.24), u(0.16)),
            (u(0.80), u(0.16)),
            (u(0.67), u(0.32)),
            (u(0.80), u(0.48)),
            (u(0.24), u(0.48)),
        ],
        fill=FLAG,
    )
    if not small:
        draw.polygon(
            [(u(0.26), u(0.42)), (u(0.752), u(0.42)), (u(0.80), u(0.48)), (u(0.26), u(0.48))],
            fill=FLAG_FOLD,
        )

    return icon.resize((size, size), Image.LANCZOS)


def main():
    output_dir = Path(__file__).resolve().parent
    for size in SIZES:
        path = output_dir / f"icon{size}.png"
        draw_icon(size).save(path, optimize=True)
        print(f"wrote {path.name}")


if __name__ == "__main__":
    main()
