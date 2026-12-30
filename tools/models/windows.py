"""Windows with real depth. blender -b --factory-startup --python windows.py
Origin: bottom middle of the opening on the wall surface, facing +Z in glTF. All of it lies in front of the wall, so no hole is needed.
Materials: trim (tint it), glass, detail (curtains, blinds, dark room), roof (bay only, 'detail')."""
import os, sys, math, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
from mathutils import Vector as V, Matrix as M
import street
from street import S
OUT = os.path.join(HERE, 'out', 'parts')
T, GL, DK = ('trim', '#f4f2ec'), ('glass', '#24323a'), ('detail', '#15181b')


def curtain(g, x0, x1, z0, z1, y, c, waves=5, amp=.010):
    """Hanging cloth with soft folds."""
    bm, n = bmesh.new(), waves * 4
    a = [bm.verts.new((x0 + (x1 - x0) * i / n, y - amp * math.sin(i * math.pi / 2), z)) for z in (z0, z1) for i in range(n + 1)]
    for i in range(n):
        bm.faces.new((a[i], a[i + 1], a[i + n + 2], a[i + n + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bm.faces[0].normal.y > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    g.put(bm, ('detail', c), 80)


def frame(g, x0, x1, z0, z1, y0, y1, t, m=T, b=.004, bottom=None):
    """Four mitred-looking bars: sides run through, y0 is the front."""
    g.box(x0, x0 + t, y0, y1, z0, z1, m, b)
    g.box(x1 - t, x1, y0, y1, z0, z1, m, b)
    g.box(x0 + t, x1 - t, y0 + .0015, y1, z1 - t, z1, m, b)
    g.box(x0 + t, x1 - t, y0 + .0015, y1, z0, z0 + (bottom or t), m, b)


def sash(g, x0, x1, z0, z1, y, cols, rows, bottom=None):
    t = .042
    frame(g, x0, x1, z0, z1, y - .016, y + .016, t, bottom=bottom)
    a, b, c, d = x0 + t, x1 - t, z0 + (bottom or t), z1 - t
    g.quad([(a, y, c), (b, y, c), (b, y, d), (a, y, d)], GL)
    for i in range(1, cols):
        x = a + (b - a) * i / cols
        g.box(x - .008, x + .008, y - .011, y - .001, c, d, T, 0)
    for i in range(1, rows):
        z = c + (d - c) * i / rows
        g.box(a, b, y - .010, y - .001, z - .008, z + .008, T, 0)


def unit(g, w, h, y, inside, cols=2, rows=2):
    """Double-hung window: upper sash in front, lower one behind it, tracks at the sides. y: glass plane of the lower sash."""
    x0, x1, mid = -w / 2, w / 2, h * .5
    frame(g, x0, x1, 0, h, y - .055, y + .02, .022, b=.002)
    sash(g, x0 + .022, x1 - .022, mid - .020, h - .022, y - .028, cols, rows)
    sash(g, x0 + .022, x1 - .022, .022, mid + .022, y, cols, rows, .058)
    g.box(-.03, .03, y - .020, y - .012, mid + .006, mid + .020, ('detail', '#d8d5cc'), .002)
    inside(g, x0 + .03, x1 - .03, .03, h - .03)


def blinds(z):
    def f(g, x0, x1, z0, z1, y=-.012):
        g.quad([(x0, -.002, z0), (x1, -.002, z0), (x1, -.002, z1), (x0, -.002, z1)], DK)
        n = int((z1 - z) / .045)
        for i in range(n):
            q = z + (z1 - z) * i / n
            g.quad([(x0, y - .003, q), (x1, y - .003, q), (x1, y + .005, q + .040), (x0, y + .005, q + .040)], ('detail', '#d9d5ca', .03))
    return f


def drapes(c, part=.27):
    def f(g, x0, x1, z0, z1, y=-.014):
        g.quad([(x0, -.002, z0), (x1, -.002, z0), (x1, -.002, z1), (x0, -.002, z1)], DK)
        w = (x1 - x0) * part
        curtain(g, x0, x0 + w, z0, z1, y, c, 4, .007)
        curtain(g, x1 - w, x1, z0, z1, y, c, 4, .007)
    return f


def casing(g, w, h, head=False):
    """Trim boards around the opening, standing further out than the sashes, with a sloped sill."""
    a, t, d = w / 2, .095, -.115
    g.box(-a - t, -a, d, 0, -.01, h, T, .004)
    g.box(a, a + t, d, 0, -.01, h, T, .004)
    g.box(-a - t, a + t, d - .004, 0, h, h + .115, T, .004)
    if head:
        g.box(-a - t - .02, a + t + .02, d - .030, 0, h + .115, h + .140, T, .006)
        g.box(-a - t - .035, a + t + .035, d - .052, 0, h + .140, h + .165, T, .008)
    g.cbox(0, d / 2 - .018, -.028, w + 2 * t + .05, .115 + .045, .045, T, .006, 1, (.07, 0, 0))
    g.box(-a - t + .01, a + t - .01, d + .02, 0, -.125, -.050, T, .004)


def hung(w, h, inside, **k):
    def f(g):
        casing(g, w, h, k.get('head'))
        unit(g, w, h, -.045, inside, k.get('cols', 2), k.get('rows', 2))
    return f


def pair(w, h, inside):
    def f(g):
        casing(g, 2 * w + .10, h, True)
        g.box(-.05, .05, -.115, 0, 0, h, T, .004)
        for s in (-1, 1):
            unit(S(s * (w / 2 + .05), 0, 0, 0), w, h, -.045, inside)
    return f


def bay(g):
    """2.6 m wide, 0.6 m deep, two angled sides, its own little roof. You look through it to curtains at the sides."""
    W, D, h, z0 = 2.60, .60, 1.55, .0
    fw = 1.42                                             # front width; the sides run back at 45 degrees
    P = [(-W / 2, 0), (-fw / 2, -D), (fw / 2, -D), (W / 2, 0)]

    def slab(k, z, z1, m, k1=None):
        """Bay outline grown by k at the bottom and k1 at the top."""
        bm = bmesh.new()
        o = lambda q: [(-W / 2 - q * 1.2, 0), (-fw / 2 - q * .45, -D - q), (fw / 2 + q * .45, -D - q), (W / 2 + q * 1.2, 0)]
        lo = [bm.verts.new((*p, z)) for p in o(k)]
        hi = [bm.verts.new((*p, z1)) for p in o(k if k1 is None else k1)]
        for i in range(3):
            bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
        bm.faces.new(lo[::-1])
        bm.faces.new(hi)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        g.put(bm, m, 10)
    slab(-.03, -.52, -.09, T)                             # panelled apron
    slab(.02, -.09, -.05, T)
    slab(.05, -.05, .0, T)                                # sill
    slab(-.03, -.60, -.52, T, -.03)
    slab(-.20, -.74, -.60, T, -.03)
    slab(.03, h, h + .16, T)
    slab(.08, h + .16, h + .20, T)
    slab(.12, h + .20, h + .215, ('detail', '#4b4844'))
    slab(.12, h + .215, h + .56, ('detail', '#57534e'), -.40)
    g.quad([(-W / 2, -.002, 0), (W / 2, -.002, 0), (W / 2, -.002, h), (-W / 2, -.002, h)], ('detail', '#2b2724'))
    g.quad([(-W / 2, -.003, .012), (-fw / 2, -D + .06, .012), (fw / 2, -D + .06, .012), (W / 2, -.003, .012)], ('detail', '#8a6a48'))
    n = V((0, 0, 0))
    for (ax, ay), (bx, by), cols in ((P[0], P[1], 1), (P[1], P[2], 3), (P[2], P[3], 1)):
        L = math.hypot(bx - ax, by - ay)
        a = math.degrees(math.atan2(by - ay, bx - ax))
        q = S((ax + bx) / 2, (ay + by) / 2, 0, a)
        t = .07
        q.box(-L / 2, -L / 2 + t, -.03, .05, 0, h, T, .004)
        q.box(L / 2 - t, L / 2, -.03, .05, 0, h, T, .004)
        u = S((ax + bx) / 2, (ay + by) / 2, 0, a)
        w = L - 2 * t
        if cols == 1:
            unit(u, w, h, .035, lambda *_: None, 2, 2)
        else:
            frame(u, -w / 2, w / 2, 0, h, -.02, .055, .022, b=.002)
            sash(u, -w / 2 + .022, w / 2 - .022, .022, h - .022, .02, 4, 4)
        for i in range(cols if cols > 1 else 1):          # apron panels
            pw = (L - .10) / cols
            x = -L / 2 + .05 + pw * i
            frame(u, x + .03, x + pw - .03, -.47, -.14, .012, .05, .035, b=.003)
    for s in (-1, 1):
        curtain(g, s * 1.16 - .13, s * 1.16 + .13, .02, h - .02, -.05, '#e6dfd0', 5, .022)
    g.lathe(.0, -.30, .012, [(.0, 0), (.055, 0), (.075, .12), (.066, .125), (0, .115)], ('detail', '#b9683f'), 14)
    leaf = [((.03 * math.cos(i * 2.4), -.30 + .03 * math.sin(i * 2.4), .13), (math.cos(i * 2.4), math.sin(i * 2.4), 1.2), (math.cos(i * 2.4), math.sin(i * 2.4), .5), .26, (.10, .22, .05)) for i in range(9)]
    for p, d, nn, w, c in leaf:                           # a plant on the seat, plain blades
        p, d = V(p), V(d).normalized()
        sd = d.cross(V((0, 0, 1))).normalized() * .028
        g.quad([tuple(p), tuple(p + d * w * .5 + sd), tuple(p + d * w + V((0, 0, -.03))), tuple(p + d * w * .5 - sd)], ('detail', '#3f6b2c', .2))


ALL = dict(window_hung=hung(.90, 1.45, blinds(.80)), window_hung_drapes=hung(.90, 1.45, drapes('#e4ddcf'), head=True), window_hung_small=hung(.70, 1.05, blinds(.25), cols=2, rows=1),
           window_pair=pair(.86, 1.45, drapes('#d8d3c6', .30)), window_bay=bay)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S.ground = False
    street.ALL = ALL
    show = []
    for n in ALL:
        o = street.make(n)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        path = os.path.join(OUT, n + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_vertex_color='MATERIAL', export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
        print('RESULT', n, json.dumps(dict(tris=sum(len(p.vertices) - 2 for p in o.data.polygons), kb=os.path.getsize(path) // 1024, size=[round(q, 2) for q in o.dimensions], mats=[m.name for m in o.data.materials])))
        show.append(o)
    import look
    x = -4.0
    for o in show:
        w = o.dimensions.x
        o.location = (x + w / 2, 0, 1.0)
        x += w + .45
    look.gpu()
    look.sky(42, 200, .11)
    look.lawn(100)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, .001, 2), rotation=(1.5708, 0, 0))
    bpy.context.object.scale = (40, 4, 1)
    w = bpy.data.materials.new('wall')
    w.use_nodes = True
    w.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = street.lin('#8c9aa3')
    bpy.context.object.data.materials.append(w)
    look.camera((3.6, -7.2, 1.7), (.1, 0, 1.75), 30)
    look.render(os.path.join(HERE, 'pics', 'windows.png'), 1800, 800, 96, -.4)
