#!/usr/bin/env python3
"""Make the underwater maps in maps/ for the spots in js/spots.js.

    pip install numpy scipy pillow rasterio mgrs scikit-image
    python3 tools/spot-maps/seabed.py bazley sodwana        # some spots
    python3 tools/spot-maps/seabed.py                       # every spot

For each spot it writes
  maps/<id>-close.webp  5.2 km square, framed like the swell map: how often waves break, and the
                        bottom where satellites can really see it
  maps/<id>-far.webp    14 km square: shaded sea depth
  maps/<id>-bed.js      depth lines for both, high ground further out, and how much bottom was seen

Sources, open data on AWS needing no account:
  close in      Sentinel-2, every usable pass of three years
  further out   GEBCO 2026, one depth every 450 m or so
"""
import json, math, sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur, label, maximum_filter
from skimage.measure import approximate_polygon, find_contours
from skimage.morphology import reconstruction

import build as b

GEBCO = ('/vsicurl/https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/'
         'ausantarctic/gebco/GEBCO_2026.tif')
FAR = 14000                     # must match js/bed-box.js
FAR_OUT = 5000                  # the spot is this far inshore of the middle of the far map
LEVELS = (10, 15, 20, 30, 40, 50, 75, 100, 200, 500)
RISE = 5                        # metres high ground must stand above the ground around it
DEEP, PALE, DARK = np.array([12, 50, 74]), np.array([196, 240, 214]), np.array([4, 16, 26])
MID = np.array([28, 112, 128])
SOME, MOST = np.array([176, 92, 30]), np.array([255, 226, 96])     # how often waves break
SHADES = [(0, (178, 222, 224)), (10, (126, 194, 206)), (20, (82, 160, 184)), (30, (52, 128, 160)),
          (50, (32, 97, 134)), (100, (20, 66, 102)), (200, (12, 42, 72))]


# ---------------------------------------------------------------- close in
def passes(at):
    """Blue, green, red, near and shortwave infrared for every pass that is clear over the spot."""
    def view(path):
        try:
            scl = b.read(f'{b.S2}{path}SCL.tif', at, b.PHOTO / 2, 20, Resampling.nearest)[0]
            if (scl == 0).mean() > 0.001 or np.isin(scl, [3, 8, 9, 10]).mean() > 0.04:
                return None
            return np.stack([b.read(f'{b.S2}{path}{k}.tif', at, b.PHOTO / 2, 10, Resampling.bilinear)[0]
                             for k in ('B02', 'B03', 'B04', 'B08', 'B11')])
        except rasterio.errors.RasterioIOError:
            return None
    best = []
    for tile in b.tiles_near(at):
        with ThreadPoolExecutor(24) as ex:
            got = [v for v in ex.map(view, b.scenes(tile, 40)[:130]) if v is not None]
        if len(got) > len(best):
            best = got
        if len(best) >= 20:
            break
    if len(best) < 8:
        raise SystemExit('too few clear satellite passes')
    return np.stack(best).astype('f4')


def water(v):
    middle = np.median(v, 0)
    green, short = middle[1], middle[4]
    wet = ((green - short) / np.maximum(green + short, 1) > 0.12) & (short < 900)
    parts, k = label(wet)
    size = np.bincount(parts.ravel(), minlength=k + 1)
    size[0] = 0
    return parts == size.argmax()


def breaking(v, sea, off):
    """Share of passes with white water in each cell, leaving out passes with whitecaps or glint out at sea."""
    level = lambda band: np.median(band[sea])
    foam = np.array([(x[3] > level(x[3]) + 350) & (x[1] > level(x[1]) + 350) & (x[4] < 1300) for x in v])
    far = sea & (off > 700)
    usable = np.array([f[far].mean() < 0.004 for f in foam]) if far.any() else np.ones(len(v), bool)
    if usable.sum() < 8:
        usable[:] = True
    return foam[usable].mean(0) * sea, v[usable]


def level_with_shore(d, w, edge):
    """Take off what is the same all along the surf, which is the edge of the foam and not the bottom."""
    out = d.copy()
    for i in range(30):
        ring = w & (edge > i * 10) & (edge <= (i + 1) * 10)
        if ring.any():
            near = blur(np.where(ring, d, 0), 18) / np.maximum(blur(ring.astype('f4'), 18), 1e-3)
            out[ring] -= near[ring]
    return out


def bottom(v, sea, often, off):
    """Light and dark patches of the bottom, and how sure they are really there (0 to 1).

    Fine detail is averaged over two separate halves of the calmest passes. Reef and sand look the
    same in both. Silt, foam and glint do not, so cells where the halves disagree are not shown."""
    w = sea & (blur(often, 2) < 0.05) & (off > 30)
    wf = w.astype('f4')
    fine, wide = np.maximum(blur(wf, 0.7), 0.05), np.maximum(blur(wf, 8), 0.05)
    out = w & (off > 300)
    rough = [np.median(x[3][sea]) + 4 * np.std((x[3] - blur(x[3], 2))[out]) for x in v]
    calm = np.argsort(rough)[:max(16, len(v) // 2)]
    layers = []
    for x in v[calm]:
        a = np.log(np.maximum(x[:2], 1)).mean(0) * wf
        layers.append(np.clip((blur(a, 0.7) / fine - blur(a, 8) / wide) * wf, -0.4, 0.4))
    edge = edt(w) * 10
    one, two = (level_with_shore(np.mean(layers[i::2], 0), w, edge) for i in (0, 1))
    both, local = (one + two) / 2, lambda x: blur(x, 9)
    agree = local(one * two) / np.sqrt(np.maximum(local(one ** 2) * local(two ** 2), 1e-14))
    strength = np.sqrt(local(both ** 2) / np.maximum(local(wf), 0.05))
    return both, np.clip((agree - 0.6) / 0.2, 0, 1) * np.clip((strength - 0.012) / 0.012, 0, 1) * wf


def mix(under, over, share):
    return under + (over - under) * share[..., None]


def close_up(at):
    v = passes(at)
    sea = water(v)
    off = edt(sea) * 10
    often, v = breaking(v, sea, off)
    both, sure = bottom(v, sea, often, off)

    photo = np.median(v[:, [2, 1, 0]], 0).transpose(1, 2, 0)
    land = np.clip(photo / 2600, 0, 1) ** 0.6 * 200
    tone = np.clip(both / 0.12, -1, 1)
    bed = mix(mix(np.broadcast_to(MID, photo.shape), DARK, np.maximum(-tone, 0)), PALE, np.maximum(tone, 0))
    img = np.where(sea[..., None], mix(np.broadcast_to(DEEP, photo.shape), bed, sure), land)
    busy = max(np.percentile(often[often > 0.1], 90), 0.3) if (often > 0.1).any() else 1
    much = np.clip(often / busy, 0, 1)
    img = mix(img, mix(np.broadcast_to(SOME, photo.shape), MOST, much ** 1.5), np.clip((often - 0.04) / 0.2, 0, 1) * sea)

    look = sea & (off > 100) & (off < 1000)
    return img, sea, round(float((sure[look] > 0.5).mean()), 3), len(v)


# ---------------------------------------------------------------- depth
def depth(at, half, res):
    z = -b.read(GEBCO, at, half, res, Resampling.cubic)[0].astype('f4')
    sea = b.open_sea(b.land_height(at, half, res))
    return blur(z, 225 / res), z, sea


NEAREST = 900                   # metres: closer in, a cell of the depth grid takes in some beach and reads too shallow


def lines(z, show, cells, tolerance):
    """Depth lines as [depth, [x, y, x, y, ...]], in thousandths of the map's width."""
    out = []
    for d in LEVELS:
        for line in find_contours(np.where(show, z, np.nan), d):
            line = approximate_polygon(line, tolerance)
            if np.hypot(*np.diff(line, axis=0).T).sum() < cells * 0.06:
                continue
            xy = ((line[:, ::-1] + 0.5) / cells * 1000).round().astype(int)
            out.append([d, xy.ravel().tolist()])
    return out


# The depth grid has a stray copy of the shoreline out at sea here, which would pass for a reef.
NOT_REEF = {'caperecife', 'holeinthewall', 'lubanzi', 'mazeppa'}


def high_ground(at, spot_at, sea_off):
    """Tops that stand at least RISE metres above the seabed around them, nearest first."""
    res = 225
    n = FAR // res
    up = b.read(GEBCO, at, n * res / 2, res, Resampling.bilinear)[0].astype('f4')
    pad = lambda x: x[np.clip(((np.arange(n) + 0.5) / n * len(x)).astype(int), 0, len(x) - 1)]
    off = pad(pad(sea_off).T).T
    up = np.where(off > 700, up, 10)                 # ground that only slopes up to the shore is not a top
    base = reconstruction(up - RISE, up)
    tops, k = label((up - base >= RISE - 0.01) & (up == maximum_filter(up, 5)))
    found = []
    for i in range(1, k + 1):
        y, x = np.argwhere(tops == i).mean(0)
        x, y = (x + 0.5) / n, (y + 0.5) / n
        east, north = (x - spot_at[0]) * FAR, (spot_at[1] - y) * FAR
        d, km = -float(up[tops == i].max()), math.hypot(east, north) / 1000
        ashore = off[tops == i].min()                # nearer in, the grid's own shoreline is often misplaced
        if ashore > 1500 and 5 <= d <= 80 and km <= 9 and min(x, y) > 0.03 and max(x, y) < 0.97:
            found.append(dict(x=round(x, 3), y=round(y, 3), d=round(d), km=round(km, 1),
                              to=round(math.degrees(math.atan2(east, north)) % 360)))
    apart = []                                       # one mark for each patch of ground
    for f in sorted(found, key=lambda f: f['d']):
        if all(math.hypot(f['x'] - o['x'], f['y'] - o['y']) * FAR > 1500 for o in apart):
            apart.append(f)
    return sorted(apart, key=lambda f: f['km'])[:4]


def shade(z, sea):
    stops, colours = zip(*SHADES)
    img = np.stack([np.interp(z, stops, [c[i] for c in colours]) for i in range(3)], -1)
    return np.where(sea[..., None], img, (112, 122, 104))


# ---------------------------------------------------------------- one spot
def save(img, name, size, quality):
    Image.fromarray(np.clip(img, 0, 255).astype('u1')).resize((size, size), Image.BICUBIC).save(
        b.OUT / name, quality=quality, method=5)


def make(spot):
    at, a = b.centre(spot)
    out = (math.sin(a), math.cos(a))
    img, sea, seen, count = close_up(at)
    save(img, f"{spot['id']}-close.webp", 1040, 80)

    smooth, _, wet = depth(at, b.PHOTO / 2, 40)
    near = lines(smooth, wet & (edt(wet) * 40 > NEAREST), len(wet), 0.5)

    far_at = b.move(*at, (FAR_OUT - 900) * out[0], (FAR_OUT - 900) * out[1])
    smooth, z, wet = depth(far_at, FAR / 2, 50)
    off = edt(wet) * 50
    save(shade(np.maximum(z, 1), wet), f"{spot['id']}-far.webp", 560, 82)
    pin = [round(0.5 - FAR_OUT * out[0] / FAR, 4), round(0.5 + FAR_OUT * out[1] / FAR, 4)]
    data = dict(seen=seen, passes=count, near=near, far=lines(smooth, wet & (off > NEAREST), len(wet), 0.5),
                pin=pin, tops=[] if spot['id'] in NOT_REEF else high_ground(far_at, pin, off))
    (b.OUT / f"{spot['id']}-bed.js").write_text(
        f"(window.SPOT_BEDS=window.SPOT_BEDS||{{}})[{json.dumps(spot['id'])}]={json.dumps(data, separators=(',', ':'))};\n")
    print(f"{spot['id']}: {count} passes, bottom seen {seen:.0%}, tops {[(t['d'], t['km']) for t in data['tops']]}", flush=True)


if __name__ == '__main__':
    wanted = sys.argv[1:]
    every = b.spots()
    unknown = set(wanted) - {s['id'] for s in every}
    if unknown:
        raise SystemExit(f"not in js/spots.js: {', '.join(sorted(unknown))}")
    for s in every:
        if not wanted or s['id'] in wanted:
            make(s)
