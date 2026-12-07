#!/usr/bin/env python3
"""Synthetic test product image (a drawn jacket silhouette). Not a real product photo."""
import sys
from PIL import Image, ImageDraw

def make(path):
    im = Image.new("RGBA", (800, 1000), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((180, 120, 620, 900), radius=80, fill=(40, 52, 70, 255))
    for y in range(200, 880, 110):
        d.line((190, y, 610, y), fill=(70, 86, 110, 255), width=10)
    d.rounded_rectangle((60, 180, 220, 780), radius=70, fill=(40, 52, 70, 255))
    d.rounded_rectangle((580, 180, 740, 780), radius=70, fill=(40, 52, 70, 255))
    d.ellipse((300, 40, 500, 200), fill=(200, 180, 150, 255))
    d.line((400, 200, 400, 890), fill=(150, 150, 150, 255), width=6)
    im.save(path)

if __name__ == "__main__":
    make(sys.argv[1])
