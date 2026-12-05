"""The trip planner's app icon, drawn the way Worldly's is (daveroz/widget-app, tools/make_icon.py, 2.60): a crystal
sphere on deep space with the planner's mark in it, in Nova's materials. Worldly holds a widget (three glass tiles and a
fourth lit); the planner holds a suitcase: the case and its handle cut in clear glass with its two straps grooved in,
and a luggage tag at its corner, turned 45 degrees and lit solid in the ice light, which spills onto the case's edges
beside it. The same transparent bevelled crystal, the icy glint at the top left with its anamorphic streak, the warm
one at the bottom right with halation, haze, a few out-of-focus specks and film grain. Writes the adaptive icon's two
layers, the legacy icons and the themed icon's silhouette (drawable/ic_launcher_monochrome.xml) into the given res
directory, the web app's icons into the given assets directory, and a preview.

    python3 tools/make_icon.py android/app/src/main/res assets <preview.png>"""
import sys, os
import numpy as np
from PIL import Image

S = 1024                       # the adaptive icon's 108 dp canvas
cx = cy = S / 2
R = 0.255 * S                  # the sphere (inside the 66 dp safe zone)
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) + 0.5
dx, dy = xx - cx, yy - cy
d = np.hypot(dx, dy)
th = np.arctan2(dy, dx)
rng = np.random.default_rng(20251125)

ICE = np.array([0.80, 0.90, 1.00]); WHITE = np.ones(3); WARM = np.array([1.0, 0.63, 0.31])
HAL = np.array([1.0, 0.35, 0.18]); STREAK = np.array([0.55, 0.78, 1.0])
KEY = np.array([0x8F, 0xCB, 0xFF]) / 255.0       # Nova's light at rest
KEY_DEEP = np.array([0x2F, 0x7F, 0xE8]) / 255.0
KEY_HOT = np.array([0xE9, 0xF6, 0xFF]) / 255.0

# the suitcase's proportions, in radii of the ball (y grows downwards); the whole mark is moved into the middle below
CASE = (0.0, 0.11, 0.57, 0.37, 0.14)        # the case: middle x, y, half width, half height, corner
HANDLE = (0.0, -0.335, 0.19, 0.125, 0.08)   # the handle's rounded box (only its top shows above the case)
HANDLE_W = 0.065                            # the handle's thickness
STRAPS = (-0.30, 0.30)                      # the straps' x
STRAP_W = 0.05                              # a strap's width
TAG = (0.52, -0.27, 0.17, 0.055)            # the lit tag: middle x, y, half side, corner (turned 45 degrees)
HOLE = 0.035                                # the tag's punched hole, near its top corner

def g(v, s):
    return np.exp(-(v / s) ** 2)

def blur(a, s):
    """About a gaussian of sigma s: three box blurs, along both axes."""
    r = max(1, int(s * 0.9))
    out = a.copy()
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(out, [(r + 1, r) if i == ax else (0, 0) for i in range(out.ndim)], mode='edge'), axis=ax)
            hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + out.shape[ax]), axis=ax)
            lo = np.take(c, np.arange(0, out.shape[ax]), axis=ax)
            out = (hi - lo) / (2 * r + 1)
    return out

def col(mask, colour):
    return mask[..., None] * colour[None, None, :]

def box_sdf(x0, y0, hx, hy, r, turn=0.0):
    """Signed distance (pixels) to a rounded rectangle round (x0, y0), half hx by hy, turned by `turn`: negative inside."""
    px, py = xx - x0, yy - y0
    if turn:
        c, s = np.cos(turn), np.sin(turn)
        px, py = c * px + s * py, -s * px + c * py
    qx, qy = np.abs(px) - hx + r, np.abs(py) - hy + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

def fill(sdf):
    return np.clip(0.5 - sdf, 0, 1)

# ---------------------------------------------------------------- the background: deep space, haze, specks, grain
bg = np.zeros((S, S, 3), np.float32) + np.array([0.016, 0.021, 0.034])
bg += col(np.exp(-((dx / (0.62 * S)) ** 2 + ((dy + 0.06 * S) / (0.55 * S)) ** 2)), np.array([0.05, 0.065, 0.095]))
bg += col(np.exp(-(((dx - 0.22 * S) / (0.3 * S)) ** 2 + ((dy - 0.24 * S) / (0.3 * S)) ** 2)), np.array([0.045, 0.026, 0.014]))
specks = np.zeros((S, S, 3), np.float32)
for i in range(22):
    px, py = rng.uniform(0.06, 0.94, 2) * S
    rad = rng.uniform(2.5, 10)
    c = ICE if rng.random() < 0.6 else WARM
    specks += col(g(np.hypot(xx - px, yy - py), rad) * rng.uniform(0.04, 0.14), c)
bg += specks

# ---------------------------------------------------------------- the crystal sphere
inside = np.clip(R - d + 0.5, 0, 1)                      # anti-aliased disc
diag = (dx + dy) / (2 * R)                               # -1 at the top left, +1 at the bottom right
body = col(inside, np.array([0.0, 0.0, 0.0]))
glass = np.array([0.12, 0.15, 0.21])[None, None, :] * (1 - (diag[..., None] + 1) / 2) \
        + np.array([0.026, 0.03, 0.045])[None, None, :] * ((diag[..., None] + 1) / 2)
body_a = 0.9 * inside
light = np.zeros((S, S, 3), np.float32)
# the room reflected in it: a soft band across its upper left, and a warm glow inside its lower right
perp = (dx - dy) / (2 * R)
band = g(diag + 0.48, 0.13) * np.clip(1 - np.abs(perp) * 1.4, 0, 1) * inside
light += col(band * 0.06, ICE)
light += col(g(np.hypot(dx - 0.42 * R, dy - 0.42 * R), 0.5 * R) * inside * 0.09, WARM)
# the bevel: its outer edge and a fainter inner one, lit icy towards the top left and warm towards the bottom right
w_ice = np.clip(np.cos(th + 0.75 * np.pi), 0, 1) ** 3
w_warm = np.clip(np.cos(th - 0.25 * np.pi), 0, 1) ** 4
bev = 0.11 * R
edge = g(d - R + 1.6, 2.8)
inner = g(d - (R - bev), 2.0) * 0.55
thick = np.clip((d - (R - bev)) / bev, 0, 1) * inside
rimcol = col(0.34 + 1.3 * w_ice, ICE) + col(1.05 * w_warm, WARM)
light += rimcol * (edge + inner)[..., None]
light += rimcol * (thick ** 2 * 0.22)[..., None]   # the bevel's polished slope, brightest at the edge
# ---------------------------------------------------------------- the suitcase: cut in clear glass, its tag lit
post = []   # (mask, colour) laid over the toned picture: the light, solid
lit = np.clip(0.3 + 0.7 * (-(dx + dy) / (1.4 * R) + 0.35), 0.15, 1)   # how much a cut faces the light (top left)
# the mark's extent, to put its middle in the middle of the ball
tag_reach = (TAG[2] - TAG[3]) * np.sqrt(2) + TAG[3]
x_lo, x_hi = CASE[0] - CASE[2], TAG[0] + tag_reach
y_lo, y_hi = min(HANDLE[1] - HANDLE[3] - HANDLE_W / 2, TAG[1] - tag_reach), CASE[1] + CASE[3]
ox, oy = cx - (x_lo + x_hi) / 2 * R, cy - (y_lo + y_hi) / 2 * R
at = lambda x, y: (ox + x * R, oy + y * R)    # a point of the mark, in pixels

case_x, case_y = at(CASE[0], CASE[1])
case_sdf = box_sdf(case_x, case_y, CASE[2] * R, CASE[3] * R, CASE[4] * R)
hx, hy = at(HANDLE[0], HANDLE[1])
ring = np.abs(box_sdf(hx, hy, HANDLE[2] * R, HANDLE[3] * R, HANDLE[4] * R)) - HANDLE_W * R / 2
case_top = case_y - CASE[3] * R
handle_sdf = np.maximum(ring, yy - (case_top - 0.035 * R))          # only above the case, with a hair of a gap
glass_sdf = np.minimum(case_sdf, handle_sdf)
cut = fill(glass_sdf)
lx, ly = at(TAG[0], TAG[1])                                            # the lit tag
# the faces: deeper glass, a faint frost; the light beside them spills onto the edges that face it
spill = np.exp(-np.hypot(xx - lx, yy - ly) / (0.30 * R))
glass = glass * (1 - 0.25 * cut[..., None])
light += col(cut * (0.03 + 0.05 * lit), ICE) + col(cut * spill * 0.05, KEY)
# the cuts' lit edges, brightest where they face the light (top left), and the bevel's other face inside
light += col(g(glass_sdf, 1.6) * (0.36 + 0.72 * lit), ICE) + col(g(glass_sdf, 1.5) * spill * 0.8, KEY)
light += col(g(glass_sdf + 4.5, 1.6) * 0.18 * lit, ICE)
glass = glass * (1 - 0.35 * g(glass_sdf - 3.0, 2.0)[..., None])
# the straps: grooves down the case, their edges catching the light
in_case = fill(case_sdf + 5.0)
straps_sdf = np.minimum.reduce([box_sdf(at(sx, CASE[1])[0], case_y, STRAP_W * R / 2, CASE[3] * R + 10, 0) for sx in STRAPS])
light += col(g(straps_sdf, 1.4) * in_case * (0.22 + 0.5 * lit), ICE) + col(g(straps_sdf, 1.4) * in_case * spill * 0.5, KEY)
glass = glass * (1 - 0.3 * (fill(straps_sdf) * in_case)[..., None])
# the tag: solid in the light, hotter towards its top left edge, deeper towards its bottom right, a paler rim, a hole
lamp_sdf = box_sdf(lx, ly, TAG[2] * R, TAG[2] * R, TAG[3] * R, np.pi / 4)
hole_x, hole_y = lx, ly - (tag_reach - 0.075) * R
hole_sdf = np.hypot(xx - hole_x, yy - hole_y) - HOLE * R
lamp = fill(np.maximum(lamp_sdf, -hole_sdf))
tf = np.clip(((xx - lx) + (yy - ly)) / np.sqrt(2) / (2 * TAG[2] * R) + 0.5, 0, 1)   # 0 at its top left edge, 1 at its bottom right
lamp_col = KEY[None, None, :] * (1 - 0.5 * tf[..., None]) + KEY_DEEP[None, None, :] * (0.5 * tf[..., None])
lamp_col = lamp_col * 0.84 + KEY_HOT[None, None, :] * 0.16 * g(tf, 0.3)[..., None]
rim = (np.maximum(g(lamp_sdf + 2.6, 1.7), g(hole_sdf - 2.2, 1.5) * 0.8) * (0.25 + 0.75 * (1 - tf)))[..., None]
lamp_col = lamp_col * (1 - rim) + KEY_HOT[None, None, :] * rim
post.append((lamp, np.clip(lamp_col, 0, 1)))
light += blur(col(lamp, KEY), 12) * 0.42 + blur(col(lamp, KEY_DEEP), 34) * 0.36
# the crystal catches it: the bevel near it, faintly
light += col((edge + inner + thick ** 2 * 0.3) * np.exp(-np.hypot(xx - lx, yy - ly) / (0.9 * R)) * 0.35, KEY)

# ---------------------------------------------------------------- the glints
def star(x0, y0, core, halo, spikes_h, spikes_v, tint, halo_col, strength):
    out = np.zeros((S, S, 3), np.float32)
    rr = np.hypot(xx - x0, yy - y0)
    out += col(g(rr, core) * 2.2 * strength, WHITE)
    out += col(g(rr, halo) * 0.55 * strength, halo_col)
    out += col(g(rr, halo * 3.4) * 0.12 * strength, halo_col)
    ax, ay = np.abs(xx - x0), np.abs(yy - y0)
    out += col(g(yy - y0, 1.6) * np.exp(-ax / spikes_h) * 0.9 * strength, tint)
    out += col(g(xx - x0, 1.4) * np.exp(-ay / spikes_v) * 0.6 * strength, halo_col)
    return out
k = 0.7071
ix, iy = cx - R * k, cy - R * k
wx, wy = cx + R * k, cy + R * k
glints = star(ix, iy, 6, 28, 270, 55, STREAK, ICE, 1.0)
glints += col(g(yy - iy, 2.2) * np.exp(-np.abs(xx - ix) / 640) * 0.22, STREAK)   # the anamorphic streak
glints += star(wx, wy, 6, 26, 180, 42, WARM, WARM, 0.85)
glints += col(g(np.hypot(xx - wx, yy - wy) - 58, 13) * 0.07, HAL)                 # halation round the warm one
glints += col(g(np.hypot(xx - wx, yy - wy), 95) * 0.08, WARM)
light += glints

# bloom: the brightest light spreads a little into the haze
lum = light.max(axis=2)
light += blur(light * np.clip(lum - 0.6, 0, None)[..., None], 18) * 0.6

# ---------------------------------------------------------------- the two layers, legacy icons, preview
def tone(x):
    return 1 - np.exp(-1.3 * x)

grain = rng.normal(0, 1, (S, S)).astype(np.float32)
bg_t = tone(bg) + grain[..., None] * 0.011
fg_p = glass * body_a[..., None] + light                     # premultiplied light over the glass
fg_p = tone(fg_p) + grain[..., None] * 0.008 * inside[..., None]
lightness = np.clip(tone(light).max(axis=2), 0, 1)
fg_a = np.clip(body_a + (1 - body_a) * lightness, 0, 1)
for m, c in post:                                            # the solid light, over the ball
    fg_p = fg_p * (1 - m[..., None]) + c * m[..., None]
    fg_a = fg_a * (1 - m) + m

def chroma(img, amt=0.0022):
    """A touch of colour fringe: red a hair outward, blue a hair inward, from the centre."""
    out = img.copy()
    for ch, s in ((0, 1 + amt), (2, 1 - amt)):
        sx = np.clip(cx + (xx - cx) / s - 0.5, 0, S - 1.001)
        sy = np.clip(cy + (yy - cy) / s - 0.5, 0, S - 1.001)
        x0, y0 = sx.astype(int), sy.astype(int)
        fx, fy = sx - x0, sy - y0
        a = img[..., ch]
        out[..., ch] = (a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x0 + 1] * fx * (1 - fy)
                        + a[y0 + 1, x0] * (1 - fx) * fy + a[y0 + 1, x0 + 1] * fx * fy)
    return out

fg_p = chroma(fg_p)
comp = bg_t * (1 - fg_a[..., None]) + fg_p
def img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
fg_c = np.where(fg_a[..., None] > 1e-4, fg_p / np.maximum(fg_a[..., None], 1e-4), 0)
fg_rgba = np.dstack([np.clip(fg_c, 0, 1), fg_a])
bg_img, fg_img, comp_img = img(bg_t), Image.fromarray((np.clip(fg_rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'), img(comp)

res = sys.argv[1]
dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for name, f in dens.items():
    n = int(round(108 * f))
    folder = os.path.join(res, 'mipmap-' + name)
    os.makedirs(folder, exist_ok=True)
    bg_img.resize((n, n), Image.LANCZOS).save(os.path.join(folder, 'ic_launcher_background.png'))
    fg_img.resize((n, n), Image.LANCZOS).save(os.path.join(folder, 'ic_launcher_foreground.png'))
    # legacy icons (48 dp): the middle 72 of the 108 dp, a rounded square and a circle
    m = int(round(48 * f))
    crop = comp_img.crop((int(S * 18 / 108), int(S * 18 / 108), int(S * 90 / 108), int(S * 90 / 108))).resize((m, m), Image.LANCZOS)
    for shape, fname in (('square', 'ic_launcher.png'), ('circle', 'ic_launcher_round.png')):
        big = 4 * m
        mask = Image.new('L', (big, big), 0)
        from PIL import ImageDraw
        dr = ImageDraw.Draw(mask)
        if shape == 'circle': dr.ellipse((0, 0, big - 1, big - 1), fill=255)
        else: dr.rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * 0.22), fill=255)
        mask = mask.resize((m, m), Image.LANCZOS)
        out = crop.convert('RGBA'); out.putalpha(mask)
        out.save(os.path.join(folder, fname))

prev = sys.argv[3]
P = 512
c = comp_img.resize((P, P), Image.LANCZOS)
tiles = []
from PIL import ImageDraw
for shape in ('circle', 'squircle', 'rounded'):
    mask = Image.new('L', (P * 4, P * 4), 0); dr = ImageDraw.Draw(mask)
    inset = int(P * 4 * 18 / 108)
    box = (inset, inset, P * 4 - inset, P * 4 - inset)
    if shape == 'circle': dr.ellipse(box, fill=255)
    elif shape == 'squircle': dr.rounded_rectangle(box, radius=int((box[2] - box[0]) * 0.36), fill=255)
    else: dr.rounded_rectangle(box, radius=int((box[2] - box[0]) * 0.18), fill=255)
    mask = mask.resize((P, P), Image.LANCZOS)
    t = Image.new('RGB', (P, P), (236, 236, 238)); t.paste(c, (0, 0), mask); tiles.append(t)
small = [comp_img.crop((int(S*18/108),)*2 + (int(S*90/108),)*2).resize((s, s), Image.LANCZOS) for s in (48, 72, 96)]
W = P * 3 + 40
sheet = Image.new('RGB', (W, P + 140), (236, 236, 238))
for i, t in enumerate(tiles): sheet.paste(t, (i * (P + 20), 0))
x = 20
for s in small:
    sheet.paste(s, (x, P + 20)); x += s.width + 30
sheet.save(prev)
comp_img.save(os.path.splitext(prev)[0] + '_full.png')


# ---------------------------------------------------------------- the themed icon: the ball's rim, the case, the tag solid
def monochrome():
    u = 108 / S                                   # dp per pixel
    fmt = lambda v: ('%.2f' % v).rstrip('0').rstrip('.')

    def circle(x, y, r):
        x, y, r = x * u, y * u, r * u
        return 'M%s,%sa%s,%s 0,1 1,%s,0a%s,%s 0,1 1,%s,0z' % (fmt(x - r), fmt(y), fmt(r), fmt(r), fmt(2 * r), fmt(r), fmt(r), fmt(-2 * r))

    def rrect(x, y, hx, hy, r):                   # a rounded rectangle round (x, y), hx and hy from its middle to a side
        x0, y0, x1, y1, r = ((x - hx) * u, (y - hy) * u, (x + hx) * u, (y + hy) * u, r * u)
        return ('M%s,%sH%sA%s,%s 0 0 1 %s,%sV%sA%s,%s 0 0 1 %s,%sH%sA%s,%s 0 0 1 %s,%sV%sA%s,%s 0 0 1 %s,%sz' % (
            fmt(x0 + r), fmt(y0), fmt(x1 - r), fmt(r), fmt(r), fmt(x1), fmt(y0 + r), fmt(y1 - r), fmt(r), fmt(r),
            fmt(x1 - r), fmt(y1), fmt(x0 + r), fmt(r), fmt(r), fmt(x0), fmt(y1 - r), fmt(y0 + r), fmt(r), fmt(r),
            fmt(x0 + r), fmt(y0)))

    sw = 2.2                                      # the outlines (dp), drawn inside their edge
    i = sw / 2 / u
    case = rrect(case_x, case_y, CASE[2] * R - i, CASE[3] * R - i, CASE[4] * R - i)
    # the handle: the top of its box, down to the case
    hl, hr, ht, hrad = (hx - HANDLE[2] * R) * u, (hx + HANDLE[2] * R) * u, (hy - HANDLE[3] * R) * u, HANDLE[4] * R * u
    cb = case_top * u
    handle = 'M%s,%sV%sA%s,%s 0 0 1 %s,%sH%sA%s,%s 0 0 1 %s,%sV%s' % (
        fmt(hl), fmt(cb), fmt(ht + hrad), fmt(hrad), fmt(hrad), fmt(hl + hrad), fmt(ht), fmt(hr - hrad), fmt(hrad), fmt(hrad),
        fmt(hr), fmt(ht + hrad), fmt(cb))
    straps = ''.join('M%s,%sV%s' % (fmt(at(sx, 0)[0] * u), fmt((case_top + 2 * i) * u), fmt((case_y + CASE[3] * R - 2 * i) * u))
                     for sx in STRAPS)
    tag = rrect(lx, ly, TAG[2] * R, TAG[2] * R, TAG[3] * R)
    # the hole sits at the tag's top corner once turned: before the turn, that's towards its top left
    dd = (tag_reach - 0.075) * R / np.sqrt(2)
    hole = circle(lx - dd, ly - dd, HOLE * R)
    return f"""<?xml version="1.0" encoding="utf-8"?>
<!-- The themed-icon silhouette (generated by tools/make_icon.py): the ball's rim, the suitcase and its straps in
     outline and the tag, turned, solid with its hole -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="3.2"
        android:pathData="{circle(cx, cy, R - 1.0 / u)}" />
    <path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="{fmt(sw)}"
        android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="{case}{handle}{straps}" />
    <group android:rotation="45" android:pivotX="{fmt(lx * u)}" android:pivotY="{fmt(ly * u)}">
        <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="{tag}{hole}" />
    </group>
</vector>
"""


os.makedirs(os.path.join(res, 'drawable'), exist_ok=True)
with open(os.path.join(res, 'drawable/ic_launcher_monochrome.xml'), 'w') as f:
    f.write(monochrome())

# ---------------------------------------------------------------- the web app's icons: the legacy rounded square
web = sys.argv[2]
os.makedirs(web, exist_ok=True)
for n in (192, 512):
    big = 4 * n
    crop = comp_img.crop((int(S * 18 / 108), int(S * 18 / 108), int(S * 90 / 108), int(S * 90 / 108))).resize((n, n), Image.LANCZOS)
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * 0.22), fill=255)
    out = crop.convert('RGBA'); out.putalpha(mask.resize((n, n), Image.LANCZOS))
    out.save(os.path.join(web, 'icon-%d.png' % n))
# a maskable one for Android's launcher shapes: the whole 108 dp canvas, which keeps the ball inside the safe zone
comp_img.resize((512, 512), Image.LANCZOS).save(os.path.join(web, 'icon-maskable-512.png'))
print('ok')
