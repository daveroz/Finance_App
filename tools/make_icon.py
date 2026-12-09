"""The trip planner's app icon, in the driver-display style the app is drawn in: on black, an upright travel case drawn
in one light grey line (its pull handle up, two square wheels), the display's clay line across it, as under the plan's
total, and the light's small bright point at the top of the handle, as when the display starts up and a point of light
runs along each frame. Square ends and square corners, one colour.

Writes the adaptive icon's two layers, the legacy icons and the themed icon's silhouette
(drawable/ic_launcher_monochrome.xml) into the given res directory, the web app's icons into the given assets
directory, and a preview:

    python3 tools/make_icon.py android/app/src/main/res assets <preview.png>

Everything is placed on the adaptive icon's 108 dp grid; launchers show about the middle 72 dp, and the mark keeps
inside the 66 dp safe circle."""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

LINE = (0xF2, 0xF2, 0xF2)      # the line the case is drawn in
CLAY = (0xC1, 0x8B, 0x68)      # the accent
POINT = (0xFF, 0xFF, 0xFF)     # the light's point
BACK = (0x00, 0x00, 0x00)
W = 3.2                        # the line's width, dp

CASE = (40, 42, 68, 74)                         # the case's frame, on the line's middle: left, top, right, bottom
HANDLE = [(48, 42), (48, 30), (60, 30), (60, 42)]
WHEELS = [(42, 75.6, 47, 79.6), (61, 75.6, 66, 79.6)]
BAR = (46, 61, 62, 64.2)                        # the clay line
LIGHT = (60, 30)                                # where the light's point is
POINT_R, GLOW = 2.4, 3.3                        # its radius, and its glow's spread (dp)


def polyline_rects(points, w):
    """An open line of straight runs, square-ended and square-cornered, as rectangles."""
    h = w / 2
    out = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        out.append((min(x0, x1) - h, min(y0, y1) - h, max(x0, x1) + h, max(y0, y1) + h))
    return out


def frame_rects(box, w):
    """A rectangle's frame, the line centred on its edge, as four rectangles."""
    l, t, r, b = box
    h = w / 2
    return [(l - h, t - h, r + h, t + h), (l - h, b - h, r + h, b + h), (l - h, t - h, l + h, b + h), (r - h, t - h, r + h, b + h)]


def layers():
    """Each colour's shapes, as rectangles on the 108 grid."""
    line = frame_rects(CASE, W) + polyline_rects(HANDLE, W) + WHEELS
    return [(LINE, line), (CLAY, [BAR])]


def render(px, view=(0, 0, 108, 108), background=None, shape=None, glow=True):
    """The icon at px by px, showing `view` of the 108 grid; on `background` (else clear), cut to `shape`
    ('circle' or a corner radius as a fraction of the side), drawn four times over and scaled down."""
    ss = 4
    n = px * ss
    vx, vy, vw, vh = view[0], view[1], view[2] - view[0], view[3] - view[1]
    k = n / vw

    def tr(r):
        return [(r[0] - vx) * k, (r[1] - vy) * k, (r[2] - vx) * k - 1, (r[3] - vy) * k - 1]

    img = Image.new('RGBA', (n, n), background + (255,) if background else (0, 0, 0, 0))
    for colour, rects in layers():
        mask = Image.new('L', (n, n), 0)
        d = ImageDraw.Draw(mask)
        for r in rects:
            d.rectangle(tr(r), fill=255)
        img.paste(Image.new('RGBA', (n, n), colour + (255,)), (0, 0), mask)
    img = img.resize((px, px), Image.LANCZOS)

    # the light's point, with its glow
    a = np.asarray(img).astype(np.float32) / 255.0
    yy, xx = np.mgrid[0:px, 0:px].astype(np.float32) + 0.5
    s = px / vw
    lx, ly = (LIGHT[0] - vx) * s, (LIGHT[1] - vy) * s
    d = np.hypot(xx - lx, yy - ly) / s                    # distance in dp
    core = np.clip((POINT_R - d) * s + 0.5, 0, 1)        # the point, its edge smoothed over a pixel
    halo = 0.85 * np.exp(-(d / GLOW) ** 2) if glow else np.zeros_like(d)
    cover = np.clip(core + halo * (1 - core), 0, 1)
    rgb, alpha = a[..., :3], a[..., 3]
    pt = np.array(POINT, np.float32) / 255.0
    out_a = cover + alpha * (1 - cover)
    out_rgb = (pt * cover[..., None] + rgb * alpha[..., None] * (1 - cover[..., None])) / np.maximum(out_a[..., None], 1e-6)
    a = np.dstack([out_rgb, out_a])

    if shape is not None:
        cut = Image.new('L', (px * ss, px * ss), 0)
        dc = ImageDraw.Draw(cut)
        if shape == 'circle':
            dc.ellipse([0, 0, px * ss - 1, px * ss - 1], fill=255)
        else:
            dc.rounded_rectangle([0, 0, px * ss - 1, px * ss - 1], radius=shape * px * ss, fill=255)
        a[..., 3] *= np.asarray(cut.resize((px, px), Image.LANCZOS)).astype(np.float32) / 255.0
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def monochrome_xml():
    """The themed icon's silhouette: the same shapes in one colour, without the glow."""
    def rect_path(r):
        l, t, rr, b = (round(v, 2) for v in r)
        return f'M{l},{t}H{rr}V{b}H{l}Z'
    paths = ''.join(rect_path(r) for _, rects in layers() for r in rects)
    x, y = LIGHT
    dot = f'M{x - POINT_R},{y}a{POINT_R},{POINT_R} 0,1 1,{2 * POINT_R},0a{POINT_R},{POINT_R} 0,1 1,{-2 * POINT_R},0z'
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!-- The themed-icon silhouette (generated by tools/make_icon.py): the travel case in line, its clay line solid and the
     light's point at the top of its handle -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#FFFFFFFF" android:pathData="{paths}{dot}" />
</vector>
'''


def main():
    res, assets = sys.argv[1], sys.argv[2]
    preview = sys.argv[3] if len(sys.argv) > 3 else None
    for dpi, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
        folder = os.path.join(res, f'mipmap-{dpi}')
        os.makedirs(folder, exist_ok=True)
        fg = round(108 * k)
        render(fg).save(os.path.join(folder, 'ic_launcher_foreground.png'))
        Image.new('RGB', (fg, fg), BACK).save(os.path.join(folder, 'ic_launcher_background.png'))
        legacy = round(48 * k)
        render(legacy, (18, 18, 90, 90), BACK, 0.22).save(os.path.join(folder, 'ic_launcher.png'))
        render(legacy, (18, 18, 90, 90), BACK, 'circle').save(os.path.join(folder, 'ic_launcher_round.png'))
    os.makedirs(os.path.join(res, 'drawable'), exist_ok=True)
    with open(os.path.join(res, 'drawable', 'ic_launcher_monochrome.xml'), 'w') as f:
        f.write(monochrome_xml())
    os.makedirs(assets, exist_ok=True)
    for px in (192, 512):
        render(px, (18, 18, 90, 90), BACK, 0.22).save(os.path.join(assets, f'icon-{px}.png'))
    render(512, (0, 0, 108, 108), BACK).save(os.path.join(assets, 'icon-maskable-512.png'))
    if preview:
        sheet = Image.new('RGBA', (1000, 400), (34, 34, 34, 255))
        sheet.alpha_composite(render(300, (18, 18, 90, 90), BACK, 'circle'), (40, 50))
        sheet.alpha_composite(render(300, (18, 18, 90, 90), BACK, 0.25), (370, 50))
        sheet.alpha_composite(render(96, (18, 18, 90, 90), BACK, 'circle'), (720, 50))
        sheet.alpha_composite(render(72, (18, 18, 90, 90), BACK, 'circle'), (832, 62))
        sheet.alpha_composite(render(48, (18, 18, 90, 90), BACK, 'circle'), (920, 74))
        sheet.save(preview)


if __name__ == '__main__':
    main()
