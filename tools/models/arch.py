"""House building kit. Metres, Z up, front of the house faces -Y (exports to glTF Y up, front +Z)."""
import math, os
import bpy
from mathutils import Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = {'siding': 1.016, 'shake': 1.6, 'brick': 1.2192, 'roof': 2.0, 'stone': 1.9, 'concrete': 2.4}
# name: texture, colour factor (linear), roughness, metallic
MATS = {
    'siding': ('siding', (.62, .66, .68), 1, 0), 'siding2': ('shake', (.62, .66, .68), 1, 0),
    'brick': ('brick', (1, 1, 1), 1, 0), 'stone': ('stone', (1, 1, 1), 1, 0),
    'roof': ('roof', (.17, .16, .155), 1, 0), 'concrete': ('concrete', (1, 1, 1), 1, 0),
    'trim': (None, (.84, .84, .82), .5, 0), 'door': (None, (.30, .025, .02), .35, 0),
    'shutter': (None, (.02, .03, .045), .5, 0), 'garage': (None, (.80, .80, .77), .5, 0),
    'glass': (None, (.035, .045, .055), .04, 0), 'curtain': (None, (.62, .59, .53), .9, 0),
    'metal': (None, (.035, .035, .038), .4, .6), 'brass': (None, (.75, .52, .22), .3, 1),
    'lamp': (None, (1, .78, .5), .4, 0),
}
LOW = False


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    tex, col, rough, metal = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if name == 'lamp':
        p.inputs['Emission Color'].default_value = (*col, 1)
        p.inputs['Emission Strength'].default_value = 1
    if not tex:
        p.inputs['Base Color'].default_value = (*col, 1)
        return m

    def img(suffix, data):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(os.path.join(HERE, 'tex', f'{tex}_{suffix}.png'), check_existing=True)
        if data:
            n.image.colorspace_settings.name = 'Non-Color'
        return n
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    nt.links.new(img('c', 0).outputs['Color'], mix.inputs['A'])
    mix.inputs['B'].default_value = (*col, 1)
    nt.links.new(mix.outputs['Result'], p.inputs['Base Color'])
    if not LOW:
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(img('n', 1).outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(img('r', 1).outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], p.inputs['Roughness'])
    return m


class Wall:
    """Local frame on a wall: u along it (left to right seen from outside), v up from z0, d outwards."""
    def __init__(s, b, a, c, z0):
        s.b, s.o = b, V((a[0], a[1], z0))
        s.t = (V((c[0], c[1], 0)) - V((a[0], a[1], 0)))
        s.w = s.t.length
        s.t.normalize()
        s.n = V((s.t.y, -s.t.x, 0))

    def p(s, u, v, d=0):
        return s.o + s.t * u + V((0, 0, v)) + s.n * d

    def box(s, u0, u1, v0, v1, d0, d1, mat, back=False):
        p = s.p
        f = [((u0, v0, d1), (u1, v0, d1), (u1, v1, d1), (u0, v1, d1)), ((u1, v0, d1), (u1, v0, d0), (u1, v1, d0), (u1, v1, d1)),
             ((u0, v0, d0), (u0, v0, d1), (u0, v1, d1), (u0, v1, d0)), ((u0, v1, d1), (u1, v1, d1), (u1, v1, d0), (u0, v1, d0)),
             ((u0, v0, d0), (u1, v0, d0), (u1, v0, d1), (u0, v0, d1))]
        if back:
            f.append(((u1, v0, d0), (u0, v0, d0), (u0, v1, d0), (u1, v1, d0)))
        for q in f:
            s.b.poly([p(*c) for c in q], mat)

    def flat(s, u0, u1, v0, v1, d, mat):
        s.b.poly([s.p(u0, v0, d), s.p(u1, v0, d), s.p(u1, v1, d), s.p(u0, v1, d)], mat)


class Build:
    def __init__(s, name):
        s.name, s.v, s.f, s.uv, s.m, s.mats = name, [], [], [], [], []

    def poly(s, pts, mat):
        pts = [V(p) for p in pts]
        n = V((0, 0, 0))
        for i in range(len(pts)):
            a, c = pts[i], pts[(i + 1) % len(pts)]
            n += V(((a.y - c.y) * (a.z + c.z), (a.z - c.z) * (a.x + c.x), (a.x - c.x) * (a.y + c.y)))
        if n.length < 1e-9:
            return
        n.normalize()
        u = V((1, 0, 0)) if abs(n.z) > .995 else V((0, 0, 1)).cross(n).normalized()
        w, k = n.cross(u), 1 / TEX.get(MATS[mat][0], 1)
        i0 = len(s.v)
        s.v += pts
        s.f.append(list(range(i0, i0 + len(pts))))
        s.uv += [(p.dot(u) * k, p.dot(w) * k) for p in pts]
        if mat not in s.mats:
            s.mats.append(mat)
        s.m.append(s.mats.index(mat))

    def box(s, x0, x1, y0, y1, z0, z1, mat, top=None):
        c = lambda x, y, z: (x, y, z)
        for q in ([c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), c(x0, y0, z1)], [c(x1, y1, z0), c(x0, y1, z0), c(x0, y1, z1), c(x1, y1, z1)],
                  [c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1), c(x1, y0, z1)], [c(x0, y1, z0), c(x0, y0, z0), c(x0, y0, z1), c(x0, y1, z1)],
                  [c(x0, y1, z0), c(x1, y1, z0), c(x1, y0, z0), c(x0, y0, z0)]):
            s.poly(q, mat)
        s.poly([c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)], top or mat)

    def tube(s, x, y, prof, mat, seg=16):
        if LOW:
            seg = 6
        an = [2 * math.pi * i / seg for i in range(seg)]
        for (z0, r0), (z1, r1) in zip(prof, prof[1:]):
            for i in range(seg):
                a, c = an[i], an[(i + 1) % seg]
                s.poly([(x + r0 * math.cos(a), y + r0 * math.sin(a), z0), (x + r0 * math.cos(c), y + r0 * math.sin(c), z0),
                        (x + r1 * math.cos(c), y + r1 * math.sin(c), z1), (x + r1 * math.cos(a), y + r1 * math.sin(a), z1)], mat)

    # ---- walls
    def wall(s, a, c, z0, z1, mat, holes=(), gable=None, depth=.10):
        """a to c: left to right seen from outside. holes: (u, v0, w, h, kind, options), u is the centre."""
        w = Wall(s, a, c, z0)
        H = z1 - z0
        r = [(h[0] - h[2] / 2, h[0] + h[2] / 2, h[1], h[1] + h[3]) for h in holes]
        us = sorted({0, w.w, *[q for h in r for q in h[:2]]})
        vs = sorted({0, H, *[q for h in r for q in h[2:]]})
        for v0, v1 in zip(vs, vs[1:]):
            run = None
            for u0, u1 in list(zip(us, us[1:])) + [(w.w, None)]:
                solid = u1 is not None and not any(h[0] < (u0 + u1) / 2 < h[1] and h[2] < (v0 + v1) / 2 < h[3] for h in r)
                if solid and run is None:
                    run = u0
                if not solid and run is not None:
                    w.flat(run, u0, v0, v1, 0, mat)
                    run = None
        if gable:
            s.poly([w.p(0, H), w.p(w.w, H), w.p(w.w / 2, H + gable)], mat)
        for h, (u0, u1, v0, v1) in zip(holes, r):
            if not LOW:
                for q in ([(u0, v0, 0), (u0, v0, -depth), (u0, v1, -depth), (u0, v1, 0)], [(u1, v0, -depth), (u1, v0, 0), (u1, v1, 0), (u1, v1, -depth)],
                          [(u0, v1, 0), (u0, v1, -depth), (u1, v1, -depth), (u1, v1, 0)], [(u0, v0, -depth), (u0, v0, 0), (u1, v0, 0), (u1, v0, -depth)]):
                    s.poly([w.p(*c) for c in q], 'trim')
            opt = h[5] if len(h) > 5 else {}
            getattr(s, h[4])(w, u0, u1, v0, v1, mat, **opt)
        return w

    def _case(s, w, u0, u1, v0, v1, mat, sill=True, t=.10, lintel=False):
        """Casing round an opening. Brick walls get a slim frame, a brick header and a stone sill."""
        masonry = mat in ('brick', 'stone')
        t = .045 if masonry else t
        d = .012 if masonry else .028
        w.box(u0 - t, u0, v0, v1, 0, d, 'trim')
        w.box(u1, u1 + t, v0, v1, 0, d, 'trim')
        if masonry:
            if lintel:
                n = max(5, round((u1 - u0 + .3) / .11) | 1)
                e, b = .15, .22
                for i in range(n):
                    a0, a1 = (u0 - e) + (u1 - u0 + 2 * e) * i / n, (u0 - e) + (u1 - u0 + 2 * e) * (i + 1) / n
                    k = i == n // 2
                    w.box(a0 + .004, a1 - .004, v1 + .0, v1 + b + (.05 if k else 0), 0, .035 if k else .016, 'trim' if k else 'brick')
            else:
                w.box(u0 - .12, u1 + .12, v1, v1 + .19, 0, .018, 'concrete')
        else:
            w.box(u0 - t - .02, u1 + t + .02, v1, v1 + .13, 0, .036, 'trim')
            w.box(u0 - t - .045, u1 + t + .045, v1 + .13, v1 + .16, 0, .065, 'trim')
        if sill:
            w.box(u0 - t - .04, u1 + t + .04, v0 - .055, v0, 0, .07, 'concrete' if masonry else 'trim')

    def window(s, w, u0, u1, v0, v1, mat, units=1, grid=(3, 2), style='hung', shutters=False, lintel=False, curtain=True, sill=True):
        if LOW:
            w.flat(u0, u1, v0, v1, -.03, 'glass')
            for a, c in ((u0 - .09, u0), (u1, u1 + .09)):
                w.flat(a, c, v0 - .05, v1 + .12, .02, 'trim')
            w.flat(u0, u1, v1, v1 + .12, .02, 'trim')
            w.flat(u0, u1, v0 - .06, v0, .02, 'trim')
            for i in range(1, units):
                x = u0 + (u1 - u0) * i / units
                w.flat(x - .05, x + .05, v0, v1, -.015, 'trim')
        else:
            s._case(w, u0, u1, v0, v1, mat, lintel=lintel, sill=sill)
            uw = (u1 - u0) / units
            for i in range(units):
                a, c = u0 + uw * i, u0 + uw * (i + 1)
                if i:
                    w.box(a - .045, a + .045, v0, v1, -.1, 0, 'trim')
                    a += .045
                if i < units - 1:
                    c -= .045
                mid = (v0 + v1) / 2
                sashes = [(v0, mid + .02, -.075), (mid - .02, v1, -.045)] if style == 'hung' else [(v0, v1, -.05)]
                for b0, b1, d in sashes:
                    f = .045
                    w.box(a, a + f, b0, b1, d - .03, d, 'trim')
                    w.box(c - f, c, b0, b1, d - .03, d, 'trim')
                    w.box(a + f, c - f, b0, b0 + f, d - .03, d, 'trim')
                    w.box(a + f, c - f, b1 - f, b1, d - .03, d, 'trim')
                    w.flat(a + f, c - f, b0 + f, b1 - f, d - .018, 'glass')
                    if grid:
                        for k in range(1, grid[0]):
                            x = a + f + (c - a - 2 * f) * k / grid[0]
                            w.box(x - .009, x + .009, b0 + f, b1 - f, d - .017, d - .006, 'trim')
                        for k in range(1, grid[1]):
                            y = b0 + f + (b1 - b0 - 2 * f) * k / grid[1]
                            w.box(a + f, c - f, y - .009, y + .009, d - .017, d - .007, 'trim')
        if shutters:
            sw = min(.42, (u1 - u0) * .45)
            g = .06 if mat in ('brick', 'stone') else .115
            for a in (u0 - g - sw, u1 + g):
                if LOW:
                    w.flat(a, a + sw, v0 - .02, v1 + .02, .035, 'shutter')
                    continue
                c, b0, b1 = a + sw, v0 - .02, v1 + .02
                f, mid = .05, (v0 + v1) / 2
                w.flat(a, c, b0, b1, .015, 'shutter')
                w.box(a, a + f, b0, b1, 0, .035, 'shutter')
                w.box(c - f, c, b0, b1, 0, .035, 'shutter')
                for y0, y1 in ((b0, b0 + .07), (mid - .035, mid + .035), (b1 - .07, b1)):
                    w.box(a + f, c - f, y0, y1, 0, .035, 'shutter')
                for y0, y1 in ((b0 + .07, mid - .035), (mid + .035, b1 - .07)):
                    n = max(3, int((y1 - y0) / .062))
                    for k in range(n):
                        y, h = y0 + (y1 - y0) * k / n, (y1 - y0) / n
                        s.poly([w.p(a + f, y, .031), w.p(c - f, y, .031), w.p(c - f, y + h, .016), w.p(a + f, y + h, .016)], 'shutter')

    def door(s, w, u0, u1, v0, v1, mat, side=0, transom=0, glazed=False, surround=False):
        """side: width of sidelights, transom: height of the light above."""
        if LOW:
            w.flat(u0, u1, v0, v1, -.04, 'door' if not side else 'glass')
            if side:
                w.flat(u0 + side, u1 - side, v0, v1 - transom, -.03, 'door')
            return
        s._case(w, u0, u1, v0, v1, 'trim', sill=False, t=.13)
        top = v1 - transom
        a, c = u0, u1
        if side:
            for x0, x1 in ((u0, u0 + side), (u1 - side, u1)):
                w.flat(x0, x1, v0, top, -.06, 'trim')
                w.box(x0 + .07, x1 - .07, v0 + .55, top - .08, -.06, -.05, 'glass')
                for k in (1, 2, 3):
                    y = v0 + .55 + (top - .63 - v0) * k / 4
                    w.box(x0 + .07, x1 - .07, y - .01, y + .01, -.06, -.043, 'trim')
                w.box(x0 + .08, x1 - .08, v0 + .12, v0 + .45, -.06, -.045, 'trim')
            a, c = u0 + side, u1 - side
            w.box(a - .04, a + .02, v0, top, -.1, 0, 'trim')
            w.box(c - .02, c + .04, v0, top, -.1, 0, 'trim')
        if transom:
            w.flat(u0, u1, top, v1, -.055, 'glass')
            w.box(u0, u1, top - .03, top + .04, -.1, 0, 'trim')
            for k in range(1, 5):
                x = u0 + (u1 - u0) * k / 5
                w.box(x - .01, x + .01, top, v1, -.055, -.045, 'trim')
        w.flat(a, c, v0, top, -.06, 'door')
        W, H = c - a, top - v0
        mg, gap = .13, .09
        pw = (W - 2 * mg - gap) / 2
        rows = [(.12, .34), (.40, .72), (.78, .93)] if not glazed else [(.12, .36)]
        for col in (0, 1):
            x = a + mg + col * (pw + gap)
            for r0, r1 in rows:
                y0, y1 = v0 + H * r0, v0 + H * r1
                w.box(x, x + pw, y0, y1, -.06, -.045, 'door')
                w.box(x + .03, x + pw - .03, y0 + .03, y1 - .03, -.045, -.036, 'door')
        if glazed:
            w.box(a + mg, c - mg, v0 + H * .42, v0 + H * .93, -.06, -.05, 'glass')
        w.box(c - .10, c - .05, v0 + .90, v0 + 1.15, -.06, -.03, 'brass')
        w.box(c - .11, c - .04, v0 + 1.0, v0 + 1.02, -.03, .0, 'brass')
        w.box(u0, u1, v0 - .03, v0, -.1, .05, 'concrete')
        if surround:
            for x in (u0 - .28, u1 + .06):
                w.box(x, x + .22, v0, v1 + .05, 0, .07, 'trim')
                w.box(x - .03, x + .25, v0, v0 + .2, 0, .095, 'trim')
                w.box(x - .03, x + .25, v1 - .07, v1 + .05, 0, .095, 'trim')
            w.box(u0 - .32, u1 + .32, v1 + .05, v1 + .33, 0, .10, 'trim')
            m = (u0 + u1) / 2
            e = (u1 - u0) / 2 + .42
            y0, y1 = v1 + .33, v1 + .33 + e * .5
            w.box(m - e, m + e, y0, y0 + .07, 0, .2, 'trim')
            for g, d, k in ((0, .19, 0), ):
                s.poly([w.p(m - e, y0 + .07, d), w.p(m, y1 + .07, d), w.p(m, y1 - .02, d), w.p(m - e + .22, y0 + .07, d)][::-1], 'trim')
                s.poly([w.p(m + e, y0 + .07, d), w.p(m, y1 + .07, d), w.p(m, y1 - .02, d), w.p(m + e - .22, y0 + .07, d)], 'trim')
            s.poly([w.p(m - e + .2, y0 + .07, .1), w.p(m + e - .2, y0 + .07, .1), w.p(m, y1 - .02, .1)], 'trim')
            s.poly([w.p(m - e, y0 + .07, .19), w.p(m, y1 + .07, .19), w.p(m, y1 + .07, 0), w.p(m - e, y0 + .07, 0)][::1], 'trim')
            s.poly([w.p(m, y1 + .07, .19), w.p(m + e, y0 + .07, .19), w.p(m + e, y0 + .07, 0), w.p(m, y1 + .07, 0)], 'trim')

    def slider(s, w, u0, u1, v0, v1, mat):
        s.window(w, u0, u1, v0, v1, mat, units=2, grid=None, style='fixed', sill=False)

    def garage(s, w, u0, u1, v0, v1, mat, rows=4, lights=True, cols=None):
        if LOW:
            w.flat(u0, u1, v0, v1, -.05, 'garage')
            return
        s._case(w, u0, u1, v0, v1, mat if mat in ('brick', 'stone') else 'trim', sill=False, t=.13)
        cols = cols or max(4, round((u1 - u0) / .6))
        h, cw = (v1 - v0) / rows, (u1 - u0) / cols
        for r in range(rows):
            y = v0 + h * r
            w.box(u0, u1, y + .006, y + h - .006, -.10, -.075, 'garage')
            w.flat(u0, u1, y - .006, y + .006, -.095, 'shutter')
            for c in range(cols):
                x = u0 + cw * c
                if r == rows - 1 and lights:
                    w.box(x + .05, x + cw - .05, y + .09, y + h - .07, -.075, -.062, 'garage')
                    w.flat(x + .08, x + cw - .08, y + .12, y + h - .10, -.0605, 'glass')
                    w.box(x + cw / 2 - .009, x + cw / 2 + .009, y + .12, y + h - .1, -.0605, -.052, 'garage')
                else:
                    w.box(x + .05, x + cw - .05, y + .08, y + h - .08, -.075, -.066, 'garage')
                    w.box(x + .09, x + cw - .09, y + .12, y + h - .12, -.066, -.056, 'garage')
        w.box(u0, u1, v0 - .02, v0 + .015, -.1, -.06, 'metal')

    # ---- roofs. Each returns the ridge height.
    def gutter(s, a, c, z, down=()):
        """a to c along the eave, seen from outside left to right. down: positions (u) of downspouts with their length and reach."""
        if LOW:
            return
        w = Wall(s, a, c, z)
        pr = [(0, 0), (.02, -.11), (.075, -.11), (.125, -.02), (.125, 0), (.112, 0), (.112, -.015), (.07, -.09), (.03, -.09), (.012, 0)]
        for (d0, v0), (d1, v1) in zip(pr, pr[1:]):
            s.poly([w.p(0, v0, d0), w.p(0, v1, d1), w.p(w.w, v1, d1), w.p(w.w, v0, d0)], 'trim')
        for u in (0, w.w):
            q = [w.p(u, v, d) for d, v in pr[:5]]
            s.poly(q if u else q[::-1], 'trim')
        for u, bottom, reach in down:
            w.box(u - .04, u + .04, -.30, -.10, .03, .09, 'trim', back=True)
            for k in (0, 1):
                pass
            p = [w.p(u - .04, -.24, .09), w.p(u + .04, -.24, .09), w.p(u + .04, -.24 - reach * .7, -reach + .08), w.p(u - .04, -.24 - reach * .7, -reach + .08)]
            s.poly(p[::-1], 'trim')
            s.poly([q + V((0, 0, -.07)) for q in p][::-1], 'trim')
            w.box(u - .04, u + .04, bottom - z, -.24 - reach * .7, -reach + .015, -reach + .075, 'trim')
            w.box(u - .04, u + .04, bottom - z, bottom - z + .07, -reach + .02, -reach + .35, 'trim')

    def gable(s, x0, x1, y0, y1, z, pitch, axis='x', oh=.35, rake=.25, t=.17, down=True, ends=(1, 1), ground=.05, gut=True):
        """Gable roof over the box, eaves at wall top z. ends: 0 where the end is buried in another roof."""
        P = (lambda a, b, c: V((a, b, c))) if axis == 'x' else (lambda a, b, c: V((-b, a, c)))
        if axis == 'x':
            a0, a1, b0, b1 = x0, x1, y0, y1
        else:
            a0, a1, b0, b1 = y0, y1, -x1, -x0
        half, m = (b1 - b0) / 2, (b0 + b1) / 2
        zr = z + pitch * half + t
        a0, a1 = a0 - (rake if ends[0] else 0), a1 + (rake if ends[1] else 0)
        e = half + oh
        ze = zr - pitch * e
        for sg in (-1, 1):
            q = lambda a, k, dz: P(a, m + sg * k, dz)
            top = [q(a0, e, ze), q(a1, e, ze), q(a1, 0, zr), q(a0, 0, zr)]
            fl = (lambda l: l) if sg < 0 else (lambda l: l[::-1])
            s.poly(fl(top), 'roof')
            und = [q(a0, e, ze - t), q(a0, 0, zr - t), q(a1, 0, zr - t), q(a1, e, ze - t)]
            s.poly(fl(und), 'trim')
            s.poly(fl([q(a0, e, ze - t), q(a1, e, ze - t), q(a1, e, ze), q(a0, e, ze)]), 'trim')
            # boards along the sloping ends
            for a, on, dr in ((a0, ends[0], -1), (a1, ends[1], 1)):
                if not on:
                    continue
                f2 = fl if dr > 0 else (lambda l, fl=fl: fl(l)[::-1])
                s.poly(f2([q(a, e, ze - t - .02), q(a, 0, zr - t - .02), q(a, 0, zr - .02), q(a, e, ze - .02)][::1])[::-1], 'trim')
                if not LOW:
                    o = a + dr * .02
                    s.poly(f2([q(o, e + .02, ze - .06), q(o, 0, zr - .06), q(o, 0, zr + .012), q(o, e + .02, ze + .012)])[::-1], 'metal')
                    s.poly(f2([q(a, e + .02, ze + .012), q(a, 0, zr + .012), q(o, 0, zr + .012), q(o, e + .02, ze + .012)]), 'metal')
            if not LOW:
                # ridge cap
                s.poly(fl([q(a0, .14, zr - pitch * .14 + .02), q(a1, .14, zr - pitch * .14 + .02), q(a1, 0, zr + .03), q(a0, 0, zr + .03)]), 'roof')
                if gut:
                    A, C = q(a0 + .02, e, 0), q(a1 - .02, e, 0)
                    if sg > 0:
                        A, C = C, A
                    L = a1 - a0
                    s.gutter(A, C, ze - .02, [(.32 if ends[0 if sg < 0 else 1] else L - .32, ground, oh + .02)] if down else ())
        return zr

    def hip(s, x0, x1, y0, y1, z, pitch, oh=.45, t=.17, down=True, ground=.05):
        """Hip roof with a flat soffit. The ridge runs along the longer side."""
        X0, X1, Y0, Y1 = x0 - oh, x1 + oh, y0 - oh, y1 + oh
        ze = z + .03 + t
        L, W = X1 - X0, Y1 - Y0
        r = min(L, W) / 2
        zr = ze + pitch * r
        A, B, C, D = V((X0, Y0, ze)), V((X1, Y0, ze)), V((X1, Y1, ze)), V((X0, Y1, ze))
        if L >= W:
            m = (Y0 + Y1) / 2
            p, q = V((X0 + r, m, zr)), V((X1 - r, m, zr))
            fs = [[A, B, q, p], [B, C, q], [C, D, p, q], [D, A, p]]
        else:
            m = (X0 + X1) / 2
            p, q = V((m, Y0 + r, zr)), V((m, Y1 - r, zr))
            fs = [[A, B, p], [B, C, q, p], [C, D, q], [D, A, p, q]]
        for f in fs:
            s.poly(f, 'roof')
        dz = V((0, 0, -t))
        for a, c in ((A, B), (B, C), (C, D), (D, A)):
            s.poly([a + dz, c + dz, c, a], 'trim')
        s.poly([D + dz, C + dz, B + dz, A + dz], 'trim')
        if not LOW:
            up = V((0, 0, .025))
            for a, c in ((A, p), (B, p if L < W else q), (C, q), (D, q if L < W else p), (p, q)):
                d = (c - a)
                sd = V((-d.y, d.x, 0)).normalized() * .13
                dn = V((0, 0, -pitch * .13 * (1 if a is p else .72)))
                s.poly([a + up, a + sd + dn + up, c + sd + dn + up, c + up][::-1], 'roof')
                s.poly([a + up, c + up, c - sd + dn + up, a - sd + dn + up][::-1], 'roof')
            g = .03
            for a, c, dn in ((A, B, 1), (B, C, 0), (C, D, 1), (D, A, 0)):
                w = (c - a).length
                s.gutter(a, c, ze - .02, [(.4, ground, oh + .02), (w - .4, ground, oh + .02)] if down and dn else ())
        return zr

    # ---- extras
    def corner(s, x, y, z0, z1, sx, sy, w=.11):
        """Corner board. sx, sy: which way is outside (+1 or -1)."""
        if LOW:
            return
        o = .025
        s.box(min(x + sx * o, x - sx * w), max(x + sx * o, x - sx * w), min(y + sy * o, y - sy * .02), max(y + sy * o, y - sy * .02), z0, z1, 'trim')
        s.box(min(x + sx * o, x - sx * .02), max(x + sx * o, x - sx * .02), min(y + sy * o, y - sy * w), max(y + sy * o, y - sy * w), z0, z1, 'trim')

    def chimney(s, x0, x1, y0, y1, z0, z1, mat='brick'):
        s.box(x0, x1, y0, y1, z0, z1, mat)
        if LOW:
            return
        s.box(x0 - .04, x1 + .04, y0 - .04, y1 + .04, z1 - .28, z1 - .14, mat)
        s.box(x0 - .08, x1 + .08, y0 - .08, y1 + .08, z1 - .14, z1, mat)
        s.box(x0 - .11, x1 + .11, y0 - .11, y1 + .11, z1, z1 + .07, 'concrete')
        s.tube((x0 + x1) / 2, (y0 + y1) / 2, [(z1 + .07, .12), (z1 + .4, .12), (z1 + .4, .17), (z1 + .46, .15), (z1 + .46, 0)], 'metal', 12)

    def column(s, x, y, z0, z1, r=.11, square=False, mat='trim'):
        if square:
            s.box(x - r, x + r, y - r, y + r, z0, z1, mat)
            if not LOW:
                s.box(x - r - .03, x + r + .03, y - r - .03, y + r + .03, z0, z0 + .2, mat)
                s.box(x - r - .03, x + r + .03, y - r - .03, y + r + .03, z1 - .12, z1, mat)
            return
        s.box(x - r * 1.45, x + r * 1.45, y - r * 1.45, y + r * 1.45, z0, z0 + .07, mat)
        s.box(x - r * 1.35, x + r * 1.35, y - r * 1.35, y + r * 1.35, z1 - .07, z1, mat)
        H = z1 - z0
        s.tube(x, y, [(z0 + .07, r * 1.35), (z0 + .12, r * 1.3), (z0 + .14, r), (z0 + H * .4, r * .99), (z1 - .16, r * .84), (z1 - .14, r * 1.05), (z1 - .07, r * 1.25)], mat, 20)

    def steps(s, x0, x1, y, z, n, run=.30, mat='concrete'):
        """Steps going down towards -Y from a landing whose front edge is y and top is z."""
        for i in range(n):
            s.box(x0, x1, y - run * (i + 1), y - run * i, 0, z * (n - i) / (n + 1), mat)

    def railing(s, a, c, z, h=.92, posts=True):
        if LOW:
            return
        w = Wall(s, a, c, z)
        w.box(0, w.w, h - .06, h, -.035, .035, 'trim', True)
        w.box(0, w.w, .08, .13, -.02, .02, 'trim', True)
        n = max(1, round(w.w / .12))
        for i in range(1, n):
            u = w.w * i / n
            w.box(u - .016, u + .016, .13, h - .06, -.016, .016, 'trim', True)

    def lantern(s, w, u, v):
        if LOW:
            return
        w.box(u - .05, u + .05, v - .08, v + .10, 0, .02, 'metal')
        w.box(u - .015, u + .015, v + .06, v + .09, .02, .13, 'metal')
        w.box(u - .05, u + .05, v - .13, v + .06, .06, .16, 'lamp', True)
        w.box(u - .065, u + .065, v + .055, v + .08, .045, .175, 'metal', True)
        w.box(u - .035, u + .035, v + .08, v + .12, .075, .145, 'metal', True)
        w.box(u - .06, u + .06, v - .15, v - .13, .05, .17, 'metal', True)
        for a in (-.052, .044):
            for d in (.056, .152):
                w.box(u + a, u + a + .008, v - .13, v + .06, d, d + .008, 'metal', True)

    def mesh(s):
        me = bpy.data.meshes.new(s.name)
        me.from_pydata(s.v, [], s.f)
        uv = me.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv', [c for p in s.uv for c in p])
        for m in s.mats:
            me.materials.append(material(m))
        me.polygons.foreach_set('material_index', s.m)
        me.update()
        ob = bpy.data.objects.new(s.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob
