"""Draws the view outside the windows from our own houses and trees: tex/yard.png"""
import os, sys, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
from mathutils import Vector as V, Matrix as M
import arch, houses, look
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for i, (n, x, y, a) in enumerate((('cape_cod', -17, 44, 6), ('colonial', 13, 47, -5))):
    b = arch.Build(n)
    houses.ALL[n](b)
    o = b.mesh()
    o.location, o.rotation_euler = (x, y, 0), (0, 0, math.radians(a))
look.trees_at([('maple', -5, 24, 0, .95), ('oak', 24, 30, 1, 1), ('oak', -30, 33, 2, 1), ('honey_locust', 4.5, 36, 3, .9), ('ornamental', 9, 20, 1, .95), ('spruce', -13.5, 27, 0, .8), ('maple', 36, 40, 2, 1), ('maple', -44, 44, 2, 1), ('oak', -1, 66, 1, 1.2), ('oak', -26, 64, 1, 1.2), ('oak', 30, 66, 4, 1.2), ('maple', 48, 60, 1, 1.3), ('oak', -52, 62, 0, 1.2), ('maple', 14, 68, 5, 1.3), ('maple', -14, 68, 6, 1.3)] + [('shrub', -9 + 1.7 * i, 17.5 + .4 * (i % 2), i, 1.1) for i in range(4)] + [('shrub', 13 + 1.7 * i, 18.5, i, 1.1) for i in range(4)])
look.lawn(400)
look.sky(48, 160, .13)
look.camera((0, 0, 1.6), (0, 30, 3.3), 20)
look.render(os.path.join(HERE, 'tex', 'yard.png'), 2048, 900, 160)
