"""Fences, hedges, patios, poles and hydrants, set on real lot lines from Cook County's open parcel map (2021).

Run after build_data.py. The lot lines are real. Which yards have a fence, and what stands in them, is made up. No owner data is requested.
"""
import json
import math
import random
import sys
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, MultiLineString, Point, Polygon, shape
from shapely.ops import linemerge, substring

from county import CACHE, CFG, KX, KZ, LAT0, LON0, ROOT, get

KINDS = ["fence_privacy", "fence_picket", "hedge", "fence_gate", "patio_set", "basketball_hoop", "trash_bin", "kids_bike", "hydrant", "utility_pole", "fence_post", "air_conditioner"]
STEP = {"fence_privacy": 2.4, "fence_picket": 2.4, "hedge": 2.0}


def flat(poly):
    p = Polygon(np.array(poly[0], float).reshape(-1, 2) / 100, [np.array(r, float).reshape(-1, 2) / 100 for r in poly[1:]])
    return p if p.is_valid else p.buffer(0)


def lines(g):
    if g.is_empty:
        return []
    if g.geom_type in ("LineString", "LinearRing"):
        return [g]
    return [x for x in getattr(g, "geoms", []) for x in lines(x)]


def lots(d):
    f = CACHE / f"parcels-{d['id']}.json"
    if not f.exists():
        r = d["half"] + 60
        lon = [LON0 + (d["x"] + s * r) / KX for s in (-1, 1)]
        lat = [LAT0 - (d["z"] - s * r) / KZ for s in (-1, 1)]
        rows = get("77tz-riq7", select="pin10,the_geom", where=f"longitude between {lon[0]:.6f} and {lon[1]:.6f} and latitude between {lat[0]:.6f} and {lat[1]:.6f}")
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(rows))
    out = {}
    for row in json.loads(f.read_text()):
        if not row.get("the_geom"):
            continue
        g = shapely.transform(shape(row["the_geom"]), lambda p: np.column_stack([(p[:, 0] - LON0) * KX - d["x"], (LAT0 - p[:, 1]) * KZ - d["z"]]))
        out[row["pin10"]] = max(getattr(g, "geoms", [g]), key=lambda x: x.area).buffer(0).simplify(0.25)
    return out


def build(cfg):
    path = ROOT / f"public/data/{cfg['id']}.json"
    d = json.loads(path.read_text())
    rng = random.Random(cfg["id"] + "yards")
    parcels = lots(d)
    pins = list(parcels)
    index = shapely.STRtree([parcels[p] for p in pins])
    walls = []
    for b in d["buildings"]:
        c, s = math.cos(b["r"]), math.sin(b["r"])
        at = lambda x, z: (b["x"] + x * c + z * s, b["z"] - x * s + z * c)
        walls += [Polygon([at(r[0], r[1]), at(r[2], r[1]), at(r[2], r[3]), at(r[0], r[3])]) for r in b.get("w") or []]
        if b.get("p"):
            walls.append(flat([b["p"]]))
    road = shapely.union_all([flat(p) for p in d["road"]])
    solid = shapely.union_all(walls)
    paved = shapely.union_all([road, *[flat(p) for k in ("drive", "walk", "water", "ballast") for p in d[k]]])
    stop, near_road = shapely.union_all([solid.buffer(0.15), paved.buffer(0.2)]), road.buffer(9)
    for g in (stop, near_road, solid):
        shapely.prepare(g)
    trunks = shapely.STRtree([Point(t[0], t[1]) for t in d["trees"] if t[2] < 4])
    out, used = [], defaultdict(list)

    def put(kind, x, z, a, w=1.0):
        if max(abs(x), abs(z)) < d["half"] - 2:
            out.append([KINDS.index(kind), round(x, 2), round(z, 2), round(a % (2 * math.pi), 3), round(w, 3)])

    def run(kind, line):
        """Panels along a line, skipping paving, buildings and lines a neighbor has fenced already."""
        for a, b in zip(line.coords, line.coords[1:]):
            n = max(1, round(math.dist(a, b) / STEP[kind]))
            size = math.dist(a, b) / n
            if size < 1:
                continue
            turn = math.atan2(-(b[1] - a[1]), b[0] - a[0])
            for i in range(n):
                p, q = [(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n) for t in (i, i + 1)]
                x, z = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
                k = (int(x // 4), int(z // 4))
                if any(math.hypot(x - u, z - v) < 1.5 for e in (-1, 0, 1) for f in (-1, 0, 1) for u, v in used[(k[0] + e, k[1] + f)]):
                    continue
                if shapely.intersects(stop, LineString([p, q])):
                    continue
                used[k].append((x, z))
                put(kind, x, z, turn, size / STEP[kind])

    fenced, rears = 0, []
    for b in d["buildings"]:
        if b["k"] != "h" or not b.get("w"):
            continue
        found = index.query(Point(b["x"], b["z"]), predicate="intersects")
        if not len(found):
            continue
        lot = parcels[pins[found[0]]]
        if not 250 < lot.area < 6000:
            continue
        c, s = math.cos(b["r"]), math.sin(b["r"])
        at = lambda x, z: (b["x"] + x * c + z * s, b["z"] - x * s + z * c)
        rects = b["w"]
        x0, x1, z0, z1 = min(r[0] for r in rects), max(r[2] for r in rects), min(r[1] for r in rects), max(r[3] for r in rects)
        cut = z0 + (z1 - z0) * 0.3
        behind = Polygon([at(-200, cut), at(200, cut), at(200, -200), at(-200, -200)])
        edge = lot.exterior.intersection(behind).difference(near_road)
        far = Polygon([at(-200, z0 - 4), at(200, z0 - 4), at(200, -200), at(-200, -200)])
        for l in lines(lot.exterior.intersection(far).difference(road.buffer(16))):
            for p, q in zip(l.coords, l.coords[1:]):
                if math.dist(p, q) > 8 and abs((q[0] - p[0]) * c - (q[1] - p[1]) * s) / math.dist(p, q) > 0.85:
                    rears.append(LineString([p, q]))
        r = rng.random()
        kind = "fence_privacy" if r < 0.3 else "fence_picket" if r < 0.36 else "hedge" if r < 0.44 else None
        if kind:
            fenced += 1
            for l in lines(linemerge(edge) if edge.geom_type == "MultiLineString" else edge):
                run(kind, l)
            if kind != "hedge":  # From the lot line back to the house, with a gate on one side
                row = lines(LineString([at(-200, cut), at(200, cut)]).intersection(lot))
                if row:
                    u = sorted((p[0] - b["x"]) * c - (p[1] - b["z"]) * s for p in (row[0].coords[0], row[0].coords[-1]))
                    for m, (p, q) in enumerate([(u[0], x0), (x1, u[1])]):
                        if not 0.9 < q - p < 14:
                            continue
                        if m == 0 and q - p > 1.6:
                            mid = at(q - 0.7, cut)
                            if not shapely.contains_xy(stop, *mid):
                                put("fence_gate", *mid, b["r"])
                            q -= 1.3
                        run(kind, LineString([at(p, cut), at(q, cut)]))
        yard = lot.buffer(-2.2)
        if rng.random() < 0.34:
            spot = at(rng.uniform(x0 + 1.5, max(x0 + 1.6, x1 - 1.5)), z0 - 2.6)
            if yard.contains(Point(spot)) and not solid.intersects(Point(spot).buffer(1.5)) and not len(trunks.query(Point(spot).buffer(1.6), predicate="intersects")):
                put("patio_set", *spot, rng.uniform(0, 6.28))
        if b.get("g"):
            gx, gz, gw = b["g"]
            side = 1 if gx > (x0 + x1) / 2 else -1
            if rng.random() < 0.09:
                put("basketball_hoop", *at(gx + side * (gw / 2 + 0.7), gz + 3.4), b["r"] - side * math.pi / 2)
            if rng.random() < 0.4:
                wall = max((r for r in rects if r[0] - 0.1 <= gx <= r[2] + 0.1), key=lambda r: r[3], default=None)
                if wall:
                    x = (wall[2] + 0.45) if side > 0 else (wall[0] - 0.45)
                    for m in range(2):
                        spot = at(x, gz - 0.7 - 0.75 * m)
                        if not shapely.contains_xy(solid, *spot):
                            put("trash_bin", *spot, b["r"] + side * math.pi / 2)
        if (b.get("f") or {}).get("ac"):  # The county says which homes have central air
            for x, z in ((x0 + 1.4, z0 - 0.75), (x1 - 1.4, z0 - 0.75), (x0 - 0.75, z0 + 1.5)):
                spot = at(x, z)
                if not solid.intersects(Point(spot).buffer(0.45)) and not paved.intersects(Point(spot).buffer(0.4)):
                    put("air_conditioner", *spot, b["r"])
                    break
        if rng.random() < 0.04 and b.get("d"):
            put("kids_bike", *at(b["d"][0] + rng.choice([-2.4, 2.4]), b["d"][1] + 4.5), rng.uniform(0, 6.28))

    # Power lines run along the backs of the lots, away from the street
    poles, wires, seen = 0, [], []
    for l in sorted(lines(linemerge(shapely.unary_union([x for x in rears]).simplify(0.6))) if rears else [], key=lambda l: -l.length):
        if l.length < 70 or any(l.interpolate(0.5, normalized=True).distance(o) < 25 for o in seen):
            continue
        seen.append(l)
        n = max(2, round(l.length / 40))
        row = []
        for i in range(n + 1):
            p, q = l.interpolate(i / n, normalized=True), l.interpolate(min(1, i / n + 0.02), normalized=True)
            r = l.interpolate(max(0, i / n - 0.02), normalized=True)
            if solid.distance(p) < 1.6 or paved.distance(p) < 0.8 or max(abs(p.x), abs(p.y)) > d["half"] - 3:
                if len(row) > 1:
                    wires.append(row)
                row = []
                continue
            row.append([round(p.x, 1), round(p.y, 1), round(math.atan2(-(q.y - r.y), q.x - r.x) + math.pi / 2, 3)])
        if len(row) > 1:
            wires.append(row)
    for row in wires:
        for x, z, a in row:
            put("utility_pole", x, z, a)
            poles += 1

    grass = road.buffer(0.75).exterior if road.geom_type == "Polygon" else road.buffer(0.75).boundary
    hydrants = []
    for l in lines(grass):
        for i in range(int(l.length // 45)):
            p = l.interpolate(20 + i * 45)
            if paved.distance(p) > 0.3 and all(p.distance(o) > 130 for o in hydrants):
                hydrants.append(p)
                q = shapely.ops.nearest_points(road, p)[0]
                put("hydrant", p.x, p.y, math.atan2(q.x - p.x, q.y - p.y))
    d["yard"], d["wires"] = out, wires
    path.write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False))
    print(cfg["id"], len(parcels), "lots;", fenced, "yards enclosed;", poles, "poles;", len(hydrants), "hydrants;", len(out), "pieces", flush=True)


for place in CFG["places"]:
    if len(sys.argv) < 2 or place["id"] in sys.argv[1:]:
        build(place)
