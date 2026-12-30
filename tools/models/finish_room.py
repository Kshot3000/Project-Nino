"""blender -b out/rooms/<room>.blend --python finish_room.py -- <room>
Denoises and tone maps the baked light, then writes <room>.glb and the half-size <room>_m.glb for phones."""
import os, sys, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
import numpy as np
import fill
from mathutils.bvhtree import BVHTree
from io_scene_gltf2.io.exp import meshopt
meshopt.EXP_FILTER_BITS = 17                 # the exporter keeps 12 bits: 2 to 4 mm at the size of a room, enough to open cracks
OUT = os.path.join(HERE, 'out', 'rooms')
name = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
info = json.loads(sc['info'])
HOME = info.get('home')                     # part of the connected house: the view outside is a file of its own
OUT = os.path.join(HERE, 'out', 'home') if HOME else OUT


def pass_(image, albedo, px, path, exr):
    """Runs a picture through the compositor: denoised to EXR, or tone mapped to PNG."""
    nt = bpy.data.node_groups.new('dev', 'CompositorNodeTree')
    nt.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i, o = nt.nodes.new('CompositorNodeImage'), nt.nodes.new('NodeGroupOutput')
    i.image = image
    if albedo:
        d, j = nt.nodes.new('CompositorNodeDenoise'), nt.nodes.new('CompositorNodeImage')
        j.image = albedo
        nt.links.new(i.outputs[0], d.inputs[0])
        nt.links.new(j.outputs[0], d.inputs['Albedo'])
        nt.links.new(d.outputs[0], o.inputs[0])
    else:
        nt.links.new(i.outputs[0], o.inputs[0])
    sc.compositing_node_group = nt
    sc.render.use_compositing = True
    sc.render.resolution_x = sc.render.resolution_y = px
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = info['expo']
    f = sc.render.image_settings
    f.file_format = 'OPEN_EXR' if exr else 'PNG'
    f.color_mode = 'RGB'
    if exr:
        f.color_depth = '32'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def read(path, px):
    im = bpy.data.images.load(path)
    q = np.empty(px * px * 4, 'f')
    im.pixels.foreach_get(q)
    bpy.data.images.remove(im)
    return q.reshape(px, px, 4)[..., :3].copy()


def store(q, path):
    px = len(q)
    im = bpy.data.images.new('q', px, px, alpha=False, float_buffer=True)
    im.pixels.foreach_set(np.dstack([q, np.ones((px, px), 'f')]).ravel())
    im.filepath_raw, im.file_format = path, 'OPEN_EXR'
    im.save()
    bpy.data.images.remove(im)
    return bpy.data.images.load(path)


def develop(raw, px, png):
    r = raw[:-4]
    k = np.load(r + '_mask.npz')
    cover, seen = (np.unpackbits(k[n]).astype(bool).reshape(px, px) for n in ('cover', 'seen'))
    # black gaps would darken the edge of every piece in the denoiser, so they get a soft fill first
    im, al = (store(fill.rest(read(p, px), cover), r + e) for p, e in ((raw, '_in.exr'), (r + '_alb.exr', '_inalb.exr')))
    pass_(im, al, px, r + '_dn.exr', True)
    q = fill.clean(read(r + '_dn.exr', px), cover, seen, int(k['gap']), albedo=read(r + '_inalb.exr', px))
    if r.endswith('_door'):                          # its outer face stands in full daylight: bring that down to what the hall is exposed for
        w = np.array([.2126, .7152, .0722], 'f')
        e = (q @ w) / np.maximum(read(r + '_inalb.exr', px) @ w, .01)
        q *= np.where(e > 1.2, (np.maximum(e, 1.2) / 1.2) ** -.75, 1)[..., None]
    pass_(store(q, r + '_clean.exr'), None, px, png, False)


sc.render.engine = 'CYCLES'
sc.cycles.samples = 1
if sc.camera is None:
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(c)
    sc.camera = c
meshes = [bpy.data.objects[n] for _, n, _, _ in info['files']]
for o in meshes:
    o.hide_render = True
pngs = []
for g, n, px, raw in info['files']:
    png = raw[:-4] + '.png'
    develop(raw, px, png)
    pngs.append(png)


def unlit(nm, path):
    m = bpy.data.materials.new(nm)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o, e, t = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeBackground'), nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path, check_existing=True)
    nt.links.new(t.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], o.inputs[0])
    m.use_backface_culling = False
    return m


def lift(me):
    """Pictures lie 1.5 mm in front of their mount, too close for a depth buffer. Moves such single faces 3 mm forward."""
    bm = bmesh.new()
    bm.from_mesh(me)
    tree, n = BVHTree.FromBMesh(bm), 0
    for f in bm.faces:
        if len(f.verts) == 4 and f.calc_area() > .02 and abs(f.normal.z) < .1 and all(len(v.link_faces) == 1 for v in f.verts):
            if tree.ray_cast(f.calc_center_median() - f.normal * .0004, -f.normal, .0022)[0]:
                for v in f.verts:
                    v.co += f.normal * .003
                n += 1
    bm.to_mesh(me)
    bm.free()
    return n


def underside(me):
    """The skirting board above the stairwell is seen from below: gives it the underside it was built without."""
    bm = bmesh.new()
    bm.from_mesh(me)
    uv, n = bm.loops.layers.uv['bake'], 0
    for f in list(bm.faces):
        c = [v.co for v in f.verts]
        y, z = [q.y for q in c], [q.z for q in c]
        if f.normal.x < -.9 and 1.92 < c[0].x < 1.93 and max(y) - min(y) > 3 and abs(min(z) - 3.04) < .001 and max(z) < 3.1:
            lo = sorted((l for l in f.loops if l.vert.co.z < 3.041), key=lambda l: l.vert.co.y)
            a, b = lo[0], lo[-1]
            p = [(a.vert.co.x, a.vert.co.y, 3.0385), (b.vert.co.x, b.vert.co.y, 3.0385), (1.951, b.vert.co.y, 3.0385), (1.951, a.vert.co.y, 3.0385)]
            for l, q in zip(bm.faces.new([bm.verts.new(v) for v in p]).loops, (a, b, b, a)):
                l[uv].uv = q[uv].uv
            n += 1
    bm.to_mesh(me)
    bm.free()
    return n


def backing(me):
    """Rounding of the saved positions leaves hairline cracks beside the linings of doors and windows. A slightly wider
    copy 1.5 mm behind each lining closes them."""
    bm = bmesh.new()
    bm.from_mesh(me)
    uv, n = bm.loops.layers.uv['bake'], 0
    for f in list(bm.faces):
        if len(f.verts) != 4 or any(len(v.link_faces) > 1 for v in f.verts):
            continue
        c = [v.co.copy() for v in f.verts]
        for i in (0, 1):                                   # the short side runs through the wall, 12 cm deep
            d = c[i + 1] - c[i]
            if abs(d.length - .12) < .0005 and abs(d.z) < .001 and (c[(i + 2) % 4] - c[i + 1]).length > .5:
                d = d.normalized() * .008
                m = f.calc_center_median()
                q = bm.faces.new([bm.verts.new(v + (d if (v - m).dot(d) > 0 else -d) - f.normal * .0015) for v in c])
                for l, k in zip(q.loops, f.loops):
                    l[uv].uv = k[uv].uv
                n += 1
                break
    bm.to_mesh(me)
    bm.free()
    return n


if name == 'upstairs_hall':
    print('RESULT underside', [underside(o.data) for o in meshes])
print('RESULT lifted', [lift(o.data) for o in meshes])
print('RESULT backing', [backing(o.data) for o in meshes])
for o, png in zip(meshes, pngs):
    me = o.data
    o.hide_render = False
    me.materials.clear()
    me.materials.append(unlit(o.name, png))
    for q in [l.name for l in me.uv_layers if l.name != 'bake']:
        me.uv_layers.remove(me.uv_layers[q])
    for q in [c.name for c in me.color_attributes]:
        me.color_attributes.remove(me.color_attributes[q])
    me.polygons.foreach_set('material_index', [0] * len(me.polygons))
ob = None
if not HOME:
    # the street outside
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('bake')
    n, r = 48, 14
    lo = [bm.verts.new((r * math.sin(6.283185 * i / n), r * math.cos(6.283185 * i / n), -3.6)) for i in range(n)]
    mid = bm.verts.new((0, 0, -3.6))
    hi = [bm.verts.new((v.co.x, v.co.y, 8.2)) for v in lo]
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        k = math.floor((i + .25) / 12 + .5)
        for l, (u, w) in zip(f.loops, ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1))):
            q = u / 12 + .5 - k                              # four pictures round, every second one mirrored
            l[uv].uv = (1 - q if k % 2 else q, w)
        f = bm.faces.new((lo[(i + 1) % len(lo)], lo[i], mid))
        for l, u in zip(f.loops, (.1, .12, .11)):
            l[uv].uv = (u, .03)
    me = bpy.data.meshes.new('outside')
    bm.to_mesh(me)
    yard = bpy.data.images.load(os.path.join(HERE, 'tex', 'yard.png'))
    yard.scale(1024, 512)
    yard.filepath_raw = os.path.join(OUT, 'yard_small.png')
    yard.file_format = 'PNG'
    yard.save()
    me.materials.append(unlit('outside', yard.filepath_raw))
    ob = bpy.data.objects.new('outside', me)
    sc.collection.objects.link(ob)


def export(path, q):
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes + [q for q in (ob, bpy.data.objects['view']) if q]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=q, export_animations=False, export_normals=False,
                              export_vertex_color='NONE', export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    return os.path.getsize(path) // 1024


res = dict(kb=export(os.path.join(OUT, name + '.glb'), 88 if HOME else 86))
for o in meshes:
    im = o.data.materials[0].node_tree.nodes['Image Texture'].image
    im.scale(im.size[0] // 2, im.size[1] // 2)
    im.filepath_raw = im.filepath_raw[:-4] + '_m.png'
    im.save()
res['phone_kb'] = export(os.path.join(OUT, name + '_m.glb'), 82)
res['tris'] = sum(len(p.vertices) - 2 for o in meshes + ([ob] if ob else []) for p in o.data.polygons)
for e in ('_in', '_inalb', '_dn', '_clean'):                         # large working files
    for _, _, _, raw in info['files']:
        if os.path.exists(raw[:-4] + e + '.exr'):
            os.remove(raw[:-4] + e + '.exr')
print('RESULT', name, json.dumps(res))
