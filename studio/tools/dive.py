"""Makes the pictures for the opening dive, from space down to one neighborhood.

Source: USGS The National Map, USGS Imagery Only (public domain: NASA Blue Marble, Landsat, USDA NAIP).
Usage: pip install pillow numpy; python studio/tools/dive.py [place id]
"""
import io, json, math, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
PLACE = sys.argv[1] if len(sys.argv) > 1 else "downtown-palatine"
LON, LAT = next(p for p in json.loads((ROOT / "tools/places.json").read_text())["places"] if p["id"] == PLACE)["center"]
OUT = ROOT / "studio/public/dive"
URL = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"
SIZES = [1500000, 600000, 230000, 90000, 35000, 13500, 5200, 2000, 1120]  # metres across, outermost first
PX = 1024

def tile(z, x, y):
    n = 2**z
    for wait in (0, 2, 5):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(URL.format(z=z, x=x % n, y=min(max(y, 0), n - 1)), timeout=40) as r:
                return Image.open(io.BytesIO(r.read())).convert("RGB")
        except Exception as e:
            err = e
    raise SystemExit(f"tile {z}/{x}/{y}: {err}")

def mosaic(z, x0, y0, x1, y1):
    cells = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    im = Image.new("RGB", ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    with ThreadPoolExecutor(8) as pool:
        for (x, y), t in zip(cells, pool.map(lambda c: tile(z, *c), cells)):
            im.paste(t, ((x - x0) * 256, (y - y0) * 256))
    return im

def merc(lon, lat, z):
    n = 2**z * 256
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n

def crop(size, z, px=PX):
    ground = 156543.034 * math.cos(math.radians(LAT)); cx, cy = merc(LON, LAT, z); half = size / (ground / 2**z) / 2
    x0, y0, x1, y1 = (int(v // 256) for v in (cx - half, cy - half, cx + half, cy + half))
    im = mosaic(z, x0, y0, x1, y1).crop(tuple(round(v) for v in (cx - half - x0 * 256, cy - half - y0 * 256, cx + half - x0 * 256, cy + half - y0 * 256)))
    return im.resize((px, px), Image.LANCZOS)

def lakes(im, size):
    """The aerial photos stop at the shore in square steps, so big water comes from Blue Marble instead."""
    b = np.asarray(crop(size, 8).filter(ImageFilter.GaussianBlur(3))).astype(np.float32); a = np.asarray(im).astype(np.float32)
    m = Image.fromarray((np.clip((46 - b[..., 0]) / 10, 0, 1) * (b.sum(-1) < 120) * 255).astype(np.uint8))
    m = np.asarray(m.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)[..., None] / 255
    return Image.fromarray((a * (1 - m) + m * np.array([13, 40, 72], np.float32)).astype(np.uint8))

def grade(im, space, size_hint=0):
    a = np.asarray(im).astype(np.float32) / 255
    if space:  # Blue Marble is dark and brown; open it up towards the greens of the aerial photos
        a = a**0.62
        land = np.clip((a[..., 0] - a[..., 2]) * 4, 0, 1)[..., None]
        a = a * (1 - land) + land * a * np.array([0.70, 0.86, 0.80])
        a[..., 2] += (1 - land[..., 0]) * 0.10
    else:
        lo, hi = np.percentile(a, 1), np.percentile(a, 99)
        a = np.clip((a - lo) / (hi - lo), 0, 1) ** 0.95
        red = np.clip((a[..., 0] - a[..., 1]) * 6, 0, 1) if size_hint > 12000 else np.zeros(a.shape[:2])
        a[..., 0] -= red * (a[..., 0] - a[..., 1]) * 0.9
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return ImageEnhance.Color(im).enhance(1.15 if space else 1.4)

OUT.mkdir(parents=True, exist_ok=True)
# The globe: web mercator tiles to an equirectangular picture
z = 3; w = np.asarray(mosaic(z, 0, 0, 2**z - 1, 2**z - 1)); n = w.shape[0]
lat = np.radians(90 - (np.arange(1024) + 0.5) * 180 / 1024); y = (1 - np.arcsinh(np.tan(np.clip(lat, -1.48, 1.48))) / math.pi) / 2 * n
eq = w[np.clip(y.astype(int), 0, n - 1)][:, (np.arange(2048) * n / 2048).astype(int)]
grade(Image.fromarray(eq), True).save(OUT / "globe.webp", quality=72, method=6)

for i, size in enumerate(SIZES):
    z = min(16, max(4, math.ceil(math.log2(156543.034 * math.cos(math.radians(LAT)) / (size / PX)) - 0.25)))
    im = crop(size, z)
    if 80000 < size < 250000: im = lakes(im, size)
    grade(im, size > 250000, size).save(OUT / f"{i}.webp", quality=66 if i < 8 else 74, method=6)
    print(i, size, "zoom", z)
(OUT / "sizes.json").write_text(json.dumps({"place": PLACE, "lon": LON, "lat": LAT, "sizes": SIZES}))
# Smaller copies for phones
for f in OUT.glob("*.webp"):
    if not f.stem.endswith("-s"):
        im = Image.open(f); im.resize((im.width * 5 // 8, im.height * 5 // 8), Image.LANCZOS).save(OUT / f"{f.stem}-s.webp", quality=62, method=6)
