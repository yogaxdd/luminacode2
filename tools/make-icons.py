#!/usr/bin/env python3
"""Generate LuminaCode app icons (PNG + ICO) with PIL.

Logo: rounded square, blue gradient (#0078D4 -> #4DAAFC), white bold "L",
small 4-point sparkle at top-right (the "lumen" dot). Same mark as the
in-app SVG logo (see src/main.js logoSvg()).
"""
from PIL import Image, ImageDraw

OUT = "/home/hatch/workspace/luminacode2/src-tauri/icons"

def make_base(size=512):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    # vertical gradient
    top = (0, 120, 212)
    bot = (77, 170, 252)
    grad = Image.new("RGBA", (size, size))
    gd = ImageDraw.Draw(grad)
    for y in range(size):
        t = y / max(size - 1, 1)
        c = tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)) + (255,)
        gd.line([(0, y), (size, y)], fill=c)
    # rounded-square mask
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    s = size / 512.0
    # white "L": vertical bar + bottom bar
    d.polygon([(96*s, 82*s), (150*s, 82*s), (150*s, 372*s), (398*s, 372*s),
               (398*s, 428*s), (96*s, 428*s)], fill=(255, 255, 255, 255))
    # sparkle (4-point star) top-right
    cx, cy, r = 392*s, 108*s, 34*s
    d.polygon([(cx, cy - r), (cx + r*0.28, cy - r*0.28), (cx + r, cy),
               (cx + r*0.28, cy + r*0.28), (cx, cy + r), (cx - r*0.28, cy + r*0.28),
               (cx - r, cy), (cx - r*0.28, cy - r*0.28)], fill=(255, 255, 255, 255))
    return img

base = make_base(512)
for name, sz in [("512x512.png", 512), ("256x256.png", 256),
                 ("128x128.png", 128), ("128x128@2x.png", 256),
                 ("32x32.png", 32), ("icon.png", 512)]:
    im = base if sz == 512 else base.resize((sz, sz), Image.LANCZOS)
    im.save(f"{OUT}/{name}")
    print("wrote", name, im.size)
# .ico multi-size
base.save(f"{OUT}/icon.ico", sizes=[(16, 16), (32, 32), (48, 48), (256, 256)])
print("wrote icon.ico")
