"""blender -b --factory-startup --python trees.py -- maple [oak ...]
Grows a branch skeleton by space colonisation inside a species crown, then hangs leaf cards on the twigs.
Writes out/trees/<name>.glb with nodes <name>_near and <name>_far, materials 'bark' and 'leaf'."""
import os, sys, math, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
import numpy as np

OUT = os.path.join(HERE, 'out', 'trees')
# h height, r crown radius, base crown bottom, prof crown radius along its height, lumps boughs, open: 0 dense .. 1 airy
S = {
    'maple': dict(h=12, r=4.3, base=2.5, prof=[.35, .82, 1, .98, .86, .62, .22], lumps=26, trunk=.20, cards=9000, card=.55, budget=11900, far=195, fcard=2.05, up=.25, seed=11, tint=(.075, .16, .03)),
    'oak': dict(h=14, r=6.0, base=2.9, prof=[.45, .88, 1, .99, .88, .66, .30], lumps=30, trunk=.31, cards=9000, card=.69, budget=11900, far=195, fcard=2.7, up=.05, seed=23, tint=(.05, .11, .022)),
    'honey_locust': dict(h=12.5, r=4.9, base=3.3, prof=[.22, .55, .82, 1, .98, .78, .36], lumps=22, trunk=.17, cards=9000, card=.62, budget=11900, far=170, fcard=2.2, up=.45, seed=5, tint=(.13, .22, .035)),
    'ornamental': dict(h=4.8, r=2.3, base=1.15, prof=[.4, .85, 1, .98, .84, .6, .25], lumps=15, trunk=.075, cards=1500, card=.54, far=175, fcard=1.05, up=.2, seed=9, tint=(.10, .17, .035)),
}


class Mesh:
    def __init__(s):
        s.v, s.n, s.uv, s.c, s.f, s.m = [], [], [], [], [], []

    def add(s, v, n, uv, c, f, m):
        i = len(s.v)
        s.v += v; s.n += n; s.uv += uv; s.c += c
        s.f += [[a + i for a in q] for q in f]
        s.m += [m] * len(f)

    def tris(s):
        return sum(len(f) - 2 for f in s.f)


def unit(a):
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


def envelope(sp, y):
    t = (y - sp['base']) / (sp['h'] - sp['base'])
    p = sp['prof']
    return sp['r'] * np.interp(t, np.linspace(0, 1, len(p)), p, left=0, right=0)


def grow(sp, rng):
    """Returns node positions, parents and lumps."""
    h, r, base = sp['h'], sp['r'], sp['base']
    k = r / 4.3
    # boughs: spread by best candidate so there are gaps of sky between them
    L = []
    while len(L) < sp['lumps']:
        best, bd = None, -1
        for _ in range(12):
            y = rng.uniform(base + .06 * h, h * .95)
            e = envelope(sp, y)
            a, d = rng.uniform(0, 6.283), e * rng.uniform(.35, .84) ** .7
            q = np.array([math.cos(a) * d, math.sin(a) * d, y])
            dd = min([np.linalg.norm(q - o) for o in L], default=9)
            if dd > bd:
                best, bd = q, dd
        L.append(best)
    L = np.array(L)
    lr = r * rng.uniform(.27, .42, len(L))
    P = []
    while len(P) < 2600:
        i = rng.integers(len(L))
        d = unit(rng.normal(size=3)) * rng.uniform(0, 1) ** (1 / 2.4) * lr[i]
        q = L[i] + d * [1, 1, .72]
        if q[2] > base * .92 and np.hypot(q[0], q[1]) < envelope(sp, min(max(q[2], base + .01), h - .01)) * 1.06 and q[2] < h:
            P.append(q)
    P = np.array(P)
    step = .30 * k
    N, par = [np.array([0., 0, -.15])], [-1]
    lean = rng.uniform(-.03, .03, 2)
    z = -.15
    while z < base + .32 * (h - base):          # the leader
        z += step
        w = .05 * k * math.sin(z * 1.3 + sp['seed'])
        N.append(np.array([lean[0] * z + w, lean[1] * z + w * .6, z]))
        par.append(len(N) - 2)
    alive = np.ones(len(P), bool)
    grown = {}
    for it in range(120):
        A, B = P[alive], np.array(N)
        if len(A) < 25:
            break
        hi = B[:, 2] > base * .72
        idx = np.nonzero(hi)[0]
        D = np.linalg.norm(A[:, None] - B[None, idx], axis=-1)
        near = idx[D.argmin(1)]
        dm = D.min(1)
        use = dm < 9 * k
        pull = {}
        for a, j in zip(A[use], near[use]):
            pull.setdefault(j, []).append(unit(a - B[j]))
        new = 0
        for j, ds in pull.items():
            d = unit(np.sum(ds, 0) + rng.normal(size=3) * .25 + np.array([0, 0, sp['up'] * .5]))
            if par[j] >= 0:
                d = unit(d + unit(B[j] - B[par[j]]) * .55)
            if any(np.dot(d, o) > .9 for o in grown.get(j, [])) or len(grown.get(j, [])) > 2:
                continue
            grown.setdefault(j, []).append(d)
            N.append(B[j] + d * step)
            par.append(j)
            new += 1
        B2 = np.array(N[-new:]) if new else None
        if not new:
            break
        ai = np.nonzero(alive)[0]
        dd = np.linalg.norm(P[ai][:, None] - B2[None], axis=-1).min(1)
        alive[ai[dd < step * 1.45]] = False
    return np.array(N), np.array(par), L, lr


def radii(N, par, sp, tip):
    n = len(N)
    kids = [[] for _ in range(n)]
    for i, p in enumerate(par):
        if p >= 0:
            kids[p].append(i)
    q = np.zeros(n)
    e = 2.35
    for i in range(n - 1, -1, -1):
        q[i] = sum(q[c] for c in kids[i]) if kids[i] else tip ** e
    r = q ** (1 / e)
    r *= 1 + (sp['trunk'] / r[2] - 1) * np.clip((r - tip) / (r[2] - tip), 0, 1)
    # root flare
    for i in range(n):
        if N[i][2] < .9 and i < 8:
            r[i] *= 1 + .55 * max(0, 1 - max(N[i][2], 0) / .8) ** 2
    return r, kids


def tubes(ms, N, par, r, kids, sides, rmin, stride, tone=.95):
    """One tube for each chain. Follows the thickest child, side branches start their own chain."""
    todo = [(0, None)]
    while todo:
        i, start = todo.pop()
        ch = ([start] if start is not None else []) + [i]
        while kids[ch[-1]]:
            ks = sorted(kids[ch[-1]], key=lambda c: -r[c])
            for c in ks[1:]:
                if r[c] > rmin:
                    todo.append((c, ch[-1]))
            if r[ks[0]] <= rmin * .75:
                break
            ch.append(ks[0])
        first = 1 if start is not None else 0
        R = [r[c] for c in ch]
        if start is not None:
            R[0] = min(R[0], R[1] * 1.15)
        # drop points where the branch runs straight
        keep = [0]
        for j in range(1, len(ch) - 1):
            a, b, c = N[ch[keep[-1]]], N[ch[j]], N[ch[j + 1]]
            bend = 1 - float(np.dot(unit(b - a), unit(c - b)))
            if j - keep[-1] >= stride or bend > .05 * stride:
                keep.append(j)
        keep.append(len(ch) - 1)
        pts, rad = np.array([N[ch[j]] for j in keep]), [R[j] for j in keep]
        if len(pts) < 2:
            continue
        rad[-1] *= .5
        sd = next(s for lim, s in sides if rad[min(1, len(rad) - 1)] >= lim)
        T = np.gradient(pts, axis=0)
        T = unit(T)
        x = unit(np.cross(T[0], [.31, .9, .1]))
        V, NN, UV, C, F = [], [], [], [], []
        ln = 0
        for j, (p, t, q) in enumerate(zip(pts, T, rad)):
            x = unit(x - t * np.dot(x, t))
            y = np.cross(t, x)
            if j:
                ln += np.linalg.norm(p - pts[j - 1])
            for s in range(sd + 1):
                a = 6.28318 * s / sd
                n = x * math.cos(a) + y * math.sin(a)
                V.append(p + n * q)
                NN.append(n)
                UV.append((s / sd * max(1, round(rad[0] * 6.3 / .7)), ln / 1.1))
                c = tone * (.62 + .38 * min(1, max(0, p[2]) / .8))
                C.append((c, c, c))
            if j:
                o, k = (j - 1) * (sd + 1), j * (sd + 1)
                F += [(o + s, o + s + 1, k + s + 1, k + s) for s in range(sd)]
        ms.add(V, NN, UV, C, F, 0)


def twigs(ms, sp, N, par, r, count, rng, thin):
    cen = np.array([0, 0, sp['base'] + .45 * (sp['h'] - sp['base'])])
    ok = np.nonzero((r < thin) & (N[:, 2] > sp['base'] * .9))[0]
    k = (sp['r'] / 4.3) ** .7
    for i in rng.permutation(np.resize(rng.permutation(ok), count // 3)):
        d0 = unit(N[i] - N[par[i]])
        d = unit(d0 * .7 + unit(N[i] - cen) * .45 + rng.normal(size=3) * .5 + [0, 0, .12 + sp['up'] * .4])
        ln = k * rng.uniform(.55, 1.05)
        a = N[i]
        for o, e, w in ((a, a + d * ln, .0065), (a + d * ln * .35, None, .0045), (a + d * ln * .6, None, .004)):
            if e is None:
                e = o + unit(d + rng.normal(size=3) * .65) * ln * .55
            t = unit(e - o)
            s = unit(np.cross(t, rng.normal(size=3))) * w * k
            n = unit(np.cross(s, t))
            ms.add([o - s, o + s, e], [n] * 3, [(0, 0), (.1, 0), (.05, ln)], [(.72,) * 3] * 3, [(0, 1, 2)], 0)


def cards(ms, sp, N, par, r, L, lr, count, size, rng, thin, half_u=0):
    """Leaf cards. Their normals point out of the crown, so the whole tree shades as one soft volume."""
    cen = np.array([0, 0, sp['base'] + .48 * (sp['h'] - sp['base'])])
    half = np.array([sp['r'], sp['r'], (sp['h'] - sp['base']) * .55])
    ok = np.nonzero((r < thin) & (N[:, 2] > sp['base'] * .95))[0]
    # even spread: take twig points in random order, farthest first from a small set
    pick = rng.permutation(np.resize(rng.permutation(ok), count))
    for i in pick:
        p = N[i] + rng.normal(size=3) * size * .10
        d = unit(N[i] - N[par[i]])
        out = unit((p - cen) / half)
        up = np.array([0, 0, 1.])
        d = unit(d * .55 + out * .55 + rng.normal(size=3) * .45 + up * .10)
        j = np.argmin(np.linalg.norm(L - p, axis=1) / lr)
        n = unit(out * .75 + unit(p - L[j]) * .5 + up * .30)
        s = unit(np.cross(d, n + rng.normal(size=3) * .55))
        if np.dot(np.cross(s, d), out) < 0:         # the front of the card looks out of the crown
            s = -s
        w = size * rng.uniform(.78, 1.2)
        depth = np.linalg.norm((p - cen) / half)
        ld = min(1.2, np.linalg.norm(p - L[j]) / lr[j])
        und = .5 + .5 * unit(p - L[j])[2]
        sh = np.clip((.30 + .62 * min(1, depth) ** 1.7) * (.72 + .28 * ld) * (.74 + .32 * und), .16, 1) * (rng.uniform(.70, 1.12) if 'budget' in sp and not half_u else rng.uniform(.88, 1.1))
        a = p - d * w * .12
        V = [a - s * w / 2, a + s * w / 2, a + s * w / 2 + d * w, a - s * w / 2 + d * w]
        tip = unit(n + d * .35)
        base = unit(n - d * .1)
        lo, hi = min(1, sh * .86), min(1, sh * 1.08)
        ms.add(V, [base, base, tip, tip], [(half_u, 0), (half_u + .5, 0), (half_u + .5, 1), (half_u, 1)], [(lo,) * 3, (lo,) * 3, (hi,) * 3, (hi,) * 3], [(0, 1, 2, 3)], 1)


def spruce(near, rng):
    ms = Mesh()
    h, r, z0 = 11.5, 2.5, .35
    N = np.array([[.03 * math.sin(z), .03 * math.cos(z * 1.3), z] for z in np.linspace(-.15, h * .985, 12 if near else 4)])
    rad = np.linspace(.19, .012, len(N))
    rad[0] *= 1.35
    tubes(ms, N, np.arange(len(N)) - 1, rad, [[i + 1] for i in range(len(N) - 1)] + [[]], [(0, 9 if near else 4)], 0, 1)
    z, w = z0, 0
    whorls = 36 if near else 15
    U = 0 if near else .5
    for w in range(whorls):
        t = w / (whorls - 1)
        z = z0 + (h - z0) * (1 - (1 - t) ** 1.18) * .965
        R = (r * (1 - t) ** .86 + .22) * (1 if w % 2 else .86)
        cnt = max(4, round((9 if near else 7) - (4 if near else 3) * t))
        a0 = rng.uniform(0, 6.28)
        for k in range(cnt):
            a = a0 + 6.283 * k / cnt + rng.uniform(-.2, .2)
            Ln = R * rng.uniform(.82, 1.1)
            rise = .10 + .75 * t
            o = np.array([math.cos(a), math.sin(a), 0])
            # sagging bough with a lifted tip
            pt = lambda u: np.array([0, 0, z]) + o * Ln * u + np.array([0, 0, Ln * (rise * u - (.62 - .35 * t) * u * u + .22 * u ** 3)])
            if near and Ln > .5:
                q = np.array([pt(u) for u in (.0, .35, .7, .95)])
                tubes(ms, q[[0, 2, 3]], np.arange(3) - 1, [.030 * Ln / r + .008, .012, .005], [[1], [2], []], [(0, 3)], 0, 1, .8)
            side = np.array([-o[1], o[0], 0])
            segs = [(0.05, .62), (.42, 1.06)] if near else [(.0, 1.08)]
            for u0, u1 in segs:
                p, e = pt(u0), pt(u1)
                d = e - p
                ln = np.linalg.norm(d)
                wd = (.80 if near else 1.0) * ln * rng.uniform(.9, 1.15)
                for tw in ((-.42, .42) if near and u0 > .3 else (0,) if near else (-.4, .4)):
                    sd = -unit(side * math.cos(tw) + np.array([0, 0, 1]) * math.sin(tw))
                    n = unit(o * .75 + np.array([0, 0, .55]) + side * tw * .3)
                    lo, hi = .50 + .16 * t, min(1, .80 + .2 * t)
                    c0, c1 = lo + (hi - lo) * u0, lo + (hi - lo) * min(1, u1)
                    j = rng.uniform(.88, 1.1)
                    ms.add([p - sd * wd / 2, p + sd * wd / 2, e + sd * wd / 2, e - sd * wd / 2], [n] * 4, [(U, 0), (U + .5, 0), (U + .5, 1), (U, 1)], [(min(1, c0 * j),) * 3] * 2 + [(min(1, c1 * j),) * 3] * 2, [(0, 1, 2, 3)], 1)
                if near and u0 > .3:                 # hanging twigs under the bough
                    m = pt(.62)
                    dn = unit(np.array([0, 0, -1.]) + o * .55)
                    s2 = unit(side + rng.normal(size=3) * .3)
                    q = .42 * ln + .1
                    ms.add([m - s2 * q / 2, m + s2 * q / 2, m + s2 * q / 2 + dn * q, m - s2 * q / 2 + dn * q], [unit(o + np.array([0, 0, .15]))] * 4, [(U, 0), (U + .5, 0), (U + .5, 1), (U, 1)], [(.6 * lo + .15,) * 3] * 2 + [(.5,) * 3] * 2, [(0, 1, 2, 3)], 1)
    top = np.array([0, 0, h * .90])
    for k in range(3 if near else 2):
        a = k * 1.05
        s2 = np.array([math.cos(a), math.sin(a), 0]) * .30
        ms.add([top - s2, top + s2, top + s2 + [0, 0, h * .115], top - s2 + [0, 0, h * .115]], [np.array([0, 0, 1.])] * 4, [(U, 0), (U + .5, 0), (U + .5, 1), (U, 1)], [(.95,) * 3] * 4, [(0, 1, 2, 3)], 1)
    return ms


def shrub(near, rng):
    ms = Mesh()
    U = 0 if near else .5
    H, R = 1.05, .66
    if near:
        for k in range(7):
            a = k * 2.4
            o = np.array([math.cos(a), math.sin(a), 0])
            q = np.array([o * .05 + [0, 0, -.05], o * .16 + [0, 0, .28], o * .33 + [0, 0, .62]])
            tubes(ms, q, np.arange(3) - 1, [.016, .011, .005], [[1], [2], []], [(0, 4)], 0, 1, .7)
    lumps = [(unit(rng.normal(size=3)) * [1, 1, .6] + [0, 0, .25]) for _ in range(9)]
    n = 420 if near else 44
    for i in range(n):
        # golden spiral over a flattened dome
        t = (i + .5) / n
        zz = 1 - 1.38 * t
        a = i * 2.39996
        rr = math.sqrt(max(0, 1 - zz * zz))
        u = np.array([rr * math.cos(a), rr * math.sin(a), zz])
        b = max(float(np.dot(u, unit(l))) for l in lumps)
        k = (.80 + .22 * b ** 5) * (rng.uniform(.55, 1) if i % 3 == 0 else rng.uniform(.9, 1))
        p = np.array([u[0] * R, u[1] * R, .43 + u[2] * .55]) * [k, k, 1] if zz < 0 else np.array([u[0] * R * k, u[1] * R * k, .43 + u[2] * .55 * k])
        d = unit(u * .8 + rng.normal(size=3) * .4 + [0, 0, .45])
        nn = unit(u + [0, 0, .3])
        s = unit(np.cross(d, nn + rng.normal(size=3) * .6))
        if np.dot(np.cross(s, d), u) < 0:
            s = -s
        w = (.30 if near else .62) * rng.uniform(.8, 1.2)
        a0 = p - d * w * .6
        sh = np.clip((.36 + .6 * k ** 2) * (.62 + .4 * (p[2] / H)), .2, 1) * rng.uniform(.9, 1.1)
        V = [a0 - s * w / 2, a0 + s * w / 2, a0 + s * w / 2 + d * w, a0 - s * w / 2 + d * w]
        V = [np.array([v[0], v[1], max(v[2], .02)]) for v in V]
        ms.add(V, [nn] * 4, [(U, 0), (U + .5, 0), (U + .5, 1), (U, 1)], [(min(1, sh * .75),) * 3] * 2 + [(min(1, sh * 1.05),) * 3] * 2, [(0, 1, 2, 3)], 1)
    return ms


def build(name):
    if name == 'spruce':
        return spruce(True, np.random.default_rng(7)), spruce(False, np.random.default_rng(8))
    if name == 'shrub':
        return shrub(True, np.random.default_rng(3)), shrub(False, np.random.default_rng(3))
    sp = S[name]
    rng = np.random.default_rng(sp['seed'])
    N, par, L, lr = grow(sp, rng)
    k = sp['r'] / 4.3
    r, kids = radii(N, par, sp, .0065 * k ** .5)
    big = sp['trunk']
    near, far = Mesh(), Mesh()
    rmin = np.sort(r)[-min(len(r) - 1, 900)]
    for _ in range(12):                              # as many twigs as fit the budget
        near = Mesh()
        tubes(near, N, par, r, kids, [(big * .6, 11), (big * .28, 7), (big * .11, 5), (0, 3)], rmin, 2)
        if near.tris() < (3300 if 'budget' in sp else 2500):
            break
        rmin *= 1.12
    twigs(near, sp, N, par, r, 1300 if 'budget' in sp else 1500, rng, big * .13)
    wood = near.tris()
    cards(near, sp, N, par, r, L, lr, min(sp['cards'], (sp.get('budget', 7900) - wood) // 2), sp['card'], rng, big * .16)
    rf = big * .14
    for _ in range(20):
        far = Mesh()
        tubes(far, N, par, r, kids, [(big * .5, 5), (0, 3)], rf, 6)
        if far.tris() < 100:
            break
        rf *= 1.12
    cards(far, sp, N, par, r, L, lr, sp['far'], sp['fcard'], np.random.default_rng(1), big * .12, .5)
    print('GROW', name, 'nodes', len(N), 'wood', wood)
    return near, far


def material(name, leaf=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = .85 if leaf else 1

    def img(f, data=False):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(os.path.join(HERE, 'tex', f + '.png'), check_existing=True)
        if data:
            n.image.colorspace_settings.name = 'Non-Color'
        return n
    if leaf:
        t = img(leaf)
        nt.links.new(t.outputs['Color'], p.inputs['Base Color'])
        g = nt.nodes.new('ShaderNodeMath')
        g.operation = 'GREATER_THAN'
        g.inputs[1].default_value = .4
        nt.links.new(t.outputs['Alpha'], g.inputs[0])
        nt.links.new(g.outputs[0], p.inputs['Alpha'])
        m.use_backface_culling = False
    else:
        nt.links.new(img('bark_c').outputs['Color'], p.inputs['Base Color'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(img('bark_n', True).outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
        m.use_backface_culling = False
    return m


def to_object(ms, name, mats):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in ms.v], [], ms.f)
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', ms.m)
    me.polygons.foreach_set('use_smooth', [True] * len(ms.f))
    uv = me.uv_layers.new(name='UVMap')
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    uv.data.foreach_set('uv', np.array(ms.uv, np.float32)[li].ravel())
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    c = np.ones((len(ms.v), 4), np.float32)
    c[:, :3] = np.array(ms.c, np.float32)
    ca.data.foreach_set('color', c.ravel())
    me.color_attributes.active_color = ca
    me.normals_split_custom_set_from_vertices([tuple(map(float, unit(np.array(n)))) for n in ms.n])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[sys.argv.index('--') + 1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        near, far = build(name)
        mats = [material('bark'), material('leaf', 'leaf_' + dict(honey_locust='locust').get(name, name))]
        a, b = to_object(near, name + '_near', mats), to_object(far, name + '_far', mats)
        path = os.path.join(OUT, name + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_animations=False,
                                  export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
        v = np.array(near.v)
        print('RESULT', name, json.dumps(dict(near=near.tris(), far=far.tris(), kb=os.path.getsize(path) // 1024, size=[round(float(q), 2) for q in v.max(0) - v.min(0)])))
