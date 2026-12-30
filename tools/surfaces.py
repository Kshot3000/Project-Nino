"""Makes the ground, brick and sky pictures in public/textures from Poly Haven photos (all CC0).

pip install opencv-python-headless numpy
"""
import json
import sys
import urllib.request
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CACHE, OUT = ROOT / ".cache/polyhaven", ROOT / "public/textures"
UA = {"User-Agent": "texture-fetch/1.0"}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()


def asset(name, kind, res="1k", ext="jpg"):
    path = CACHE / f"{name}_{kind}_{res}.{ext}"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(get(json.loads(get(f"https://api.polyhaven.com/files/{name}"))[kind][res][ext]["url"]))
    return cv2.imread(str(path), cv2.IMREAD_UNCHANGED)


def save(name, img, quality=84):
    OUT.mkdir(parents=True, exist_ok=True)
    p = OUT / f"{name}.webp"
    cv2.imwrite(str(p), np.clip(img, 0, 255).astype("uint8"), [cv2.IMWRITE_WEBP_QUALITY, quality])
    print(p.name, p.stat().st_size // 1024, "KB")


def flatten(lum, sigma):
    """Removes slow light and dark patches, so the tile doesn't show when it repeats."""
    big = np.pad(lum, 256, mode="wrap")
    return lum / cv2.GaussianBlur(big, (0, 0), sigma)[256:-256, 256:-256]


def grey(img):
    return cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype("float32")


def ground(out, name, mean, contrast=1.0, sigma=90):
    d = flatten(grey(asset(name, "Diffuse")), sigma)
    d = 1 + (d - 1) * contrast
    save(out, np.dstack([d * mean] * 3))
    save(out + "_n", asset(name, "nor_gl"), 80)


def brick():
    """Blue and green hold the brick's own light and dark; red says where the brick is and where the mortar is."""
    img = asset("red_brick", "Diffuse").astype("float32")
    redness = img[..., 2] / (img[..., 0] + 1)
    face = np.clip((cv2.GaussianBlur(redness, (0, 0), 1) - 1.35) / 0.45, 0, 1)
    d = flatten(grey(img.astype("uint8")), 120)
    save("brick", np.dstack([d * 128, d * 128, face * 255]))
    save("brick_n", asset("red_brick", "nor_gl"), 80)


def lawn():
    d = flatten(grey(asset("leafy_grass", "Diffuse")), 60)
    save("lawn", np.dstack([d * 128] * 3))
    save("lawn_n", asset("leafy_grass", "nor_gl"), 78)


def sky():
    """Only the clouds: red is how bright a cloud is, green is how much of the sky it covers. The site colours them by the hour."""
    a = asset("kloofendal_48d_partly_cloudy_puresky", "hdri", "4k", "hdr")
    a = a[: a.shape[0] // 2]
    lum = a.mean(axis=2)
    ratio = a[..., 0] / (a[..., 2] + 1e-6)
    cover = np.clip((1.75 - ratio) / 0.6, 0, 1)
    ref = np.percentile(lum[cover > 0.6], 92)
    shade = np.clip(lum / ref, 0, 1) ** (1 / 2.2)
    save("sky", np.dstack([shade * 0, cover * 255, shade * 255]), 82)


if __name__ == "__main__":
    ground("asphalt", "asphalt_04", 128, 1.25)
    ground("concrete", "brushed_concrete", 128, 0.6)
    brick()
    lawn()
    sky()
