"""Interior kit: procedural materials, furniture and room shells. Blender axes, metres, Z up. Everything gets baked, so any shader is fine."""
import math, random
import bpy, bmesh
from mathutils import Vector as V, Matrix as M

R = random.Random(4)
_m = {}


def lin(h):
    h = h.lstrip('#')
    return tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (0, 2, 4)) + (1,)


class Sh:
    """Tiny helper to wire shader nodes."""
    def __init__(s, name, rough=.6, metal=0):
        s.m = bpy.data.materials.new(name)
        s.m.use_nodes = True
        s.nt = s.m.node_tree
        s.p = s.nt.nodes['Principled BSDF']
        s.p.inputs['Roughness'].default_value = rough
        s.p.inputs['Metallic'].default_value = metal

    def n(s, kind, **inp):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in inp.items():
            k = k.replace('_', ' ')
            if k.startswith('@'):
                setattr(n, k[1:].replace(' ', '_'), v)
            elif isinstance(v, bpy.types.NodeSocket):
                s.nt.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def pos(s, scale=(1, 1, 1), rot=(0, 0, 0)):
        g = s.nt.nodes.new('ShaderNodeTexCoord')         # room coordinates, so patterns turn with the room
        mp = s.nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = scale
        mp.inputs['Rotation'].default_value = rot
        s.nt.links.new(g.outputs['Object'], mp.inputs['Vector'])
        return mp.outputs[0]

    def ramp(s, fac, stops):
        r = s.nt.nodes.new('ShaderNodeValToRGB')
        e = r.color_ramp.elements
        while len(e) < len(stops):
            e.new(.5)
        for q, (p, c) in zip(e, stops):
            q.position, q.color = p, c
        s.nt.links.new(fac, r.inputs[0])
        return r.outputs[0]

    def mul(s, a, b, f=1, mode='MULTIPLY'):
        x = s.nt.nodes.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', mode
        x.inputs['Factor'].default_value = f
        for v, k in ((a, 'A'), (b, 'B')):
            if isinstance(v, bpy.types.NodeSocket):
                s.nt.links.new(v, x.inputs[k])
            else:
                x.inputs[k].default_value = v
        return x.outputs['Result']

    def col(s, c):
        if isinstance(c, bpy.types.NodeSocket):
            s.nt.links.new(c, s.p.inputs['Base Color'])
        else:
            s.p.inputs['Base Color'].default_value = c

    def bump(s, h, strength=.3, dist=.002):
        b = s.nt.nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = strength, dist
        s.nt.links.new(h, b.inputs['Height'])
        s.nt.links.new(b.outputs[0], s.p.inputs['Normal'])


def mat(kind, color='#ffffff', **k):
    key = (kind, color, tuple(sorted(k.items())))
    if key in _m:
        return _m[key]
    c = lin(color)
    s = Sh(kind)
    if kind == 'paint':
        s.p.inputs['Roughness'].default_value = k.get('rough', .55)
        s.col(c)
    elif kind == 'wall':
        s.p.inputs['Roughness'].default_value = .9
        n = s.n('TexNoise', Vector=s.pos(), Scale=1.2, Detail=3.)
        s.col(s.mul(c, s.ramp(n.outputs[0], [(.3, (.955,) * 3 + (1,)), (.7, (1, 1, 1, 1))])))
    elif kind == 'metal':
        s.p.inputs['Roughness'].default_value = k.get('rough', .28)
        s.p.inputs['Metallic'].default_value = 1
        s.col(c)
    elif kind == 'steel':
        s.p.inputs['Metallic'].default_value = .85
        n = s.n('TexNoise', Vector=s.pos((2, 2, 260)), Scale=1., Detail=2.)
        s.col(s.mul(c, s.ramp(n.outputs[0], [(.3, (.86,) * 3 + (1,)), (.7, (1, 1, 1, 1))])))
        s.p.inputs['Roughness'].default_value = .38
    elif kind == 'glow':
        s.p.inputs['Emission Color'].default_value = c
        s.p.inputs['Emission Strength'].default_value = k.get('power', 6)
        s.col(c)
    elif kind == 'wood':
        ax = k.get('axis', 'x')
        sc = {'x': (1.2, 16, 16), 'y': (16, 1.2, 16), 'z': (16, 16, 1.2)}[ax]
        v = s.pos(sc)
        a = s.n('TexNoise', Vector=v, Scale=1.6, Detail=7., Distortion=1.4)
        b = s.n('TexNoise', Vector=s.pos(tuple(q * 5 for q in sc)), Scale=2.2, Detail=3.)
        d = tuple(q * .52 for q in c[:3]) + (1,)
        x = s.ramp(a.outputs[0], [(.28, d), (.50, c), (.74, tuple(min(1, q * 1.22) for q in c[:3]) + (1,))])
        s.col(s.mul(x, s.ramp(b.outputs[0], [(.35, (.72, .70, .68, 1)), (.6, (1, 1, 1, 1))]), .8))
        s.p.inputs['Roughness'].default_value = .42
        s.bump(b.outputs[0], .12, .001)
    elif kind == 'floor':
        w, L = .145, 1.9
        br = s.n('TexBrick', Vector=s.pos(rot=(0, 0, math.pi / 2) if k.get('axis') == 'y' else (0, 0, 0)), Scale=1., Brick_Width=L, Row_Height=w, Mortar_Size=.0016, Mortar_Smooth=.2, Color1=(0, 0, 0, 1), Color2=(1, 1, 1, 1), Mortar=(.5, .5, .5, 1))
        br.offset, br.offset_frequency = .37, 2
        sc = (1.1, 14, 14) if k.get('axis') != 'y' else (14, 1.1, 14)
        # every board gets its own piece of grain
        ad = s.nt.nodes.new('ShaderNodeVectorMath')
        ad.operation = 'MULTIPLY_ADD'
        s.nt.links.new(br.outputs['Color'], ad.inputs[0])
        ad.inputs[1].default_value = (17, 31, 11)
        s.nt.links.new(s.pos(sc), ad.inputs[2])
        a = s.n('TexNoise', Vector=ad.outputs[0], Scale=1.5, Detail=8., Distortion=1.6)
        b = s.n('TexNoise', Vector=s.pos(tuple(q * 6 for q in sc)), Scale=2., Detail=3.)
        d = tuple(q * .60 for q in c[:3]) + (1,)
        x = s.ramp(a.outputs[0], [(.28, d), (.5, c), (.75, tuple(min(1, q * 1.18) for q in c[:3]) + (1,))])
        x = s.mul(x, s.ramp(br.outputs['Color'], [(0, (.74, .72, .70, 1)), (1, (1.12, 1.1, 1.08, 1))]))
        x = s.mul(x, s.ramp(b.outputs[0], [(.35, (.78, .76, .74, 1)), (.6, (1, 1, 1, 1))]), .7)
        x = s.mul(x, s.ramp(br.outputs['Fac'], [(0, (1, 1, 1, 1)), (1, (.25, .2, .16, 1))]))
        s.col(x)
        s.p.inputs['Roughness'].default_value = .36
    elif kind == 'stone':
        a = s.n('TexNoise', Vector=s.pos(), Scale=1.1, Detail=9., Roughness=.62, Distortion=2.2)
        b = s.n('TexNoise', Vector=s.pos(), Scale=.7, Detail=4.)
        ve = s.ramp(a.outputs[0], [(.455, (1, 1, 1, 1)), (.495, (.60, .59, .58, 1)), (.51, (.70, .69, .67, 1)), (.56, (1, 1, 1, 1))])
        s.col(s.mul(s.mul(c, ve, k.get('vein', .7)), s.ramp(b.outputs[0], [(.3, (.93, .93, .94, 1)), (.7, (1, 1, 1, 1))])))
        s.p.inputs['Roughness'].default_value = .16
    elif kind == 'fabric':
        f = k.get('scale', 260)
        a = s.n('TexWave', Vector=s.pos(), Scale=f / 6, Distortion=2.5, Detail=1.)
        b = s.n('TexNoise', Vector=s.pos(), Scale=f, Detail=2.)
        d = s.n('TexNoise', Vector=s.pos(), Scale=5., Detail=4.)
        x = s.mul(c, s.ramp(b.outputs[0], [(.35, (.78,) * 3 + (1,)), (.65, (1.12,) * 3 + (1,))]))
        s.col(s.mul(x, s.ramp(d.outputs[0], [(.3, (.88,) * 3 + (1,)), (.7, (1.04,) * 3 + (1,))])))
        s.p.inputs['Roughness'].default_value = .95
        s.p.inputs['Sheen Weight'].default_value = .25
        s.bump(d.outputs[0], .5, k.get('wrinkle', .012))
    elif kind == 'leather':
        a = s.n('TexVoronoi', Vector=s.pos(), Scale=220.)
        d = s.n('TexNoise', Vector=s.pos(), Scale=7., Detail=5.)
        s.col(s.mul(c, s.ramp(d.outputs[0], [(.3, (.62,) * 3 + (1,)), (.7, (1.15,) * 3 + (1,))])))
        s.p.inputs['Roughness'].default_value = .42
        s.bump(d.outputs[0], .4, .01)
    elif kind == 'rug':
        w = s.n('TexNoise', Vector=s.pos(), Scale=320., Detail=2.)
        d = s.n('TexNoise', Vector=s.pos(), Scale=3., Detail=6.)
        x = s.mul(c, s.ramp(w.outputs[0], [(.35, (.72,) * 3 + (1,)), (.65, (1.12,) * 3 + (1,))]))
        s.col(s.mul(x, s.ramp(d.outputs[0], [(.35, (.86,) * 3 + (1,)), (.62, (1.05,) * 3 + (1,))])))
        s.p.inputs['Roughness'].default_value = 1
        s.bump(w.outputs[0], .8, .004)
    elif kind == 'tile':
        ax = k.get('axis', 'x')
        rot = (math.pi / 2, 0, 0) if ax == 'x' else (math.pi / 2, 0, math.pi / 2)
        g = s.nt.nodes.new('ShaderNodeTexCoord')
        sx = s.nt.nodes.new('ShaderNodeSeparateXYZ')
        s.nt.links.new(g.outputs['Object'], sx.inputs[0])
        cb = s.nt.nodes.new('ShaderNodeCombineXYZ')
        s.nt.links.new(sx.outputs[{'x': 0, 'y': 1, 'f': 0}[ax]], cb.inputs[0])
        s.nt.links.new(sx.outputs[2 if ax != 'f' else 1], cb.inputs[1])
        br = s.n('TexBrick', Vector=cb.outputs[0], Scale=1., Brick_Width=k.get('w', .2), Row_Height=k.get('h', .075), Mortar_Size=k.get('gap', .0016), Mortar_Smooth=.3, Color1=(.90, .90, .90, 1), Color2=(1.05, 1.05, 1.05, 1), Mortar=(.72, .71, .69, 1))
        br.offset = k.get('offset', .5)
        s.col(s.mul(c, br.outputs[0]))
        s.p.inputs['Roughness'].default_value = .14
        iv = s.n('Math', **{'@operation': 'SUBTRACT'})
        iv.inputs[0].default_value = 1
        s.nt.links.new(br.outputs['Fac'], iv.inputs[1])
        s.bump(iv.outputs[0], .5, .003)
    elif kind == 'leafy':
        d = s.n('TexNoise', Vector=s.pos(), Scale=9., Detail=2.)
        s.col(s.mul(c, s.ramp(d.outputs[0], [(.3, (.6, .65, .6, 1)), (.7, (1.25, 1.2, 1.1, 1))])))
        s.p.inputs['Roughness'].default_value = .4
    elif kind == 'shade':                            # lamp shade, lit from inside
        s.col(c)
        s.p.inputs['Emission Color'].default_value = lin('#ffd9a8')
        s.p.inputs['Emission Strength'].default_value = k.get('power', 2.2)
    elif kind == 'art':
        rn = random.Random(k.get('seed', 1))
        pal = [lin(q) for q in k['pal'].split()]
        v = s.pos((k.get('sx', 1.2),) * 3)
        a = s.n('TexNoise', Vector=v, Scale=1.3, Detail=1.5, Distortion=1.2)
        a.inputs['Vector'].links[0].from_node.inputs['Location'].default_value = (rn.uniform(0, 50), rn.uniform(0, 50), 0)
        st = [(i / len(pal) * .5 + .27, q) for i, q in enumerate(pal)]
        x = s.ramp(a.outputs[0], st)
        x.node.color_ramp.interpolation = 'CONSTANT'
        s.col(x)
        s.p.inputs['Roughness'].default_value = .8
    s.m.name = f'{kind}_{len(_m)}'
    _m[key] = s.m
    return s.m


def link(name, bm, m, smooth=35):
    me = bpy.data.meshes.new(name)
    lim = math.radians(smooth)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(9) < lim
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


class G:
    """A group placed at (x, y, z) and turned by a (degrees). Furniture is drawn facing -Y."""
    def __init__(s, x=0, y=0, z=0, a=0, name='o'):
        s.t = M.Translation((x, y, z)) @ M.Rotation(math.radians(a), 4, 'Z')
        s.name = name

    def put(s, bm, m, smooth=35):
        bmesh.ops.transform(bm, matrix=s.t, verts=bm.verts)
        return link(s.name, bm, m, smooth)

    def box(s, x0, x1, y0, y1, z0, z1, m, b=.003, seg=1):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1, matrix=M.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ M.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1)))
        if b:
            b = min(b, .45 * min(x1 - x0, y1 - y0, z1 - z0))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, affect='EDGES', profile=.5)
        return s.put(bm, m, 50 if seg > 1 else 30)

    def mold(s, x0, x1, y0, y1, z0, z1, m, b=.003):
        """Box fixed to a wall behind it (y1), and to the floor when z0 is 0. The hidden sides are left open and keep
        a square edge: a bevel there is a groove that bakes as a dark dashed line."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1, matrix=M.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ M.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1)))
        hid = lambda q: all(abs(v.co.y - y1) < 1e-6 for v in q.verts) or (z0 == 0 and all(abs(v.co.z) < 1e-6 for v in q.verts))
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if hid(f)], context='FACES')
        b = min(b, .45 * min(x1 - x0, y1 - y0, z1 - z0))
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=b, segments=1, affect='EDGES', profile=.5)
        return s.put(bm, m, 30)

    def cbox(s, x, y, z, w, d, h, m, b=.003, seg=1, rot=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1, matrix=M.Diagonal((w, d, h, 1)))
        if b:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, .45 * min(w, d, h)), segments=seg, affect='EDGES', profile=.5)
        q = M.Translation((x, y, z))
        if rot:
            q = q @ M.Rotation(rot[2], 4, 'Z') @ M.Rotation(rot[1], 4, 'Y') @ M.Rotation(rot[0], 4, 'X')
        bmesh.ops.transform(bm, matrix=q, verts=bm.verts)
        return s.put(bm, m, 50 if seg > 1 else 30)

    def soft(s, x, y, z, w, d, h, m, r=.06, puff=.02, rot=None, n=9, seam=False, side=0):
        """Cushion: rounded box, swollen on top and bottom. side > 0 also swells the sides."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
        a, b, c = w / 2, d / 2, h / 2
        r = min(r, a * .98, b * .98, c * .98)
        for v in bm.verts:
            u = [math.copysign(abs(q) ** .8, q) for q in v.co]     # more points near the edges
            p = V((u[0] * a, u[1] * b, u[2] * c))
            i = V((max(-a + r, min(a - r, p.x)), max(-b + r, min(b - r, p.y)), max(-c + r, min(c - r, p.z))))
            q = p - i
            if q.length > 1e-6:
                p = i + q.normalized() * r
            ux, uy, uz = p.x / a, p.y / b, p.z / c
            k = (1 - ux * ux) * (1 - uy * uy)
            p.z += puff * k * uz
            p.x += side * (1 - uy * uy) * (1 - uz * uz) * ux
            p.y += side * (1 - ux * ux) * (1 - uz * uz) * uy
            v.co = p
        q = M.Translation((x, y, z))
        if rot:
            q = q @ M.Rotation(rot[2], 4, 'Z') @ M.Rotation(rot[1], 4, 'Y') @ M.Rotation(rot[0], 4, 'X')
        bmesh.ops.transform(bm, matrix=q, verts=bm.verts)
        return s.put(bm, m, 80)

    def pillow(s, x, y, z, w, m, rot=(0, 0, 0), t=.15, h=None):
        """Throw pillow standing in the XZ plane."""
        h = h or w
        bm = bmesh.new()
        n = 12
        for sg in (1, -1):
            g = [[None] * (n + 1) for _ in range(n + 1)]
            for i in range(n + 1):
                for j in range(n + 1):
                    a, b = i / n * 2 - 1, j / n * 2 - 1
                    k = ((1 - a ** 4) * (1 - b ** 4)) ** .5
                    pin = 1 - .07 * (1 - abs(a * b)) * max(abs(a), abs(b)) ** 6
                    g[i][j] = bm.verts.new((a * w / 2 * pin, sg * t / 2 * k ** .8, b * h / 2 * pin))
            for i in range(n):
                for j in range(n):
                    q = (g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])
                    bm.faces.new(q if sg < 0 else q[::-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005)
        q = M.Translation((x, y, z)) @ M.Rotation(rot[2], 4, 'Z') @ M.Rotation(rot[0], 4, 'X') @ M.Rotation(rot[1], 4, 'Y')
        bmesh.ops.transform(bm, matrix=q, verts=bm.verts)
        return s.put(bm, m, 85)

    def lathe(s, x, y, z, prof, m, seg=24, smooth=40):
        """prof: list of (radius, height)."""
        bm = bmesh.new()
        rings = []
        for r, h in prof:
            rings.append([bm.verts.new((x, y, z + h))] if r < 1e-5 else [bm.verts.new((x + r * math.cos(6.28318 * i / seg), y + r * math.sin(6.28318 * i / seg), z + h)) for i in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                q = []
                for v in (a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]):
                    if v not in q:
                        q.append(v)
                if len(q) > 2:
                    bm.faces.new(q)
        return s.put(bm, m, smooth)

    def cyl(s, x, y, z, r, h, m, seg=20, r2=None):
        return s.lathe(x, y, z, [(0, 0), (r, 0), (r if r2 is None else r2, h), (0, h)], m, seg)

    def pipe(s, pts, r, m, seg=8, taper=1):
        """Round bar through points."""
        bm = bmesh.new()
        pts = [V(p) for p in pts]
        prev, x = None, None
        for i, p in enumerate(pts):
            t = ((pts[min(i + 1, len(pts) - 1)] - p).normalized() + (p - pts[max(i - 1, 0)]).normalized()).normalized()
            x = (t.orthogonal() if x is None else x - t * x.dot(t)).normalized()
            y = t.cross(x)
            q = r * (1 + (taper - 1) * i / (len(pts) - 1))
            ring = [bm.verts.new(p + (x * math.cos(6.28318 * k / seg) + y * math.sin(6.28318 * k / seg)) * q) for k in range(seg)]
            if prev:
                for k in range(seg):
                    bm.faces.new((prev[k], prev[(k + 1) % seg], ring[(k + 1) % seg], ring[k]))
            else:
                bm.faces.new(ring[::-1])
            prev = ring
        bm.faces.new(prev)
        return s.put(bm, m, 50)

    def quad(s, pts, m):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in pts])
        return s.put(bm, m)

    def drape(s, x0, x1, y, z0, z1, m, waves=6, amp=.035):
        bm = bmesh.new()
        n = waves * 8
        rows = []
        for z, k in ((z0, 1.15), ((z0 + z1) / 2, 1), (z1, .8)):
            rows.append([bm.verts.new((x0 + (x1 - x0) * i / n, y + amp * k * math.sin(6.28318 * waves * i / n) + amp * .25 * math.sin(i * 1.7), z)) for i in range(n + 1)])
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        return s.put(bm, m, 180)


# ------------------------------------------------------------------ furniture (facing -Y)
def sofa(x, y, a, w=2.35, c='#c9c1b2', legs='#5b3d25', pillows=(), seats=2):
    g, f = G(x, y, 0, a, 'sofa'), mat('fabric', c)
    d = .98
    g.soft(0, .02, .25, w - .1, d - .08, .22, f, .04, 0)
    g.soft(0, d / 2 - .13, .54, w - .06, .24, .64, f, .08, 0, side=.01)
    for sg in (-1, 1):
        g.soft(sg * (w / 2 - .10), -.01, .42, .21, d - .02, .50, f, .08, .015, side=.008)
    iw = (w - .43) / seats
    for i in range(seats):
        cx = -w / 2 + .215 + iw * (i + .5)
        g.soft(cx, -.09, .435, iw - .008, .76, .19, f, .06, .035, side=.006)
        g.soft(cx, .22, .70, iw - .02, .22, .46, f, .085, .02, rot=(-.20, 0, 0), side=.035)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.lathe(sx * (w / 2 - .12), sy * (d / 2 - .12), 0, [(0, 0), (.016, 0), (.026, .15), (0, .15)], mat('wood', legs, axis='z'), 10)
    for px, sz, col, rz in pillows:
        g.pillow(px, .06, .53 + sz / 2, sz, mat('fabric', col, wrinkle=.006), rot=(-.32, 0, rz))
    return g


def armchair(x, y, a, c='#7d8c7f', wood='#8a5d38'):
    g, f, w = G(x, y, 0, a, 'armchair'), mat('fabric', c), mat('wood', wood, axis='y')
    g.soft(0, -.03, .39, .62, .64, .17, f, .06, .03)
    g.soft(0, .30, .70, .62, .17, .62, f, .07, .01, rot=(-.24, 0, 0), side=.03)
    for s in (-1, 1):
        g.pipe([(s * .37, -.36, 0), (s * .365, -.33, .30), (s * .36, -.31, .585)], .019, w, 8)
        g.pipe([(s * .37, .42, 0), (s * .365, .36, .30), (s * .36, .32, .60)], .019, w, 8)
        g.soft(s * .36, -.01, .605, .065, .74, .032, w, .014, 0, n=4)
        g.box(s * .355 - .014, s * .355 + .014, -.31, .36, .27, .32, w, .006)
    g.box(-.34, .34, -.32, -.29, .27, .32, w, .006)
    g.box(-.34, .34, .33, .36, .27, .32, w, .006)


def stool(x, y, a, c='#c8b79c', leg='#2a2928'):
    g, w = G(x, y, 0, a, 'stool'), mat('metal', leg, rough=.45)
    g.soft(0, 0, .665, .42, .40, .08, mat('leather', c), .035, .012, n=6)
    g.soft(0, .20, .80, .40, .05, .20, mat('leather', c), .022, .0, rot=(-.12, 0, 0), n=6)
    for sx in (-1, 1):
        g.pipe([(sx * .21, -.20, 0), (sx * .165, -.15, .62)], .011, w, 7)
        g.pipe([(sx * .21, .21, 0), (sx * .165, .165, .62), (sx * .165, .205, .74)], .011, w, 7)
        g.pipe([(sx * .195, -.182, .22), (sx * .195, .19, .22)], .008, w, 6)
    for yy in (-.182, .19):
        g.pipe([(-.195, yy, .22), (.195, yy, .22)], .008, w, 6)


def dining_chair(x, y, a, c='#d8cdb8', wood='#6f4a2c'):
    g, w = G(x, y, 0, a, 'chair'), mat('wood', wood, axis='z')
    g.soft(0, -.01, .455, .47, .45, .075, mat('fabric', c), .03, .012, n=6)
    g.box(-.21, .21, -.20, .20, .385, .42, w, .006)
    for s in (-1, 1):
        g.pipe([(s * .20, -.19, 0), (s * .195, -.185, .42)], .017, w, 8, 1.15)
        g.pipe([(s * .205, .23, 0), (s * .2, .20, .42), (s * .195, .245, .70), (s * .185, .285, .90)], .017, w, 8, .85)
    g.soft(0, .262, .76, .37, .045, .25, mat('fabric', c), .02, 0, rot=(-.16, 0, 0), n=6, side=.012)
    g.soft(0, .285, .905, .42, .028, .05, w, .012, 0, rot=(-.16, 0, 0), n=3)


def floor_lamp(x, y, h=1.55, metal='#8d6b3a', power=2.2, light=22):
    g, m = G(x, y, 0, 0, 'lamp'), mat('metal', metal)
    g.lathe(0, 0, 0, [(0, 0), (.14, 0), (.14, .015), (.02, .03), (.011, .05), (.011, h - .18), (0, h - .18)], m, 24)
    g.lathe(0, 0, h - .22, [(.21, 0), (.165, .27)], mat('shade', '#f4e7cf', power=power), 28)
    g.lathe(0, 0, h - .22, [(.207, 0), (.162, .27)][::-1], mat('shade', '#f4e7cf', power=power), 28)
    bulb(x, y, h - .1, light)


def table_lamp(x, y, z, c='#d7cdbd', power=2, light=9, h=.52):
    g = G(x, y, z, 0, 'lamp')
    k = h / .52
    g.lathe(0, 0, 0, [(q * k, w * k) for q, w in [(0, 0), (.055, 0), (.06, .01), (.085, .07), (.095, .13), (.08, .20), (.03, .255), (.012, .27), (.012, .33), (0, .33)]], mat('paint', c, rough=.25), 24)
    for r in (1, -1):
        g.lathe(0, 0, .30 * k, [((.16 + .001 * r) * k, 0), ((.115 + .001 * r) * k, .21 * k)][::r], mat('shade', '#f6ead4', power=power), 26)
    bulb(x, y, z + .38 * k, light)


def bulb(x, y, z, power, color=(1, .80, .58), size=.05):
    l = bpy.data.lights.new('bulb', 'POINT')
    l.energy, l.color, l.shadow_soft_size = power, color, size
    o = bpy.data.objects.new('bulb', l)
    o.location = (x, y, z)
    bpy.context.scene.collection.objects.link(o)


def books(g, x0, x1, y, z, hmax, rnd, d=.17, lean=True):
    pal = ['#e8e0d0', '#c9b79a', '#7b8a86', '#3d4c55', '#b56b4a', '#d9d4c9', '#586b58', '#a88a5b', '#f0ece2', '#2f3437', '#8c4b3a']
    x = x0
    while x < x1 - .02:
        w = min(rnd.uniform(.016, .042), x1 - x)
        h = hmax * rnd.uniform(.68, .96)
        g.box(x, x + w - .0015, y - d * rnd.uniform(.86, 1), y, z, z + h, mat('paint', rnd.choice(pal), rough=.7), .002)
        x += w


def plant(x, y, z=0, h=1.5, pot='#e9e5dc', r=.17, n=26, seed=1, leaf='#3f6b35', size=.34):
    """Fiddle-leaf style plant: stems with big leaves."""
    rnd = random.Random(seed)
    g = G(x, y, z, 0, 'plant')
    g.lathe(0, 0, 0, [(0, 0), (r * .74, 0), (r, r * 1.9), (r * .92, r * 1.9), (r * .88, r * 1.7), (0, r * 1.7)], mat('paint', pot, rough=.45), 26)
    g.lathe(0, 0, r * 1.7, [(r * .88, 0), (0, .012)], mat('paint', '#2e2219', rough=1), 18)
    st = []
    for k in range(3 if h > .8 else 5):
        a = k * 2.1 + rnd.random()
        q = [V((math.cos(a) * t * .16 * h, math.sin(a) * t * .16 * h, r * 1.7 + t * (h - r * 1.7) * (1 - .14 * k))) for t in (0, .35, .7, 1)]
        g.pipe(q, .011 * max(.5, h), mat('wood', '#6a5138', axis='z'), 6, .45)
        st.append(q)
    bm = bmesh.new()
    for i in range(n):
        q = st[i % len(st)]
        t = .25 + .75 * ((i // len(st)) + rnd.random() * .5) / max(1, n / len(st))
        t = min(t, .999) * 3
        p = q[int(t)].lerp(q[int(t) + 1], t % 1)
        a, L = i * 2.4 + rnd.uniform(-.3, .3), size * rnd.uniform(.7, 1.1)
        o = V((math.cos(a), math.sin(a), 0))
        s = V((-o.y, o.x, 0))
        up = rnd.uniform(.5, 1.0) + .35 * (t / 3)
        rows = []
        for j in range(7):
            u = j / 6
            wd = L * .30 * math.sin(math.pi * min(1, .10 + u * .90) ** .8) ** .8 if j < 6 else .002
            c = p + o * L * u * .85 + V((0, 0, L * (up * u - 1.05 * u * u)))
            rows.append([bm.verts.new(c - s * wd + V((0, 0, wd * .3))), bm.verts.new(c), bm.verts.new(c + s * wd + V((0, 0, wd * .3)))])
        for A, B in zip(rows, rows[1:]):
            for e in (0, 1):
                bm.faces.new((A[e], A[e + 1], B[e + 1], B[e]))
    g.put(bm, mat('leafy', leaf), 180)


def vase(x, y, z, c='#efe9dd', h=.26, stems=7, bloom='#f3ede0', seed=2, green='#5d7a4a'):
    rnd = random.Random(seed)
    g = G(x, y, z, 0, 'vase')
    g.lathe(0, 0, 0, [(0, 0), (.045 * h / .26, 0), (.075 * h / .26, h * .35), (.06 * h / .26, h * .7), (.032 * h / .26, h * .9), (.04 * h / .26, h), (.03 * h / .26, h * .9)], mat('paint', c, rough=.3), 22)
    for i in range(stems):
        a, sp = i * 2.4, rnd.uniform(.25, .75) * h
        q = [(0, 0, h * .85), (math.cos(a) * sp * .4, math.sin(a) * sp * .4, h * 1.4), (math.cos(a) * sp, math.sin(a) * sp, h * rnd.uniform(1.7, 2.3))]
        g.pipe(q, .0022, mat('paint', green), 4)
        e = q[-1]
        for k in range(7):
            b = [rnd.gauss(0, .022) for _ in range(3)]
            g.soft(e[0] + b[0], e[1] + b[1], e[2] + b[2], .038, .038, .03, mat('paint', bloom, rough=.9), .014, 0, n=2)
        for t in (.4, .7):
            p = V(q[1]).lerp(V(q[2]), t)
            s = V((-math.sin(a + t), math.cos(a + t), .4)) * .05
            w = V((0, 0, 1)).cross(s).normalized() * .012
            g.quad([p, p + s * .5 + w, p + s, p + s * .5 - w], mat('leafy', green))


def frame(g, x, y, z, w, h, m, art, matte=.06, t=.022):
    """Framed picture on a wall behind it (+Y). x, z: centre."""
    for x0, x1, z0, z1 in ((x - w / 2, x + w / 2, z + h / 2 - t, z + h / 2), (x - w / 2, x + w / 2, z - h / 2, z - h / 2 + t), (x - w / 2, x - w / 2 + t, z - h / 2 + t, z + h / 2 - t), (x + w / 2 - t, x + w / 2, z - h / 2 + t, z + h / 2 - t)):
        g.box(x0, x1, y - .03, y, z0, z1, m, .002)
    g.box(x - w / 2 + t, x + w / 2 - t, y - .016, y, z - h / 2 + t, z + h / 2 - t, mat('paint', '#f4f1ea', rough=.9), 0)
    k = t + matte
    g.quad([(x - w / 2 + k, y - .0175, z - h / 2 + k), (x + w / 2 - k, y - .0175, z - h / 2 + k), (x + w / 2 - k, y - .0175, z + h / 2 - k), (x - w / 2 + k, y - .0175, z + h / 2 - k)], art)


# ------------------------------------------------------------------ joinery
def shaker(g, x0, x1, z0, z1, y, m, pull=None, metal=None, gap=.003, rail=.058):
    """Door or drawer front whose face is at y - .02, looking to -Y. pull: 'l', 'r', 'top', 'bot' or 'bar'."""
    x0, x1, z0, z1 = x0 + gap / 2, x1 - gap / 2, z0 + gap / 2, z1 - gap / 2
    r = min(rail, (z1 - z0) * .3)
    g.box(x0, x1, y - .012, y, z0, z1, m, 0)
    for a in ((x0, x0 + rail, z0, z1), (x1 - rail, x1, z0, z1), (x0 + rail, x1 - rail, z0, z0 + r), (x0 + rail, x1 - rail, z1 - r, z1)):
        g.box(a[0], a[1], y - .021, y - .012, a[2], a[3], m, .0015)
    if not pull:
        return
    f = y - .021
    if pull == 'bar':
        L = min(.22, (x1 - x0) * .5)
        c, z = (x0 + x1) / 2, (z0 + z1) / 2 if z1 - z0 < .22 else z1 - .075
        g.pipe([(c - L / 2, f - .03, z), (c + L / 2, f - .03, z)], .0055, metal, 8)
        for q in (-1, 1):
            g.pipe([(c + q * L * .38, f, z), (c + q * L * .38, f - .03, z)], .0045, metal, 6)
    else:
        x = x0 + .03 if 'l' in pull else x1 - .03
        L = .16 if z1 - z0 < 1.2 else .36
        z = z1 - .06 - L / 2 if 'T' in pull else z0 + .06 + L / 2 if 'B' in pull else (z0 + z1) / 2
        g.pipe([(x, f - .03, z - L / 2), (x, f - .03, z + L / 2)], .0055, metal, 8)
        for q in (-1, 1):
            g.pipe([(x, f, z + q * L * .38), (x, f - .03, z + q * L * .38)], .0045, metal, 6)


def cut(r, h):
    """Rectangle r without rectangle h, as up to four rectangles."""
    if not h:
        return [r]
    x0, y0, x1, y1 = r
    a, b, c, d = max(h[0], x0), max(h[1], y0), min(h[2], x1), min(h[3], y1)
    return [q for q in ((x0, y0, a, y1), (c, y0, x1, y1), (a, y0, c, b), (a, d, c, y1)) if q[2] - q[0] > 1e-4 and q[3] - q[1] > 1e-4]


def carpet(g, *rings):
    """Rug from the border inwards: (x0, x1, y0, y1, colour). Bands lie beside each other, never on top, so nothing flickers."""
    for i, (x0, x1, y0, y1, c) in enumerate(rings):
        n = rings[i + 1] if i + 1 < len(rings) else None
        for a, b, d, e in cut((x0, y0, x1, y1), n and (n[0], n[2], n[1], n[3])):
            g.box(a, d, b, e, 0, .012 + .001 * i, mat('rug', c), 0)


class Room:
    """Rectangular room seen from inside. Walls: n (+Y), s (-Y), e (+X), w (-X)."""
    def __init__(s, x0, x1, y0, y1, h, wall='#ece7dc', trim='#f6f4ee', floor='#b98d5e', ceil='#f7f5f0', faxis='x', walls=None, crown=True, hole=None, well=None):
        """hole, well: (x0, y0, x1, y1) left out of the ceiling or the floor for a stair."""
        s.x0, s.x1, s.y0, s.y1, s.h = x0, x1, y0, y1, h
        s.trim, s.wallc, s.walls = mat('paint', trim, rough=.4), wall, walls or {}
        s.crown = crown
        g = G(name='floor')
        s.floorm = fm = floor if not isinstance(floor, str) else mat('floor', floor, axis=faxis)
        for a, b, c, d in cut((x0, y0, x1, y1), well):
            g.quad([(a, b, 0), (c, b, 0), (c, d, 0), (a, d, 0)], fm)
        g = G(name='ceiling')
        k = .0848 if crown else 0                   # stops behind the crown moulding, so no dark edge bakes in
        for a, b, c, d in cut((x0 + k, y0 + k, x1 - k, y1 - k), hole):
            g.quad([(a, d, h), (c, d, h), (c, b, h), (a, b, h)], mat('paint', ceil, rough=.95))
        if crown:                                   # keeps daylight out of the hollow behind the crown; never exported
            g, m, e, t, b = G(name='blocker'), mat('paint', '#8a857c', rough=1), .002, h + .003, h - .13
            q = [(x0 - e, y0 - e), (x1 + e, y0 - e), (x1 + e, y1 + e), (x0 - e, y1 + e)]
            g.quad([(x, y, t) for x, y in q], m)
            for (ax, ay), (bx, by) in zip(q, q[1:] + q[:1]):
                g.quad([(ax, ay, b), (bx, by, b), (bx, by, t), (ax, ay, t)], m)

    def wall(s, side, holes=(), base=True):
        """holes: (u, z0, w, h, kind). u is measured along +X or +Y in room coordinates (the centre of the hole)."""
        L = {'n': (s.x0, s.x1), 's': (s.x0, s.x1), 'e': (s.y0, s.y1), 'w': (s.y0, s.y1)}[side]
        # local frame: looking at the wall, u to the right, wall plane at y = 0, room on the -Y side
        g = {'n': G(0, s.y1, 0, 0), 's': G(0, s.y0, 0, 180), 'e': G(s.x1, 0, 0, -90), 'w': G(s.x0, 0, 0, 90)}[side]
        g.name = 'wall_' + side
        flip = {'n': 1, 's': -1, 'e': -1, 'w': 1}[side]
        a, b = sorted((L[0] * flip, L[1] * flip))
        hs = sorted((u * flip, z, w, h, k) for u, z, w, h, k in holes)
        m = mat('wall', s.walls.get(side, s.wallc))
        us = sorted({a, b, *[q for h in hs for q in (h[0] - h[2] / 2, h[0] + h[2] / 2)]})
        top, low = s.h - (.0998 if s.crown else 0), .1265 if base else 0
        for u0, u1 in zip(us, us[1:]):
            z = low
            for z0, z1 in sorted((h[1], h[1] + h[3]) for h in hs if h[0] - h[2] / 2 < (u0 + u1) / 2 < h[0] + h[2] / 2) + [(top, top)]:
                if z0 > z:
                    g.quad([(u0, 0, z), (u1, 0, z), (u1, 0, z0), (u0, 0, z0)], m)
                z = z1
        cuts = [(h[0] - h[2] / 2 - .09, h[0] + h[2] / 2 + .09) for h in hs if h[1] < .05]
        if base:
            u = a
            for c0, c1 in cuts + [(b, b)]:
                if c0 > u + .01:
                    g.mold(u, c0, -.015, 0, 0, .13, s.trim, .003)
                    g.mold(u, c0, -.024, -.015, 0, .022, s.trim, .004)
                u = c1
        if s.crown:
            bm = bmesh.new()
            pr = [(0, s.h - .10), (-.012, s.h - .10), (-.02, s.h - .085), (-.07, s.h - .028), (-.085, s.h - .02), (-.085, s.h)]
            r = [[bm.verts.new((u, y, z)) for y, z in pr] for u in (a, b)]
            for i in range(len(pr) - 1):
                bm.faces.new((r[0][i], r[1][i], r[1][i + 1], r[0][i + 1]))
            g.put(bm, s.trim, 20)
        for u, z, w, h, k in hs:
            s.opening(g, u, z, w, h, k)
        return g

    def opening(s, g, u, z, w, h, kind):
        t, T, D = s.trim, .085, .12
        x0, x1, z1 = u - w / 2, u + w / 2, z + h
        for q in ([(x0, 0, z), (x0, D, z), (x0, D, z1), (x0, 0, z1)], [(x1, D, z), (x1, 0, z), (x1, 0, z1), (x1, D, z1)], [(x0, D, z1), (x1, D, z1), (x1, 0, z1), (x0, 0, z1)], [(x0, 0, z), (x1, 0, z), (x1, D, z), (x0, D, z)]):
            g.quad(q, s.floorm if z < .05 and q[0][2] == q[2][2] == z and not kind.startswith('win') else t)
        lo = z - (T if z > .05 else 0)
        g.mold(x0 - T, x0, -.018, 0, z if z > .05 else 0, z1, t, .003)
        g.mold(x1, x1 + T, -.018, 0, z if z > .05 else 0, z1, t, .003)
        g.mold(x0 - T - .012, x1 + T + .012, -.022, 0, z1, z1 + T + .015, t, .003)
        g.mold(x0 - T - .025, x1 + T + .025, -.034, 0, z1 + T + .015, z1 + T + .035, t, .004)
        if z > .05:
            g.box(x0 - T - .02, x1 + T + .02, -.05, .02, z - .025, z, t, .005)
            g.mold(x0 - T, x1 + T, -.016, 0, z - .025 - T, z - .025, t, .003)
        if kind.startswith('win'):
            n = int(kind[3:] or 1)
            uw = w / n
            for i in range(n):
                a, b = x0 + uw * i + (.02 if i else 0), x0 + uw * (i + 1) - (.02 if i < n - 1 else 0)
                if i:
                    g.box(a - .045, a + .005, .03, D, z, z1, t, .003)
                m = (z + z1) / 2
                for p0, p1, y in ((z, m + .02, .055), (m - .02, z1, .085)):
                    f = .042
                    g.box(a, a + f, y, y + .03, p0, p1, t, .003)
                    g.box(b - f, b, y, y + .03, p0, p1, t, .003)
                    g.box(a + f, b - f, y, y + .03, p0, p0 + f, t, .003)
                    g.box(a + f, b - f, y, y + .03, p1 - f, p1, t, .003)
        elif kind == 'patio':
            for a, b, y in ((x0, u + .03, .07), (u - .03, x1, .035)):
                f = .085
                g.box(a, a + f, y, y + .035, z, z1, t, .003)
                g.box(b - f, b, y, y + .035, z, z1, t, .003)
                g.box(a + f, b - f, y, y + .035, z, z + .13, t, .003)
                g.box(a + f, b - f, y, y + .035, z1 - f, z1, t, .003)
            g.pipe([(u + .015, -.0, 1.0), (u + .015, -.0, 1.22)], .008, mat('metal', '#2c2b29', rough=.4), 6)
        elif kind == 'door':
            y = .02
            g.box(x0 + .002, x1 - .002, y, y + .035, z, z1 - .002, t, 0)
            mw = .11
            for a, b in ((z + .20, z + .86), (z + .98, z1 - .12)):
                for p0, p1 in ((x0 + mw, u - .04), (u + .04, x1 - mw)):
                    g.box(p0, p1, y - .001, y + .004, a, b, mat('paint', '#e2dfd7', rough=.4), 0)
                    g.box(p0 + .03, p1 - .03, y - .006, y + .004, a + .03, b - .03, t, .006)
            g.lathe(x1 - .07, y - .055, z + .96, [(0, 0), (.022, .004), (.028, .02), (.022, .036), (0, .04)], mat('metal', '#2c2b29', rough=.35), 14)
        elif kind.startswith('ajar'):                  # a leaf that stands open into this room, hinged at x0 or x1
            e, sg = (x0 + .004, 1) if kind[4] == '0' else (x1 - .004, -1)
            a, b = sorted((e, e + sg * .036))
            ln = w - .012
            q, g = g, G(name='leaf')
            g.t = q.t
            g.box(a, b, -ln, -.004, .012, z1 - .004, t, .002)
            for q in (a, b):
                for z0, zz in ((.20, .86), (.98, z1 - .12)):
                    for p0, p1 in ((-ln + .11, -ln / 2 - .04), (-ln / 2 + .04, -.12)):
                        for c in ((p0, p1, z0, z0 + .025), (p0, p1, zz - .025, zz), (p0, p0 + .025, z0, zz), (p1 - .025, p1, z0, zz)):
                            g.box(q - .006, q + .006, *c, t, .005)
            for d in (-1, 1):
                k = (a if d < 0 else b)
                g.pipe([(k, -ln + .065, 1.0), (k + d * .045, -ln + .065, 1.0)], .010, mat('metal', '#2c2b29', rough=.35), 10)
                g.soft(k + d * .055, -ln + .065, 1.0, .042, .056, .056, mat('metal', '#2c2b29', rough=.35), .02, 0, n=5)
        elif kind == 'dark':                          # opening into a dim hall
            hw, d1 = mat('paint', s.wallc, rough=.9), 1.5
            a, b = x0 - .5, x1 + .5
            g.quad([(a, d1, 0), (b, d1, 0), (b, d1, s.h), (a, d1, s.h)], hw)
            g.quad([(a, D, 0), (a, d1, 0), (a, d1, s.h), (a, D, s.h)], hw)
            g.quad([(b, d1, 0), (b, D, 0), (b, D, s.h), (b, d1, s.h)], hw)
            g.quad([(a, D, 0), (b, D, 0), (b, d1, 0), (a, d1, 0)], mat('floor', '#b48a5e', axis='x'))
            g.quad([(a, d1, s.h), (b, d1, s.h), (b, D, s.h), (a, D, s.h)], hw)
            g.quad([(b, D, 0), (a, D, 0), (a, D, s.h), (b, D, s.h)], hw) if 0 else None
            g.box(a, b, d1 - .015, d1, 0, .13, t, .003)
            frame(g, u - .15, d1 - .002, 1.55, .66, .86, mat('wood', '#a87b4f'), mat('art', pal='#f0e9db #8ea08f #d7a77c #c9b48c #4d675f', seed=21, sx=2.), .07)
            q = g.t @ V((u, .8, 2.4))
            bulb(q.x, q.y, q.z, 30, (1, .87, .72), .15)


def curtains(g, x0, x1, z1, y=-.09, c='#ece6d9', w=.42, metal='#2c2b29', z0=.015):
    m, k = mat('metal', metal, rough=.35), mat('fabric', c, wrinkle=.003)
    g.pipe([(x0 - w * .9, y, z1), (x1 + w * .9, y, z1)], .011, m, 8)
    for x, s in ((x0 - w * .9, -1), (x1 + w * .9, 1)):
        g.lathe(x + s * .01, y, z1 - .02, [(0, 0), (.02, .008), (.024, .02), (.02, .032), (0, .04)], m, 12)
    g.drape(x0 - w * .82, x0 + w * .18, y, z0, z1 - .01, k, 5)
    g.drape(x1 - w * .18, x1 + w * .82, y, z0, z1 - .01, k, 5)


def downlight(x, y, h, power=14):
    g = G(x, y, h, 0, 'can')
    g.lathe(0, 0, -.004, [(.05, .003), (.055, 0), (.075, 0), (.075, .004)], mat('paint', '#fbfaf7'), 20)
    g.lathe(0, 0, -.003, [(0, 0), (.052, 0)], mat('glow', '#fff0dc', power=9), 20)
    l = bpy.data.lights.new('can', 'SPOT')
    l.energy, l.color, l.spot_size, l.spot_blend, l.shadow_soft_size = power, (1, .90, .79), 2.1, .9, .05
    o = bpy.data.objects.new('can', l)
    o.location = (x, y, h - .02)
    bpy.context.scene.collection.objects.link(o)
