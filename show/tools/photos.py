"""Makes the site's pictures from free (CC0) photos at polyhaven.com. Nothing is drawn or generated:
each picture is a photo, or a flat view cut out of a 360 photo. Run: python3 -I show/tools/photos.py <cache dir>"""
import io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
from cut import cut
Image.MAX_IMAGE_PIXELS = None
BASE = 'https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/'
cache, pub = sys.argv[1], os.path.join(here, '..', 'public'); os.makedirs(cache, exist_ok=True)
S = json.load(open(os.path.join(here, '..', 'photos.json')))

def get(rel):
    p = os.path.join(cache, rel.replace('/', '__'))
    if not os.path.exists(p):
        r = urllib.request.Request(BASE + rel.replace(' ', '%20'), headers={'User-Agent': 'sample-site-builder/1.0'}); b = urllib.request.urlopen(r, timeout=90).read(); open(p, 'wb').write(b)
    return p
def save(im, name, widths, q):
    for w, tag in widths:
        x = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS); x.save(os.path.join(pub, f'{name}{tag}.webp'), quality=q, method=5)

rels = [f"Tonemapped JPG/{k}.jpg" for k in S['panos']] + [f"Backplates/{v['set']}/jpg_pretty/{v['file']}.jpg" for v in S['photos'].values() if 'file' in v]
with ThreadPoolExecutor(4) as pool: list(pool.map(get, rels))

def pano(k):
    im = Image.open(get(f'Tonemapped JPG/{k}.jpg')).convert('RGB'); save(im, f'pano/{k}', [(4096, ''), (2048, '-s')], 74)
    for n, v in S['photos'].items():
        if v.get('pano') == k:
            t = os.path.join(cache, f'{n}.png'); src = im if im.width <= 12000 else im.resize((12000, 6000), Image.LANCZOS); cut(src, v['at'][0], v['at'][1], v['at'][2], *v.get('size', [1600, 1066]), t); save(Image.open(t), f'p/{n}', [(1600, ''), (800, '-s')], 80)
def flat(n):
    v = S['photos'][n]; im = Image.open(get(f"Backplates/{v['set']}/jpg_pretty/{v['file']}.jpg")); im.draft('RGB', (3200, 3200)); save(im.convert('RGB'), f'p/{n}', [(1600, ''), (800, '-s')], 80)
with ThreadPoolExecutor(2) as pool: list(pool.map(pano, S['panos']))
with ThreadPoolExecutor(4) as pool: list(pool.map(flat, [n for n, v in S['photos'].items() if 'file' in v]))
