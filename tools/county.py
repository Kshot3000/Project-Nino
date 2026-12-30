"""Adds Cook County Assessor open data to the neighborhood files: what each house is, and what it sold for.

Run after build_data.py. Buyer, seller, owner and taxpayer names are never requested.
"""
import json
import math
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "tools/places.json").read_text())
CACHE = ROOT / ".cache/county"
BASE = "https://datacatalog.cookcountyil.gov/resource/"
LON0, LAT0 = CFG["origin"]
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132

SUFFIX = {"STREET": "ST", "AVENUE": "AVE", "AV": "AVE", "ROAD": "RD", "DRIVE": "DR", "LANE": "LN", "COURT": "CT", "CIRCLE": "CIR",
          "PLACE": "PL", "TERRACE": "TER", "TERR": "TER", "TRAIL": "TRL", "TR": "TRL", "PARKWAY": "PKWY", "BOULEVARD": "BLVD", "HIGHWAY": "HWY",
          "NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W", "NORTHWEST": "NW", "SQUARE": "SQ"}


def get(dataset, **params):
    """All rows of a query, a page at a time."""
    rows, page = [], 20000
    while True:
        q = urllib.parse.urlencode({f"${k}": v for k, v in params.items()} | {"$limit": page, "$offset": len(rows), "$order": ":id"})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(f"{BASE}{dataset}.json?{q}", timeout=120) as r:
                    got = json.load(r)
                break
            except (urllib.error.URLError, TimeoutError):
                if attempt == 4:
                    raise
                time.sleep(2 ** attempt)
        rows += got
        if len(got) < page:
            return rows


def by_pin(dataset, pins, select, extra=""):
    out = []
    for i in range(0, len(pins), 250):
        chunk = ",".join(f"'{p}'" for p in pins[i:i + 250])
        out += get(dataset, select=select, where=f"pin in({chunk}){extra}")
    return out


def fetch(cfg):
    path = CACHE / f"{cfg['id']}.json"
    if path.exists():
        return json.loads(path.read_text())
    lon, lat = cfg["center"]
    dx, dz = cfg.get("half", 560) / KX, cfg.get("half", 560) / KZ
    parcels = get("pabr-t5kh", select="pin,class,lon,lat",
                  where=f"lon between {lon - dx} and {lon + dx} and lat between {lat - dz} and {lat + dz}")
    pins = sorted({p["pin"].zfill(14) for p in parcels})
    data = {
        "parcels": parcels,
        "address": by_pin("3723-97qp", pins, "pin,year,prop_address_full", " and year >= 2023"),
        "homes": by_pin("x54s-btds", pins, "pin,year,card,class,pin_num_cards,tieback_proration_rate,char_yrblt,char_bldg_sf,char_land_sf,char_beds,char_fbath,char_hbath,"
                        "char_frpl,char_type_resd,char_gar1_size,char_gar1_att,char_ext_wall,char_bsmt,char_bsmt_fin,char_air,char_roof_cnst", " and year >= 2023"),
        "sales": by_pin("wvhk-k5uv", pins, "pin,class,sale_date,sale_price", " and is_multisale=false and sale_filter_less_than_10k=false"
                        " and sale_filter_deed_type=false and sale_filter_same_sale_within_365=false"),
    }
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))
    return data


def norm(a):
    words = re.sub(r"[^A-Z0-9 ]", " ", a.upper()).split()
    return " ".join(SUFFIX.get(w, w) for w in words)


def loose(a):
    """The same address without its N, S, E or W, which the two sources don't always agree on."""
    return " ".join(w for w in norm(a).split() if w not in ("N", "S", "E", "W"))


def num(row, key):
    try:
        return int(float(row.get(key) or 0))
    except ValueError:
        return 0


def facts(h):
    f = {"y": num(h, "char_yrblt"), "sf": num(h, "char_bldg_sf"), "lot": num(h, "char_land_sf"), "bd": num(h, "char_beds"),
         "ba": num(h, "char_fbath"), "hb": num(h, "char_hbath"), "fp": num(h, "char_frpl")}
    for k, col in (("st", "char_type_resd"), ("wall", "char_ext_wall"), ("gar", "char_gar1_size"), ("bs", "char_bsmt"), ("bf", "char_bsmt_fin")):
        f[k] = h.get(col)
    f["ac"] = 1 if h.get("char_air") == "Central A/C" else 0
    return {k: v for k, v in f.items() if v}


def merge(cfg):
    raw = fetch(cfg)
    out = ROOT / f"public/data/{cfg['id']}.json"
    place = json.loads(out.read_text())
    where = {p["pin"].zfill(14): ((float(p["lon"]) - LON0) * KX - place["x"], (LAT0 - float(p["lat"])) * KZ - place["z"]) for p in raw["parcels"]}
    address, homes, sales = {}, {}, defaultdict(dict)
    for a in sorted(raw["address"], key=lambda a: a["year"]):
        if a.get("prop_address_full"):
            address[a["pin"].zfill(14)] = a["prop_address_full"]
    for h in sorted(raw["homes"], key=lambda h: (float(h["year"]), -float(h["card"]))):
        homes[h["pin"].zfill(14)] = h
    for s in raw["sales"]:
        sales[s["pin"].zfill(14)][s["sale_date"][:10]] = int(float(s["sale_price"]))
    exact, near = defaultdict(list), defaultdict(list)
    for pin in homes:
        if pin in address:
            exact[norm(address[pin])].append(pin)
            near[loose(address[pin])].append(pin)
    used, matched, houses = set(), 0, 0
    for b in place["buildings"]:
        b.pop("f", None)
        b.pop("s", None)
    order = sorted((b for b in place["buildings"] if b["k"] == "h"), key=lambda b: -b["a"])
    for b in order:
        houses += 1

        def dist(p):
            return math.hypot(where[p][0] - b["x"], where[p][1] - b["z"])
        pins = []
        if b.get("n"):
            pins = exact.get(norm(b["n"])) or near.get(loose(b["n"])) or []
        pins = [p for p in pins if p not in used and dist(p) < 70]
        if len(pins) != 1:
            continue  # no match, or several homes share the address
        used.add(pins[0])
        matched += 1
        b["f"] = facts(homes[pins[0]])
        got = sorted(sales.get(pins[0], {}).items(), reverse=True)[:6]
        if got:
            b["s"] = [[d, p] for d, p in got]
    out.write_text(json.dumps(place, separators=(",", ":")))
    print(f"{cfg['id']}: {len(where)} parcels, {len(homes)} homes on record, {matched} of {houses} houses matched, "
          f"{sum('s' in b for b in place['buildings'])} with sales, {out.stat().st_size // 1024} KB")
    return place, raw


if __name__ == "__main__":
    want = sys.argv[1:]
    for c in CFG["places"]:
        if not want or c["id"] in want:
            merge(c)
    # Every sample home in one small file, for searching across neighborhoods
    every = [{"place": c["id"], "town": c["town"], "i": i, **{k: li[k] for k in ("street", "price", "beds", "baths", "sqft", "near")}}
             for c in CFG["places"] for i, li in enumerate(json.loads((ROOT / f"public/data/{c['id']}.json").read_text())["listings"])]
    (ROOT / "public/data/homes.json").write_text(json.dumps(every, separators=(",", ":")))
    print(f"homes.json: {len(every)} sample homes")
