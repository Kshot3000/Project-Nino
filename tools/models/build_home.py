"""blender -b --factory-startup --python build_home.py -- look <view ...|all> | check | bake <room> [samples]"""
import os, sys, math, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
from mathutils import Matrix as M, Vector as V
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
import home, look, bakelib
sc = bpy.context.scene
info = home.build()
OUT = os.path.join(HERE, 'out', 'home')
os.makedirs(OUT, exist_ok=True)
EXPO = .35
s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
s.data.energy, s.data.angle, s.data.color = 13, .018, (1, .90, .76)
s.rotation_euler = V((.46, .74, -.52)).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(s)
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']
bg.inputs[0].default_value, bg.inputs[1].default_value = (.72, .86, 1, 1), 6.5
sc.cycles.max_bounces, sc.cycles.diffuse_bounces = 12, 10
sc.cycles.sample_clamp_indirect = 8


def outside(strength, lid=False):
    """The picture of the street and gardens round the house."""
    m = bpy.data.materials.new('outside')
    m.use_nodes = True
    nt = m.node_tree
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(os.path.join(HERE, 'tex', 'yard.png'))
    e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(t.outputs[0], e.inputs[0])
    e.inputs[1].default_value = strength
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('bake')
    n, r, z0, z1 = 64, 30, -7.5, 17.5
    lo = [bm.verts.new((-2.5 + r * math.sin(6.283185 * i / n), r * math.cos(6.283185 * i / n), z0)) for i in range(n)]
    mid = bm.verts.new((-2.5, 0, z0))
    hi = [bm.verts.new((v.co.x, v.co.y, z1)) for v in lo]
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        k = math.floor((i + .25) / 16 + .5)
        for l, (u, w) in zip(f.loops, ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1))):
            q = u / 16 + .5 - k
            l[uv].uv = (1 - q if k % 2 else q, w)
        f = bm.faces.new((lo[j], lo[i], mid))
        for l, u in zip(f.loops, (.1, .12, .11)):
            l[uv].uv = (u, .03)
    if lid:                                                        # sky overhead, for views up through a window; left out of the bake, where it would block the sun
        top = bm.verts.new((-2.5, 0, z1 + 14))
        for i in range(n):
            for l in bm.faces.new((hi[i], hi[(i + 1) % n], top)).loops:
                l[uv].uv = (.17, .995)
    me = bpy.data.meshes.new('outside')
    bm.to_mesh(me)
    me.materials.append(m)
    o = bpy.data.objects.new('outside', me)
    sc.collection.objects.link(o)
    o.visible_diffuse = o.visible_shadow = o.visible_transmission = o.visible_volume_scatter = False
    return o


VIEWS = {k: (i['eye'], i['tgt'], i.get('lens', 21)) for k, i in info.items()}
VIEWS.update(
    entry_back=((-.6, 2.9, 1.5), (.1, -3.4, 1.15), 19), entry_living=((.45, -1.95, 1.5), (-4, -1.6, 1.2), 21), living_entry=((-4.6, -1.2, 1.5), (0, -2.1, 1.25), 21),
    dining_entry=((6.4, -.2, 1.5), (1.5, -2.9, 1.2), 19), stair_down=((-.6, -.9, 4.5), (1.5, 1.6, 2.6), 19), hall_front=((-.6, 2.6, 4.54), (0, -3.4, 4.0), 19), hall_bed=((.4, -2.3, 4.54), (-4, -2.0, 4.2), 21), bed_door=((-6.8, -.5, 4.54), (-1.9, -2.6, 4.1), 19), bath_door=((4.9, .6, 4.54), (1.9, -1.9, 4.1), 17))
if a[0] == 'look':
    outside(2.6)
    look.gpu()
    for v in (VIEWS if a[1] == 'all' else a[1:]):
        e, t, ln = VIEWS[v]
        look.camera(e, t, ln)
        look.render(os.path.join(HERE, 'pics', 'home', v + '.png'), 1120, 640, 72, EXPO)
        print('RESULT', v, flush=True)
    sys.exit()
if a[0] == 'check':
    w = home.walk(info)
    json.dump(w, open(os.path.join(OUT, 'walk.json'), 'w'), separators=(',', ':'))
    print('RESULT', json.dumps({k: sum(len(p.vertices) - 2 for o in i['objs'] for p in o.data.polygons) for k, i in info.items()}), len(w['blocks']), 'blocks')
    sys.exit()
if a[0] == 'outside':
    o = outside(1, True)
    nt = o.data.materials[0].node_tree
    t, e = nt.nodes['Image Texture'], nt.nodes.new('ShaderNodeBackground')
    nt.links.new(t.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    t.image.scale(2048, 1024)
    t.image.filepath_raw, t.image.file_format = os.path.join(OUT, 'yard.png'), 'PNG'
    t.image.save()
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'outside.glb'), export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=82, export_animations=False, export_normals=False, export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    print('RESULT outside', os.path.getsize(os.path.join(OUT, 'outside.glb')) // 1024, 'KB')
    sys.exit()
# ---------------------------------------------------------------- bake one room in the light of the whole house
name, spp = a[1], int(a[2]) if len(a) > 2 else 1024
i, t = info[name], home.matrix(name)
hero = tuple(i['hero'])
part = lambda o: 'door' if o.name.split('.')[0] == 'door' else 'a' if o.name.split('.')[0] in hero else 'b'
parts = {g: [o for o in i['objs'] if part(o) == g and len(o.data.polygons)] for g in ('a', 'b', 'door')}
look.gpu()
sc.cycles.samples, sc.cycles.use_denoising = spp, False
sc.cycles.use_adaptive_sampling, sc.cycles.adaptive_threshold = True, .006
files, done = [], []
bpy.ops.object.select_all(action='DESELECT')
for g, px in (('a', 4096), ('b', 2048), ('door', 1024)):
    obs = parts[g]
    if not obs:
        continue
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = ob.data.name = 'door' if g == 'door' else name + '_' + g
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.8 and f.calc_center_median().z < .03], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.uv_layers.active = ob.data.uv_layers.new(name='bake')
    bakelib.GAP = {4096: 12, 2048: 8, 1024: 6}[px]
    bakelib.unwrap(ob, px)
    ob.select_set(False)
    done.append((g, ob, px))
if 'dry' in a:
    sys.exit()
for g, ob, px in done:
    bakelib.GAP = {4096: 12, 2048: 8, 1024: 6}[px]
    files.append((g, ob.name, px, bakelib.bake(name, g, ob, px, spp, OUT)))
keep = [ob for _, ob, _ in done]
for ob in keep:                                                     # world coordinates; the door turns round its hinge
    ob.data.transform(ob.matrix_world)
    ob.matrix_world = M.Identity(4)
    if ob.name == 'door':
        p = t @ V((-.478, -3.545, 0))
        ob.data.transform(M.Translation(-p))
        ob.location = p
for o in list(bpy.data.objects):
    if o not in keep:
        bpy.data.objects.remove(o)
v = bpy.data.objects.new('view', None)
v.location = i['eye']
v.rotation_euler = (i['tgt'] - i['eye']).to_track_quat('Y', 'Z').to_euler()
sc.collection.objects.link(v)
sc['info'] = json.dumps(dict(expo=EXPO, home=True, files=files))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend'))
