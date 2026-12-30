"""blender -b --factory-startup --python build_room.py -- <room> look|bake [size]"""
import os, sys, math, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
import numpy as np
from mathutils import Vector as V
a = sys.argv[sys.argv.index('--') + 1:]
name, mode = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
import furn, rooms, look
sc = bpy.context.scene
info = rooms.ALL[name]()
objs = [o for o in sc.collection.objects if o.type == 'MESH']
EXPO = info.get('exposure', 0)

# light: sun through the windows and a soft sky
s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
s.data.energy, s.data.angle, s.data.color = info.get('sun_power', 7), .018, (1, .90, .76)
s.rotation_euler = V(info['sun']).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(s)
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']
bg.inputs[0].default_value, bg.inputs[1].default_value = (.72, .86, 1, 1), info.get('sky', 2.6)


def backdrop():
    """A curved picture of the street outside, seen through the windows. Lights nothing."""
    m = bpy.data.materials.new('outside')
    m.use_nodes = True
    nt = m.node_tree
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(os.path.join(HERE, 'tex', 'yard.png'))
    e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(t.outputs[0], e.inputs[0])
    e.inputs[1].default_value = 2.6
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    n, r = 48, 14
    lo = [bm.verts.new((r * math.sin(6.28318 * i / n), r * math.cos(6.28318 * i / n), -3.6)) for i in range(n + 1)]
    mid = bm.verts.new((0, 0, -3.6))
    hi = [bm.verts.new((v.co.x, v.co.y, 8.2)) for v in lo]
    for i in range(n):
        f = bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
        k = math.floor((i + .25) / 12 + .5)
        for l, (u, w) in zip(f.loops, ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1))):
            q = u / 12 + .5 - k                              # four pictures round, every second one mirrored
            l[uv].uv = (1 - q if k % 2 else q, w)
        f = bm.faces.new((lo[(i + 1) % len(lo)], lo[i], mid))
        for l, u in zip(f.loops, (.1, .12, .11)):
            l[uv].uv = (u, .03)
    me = bpy.data.meshes.new('outside')
    bm.to_mesh(me)
    me.materials.append(m)
    o = bpy.data.objects.new('outside', me)
    sc.collection.objects.link(o)
    o.visible_diffuse = o.visible_shadow = o.visible_transmission = o.visible_volume_scatter = False
    return o


out = backdrop()
eye, tgt = info['view']
sc.cycles.max_bounces, sc.cycles.diffuse_bounces = 10, 8
sc.cycles.sample_clamp_indirect = 8
if mode == 'look':
    look.gpu()
    cams = [(eye, tgt)] + info.get('extra', [])
    for i, (e, t) in enumerate(cams if 'all' in a else cams[:1]):
        look.camera(e, t, info.get('lens', 21))
        look.render(os.path.join(HERE, 'pics', f'{name}{i or ""}.png'), 1440, 810, 200, EXPO)
    print('RESULT', name, 'tris', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons))
    sys.exit()

# ---------------------------------------------------------------- bake
size = int(a[2]) if len(a) > 2 else 4096
spp = int(a[3]) if len(a) > 3 else 512
bpy.data.objects.remove(out)
hero = tuple(info['hero'])
groups = [('a', [o for o in objs if o.name.split('.')[0] in hero], size), ('b', [o for o in objs if o.name.split('.')[0] not in hero], size)]
look.gpu()
sc.cycles.samples, sc.cycles.use_denoising = spp, False
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = .015
OUT = os.path.join(HERE, 'out', 'rooms')
os.makedirs(OUT, exist_ok=True)
done = []
bpy.ops.object.select_all(action='DESELECT')
for g, obs, px in groups:
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = ob.data.name = name + '_' + g
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    # faces nobody can see: undersides resting on the floor
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.8 and f.calc_center_median().z < .03], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    uv = ob.data.uv_layers.new(name='bake')
    ob.data.uv_layers.active = uv
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0008, area_weight=.2, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.select_set(False)
    done.append((g, ob, px))
files = []
for g, ob, px in done:
    t0 = time.time()
    im = bpy.data.images.new('bake_' + g, px, px, alpha=False, float_buffer=True)
    for sl in ob.material_slots:
        nt = sl.material.node_tree
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = im
        nt.nodes.active = n
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    sc.render.bake.margin = 6
    sc.render.bake.view_from = 'ABOVE_SURFACE'
    bpy.ops.object.bake(type='COMBINED')
    al = bpy.data.images.new('alb_' + g, px, px, alpha=False, float_buffer=True)
    for sl in ob.material_slots:
        sl.material.node_tree.nodes.active.image = al
    sc.cycles.samples = 16
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})      # guides the denoiser, so wood grain and cloth stay sharp
    sc.cycles.samples = spp
    al.filepath_raw, al.file_format = os.path.join(OUT, f'{name}_{g}_alb.exr'), 'OPEN_EXR'
    al.save()
    ob.select_set(False)
    for sl in ob.material_slots:
        nt = sl.material.node_tree
        nt.nodes.remove(nt.nodes.active)
    raw = os.path.join(OUT, f'{name}_{g}.exr')
    im.filepath_raw, im.file_format = raw, 'OPEN_EXR'
    im.save()
    files.append((g, ob, px, raw))
    print('BAKE', name, g, px, round(time.time() - t0), 's', flush=True)
v = bpy.data.objects.new('view', None)
v.location = eye
v.rotation_euler = (V(tgt) - V(eye)).to_track_quat('Y', 'Z').to_euler()
sc.collection.objects.link(v)
for o in list(bpy.data.objects):
    if o.type == 'LIGHT':
        bpy.data.objects.remove(o)
sc['info'] = json.dumps(dict(expo=EXPO, files=[(g, o.name, px, raw) for g, o, px, raw in files]))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend'))
