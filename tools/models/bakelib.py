"""Unwraps and bakes one joined mesh: light, base colour and a mask of what can be seen."""
import os, time
import bpy, bmesh
import numpy as np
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
    assert fill > .12, 'packing failed'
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


def bake(name, g, ob, px, spp, OUT):
    sc = bpy.context.scene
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
    print('BAKE', name, g, px, round(time.time() - t0), 's', flush=True)
    return raw
