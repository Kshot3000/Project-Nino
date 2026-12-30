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
objs = [o for o in sc.collection.objects if o.type == 'MESH' and not o.name.startswith('blocker')]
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
sc.cycles.adaptive_threshold = .006
OUT = os.path.join(HERE, 'out', 'rooms')
os.makedirs(OUT, exist_ok=True)
GAP, SLIVER = 12, .0075          # texels between islands; faces narrower than this (metres) borrow a neighbour's texture


def unwrap(ob, px):
    """Wide faces get islands with a wide gap. Thin bevel strips get none: a strip a texel wide picks up
    whatever lies beside it when seen from afar, so each one uses the edge of the wide face it joins."""
    from mathutils.geometry import intersect_point_line
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    wide, long = [], []
    for f in bm.faces:
        e = max(l.edge.calc_length() for l in f.loops)
        wide.append(f.calc_area() / max(e, 1e-9))
        long.append(e)
    root = {f.index: f.index for f in bm.faces if wide[f.index] >= SLIVER}
    ring = [bm.faces[i] for i in root]
    for step in range(4):
        nxt = []
        for f in sorted(ring, key=lambda f: -wide[root[f.index]]):
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in root and wide[root[f.index]] > 2.5 * wide[g.index] and long[g.index] < 1.15 * long[root[f.index]] and g.material_index == f.material_index:
                        root[g.index] = root[f.index]
                        nxt.append(g)
        ring = nxt
    thin = {i: r for i, r in root.items() if i != r}
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT')
    em = bmesh.from_edit_mesh(me)
    em.faces.ensure_lookup_table()
    for f in em.faces:
        f.select_set(False)
    for f in em.faces:
        if f.index not in thin:
            f.select_set(True)
        else:
            f.hide_set(True)
    bmesh.update_edit_mesh(me)
    n = sum(f.select for f in em.faces)
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0008, area_weight=.2, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=GAP / px, shape_method='CONCAVE')
    bpy.ops.mesh.reveal(select=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = me.uv_layers['bake'].uv
    fill = 0
    for q in me.polygons:
        if q.index not in thin:
            c = [uv[k].vector for k in q.loop_indices]
            fill += abs(sum(c[j - 1].cross(c[j]) for j in range(len(c)))) / 2
    print('BAKE', ob.name, 'texture used', round(fill, 3))
    assert fill > .15, 'packing failed'
    for i, r in thin.items():
        f = bm.faces[r]
        vs = [v.co for v in f.verts]
        us = [uv[k].vector.copy() for k in me.polygons[r].loop_indices]
        for k in me.polygons[i].loop_indices:
            q = me.vertices[me.loops[k].vertex_index].co
            best = None                                            # nearest point on the rim of the wide face
            for j in range(len(vs)):
                a, b = vs[j], vs[(j + 1) % len(vs)]
                c, t = intersect_point_line(q, a, b)
                t = min(1, max(0, t))
                d = (a.lerp(b, t) - q).length_squared
                if best is None or d < best[0]:
                    best = (d, us[j].lerp(us[(j + 1) % len(us)], t))
            uv[k].vector = best[1]
    print('BAKE', ob.name, 'faces', len(bm.faces), 'borrowed', len(thin), 'unwrapped', n, flush=True)
    bm.free()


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
    unwrap(ob, px)
    ob.select_set(False)
    done.append((g, ob, px))
if 'dry' in a:
    sys.exit()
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
    sc.render.bake.margin = 0
    sc.render.bake.view_from = 'ABOVE_SURFACE'
    bpy.ops.object.bake(type='COMBINED')
    al = bpy.data.images.new('alb_' + g, px, px, alpha=False, float_buffer=True)
    for sl in ob.material_slots:
        sl.material.node_tree.nodes.active.image = al
    sc.cycles.samples = 16
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})      # guides the denoiser, so wood grain and cloth stay sharp
    # which texels can be seen at all: red = open space within 3 cm, green = covered by a face
    vis = bpy.data.images.new('vis_' + g, px, px, alpha=False, float_buffer=True)
    m = bpy.data.materials.new('vis')
    m.use_nodes = True
    nt = m.node_tree
    ao, mx, e, t = [nt.nodes.new('ShaderNode' + k) for k in ('AmbientOcclusion', 'CombineColor', 'Emission', 'TexImage')]
    ao.inputs['Distance'].default_value, ao.samples = .03, 16
    mx.inputs[1].default_value = 1
    nt.links.new(ao.outputs['AO'], mx.inputs[0])
    nt.links.new(mx.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    t.image, nt.nodes.active = vis, t
    lit = m.copy()                                                  # lamps always count as seen
    lit.node_tree.links.remove(lit.node_tree.nodes['Emission'].inputs[0].links[0])
    lit.node_tree.nodes['Emission'].inputs[0].default_value = (1, 1, 0, 1)
    lit.node_tree.nodes.active = next(n for n in lit.node_tree.nodes if n.type == 'TEX_IMAGE')
    keep = [sl.material for sl in ob.material_slots]
    for sl in ob.material_slots:
        if not sl.material.name.startswith('glow'):
            sl.material = m
        else:
            sl.material = lit
    bpy.ops.object.bake(type='EMIT')
    for sl, k in zip(ob.material_slots, keep):
        sl.material = k

    def get(i):
        q = np.empty(px * px * 4, 'f')
        i.pixels.foreach_get(q)
        return q.reshape(px, px, 4)[..., :3]
    vv = get(vis)
    cover, seen = vv[..., 1] > .5, vv[..., 0] > .06
    print('BAKE', name, g, 'hidden texels', round(float((cover & ~seen).sum() / cover.sum()), 3))
    np.savez(os.path.join(OUT, f'{name}_{g}_mask.npz'), cover=np.packbits(cover), seen=np.packbits(seen), gap=GAP)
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
