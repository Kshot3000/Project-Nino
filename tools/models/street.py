"""Street and garden pieces. blender -b --factory-startup --python street.py -- [name ...]
Origin on the ground, front facing +Z in glTF. COLOR_0 carries the colours. 'paint' and 'wood' can be tinted, 'leaf' uses the shrub picture."""
import os, sys, math, json, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
import numpy as np
from mathutils import Vector as V, Matrix as M
import furn
from furn import lin
OUT = os.path.join(HERE, 'out', 'street')
MATS, NORMALS = {}, {}
LOOK = dict(paint=(.38, 0), wood=(.85, 0), detail=(.6, 0), metal=(.38, .85), lamp=(.4, 0), leaf=(.9, 0), trim=(.45, 0), glass=(.03, 0))


def material(k):
    if k in MATS:
        return MATS[k]
    m = MATS[k] = bpy.data.materials.new(k)
    m.use_nodes = True
    nt, p = m.node_tree, m.node_tree.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = LOOK[k]
    at = nt.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'Color'
    if k in ('leaf', 'wood'):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(HERE, 'tex', 'leaf_shrub.png' if k == 'leaf' else 'grain.png'), check_existing=True)
        mx = nt.nodes.new('ShaderNodeMix')
        mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
        mx.inputs['Factor'].default_value = 1
        nt.links.new(t.outputs['Color'], mx.inputs['A'])
        nt.links.new(at.outputs[0], mx.inputs['B'])
        nt.links.new(mx.outputs['Result'], p.inputs['Base Color'])
        if k == 'leaf':
            g = nt.nodes.new('ShaderNodeMath')
            g.operation, g.inputs[1].default_value = 'GREATER_THAN', .4
            nt.links.new(t.outputs['Alpha'], g.inputs[0])
            nt.links.new(g.outputs[0], p.inputs['Alpha'])
    else:
        nt.links.new(at.outputs[0], p.inputs['Base Color'])
        m.use_backface_culling = k != 'paint'
    if k == 'glass':
        p.inputs['Alpha'].default_value = .28
    if k == 'lamp':
        p.inputs['Emission Color'].default_value, p.inputs['Emission Strength'].default_value = lin('#fff1d6'), .6
    return m


class S(furn.G):
    """furn.G with a material given as (kind, colour, spread)."""
    rnd = random.Random(4)
    ground = True

    def put(s, bm, m, smooth=35):
        kind, c, *sp = m
        ob = super().put(bm, material(kind), smooth)
        c = np.array(lin(c)[:3]) * (1 + (sp[0] if sp else 0) * s.rnd.uniform(-1, 1))
        me = ob.data
        at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        z = np.empty(len(me.vertices) * 3, 'f')
        me.vertices.foreach_get('co', z)
        sh = .72 + .28 * np.clip(z[2::3] / .35, 0, 1) if s.ground else np.ones(len(z) // 3)                # a little darker near the ground
        at.data.foreach_set('color', np.column_stack([c[None] * sh[:, None], np.ones(len(sh))]).astype('f').ravel())
        me.color_attributes.active_color = at
        if kind == 'wood':                                         # grain along the longest side, shifted for each board
            co = z.reshape(-1, 3)
            L = int(np.ptp(co, axis=0).argmax())
            o = [q for q in range(3) if q != L]
            li = np.empty(len(me.loops), np.int32)
            me.loops.foreach_get('vertex_index', li)
            uv = np.column_stack([(co[:, o[0]] + co[:, o[1]]) / .35 + s.rnd.random(), co[:, L] / 1.6 + s.rnd.random()])[li]
            (me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')).data.foreach_set('uv', uv.astype('f').ravel())
        return ob


def grain(n=512):
    """Weathered board: fine streaks, a few darker veins and small knots."""
    import tex
    a = tex.noise(n, 96, 5, 3, aspect=24).T
    b = tex.noise(n, 24, 6, 4, aspect=8).T
    vein = np.clip(1 - np.abs(b * 2 - 1) * 7, 0, 1)
    c = np.clip(.62 + .34 * a + .14 * b - .20 * vein, 0, 1)
    y, x = np.mgrid[0:n, 0:n]
    for kx, ky, r in ((90, 140, 9), (330, 400, 7), (430, 60, 6)):
        d = np.hypot(x - kx, (y - ky) * .6) / r
        c *= 1 - .45 * np.exp(-d ** 2) - .10 * np.exp(-(d - 2) ** 2)
    tex.save('grain', np.repeat((c / np.percentile(c, 96))[..., None], 3, 2))


WD, WH, BK, ST = ('wood', '#a88358', .16), ('paint', '#f3f1ea', .03), ('detail', '#26282a'), ('metal', '#b9bdbf')


def cards(pts, name='leaf', half=0):
    """pts: (position, up direction, normal, size, colour)."""
    v, f, uv, c, n = [], [], [], [], []
    for p, d, nn, w, col in pts:
        p, d, nn = V(p), V(d).normalized(), V(nn).normalized()
        q = V((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1)))
        s = d.cross(nn + q * .45).normalized()
        if s.cross(d).dot(nn) < 0:
            s = -s
        a = p - d * w * .45
        i = len(v)
        v += [a - s * w / 2, a + s * w / 2, a + s * w / 2 + d * w, a - s * w / 2 + d * w]
        for x in v[-4:]:
            x.z = max(x.z, .01)
        f.append((i, i + 1, i + 2, i + 3))
        uv += [(half, 0), (half + .5, 0), (half + .5, 1), (half, 1)]
        c += [tuple(np.array(col) * k) + (1,) for k in (.8, .8, 1.05, 1.05)]
        n += [nn] * 4
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(x) for x in v], [], f)
    me.materials.append(material('leaf'))
    u = me.uv_layers.new(name='UVMap')
    u.data.foreach_set('uv', np.array(uv, 'f').ravel())
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.array(c, 'f').ravel())
    me.color_attributes.active_color = at
    me.polygons.foreach_set('use_smooth', [True] * len(f))
    me.normals_split_custom_set_from_vertices([tuple(x) for x in n])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def hedge(g):
    L, D, H, r = 2.0, .70, 1.25, random.Random(2)
    g.box(-L / 2 + .13, L / 2 - .13, -D / 2 + .13, D / 2 - .13, .06, H - .13, ('detail', '#2a4218'), 0)
    for i in range(5):
        x = -L / 2 + .2 + .4 * i
        g.pipe([(x, 0, 0), (x + r.uniform(-.05, .05), 0, .2)], .018, ('detail', '#4b3c2c'), 5)
    pts, leaf = [], np.array([.115, .235, .05])
    faces = [((1, 0, 0), (0, 0, 1), (0, -1, 0), L, H, D / 2, 290), ((1, 0, 0), (0, 0, 1), (0, 1, 0), L, H, D / 2, 290), ((1, 0, 0), (0, 1, 0), (0, 0, 1), L, D, None, 170), ((0, 1, 0), (0, 0, 1), (1, 0, 0), D, H, L / 2, 80), ((0, 1, 0), (0, 0, 1), (-1, 0, 0), D, H, L / 2, 80)]
    for ux, uy, n, w, h, d, k in faces:
        ux, uy, n = V(ux), V(uy), V(n)
        nx = max(1, round(math.sqrt(k * w / h)))
        ny = max(1, round(k / nx))
        for i in range(nx):
            for j in range(ny):
                a, b = (i + r.random()) / nx, (j + r.random()) / ny
                p = ux * ((a - .5) * w) + (uy * (b * h) + n * d if d else uy * ((b - .5) * h) + V((0, 0, H)))
                p += n * (-.05 + .03 * math.sin(p.x * 7 + b * 5) + r.uniform(-.04, .02))
                up = (n * .7 + V((0, 0, .6)) + V((r.gauss(0, .4), r.gauss(0, .4), r.gauss(0, .3)))).normalized()
                sh = (.45 + .55 * min(1, p.z / H)) * r.uniform(.78, 1.15)
                pts.append((p, up, n + V((0, 0, .35)), r.uniform(.17, .25), leaf * sh))
    cards(pts)


def post(g, x, h, m, s=.045, cap=True):
    g.box(x - s, x + s, -s, s, 0, h, m, .004)
    if cap:
        g.box(x - s - .012, x + s + .012, -s - .012, s + .012, h, h + .022, m, .008)


def boards(g, x0, x1, n, z0, z1, y, m, point=False):
    w = (x1 - x0) / n
    for i in range(n):
        a = x0 + w * i + .003
        b = a + w - .006
        if point:
            a, b = a + w * .19, b - w * .19
            bm = bmesh.new()
            c, t = (a + b) / 2, z1 - .055
            f = bm.faces.new([bm.verts.new(p) for p in ((a, y, z0), (b, y, z0), (b, y, t), (c, y, z1), (a, y, t))])
            e = bmesh.ops.extrude_face_region(bm, geom=[f])
            bmesh.ops.translate(bm, verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, .02, 0))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            g.put(bm, m, 30)
        else:
            g.box(a, b, y, y + .019, z0, z1 + g.rnd.uniform(-.006, .006), m, 0)


def fence_privacy(g):
    post(g, -1.2, 1.86, WD)
    for z in (.28, .95, 1.60):
        g.box(-1.16, 1.16, -.002, .040, z, z + .088, WD, 0)
    boards(g, -1.155, 1.155, 16, .05, 1.80, -.022, WD)


def fence_post(g):
    post(g, 0, 1.86, WD)


def fence_gate(g):
    post(g, -.60, 1.86, WD, .055)
    post(g, .60, 1.86, WD, .055)
    for z in (.26, 1.52):
        g.box(-.52, .52, -.002, .036, z, z + .09, WD, 0)
    g.pipe([(-.46, .017, .36), (.46, .017, 1.50)], .030, WD, 4)
    boards(g, -.53, .53, 8, .06, 1.78, -.022, WD)
    for z in (.305, 1.565):
        g.box(-.56, -.22, -.030, -.021, z - .018, z + .018, BK, .002)
        g.pipe([(-.535, -.03, z - .045), (-.535, -.03, z + .045)], .011, BK, 6)
    g.box(.40, .57, -.034, -.021, 1.02, 1.06, BK, .002)
    g.pipe([(.44, -.02, .86), (.44, -.065, .89), (.44, -.065, .99), (.44, -.02, 1.02)], .008, BK, 6)


def fence_picket(g):
    post(g, -1.2, 1.08, WH, .05)
    for z in (.24, .74):
        g.box(-1.15, 1.15, 0, .036, z, z + .085, WH, 0)
    boards(g, -1.14, 1.14, 20, .06, 1.02, -.02, WH, True)


def trash_bin(g):
    P = ('paint', '#2f5d3f')
    bm = bmesh.new()
    rings = []
    for w, d, y, z in ((.44, .46, .02, .06), (.47, .50, .01, .30), (.55, .62, -.01, .92), (.59, .67, -.01, .93), (.59, .67, -.01, .97)):
        rings.append([bm.verts.new((sx * (w / 2 - cx * .035), y + sy * (d / 2 - cy * .035), z)) for sx, sy, cx, cy in ((-1, -1, 1, 0), (-1, -1, 0, 1), (-1, 1, 0, 1), (-1, 1, 1, 0), (1, 1, 1, 0), (1, 1, 0, 1), (1, -1, 0, 1), (1, -1, 1, 0))][::-1])
    for a, b in zip(rings, rings[1:]):
        for i in range(8):
            bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    bm.faces.new(rings[0][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    g.put(bm, P, 25)
    g.soft(0, -.02, 1.0, .61, .70, .075, P, .03, .02, n=5)
    g.box(-.18, .18, -.40, -.36, .985, 1.005, P, .006)
    g.pipe([(-.24, .33, .96), (-.24, .41, .98), (.24, .41, .98), (.24, .33, .96)], .016, P, 7)
    for s in (-1, 1):
        q = S(s * .245, .22, .10, 0)
        q.t = q.t @ M.Rotation(math.pi / 2, 4, 'Y')
        q.lathe(0, 0, -.026, [(0, 0), (.09, 0), (.10, .008), (.10, .044), (.09, .052), (0, .052)], BK, 16)
        q.lathe(0, 0, -.030, [(0, 0), (.045, 0), (.045, .060), (0, .060)], ('detail', '#8d9294'), 10)
    g.pipe([(-.24, .22, .10), (.24, .22, .10)], .012, BK, 6)
    for i in range(4):
        g.box(-.10 + .055 * i, -.07 + .055 * i, -.311, -.300, .62, .74, P, 0)


def hydrant(g):
    R, W = ('paint', '#b5281f'), ('detail', '#e9e6dc')
    g.lathe(0, 0, 0, [(0, 0), (.17, 0), (.17, .03), (.115, .035), (.105, .06), (.105, .40), (.125, .41), (.125, .44), (.105, .45), (.10, .52), (0, .52)], R, 20)
    g.lathe(0, 0, .52, [(.135, 0), (.135, .03), (.115, .04), (.105, .10), (.07, .15), (.035, .17), (.03, .175), (.03, .215), (0, .215)], W, 20)
    for i in range(8):
        a = i * .7854
        g.cyl(.148 * math.cos(a), .148 * math.sin(a), .03, .012, .014, ('metal', '#6d6f70'), 6)
        g.cyl(.118 * math.cos(a), .118 * math.sin(a), .55, .009, .012, ('metal', '#6d6f70'), 6)
    for a, r, l in ((0, .058, .155), (math.pi, .058, .155), (-math.pi / 2, .075, .165)):
        q = S(0, 0, .40, 0)
        q.t = q.t @ M.Rotation(a, 4, 'Z') @ M.Rotation(math.pi / 2, 4, 'Y')
        q.lathe(0, 0, .07, [(r * .85, 0), (r * .85, l - .11), (r * 1.15, l - .11), (r * 1.15, l - .07)], R, 14)
        q.lathe(0, 0, l, [(0, 0), (r * 1.1, 0), (r * 1.1, .035), (r * .5, .045), (.016, .045), (.016, .07), (0, .07)], W, 8)


def utility_pole(g):
    P, h = ('wood', '#6d5844', .05), 10.6
    g.lathe(0, 0, 0, [(.17, 0), (.165, 1), (.145, 5), (.115, h), (0, h + .03)], P, 12)
    for y in (0,):
        g.box(-1.22, 1.22, -.185, -.085, h - .75, h - .63, ('wood', '#77634d', .05), .006)
    for s in (-1, 1):
        g.pipe([(s * .62, -.135, h - .73), (0, -.13, h - 1.32)], .018, ('metal', '#8b8f91'), 4)
    for x in (-1.08, -.55, .55, 1.08):
        g.lathe(x, -.135, h - .63, [(.012, 0), (.012, .07), (.05, .075), (.055, .10), (.032, .11), (.045, .135), (.03, .16), (0, .165)], ('detail', '#7d8f94'), 10)
    c = ('detail', '#9aa1a3')
    g.lathe(.36, -.02, h - 2.35, [(0, 0), (.19, .01), (.205, .04), (.205, .80), (.215, .81), (.215, .84), (.12, .90), (0, .92)], c, 16)
    for x in (.30, .43):
        g.lathe(x, -.02, h - 1.46, [(.025, 0), (.035, .02), (.02, .05), (.035, .08), (.018, .13), (0, .15)], ('detail', '#6d5a50'), 8)
    for z in (h - 2.2, h - 1.75):
        g.box(.08, .20, -.06, .02, z, z + .08, ('metal', '#8b8f91'), 0)
    g.lathe(0, 0, 6.2, [(.150, 0), (.150, .05)], ('metal', '#8b8f91'), 12)
    g.box(-.05, .05, -.175, -.150, 1.55, 1.68, ('detail', '#c9ccc9'), .002)
    g.pipe([(-.165, .03, .0), (-.15, .03, 3.0), (-.13, .03, h - 1)], .008, ('detail', '#55585a'), 4)


def street_light(g):
    P, h = ('metal', '#a9aeb0'), 8.4
    g.lathe(0, 0, 0, [(0, 0), (.20, 0), (.20, .03), (.13, .05), (.125, .45), (.10, .50), (.095, .55), (.055, h), (0, h + .02)], P, 14)
    g.box(-.05, .05, -.132, -.118, .16, .38, ('metal', '#8d9294'), .004)
    g.pipe([(0, 0, h - .55), (0, -.55, h - .10), (0, -1.25, h + .22), (0, -2.0, h + .34)], .032, P, 8)
    g.pipe([(0, 0, h - .08), (0, -.75, h - .02)], .018, P, 6)
    q = S(0, -2.28, h + .335, 0)
    q.soft(0, 0, 0, .30, .72, .13, ('metal', '#b4b8ba'), .055, .02, n=6)
    q.lathe(0, .03, -.13, [(0, 0), (.08, .012), (.115, .045), (.12, .07)], ('lamp', '#fff6e2'), 14)
    q.cyl(0, .20, .06, .03, .05, BK, 8)


def mailbox(g):
    g.box(-.05, .05, .02, .12, 0, 1.12, ('detail', '#f3f1ea', .02), .006)
    g.box(-.05, .05, -.26, .30, .90, .98, ('detail', '#f3f1ea', .02), .006)
    g.pipe([(0, .05, .66), (0, -.18, .91)], .030, ('detail', '#f3f1ea', .02), 4)
    bm = bmesh.new()
    w, zz, rs = .085, 1.0, []
    for y in (-.27, .25):
        rs.append([bm.verts.new((w * x, y, zz + .10 * z if z < 1.01 else zz + .10 + .085 * (z - 1))) for x, z in [(1, 0), (1, 1)] + [(math.cos(a), 1 + math.sin(a)) for a in np.linspace(.35, 2.79, 8)] + [(-1, 1), (-1, 0)]])
    k = len(rs[0])
    for i in range(k):
        bm.faces.new((rs[0][i], rs[0][(i + 1) % k], rs[1][(i + 1) % k], rs[1][i]))
    bm.faces.new(rs[0])
    bm.faces.new(rs[1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    g.put(bm, ('paint', '#2b2f33'), 40)
    g.box(-.08, .08, -.282, -.270, 1.006, 1.10, ('paint', '#2b2f33'), .004)
    g.box(-.012, .012, -.300, -.282, 1.13, 1.155, ST, .003)
    g.box(.088, .094, -.06, -.035, 1.05, 1.22, ('detail', '#c23a2c'), 0)
    g.box(.088, .094, -.06, .03, 1.18, 1.22, ('detail', '#c23a2c'), 0)
    g.lathe(0, .07, 1.12, [(.075, 0), (.0, .05)], ('detail', '#f3f1ea', .02), 4)


def porch_chair(g):
    """Garden chair with a fanned slat back and wide arms."""
    P = ('paint', '#f1eee6', .03)
    for s in (-1, 1):
        g.box(s * .30 - .012, s * .30 + .012, -.36, -.27, 0, .52, P, .004)
        g.box(s * .30 - .012, s * .30 + .012, .20, .28, 0, .50, P, .004)
        g.cbox(s * .285, .05, .27, .022, .86, .09, P, .004, 1, (-.24, 0, 0))
        g.box(s * .33 - .065, s * .33 + .065, -.42, .30, .52, .542, P, .008)
    for i in range(6):
        y = -.34 + .092 * i
        g.cbox(0, y, .385 - .235 * (y + .34), .56, .080, .018, P, .004, 1, (-.24, 0, 0))
    for i in range(5):
        a = (i - 2) * .075
        L = .84 - .05 * abs(i - 2) ** 1.6
        q = S(a * 1.35, .17, .24, 0)
        q.t = q.t @ M.Rotation(-.42, 4, 'X') @ M.Rotation(a * .75, 4, 'Y')
        q.box(-.047, .047, -.009, .009, 0, L, P, .004)
    g.cbox(0, .315, .50, .60, .02, .07, P, .003, 1, (-.42, 0, 0))
    g.cbox(0, .475, .86, .50, .02, .06, P, .003, 1, (-.42, 0, 0))


def patio_set(g):
    F, C, U = ('metal', '#3a3d3f'), ('detail', '#cfc4ae', .03), ('paint', '#b9583f')
    g.lathe(0, 0, .70, [(0, 0), (.60, 0), (.61, .012), (.60, .025), (0, .025)], F, 36)
    for i in range(4):
        a = i * 1.5708 + .785
        c, s = math.cos(a), math.sin(a)
        g.pipe([(c * .16, s * .16, .70), (c * .20, s * .20, .36), (c * .42, s * .42, 0)], .016, F, 6)
    g.lathe(0, 0, 0, [(0, 0), (.24, 0), (.24, .04), (.05, .07), (.03, .30), (0, .30)], F, 18)
    g.pipe([(0, 0, .05), (0, 0, 2.52)], .019, F, 8)
    bm = bmesh.new()
    top = bm.verts.new((0, 0, 2.52))
    n = 8
    r1 = [bm.verts.new((.72 * math.cos(i * 6.28318 / n), .72 * math.sin(i * 6.28318 / n), 2.36)) for i in range(n)]
    r2 = [bm.verts.new((1.35 * math.cos(i * 6.28318 / n), 1.35 * math.sin(i * 6.28318 / n), 2.08)) for i in range(n)]
    r3 = [bm.verts.new((1.35 * math.cos(i * 6.28318 / n), 1.35 * math.sin(i * 6.28318 / n), 1.95)) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((top, r1[i], r1[j]))
        bm.faces.new((r1[i], r2[i], r2[j], r1[j]))
        bm.faces.new((r2[i], r3[i], r3[j], r2[j]))
    g.put(bm, U, 5)
    for i in range(n):
        a = i * 6.28318 / n
        g.pipe([(0, 0, 2.44), (1.30 * math.cos(a), 1.30 * math.sin(a), 2.07)], .007, F, 4)
    g.lathe(0, 0, 2.51, [(.02, 0), (.028, .03), (0, .06)], F, 8)
    for i in range(4):
        a = i * 90 + 45
        q = S(.98 * math.sin(math.radians(a)), -.98 * math.cos(math.radians(a)), 0, a)
        for s in (-1, 1):
            q.pipe([(s * .24, -.22 + .44, 0), (s * .24, .22, .42), (s * .23, .20, .43)], .012, F, 6)
            q.pipe([(s * .24, -.24, .88), (s * .24, -.20, .42), (s * .24, -.24, 0)], .012, F, 6)
            q.pipe([(s * .245, .22, .43), (s * .27, .20, .64), (s * .27, -.20, .66)], .011, F, 6)
        q.soft(0, 0, .45, .47, .46, .06, C, .024, .01, n=5)
        q.soft(0, -.215, .68, .46, .045, .40, C, .02, .006, n=5)


def basketball_hoop(g):
    P = ('metal', '#34383b')
    g.soft(0, .55, .10, .75, 1.05, .20, ('detail', '#23272a'), .06, .01, n=5)
    g.pipe([(0, .45, .15), (0, .45, 2.7), (0, .15, 3.35)], .048, P, 10)
    for z in (2.98, 3.32):
        g.pipe([(0, .30 if z < 3.2 else .16, z), (0, -.02, z)], .022, P, 6)
    g.pipe([(0, .92, .18), (0, .47, 1.15)], .022, P, 6)
    W = ('detail', '#eceeee')
    g.box(-.68, .68, -.045, -.015, 2.87, 3.68, W, .006)
    R = ('detail', '#c8452c')
    for a, b, c, d in ((-.68, .68, 2.87, 2.91), (-.68, .68, 3.64, 3.68), (-.68, -.64, 2.91, 3.64), (.64, .68, 2.91, 3.64), (-.305, .305, 3.05, 3.09), (-.305, .305, 3.42, 3.46), (-.305, -.265, 3.09, 3.42), (.265, .305, 3.09, 3.42)):
        g.box(a, b, -.050, -.044, c, d, R, 0)
    y0, n = -.285, 16
    ring = [(.228 * math.cos(6.28318 * i / n), y0 + .228 * math.sin(6.28318 * i / n), 3.05) for i in range(n + 1)]
    g.pipe(ring, .010, ('detail', '#d9582c'), 6)
    g.box(-.07, .07, -.075, -.045, 3.00, 3.07, ('detail', '#d9582c'), .004)
    for i in range(10):
        for sg in (-1, 1):
            pt = lambda t: ((.225 - .10 * t) * math.cos(6.28318 * (i + sg * t * 1.1) / 10), y0 + (.225 - .10 * t) * math.sin(6.28318 * (i + sg * t * 1.1) / 10), 3.05 - .40 * t)
            g.pipe([pt(0), pt(.5), pt(1)], .0035, W, 3)


def kids_bike(g):
    """Lies on its left side on the grass."""
    F, r = ('paint', '#2f7fb8'), .255
    q = S(0, 0, .14, 18)
    q.t = q.t @ M.Rotation(1.42, 4, 'X') @ M.Translation((0, 0, -.42))
    ax, bx = -.44, .44
    for x, tilt in ((ax, 0), (bx, .35)):
        w = S(0, 0, 0, 0)
        w.t = q.t @ M.Translation((x, 0, r)) @ M.Rotation(tilt, 4, 'Z') @ M.Rotation(math.pi / 2, 4, 'X')
        n = 22
        w.pipe([(r * math.cos(6.28318 * i / n), r * math.sin(6.28318 * i / n), 0) for i in range(n + 1)], .023, BK, 6)
        w.pipe([((r - .03) * math.cos(6.28318 * i / n), (r - .03) * math.sin(6.28318 * i / n), 0) for i in range(n + 1)], .010, ST, 4)
        w.lathe(0, 0, -.035, [(0, 0), (.022, 0), (.022, .07), (0, .07)], ST, 8)
        for i in range(12):
            a = i * 6.28318 / 12
            w.pipe([(0, 0, .02 * (-1) ** i), ((r - .03) * math.cos(a), (r - .03) * math.sin(a), 0)], .0018, ST, 3)
    bb, se, hd = (-.05, 0, .24), (-.17, 0, .60), (.30, 0, .66)
    for a, b, k in ((bb, se, .015), (se, hd, .015), (bb, (.32, 0, .58), .018), (se, (ax, .04, r), .010), (se, (ax, -.04, r), .010), (bb, (ax, .04, r), .010), (bb, (ax, -.04, r), .010)):
        q.pipe([a, b], k, F, 7)
    q.pipe([(.285, 0, .72), (.325, 0, .56)], .021, F, 8)
    for s in (-1, 1):
        q.pipe([(.325, 0, .56), (.345, s * .045, .53), (bx, s * .045, r)], .011, F, 6)
        q.pipe([(.285, 0, .73), (.28, s * .10, .82), (.23, s * .25, .86)], .011, ST, 6)
        q.pipe([(.245, s * .19, .85), (.222, s * .27, .862)], .016, ('detail', '#d9d5c8'), 7)
        q.pipe([bb, (-.05 + s * .10, s * .06, .24 - s * .07)], .009, ST, 5)
        q.box(-.05 + s * .10 - .04, -.05 + s * .10 + .04, s * .06 if s > 0 else -.14, .14 if s > 0 else -.06, .24 - s * .07 - .01, .24 - s * .07 + .01, BK, .003)
    q.pipe([se, (-.20, 0, .69)], .012, ST, 6)
    q.soft(-.24, 0, .705, .13, .13, .045, BK, .020, .01, n=5)
    q.soft(-.14, 0, .702, .15, .05, .035, BK, .016, .004, n=4)
    c = S(0, 0, 0, 0)
    c.t = q.t @ M.Translation(bb) @ M.Rotation(math.pi / 2, 4, 'X')
    c.lathe(0, 0, .045, [(0, 0), (.07, 0), (.07, .006), (0, .006)], ST, 14)


def flower_bed(g):
    r = random.Random(6)
    random.seed(3)
    bm = bmesh.new()
    nx, ny, gr = 16, 6, []
    for j in range(ny + 1):
        gr.append([])
        for i in range(nx + 1):
            u, v = i / nx * 2 - 1, j / ny * 2 - 1
            e = max(0, (1 - abs(u) ** 5) * (1 - abs(v) ** 4))
            gr[-1].append(bm.verts.new((u, v * .40, -.02 + .11 * e ** .6 + r.uniform(-.008, .008) * e)))
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((gr[j][i], gr[j][i + 1], gr[j + 1][i + 1], gr[j + 1][i]))
    g.put(bm, ('detail', '#46362a'), 60)
    pts = []
    blooms = ['#e8e3f0', '#d86a8a', '#f2c84b', '#8d6bc0', '#e8743b', '#f4f0e6']
    for k in range(26):
        x, y = -0.9 + 1.8 * ((k * .618) % 1), -.30 + .60 * ((k * .7548) % 1)
        h = (.20 + .22 * (y + .3) / .6) * r.uniform(.85, 1.15)
        col = blooms[int((x + 1) * 2.99 + (y > 0) * 2) % 6]
        green = np.array([.13, .27, .06]) * r.uniform(.8, 1.2)
        for q in range(9):
            a = q * 2.4 + k
            d = V((math.cos(a) * .8, math.sin(a) * .8, .8))
            pts.append((V((x, y, .08)) + V((math.cos(a), math.sin(a), .8)) * h * .35, d, d + V((0, 0, .6)), h * .75, green * (.6 + .5 * (q % 3) / 2)))
        for q in range(7):
            a, rr = q * 2.4 + k * 1.3, .035 + .095 * math.sqrt(q / 7)
            p = (x + rr * math.cos(a), y + rr * math.sin(a), .07 + h * r.uniform(.68, .98))
            fl = S(*p, 0)
            fl.t = fl.t @ M.Rotation(r.uniform(-.5, .5), 4, 'X') @ M.Rotation(r.uniform(-.5, .5), 4, 'Y')
            z = r.uniform(.024, .034)
            fl.lathe(0, 0, 0, [(0, -.006), (z, .006), (0, .010)], ('detail', col, .12), 6)
    cards(pts)


ALL = dict(hedge=hedge, fence_privacy=fence_privacy, fence_post=fence_post, fence_gate=fence_gate, fence_picket=fence_picket, trash_bin=trash_bin, hydrant=hydrant, utility_pole=utility_pole,
           street_light=street_light, mailbox=mailbox, porch_chair=porch_chair, patio_set=patio_set, basketball_hoop=basketball_hoop, kids_bike=kids_bike, flower_bed=flower_bed)


def make(n):
    """Builds the piece and joins it into one object with a primitive for each material."""
    had = set(bpy.data.objects)
    S.rnd = random.Random(4)
    random.seed(2)
    ALL[n](S(name=n))
    obs = [o for o in bpy.data.objects if o not in had]
    bpy.ops.object.select_all(action='DESELECT')
    lf = [o for o in obs if o.name.startswith('leaf')]
    for o in obs:
        o.select_set(True)
        if not o.data.uv_layers and (lf or 'wood' in [m.name for q in obs for m in q.data.materials]):
            o.data.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = (lf or obs)[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = n
    return o


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    grain()
    x, big, show = -5.6, {'utility_pole': (-3.6, 5.5), 'street_light': (4.2, 6), 'basketball_hoop': (1.2, 4.2)}, []
    for n in [q for q in a if q != 'look'] or ALL:
        o = make(n)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        path = os.path.join(OUT, n + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_image_format='WEBP', export_image_quality=80, export_vertex_color='MATERIAL',
                                  export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
        print('RESULT', n, json.dumps(dict(tris=sum(len(p.vertices) - 2 for p in o.data.polygons), kb=os.path.getsize(path) // 1024, size=[round(q, 2) for q in o.dimensions], mats=[m.name for m in o.data.materials])))
        show.append(o)
    if 'look' in a:
        import look
        x, row = -6.4, 0
        for o in show:
            if o.name in big:
                o.location.x, o.location.y = big[o.name]
                continue
            w = o.dimensions.x
            if x + w > 6.4:
                x, row = -6.4, row + 1
            o.location.x, o.location.y = x + w / 2 - (sum(v[0] for v in o.bound_box) / 8), -2.2 + 2.9 * row
            x += w + .5
        look.gpu()
        look.sky(42, 200, .11)
        look.lawn(200)
        views = dict(front=((0, -13.5, 3.4), (0, 0, 1.3), 30))
        for o in show:                                             # each piece close up, on its own spot
            b = [o.matrix_world @ V(c) for c in o.bound_box]
        look.camera(*views['front'])
        look.render(os.path.join(HERE, 'pics', 'street.png'), 1500, 800, 48, -.4)
        for i, o in enumerate(show):
            for p in show:
                p.hide_render = p is not o
            bpy.context.view_layer.update()
            b = [o.matrix_world @ V(c) for c in o.bound_box]
            lo, hi = V([min(c[k] for c in b) for k in range(3)]), V([max(c[k] for c in b) for k in range(3)])
            c, r = (lo + hi) / 2, (hi - lo).length / 2
            if r > 3:
                c, r = V((c.x, c.y, hi.z - 1.0)), 1.9
            e = c + V((.55, -1, .30 if r < 1.8 else -.1)).normalized() * r * 3.4
            look.camera(tuple(e), tuple(c), 50)
            look.render(os.path.join(HERE, 'pics', 'st_%02d.png' % i), 480, 400, 40, -.4)
