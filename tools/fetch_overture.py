"""Download open map data (Overture Maps) for the four towns into .cache/overture.

    pip install -r tools/requirements.txt
    python tools/fetch_overture.py
"""
import json
import os
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely
import shapely.geometry

RELEASE = "2026-12-16.0"
WEST, SOUTH, EAST, NORTH = -88.12, 42.02, -87.88, 42.17
TYPES = [
    ("buildings", "building"), ("transportation", "segment"), ("base", "land_use"),
    ("base", "water"), ("base", "infrastructure"), ("addresses", "address"),
    ("places", "place"), ("divisions", "division_area"),
]
OUT = Path(__file__).resolve().parent.parent / ".cache" / "overture"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    s3 = fs.S3FileSystem(
        anonymous=True, region="us-west-2",
        endpoint_override="s3.us-west-2.amazonaws.com",
        proxy_options=os.environ.get("HTTPS_PROXY"),
    )
    box = lambda k: pc.field("bbox", k)
    for theme, kind in TYPES:
        target = OUT / f"{kind}.json"
        if target.exists():
            continue
        data = ds.dataset(
            f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/",
            filesystem=s3, format="parquet")
        table = data.to_table(filter=(box("xmin") < EAST) & (box("xmax") > WEST)
                              & (box("ymin") < NORTH) & (box("ymax") > SOUTH))
        features = []
        for row in table.to_pylist():
            geom = shapely.from_wkb(row.pop("geometry"))
            row.pop("bbox", None)
            features.append({"geometry": shapely.geometry.mapping(geom), "properties": row})
        target.write_text(json.dumps({"features": features}, default=str))
        print(kind, len(features), flush=True)


if __name__ == "__main__":
    main()
