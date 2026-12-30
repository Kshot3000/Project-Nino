"""blender -b --factory-startup --python cars.py -- sedan [suv ...]
Generic cars with no brand. Drawn with the front towards +X, turned so that the front is +Z in glTF.
Three materials: 'paint' (recolour it), 'glass', 'detail' (tyres, wheels, lamps, trim, coloured by vertex colour)."""
import os, sys, math, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
from mathutils import Vector as V, Matrix as M
from mathutils.bvhtree import BVHTree

COL = dict(tire=(.012, .012, .013), rim=(.42, .43, .45), rimd=(.05, .05, .055), trim=(.014, .014, .016), chrome=(.55, .56, .58), head=(.80, .84, .88), lens=(.10, .11, .12), tail=(.42, .008, .010), amber=(.7, .22, .02), plate=(.75, .77, .80), seat=(.03, .03, .032), bed=(.02, .02, .022))


def curve(pts, x):
    """Smooth curve through (x, y) points, no overshoot."""
    if x <= pts[0][0]:
        return pts[0][1]
    for i in range(len(pts) - 1):
        (a, p), (b, q) = pts[i], pts[i + 1]
        if x <= b:
            h = b - a
            d = (q - p) / h
            def slope(j):
                if j == 0 or j == len(pts) - 1:
                    return d if len(pts) == 2 else (pts[1][1] - pts[0][1]) / (pts[1][0] - pts[0][0]) if j == 0 else (pts[-1][1] - pts[-2][1]) / (pts[-1][0] - pts[-2][0])
                l, r = (pts[j][1] - pts[j - 1][1]) / (pts[j][0] - pts[j - 1][0]), (pts[j + 1][1] - pts[j][1]) / (pts[j + 1][0] - pts[j][0])
                return 0 if l * r <= 0 else 2 * l * r / (l + r)
            t = (x - a) / h
            return p * (2 * t ** 3 - 3 * t * t + 1) + slope(i) * h * (t ** 3 - 2 * t * t + t) + q * (3 * t * t - 2 * t ** 3) + slope(i + 1) * h * (t ** 3 - t * t)
    return pts[-1][1]


# L length, W width, wb wheel positions, r tyre radius; hood/belt line top(x); cabin: belt and roof outlines
S = {
    'sedan': dict(L=4.75, W=1.84, wx=(1.42, -1.38), r=.335, top=[(-2.37, .92), (-2.0, 1.0), (-1.3, 1.01), (0, .96), (.95, .93), (1.7, .86), (2.2, .77), (2.37, .71)], bot=[(-2.37, .40), (-2.1, .27), (-1, .20), (1, .20), (2.1, .22), (2.37, .30)],
                  belt=(-1.92, 1.20), roof=(-1.02, .22), z=1.45, wb=1.56, wr=1.16, pillars=(-.30,), quarter=-1.25),
    'suv': dict(L=4.70, W=1.90, wx=(1.42, -1.36), r=.37, top=[(-2.35, 1.02), (-2.1, 1.10), (0, 1.07), (1.0, 1.06), (1.7, 1.01), (2.15, .93), (2.35, .85)], bot=[(-2.35, .46), (-2.1, .32), (-1, .27), (1, .27), (2.1, .28), (2.35, .38)],
                belt=(-2.20, 1.10), roof=(-1.86, .30), z=1.71, wb=1.66, wr=1.30, pillars=(-.28,), quarter=-1.22, rails=True, clad=True),
    'minivan': dict(L=5.10, W=1.98, wx=(1.60, -1.48), r=.35, top=[(-2.55, .98), (-2.3, 1.06), (0, 1.02), (1.35, 1.0), (1.95, .90), (2.35, .78), (2.55, .66)], bot=[(-2.55, .42), (-2.3, .28), (-1, .21), (1, .21), (2.3, .23), (2.55, .32)],
                    belt=(-2.44, 1.72), roof=(-2.20, .55), z=1.76, wb=1.74, wr=1.38, pillars=(.12,), quarter=-1.28, rails=True, slide=True),
    'pickup': dict(L=5.75, W=2.00, wx=(1.85, -1.82), r=.41, top=[(-2.87, 1.16), (-2.6, 1.17), (-.95, 1.17), (0, 1.16), (1.1, 1.17), (2.0, 1.15), (2.6, 1.10), (2.87, 1.05)], bot=[(-2.87, .52), (-2.6, .42), (-1, .36), (1, .36), (2.5, .36), (2.87, .46)],
                   belt=(-.98, 1.32), roof=(-.80, .55), z=1.88, wb=1.74, wr=1.40, pillars=(.12,), quarter=None, bed=True),
}


class Car:
    def __init__(s, name):
        s.k, s.name, s.parts = S[name], name, []

    def add(s, bm, mat, col=None, smooth=40):
        s.parts.append((bm, mat, col, smooth))

    # ---------------------------------------------------------------- body
    def body(s):
        k = s.k
        h, W = k['L'] / 2, k['W'] / 2
        xs, n = [], 22
        ins = [(0, 1.0), (.010, .62), (.035, .30), (.075, .10), (.18, .0)]        # rounded nose and tail
        xs = [(-h + d, q) for d, q in ins] + [(-h + .18 + (2 * h - .36) * i / n, 0) for i in range(1, n)] + [(h - d, q) for d, q in ins[::-1]]
        bm = bmesh.new()
        rings = []
        for x, q in xs:
            e = abs(x) / h
            w = W * (1 - (.06 if k.get('bed') else .12) * max(0, (e - .55) / .45) ** 2.2) - .075 * q
            zt, zb = curve(k['top'], x) - .055 * q, curve(k['bot'], x) + .05 * q
            zs = zt - .045                                                        # shoulder
            H = zs - zb
            pr = [(w * .90, zb), (w * .965, zb + H * .07), (w * .985, zb + H * .22), (w * .982, zb + H * .42), (w * .997, zb + H * .60), (w, zb + H * .765), (w * .982, zb + H * .80), (w * .962, zs), (w * .925, zs + .030), (w * .84, zt + .002), (w * .60, zt + .020), (w * .30, zt + .030), (0, zt + .033)]
            rings.append([bm.verts.new((x, -y, z)) for y, z in pr] + [bm.verts.new((x, y, z)) for y, z in pr[-2::-1]])
        for A, B in zip(rings, rings[1:]):
            for i in range(len(A) - 1):
                bm.faces.new((A[i], B[i], B[i + 1], A[i + 1]))
            bm.faces.new((A[-1], B[-1], B[0], A[0]))                              # floor
        for R, fl in ((rings[0], 0), (rings[-1], 1)):                             # nose and tail
            m = len(R)
            for i in range(m // 2):
                q = [R[i], R[i + 1], R[m - 2 - i], R[m - 1 - i]] if i + 1 != m - 2 - i else [R[i], R[i + 1], R[m - 1 - i]]
                bm.faces.new(q if fl else q[::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('b')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('b', me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(bpy.data.materials.new('p'))
        me.materials.append(bpy.data.materials.new('d'))
        cuts = []
        for x in k['wx']:
            for sd in (-1, 1):
                c = bmesh.new()
                bmesh.ops.create_cone(c, cap_ends=True, segments=30, radius1=k['r'] + .055, radius2=k['r'] + .055, depth=.62, matrix=M.Translation((x, sd * (W - .10), k['r'] + .015)) @ M.Rotation(math.pi / 2, 4, 'X'))
                cuts.append(c)
        if k.get('bed'):
            c = bmesh.new()
            bmesh.ops.create_cube(c, size=1, matrix=M.Translation((-1.92, 0, 1.12)) @ M.Diagonal((1.74, 1.62, .92, 1)))
            cuts.append(c)
        for c in cuts:
            for f in c.faces:
                f.material_index = 1
            cm = bpy.data.meshes.new('c')
            c.to_mesh(cm)
            c.free()
            cm.materials.append(me.materials[0])
            cm.materials.append(me.materials[1])
            co = bpy.data.objects.new('c', cm)
            bpy.context.scene.collection.objects.link(co)
            md = ob.modifiers.new('x', 'BOOLEAN')
            md.object, md.operation, md.solver = co, 'DIFFERENCE', 'EXACT'
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier='x')
            bpy.data.objects.remove(co)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bpy.data.objects.remove(ob)
        s.tree = BVHTree.FromBMesh(bm)
        dk = bm.copy()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 1], context='FACES')
        bmesh.ops.delete(dk, geom=[f for f in dk.faces if f.material_index == 0], context='FACES')
        s.add(bm, 'paint', None, 26)
        s.add(dk, 'detail', 'trim', 40)

    # ---------------------------------------------------------------- cabin
    def cabin(s):
        k = s.k
        (r0, f0), (r1, f1) = k['belt'], k['roof']
        z1 = k['z']
        lv = [0, .16, .34, .52, .70, .84, .925, .97, .992, 1]
        bm = {q: bmesh.new() for q in ('paint', 'glass', 'trim')}
        rows = []
        sidex = sorted([r0 + .0] + [f0])
        cells = 18
        for t in lv:
            u = t ** .92
            a, b = r0 + (r1 - r0) * u ** 1.05, f0 + (f1 - f0) * u
            wd = (k['wb'] + (k['wr'] - k['wb']) * t ** 1.25) / 2
            rnd = max(0, (t - .90) / .10)
            sh = .16 * (1 - math.sqrt(max(0, 1 - rnd * rnd)))
            a, b, wd = a + sh, b - sh, wd - sh
            zb = lambda x: curve(k['top'], x) + .012
            c = .11 + .05 * t                                                     # corner radius
            pts = []
            for i in range(9):                                                    # windscreen, left to right
                y = (i / 8 * 2 - 1) * (wd - c)
                pts.append((b + .10 * (1 - (y / wd) ** 2) * (1 - .5 * t), y))
            fx = b + .10 * (1 - ((wd - c) / wd) ** 2) * (1 - .5 * t)
            for i in (1, 2):
                q = i / 3 * math.pi / 2
                pts.append((fx - c * 1.6 + c * 1.6 * math.cos(q), wd - c + c * math.sin(q)))
            for i in range(cells + 1):
                x = fx - c * 1.6 + (a + c * 1.3 - fx + c * 1.6) * i / cells
                pts.append((x, wd))
            for i in (1, 2):
                q = i / 3 * math.pi / 2
                pts.append((a + c * 1.3 - c * 1.3 * math.sin(q), wd - c + c * math.cos(q)))
            for i in range(7):
                y = (1 - i / 6 * 2) * (wd - c)
                pts.append((a - .05 * (1 - (y / wd) ** 2), y))
            nn = len(pts)
            for i in (2, 1):
                q = i / 3 * math.pi / 2
                pts.append((a + c * 1.3 - c * 1.3 * math.sin(q), -(wd - c + c * math.cos(q))))
            for i in range(cells, -1, -1):
                x = fx - c * 1.6 + (a + c * 1.3 - fx + c * 1.6) * i / cells
                pts.append((x, -wd))
            for i in (2, 1):
                q = i / 3 * math.pi / 2
                pts.append((fx - c * 1.6 + c * 1.6 * math.cos(q), -(wd - c + c * math.sin(q))))
            zt = z1 - .03
            rows.append([V((x, y, zb(x) - .06 + (zt - zb(x) + .06) * (t if t < .9 else .9 + .1 * math.sin(math.pi / 2 * (t - .9) / .1)))) for x, y in pts])
        s.rows = rows
        N = len(rows[0])

        def kind(i, j):
            """Face between outline points i and i+1, levels j and j+1."""
            if lv[j + 1] > .90 or lv[j] < .1:
                return 'paint' if lv[j + 1] > .90 else 'trim'
            m = [(rows[p][q % N]) for p in (j, j + 1) for q in (i, i + 1)]
            x, y = sum(p.x for p in m) / 4, sum(p.y for p in m) / 4
            if i < 8:
                return 'glass'
            ii = i if i < 8 + 2 + cells + 2 + 8 else None
            back = 8 + 3 + cells + 3
            if back <= i < back + 6:
                return 'glass'
            # corners
            if i in (8, 9) or i in (N - 1, N - 2, N - 3) or i == 10:
                return 'paint'
            if (back - 3 <= i < back) or (back + 6 <= i < back + 9):
                return 'paint'
            c = i - 11 if i < back else (N - 3 - i)
            mid = rows[4]
            near = lambda p: min(range(1, cells - 1), key=lambda q: abs((mid[11 + q].x + mid[12 + q].x) / 2 - p))
            if c in [near(p) for p in k['pillars']]:
                return 'trim'
            if k['quarter']:
                q = near(k['quarter'])
                if c == q:
                    return 'trim'
                if k['name'] == 'sedan' and c > q + 1:
                    return 'paint'
            return 'glass'
        for j in range(len(lv) - 1):
            for i in range(N):
                q = kind(i, j)
                v = [rows[j][i], rows[j][(i + 1) % N], rows[j + 1][(i + 1) % N], rows[j + 1][i]]
                b = bm[q]
                b.faces.new([b.verts.new(p) for p in v])
        # roof skin with a slight dome
        top, b = rows[-1], bm['paint']
        cx = sum(p.x for p in top) / N
        ring = top
        for g, dz in ((.72, .017), (.38, .027), (.0, .030)):
            nx = [V((cx + (p.x - cx) * g, p.y * g, p.z + dz)) for p in top]
            for i in range(N):
                q = [ring[i], ring[(i + 1) % N], nx[(i + 1) % N], nx[i]]
                if g == 0:
                    q = q[:3]
                b.faces.new([b.verts.new(p) for p in q])
            ring = nx
        for q, b in bm.items():
            bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0004)
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            for f in b.faces:                                                     # all outwards
                c = f.calc_center_median()
                if f.normal.dot(c - V((cx, 0, 1.1))) < 0:
                    f.normal_flip()
            s.add(b, 'glass' if q == 'glass' else 'detail' if q == 'trim' else 'paint', 'trim' if q == 'trim' else None, 50)

    # ---------------------------------------------------------------- things laid on the body
    def patch(s, c, d, col, off=.004, nu=4, nv=2, both=True, mat='detail'):
        """c: four corners. Each point is thrown along d onto the body."""
        d = V(d).normalized()
        bm = bmesh.new()
        for sd in ((1, -1) if both else (1,)):
            g = []
            for i in range(nu + 1):
                row = []
                for j in range(nv + 1):
                    u, v = i / nu, j / nv
                    p = V(c[0]) * (1 - u) * (1 - v) + V(c[1]) * u * (1 - v) + V(c[2]) * u * v + V(c[3]) * (1 - u) * v
                    hit, nr, _, _ = s.tree.ray_cast(p - d * 3, d, 6)
                    if hit is None:
                        row.append(None)
                        continue
                    q = hit + (nr if nr.dot(d) < 0 else -nr) * off
                    row.append(bm.verts.new((q.x, q.y * sd, q.z)))
                g.append(row)
            for i in range(nu):
                for j in range(nv):
                    f = [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]
                    if None not in f:
                        f = bm.faces.new(f)
                        f.normal_update()
                        dd = V((d.x, d.y * sd, d.z))
                        if f.normal.dot(dd) > 0:
                            f.normal_flip()
        s.add(bm, mat, None if mat != 'detail' else col, 60)

    def end(s, c, d, *a, **k):
        x = -math.copysign(s.k['L'] / 2, d[0])
        s.patch([(x, q[1], q[2]) for q in c], d, *a, **k)

    def line(s, a, b, w=.005, col='trim', n=10, d=(0, 1, 0), off=.0045):
        """Thin dark seam on the side, from a to b (x, z)."""
        a, b = V((a[0], 0, a[1])), V((b[0], 0, b[1]))
        t = (b - a).normalized()
        q = V((-t.z, 0, t.x)) * w
        s.patch([a - q, b - q, b + q, a + q], d, col, off, max(2, n - 2), 1)

    def block(s, x, y, z, sx, sy, sz, col, b=.01, both=True, seg=2, mat='detail', rot=0):
        for sd in ((1, -1) if both else (1,)):
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1, matrix=M.Diagonal((sx, sy, sz, 1)))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, .45 * min(sx, sy, sz)), segments=seg, affect='EDGES', profile=.5)
            bmesh.ops.transform(bm, matrix=M.Translation((x, y * sd, z)) @ M.Rotation(rot * sd, 4, 'Z'), verts=bm.verts)
            s.add(bm, mat, None if mat != 'detail' else col, 50)

    def lathe(s, prof, x, y, z, col, seg=22, sd=1):
        bm = bmesh.new()
        R = []
        for r, h in prof:
            R.append([bm.verts.new((x + r * math.cos(6.28318 * i / seg), y + sd * h, z + r * math.sin(6.28318 * i / seg))) for i in range(seg)] if r > 1e-5 else [bm.verts.new((x, y + sd * h, z))])
        for A, B in zip(R, R[1:]):
            for i in range(seg):
                q = []
                for v in (A[i % len(A)], A[(i + 1) % len(A)], B[(i + 1) % len(B)], B[i % len(B)]):
                    if v not in q:
                        q.append(v)
                f = bm.faces.new(q if sd < 0 else q[::-1])
        s.add(bm, 'detail', col, 40)

    def wheels(s):
        k = s.k
        r, W = k['r'], k['W'] / 2
        q = r * .69                                                               # rim radius
        for x in k['wx']:
            for sd in (-1, 1):
                y = sd * (W - .135)
                s.lathe([(q * .98, -.10), (r * .93, -.105), (r, -.075), (r, .075), (r * .93, .108), (q * 1.02, .102), (q * .97, .085)], x, y, r, 'tire', 20, sd)
                s.lathe([(q * .98, .086), (q * .92, .088), (q * .88, .02), (0, .015)], x, y, r, 'rimd', 14, sd)
                s.lathe([(q, .094), (q * .90, .092), (q * .88, .07)], x, y, r, 'rim', 20, sd)
                s.lathe([(q * .20, .06), (q * .19, .092), (q * .12, .098), (0, .098)], x, y, r, 'rim', 10, sd)
                bm = bmesh.new()
                n = 5
                for i in range(n):
                    for o in (-.17, .17):                                          # five double spokes
                        a0, a1 = 6.28318 * i / n + o * .55, 6.28318 * i / n + o
                        w0, w1 = .030 * q / .24, .020 * q / .24
                        vs = []
                        for rr, a, w, h in ((q * .14, a0, w0, .084), (q * .93, a1, w1, .086)):
                            c, z = math.cos(a), math.sin(a)
                            for sg, dh in ((-1, -.02), (-1, 0), (1, 0), (1, -.02)):
                                vs.append(bm.verts.new((x + rr * c - sg * w * z, y + sd * (h + dh), r + rr * z + sg * w * c)))
                        for i0 in range(3):
                            f = bm.faces.new((vs[i0], vs[i0 + 1], vs[i0 + 5], vs[i0 + 4]))
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                for f in bm.faces:
                    f.normal_update()
                    if f.normal.y * sd < -.1:
                        f.normal_flip()
                s.add(bm, 'detail', 'rim', 30)

    def dress(s):
        k = s.k
        k['name'] = s.name
        h, W = k['L'] / 2, k['W'] / 2
        T = lambda x: curve(k['top'], x)
        B = lambda x: curve(k['bot'], x)
        F, Rr, D = (-1, 0, 0), (1, 0, 0), (0, -1, 0)
        zf, zr = T(h - .15), T(-h + .1)
        van = s.name == 'pickup'
        # face: lamps, grille, lower intake, plate
        zl = zf - (.10 if not van else .07)
        hh = .10 if not van else .15
        s.end([(0, W * .50, zl - hh * .55), (0, W * .93, zl - hh * .25), (0, W * .93, zl + hh * .55), (0, W * .50, zl + hh * .30)], (-1, -.18, 0), 'lens', .010, 8, 3)
        s.end([(0, W * .54, zl - hh * .30), (0, W * .84, zl - hh * .08), (0, W * .84, zl + hh * .30), (0, W * .54, zl + hh * .12)], (-1, -.18, 0), 'head', .015, 6, 2)
        g0, g1 = (zl - .17, zl + .02) if not van else (zl - .26, zl + .07)
        s.end([(0, -W * .46, g0), (0, W * .46, g0), (0, W * .48, g1), (0, -W * .48, g1)], F, 'trim', .004, 10, 3, False)
        for i in range(3 if not van else 4):
            z = g0 + (g1 - g0) * (i + .8) / (3.6 if not van else 4.6)
            s.end([(0, -W * .44, z - .006), (0, W * .44, z - .006), (0, W * .44, z + .006), (0, -W * .44, z + .006)], F, 'chrome' if van or i == 2 else 'rimd', .010, 10, 1, False)
        zi = B(h - .1) + .10
        s.end([(0, -W * .62, zi - .045), (0, W * .62, zi - .045), (0, W * .56, zi + .055), (0, -W * .56, zi + .055)], F, 'trim', .004, 10, 2, False)
        s.end([(0, W * .68, zi - .03), (0, W * .82, zi - .01), (0, W * .80, zi + .05), (0, W * .68, zi + .045)], (-1, -.1, 0), 'lens', .005, 3, 2)
        # tail
        zt = zr - .10
        tall = s.name in ('suv', 'minivan', 'pickup')
        a, b = (zt - (.20 if s.name == 'pickup' else .12), zt + .07) if tall else (zt - .085, zt + .045)
        s.end([(0, W * (.80 if s.name == 'pickup' else .56), a), (0, W * .945, a + .01), (0, W * .945, b), (0, W * (.80 if s.name == 'pickup' else .56), b - .01)], (1, -.20, 0), 'tail', .013, 7, 3)
        s.end([(0, W * (.81 if s.name == 'pickup' else .58), (a + b) / 2 - .012), (0, W * .80 if s.name != 'pickup' else W * .92, (a + b) / 2 - .012), (0, W * .80 if s.name != 'pickup' else W * .92, (a + b) / 2 + .012), (0, W * (.81 if s.name == 'pickup' else .58), (a + b) / 2 + .012)], (1, -.20, 0), 'head', .017, 4, 1)
        zp = zt - (.05 if s.name == 'sedan' else .22)
        s.end([(0, -.155, zp - .08), (0, .155, zp - .08), (0, .155, zp + .08), (0, -.155, zp + .08)], Rr, 'plate', .008, 2, 1, False)
        zb = B(-h + .1) + .10
        s.end([(0, -W * .80, zb - .06), (0, W * .80, zb - .06), (0, W * .74, zb + .05), (0, -W * .74, zb + .05)], Rr, 'trim' if s.name != 'pickup' else 'chrome', .005, 12, 2, False)
        # doors: seams, handles, sill
        fx, rx = k['wx']
        dA, dB = min(k['belt'][1] - .10, fx - k['r'] - .16), k['pillars'][0]
        dC = max(k['quarter'] if k['quarter'] else k['belt'][0] + .02, rx + k['r'] * .45)
        lo = B(0) + .10
        s.line((dA, lo), (dA + .02, T(dA) - .035))
        s.line((dB, lo), (dB, T(dB) - .035))
        if s.name == 'pickup':
            s.line((dC, lo + .18), (dC, T(dC) - .035))
            s.line((dC - .04, lo + .10), (dC - .04, T(dC) - .03), .007)
        else:
            s.line((dC + .30, lo), (dC + .06, lo + .30))
            s.line((dC + .06, lo + .30), (dC, T(dC) - .035))
        s.line((dA, lo), (dC + (.30 if s.name != 'pickup' else 0), lo), n=8)
        if k.get('slide'):
            s.line((dB - .05, T(-1) - .14), (-h + .35, T(-h + .4) - .15), .006, n=8)
        s.line((dA + .3, B(0) + .055), (rx + k['r'] + .12, B(0) + .055), .035, 'trim', 8, off=.006)
        for x in (dB + .16, dC + .16 if s.name != 'pickup' else dC + .14):
            z = T(x) - .155
            hit = s.tree.ray_cast(V((x, 3, z)), V(D), 6)[0]
            s.block(x, hit.y + .012, z, .20, .024, .030, 'chrome' if van else None, .010, mat='detail' if van else 'paint')
            s.patch([(x - .08, 0, z - .028), (x + .08, 0, z - .028), (x + .08, 0, z + .022), (x - .08, 0, z + .022)], (0, -1, 0), 'trim', .002, 3, 1)
        # bonnet edge and shut lines on the tail
        xh = k['belt'][1] + .10
        for sd in (1,):
            s.patch([(xh, W * .815, 0), (h - .20, W * .74, 0), (h - .20, W * .748, 0), (xh, W * .823, 0)], (0, 0, -1), 'trim', .002, 12, 1)
        if s.name == 'sedan':
            s.patch([(k['belt'][0] - .03, -W * .72, 0), (k['belt'][0] - .03, W * .72, 0), (k['belt'][0] - .022, W * .72, 0), (k['belt'][0] - .022, -W * .72, 0)], (0, 0, -1), 'trim', .002, 8, 1, False)
        else:
            zz = zb + .10
            s.end([(0, -W * .80, zz), (0, W * .80, zz), (0, W * .80, zz + .009), (0, -W * .80, zz + .009)], Rr, 'trim', .002, 12, 1, False)
        # mirrors, on small arms at the front corner of the side window
        xm = k['belt'][1] - .42
        zm = T(xm) + .10
        s.block(xm, k['wb'] / 2 + .135, zm, .095, .19, .135, None, .035, seg=3, mat='paint', rot=.12)
        s.block(xm - .048, k['wb'] / 2 + .135, zm, .008, .155, .10, 'lens', .003, seg=1, rot=.12)
        s.block(xm + .01, k['wb'] / 2 + .02, zm - .055, .06, .12, .03, 'trim', .01, seg=1)
        # cladding round the wheel openings
        if k.get('clad'):
            for x in k['wx']:
                r = k['r'] + .055
                n = 16
                bm = bmesh.new()
                for sd in (1, -1):
                    prev = None
                    for i in range(n + 1):
                        a = math.pi * (-.06 + 1.12 * i / n)
                        ps = []
                        for q in (r - .004, r + .05):
                            p = V((x + q * math.cos(a), 3, k['r'] + .015 + q * math.sin(a)))
                            hit = s.tree.ray_cast(p, V(D), 2.6)[0] or s.tree.ray_cast(p + V((math.cos(a), 0, math.sin(a))) * .03, V(D), 2.6)[0]
                            ps.append(bm.verts.new((p.x, sd * ((hit.y if hit else W * .97) + .012), p.z)))
                        if prev:
                            f = bm.faces.new((prev[0], prev[1], ps[1], ps[0]))
                            f.normal_update()
                            if f.normal.y * sd < 0:
                                f.normal_flip()
                        prev = ps
                s.add(bm, 'detail', 'trim', 60)
        if k.get('rails'):
            y = k['wr'] / 2 - .13
            a, b = k['roof'][0] + .22, k['roof'][1] - .22
            s.block((a + b) / 2, y, k['z'] + .035, b - a, .028, .026, 'trim', .008, seg=1)
            for x in (a + .08, (a + b) / 2, b - .08):
                s.block(x, y, k['z'] + .008, .07, .024, .05, 'trim', .006, seg=1)
        # seats seen through the glass, and a dark floor so nobody looks through the car
        rows = [k['roof'][1] - .28, k['pillars'][0] - .78] if s.name != 'pickup' else [.45, -.45]
        for x in rows:
            for y in (.36,):
                dz = k['z'] - 1.57 if x < 0 and s.name == 'sedan' else k['z'] - 1.50 if s.name == 'sedan' else 0
                s.block(x - .20, y, T(0) + .12 + dz, .14, .46, .50, 'seat', .05, seg=1)
                if s.name == 'sedan' and x < 0:
                    continue
                s.block(x - .24, y, T(0) + .44 + dz, .09, .24, .16, 'seat', .04, seg=1)
        s.block(k['belt'][1] - .42, 0, T(.8) + .05, .30, k['wb'] - .16, .10, 'seat', .04, False, 1)
        for sd in (1,):
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, segments=12, radius1=.175, radius2=.175, depth=.022, matrix=M.Translation((k['belt'][1] - .66, .36, T(.6) + .11)) @ M.Rotation(1.15, 4, 'Y'))
            s.add(bm, 'detail', 'seat', 40)

    def finish(s, name):
        me = bpy.data.meshes.new(name)
        mats = ['paint', 'glass', 'detail']
        out = bmesh.new()
        cl = out.loops.layers.float_color.new('Color')
        turn = M.Rotation(-math.pi / 2, 4, 'Z')
        for bm, mt, col, sm in s.parts:
            lim = math.radians(sm)
            bm.normal_update()
            for f in bm.faces:
                f.smooth = True
            for e in bm.edges:
                e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(9) < lim
            vm = {v: out.verts.new(turn @ v.co) for v in bm.verts}
            c = COL.get(col, (1, 1, 1))
            for f in bm.faces:
                g = out.faces.new([vm[v] for v in f.verts])
                g.smooth, g.material_index = True, mats.index(mt)
                for l in g.loops:
                    l[cl] = (*c, 1)
            for e in bm.edges:
                if not e.smooth:
                    q = out.edges.get((vm[e.verts[0]], vm[e.verts[1]]))
                    if q:
                        q.smooth = False
        # soft darkening towards the ground, as if the street shaded the lower body
        for f in out.faces:
            if f.material_index == 0:
                for l in f.loops:
                    k = .55 + .45 * min(1, max(0, (l.vert.co.z - .18) / .55))
                    l[cl] = (k, k, k, 1)
        out.to_mesh(me)
        for m in mats:
            q = bpy.data.materials.get(m) or bpy.data.materials.new(m)
            q.use_nodes = True
            p = q.node_tree.nodes['Principled BSDF']
            if m == 'paint':
                p.inputs['Base Color'].default_value = (.32, .34, .36, 1)
                p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = .30, .15
                p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = 1, .04
            elif m == 'glass':
                p.inputs['Base Color'].default_value = (.012, .015, .018, 1)
                p.inputs['Roughness'].default_value, p.inputs['Alpha'].default_value = .03, .72
                q.surface_render_method = 'BLENDED'
            else:
                p.inputs['Base Color'].default_value = (1, 1, 1, 1)
                p.inputs['Roughness'].default_value = .42
            if m != 'glass':
                nt = q.node_tree
                a, x = nt.nodes.new('ShaderNodeVertexColor'), nt.nodes.new('ShaderNodeMix')
                a.layer_name = 'Color'
                x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
                x.inputs['Factor'].default_value = 1
                nt.links.new(a.outputs[0], x.inputs['A'])
                x.inputs['B'].default_value = p.inputs['Base Color'].default_value
                nt.links.new(x.outputs['Result'], p.inputs['Base Color'])
            q.use_backface_culling = m == 'paint'
            me.materials.append(q)
        me.color_attributes.active_color = me.color_attributes['Color']
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def make(name):
    c = Car(name)
    c.k['name'] = name
    c.body()
    c.cabin()
    c.dress()
    c.wheels()
    return c.finish(name)


if __name__ == '__main__':
    OUT = os.path.join(HERE, 'out', 'cars')
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[sys.argv.index('--') + 1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ob = make(name)
        ob.select_set(True)
        path = os.path.join(OUT, name + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_vertex_color='MATERIAL', export_all_vertex_colors=False, export_animations=False, export_texcoords=False, export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
        print('RESULT', name, json.dumps(dict(tris=sum(len(p.vertices) - 2 for p in ob.data.polygons), kb=os.path.getsize(path) // 1024, size=[round(q, 2) for q in ob.dimensions])))
