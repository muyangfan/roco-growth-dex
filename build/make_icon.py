#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate build/icon.ico from an original, hand-drawn pet sprite (no game assets).

Run: python build/make_icon.py
Requires Pillow. The source is drawn procedurally at 4x resolution for smooth downscaling.
"""
import os
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icon.ico')
S = 4                      # supersample factor
N = 256 * S                # 1024x1024 master


def ellipse(d, box, fill, outline=None, width=1):
    d.ellipse([v * S for v in box], fill=fill, outline=outline, width=width * S)


def polygon(d, pts, fill):
    d.polygon([(x * S, y * S) for x, y in pts], fill=fill)


def main():
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Rounded badge background
    d.rounded_rectangle([8 * S, 8 * S, 248 * S, 248 * S], radius=56 * S,
                        fill=(28, 62, 108, 255), outline=(126, 190, 238, 255), width=5 * S)
    # Soft inner glow
    glow = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    ellipse(gd, [30, 30, 226, 226], fill=(92, 158, 218, 90))
    glow = glow.filter(ImageFilter.GaussianBlur(18 * S))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)

    # Ears
    polygon(d, [(78, 92), (62, 36), (112, 76)], fill=(120, 196, 246, 255))
    polygon(d, [(178, 92), (194, 36), (144, 76)], fill=(120, 196, 246, 255))
    polygon(d, [(80, 86), (72, 54), (103, 78)], fill=(214, 240, 255, 255))
    polygon(d, [(176, 86), (184, 54), (153, 78)], fill=(214, 240, 255, 255))

    # Body
    ellipse(d, [52, 70, 204, 212], fill=(150, 211, 250, 255),
            outline=(232, 248, 255, 255), width=4 * S)
    ellipse(d, [70, 96, 186, 206], fill=(208, 236, 255, 255))

    # Eyes
    ellipse(d, [90, 118, 116, 148], fill=(24, 44, 78, 255))
    ellipse(d, [140, 118, 166, 148], fill=(24, 44, 78, 255))
    ellipse(d, [97, 123, 105, 132], fill=(255, 255, 255, 255))
    ellipse(d, [147, 123, 155, 132], fill=(255, 255, 255, 255))

    # Cheeks and smile
    ellipse(d, [78, 146, 96, 157], fill=(250, 158, 172, 190))
    ellipse(d, [160, 146, 178, 157], fill=(250, 158, 172, 190))
    d.arc([112, 142, 144, 166], start=15, end=165, fill=(60, 92, 138, 255), width=3 * S)

    # Little star above the head
    cx, cy, ro, ri = 128, 46, 20, 9
    pts = []
    for i in range(10):
        a = -3.141592653589793 / 2 + i * 3.141592653589793 / 5
        r = ro if i % 2 == 0 else ri
        pts.append((cx + r * __import__('math').cos(a), cy + r * __import__('math').sin(a)))
    polygon(d, pts, fill=(255, 214, 92, 255))

    master = img.resize((256, 256), Image.LANCZOS)
    master.save(OUT, format='ICO',
                sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
