"""One connected house. Every room is drawn by rooms.py at its own origin and placed here.
Plan: x to the right for someone walking in, -y is the street, z up; metres; origin on the floor in the middle of the entry hall."""
import math
import bpy
from mathutils import Matrix as M, Vector as V
import rooms
UP = 3.04
PLACE = {  # x, y, z, turn
    'entry': (0, 0, 0, 0), 'living_kitchen': (-7.39, -.2, 0, 0), 'dining': (4.79, -1.15, 0, 180),
    'upstairs_hall': (0, 0, UP, 0), 'bedroom': (-4.89, -1.0, UP, 0), 'bathroom': (3.94, -.6, UP, -90)}
SIZE = {'entry': (-1.95, -3.5, 1.95, 3.5), 'living_kitchen': (-5, -3.3, 5.2, 3.3), 'dining': (-2.6, -2.35, 2.6, 2.35),
        'upstairs_hall': (-1.95, -3.5, 1.95, 3.5), 'bedroom': (-2.7, -2.5, 2.7, 2.5), 'bathroom': (-1.9, -1.75, 1.9, 1.75)}
DOORS = [  # rooms joined, centre and width of the opening along the wall, wall plane x, floor height
    ('entry', 'living_kitchen', -1.9, 1.30, -2.07, 0), ('entry', 'dining', -2.68, 1.25, 2.07, 0),
    ('upstairs_hall', 'bedroom', -2.5, .95, -2.07, UP), ('upstairs_hall', 'bathroom', -1.75, .85, 2.07, UP)]


def matrix(k):
    x, y, z, a = PLACE[k]
    return M.Translation((x, y, z)) @ M.Rotation(math.radians(a), 4, 'Z')


def build():
    rooms.HOME = True
    out, sc = {}, bpy.context.scene
    for k in PLACE:
        had = set(sc.collection.objects)
        info = getattr(rooms, k)()
        t = matrix(k)
        new = [o for o in sc.collection.objects if o not in had]
        for o in new:
            o.matrix_world = t @ (M.Translation(o.location) if o.type == 'LIGHT' else M.Identity(4))
            if o.type == 'LIGHT':
                o.name = k + '_light'
        info['objs'] = [o for o in new if o.type == 'MESH' and not o.name.startswith('blocker')]
        info['eye'], info['tgt'] = t @ V(info['view'][0]), t @ V(info['view'][1])
        out[k] = info
    return out


def rect(x0, y0, x1, y1):
    """Blender plan to website plan (z = -y)."""
    return [round(q, 3) for q in (min(x0, x1), -max(y0, y1), max(x0, x1), -min(y0, y1))]


def walk(info):
    import numpy as np
    sx, sy, rise, run, n = rooms.STAIR
    ye, W = sy + run * n, {'rooms': {}, 'doors': [], 'stairs': [], 'blocks': []}
    for k, i in info.items():
        t, z = matrix(k), PLACE[k][2]
        x0, y0, x1, y1 = SIZE[k]
        a, b = t @ V((x0, y0, 0)), t @ V((x1, y1, 0))
        R = (min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y))
        well = {'entry': (sx - .06, sy - .06, 1.95, 3.5), 'upstairs_hall': (sx - .10, sy + .70, 1.95, ye)}.get(k)
        import furn
        fl = furn.cut(R, well)
        # furniture on a 10 cm grid, up to head height; what cannot be reached from the view point is filled in
        S = .1
        w, d = round((R[2] - R[0]) / S), round((R[3] - R[1]) / S)
        g = np.zeros((w, d), bool)

        def mark(vs):
            xs, ys, zs = [v.x for v in vs], [v.y for v in vs], [v.z - z for v in vs]
            if max(zs) < .12 or min(zs) > 1.75:
                return
            u = [int(math.floor((q + e - R[0]) / S)) for q, e in ((min(xs), .03), (max(xs), -.03))]
            v = [int(math.floor((q + e - R[1]) / S)) for q, e in ((min(ys), .03), (max(ys), -.03))]
            g[max(0, u[0]):max(0, u[1] + 1), max(0, v[0]):max(0, v[1] + 1)] = True
        for o in i['objs']:
            nm = o.name.split('.')[0]
            if nm in ('floor', 'ceiling', 'rug', 'shaft', 'can', 'door', 'stair', 'lantern', 'rail') or nm.startswith('wall_'):
                continue
            vs = [t @ v.co for v in o.data.vertices]
            if not vs:
                continue
            if max(max(v[c] for v in vs) - min(v[c] for v in vs) for c in (0, 1)) < 1.3 or len(o.data.polygons) < 40:
                mark(vs)
            else:
                for p in o.data.polygons:
                    mark([vs[q] for q in p.vertices])
        free = np.zeros_like(g)
        q = [(int((i['eye'].x - R[0]) / S), int((i['eye'].y - R[1]) / S))]
        assert not g[q[0]], k + ': view point stands in furniture'
        while q:
            a, b = q.pop()
            if 0 <= a < w and 0 <= b < d and not g[a, b] and not free[a, b]:
                free[a, b] = True
                q += [(a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)]
        g = ~free
        if well:
            g[int((well[0] - R[0]) / S):int(math.ceil((well[2] - R[0]) / S)), int((well[1] - R[1]) / S):int(math.ceil((well[3] - R[1]) / S))] = False
        while g.any():                                             # biggest-first rectangles
            best = (0,)
            hgt = np.zeros(d, int)
            for a in range(w):
                hgt = np.where(g[a], hgt + 1, 0)
                for b in range(d):
                    m = 10 ** 6
                    for c in range(b, d):
                        m = min(m, hgt[c])
                        if not m:
                            break
                        if m * (c - b + 1) > best[0]:
                            best = (m * (c - b + 1), a - m + 1, a + 1, b, c + 1)
            _, a0, a1, b0, b1 = best
            g[a0:a1, b0:b1] = False
            W['blocks'].append({'room': k, 'rect': rect(R[0] + a0 * S, R[1] + b0 * S, R[0] + a1 * S, R[1] + b1 * S)})
        v = i['tgt'] - i['eye']
        W['rooms'][k] = {'y': z, 'floor': [rect(*f) for f in fl],
                         'view': [round(i['eye'].x, 3), round(-i['eye'].y, 3), round(math.atan2(-v.x, v.y), 3), round(math.atan2(v.z, math.hypot(v.x, v.y)), 3)]}
        # the whole width of the stair needs 70 cm of clear floor at both ends
        for nm, y0c, y1c in (('entry', sy - .75, sy - .08), ('upstairs_hall', ye + .02, ye + .72)):
            if k == nm:
                c = free[int((sx + .1 - R[0]) / S):int((1.9 - R[0]) / S), int((y0c - R[1]) / S):int((y1c - R[1]) / S)]
                assert c.size and c.all(), k + ': the stair is blocked'
        # feet can get from the view point to every doorway
        for a, b, c, ww, px, _ in DOORS:
            if k in (a, b):
                e = R[0] + .15 if abs(px - R[0]) < .3 else R[2] - .15
                assert free[int((e - R[0]) / S), int((c - R[1]) / S)], f'{k}: doorway {a}-{b} is blocked'
    for a, b, c, w, px, _ in DOORS:
        W['doors'].append({'a': a, 'b': b, 'rect': rect(px - .125, c - w / 2 + .02, px + .125, c + w / 2 - .02)})
    xm = round((sx + 1.95) / 2, 3)
    W['stairs'].append({'a': 'entry', 'b': 'upstairs_hall', 'rect': rect(sx + .05, sy - .06, 1.95, ye), 'from': [xm, round(-sy, 3), 0], 'to': [xm, round(-ye, 3), UP]})
    return W
