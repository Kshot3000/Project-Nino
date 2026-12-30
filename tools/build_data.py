"""Turn the downloaded map data into the compact files the site loads.

    python tools/build_data.py            # everything
    python tools/build_data.py reseda     # one neighborhood

Units are metres. x runs east, z runs south, and each neighborhood is relative to
its own centre. Streets, footprints, heights and addresses are real. Trees,
driveways and side paths are placed by rule, because no open data maps them.
"""
import base64
import json
import math
import multiprocessing as mp
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / ".cache" / "overture", ROOT / "public" / "data"
CFG = json.loads((ROOT / "tools" / "places.json").read_text())
LON0, LAT0 = CFG["origin"]
KX = 111320 * math.cos(math.radians(LAT0))
KZ = 111132
HALF = {"primary": 8, "secondary": 6.6, "tertiary": 5.6, "residential": 4.3,
        "unclassified": 4.3, "service": 2.7, "unknown": 2.7, "motorway": 8, "trunk": 8}
STREET = {"primary", "secondary", "tertiary", "residential", "unclassified"}
SUFFIX = {"st": "street", "rd": "road", "ave": "avenue", "dr": "drive", "ln": "lane", "ct": "court"}


def project(g):
    return shapely.transform(g, lambda p: np.column_stack(
        [(p[:, 0] - LON0) * KX, (LAT0 - p[:, 1]) * KZ]))


def load(kind):
    out = []
    for f in json.loads((SRC / f"{kind}.json").read_text())["features"]:
        g = project(shape(f["geometry"]))
        if not g.is_valid:
            g = g.buffer(0)
        out.append((g, f["properties"]))
    return out


class Layer:
    def __init__(self, items):
        self.items = items
        self.tree = STRtree([g for g, _ in items])

    def within(self, area):
        return [self.items[i] for i in sorted(self.tree.query(area, predicate="intersects"))]


def name_of(p):
    return ((p.get("names") or {}).get("primary")) or ""


def street_key(s):
    words = re.sub(r"[^a-z0-9 ]", "", (s or "").lower()).split()
    words = [SUFFIX.get(w, w) for w in words if w not in ("north", "south", "east", "west", "n", "s", "e", "w")]
    return " ".join(words)


def title(s):
    return " ".join(w.capitalize() for w in (s or "").split())


def polys(g, min_area=0.4):
    if g.is_empty:
        return []
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > min_area]


def ring(r):
    pts = list(r.coords)[:-1]
    return [round(v * 100) for p in pts for v in p[:2]]


def tiles(g, size, extent, tol=0.05):
    """Cut a big shape into tiles so the browser can triangulate and cull it cheaply."""
    out = []
    g = g.simplify(tol)
    n = math.ceil(2 * extent / size)
    for i in range(n):
        for j in range(n):
            cell = box(-extent + i * size, -extent + j * size, -extent + (i + 1) * size, -extent + (j + 1) * size)
            for p in polys(g.intersection(cell)):
                p = shapely.remove_repeated_points(p, 0.02)
                if p.is_valid and not p.is_empty and p.geom_type == "Polygon":
                    out.append([ring(p.exterior)] + [ring(h) for h in p.interiors if Polygon(h).area > 0.2])
    return out


def long_angle(poly):
    c = list(poly.minimum_rotated_rectangle.exterior.coords)
    a = max(((c[i], c[i + 1]) for i in range(4)), key=lambda e: math.dist(*e))
    return math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0])


def cluster(values, tol=1.0):
    values, groups = sorted(values), []
    for v in values:
        if groups and v - groups[-1][-1] < tol:
            groups[-1].append(v)
        else:
            groups.append([v])
    return [sum(g) / len(g) for g in groups]


def wings(poly):
    """Cover an axis-aligned footprint with a few rectangles, each of which gets its own roof."""
    xs = cluster([p[0] for p in poly.exterior.coords])
    zs = cluster([p[1] for p in poly.exterior.coords])
    if len(xs) < 2 or len(zs) < 2 or len(xs) > 14 or len(zs) > 14:
        return None, 0
    nx, nz = len(xs) - 1, len(zs) - 1
    on = np.zeros((nx, nz), bool)
    for i in range(nx):
        for j in range(nz):
            cell = box(xs[i], zs[j], xs[i + 1], zs[j + 1])
            on[i, j] = cell.intersection(poly).area > 0.5 * cell.area
    if not on.any():
        return None, 0
    todo, found = on.copy(), []
    while todo.any() and len(found) < 7:
        best = None
        for i0 in range(nx):
            for i1 in range(i0, nx):
                for j0 in range(nz):
                    for j1 in range(j0, nz):
                        if not on[i0:i1 + 1, j0:j1 + 1].all():
                            break
                        if not todo[i0:i1 + 1, j0:j1 + 1].any():
                            continue
                        area = (xs[i1 + 1] - xs[i0]) * (zs[j1 + 1] - zs[j0])
                        if best is None or area > best[0]:
                            best = (area, i0, i1, j0, j1)
        _, i0, i1, j0, j1 = best
        todo[i0:i1 + 1, j0:j1 + 1] = False
        r = (xs[i0], zs[j0], xs[i1 + 1], zs[j1 + 1])
        if min(r[2] - r[0], r[3] - r[1]) > 1.6 or not found:
            found.append(r)
    cover = unary_union([box(*r) for r in found])
    return found, cover.intersection(poly).area / max(1e-6, cover.union(poly).area)


def nearest_places(centre, layers):
    """Straight-line distance to things a buyer asks about."""
    want = {
        "Park": [(g, name_of(p)) for g, p in layers["land_use"].items if p["class"] == "park" and name_of(p)],
        "School": [(g, name_of(p)) for g, p in layers["land_use"].items if p["class"] == "school" and name_of(p)],
        "Metra station": [(g, name_of(p)) for g, p in layers["infrastructure"].items if p["class"] == "railway_station" and name_of(p)],
    }
    pt, out = Point(centre), []
    for kind, items in want.items():
        g, n = min(items, key=lambda i: i[0].distance(pt))
        out.append([kind, n, round(g.distance(pt))])
    return out


def build_place(cfg, layers):
    rng = random.Random(cfg["id"])
    cx, cz = (cfg["center"][0] - LON0) * KX, (LAT0 - cfg["center"][1]) * KZ
    half = cfg.get("half", 560)
    big = box(cx - half - 60, cz - half - 60, cx + half + 60, cz + half + 60)
    window = box(-half, -half, half, half)
    move = lambda g: affinity.translate(g, -cx, -cz)
    get = lambda kind: [(move(g), p) for g, p in layers[kind].within(big)]

    # Streets
    roads, paths, rails = [], [], []
    for g, p in get("segment"):
        if g.geom_type != "LineString":
            continue
        c = p.get("class")
        if any((f.get("values") and "is_tunnel" in f["values"]) for f in (p.get("road_flags") or [])):
            continue
        if p.get("subtype") == "rail":
            rails.append(g)
        elif c in HALF:
            roads.append((g, name_of(p), c))
        elif c in ("footway", "cycleway", "path", "pedestrian", "steps"):
            paths.append(g)
    road = unary_union([g.buffer(HALF[c], quad_segs=5) for g, _, c in roads])
    streets = [(g, n, c) for g, n, c in roads if c in STREET]
    street_area = unary_union([g.buffer(HALF[c], quad_segs=5) for g, _, c in streets])
    road = road.buffer(1.5, quad_segs=3).buffer(-1.5, quad_segs=3)  # soften the corners

    raw = [(g, p) for g, p in get("building")
           if not p.get("is_underground") and p.get("class") != "roof" and g.area > 9]
    raw = [(q, p) for g, p in raw for q in polys(g, 9)]
    raw = [(q, p) for q, p in raw if window.contains(q.centroid)]
    solid = unary_union([q for q, _ in raw])

    rail_area = unary_union([g.buffer(2.3) for g in rails]) if rails else Polygon()
    local = [g for g, _, c in streets if c in ("residential", "unclassified", "tertiary")]
    ring_area = (unary_union([g.buffer(4.3 + 3.5) for g in local]).difference(unary_union([g.buffer(4.3 + 2.1) for g in local]))
                 if local else Polygon())
    mapped = unary_union([g for g in paths if g.distance(ring_area) > 1.2 or g.length < 25]).buffer(0.8)
    walk = unary_union([ring_area, mapped]).difference(unary_union([road, solid.buffer(0.3), rail_area]))
    water = unary_union([g for g, p in get("water") if g.geom_type != "Point" and p.get("class") != "swimming_pool" and g.area > 60] or [Polygon()])
    pools = [g for g, p in get("water") if p.get("class") == "swimming_pool" and g.area > 9]

    # Addresses onto buildings
    homes = STRtree([q for q, _ in raw])
    addr = defaultdict(list)
    for g, p in get("address"):
        i = homes.nearest(g)
        if raw[i][0].distance(g) < 14 and raw[i][0].area > 55:
            addr[i].append((raw[i][0].distance(g), p))
    by_name = defaultdict(list)
    for g, n, _ in streets:
        by_name[street_key(n)].append(g)
    street_tree = STRtree([g for g, _, _ in streets])

    buildings, drives, stoops, front = [], [], [], {}
    for i, (q, p) in enumerate(raw):
        c = q.centroid
        a = sorted(addr.get(i, []), key=lambda t: t[0])
        line = None
        if a:
            near = by_name.get(street_key(a[0][1]["street"]))
            if near:
                line = min(near, key=lambda g: g.distance(c))
                if line.distance(c) > 90:
                    line = None
        line = line if line is not None else streets[street_tree.nearest(c)][0]
        target = nearest_points(line, c)[0]
        base = -long_angle(q)  # the frame below measures angles from +z
        # local +z must point at the street
        best = max((base + k * math.pi / 2 for k in range(4)),
                   key=lambda t: math.sin(t) * (target.x - c.x) + math.cos(t) * (target.y - c.y))
        flat = affinity.translate(q, -c.x, -c.y)
        loc = shapely.transform(flat, lambda v: np.column_stack(
            [v[:, 0] * math.cos(best) - v[:, 1] * math.sin(best),
             v[:, 0] * math.sin(best) + v[:, 1] * math.cos(best)]))
        rects, fit = wings(loc.simplify(0.5))
        h = p.get("height") or (4.8 if q.area < 180 else 6.5)
        cls, sub = p.get("class"), p.get("subtype")
        homey = cls in (None, "house", "residential", "detached", "terrace", "apartments", "garage", "semidetached_house", "church")
        if not a and q.area < 75 or cls == "garage":
            kind = "g"
        elif sub == "religious":
            kind = "c"
        elif homey and sub in (None, "residential", "outbuilding", "religious") and fit > 0.72 and q.area < 420 and h < 13:
            kind = "h"
        elif homey and sub in (None, "residential") and fit > 0.72 and q.area < 1500 and h < 14 and (len(a) > 3 or cls in ("terrace", "apartments")):
            kind = "m"
        else:
            kind = "f"
        if kind == "g" and not rects:
            continue
        if kind == "c" and (not rects or fit < 0.6):
            kind = "f"
        b = {"k": kind, "x": round(c.x, 2), "z": round(c.y, 2), "r": round(best, 4), "h": round(min(h, 60), 1), "a": round(q.area)}
        if a:
            b["n"] = f"{a[0][1]['number']} {title(a[0][1]['street'])}"
        if name_of(p):
            b["t"] = name_of(p)
        if kind == "f":
            b["p"] = ring(flat.simplify(0.4).exterior)
        else:
            b["w"] = [[round(v, 2) for v in r] for r in rects]
        front[len(buildings)] = (q, line, target, best)
        buildings.append(b)

    # Driveways and front walks
    others = STRtree([q for q, _ in raw])
    walk_all = ring_area
    garages = [(j, front[j][0].centroid) for j, b in enumerate(buildings) if b["k"] == "g"]
    used = set()
    for j, b in enumerate(buildings):
        if b["k"] != "h":
            continue
        q, line, target, ang = front[j]
        fwd = np.array([math.sin(ang), math.cos(ang)])
        side = np.array([math.cos(ang), -math.sin(ang)])
        c = np.array([b["x"], b["z"]])
        x0, z0 = min(w[0] for w in b["w"]), min(w[1] for w in b["w"])
        x1, z1 = max(w[2] for w in b["w"]), max(w[3] for w in b["w"])
        reach = (np.array([target.x, target.y]) - c) @ fwd
        if not z1 + 2 < reach < 70:
            continue
        done = False
        for gj, gc in sorted(garages, key=lambda t: math.hypot(t[1].x - b["x"], t[1].y - b["z"]))[:3]:
            rel = np.array([gc.x, gc.y]) - c
            lx, lz = rel @ side, rel @ fwd
            if gj in used or math.hypot(*rel) > 38 or lz > 0:
                continue
            a0, a1 = c + side * lx + fwd * lz, c + side * lx + fwd * reach
            strip = LineString([a0, a1]).buffer(1.5, cap_style="flat")
            hit = [k for k in others.query(strip, predicate="intersects") if k not in ()]
            blocked = any(raw[k][0].intersection(strip).area > 1 and raw[k][0].centroid.distance(gc) > 1 for k in hit)
            if not blocked:
                drives.append(strip)
                used.add(gj)
                buildings[gj]["r"] = b["r"]
                buildings[gj]["w"] = turn_wings(front[gj][0], b["r"])
                done = True
                break
        if not done and (x1 - x0) > 9:
            # attached garage: put the door on the widest end of the front
            s = 1 if rng.random() < 0.5 else -1
            fronts = [w for w in b["w"] if w[3] > z1 - 3.5]
            w = max(fronts, key=lambda w: s * (w[0] + w[2]))
            gw = min(5.0, (w[2] - w[0]) * 0.46)
            gx = (w[2] - gw / 2 - 0.5) if s > 0 else (w[0] + gw / 2 + 0.5)
            b["g"] = [round(gx, 2), round(w[3], 2), round(gw, 2)]
            a0, a1 = c + side * gx + fwd * w[3], c + side * gx + fwd * reach
            drives.append(LineString([a0, a1]).buffer(gw / 2, cap_style="flat"))
        # door
        slots = [w for w in b["w"] if w[3] > z1 - 4.5]
        w = max(slots, key=lambda w: w[2] - w[0])
        lo, hi = w[0] + 1.2, w[2] - 1.2
        if "g" in b and abs(b["g"][1] - w[3]) < 0.1:
            if b["g"][0] > (w[0] + w[2]) / 2:
                hi = b["g"][0] - b["g"][2] / 2 - 1.1
            else:
                lo = b["g"][0] + b["g"][2] / 2 + 1.1
        dx = lo + (hi - lo) * rng.choice([0.25, 0.5, 0.62]) if hi > lo else (w[0] + w[2]) / 2
        b["d"] = [round(dx, 2), round(w[3], 2)]
        a0, a1 = c + side * dx + fwd * (w[3] + 1.2), c + side * dx + fwd * (reach - 5.5)
        if reach - 5.5 > w[3] + 1.5:
            stoops.append(LineString([a0, a1]).buffer(0.55, cap_style="flat"))

    lots = unary_union([g for g, p in get("infrastructure") if p["class"] == "parking" and g.area > 40] or [Polygon()])
    hard = unary_union(drives + [lots]).difference(unary_union([solid.buffer(0.05), rail_area]))
    walk = unary_union([walk, unary_union(stoops)]).difference(unary_union([solid.buffer(0.02), road]))
    drive = hard.difference(unary_union([road, walk]))
    rail_a = rail_area.difference(road)
    pitch, parks, labels = [], [], []
    for g, p in get("land_use"):
        c = p["class"]
        if c in ("pitch", "track", "playground"):
            pitch.append(g)
        if c in ("park", "school", "cemetery", "nature_reserve", "golf_course"):
            parks.append(g)
            if name_of(p) and window.contains(g.representative_point()):
                r = g.representative_point()
                labels.append([name_of(p), "school" if c == "school" else "park", round(r.x), round(r.y)])
    for g, p in get("infrastructure"):
        if p["class"] == "railway_station" and name_of(p) and window.contains(g.centroid):
            labels.append([name_of(p) + " Metra", "station", round(g.centroid.x), round(g.centroid.y)])
    taken = unary_union([road, rail_a, walk, drive])
    pitch = unary_union(pitch or [Polygon()]).difference(unary_union([taken, solid]))
    water = water.difference(taken)
    pool = unary_union(pools or [Polygon()]).difference(taken)
    lawn = window.difference(unary_union([taken, pitch, water, pool]))

    # Trees: rows between curb and sidewalk, then yards, then parks
    clear = unary_union([taken.buffer(0.7), solid.buffer(3.0), water.buffer(1), pool.buffer(1.5), pitch.buffer(1)])
    shapely.prepare(clear)
    trees = []
    seen = defaultdict(list)

    def plant(x, z, kind, size, gap):
        if abs(x) > half - 2 or abs(z) > half - 2 or clear.contains(Point(x, z)):
            return
        k = (int(x // 12), int(z // 12))
        for a in range(-1, 2):
            for b in range(-1, 2):
                if any(math.hypot(x - u, z - v) < gap for u, v in seen[(k[0] + a, k[1] + b)]):
                    return
        seen[k].append((x, z))
        trees.append([round(x, 1), round(z, 1), kind, round(size, 2)])

    lush = cfg.get("trees", 1.0)
    row_clear = unary_union([road.buffer(0.45), drive.buffer(0.7), unary_union(stoops).buffer(0.6) if stoops else Polygon()])
    shapely.prepare(row_clear)
    for g, n, c in streets:
        if c in ("primary",):
            continue
        off = HALF[c] + 1.1
        kind = rng.choice([0, 0, 1, 2])
        for s in (-1, 1):
            d = 6.0
            while d < g.length - 5:
                p, p2 = g.interpolate(d), g.interpolate(d + 0.5)
                t = np.array([p2.x - p.x, p2.y - p.y])
                t = t / (np.linalg.norm(t) or 1)
                x, z = p.x - t[1] * off * s, p.y + t[0] * off * s
                if rng.random() < 0.74 * lush and not row_clear.contains(Point(x, z)) and window.contains(Point(x, z)):
                    k = (int(x // 12), int(z // 12))
                    if not any(math.hypot(x - u, z - v) < 6.5 for a in range(-1, 2) for b in range(-1, 2) for u, v in seen[(k[0] + a, k[1] + b)]):
                        seen[k].append((x, z))
                        trees.append([round(x, 1), round(z, 1), kind if rng.random() < 0.7 else rng.choice([0, 1, 2]), round(rng.uniform(0.75, 1.25), 2)])
                d += rng.uniform(9.5, 14)
    for j, b in enumerate(buildings):
        if b["k"] not in ("h", "m", "c"):
            continue
        for _ in range(round((5 if b["k"] == "h" else 9) * lush)):
            t, r = rng.uniform(0, 2 * math.pi), rng.uniform(8, 26)
            small = r < 12
            plant(b["x"] + math.cos(t) * r, b["z"] + math.sin(t) * r,
                  rng.choice([4, 3, 4]) if small else rng.choice([0, 1, 2, 0, 1, 3]),
                  rng.uniform(0.6, 0.9) if small else rng.uniform(0.7, 1.25), 5.5)
    for g in parks:
        g = g.intersection(window)
        if g.is_empty:
            continue
        x0, z0, x1, z1 = g.bounds
        shapely.prepare(g)
        for _ in range(min(500, int(g.area / 170 * lush))):
            x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
            if g.contains(Point(x, z)):
                plant(x, z, rng.choice([0, 1, 2, 3]), rng.uniform(0.8, 1.3), 7)

    # Street furniture
    nodes = defaultdict(set)
    for g, n, c in streets:
        for e in (g.coords[0], g.coords[-1]):
            nodes[(round(e[0], 1), round(e[1], 1))].add(n)
    signs = []
    sign_clear = road.buffer(0.4)
    shapely.prepare(sign_clear)
    for (x, z), names in nodes.items():
        names = sorted(n for n in names if n)
        if len(names) >= 2 and window.contains(Point(x, z)):
            pair = names[:2]
            dirs = []
            for n in pair:
                g = min(by_name[street_key(n)], key=lambda g: g.distance(Point(x, z)))
                d = g.project(Point(x, z))
                u, v = g.interpolate(max(0, d - 6)), g.interpolate(min(g.length, d + 6))
                dirs.append(round(math.atan2(-(v.y - u.y), v.x - u.x), 3))
            for dx, dz in ((7, 7), (7, -7), (-7, 7), (-7, -7), (9, 9), (-9, 9)):
                if not sign_clear.contains(Point(x + dx, z + dz)):
                    signs.append([round(x + dx, 1), round(z + dz, 1), pair[0], dirs[0], pair[1], dirs[1]])
                    break
    lamps = []
    lamp_clear = row_clear.buffer(-0.2)
    shapely.prepare(lamp_clear)
    for g, n, c in streets:
        d, s = 14.0, 1
        while d < g.length - 4:
            p, p2 = g.interpolate(d), g.interpolate(d + 0.5)
            t = np.array([p2.x - p.x, p2.y - p.y]); t = t / (np.linalg.norm(t) or 1)
            off = (HALF[c] + 0.7) * s
            x, z = p.x - t[1] * off, p.y + t[0] * off
            if window.contains(Point(x, z)) and not lamp_clear.contains(Point(x, z)):
                lamps.append([round(x, 1), round(z, 1), round(math.atan2(t[1] * s, -t[0] * s) , 3)])
            d += 42
            s = -s
    lights = [[round(g.centroid.x, 1), round(g.centroid.y, 1)] for g, p in get("infrastructure")
              if p["class"] == "traffic_signals" and window.contains(g.centroid)]
    cross = []
    for g, p in get("infrastructure"):
        if p["class"] == "crossing" and g.geom_type == "Point" and window.contains(g):
            l, n, c = streets[street_tree.nearest(g)]
            if l.distance(g) < 1.5:
                d = l.project(g)
                u, v = l.interpolate(max(0, d - 1)), l.interpolate(min(l.length, d + 1))
                cross.append([round(g.x, 1), round(g.y, 1), round(math.atan2(v.y - u.y, v.x - u.x), 3), HALF[c]])

    def merge_lines():
        out = []
        groups = defaultdict(list)
        for g, n, c in roads:
            groups[(n, c)].append(g)
        for (n, c), gs in groups.items():
            m = shapely.line_merge(shapely.MultiLineString(gs))
            for l in getattr(m, "geoms", [m]):
                l = l.intersection(window)
                for s in getattr(l, "geoms", [l]):
                    if s.geom_type == "LineString" and s.length > 4:
                        s = s.simplify(0.15)
                        out.append([n, c, [round(v * 10) for p in s.coords for v in p]])
        return out

    # Sample listings: real houses picked by rule, invented prices and facts
    pick = [j for j, b in enumerate(buildings) if b["k"] == "h" and "d" in b and 95 < b["a"] < 330
            and abs(b["x"]) < half * 0.72 and abs(b["z"]) < half * 0.72 and "n" in b and "t" not in b]
    rng.shuffle(pick)
    pick.sort(key=lambda j: math.hypot(buildings[j]["x"], buildings[j]["z"]) > 260)
    chosen = []
    for j in pick:
        b = buildings[j]
        if all(math.hypot(b["x"] - buildings[k]["x"], b["z"] - buildings[k]["z"]) > 85 for k in chosen):
            chosen.append(j)
        if len(chosen) == 9:
            break
    listings = []
    lo, hi = cfg["sample_price"]
    for j in chosen:
        b = buildings[j]
        two = b["h"] > 5.9
        sqft = round(b["a"] * 10.76 * (1.55 if two else 0.86) / 10) * 10
        t = min(1, max(0, (sqft - 1000) / 2600))
        price = round((lo + (hi - lo) * t) * rng.uniform(0.94, 1.07) / 5000) * 5000 - 100
        listings.append({
            "b": j, "street": re.sub(r"^\S+ ", "", b["n"]), "price": price, "sqft": sqft,
            "beds": 5 if sqft > 3000 else 4 if sqft > 1900 else 3, "baths": 3.5 if sqft > 3000 else 2.5 if sqft > 1900 else 2 if sqft > 1300 else 1.5,
            "near": nearest_places((b["x"] + cx, b["z"] + cz), layers),
        })

    data = {
        "id": cfg["id"], "x": round(cx, 2), "z": round(cz, 2), "half": half,
        "road": tiles(road.intersection(window), 160, half), "walk": tiles(walk.intersection(window), 160, half),
        "drive": tiles(drive.intersection(window), 160, half), "lawn": tiles(lawn, 160, half),
        "pitch": tiles(pitch.intersection(window), 160, half), "water": tiles(unary_union([water, pool]).intersection(window), 160, half),
        "ballast": tiles(rail_a.intersection(window), 160, half),
        "curb": [ring(r) for p in polys(street_area.union(road).intersection(window)) for r in [p.exterior, *p.interiors] if Polygon(r).area > 1],
        "rail": [[round(v * 10) for p in s.coords for v in p] for l in rails for s in polyline_parts(l.intersection(window))],
        "lines": merge_lines(), "buildings": buildings, "trees": trees, "signs": signs, "lamps": lamps,
        "signals": lights, "cross": cross, "labels": dedupe(labels), "listings": listings,
    }
    path = OUT / f"{cfg['id']}.json"
    path.write_text(json.dumps(data, separators=(",", ":")))
    print(cfg["id"], f"{path.stat().st_size / 1e6:.2f} MB", Counter(b["k"] for b in buildings), len(trees), "trees",
          len(signs), "signs", len(listings), "listings", len(drives), "drives", flush=True)


def turn_wings(q, ang):
    c = q.centroid
    loc = shapely.transform(affinity.translate(q, -c.x, -c.y), lambda v: np.column_stack(
        [v[:, 0] * math.cos(ang) - v[:, 1] * math.sin(ang), v[:, 0] * math.sin(ang) + v[:, 1] * math.cos(ang)]))
    # garages are close to square, so the bounding box in the house's frame is enough
    x0, z0, x1, z1 = loc.bounds
    k = math.sqrt(q.area / max(1, (x1 - x0) * (z1 - z0)))
    return [[round(v * k, 2) for v in (x0, z0, x1, z1)]]


def polyline_parts(l):
    return [s for s in getattr(l, "geoms", [l]) if s.geom_type == "LineString" and s.length > 2]


def dedupe(labels):
    seen, out = set(), []
    for l in labels:
        if l[0] not in seen:
            seen.add(l[0]); out.append(l)
    return out


def build_region(layers):
    """The four towns as one light model: every building as a small box, plus main roads, parks and water."""
    towns = {}
    for g, p in layers["division_area"].items:
        n = name_of(p)
        if p["subtype"] == "locality" and n in CFG["towns"]:
            towns[n] = g
    names = CFG["towns"]
    rec = []
    for t, n in enumerate(names):
        for g, p in layers["building"].within(towns[n]):
            if not towns[n].contains(g.centroid) or g.area < 45:
                continue
            c = list(g.minimum_rotated_rectangle.exterior.coords)
            w, l = math.dist(c[0], c[1]), math.dist(c[1], c[2])
            ang = math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0])
            fill = math.sqrt(g.area / max(1, w * l))
            rec.append((g.centroid.x, g.centroid.y, w * fill, l * fill, ang % math.pi, p.get("height") or 5.5, t))
    a = np.array(rec)
    x0, z0 = a[:, 0].min(), a[:, 1].min()
    span = max(np.ptp(a[:, 0]), np.ptp(a[:, 1]))
    q = np.column_stack([(a[:, 0] - x0) / span * 65535, (a[:, 1] - z0) / span * 65535, np.minimum(a[:, 2] * 10, 65535),
                         np.minimum(a[:, 3] * 10, 65535), a[:, 4] / math.pi * 65535, np.minimum(a[:, 5], 60) * 1000 + a[:, 6]])
    # keep the town in the low digit: height in centimetres * 10 + town
    q[:, 5] = np.round(np.minimum(a[:, 5], 60) * 100) * 10 + a[:, 6]
    blob = base64.b64encode(np.round(q).astype("<u2").tobytes()).decode()
    area = unary_union(list(towns.values()))
    roads = defaultdict(list)
    for g, p in layers["segment"].within(area):
        c = p.get("class")
        c = {"trunk": "motorway", "motorway": "motorway", "primary": "primary", "secondary": "secondary", "tertiary": "tertiary",
             "residential": "residential", "unclassified": "residential"}.get(c) if p.get("subtype") == "road" else "rail"
        if c and g.geom_type == "LineString":
            roads[c].append(g)
    lines = {}
    for c, gs in roads.items():
        m = shapely.line_merge(shapely.MultiLineString(gs))
        m = m.intersection(area.buffer(60))
        lines[c] = [[round(v) for p in l.simplify(1.5).coords for v in p] for l in getattr(m, "geoms", [m])
                    if l.geom_type == "LineString" and l.length > 12]
    flat = lambda g, tol, small: [[[round(v) for p in list(r.coords)[:-1] for v in p] for r in [p.exterior, *[h for h in p.interiors if Polygon(h).area > small]]]
                                  for p in polys(g.simplify(tol), small)]
    green = unary_union([g for g, p in layers["land_use"].within(area) if p["class"] in ("park", "golf_course", "cemetery", "nature_reserve", "school") and g.area > 3000])
    water = unary_union([g for g, p in layers["water"].within(area) if g.geom_type in ("Polygon", "MultiPolygon") and g.area > 900])
    data = {
        "towns": [{"name": n, "shape": flat(towns[n], 12, 20000), "x": round(towns[n].representative_point().x),
                   "z": round(towns[n].representative_point().y), "homes": int((a[:, 6] == t).sum())} for t, n in enumerate(names)],
        "places": [{**{k: v for k, v in c.items() if k in ("id", "name", "town", "blurb")},
                    "x": round((c["center"][0] - LON0) * KX), "z": round((LAT0 - c["center"][1]) * KZ), "half": c.get("half", 560)} for c in CFG["places"]],
        "lines": lines, "green": flat(green.difference(water).intersection(area), 4, 1500), "water": flat(water.intersection(area), 3, 800),
        "origin": [round(x0, 2), round(z0, 2)], "span": round(float(span), 2), "count": len(rec), "buildings": blob,
    }
    path = OUT / "region.json"
    path.write_text(json.dumps(data, separators=(",", ":")))
    print("region", f"{path.stat().st_size / 1e6:.2f} MB", len(rec), "buildings", {k: len(v) for k, v in lines.items()}, flush=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    layers = {k: Layer(load(k)) for k in ("building", "segment", "land_use", "water", "infrastructure", "address", "division_area")}
    only = set(sys.argv[1:])
    if not only or "region" in only:
        build_region(layers)
    todo = [p for p in CFG["places"] if not only or p["id"] in only]
    jobs = [mp.get_context("fork").Process(target=build_place, args=(p, layers)) for p in todo]
    for group in (jobs[i:i + 4] for i in range(0, len(jobs), 4)):
        for j in group:
            j.start()
        for j in group:
            j.join()
        if any(j.exitcode for j in group):
            sys.exit("a neighborhood failed to build")
