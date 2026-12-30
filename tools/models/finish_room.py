"""blender -b out/rooms/<room>.blend --python finish_room.py -- <room>
Denoises and tone maps the baked light, then writes <room>.glb and the half-size <room>_m.glb for phones."""
import os, sys, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, bmesh
OUT = os.path.join(HERE, 'out', 'rooms')
name = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
info = json.loads(sc['info'])


def develop(raw, px, png):
    im = bpy.data.images.load(raw)
    nt = bpy.data.node_groups.new('dev', 'CompositorNodeTree')
    nt.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i, d, o = nt.nodes.new('CompositorNodeImage'), nt.nodes.new('CompositorNodeDenoise'), nt.nodes.new('NodeGroupOutput')
    i.image = im
    nt.links.new(i.outputs[0], d.inputs[0])
    j = nt.nodes.new('CompositorNodeImage')
    j.image = bpy.data.images.load(raw[:-4] + '_alb.exr')
    nt.links.new(j.outputs[0], d.inputs['Albedo'])
    nt.links.new(d.outputs[0], o.inputs[0])
    sc.compositing_node_group = nt
    sc.render.use_compositing = True
    sc.render.resolution_x = sc.render.resolution_y = px
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = info['expo']
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.filepath = png
    bpy.ops.render.render(write_still=True)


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
    for o in meshes + [ob, bpy.data.objects['view']]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=q, export_animations=False, export_normals=False,
                              export_vertex_color='NONE', export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    return os.path.getsize(path) // 1024


res = dict(kb=export(os.path.join(OUT, name + '.glb'), 86))
for o in meshes:
    im = o.data.materials[0].node_tree.nodes['Image Texture'].image
    im.scale(im.size[0] // 2, im.size[1] // 2)
    im.filepath_raw = im.filepath_raw[:-4] + '_m.png'
    im.save()
res['phone_kb'] = export(os.path.join(OUT, name + '_m.glb'), 82)
res['tris'] = sum(len(p.vertices) - 2 for o in meshes + [ob] for p in o.data.polygons)
print('RESULT', name, json.dumps(res))
