"""Front doors, garage doors, porch columns and a lantern as separate parts.
Origin: bottom middle, on the wall surface, facing +Z in glTF. Everything lies in front of the wall, so no hole is needed.
blender -b --factory-startup --python parts.py"""
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy, arch
OUT = os.path.join(HERE, 'out', 'parts')
os.makedirs(OUT, exist_ok=True)
D = .075


def opening(b, w, h, fn, t=.13, **o):
    wl = arch.Wall(b, (-w / 2 - .5, -D), (w / 2 + .5, -D), 0)
    u0, u1 = .5, .5 + w
    for a, c, z0, z1 in ((u0 - t, u0, 0, h), (u1, u1 + t, 0, h), (u0 - t - .02, u1 + t + .02, h, h + .13)):
        wl.box(a, c, z0, z1, -D, 0, 'trim')
    fn(wl, u0, u1, 0, h, 'siding', **o)


def lantern(b):
    b.lantern(arch.Wall(b, (-.5, 0), (.5, 0), 0), .5, .15)


P = {
    'door_simple': lambda b: opening(b, .95, 2.08, b.door),
    'door_glazed': lambda b: opening(b, .95, 2.08, b.door, glazed=True),
    'door_sidelight': lambda b: opening(b, 1.58, 2.08, b.door, side=.33),
    'door_grand': lambda b: opening(b, 1.75, 2.42, b.door, side=.38, transom=.32, surround=True),
    'garage_single': lambda b: opening(b, 2.60, 2.15, b.garage),
    'garage_double': lambda b: opening(b, 4.88, 2.15, b.garage),
    'column_round': lambda b: b.column(0, 0, 0, 2.6, .12),
    'column_square': lambda b: b.column(0, 0, 0, 2.6, .10, True),
    'lantern': lantern,
}
sc = None
for low in (False,):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arch.LOW = low
    for n, f in P.items():
        b = arch.Build(n)
        f(b)
        o = b.mesh()
        for ob in bpy.data.objects:
            ob.select_set(ob is o)
        path = os.path.join(OUT, n + '.glb')
        for l in list(o.data.uv_layers):
            pass
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_image_format='WEBP', export_image_quality=78, export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
        print('RESULT', n, json.dumps(dict(tris=sum(len(p.vertices) - 2 for p in o.data.polygons), kb=os.path.getsize(path) // 1024, size=[round(q, 2) for q in o.dimensions], mats=[m.name for m in o.data.materials])))
    import look
    x = -5.2
    for n in P:
        o = bpy.data.objects[n]
        o.location.x = x + o.dimensions.x / 2
        x += o.dimensions.x + .35
    bpy.data.objects['lantern'].location.z = 1.2
    look.lawn(100)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(3, .004, 2), rotation=(1.5708, 0, 0))
    bpy.context.object.scale = (40, 4, 1)
    look.sky(42, 215, .11)
    look.camera((x / 2 - 2.6, -17, 1.6), (x / 2 - 2.6, 0, 1.35), 32)
    look.render(os.path.join(HERE, 'pics', 'parts.png'), 1900, 420, 96)
