"""Rooms. Each returns dict(view=(eye, target), sun=(direction the light travels), hero=[name prefixes that get the bigger texture])."""
import math, random
from mathutils import Vector as V
from furn import *


def base_run(g, x0, x1, y1, m, metal, plan, d=.60, h=.88, toe=True):
    """Base cabinets along +X, back at y1. plan: list of (width, kind)."""
    y = y1 - d
    x = x0
    for w, k in plan:
        a, b = x, x + w
        x = b
        if k == 'gap':
            continue
        g.box(a, b, y, y1, .10, h, m, 0)
        g.box(a, b, y + .07, y1, 0, .10, mat('paint', '#1f1e1d'), 0)
        if k == 'draw':
            for z0, z1 in ((.10, .36), (.36, .62), (.62, h)):
                shaker(g, a, b, z0, z1, y, m, 'bar', metal)
        elif k == 'door2':
            c = (a + b) / 2
            shaker(g, a, c, .10, .70, y, m, 'rT', metal)
            shaker(g, c, b, .10, .70, y, m, 'lT', metal)
            shaker(g, a, b, .70, h, y, m, 'bar', metal)
        elif k == 'sink':
            c = (a + b) / 2
            shaker(g, a, c, .10, .64, y, m, 'rT', metal)
            shaker(g, c, b, .10, .64, y, m, 'lT', metal)
        elif k in ('doorl', 'doorr'):
            shaker(g, a, b, .10, .70, y, m, ('r' if k == 'doorl' else 'l') + 'T', metal)
            shaker(g, a, b, .70, h, y, m, 'bar', metal)
        elif k == 'dish':
            shaker(g, a, b, .10, h, y, m, None, metal)
            g.pipe([(a + .08, y - .05, h - .07), (b - .08, y - .05, h - .07)], .008, metal, 8)


def upper(g, x0, x1, y1, m, metal, n, z0=1.42, z1=2.42, d=.33):
    g.box(x0, x1, y1 - d, y1, z0, z1, m, 0)
    w = (x1 - x0) / n
    for i in range(n):
        shaker(g, x0 + w * i, x0 + w * (i + 1), z0, z1, y1 - d, m, 'lB' if i % 2 else 'rB', metal)


def range_oven(g, x, y1, w=.76):
    st, dk = mat('steel', '#c9cccd'), mat('paint', '#0c0c0d', rough=.12)
    y = y1 - .64
    g.box(x - w / 2 + .003, x + w / 2 - .003, y, y1, .04, .90, st, .004)
    g.box(x - w / 2 + .01, x + w / 2 - .01, y - .02, y, .20, .72, st, .006)
    g.box(x - w / 2 + .09, x + w / 2 - .09, y - .024, y - .019, .29, .60, dk, .004)
    g.pipe([(x - w / 2 + .07, y - .065, .68), (x + w / 2 - .07, y - .065, .68)], .011, st, 10)
    for s in (-1, 1):
        g.pipe([(x + s * (w / 2 - .09), y - .02, .68), (x + s * (w / 2 - .09), y - .065, .68)], .007, st, 6)
    g.box(x - w / 2 + .003, x + w / 2 - .003, y - .03, y + .02, .755, .895, st, .008)
    for i in range(5):
        k = G(name='knob')
        k.t = g.t
        cx = x + (i - 2) * .135
        k.pipe([(cx, y - .03, .82), (cx, y - .062, .82)], .021, mat('metal', '#d6d8d8'), 14)
    g.box(x - w / 2 + .01, x + w / 2 - .01, y + .02, y1 - .03, .90, .912, dk, .002)
    for sx in (-1, 0, 1):
        for yy in (y + .10, y + .30, y + .50):
            g.box(x + sx * .245 - .115, x + sx * .245 + .115, yy - .006, yy + .006, .915, .938, dk, .002)
        for xx in (-.10, .10):
            g.box(x + sx * .245 + xx - .006, x + sx * .245 + xx + .006, y + .06, y + .55, .915, .938, dk, .002)


def faucet(g, x, y, z, m):
    g.lathe(x, y, z, [(0, 0), (.026, 0), (.026, .008), (.013, .02), (.013, .10), (0, .10)], m, 14)
    pts = [(x, y, z + .05), (x, y, z + .28)] + [(x, y - .085 + .085 * math.cos(a), z + .28 + .085 * math.sin(a)) for a in [math.pi * i / 8 for i in range(1, 9)]] + [(x, y - .17, z + .20)]
    g.pipe(pts, .011, m, 10)
    g.pipe([(x + .012, y, z + .07), (x + .07, y - .01, z + .10)], .006, m, 8)


def pendant(x, y, h, z, c='#e9e2d3', metal='#a07a42', r=.17):
    g, m = G(x, y, 0, 0, 'pendant'), mat('metal', metal)
    g.lathe(0, 0, h - .025, [(0, 0), (.055, .005), (.06, .025)], m, 18)
    g.pipe([(0, 0, h - .02), (0, 0, z + .24)], .004, m, 6)
    pr = [(r, 0), (r * .98, .03), (r * .80, .10), (r * .45, .155), (.03, .175), (.022, .24), (0, .24)]
    g.lathe(0, 0, z, pr, mat('paint', c, rough=.35), 30)
    g.lathe(0, 0, z, [(q * .97, w - .003) for q, w in pr[:5]][::-1], mat('shade', '#fff3df', power=1.2), 30)
    g.lathe(0, 0, z + .04, [(0, 0), (.03, .012), (.035, .04), (.02, .08)], mat('glow', '#ffe2b8', power=14), 12)
    bulb(x, y, z + .02, 16, size=.04)


HOME = False            # True: the rooms join up as one house, with real openings instead of painted halls


def living_kitchen():
    x0, x1, y0, y1, h = -5.0, 5.2, -3.3, 3.3, 2.74
    r = Room(x0, x1, y0, y1, h, wall='#eeebe3', floor='#b89468')
    brass, blk = mat('metal', '#a88148', rough=.3), mat('metal', '#262523', rough=.4)
    wn = r.wall('n', [(-2.45, 0, 2.5, 2.2, 'patio'), (2.45, 1.10, 1.5, 1.15, 'win2')], base=False)
    ws = r.wall('s', [(-1.9, .55, 2.4, 1.75, 'win3'), (2.6, .55, 1.6, 1.75, 'win2') if HOME else (2.6, 0, 1.0, 2.1, 'door')])
    r.wall('e', [(-1.7, 0, 1.3, 2.15, 'open' if HOME else 'dark')])
    ww = r.wall('w', base=False)
    curtains(wn, -3.70, -1.20, 2.50)
    curtains(ws, .70, 3.10, 2.50, w=.36)
    wn.mold(-1.1, .95, -.015, 0, 0, .13, r.trim, .003)
    # ---------------- kitchen
    cab, isl, st = mat('paint', '#ece8de', rough=.38), mat('paint', '#31473f', rough=.4), mat('stone', '#f3f1ec')
    g = G(name='cab')
    kx = 1.0
    base_run(g, kx, x1, y1, cab, brass, [(.55, 'draw'), (.50, 'doorl'), (.86, 'sink'), (.60, 'dish'), (.13, 'gap'), (.76, 'gap'), (.80, 'door2')])
    g.box(3.51, 3.64, y1 - .6, y1, 0, .88, cab, 0)
    g = G(name='counter')
    sx, sw = 2.48, .74
    for a, b, c, d in ((kx - .02, sx - sw / 2, y1 - .635, y1), (sx + sw / 2, 3.64, y1 - .635, y1), (sx - sw / 2, sx + sw / 2, y1 - .16, y1), (4.40, x1, y1 - .635, y1)):
        g.box(a, b, c, d, .88, .92, st, .003)
    # apron sink
    wh = mat('paint', '#f7f6f2', rough=.15)
    g.box(sx - sw / 2, sx + sw / 2, y1 - .65, y1 - .61, .64, .915, wh, .012, 3)
    g.box(sx - sw / 2, sx - sw / 2 + .03, y1 - .62, y1 - .16, .66, .912, wh, .008, 2)
    g.box(sx + sw / 2 - .03, sx + sw / 2, y1 - .62, y1 - .16, .66, .912, wh, .008, 2)
    g.box(sx - sw / 2, sx + sw / 2, y1 - .19, y1 - .158, .66, .912, wh, .008, 2)
    g.box(sx - sw / 2, sx + sw / 2, y1 - .62, y1 - .16, .66, .69, wh, 0)
    faucet(g, sx, y1 - .09, .92, brass)
    range_oven(G(name='range'), 4.02, y1)
    # backsplash: tile to the ceiling between the cabinets
    g = G(name='tile')
    tl = mat('tile', '#f4f1ea')
    for a, b, c, d in ((kx, 1.60, .92, h - .1), (1.60, 3.30, .92, .985), (3.30, x1, .92, h - .1)):
        g.quad([(a, y1 - .008, c), (b, y1 - .008, c), (b, y1 - .008, d), (a, y1 - .008, d)], tl)
    # plaster hood
    g = G(name='hood')
    ho = mat('paint', '#ece7dc', rough=.8)
    bm = bmesh.new()
    pr = [(.45, .50, 1.72), (.45, .50, 1.90), (.36, .40, 2.10), (.27, .32, 2.38), (.25, .30, h)]
    rr = [[bm.verts.new((4.02 + a * s, y1 - (d if f else 0), z)) for s, f in ((-1, 1), (1, 1), (1, 0), (-1, 0))] for a, d, z in pr]
    for a, b in zip(rr, rr[1:]):
        for i in (0, 1, 3):
            bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    bm.faces.new(rr[0][::-1])
    g.put(bm, ho, 20)
    g.box(4.02 - .47, 4.02 + .47, y1 - .52, y1, 1.70, 1.76, mat('wood', '#a87b4f'), .004)
    # open shelves left of the window, cabinet right of the hood
    rnd = random.Random(9)
    sh = G(name='shelf')
    oak = mat('wood', '#a87b4f')
    for z in (1.42, 1.80):
        sh.box(kx + .02, 1.52, y1 - .27, y1, z, z + .035, oak, .003)
        for q in (kx + .10, 1.44):
            sh.box(q - .008, q + .008, y1 - .22, y1 - .005, z - .10, z, brass, .002)
    for i in range(3):
        sh.lathe(kx + .13 + i * .10, y1 - .14, 1.455, [(0, 0), (.028, 0), (.036, .09), (.033, .09), (.026, .01), (0, .01)], mat('paint', ['#e9e2d3', '#7f8f84', '#e9e2d3'][i], rough=.3), 16)
    for i in range(6):
        sh.lathe(1.43, y1 - .14, 1.455 + i * .012, [(0, 0), (.05, 0), (.09, .018), (.088, .02), (0, .008)], wh, 20)
    sh.lathe(kx + .14, y1 - .14, 1.835, [(0, 0), (.05, 0), (.07, .08), (.05, .16), (.03, .18), (.035, .2)], mat('paint', '#b86f4c', rough=.5), 18)
    sh.box(kx + .27, kx + .30, y1 - .2, y1 - .05, 1.835, 2.03, mat('paint', '#e8e0d0'), .002)
    sh.box(kx + .305, kx + .335, y1 - .2, y1 - .05, 1.835, 2.01, mat('paint', '#3d4c55'), .002)
    plant(1.42, y1 - .14, 1.835, .22, r=.045, n=16, seed=5, size=.11, leaf='#5c8a4a')
    upper(G(name='cab'), 4.52, x1, y1, cab, brass, 1)
    # counter things
    g = G(name='things')
    g.cbox(1.18, y1 - .10, 1.10, .26, .022, .36, oak, .01, 2, rot=(-.16, 0, 0))
    g.cbox(1.33, y1 - .13, 1.06, .20, .02, .28, mat('wood', '#7b5232'), .01, 2, rot=(-.2, 0, 0))
    g.lathe(1.78, y1 - .2, .92, [(0, 0), (.05, 0), (.055, .13), (.05, .14), (0, .14)], mat('paint', '#e9e2d3', rough=.4), 18)
    for i in range(6):
        a = i * 1.05
        g.pipe([(1.78 + .02 * math.cos(a), y1 - .2 + .02 * math.sin(a), 1.03), (1.78 + .05 * math.cos(a), y1 - .2 + .05 * math.sin(a), 1.20 + .02 * (i % 3))], .006, oak, 6)
    g.lathe(4.62, y1 - .2, .92, [(0, 0), (.035, 0), (.035, .16), (.012, .20), (.012, .25), (0, .25)], mat('paint', '#3c4a2c', rough=.1), 14)
    g.lathe(4.75, y1 - .24, .92, [(0, 0), (.028, 0), (.028, .11), (.02, .12), (0, .13)], oak, 14)
    # right wall: panelled fridge between tall cabinets. Local x runs along -Y.
    e = G(x1, 0, 0, -90, 'tall')
    e.box(-2.64, -.55, -.64, 0, .10, 2.42, cab, 0)
    e.box(-2.64, -.55, -.58, 0, 0, .10, mat('paint', '#1f1e1d'), 0)
    stl = mat('steel', '#c6c9ca')
    e.box(-2.05, -1.14, -.70, -.05, .03, 1.83, stl, .008, 2)
    e.box(-1.598, -1.592, -.703, -.69, .72, 1.82, mat('paint', '#141414'), 0)
    e.box(-2.045, -1.145, -.703, -.69, .712, .720, mat('paint', '#141414'), 0)
    for x in (-1.65, -1.54):
        e.pipe([(x, -.75, .85), (x, -.75, 1.62)], .012, stl, 10)
        for z in (.9, 1.57):
            e.pipe([(x, -.70, z), (x, -.75, z)], .008, stl, 6)
    e.pipe([(-1.98, -.75, .64), (-1.21, -.75, .64)], .012, stl, 10)
    for x in (-1.9, -1.29):
        e.pipe([(x, -.70, .64), (x, -.75, .64)], .008, stl, 6)
    shaker(e, -2.05, -1.595, 1.86, 2.42, -.64, cab, 'rB', brass)
    shaker(e, -1.595, -1.14, 1.86, 2.42, -.64, cab, 'lB', brass)
    shaker(e, -1.14, -.55, .10, 1.40, -.64, cab, 'l', brass)
    shaker(e, -1.14, -.55, 1.40, 2.42, -.64, cab, 'lB', brass)
    shaker(e, -2.64, -2.05, .92, 2.42, -.64, cab, None)
    for g2, a, b in ((e, -2.66, -.53),):
        g2.box(a, b, -.67, 0, 2.42, 2.50, cab, .006)
    G(name='cab').box(4.50, x1, y1 - .36, y1, 2.42, 2.50, cab, .006)
    # island
    ix, iy, iw, idp = 2.75, .55, 2.35, .66
    g = G(ix, iy, 0, 180, 'island')
    base_run(g, -iw / 2, iw / 2, idp / 2, isl, brass, [(.6, 'draw'), (.575, 'doorl'), (.575, 'doorr'), (.6, 'draw')], d=idp)
    g = G(ix, iy, 0, 0, 'island')
    for i in range(3):
        a = -iw / 2 + iw / 3 * i
        shaker(g, a, a + iw / 3, .10, .88, -idp / 2 + .001, isl, None, rail=.08)
    for sgn in (-1, 1):
        q = G(ix + sgn * iw / 2, iy, 0, 90 * sgn, 'island')
        shaker(q, -idp / 2, idp / 2, .10, .88, .001, isl, None, rail=.08)
    G(name='counter').box(ix - iw / 2 - .05, ix + iw / 2 + .05, iy - idp / 2 - .32, iy + idp / 2 + .04, .88, .93, st, .004, 2)
    for i in (-1, 0, 1):
        stool(ix + i * .76, iy - .72, 180 + i * 6 + 3, '#b98a5c')
        pendant(ix + i * .78, iy - .10, h, 1.72)
    g = G(name='things')
    g.lathe(ix + .35, iy - .05, .93, [(0, 0), (.07, 0), (.15, .07), (.17, .10), (.16, .10), (.13, .06), (0, .02)], oak, 28)
    for i in range(9):
        a = i * 2.4
        q = .085 if i < 6 else .03
        g.soft(ix + .35 + q * math.cos(a), iy - .05 + q * math.sin(a), 1.0 + (.055 if i > 5 else 0), .075, .075, .07, mat('paint', ['#d8892f', '#c9b23c', '#8ba043'][i % 3], rough=.5), .034, 0, n=4)
    vase(ix - .42, iy, .93, '#dcd3c2', .24, 9, '#f6efe2', 6)
    g.box(ix - .95, ix - .66, iy - .22, iy, .93, .955, mat('paint', '#d9d4c9'), .003)
    g.box(ix - .93, ix - .68, iy - .20, iy - .02, .955, .975, mat('paint', '#b56b4a'), .003)
    # ---------------- living
    rug = G(name='rug')
    carpet(rug, (-4.05, -1.0, -1.45, 1.35, '#d9cfbc'), (-3.93, -1.12, -1.33, 1.23, '#8f9a92'), (-3.88, -1.17, -1.28, 1.18, '#ded5c4'))
    sofa(-1.28, -.05, -90, 2.45, '#cdc4b4', pillows=((-.80, .48, '#40564d', .25), (-.52, .42, '#d9b98a', .05), (.78, .48, '#b8694a', -.2)))
    th = G(-1.22, -.62, .56, -90, 'throw')
    armchair(-3.15, 1.62, 28, '#6f8276')
    # round coffee table
    g = G(-2.72, -.10, 0, 0, 'coffee')
    g.lathe(0, 0, .37, [(0, 0), (.44, 0), (.46, .012), (.46, .032), (.445, .042), (0, .042)], oak, 40)
    for i in range(3):
        a = i * 2.094 + .5
        g.pipe([(.34 * math.cos(a), .34 * math.sin(a), 0), (.27 * math.cos(a), .27 * math.sin(a), .37)], .019, oak, 10, 1.3)
    g.box(-.30, .02, -.20, .03, .412, .437, mat('paint', '#ece6da'), .003)
    g.box(-.27, -.01, -.18, .01, .437, .457, mat('paint', '#34444a'), .003)
    g.lathe(.20, .12, .412, [(0, 0), (.05, 0), (.09, .035), (.086, .035), (0, .01)], mat('paint', '#b86f4c', rough=.35), 20)
    vase(-2.62, -.33, .412, '#7f8f84', .15, 5, '#efe2cf', 8)
    # side table and lamp
    g = G(-1.18, 1.52, 0, 0, 'side')
    g.lathe(0, 0, .54, [(0, 0), (.21, 0), (.22, .01), (.21, .025), (0, .025)], oak, 28)
    g.lathe(0, 0, 0, [(0, 0), (.14, 0), (.13, .015), (.018, .03), (.015, .54)], blk, 20)
    table_lamp(-1.18, 1.52, .565, '#e6dfd2')
    # fireplace wall
    w = G(x0, 0, 0, 90, 'fire')
    bw, dp = .92, .34
    pl = mat('paint', '#f1ece2', rough=.85)
    w.box(-bw, -.50, -dp, 0, 0, h - .001, pl, .004)
    w.box(.50, bw, -dp, 0, 0, h - .001, pl, .004)
    w.box(-.50, .50, -dp, 0, .78, h - .001, pl, .004)
    sl = mat('stone', '#4a4f52', vein=.35)
    for a, b, c, d in ((-.66, -.46, .03, .94), (.46, .66, .03, .94), (-.46, .46, .74, .94)):
        w.box(a, b, -dp - .018, -dp + .01, c, d, sl, .003)
    w.box(-.95, .95, -dp - .36, -dp + .0, 0, .045, sl, .005)
    fb = mat('tile', '#3a3431', w=.22, h=.07, gap=.004, axis='y')
    w.quad([(-.5, -.03, .03), (.5, -.03, .03), (.5, -.03, .8), (-.5, -.03, .8)], fb)
    w.quad([(-.5, -dp, .03), (-.5, -.03, .03), (-.5, -.03, .8), (-.5, -dp, .8)], fb)
    w.quad([(.5, -.03, .03), (.5, -dp, .03), (.5, -dp, .8), (.5, -.03, .8)], fb)
    w.quad([(-.5, -dp, .045), (.5, -dp, .045), (.5, -.03, .045), (-.5, -.03, .045)], fb)
    lg = mat('wood', '#5d4632')
    for i, (a, z, q) in enumerate(((-.05, .13, .02), (.04, .13, -.10), (0, .23, .12))):
        w.pipe([(-.27, -.12 - .1 * (i == 1) - .04 * (i == 2) + q, z), (.27, -.12 - .1 * (i == 1) - .04 * (i == 2) - q, z)], .05, lg, 9)
    w.pipe([(-.30, -.27, .08), (.30, -.27, .08)], .009, blk, 6)
    for i in range(9):
        fx = (i - 4) * .055
        w.lathe(fx, -.17 + .03 * (i % 2), .20, [(0, 0), (.022, .04), (.014, .13 + .05 * ((i * 7) % 4) / 3), (0, .22 + .09 * ((i * 5) % 4) / 3)], mat('glow', '#ff9a3c', power=9), 7)
    bulb(x0 + .25, 0, .35, 10, (1, .45, .15), .1)
    w.box(-1.0, 1.0, -dp - .20, -dp + .0, 1.30, 1.40, oak, .006)
    frame(w, 0, -dp - .002, 1.98, 1.25, .86, mat('wood', '#a87b4f'), mat('art', pal='#e9dfcb #c9b48c #8ea08f #4d675f #d7a77c #efe7d8', seed=5, sx=1.5), .05)
    for x, hh in ((-.82, .30), (-.70, .22), (.80, .26)):
        w.lathe(x, -dp - .10, 1.40, [(0, 0), (.04, 0), (.04, .01), (.012, .03), (.012, hh - .12), (.024, hh - .11), (0, hh - .11)], brass, 14)
        w.cyl(x, -dp - .10, 1.40 + hh - .11, .011, .20, mat('paint', '#f5efdf', rough=.6), 10)
    # built-ins on both sides of the fireplace
    bi = mat('paint', '#31473f', rough=.4)
    rnd = random.Random(12)
    for a, b in ((-3.28, -bw), (bw, 3.28)):
        n = 2 if b - a < 2.5 else 3
        w.box(a, b, -.40, 0, .10, .82, bi, 0)
        w.box(a, b, -.34, 0, 0, .10, bi, 0)
        for i in range(n * 2):
            q = (b - a) / n / 2
            shaker(w, a + q * i, a + q * (i + 1), .10, .82, -.40, bi, 'lT' if i % 2 else 'rT', brass)
        w.box(a, b, -.42, 0, .82, .86, oak, .004)
        w.box(a, b, -.02, 0, .86, 2.50, bi, 0)
        for i in range(n + 1):
            x = a + (b - a - .035) * i / n
            w.box(x, x + .035, -.29, 0, .86, 2.50, bi, .002)
        w.box(a, b, -.31, 0, 2.50, h - .001, bi, .004)
        for z in (1.28, 1.69, 2.10):
            w.box(a + .03, b - .03, -.28, 0, z, z + .03, bi, .002)
        for i in range(n):
            xa, xb = a + (b - a) * i / n + .06, a + (b - a) * (i + 1) / n - .05
            for j, z in enumerate((.86, 1.31, 1.72, 2.13)):
                k = (i + j * 2 + (a > 0)) % 4
                H = .30
                if k in (0, 2):
                    books(w, xa if k == 0 else xa + (xb - xa) * .4, xa + (xb - xa) * (.62 if k == 0 else 1), -.05, z, H, rnd)
                    c = xa + (xb - xa) * (.82 if k == 0 else .18)
                    w.lathe(c, -.15, z, [(0, 0), (.045, 0), (.075, .07), (.05, .15), (.03, .17), (.036, .19), (.028, .17)], mat('paint', rnd.choice(['#e9e2d3', '#b86f4c', '#c9b79a', '#7f8f84']), rough=.35), 18)
                elif k == 1:
                    books(w, xa, xa + (xb - xa) * .35, -.05, z, H * .9, rnd)
                    frame(w, xa + (xb - xa) * .70, -.06, z + .15, .22, .28, brass, mat('art', pal='#efe7d8 #c9b79a #6f8276 #b56b4a', seed=i + j, sx=6), .02, .012)
                else:
                    for q in range(3):
                        w.box(xa + .04 + .01 * q, xa + .30 - .012 * q, -.23, -.05, z + .03 * q, z + .03 * (q + 1) - .002, mat('paint', ['#d9d4c9', '#3d4c55', '#b56b4a'][q]), .002)
                    w.lathe(xa + (xb - xa) * .75, -.15, z, [(0, 0), (.06, 0), (.10, .05), (.097, .05), (0, .012)], oak, 20)
        bulb(x0 + .35, (a + b) / 2, 2.45, 1.5, (1, .8, .55))
    plant(-.25, 2.82, 0, 1.75, '#ded8cb', .19, 30, 3, size=.38)
    plant(-4.25, -2.72, 0, .01, r=.001, n=0) if 0 else None
    floor_lamp(-.35, -2.95, 1.6, power=1.6, light=14)
    # window bench under the front window
    g = G(-1.9, y0 + .30, 0, 180, 'bench')
    g.soft(0, 0, .42, 1.5, .42, .09, mat('leather', '#a8744a'), .04, .012)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.pipe([(sx * .66, sy * .15, 0), (sx * .66, sy * .15, .38)], .014, blk, 8)
        g.pipe([(sx * .66, -.15, .06), (sx * .66, .15, .06)], .01, blk, 6)
    frame(G(x1, -2.95 + .3, 0, -90, 'art'), 0, -.002, 1.55, .0, .0, brass, brass) if 0 else None
    s = G(0, y0, 0, 180, 'art')
    frame(s, -.75, -.002, 1.6, .62, .82, blk, mat('art', pal='#f0e9db #d7a77c #b56b4a #40564d #e3cfa8', seed=9, sx=2.2), .07)
    frame(s, -1.52, -.002, 1.6, .62, .82, blk, mat('art', pal='#f0e9db #8ea08f #40564d #c9b48c #e8dcc6', seed=14, sx=2.2), .07)
    for x in (-3.6, -1.6, 1.4, 2.75, 4.1):
        for y in ((-1.7, 1.7) if x < 1 else (-1.6, 1.95)):
            downlight(x, y, h, 9)
    return dict(view=((-4.15, -2.72, 1.5), (1.35, 1.15, 1.02)), sun=(.50, -.80, -.50), sun_power=14, sky=6, exposure=.30, hero=['floor', 'rug', 'sofa', 'coffee', 'island', 'counter', 'armchair', 'cab', 'stool', 'tile', 'fire'])


def wainscot(r, side, h=.92, skip=()):
    """Panelled lower wall. skip: (from, to) in room coordinates, where doors and windows are."""
    flip = {'n': 1, 's': -1, 'e': -1, 'w': 1}[side]
    g = {'n': G(0, r.y1, 0, 0), 's': G(0, r.y0, 0, 180), 'e': G(r.x1, 0, 0, -90), 'w': G(r.x0, 0, 0, 90)}[side]
    g.name = 'wall_' + side
    a, b = (r.x0, r.x1) if side in 'ns' else (r.y0, r.y1)
    a, b = sorted((a * flip, b * flip))
    cuts = sorted(tuple(sorted((p * flip, q * flip))) for p, q in skip) + [(b, b)]
    u = a
    for c0, c1 in cuts:
        if c0 - u > .15:
            g.quad([(u, -.008, .1), (c0, -.008, .1), (c0, -.008, h), (u, -.008, h)], r.trim)
            g.mold(u, c0, -.035, 0, h, h + .03, r.trim, .005)
            g.mold(u, c0, -.02, -.008, h - .05, h, r.trim, .004)
            n = max(1, round((c0 - u) / .62))
            w = (c0 - u) / n
            for i in range(n):
                p, q, s, e = u + w * i + .07, u + w * (i + 1) - .07, .22, h - .13
                for x0, x1, z0, z1 in ((p, q, s, s + .022), (p, q, e - .022, e), (p, p + .022, s + .022, e - .022), (q - .022, q, s + .022, e - .022)):
                    g.mold(x0, x1, -.021, -.008, z0, z1, r.trim, .004)
        u = c1


def chandelier(x, y, h, z, metal='#a07a42', n=6, r=.42):
    g, m = G(x, y, 0, 0, 'chandelier'), mat('metal', metal)
    g.lathe(0, 0, h - .03, [(0, 0), (.06, .005), (.065, .03)], m, 18)
    g.pipe([(0, 0, h - .02), (0, 0, z + .02)], .006, m, 8)
    g.lathe(0, 0, z - .05, [(0, 0), (.02, .01), (.035, .04), (.02, .08), (.008, .12)], m, 16)
    for i in range(n):
        a = 6.28318 * i / n
        c, s = math.cos(a), math.sin(a)
        g.pipe([(c * .02, s * .02, z), (c * r * .4, s * r * .4, z - .07), (c * r * .85, s * r * .85, z - .06), (c * r, s * r, z + .03)], .0065, m, 8)
        g.lathe(c * r, s * r, z + .03, [(0, 0), (.028, 0), (.03, .008), (.012, .012), (.012, .08), (0, .08)], m, 12)
        for d in (1, -1):
            g.lathe(c * r, s * r, z + .075, [(.068, 0), (.045, .10)][::d], mat('shade', '#f8eedb', power=1.8), 18)
        bulb(x + c * r, y + s * r, z + .12, 4, size=.03)


def dining():
    x0, x1, y0, y1, h = -2.6, 2.6, -2.35, 2.35, 2.74
    r = Room(x0, x1, y0, y1, h, wall='#8ea39a', floor='#a9835a', trim='#f4f2ec')
    brass, blk = mat('metal', '#a88148', rough=.3), mat('metal', '#262523', rough=.4)
    wn = r.wall('n', [(0, .72, 2.7, 1.62, 'win3')])
    oy = 1.53 if HOME else -.9
    r.wall('e', [(oy, 0, 1.25, 2.15, 'open' if HOME else 'dark')])
    r.wall('w')
    r.wall('s', [(1.2, 0, 1.0, 2.1, 'door')])
    curtains(wn, -1.45, 1.45, 2.5, w=.44)
    wainscot(r, 'w')
    wainscot(r, 'n', skip=((-1.47, 1.47),), h=.92)
    wainscot(r, 'e', skip=((oy - .74, oy + .74),))
    wainscot(r, 's', skip=((.58, 1.82),))
    oak, wal = mat('wood', '#a87b4f'), mat('wood', '#7a5233')
    rug = G(name='rug')
    carpet(rug, (-1.65, 1.65, -1.35, 1.35, '#cfc6b4'), (-1.55, 1.55, -1.25, 1.25, '#7f8d86'), (-1.48, 1.48, -1.18, 1.18, '#d8cfbd'))
    # table with a trestle foot
    g = G(name='table')
    g.soft(0, 0, .74, 2.1, 1.02, .042, wal, .018, 0, n=9)
    for s in (-1, 1):
        g.box(s * .62 - .05, s * .62 + .05, -.34, .34, .66, .72, wal, .008)
        g.box(s * .62 - .05, s * .62 + .05, -.38, .38, 0, .07, wal, .012, 2)
        g.pipe([(s * .62, -.24, .05), (s * .62, .10, .68)], .035, wal, 10)
        g.pipe([(s * .62, .24, .05), (s * .62, -.10, .68)], .035, wal, 10)
    g.box(-.62, .62, -.03, .03, .30, .37, wal, .006)
    c = '#dcd2bf'
    for x in (-.62, 0, .62):
        dining_chair(x, -.80, 180, c)
        dining_chair(x + .01, .80, 0, c)
    dining_chair(-1.34, 0, 90, c)
    dining_chair(1.36, .02, -90, c)
    # settings
    wh, ln, gl = mat('paint', '#f6f3ec', rough=.18), mat('fabric', '#7f8f84', wrinkle=.004), mat('paint', '#dfe9e8', rough=.05)
    g = G(name='things')
    g.box(-.85, .85, -.17, .17, .761, .764, mat('fabric', '#ece4d3', wrinkle=.003), 0)
    for x in (-.62, 0, .62):
        for s in (-1, 1):
            g.lathe(x, s * .33, .762, [(0, 0), (.09, .002), (.135, .012), (.133, .016), (.09, .007), (0, .006)], wh, 28)
            g.lathe(x, s * .33, .772, [(0, 0), (.07, .002), (.10, .01), (.098, .013), (0, .006)], mat('paint', '#cfd8d0', rough=.2), 26)
            g.box(x - .035, x + .035, s * .33 - .09, s * .33 + .09, .786, .794, ln, .003)
            for k in (-.165, .16, .185):
                g.box(x + k - .006, x + k + .006, s * .33 - .09, s * .33 + .09, .762, .765, brass, .001)
            g.lathe(x + .15, s * .17, .762, [(0, 0), (.03, 0), (.03, .003), (.004, .008), (.004, .08), (.03, .11), (.037, .15), (.03, .19)], gl, 16)
            g.lathe(x + .15, s * .17, .762, [(0, 0), (.03, 0), (.03, .003), (.004, .008), (.004, .08), (.03, .11), (.037, .15), (.03, .19)][:4:-1], gl, 16)
    vase(0, 0, .764, '#7f8f84', .20, 11, '#f3e6d2', 12)
    for x, q in ((-.36, .20), (-.46, .14), (.36, .16), (.46, .23)):
        g.lathe(x, .02, .764, [(0, 0), (.035, 0), (.035, .008), (.011, .02), (.011, q), (.02, q + .01), (0, q + .01)], brass, 14)
        g.cyl(x, .02, .764 + q, .0105, .16, mat('paint', '#f5efdf'), 10)
    chandelier(0, 0, h, 1.86)
    # sideboard on the west wall
    wy = mat('wood', '#7a5233', axis='y')
    w = G(x0, .1, 0, 90, 'sideboard')
    w.box(-.9, .9, -.46, -.03, .16, .82, wy, .006)
    w.box(-.93, .93, -.48, -.02, .82, .85, wy, .006)
    for i in range(4):
        shaker(w, -.88 + .44 * i, -.44 + .44 * i, .19, .80, -.46, wy, 'l' if i % 2 else 'r', brass, rail=.05)
    for x in (-.84, .84):
        for y in (-.42, -.07):
            w.pipe([(x, y, 0), (x, y, .16)], .014, brass, 10)
    table_lamp(x0 + .26, -.60, .85, '#e6dfd2', h=.50)
    table_lamp(x0 + .26, .80, .85, '#e6dfd2', h=.50)
    q = G(x0, .1, 0, 90, 'things')
    q.lathe(-.05, -.24, .85, [(0, 0), (.10, 0), (.17, .06), (.18, .09), (.17, .09), (.13, .05), (0, .02)], mat('paint', '#b86f4c', rough=.35), 26)
    for i in range(4):
        q.box(.16 + .004 * i, .38 - .004 * i, -.32, -.16, .85 + .025 * i, .873 + .025 * i, mat('paint', ['#ece6da', '#3d4c55', '#c9b79a', '#7f8f84'][i]), .002)
    frame(q, 0, -.004, 1.72, 1.35, .92, mat('wood', '#a87b4f'), mat('art', pal='#efe7d8 #d9b98a #b8694a #40564d #8ea08f #e9dfcb', seed=31, sx=1.4), .06)
    s = G(0, y0, 0, 180, 'art')
    for i, sd in enumerate((41, 44)):
        frame(s, .62 + i * .72, -.004, 1.58, .58, .76, brass, mat('art', pal='#f0e9db #8ea08f #40564d #c9b48c #d7a77c', seed=sd, sx=2.3), .07)
    e = G(x1, -.6 if HOME else 1.25, 0, -90, 'art')
    e.lathe(0, 0, 0, [(0, 0)], brass, 4) if 0 else None
    frame(e, .02, -.004, 1.6, .95, .95, *((oak, mat('art', pal='#efe7d8 #d9b98a #b8694a #40564d #e9dfcb', seed=47, sx=1.5), .07) if HOME else (blk, mat('paint', '#dfe6e4', rough=.02), 0, .03)))
    plant(-2.2 if HOME else 2.15, 1.9, 0, 1.7, '#e4ddcf', .18, 28, 9, size=.36)
    for x in (-1.7, 1.7):
        for y in (-1.5, 1.5):
            downlight(x, y, h, 5)
    return dict(view=((1.95, -2.0, 1.5), (-.95, .75, .98)), sun=(-.40, -.80, -.58), sun_power=13, sky=6, exposure=.35, hero=['floor', 'rug', 'table', 'chair', 'things', 'sideboard', 'wall_w', 'art'])


def bedroom():
    x0, x1, y0, y1, h = -2.7, 2.7, -2.5, 2.5, 2.74
    r = Room(x0, x1, y0, y1, h, wall='#ebe6dc', floor='#b89468', walls={'n': '#7e8f8a'}, faxis='y')
    brass, blk = mat('metal', '#a88148', rough=.3), mat('metal', '#262523', rough=.4)
    oak, wal = mat('wood', '#a87b4f'), mat('wood', '#80583a')
    r.wall('n')
    ww = r.wall('w', [(.0, .62, 2.5, 1.70, 'win3')])
    r.wall('e', [(-1.5, 0, .95, 2.1, 'ajar1' if HOME else 'door')])
    r.wall('s', [(1.0, 0, 1.0, 2.1, 'door') if HOME else (1.3, 0, 1.2, 2.15, 'dark')])
    curtains(ww, -1.32, 1.32, 2.5, w=.46, c='#f0ebe0')
    # panel moulding on the wall behind the bed
    g = G(0, y1, 0, 0, 'wall_n')
    pm = mat('paint', '#7e8f8a', rough=.55)
    for i in range(5):
        a, b = x0 + .10 + 1.04 * i + .06, x0 + .10 + 1.04 * (i + 1) - .06
        for p0, p1, q0, q1 in ((a, b, .26, .285), (a, b, 2.42, 2.445), (a, a + .025, .285, 2.42), (b - .025, b, .285, 2.42)):
            g.mold(p0, p1, -.016, 0, q0, q1, pm, .005)
    rug = G(name='rug')
    carpet(rug, (-1.9, 1.9, -1.55, 1.05, '#dcd3c2'))
    for i in range(7):
        rug.box(-1.84, 1.84, -1.42 + .38 * i, -1.40 + .38 * i, .013, .0165, mat('rug', '#9c8f78'), .001)
    # king bed, headboard at the north wall
    b = G(0, y1 - .10, 0, 0, 'bed')
    hb, sh, dv = mat('fabric', '#d6ccba'), mat('fabric', '#f6f3ec', wrinkle=.02), mat('fabric', '#f1ede4', wrinkle=.03, scale=300)
    for i in range(4):
        b.soft(-.78 + .52 * i, -.04, .82, .515, .13, .98, hb, .045, 0, side=.02)
    b.soft(0, -1.10, .24, 2.04, 2.08, .20, hb, .035, 0)
    for sx in (-1, 1):
        for y in (-.2, -2.0):
            b.pipe([(sx * .9, y, 0), (sx * .9, y, .15)], .025, oak, 10)
    b.soft(0, -1.09, .45, 1.96, 1.98, .24, sh, .07, .01)
    # duvet: a sheet that lies on the mattress and hangs over three sides
    bm = bmesh.new()
    nx, ny = 64, 56
    rn = random.Random(3)
    W, L = 2.62, 1.98
    ph = [rn.uniform(0, 6.28) for _ in range(8)]
    gr = []
    for i in range(nx + 1):
        row = []
        for j in range(ny + 1):
            u, v = (i / nx - .5) * W, j / ny * L
            ex, ey = max(0, abs(u) - .97), max(0, v - 1.62)
            x = math.copysign(min(abs(u), .97) + .055 * math.tanh(ex * 9), u)
            y = -.52 - min(v, 1.62) - .055 * math.tanh(ey * 9)
            z = .60 - max(ex, ey) * .98 - .25 * min(ex, ey)
            top = 1 if ex == ey == 0 else 0
            z += .030 * top * (1 - (u / .97) ** 2) + .010 * math.sin(u * 7 + v * 3 + ph[0]) * math.sin(v * 5 - u * 2 + ph[1]) + .006 * math.sin(u * 17 + v * 9 + ph[2])
            if ex > .03:
                x += math.copysign(.022 * math.sin(v * 15 + ph[3]) * min(1, ex * 4), u)
            if ey > .03:
                y -= .022 * math.sin(u * 14 + ph[4]) * min(1, ey * 4)
            row.append(bm.verts.new((x, y, z)))
        gr.append(row)
    for i in range(nx):
        for j in range(ny):
            bm.faces.new((gr[i][j], gr[i][j + 1], gr[i + 1][j + 1], gr[i + 1][j]))
    b.put(bm, dv, 180)
    b.soft(0, -.58, .625, 2.04, .34, .06, sh, .028, .008)
    # folded throw at the foot
    tm = mat('fabric', '#6f8276', wrinkle=.012, scale=160)
    bm = bmesh.new()
    gr = []
    for i in range(49):
        u = (i / 48 - .5) * 2.75
        ex = max(0, abs(u) - .985)
        row = []
        for j in range(9):
            v = j / 8 * .56
            x = math.copysign(min(abs(u), .985) + .078 * math.tanh(ex * 9), u) + (math.copysign(.016 * math.sin(v * 22 + 1), u) if ex > .05 else 0)
            row.append(bm.verts.new((x, -1.50 - v, .655 + .02 * (1 - min(1, (u / .985) ** 2)) - ex * .98 + .006 * math.sin(u * 9 + v * 14))))
        gr.append(row)
    for i in range(48):
        for j in range(8):
            bm.faces.new((gr[i][j], gr[i][j + 1], gr[i + 1][j + 1], gr[i + 1][j]))
    b.put(bm, tm, 180)
    for x, y, z, w2, m, rx in ((-.49, -.20, .80, .82, sh, -.42), (.49, -.20, .80, .82, sh, -.42), (-.47, -.36, .78, .72, mat('fabric', '#cbbfa9'), -.50), (.47, -.36, .78, .72, mat('fabric', '#cbbfa9'), -.50)):
        b.pillow(x, y, z, w2, m, rot=(rx, 0, 0), t=.22, h=.50)
    b.pillow(0, -.55, .77, .66, mat('fabric', '#b8694a', wrinkle=.006), rot=(-.6, 0, 0), t=.17, h=.34)
    # night stands
    for s in (-1, 1):
        n = G(s * 1.44, y1 - .26, 0, 0, 'night')
        n.box(-.29, .29, -.21, .21, .16, .56, wal, .008, 2)
        n.box(-.31, .31, -.23, .22, .56, .585, wal, .006)
        for z0, z1 in ((.18, .36), (.36, .54)):
            shaker(n, -.275, .275, z0, z1, -.21, wal, 'bar', brass, rail=.03)
        for sx in (-1, 1):
            for sy in (-1, 1):
                n.pipe([(sx * .24, sy * .16, 0), (sx * .24, sy * .16, .16)], .013, brass, 8)
        table_lamp(s * 1.44, y1 - .22, .585, '#cfc4b1', h=.56, light=10)
        if s > 0:
            n.box(-.24, -.04, -.17, -.02, .585, .61, mat('paint', '#3d4c55'), .002)
            n.box(-.23, -.05, -.16, -.03, .61, .632, mat('paint', '#e8e0d0'), .002)
        else:
            vase(s * 1.44 + .17, y1 - .38, .585, '#efe9dd', .13, 5, '#f3e6d2', 4)
    q = G(0, y1, 0, 0, 'art')
    frame(q, 0, -.004, 1.92, 1.30, .72, oak, mat('art', pal='#efe7d8 #d8cbb3 #a9b5ab #6f8276 #d9b98a #f1ebdf', seed=52, sx=1.2), .06)
    # bench at the foot of the bed
    n = G(0, -.05, 0, 0, 'bench')
    n.soft(0, 0, .43, 1.35, .42, .10, mat('leather', '#a8744a'), .04, .014)
    for sx in (-1, 1):
        n.pipe([(sx * .60, -.16, .38), (sx * .60, -.16, .012), (sx * .60, .16, .012), (sx * .60, .16, .38)], .012, blk, 8)
    # dresser and mirror on the east wall
    wy = mat('wood', '#80583a', axis='y')
    d = G(x1, .75, 0, -90, 'dresser')
    d.box(-.80, .80, -.50, -.02, .14, .84, wy, .008, 2)
    d.box(-.82, .82, -.52, -.01, .84, .865, wy, .006)
    for i in range(2):
        for j in range(3):
            shaker(d, -.785 + .785 * i, .785 * i, .16 + .222 * j, .16 + .222 * (j + 1), -.50, wy, 'bar', brass, rail=.03)
    for x in (-.74, .74):
        for y in (-.45, -.07):
            d.pipe([(x, y, 0), (x, y, .14)], .014, brass, 8)
    d.lathe(0, 0, 0, [(0, 0)], brass, 4) if 0 else None
    bm = bmesh.new()
    for k, (ra, y, mt) in enumerate(((.43, -.02, brass), (.415, -.024, mat('paint', '#dfe7e6', rough=.02)))):
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=56, radius=ra, matrix=M.Translation((0, y, 1.52)) @ M.Rotation(math.pi / 2, 4, 'X'))
        if k == 0:
            f = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
            bmesh.ops.translate(bm, verts=[v for v in f['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, .018, 0))
        d.put(bm, mt, 30)
    books(d, -.62, -.44, -.18, .865, .24, random.Random(2))
    d.lathe(.55, -.25, .865, [(0, 0), (.06, 0), (.09, .09), (.06, .20), (.03, .23), (.04, .26), (.03, .23)], mat('paint', '#b86f4c', rough=.4), 22)
    d.box(.10, .38, -.36, -.16, .865, .885, oak, .004)
    d.lathe(.20, -.26, .885, [(0, 0), (.025, 0), (.025, .07), (.01, .08), (.01, .10), (0, .10)], mat('paint', '#c9b79a', rough=.1), 12)
    d.lathe(.29, -.24, .885, [(0, 0), (.032, 0), (.032, .055), (0, .055)], mat('paint', '#7f8f84', rough=.3), 14)
    armchair(-1.95, -1.75, 142, '#c2a98a')
    plant(-2.25, 2.12, 0, 1.45, '#ded8cb', .15, 24, 13, size=.32)
    # ceiling light
    c = G(0, -.35, 0, 0, 'lamp')
    c.lathe(0, 0, h - .03, [(0, 0), (.07, .005), (.075, .03)], brass, 18)
    c.pipe([(0, 0, h - .02), (0, 0, h - .20)], .007, brass, 8)
    for k in (1, -1):
        c.lathe(0, 0, h - .40, [(.28 + .001 * k, 0), (.28 + .001 * k, .18)][::k], mat('shade', '#f6eedd', power=1.6), 36)
    c.lathe(0, 0, h - .395, [(0, 0), (.278, 0)], mat('shade', '#fff6e6', power=2.0), 36)
    bulb(0, -.35, h - .5, 14, size=.15)
    return dict(view=((1.35 if HOME else 1.95, -2.12, 1.5), (-.62, 1.25, .92)), sun=(.80, .22, -.52), sun_power=13, sky=6.5, exposure=.35, hero=['floor', 'rug', 'bed', 'bench', 'night', 'wall_n', 'dresser', 'armchair', 'art'])


def bathroom():
    x0, x1, y0, y1, h = -1.9, 1.9, -1.75, 1.75, 2.62
    fl = mat('tile', '#dcd8cf', w=.60, h=.30, gap=.003, axis='f')
    r = Room(x0, x1, y0, y1, h, wall='#e8e6df', floor=fl, crown=True)
    brass, blk, oak = mat('metal', '#a88148', rough=.28), mat('metal', '#262523', rough=.4), mat('wood', '#a87b4f')
    wh, st = mat('paint', '#f8f7f3', rough=.12), mat('stone', '#f3f1ec')
    r.wall('n', [(-.75, 1.05, 1.25, 1.10, 'win2')])
    r.wall('e')
    r.wall('w')
    r.wall('s', [(1.15, 0, .85, 2.1, 'ajar0' if HOME else 'door')])
    tl = mat('tile', '#eef0ec', w=.25, h=.075)
    tx = mat('tile', '#eef0ec', w=.25, h=.075, axis='y')
    # tiled lower walls with a ledge
    g = G(0, y1, 0, 0, 'tile')
    for a, b, z1 in ((x0, -1.47, 1.2), (-1.47, -.03, .93), (-.03, .72, 1.2)):
        g.box(a, b, -.012, 0, 0, z1, tl, 0)
        if z1 > 1:
            g.mold(a, b, -.03, 0, z1, z1 + .025, st, .004)
    g = G(x0, 0, 0, 90, 'tile')
    g.box(y0, y1, -.012, 0, 0, 1.2, tx, 0)
    g.mold(y0, y1, -.03, 0, 1.2, 1.225, st, .004)
    # free-standing tub under the window
    bm = bmesh.new()
    prof = [(.0, .40, .0, .0), (.80, .40, .0, .0), (.86, .46, .02, .0), (.90, .52, .28, .0), (.97, .60, .56, .0), (.985, .615, .585, .0), (.97, .60, .60, 0), (.94, .565, .585, 0), (.90, .52, .45, 0), (.84, .46, .20, 0), (.74, .36, .13, 0), (0, .3, .12, 0)]
    seg, rings = 64, []
    for a, b, z, _ in prof:
        if a == 0:
            rings.append([bm.verts.new((-.78, 1.17, z))])
            continue
        ring = []
        for i in range(seg):
            c, s = math.cos(6.28318 * i / seg), math.sin(6.28318 * i / seg)
            e = 2 / 2.7
            lift = .05 * max(0, (abs(c) - .6) / .4) ** 2 if .5 < z else 0
            ring.append(bm.verts.new((-.78 + math.copysign(abs(c) ** e, c) * a * .84, 1.12 + math.copysign(abs(s) ** e, s) * b * .74, z + lift)))
        rings.append(ring)
    for A, B in zip(rings, rings[1:]):
        for i in range(seg):
            q = []
            for v in (A[i % len(A)], A[(i + 1) % len(A)], B[(i + 1) % len(B)], B[i % len(B)]):
                if v not in q:
                    q.append(v)
            if len(q) > 2:
                bm.faces.new(q)
    G(name='tub').put(bm, wh, 60)
    # floor-standing tub filler
    g = G(.18, 1.30, 0, 0, 'filler')
    g.lathe(0, 0, 0, [(0, 0), (.05, 0), (.05, .01), (.014, .02), (.014, .85), (0, .85)], brass, 16)
    g.pipe([(0, 0, .84), (-.03, 0, .90), (-.10, -.02, .92), (-.24, -.04, .92), (-.27, -.045, .89)], .013, brass, 10)
    g.pipe([(0, -.05, .78), (0, .05, .78)], .018, brass, 10)
    g.pipe([(0, -.075, .82), (0, -.075, .60)], .011, brass, 8)
    # towel on a stool beside the tub, tray over the tub
    g = G(.42, .70, 0, 12, 'stool')
    g.lathe(0, 0, .42, [(0, 0), (.165, 0), (.17, .012), (.165, .03), (0, .03)], oak, 28)
    for i in range(3):
        a = i * 2.094
        g.pipe([(.14 * math.cos(a), .14 * math.sin(a), 0), (.10 * math.cos(a), .10 * math.sin(a), .42)], .014, oak, 8)
    for i in range(3):
        g.soft(0, 0, .478 + .052 * i, .27, .19, .052, mat('fabric', ['#e9e2d3', '#8ea08f', '#f3efe6'][i], scale=190, wrinkle=.006), .024, .002, rot=(0, 0, .06 * i), n=5)
    g = G(-.78, 1.12, .612, 0, 'tray')
    g.box(-.09, .09, -.47, .44, 0, .022, oak, .005)
    g.lathe(0, -.12, .022, [(0, 0), (.032, 0), (.032, .07), (.028, .07), (.028, .055), (0, .055)], mat('paint', '#d9cbb2', rough=.4), 16)
    g.box(-.055, .055, .06, .22, .022, .042, mat('paint', '#3d4c55'), .002)
    # shower with a glass-free walk-in wall
    g = G(name='shower')
    mt, my = mat('tile', '#c9d2cc', w=.12, h=.24, offset=0), mat('tile', '#c9d2cc', w=.12, h=.24, offset=0, axis='y')
    g.quad([(.72, y1 - .012, 0), (x1, y1 - .012, 0), (x1, y1 - .012, h - .095), (.72, y1 - .012, h - .095)], mt)
    g.quad([(x1 - .012, y1, 0), (x1 - .012, .35, 0), (x1 - .012, .35, h - .095), (x1 - .012, y1, h - .095)], my)
    g.box(.66, .76, .35, y1, 0, 2.10, mat('tile', '#eef0ec', w=.25, h=.075, axis='y'), 0)
    g.box(.65, .77, .335, y1, 2.10, 2.13, st, .004)
    g.box(.65, .77, .335, .352, 0, 2.10, st, .003)
    g.box(.76, x1, .35, y1, .001, .012, mat('tile', '#b9c2bb', w=.05, h=.05, gap=.004, offset=0, axis='f'), 0)
    g.box(.76, x1, .33, .40, 0, .06, st, .006)
    g.pipe([(1.32, y1 - .01, 2.12), (1.32, y1 - .30, 2.16), (1.32, y1 - .38, 2.13)], .011, brass, 10)
    g.lathe(1.32, y1 - .38, 2.09, [(0, .035), (.02, .035), (.12, .012), (.12, 0), (0, 0)][::-1], brass, 30)
    n = G(1.32, y1 - .012, 1.12, 0, 'shower')
    for z, q in ((0, .075), (.24, .035)):
        n.pipe([(0, 0, z), (0, -.012, z)], q, brass, 24)
        n.pipe([(0, -.012, z), (0, -.05, z)], .014, brass, 10)
        n.pipe([(0, -.045, z), (.055, -.055, z)], .008, brass, 8)
    # niche with bottles
    g.box(x1 - .03, x1 - .010, .75, 1.25, 1.10, 1.45, st, .002)
    g.box(x1 - .034, x1 - .012, .78, 1.22, 1.13, 1.42, mat('paint', '#a9b5ae', rough=.3), 0)
    for i, (c, z) in enumerate((('#e9e2d3', .19), ('#40564d', .16), ('#c9b79a', .21))):
        g.lathe(x1 - .065, .87 + .10 * i, 1.13, [(0, 0), (.027, 0), (.027, z * .8), (.01, z * .88), (.01, z), (0, z)], mat('paint', c, rough=.25), 14)
    # vanity on the west wall
    v = G(x0, -.62, 0, 90, 'vanity')
    cm = mat('paint', '#31473f', rough=.4)
    v.box(-.80, .80, -.54, -.012, .16, .82, cm, .004)
    for x0_, x1_, k in ((-.79, -.36, 'r'), (.36, .79, 'l')):
        shaker(v, x0_, x1_, .18, .62, -.54, cm, k + 'T', brass)
        shaker(v, x0_, x1_, .62, .81, -.54, cm, 'bar', brass, rail=.04)
    for z0, z1 in ((.18, .39), (.39, .60), (.60, .81)):
        shaker(v, -.36, .36, z0, z1, -.54, cm, 'bar', brass, rail=.05)
    for x in (-.76, .76):
        for y in (-.49, -.07):
            v.box(x - .025, x + .025, y - .025, y + .025, 0, .16, cm, .003)
    v.box(-.83, .83, -.57, -.012, .82, .85, st, .003)
    v.box(-.83, .83, -.034, -.012, .85, .94, st, .003)
    v.name = 'basin'
    v.lathe(0, -.30, .85, [(0, 0), (.13, 0), (.205, .06), (.225, .115), (.215, .118), (.19, .065), (.10, .02), (0, .018)], wh, 40)
    v.pipe([(0, -.09, .85), (0, -.09, 1.06), (0, -.12, 1.085), (0, -.22, 1.085), (0, -.235, 1.06)], .012, brass, 10)
    for s in (-1, 1):
        v.lathe(s * .10, -.09, .85, [(0, 0), (.022, 0), (.022, .008), (.012, .02), (.012, .055), (0, .055)], brass, 14)
        v.pipe([(s * .10, -.09, .898), (s * .155, -.09, .905)], .006, brass, 8)
    v.name = 'mirror'
    bm = bmesh.new()
    def arch_ring(w2, z0, z1, y):
        pts = [(-w2, z0), (w2, z0)] + [(w2 * math.cos(math.pi * i / 24), z1 - w2 + w2 * math.sin(math.pi * i / 24)) for i in range(25)]
        return [(x, y, z) for x, z in pts]
    for ring, m2 in ((arch_ring(.42, 1.07, 2.12, -.03), brass), (arch_ring(.405, 1.085, 2.105, -.0315), mat('paint', '#dbe4e3', rough=.02))):
        v.quad(ring, m2)
    v.name = 'sconce'
    for s in (-1, 1):
        v.pipe([(s * .60, 0, 1.62), (s * .60, -.02, 1.62)], .05, brass, 20)
        v.pipe([(s * .60, -.02, 1.62), (s * .60, -.10, 1.62), (s * .60, -.10, 1.67)], .008, brass, 8)
        for k in (1, -1):
            v.lathe(s * .60, -.10, 1.66, [(.065 + .001 * k, 0), (.045 + .001 * k, .16)][::k], mat('shade', '#f8f0e0', power=2.4), 20)
        p = v.t @ V((s * .60, -.10, 1.75))
        bulb(p.x, p.y, p.z, 7, size=.04)
    v.name = 'things'
    v.lathe(.42, -.18, .85, [(0, 0), (.034, 0), (.034, .11), (.012, .125), (.012, .15), (0, .15)], mat('paint', '#7a4a28', rough=.1), 16)
    v.lathe(.53, -.17, .85, [(0, 0), (.034, 0), (.036, .09), (.032, .09), (.03, .02), (0, .02)], mat('paint', '#e9e2d3', rough=.3), 16)
    q = v.t @ V((-.55, -.22, .85))
    plant(q.x, q.y, .85, .36, '#dcd3c2', .06, 18, 6, size=.16, leaf='#5c8a4a')
    # towel ring wall, art and hooks on the east wall
    e = G(x1, -.55, 0, -90, 'towel')
    e.pipe([(-.36, -.07, 1.22), (.36, -.07, 1.22)], .009, brass, 8)
    for s in (-1, 1):
        e.pipe([(s * .34, 0, 1.22), (s * .34, -.07, 1.22)], .012, brass, 8)
    for x, m2, ln in ((-.13, mat('fabric', '#8ea08f', scale=190, wrinkle=.008), .62), (.17, mat('fabric', '#f1ece1', scale=190, wrinkle=.008), .54)):
        e.soft(x, -.088, 1.235 - ln / 2, .27, .022, ln, m2, .010, 0, n=6)
        e.soft(x, -.052, 1.235 - ln * .42, .27, .020, ln * .84, m2, .009, 0, n=6)
        e.soft(x, -.07, 1.234, .27, .058, .022, m2, .010, 0, n=5)
    e.name = 'art'
    frame(e, 0, -.004, 1.80, .62, .50, oak, mat('art', pal='#f0e9db #a9b5ab #6f8276 #d9b98a #e8dcc6', seed=61, sx=2.6), .05)
    rug = G(name='rug')
    carpet(rug, (-1.12, -.40, -1.25, .05, '#d9d0be'))
    for i in range(5):
        rug.box(-1.08, -.44, -1.17 + .26 * i, -1.15 + .26 * i, .013, .0165, mat('rug', '#7f8d86'), .001)
    for x in (-.9, .1, 1.3):
        for y in (-.9, .95):
            downlight(x, y, h, 4)
    return dict(view=((1.45, -1.42, 1.5), (-.72, .72, .88)), sun=(.34, -.80, -.72), sun_power=12, sky=7, exposure=.25, lens=19, hero=['floor', 'tile', 'tub', 'vanity', 'basin', 'shower', 'rug', 'mirror', 'stool', 'towel'])


def entry():
    """Entry hall with the front door behind the camera's left shoulder, a stair up, and openings to the other rooms."""
    x0, x1, y0, y1, h, up = -1.95, 1.95, -3.5, 3.5, 2.74, 3.04
    sx, sy, rise, run, n = STAIR
    hy, ye = sy + .80, sy + run * n
    wc = '#e9e4d9'
    r = Room(x0, x1, y0, y1, h, wall=wc, floor='#b0875a', faxis='y', crown=False, hole=(sx, hy, x1, ye))
    white, oak, brass, blk = mat('paint', '#f6f4ee', rough=.4), mat('wood', '#9a6d42'), mat('metal', '#a88148', rough=.3), mat('metal', '#262523', rough=.4)
    r.wall('w', [(-1.9, 0, 1.3, 2.15, 'open')])
    r.wall('e', [(-2.68, 0, 1.25, 2.15, 'open')])
    r.wall('n', [(-.62, .70, 1.1, 1.62, 'win1')])
    d = r.wall('s', [(0, 0, 1.76, 2.42, 'open')])
    # front door with side lights and a top light (seen from inside)
    green = mat('paint', '#2f4a43', rough=.35)
    for u in (-.88, -.52, .48, .84):
        d.box(u, u + .04, .03, .10, 0, 2.42, white, .003)
    for z in (2.08, 2.38):
        d.box(-.84, .84, .03, .10, z, z + .04, white, .003)
    for s in (-1, 1):
        a, b = sorted((s * .52, s * .84))
        d.box(a, b, .035, .095, 0, .52, white, .003)
        d.box(a + .05, b - .05, .028, .04, .08, .46, white, .006)
        for z in (.52, 1.04, 1.56):
            d.box(a, b, .05, .08, z, z + .022, white, .002)
    for u in (-.28, 0, .28):
        d.box(u - .011, u + .011, .05, .08, 2.12, 2.38, white, .002)
    q, d = d, G(name='door')                        # the leaf, its own node, hinged at u = .478
    d.t = q.t
    d.box(-.476, .476, .045, .09, .012, 2.074, green, .003)
    for f, sg in ((.045, -1), (.09, 1)):
        for z0, z1 in ((.20, .78), (.90, 1.90)):
            for a, b in ((-.38, -.045), (.045, .38)):
                for q in ((a, b, z0, z0 + .03), (a, b, z1 - .03, z1), (a, a + .03, z0, z1), (b - .03, b, z0, z1)):
                    ya, yb = sorted((f - sg * .002, f + sg * .013))
                    d.box(q[0], q[1], ya, yb, q[2], q[3], green, .006)
        ya, yb = sorted((f - sg * .002, f + sg * .008))
        d.box(-.44, -.38, ya, yb, .90, 1.16, brass, .004)
        d.pipe([(-.41, f, 1.005), (-.41, f + sg * .045, 1.005)], .010, brass, 10)
        d.soft(-.41, f + sg * .058, 1.005, .056, .044, .056, brass, .02, 0, n=6)
    # the stairwell above the ceiling
    g, m = G(name='shaft'), mat('wall', wc)
    g.quad([(sx, hy, h), (sx, ye, h), (sx, ye, up), (sx, hy, up)], m)
    g.quad([(x1, hy, h), (sx, hy, h), (sx, hy, up), (x1, hy, up)], m)
    g.quad([(x1, ye, h), (x1, hy, h), (x1, hy, up), (x1, ye, up)], m)
    # stair
    g, rn, rl = G(name='stair'), mat('rug', '#5f7270'), mat('rug', '#d8cfbd')
    wx = mat('wood', '#9a6d42', axis='x')
    for i in range(n):
        y, z = sy + run * i, rise * (i + 1)
        g.box(sx + .001, x1, y, y + .018, z - rise, z - .035, white, 0)
        g.box(sx - .03, x1, y - .03, y + run + .012, z - .035, z, wx, .008, 2)
        for a, b, mm, e in ((1.14, 1.76, rn, 0), (1.18, 1.21, rl, .0015), (1.69, 1.72, rl, .0015)):
            g.box(a, b, y - .040 - e, y + run + .004, z, z + .008 + e, mm, .003)
            g.box(a, b, y - .008 - e, y, z - rise + .008, z - .035, mm, 0)
            g.box(a, b, y - .040 - e, y - .030, z - .040, z + .004, mm, .002)
        for k in (.05, .182):
            if i or k > .1:
                q = y + k
                g.box(sx + .012, sx + .040, q - .014, q + .014, z, z + .845 + rise * (k / run), white, .003)
    side = [(sx, ye, 0), (sx, sy, 0)]                 # one board, so there is no seam to bake
    for i in range(n):
        side += [(sx, sy + run * i, rise * (i + 1) - .03), (sx, sy + run * (i + 1), rise * (i + 1) - .03)]
    g.quad(side, white)
    g.quad([(sx, y1, 0), (sx, sy + run * n, 0), (sx, sy + run * n, h), (sx, y1, h)], m)
    # panels on the side of the stair
    for i in range(1, 5):
        a = sy + run * (3 * i - 1) + .05
        z = rise * (3 * i - 1) - .16
        b = a + run * 3 - .10
        p = [(sx - .002, a, .22), (sx - .002, b, .22), (sx - .002, b, min(2.45, z + rise * 2.75)), (sx - .002, a, z)]
        for u, v in zip(p, p[1:] + p[:1]):
            g.pipe([u, v], .009, white, 6)
    G(sx, 0, 0, -90, 'stair').mold(-y1, -sy - .02, -.016, 0, 0, .13, white, .004)
    # newel post and handrail
    nx, ny = sx + .025, sy + .03
    g.box(nx - .055, nx + .055, ny - .055, ny + .055, 0, 1.14, white, .006, 2)
    g.box(nx - .068, nx + .068, ny - .068, ny + .068, 0, .20, white, .006, 2)
    g.box(nx - .068, nx + .068, ny - .068, ny + .068, 1.14, 1.165, white, .004)
    g.box(nx - .060, nx + .060, ny - .060, ny + .060, 1.165, 1.20, oak, .014, 2)
    g.pipe([(nx, ny, 1.055), (nx, sy + run * n, 1.055 + rise * n - .02)], .030, oak, 12)
    # wainscot, runner rug, console, mirror
    wainscot(r, 'w', skip=((-2.67, -1.13),))
    wainscot(r, 'e', skip=((-3.42, -1.94), (-1.94, 3.5)))
    wainscot(r, 'n', skip=((-1.30, .06), (sx - .02, x1)))
    wainscot(r, 's', skip=((-1.0, 1.0),))
    g = G(name='rug')
    carpet(g, (-1.06, -.14, -2.35, 2.35, '#4f6664'), (-1.00, -.20, -2.29, 2.29, '#d9cfbc'), (-.95, -.25, -2.24, 2.24, '#a65f43'))
    for k in range(9):
        y = -1.92 + k * .48
        bm = bmesh.new()
        for w, z in ((.27, .0180), ):
            bm.faces.new([bm.verts.new((-.6 + a * w, y + b * w * .85, z)) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))])
        g.put(bm, mat('rug', '#d9cfbc'))
        bm = bmesh.new()
        bm.faces.new([bm.verts.new((-.6 + a * .17, y + b * .145, .0215)) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))])
        g.put(bm, mat('rug', '#4f6664'))
    c, wy = G(x0, 1.0, 0, 90, 'console'), mat('wood', '#7a5233', axis='y')
    c.box(-.68, .68, -.38, -.03, .80, .835, wy, .006, 2)
    c.box(-.62, .62, -.35, -.05, .68, .80, wy, .004)
    for a, b in ((-.60, -.01), (.01, .60)):
        c.box(a, b, -.362, -.35, .695, .785, wy, .003)
        c.lathe((a + b) / 2, -.375, .733, [(0, 0), (.010, .003), (.010, .013), (0, .016)], brass, 12)
    c.box(-.60, .60, -.34, -.06, .16, .185, wy, .004)
    for x in (-.60, .60):
        for y in (-.33, -.07):
            c.box(x - .022, x + .022, y - .022, y + .022, 0, .68, wy, .004)
    t = G(x0, 1.0, 0, 90, 'things')
    for i, x in enumerate((-.33, .28)):
        t.box(x - .19, x + .19, -.32, -.08, .185, .40, mat('fabric', ['#c4a578', '#b99a6c'][i], wrinkle=.006), .02, 2)
    t.lathe(.05, -.2, .835, [(0, 0), (.07, 0), (.13, .045), (.135, .06), (.125, .06), (.10, .035), (0, .015)], mat('paint', '#7f8f84', rough=.3), 26)
    for i in range(3):
        t.box(.28 + .005 * i, .52 - .005 * i, -.29, -.13, .835 + .028 * i, .861 + .028 * i, mat('paint', ['#b8694a', '#ece6da', '#40564d'][i]), .002)
    frame(t, 0, -.004, 1.66, .78, 1.02, brass, mat('art', pal='#f0e9db #8ea08f #40564d #d9b98a #c9b48c', seed=55, sx=1.5), .08)
    table_lamp(x0 + .21, .52, .835, '#e6dfd2', h=.50)
    vase(x0 + .20, 1.45, .92, '#b86f4c', .20, 9, '#f3ebdc', 5)
    # hooks and a bench by the stairs wall, art, a plant
    q = G(x0, 2.75, 0, 90, 'art')
    frame(q, 0, -.004, 1.62, .55, .74, mat('wood', '#a87b4f'), mat('art', pal='#efe7d8 #8ea08f #40564d #d7a77c #b8694a', seed=52, sx=2.), .07)
    q = G(0, y1, 0, 0, 'art')
    frame(q, .42, -.004, 1.62, .46, .62, brass, mat('art', pal='#f0e9db #d9b98a #7f8d86 #40564d', seed=57, sx=2.2), .06)
    plant(-1.55, 3.08, 0, 1.55, '#e4ddcf', .16, 24, 12, size=.32)
    # lantern pendant
    lx, ly, z = -.55, -1.0, 2.02
    g = G(lx, ly, 0, 0, 'lantern')
    g.pipe([(0, 0, h - .02), (0, 0, z + .46)], .006, blk, 8)
    g.lathe(0, 0, h - .03, [(0, 0), (.06, .004), (.065, .03)], blk, 20)
    for a in (-1, 1):
        for b in (-1, 1):
            g.box(a * .125 - .007, a * .125 + .007, b * .125 - .007, b * .125 + .007, z, z + .36, blk, .001)
            g.pipe([(a * .125, b * .125, z + .36), (0, 0, z + .46)], .006, blk, 6)
        for zz in (z, z + .346):
            g.box(a * .125 - .007, a * .125 + .007, -.125, .125, zz, zz + .014, blk, .001)
            g.box(-.125, .125, a * .125 - .007, a * .125 + .007, zz, zz + .014, blk, .001)
    for a, b in ((.035, 0), (-.018, .03), (-.018, -.03)):
        g.cyl(a, b, z + .06, .010, .10, mat('paint', '#f5efdf'), 10)
        g.lathe(a, b, z + .16, [(0, 0), (.011, .012), (.009, .03), (0, .05)], mat('glow', '#ffe0b0', power=14), 10)
    g.box(-.05, .05, -.05, .05, z + .045, z + .06, blk, .002)
    g.pipe([(0, 0, z + .05), (0, 0, z + .46)], .005, blk, 6)
    bulb(lx, ly, z + .19, 16, size=.05)
    for x, y in ((-.55, 1.0), (-.55, 2.6), (.9, -2.6)):
        downlight(x, y, h, 6)
    return dict(view=((-1.15, -3.1, 1.5), (.45, .55, 1.25)), extra=[((-.6, 2.9, 1.5), (.1, -3.4, 1.2))], sun=(.42, .78, -.42), sun_power=13, sky=7, exposure=.45, lens=19, hero=['floor', 'rug', 'stair', 'console', 'things', 'art', 'wall_s'])


STAIR = (.93, -1.85, .19, .265, 16)      # inner edge, first step, rise, run, steps


def upstairs_hall():
    """Landing round the stairwell, with doors to the bedroom and the bathroom. Drawn at floor level 0."""
    x0, x1, y0, y1, h = -1.95, 1.95, -3.5, 3.5, 2.74
    sx, sy, rise, run, n = STAIR
    hy, ye = sy + .80, sy + run * n
    r = Room(x0, x1, y0, y1, h, wall='#e9e4d9', floor='#b0875a', faxis='y', well=(sx, hy, x1, ye))
    white, oak, brass, blk = mat('paint', '#f6f4ee', rough=.4), mat('wood', '#9a6d42'), mat('metal', '#a88148', rough=.3), mat('metal', '#262523', rough=.4)
    oy = mat('wood', '#9a6d42', axis='y')
    r.wall('w', [(-2.5, 0, .95, 2.1, 'open')])
    e = r.wall('e', [(-1.75, 0, .85, 2.1, 'open')])
    wn = r.wall('n', [(-.62, .62, 1.3, 1.62, 'win1')])
    ws = r.wall('s', [(0, .62, 1.9, 1.62, 'win2')])
    curtains(ws, -.95, .95, 2.42, w=.36)
    # rail round the well
    g = G(name='rail')
    px, py = sx - .035, hy - .035
    def post(x, y):
        g.box(x - .05, x + .05, y - .05, y + .05, 0, 1.03, white, .006, 2)
        g.box(x - .062, x + .062, y - .062, y + .062, 0, .16, white, .006, 2)
        g.box(x - .062, x + .062, y - .062, y + .062, 1.03, 1.055, white, .004)
        g.box(x - .055, x + .055, y - .055, y + .055, 1.055, 1.09, oak, .014, 2)
    post(px, py)
    post(px, ye + .02)
    g.pipe([(px, py, .95), (px, ye + .02, .95)], .030, oy, 12)
    g.pipe([(px, py, .95), (x1, py, .95)], .030, oak, 12)
    g.box(px - .03, px + .035, py, ye, 0, .05, white, .004)
    g.box(px, x1, py - .03, py + .035, 0, .05, white, .004)
    k = int((ye - py) / .115)
    for i in range(1, k):
        y = py + (ye - py) * i / k
        g.box(px - .014, px + .014, y - .014, y + .014, .05, .93, white, .003)
    k = int((x1 - px) / .115)
    for i in range(1, k):
        x = px + (x1 - px) * i / k
        g.box(x - .014, x + .014, py - .014, py + .014, .05, .93, white, .003)
    # runner, bench under the front window, linen chest, art
    g = G(name='rug')
    carpet(g, (-1.02, -.12, -1.9, 2.3, '#7f8d86'), (-.96, -.18, -1.84, 2.24, '#ded5c4'))
    for i in range(8):
        g.box(-.92, -.22, -1.62 + .5 * i, -1.58 + .5 * i, .013, .017, mat('rug', '#a65f43'), .001)
    b = G(0, y0 + .32, 0, 180, 'bench')
    b.soft(0, 0, .43, 1.35, .40, .10, mat('fabric', '#8ea08f'), .04, .012)
    b.box(-.66, .66, -.185, .185, .33, .38, oak, .005)
    for a in (-.60, .60):
        for c in (-.15, .15):
            b.pipe([(a, c, 0), (a, c, .34)], .018, oak, 10, 1.2)
    b.pillow(-.42, .06, .64, .40, mat('fabric', '#d9b98a'), (.25, 0, .1))
    c = G(x0, 1.15, 0, 90, 'chest')
    c.box(-.58, .58, -.42, -.03, .10, .84, oy, .006)
    c.box(-.61, .61, -.44, -.02, .84, .87, oy, .006, 2)
    for i in range(3):
        shaker(c, -.56, .56, .12 + .237 * i, .12 + .237 * (i + 1), -.42, oy, 'bar', brass, rail=.03)
    for a in (-.52, .52):
        for q in (-.38, -.07):
            c.pipe([(a, q, 0), (a, q, .10)], .016, brass, 8)
    t = G(x0, 1.15, 0, 90, 'things')
    books(t, -.12, .16, -.14, .87, .24, random.Random(8))
    t.lathe(.38, -.22, .87, [(0, 0), (.06, 0), (.09, .08), (.065, .19), (.032, .22), (.042, .25), (.032, .22)], mat('paint', '#b86f4c', rough=.4), 22)
    frame(t, 0, -.004, 1.62, 1.0, .72, mat('wood', '#a87b4f'), mat('art', pal='#efe7d8 #8ea08f #d9b98a #40564d #b8694a #e9dfcb', seed=71, sx=1.6), .06)
    table_lamp(x0 + .24, .77, .87, '#e6dfd2', h=.48)
    q = G(x0, -.75, 0, 90, 'art')
    for i, sd in enumerate((74, 77)):
        frame(q, -.32 + .64 * i, -.004, 1.6, .46, .60, blk, mat('art', pal='#f0e9db #a9b5ab #6f8276 #d7a77c #e8dcc6', seed=sd, sx=2.4), .07)
    q = G(x1, .75, 0, -90, 'art')
    for i, sd in enumerate((81, 83, 86)):
        frame(q, -.85 + .85 * i, -.004, 1.62, .58, .76, brass, mat('art', pal='#f0e9db #8ea08f #40564d #c9b48c #b8694a', seed=sd, sx=2.2), .07)
    plant(1.52, -3.05, 0, 1.5, '#ded8cb', .16, 24, 15, size=.32)
    # ceiling light
    g = G(-.55, .2, 0, 0, 'lamp')
    g.lathe(0, 0, h - .03, [(0, 0), (.07, .005), (.075, .03)], brass, 18)
    g.pipe([(0, 0, h - .02), (0, 0, h - .16)], .007, brass, 8)
    for k in (1, -1):
        g.lathe(0, 0, h - .34, [(.22 + .001 * k, 0), (.22 + .001 * k, .16)][::k], mat('shade', '#f6eedd', power=1.6), 32)
    g.lathe(0, 0, h - .335, [(0, 0), (.218, 0)][::-1], mat('shade', '#fff6e6', power=2.0), 32)
    bulb(-.55, .2, h - .45, 12, size=.12)
    for x, y in ((-.55, -2.3), (-.55, 2.5), (1.44, .7)):
        downlight(x, y, h, 5)
    return dict(view=((-1.35, 3.0, 1.5), (.35, -1.6, 1.0)), hero=['floor', 'rug', 'rail', 'bench', 'chest', 'art', 'things'])


ALL = dict(living_kitchen=living_kitchen, dining=dining, bedroom=bedroom, bathroom=bathroom)
