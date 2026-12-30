"""Draws the greyscale leaf-cluster pictures (alpha cut-out) and the bark texture for trees.py. All original."""
import os, sys, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
import numpy as np
from mathutils import Vector as V, Matrix as M
import tex

# half outlines, stem to tip: (along, across), length 1
MAPLE = [(0, .02), (-.04, .16), (.02, .34), (.13, .30), (.10, .46), (.20, .42), (.30, .60), (.36, .46), (.46, .52), (.42, .30), (.40, .14), (.56, .20), (.62, .34), (.68, .20), (.80, .20), (.78, .10), (1, 0)]
OAK = [(0, .015), (.10, .06), (.17, .20), (.24, .20), (.27, .09), (.35, .12), (.42, .32), (.51, .32), (.54, .13), (.62, .15), (.68, .33), (.77, .31), (.79, .15), (.86, .17), (.92, .17), (.97, .09), (1, 0)]
OVATE = [(0, .02), (.08, .14), (.22, .27), (.40, .31), (.60, .26), (.80, .14), (.93, .05), (1, 0)]
LEAFLET = [(0, .03), (.12, .13), (.35, .19), (.65, .18), (.88, .10), (1, 0)]


class Sheet:
    def __init__(s):
        s.v, s.f, s.g = [], [], []

    def leaf(s, shape, at, ang, size, tilt=0, roll=0, z=0, fold=.22, tone=1):
        m = M.Translation((at[0], at[1], z)) @ M.Rotation(ang, 4, 'Z') @ M.Rotation(tilt, 4, 'Y') @ M.Rotation(roll, 4, 'X')
        for sg in (1, -1):
            i = len(s.v)
            mid = [m @ V((a * size, 0, -.12 * a * a * size)) for a, b in shape]
            out = [m @ V((a * size, sg * b * size, (fold * b - .12 * a * a) * size)) for a, b in shape]
            s.v += mid + out
            n = len(shape)
            for k in range(n - 1):
                q = [i + k, i + k + 1, i + n + k + 1, i + n + k]
                s.f.append(q if sg > 0 else q[::-1])
                s.g.append(tone * (1 if sg > 0 else .93))

    def twig(s, a, c, w0, w1, z=-.02, tone=.32):
        a, c = V((*a, z)), V((*c, z))
        n = V((-(c - a).y, (c - a).x, 0)).normalized()
        i = len(s.v)
        s.v += [a - n * w0, a + n * w0, c + n * w1, c - n * w1]
        s.f.append([i, i + 3, i + 2, i + 1])
        s.g.append(tone)


# seen from a few steps away: life-size leaves on thin twigs with sky between them (leaf size, spacing, side twigs)
FINE = dict(maple=(.135, .135, 9), oak=(.150, .125, 9), locust=(.034, .085, 9))


def cluster(kind, rnd, fine=False):
    """Fills the square -.5...5, 0..1. The twig starts at the bottom middle."""
    s = Sheet()
    if kind == 'needle':
        def spray(p, ang, L, lev):
            q = (p[0] + math.cos(ang) * L, p[1] + math.sin(ang) * L)
            s.twig(p, q, .008 if not lev else .005, .003, tone=.4)
            n = int(L * 330)
            for i in range(n):
                t = i / n
                at = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
                sd = 1 if i % 2 else -1
                s.leaf([(0, .06), (.5, .075), (1, 0)], at, ang + sd * rnd.uniform(.45, 1.1), rnd.uniform(.06, .085) * (1.1 - .3 * t), z=rnd.uniform(-.01, .03), fold=.1, tone=rnd.uniform(.6, 1.))
            if lev < 1:
                k = 19
                for i in range(k):
                    t = .10 + .84 * i / k
                    sd = 1 if i % 2 else -1
                    spray((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), ang + sd * rnd.uniform(.65, .9), .46 * (1 - t * .72) * rnd.uniform(.85, 1.1), lev + 1)
        spray((0, 0), math.pi / 2, .93, 0)
        return s
    spec = dict(maple=(MAPLE, .20, .155, 11), oak=(OAK, .225, .15, 12), ovate=(OVATE, .15, .12, 13), box=(OVATE, .085, .07, 15), locust=(LEAFLET, .05, .05, 11))[kind]
    shape, size, gap, twigs = spec
    if fine:
        size, gap, twigs = FINE[kind]
    wd = .5 if fine else 1

    def leafy(p, ang, L, w):
        q = (p[0] + math.cos(ang) * L, p[1] + math.sin(ang) * L)
        s.twig(p, q, w * wd, w * .4 * wd)
        k = max(2, int(L / gap * 2.2))
        for i in range(k + 1):
            t = .15 + .85 * i / k
            at = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            sd = 1 if i % 2 else -1
            a = ang + (sd * rnd.uniform(.5, 1.25) if i < k else rnd.uniform(-.2, .2))
            if kind == 'locust':                 # feathery compound leaf
                LL = rnd.uniform(.15, .22)
                e = (at[0] + math.cos(a) * LL, at[1] + math.sin(a) * LL)
                s.twig(at, e, .002, .0015, z=rnd.uniform(0, .05), tone=.6)
                zz, tn = rnd.uniform(0, .1), rnd.uniform(.38 if fine else .62, 1)
                for j in range(9):
                    u = .12 + .86 * j / 8
                    for sg in (1, -1):
                        s.leaf(shape, (at[0] + (e[0] - at[0]) * u, at[1] + (e[1] - at[1]) * u), a + sg * 1.15, size * rnd.uniform(.85, 1.1), z=zz, tone=tn * rnd.uniform(.9, 1.05))
            else:
                s.leaf(shape, at, a, size * rnd.uniform(.75, 1.15), rnd.uniform(-.5, .5), rnd.uniform(-.7, .7), rnd.uniform(0, .12), tone=rnd.uniform(.34, 1.) if fine else rnd.uniform(.62, 1.))
    if fine:                                          # a bent spray: every side twig reaches out on its own
        pts = [(0, 0), (.03, .30), (-.02, .60), (.03, .82)]
        for a, b in zip(pts, pts[1:]):
            s.twig(a, b, .0055, .004)
        for i in range(twigs):
            t = (i + .5) / twigs
            sd = 1 if i % 2 else -1
            y = .10 + .68 * t
            x = float(np.interp(y, [p[1] for p in pts], [p[0] for p in pts]))
            leafy((x, y), math.pi / 2 + sd * (1.15 - .75 * t) * rnd.uniform(.85, 1.15), (.44 - .20 * t) * rnd.uniform(.85, 1.1), .005)
        leafy(pts[-1], math.pi / 2, .16, .005)
        return s
    s.twig((0, 0), (0, .6), .010, .006)
    for i in range(twigs):
        t = (i + .5) / twigs
        sd = 1 if i % 2 else -1
        ang = math.pi / 2 + sd * (1.25 - .95 * t) * rnd.uniform(.8, 1.15)
        leafy((0, .10 + .55 * t), ang, (.36 - .10 * t) * rnd.uniform(.8, 1.1), .005)
    leafy((0, .55), math.pi / 2, .30, .005)
    return s


def clump(kind, seed):
    """Many small clusters fanned over the square: the same leaves seen from further away."""
    rnd, out = random.Random(seed + 50), Sheet()
    spots = [(0, 0, 0, .34)]
    if kind == 'needle':
        spots = [(0, .02 + .14 * i, sg * (1.0 - .09 * i), .46 - .035 * i) for i in range(6) for sg in (1, -1)] + [(0, .72, 0, .28)]
    else:
        while len(spots) < 17:                      # loose, ragged outline with holes
            x, y = rnd.uniform(-.34, .34), rnd.uniform(.04, .72)
            if (x / .36) ** 2 + ((y - .38) / .38) ** 2 < 1 and min(math.hypot(x - o[0], y - o[1]) for o in spots) > .125:
                spots.append((x, y, -math.atan2(x, y + .15) + rnd.uniform(-.7, .7), rnd.uniform(.24, .36)))
    for j, (x, y, a, k) in enumerate(spots):
        s = cluster(kind, random.Random(seed * 100 + j))
        i, tone = len(out.v), rnd.uniform(.72, 1)
        m = M.Translation((x, y, .012 * j)) @ M.Rotation(a, 4, 'Z') @ M.Scale(k, 4)
        out.v += [m @ v for v in s.v]
        out.f += [[q + i for q in f] for f in s.f]
        out.g += [g * tone for g in s.g]
    return out


def fit(sh):
    """Into the square, keeping the stem at the bottom middle."""
    xs, ys = [abs(v.x) for v in sh.v], [v.y for v in sh.v]
    a, b = .475 / max(xs), .975 / max(ys)
    k = min(a, b)
    a, b = min(a, k * 1.25), min(b, k * 1.25)
    return [(v.x * a, max(v.y * b, 0), v.z) for v in sh.v]


def draw(name, kind, seed, n=512):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sh = cluster(kind, random.Random(seed), kind in FINE)
    far = clump(kind, seed)
    v1, v2 = fit(sh), fit(far)
    i = len(v1)
    sh.f += [[q + i for q in f] for f in far.f]
    sh.g += far.g
    me = bpy.data.meshes.new('l')
    me.from_pydata([(x - .5, y, z) for x, y, z in v1] + [(x + .5, y, z) for x, y, z in v2], [], sh.f)
    at = me.color_attributes.new('g', 'FLOAT_COLOR', 'CORNER')
    for p, g in zip(me.polygons, sh.g):
        for li in p.loop_indices:
            at.data[li].color = (g, g, g, 1)
    m = bpy.data.materials.new('l')
    m.use_nodes = True
    nt = m.node_tree
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'g'
    b = nt.nodes['Principled BSDF']
    nt.links.new(a.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .8
    me.materials.append(m)
    sc.collection.objects.link(bpy.data.objects.new('l', me))
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.type, cam.data.ortho_scale, cam.location = 'ORTHO', 2, (0, .5, 5)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 2.2, .6, (.5, .35, 0)
    sc.collection.objects.link(sun)
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .55
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 48
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 2 * n, n
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    path = os.path.join(HERE, 'tex', name + '.png')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    px = np.empty(2 * n * n * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(n, 2 * n, 4)
    al = px[..., 3]
    g = px[..., :3].mean(-1)
    # spread the leaf tone into the empty part, so that no dark rim shows when the picture is shrunk
    c, wgt = g * al, al.copy()
    for r in (1, 2, 4, 8, 16, 32):
        cc, ww = c.copy(), wgt.copy()
        for dy, dx in ((r, 0), (-r, 0), (0, r), (0, -r)):
            cc += np.roll(c, (dy, dx), (0, 1)) * .25
            ww += np.roll(wgt, (dy, dx), (0, 1)) * .25
        c, wgt = np.where(al > .5, c, cc), np.where(al > .5, wgt, ww)
    mean = g[al > .5].mean()
    fill = np.where(wgt > 1e-3, c / np.maximum(wgt, 1e-3), mean)
    g = np.where(al > .5, g, fill)
    hi = np.percentile(g[al > .5], 97)
    g = np.clip(g / hi * .95, 0, 1)
    print('LEAF', name, 'cover', round(float((al > .4).mean()), 3), 'mean', round(float(g[al > .5].mean()), 3))
    px[..., 0] = px[..., 1] = px[..., 2] = g
    im.pixels.foreach_set(px.ravel())
    im.alpha_mode = 'CHANNEL_PACKED'
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()


def bark(n=512):
    y = tex.noise(n, 32, 71, 4)
    # long vertical ridges: stretch along the image y axis by transposing noise stretched along x
    a = tex.noise(n, 16, 72, 5, aspect=5).T
    b = tex.noise(n, 48, 73, 3, aspect=6).T
    ridge = 1 - np.abs(a * 2 - 1) * 2.2
    h = np.clip(1 - ridge, 0, 1) * .7 + b * .3
    tone = .30 + .55 * h + (y - .5) * .15
    col = tone[..., None] * np.array([.62, .54, .46])
    tex.put('bark', col, h * 10, .5, np.full((n, n), .92))


if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'tex'), exist_ok=True)
    LEAVES = dict(maple=('maple', 3), oak=('oak', 4), locust=('locust', 5), spruce=('needle', 6), ornamental=('ovate', 7), shrub=('box', 8))
    a = sys.argv[sys.argv.index('--') + 1]
    bark() if a == 'bark' else draw('leaf_' + a, *LEAVES[a], n=1024 if LEAVES[a][0] in FINE else 512)
