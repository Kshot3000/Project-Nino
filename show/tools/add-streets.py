"""Adds real-photo streets to the site: python3 -I show/tools/add-streets.py <street-walk folder> [id ...]
Reads that folder's data/places.json. Each street with "walk" becomes show/public/streets/<id>/ and one entry in show/cities.json.
A new city needs nothing else: the globe, the city list and the credits are built from cities.json."""
import json, math, os, re, shutil, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..'); src = sys.argv[1]; only = set(sys.argv[2:]); listing = os.path.join(root, 'cities.json')
LAND = {'kansas-city-missouri': 21}
cities = {c['id']: c for c in (json.load(open(listing)) if os.path.exists(listing) else [])}
out = os.path.join(root, 'public', 'streets'); os.makedirs(out, exist_ok=True)

def put(a, b):  # the largest pictures are made a little smaller, so a street loads on a phone connection
    os.makedirs(os.path.dirname(b), exist_ok=True)
    if os.path.getsize(a) > 430_000 and '/hi/' in a.replace(os.sep, '/'): Image.open(a).save(b, quality=62, method=4)
    else: shutil.copyfile(a, b)

for P in json.load(open(os.path.join(src, 'data', 'places.json'))):
    id = re.sub(r'[^a-z]+', '-', P['name'].lower()).strip('-')
    world = os.path.join(src, 'data', P['dir'] + '0.webp')
    if os.path.exists(world) and P.get('walk') and not os.path.exists(os.path.join(out, 'world.webp')): shutil.copyfile(world, os.path.join(out, 'world.webp'))
    if not P.get('walk') or (only and id not in only): continue
    base = os.path.join(src, P['base']); sc = json.load(open(os.path.join(base, 'scene.json'))); jobs = []
    for d in ('p', 'hi'): jobs += [(os.path.join(base, d, f), os.path.join(out, id, d, f)) for f in sorted(os.listdir(os.path.join(base, d)))]
    jobs += [(os.path.join(src, 'data', f"{P['dir']}{k}.webp"), os.path.join(out, id, 'air', f'{k}.webp')) for k in range(1, P['levels'])]
    with ThreadPoolExecutor(4) as pool: list(pool.map(lambda j: put(*j), jobs))
    taken = (re.search(r'Taken ([A-Z][a-z]+ \d{4})', sc.get('note', '')) or [None, ''])[1]
    json.dump({k: sc[k] for k in ('who', 'source', 'dmax', 'side', 'photos', 'end') if k in sc}, open(os.path.join(out, id, 'scene.json'), 'w'), separators=(',', ':'))
    # land on a chosen photo instead of the first ones, when the start of a street looks worse than the rest
    land, at = LAND.get(id), P['at']
    if land:
        (x0, y0), (x1, y1) = sc['photos'][3]['t'][:2], sc['photos'][land]['t'][:2]; at = [at[0] + (x1 - x0) / (111320 * math.cos(math.radians(at[1]))), at[1] + (y1 - y0) / 110900]
        f = os.path.join(out, id, 'scene.json'); j = json.load(open(f)); j['land'] = land; json.dump(j, open(f, 'w'), separators=(',', ':'))
    town, state = P['name'].split(', ')
    cities[id] = {'id': id, 'town': town, 'state': state, 'lon': P['lon'], 'lat': P['lat'], 'at': at, 'levels': P['levels'], 'photos': len(sc['photos']), 'taken': taken, 'who': sc['who'], 'source': sc['source']}
    print(id, len(jobs), 'files')
json.dump(list(cities.values()), open(listing, 'w'), indent=1)
