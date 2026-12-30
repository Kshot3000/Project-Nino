"""Turns raw captures into the web pictures. Usage: python site/tools/pictures.py <raw dir>"""
import sys
from pathlib import Path
from PIL import Image
out = Path("site/public/img/places"); out.mkdir(parents=True, exist_ok=True)
for f in sorted(Path(sys.argv[1]).glob("*.jpg")):
    im = Image.open(f).convert("RGB")
    im.save(out / f"{f.stem}.webp", quality=80, method=6)
    im.resize((800, 450), Image.LANCZOS).save(out / f"{f.stem}-800.webp", quality=78, method=6)
