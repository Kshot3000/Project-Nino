"""Shared helpers for pictures: graphics card, sky, camera, our trees."""
import os, math
import bpy
from mathutils import Vector as V
HERE = os.path.dirname(os.path.abspath(__file__))
TINT = {'maple': (.075, .16, .03), 'oak': (.05, .11, .022), 'honey_locust': (.13, .22, .035), 'ornamental': (.10, .17, .035), 'spruce': (.045, .10, .05), 'shrub': (.07, .15, .035)}


def gpu():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices_for_type('OPTIX')
    on = 0
    for d in p.devices:                     # only the first card, the second runs the local language model
        d.use = d.type == 'OPTIX' and not on
        on += d.type == 'OPTIX'
    sc.cycles.device = 'GPU'


def sky(elev=42, rot=215, power=.11):
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('sky')
    sc.world.use_nodes = True
    nt = sc.world.node_tree
    s = nt.nodes.new('ShaderNodeTexSky')
    s.sun_elevation, s.sun_rotation = math.radians(elev), math.radians(rot)
    nt.links.new(s.outputs[0], nt.nodes['Background'].inputs[0])
    nt.nodes['Background'].inputs[1].default_value = power


def lawn(size=300):
    bpy.ops.mesh.primitive_plane_add(size=size)
    m = bpy.data.materials.new('lawn')
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 90
    r = nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (.045, .10, .015, 1), (.10, .19, .035, 1)
    nt.links.new(n.outputs[0], r.inputs[0])
    nt.links.new(r.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    bpy.context.object.data.materials.append(m)


def tint(ob, nm):
    for sl in ob.material_slots:
        if sl.material.name.startswith('leaf') and not sl.material.get('t'):
            m = sl.material
            m['t'] = 1
            nt = m.node_tree
            p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            prev = p.inputs['Base Color'].links[0].from_socket
            at = nt.nodes.new('ShaderNodeVertexColor')
            at.layer_name = ob.data.color_attributes[0].name
            for o in (at.outputs[0], None):
                mx = nt.nodes.new('ShaderNodeMix')
                mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
                mx.inputs['Factor'].default_value = 1
                nt.links.new(prev, mx.inputs['A'])
                if o:
                    nt.links.new(o, mx.inputs['B'])
                else:
                    mx.inputs['B'].default_value = (*[c * 1.6 for c in TINT[nm]], 1)
                prev = mx.outputs['Result']
            nt.links.new(prev, p.inputs['Base Color'])


def trees_at(lst):
    src = {}
    for nm, x, y, a, s in lst:
        if nm not in src:
            bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'out', 'trees', nm + '.glb'))
            src[nm] = bpy.data.objects[nm + '_near']
            tint(src[nm], nm)
            src[nm].rotation_mode = 'XYZ'
            bpy.data.objects.remove(bpy.data.objects[nm + '_far'])
            src[nm].location = (0, -900, 0)
        o = src[nm].copy()
        bpy.context.scene.collection.objects.link(o)
        o.location, o.rotation_euler.z, o.scale = (x, y, 0), a * 1.3, (s, s, s)


def camera(eye, target, lens):
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    bpy.context.scene.collection.objects.link(c)
    bpy.context.scene.camera = c
    c.location, c.data.lens, c.data.clip_start = eye, lens, .02
    c.data.clip_end = 2000
    c.rotation_euler = (V(target) - V(eye)).to_track_quat('-Z', 'Y').to_euler()
    return c


def render(path, w, h, samples=96, exposure=0):
    sc = bpy.context.scene
    gpu()
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.cycles.transparent_max_bounces = 32
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = exposure
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
