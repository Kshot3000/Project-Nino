"""Real trees and roof shapes for the neighborhood files, from the free USGS laser scan of Cook County (2017).

Run last: build_data.py, county.py, then this. The scan is public domain and is read straight from USGS's open storage,
about 70 MB for each neighborhood, kept in .cache/lidar.
"""
import io
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import laspy
import numpy as np
import shapely
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "tools/places.json").read_text())
CACHE = ROOT / ".cache/lidar"
BASE = "https://usgs-lidar-public.s3.amazonaws.com/USGS_LPC_IL_4County_Cook_2017_LAS_2019/"
LON0, LAT0 = CFG["origin"]
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
R, DEPTH, CELL = 6378137.0, 10, 0.5
# How tall each tree model stands at size 1: maple, oak, honey locust, spruce, ornamental, shrub
TALL = [11.9, 13.9, 12.5, 11.7, 5.2, 1.5]


def fetch(path):
    f = CACHE / path
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(4):
            try:
                f.write_bytes(urllib.request.urlopen(BASE + path, timeout=60).read())
                break
            except OSError:
                if attempt == 3:
                    raise
    return f.read_bytes()


def scan(cx, cz, half):
    """Every scan point in the square, as x, z (the site's metres), height, class and whether it was the first return."""
    b = json.loads(fetch("ept.json"))["bounds"]
    span = b[3] - b[0]
    merc = lambda x, z: (math.radians(LON0 + x / KX) * R, math.log(math.tan(math.pi / 4 + math.radians(LAT0 - z / KZ) / 2)) * R)
    (x0, y1), (x1, y0) = merc(cx - half, cz - half), merc(cx + half, cz + half)

    def hit(k):
        d, x, y, _ = map(int, k.split("-"))
        s = span / 2 ** d
        return b[0] + x * s < x1 and b[0] + (x + 1) * s > x0 and b[1] + y * s < y1 and b[1] + (y + 1) * s > y0

    todo, keys = ["0-0-0-0"], set()
    while todo:
        for k, n in json.loads(fetch(f"ept-hierarchy/{todo.pop()}.json")).items():
            if not hit(k) or int(k.split("-")[0]) > DEPTH or k in keys:
                continue
            if n == -1:
                todo.append(k)
            elif n:
                keys.add(k)

    def read(k):
        las = laspy.read(io.BytesIO(fetch(f"ept-data/{k}.laz")))
        x, y = np.asarray(las.x), np.asarray(las.y)
        m = (x > x0) & (x < x1) & (y > y0) & (y < y1)
        lon, lat = np.degrees(x[m] / R), np.degrees(2 * np.arctan(np.exp(y[m] / R)) - math.pi / 2)
        return np.column_stack([(lon - LON0) * KX - cx, (LAT0 - lat) * KZ - cz, np.asarray(las.z)[m],
                                np.asarray(las.classification)[m], np.asarray(las.return_number)[m] == 1])

    with ThreadPoolExecutor(12) as pool:
        return np.concatenate(list(pool.map(read, sorted(keys))))


def shapes(tiles):
    out = []
    for t in tiles:
        rings = [np.array(r, float).reshape(-1, 2) / 100 for r in t]
        p = Polygon(rings[0], rings[1:])
        out.append(p if p.is_valid else p.buffer(0))
    return shapely.union_all(out) if out else Polygon()


def roof(pts, rect):
    """The gable, hip or flat roof that fits the points on one wing best: eave and ridge height, ridge direction, kind."""
    x0, z0, x1, z1 = rect
    lx, lz = (x1 - x0) / 2, (z1 - z0) / 2
    x, z, y = np.abs(pts[:, 0] - (x0 + x1) / 2), np.abs(pts[:, 1] - (z0 + z1) / 2), pts[:, 2]
    fits = {}
    for axis, u, v, lu, lv in ((0, x, z, lx, lz), (1, z, x, lz, lx)):
        fits[axis, 0] = (v, lv)
        if lu >= lv * 0.95:
            fits[axis, 1] = (np.maximum(v, u - (lu - lv)), lv)
    best = None
    for (axis, kind), (d, reach) in fits.items():
        keep = np.ones(len(y), bool)
        for _ in range(4):
            A = np.column_stack([np.ones(keep.sum()), -d[keep]])
            (top, pitch), *_ = np.linalg.lstsq(A, y[keep], rcond=None)
            err = np.abs(top - pitch * d - y)
            keep = err < max(0.25, np.percentile(err, 75) * 1.5)
        score = np.minimum(err, 1).mean() + (0.02 if kind else 0)
        if best is None or score < best[0]:
            best = (score, axis, kind, top - pitch * reach, top)
    flat = np.minimum(np.abs(y - np.median(y)), 1).mean()
    score, axis, kind, eave, top = best
    if flat < 0.12 or top - eave < 0.35:
        return flat, 0, 2, float(np.median(y)), float(np.median(y))
    return score, axis, kind, float(eave), float(top)


def build(cfg):
    path = ROOT / f"public/data/{cfg['id']}.json"
    data = json.loads(path.read_text())
    half = data["half"]
    p = scan(data["x"], data["z"], half + 6)
    n = int(2 * (half + 6) / CELL)
    cell = lambda a: np.clip(((a + half + 6) / CELL).astype(int), 0, n - 1)
    # Ground height, filled in under houses and trees
    g = p[p[:, 3] == 2]
    ground = np.full((n, n), np.inf)
    np.minimum.at(ground, (cell(g[:, 0]), cell(g[:, 1])), g[:, 2])
    miss = ~np.isfinite(ground)
    near = ndimage.distance_transform_edt(miss, return_distances=False, return_indices=True)
    ground = ndimage.gaussian_filter(ground[tuple(near)], 2)
    ok = np.isin(p[:, 3], (1, 2, 3, 4, 5, 6))
    p = p[ok]
    p[:, 2] -= ground[cell(p[:, 0]), cell(p[:, 1])]
    p = p[(p[:, 2] > -1) & (p[:, 2] < 38)]

    # Roofs
    roofs = p[(p[:, 3] == 6) & (p[:, 2] > 1.9)]
    tree = cKDTree(roofs[:, :2])
    fitted = wings = 0
    kinds = [0, 0, 0]
    homes = []
    for b in data["buildings"]:
        b.pop("o", None)
        c, s = math.cos(b["r"]), math.sin(b["r"])
        rects = b.get("w") or []
        for r in rects:
            homes.append(Polygon([(b["x"] + x * c + z * s, b["z"] - x * s + z * c) for x, z in ((r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3]))]))
        if b.get("p"):
            homes.append(shapes([[b["p"]]]))
        if not rects or b["k"] not in ("h", "g", "m"):
            continue
        reach = max(math.hypot(x, z) for r in rects for x in (r[0], r[2]) for z in (r[1], r[3]))
        q = roofs[tree.query_ball_point((b["x"], b["z"]), reach)]
        dx, dz = q[:, 0] - b["x"], q[:, 1] - b["z"]
        loc = np.column_stack([dx * c - dz * s, dx * s + dz * c, q[:, 2]])
        within = [(loc[:, 0] > r[0] + 0.3) & (loc[:, 0] < r[2] - 0.3) & (loc[:, 1] > r[1] + 0.3) & (loc[:, 1] < r[3] - 0.3) for r in rects]
        out = []
        for i, r in enumerate(rects):
            wings += 1
            alone = within[i] & ~np.any([w for j, w in enumerate(within) if j != i], axis=0) if len(rects) > 1 else within[i]
            use = alone if alone.sum() > 40 else within[i]
            if use.sum() < 25:
                out.append(0)
                continue
            err, axis, kind, eave, top = roof(loc[use], r)
            if err > 0.55 or not 1.8 < eave < 16 or top > 20:
                # Several roofs in one: keep the true heights and use a plain gable along the wing
                eave, top = np.percentile(loc[use][:, 2], [8, 96])
                axis, kind = int(r[2] - r[0] < r[3] - r[1]), 0
            fitted += 1
            kinds[kind] += 1
            out.append([round(eave, 2), round(top, 2), axis, kind])
        if any(out):
            b["o"] = out

    # Trees: the peaks of everything tall that isn't a building
    solid = shapely.union_all(homes).buffer(0.8)
    shapely.prepare(solid)
    tall = p[(p[:, 2] > 1.1) & np.isin(p[:, 3], (4, 5))]
    tall = tall[~shapely.contains_xy(solid, tall[:, 0], tall[:, 1])]
    top = np.zeros((n, n))
    np.maximum.at(top, (cell(tall[:, 0]), cell(tall[:, 1])), tall[:, 2])
    full = ndimage.grey_closing(top, 3)
    soft = ndimage.gaussian_filter(full, 1.6)
    share = ndimage.uniform_filter((full > 1).astype(float), 5)
    size = lambda h: 1.6 + 0.16 * h
    peaks = np.argwhere((soft == ndimage.maximum_filter(soft, 5)) & (soft > 0.9) & (share > 0.4))
    peaks = peaks[np.argsort(-soft[tuple(peaks.T)])]
    road = shapely.union_all([shapes(data["road"]), shapes(data["drive"]), shapes(data["walk"])]).buffer(0.35)
    water = shapes(data["water"])
    for area in (road, water):
        shapely.prepare(area)
    # A leafless spring scan still sees dense evergreens, so little light reaches the ground under them
    low = cKDTree(p[p[:, 2] < 0.6][:, :2])
    high = cKDTree(tall[:, :2])
    taken, trees, dropped = {}, [], 0
    for i, j in peaks:
        x, z = (i + 0.5) * CELL - half - 6, (j + 0.5) * CELL - half - 6
        h = float(ndimage.maximum(top[max(0, i - 3):i + 4, max(0, j - 3):j + 4]))
        gap, k = size(h), (int(x // 8), int(z // 8))
        if max(abs(x), abs(z)) > half - 1 or any(math.hypot(x - u, z - v) < max(gap, w) * 1.25 for a in (-1, 0, 1) for c in (-1, 0, 1) for u, v, w in taken.get((k[0] + a, k[1] + c), ())):
            continue
        spot = shapely.Point(x, z)
        if shapely.contains(water, spot):
            continue
        if shapely.contains(road, spot):  # The crown leans over the road; its trunk stands beside it
            edge = road.boundary.interpolate(road.boundary.project(spot))
            if edge.distance(spot) > 3.5:
                dropped += 1
                continue
            x, z = edge.x, edge.y
        taken.setdefault(k, []).append((x, z, gap))
        under, crown = len(low.query_ball_point((x, z), 1.8)), len(high.query_ball_point((x, z), 1.8))
        evergreen = h > 4 and under / (under + crown + 1) < 0.05
        pick = (int(abs(x) * 7) * 31 + int(abs(z) * 5) * 17) % 10
        kind = 3 if evergreen else 5 if h < 2.6 else 4 if h < 6 else 0 if pick < 4 else 1 if pick < 7 else 2
        trees.append([round(x, 1), round(z, 1), kind, round(min(2.6, h / TALL[kind]), 2)])
    data["trees"] = trees
    path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    hs = [t[3] * TALL[t[2]] for t in trees]
    print(cfg["id"], f"{len(p) / 1e6:.1f}M points; {len(trees)} trees, middle height {np.median(hs):.1f} m, evergreen {sum(t[2] == 3 for t in trees)}, {dropped} over roads dropped;",
          f"roofs fitted {fitted}/{wings}: gable {kinds[0]}, hip {kinds[1]}, flat {kinds[2]}", flush=True)


for place in CFG["places"]:
    if len(sys.argv) < 2 or place["id"] in sys.argv[1:]:
        build(place)
