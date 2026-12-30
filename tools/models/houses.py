"""The houses. Each function fills a Build. Ground z = 0, middle of the footprint at 0,0, front faces -Y."""
F = .42      # height of the ground floor above the lawn


def W(u, v, w=.95, h=1.45, **o):
    return (u, v, w, h, 'window', o)


def shell(b, x0, x1, y0, y1, z0, z1, mat, front=(), right=(), back=(), left=(), gx=0, gy=0, mats=None):
    """Four walls. Window positions run left to right seen from outside. gx: gables at the x ends, gy: at the y ends."""
    m = mats or {}
    return [b.wall((x0, y0), (x1, y0), z0, z1, m.get('front', mat), front, gy), b.wall((x1, y0), (x1, y1), z0, z1, m.get('right', mat), right, gx),
            b.wall((x1, y1), (x0, y1), z0, z1, m.get('back', mat), back, gy), b.wall((x0, y1), (x0, y0), z0, z1, m.get('left', mat), left, gx)]


def base(b, x0, x1, y0, y1, h=F):
    b.box(x0 + .02, x1 - .02, y0 + .02, y1 - .02, -.3, h, 'concrete')


def corners(b, x0, x1, y0, y1, z0, z1, which='abcd'):
    for k, (x, y, sx, sy) in zip('abcd', ((x0, y0, -1, -1), (x1, y0, 1, -1), (x1, y1, 1, 1), (x0, y1, -1, 1))):
        if k in which:
            b.corner(x, y, z0, z1, sx, sy)


def colonial(b):
    """Two storeys, brick below, siding above, two-car garage: the 1970s and 80s Palatine classic."""
    x0, x1, y0, y1 = -9.2, 3.0, -4.3, 4.3
    z1, z2 = F + 2.75, F + 5.45
    base(b, x0, x1, y0, y1)
    sh = dict(shutters=True, grid=(3, 2))
    w = shell(b, x0, x1, y0, y1, F, z1, 'siding', mats={'front': 'brick'},
              front=[W(1.75, .72, 1.05, 1.6, **sh, lintel=True), W(4.0, .72, 1.05, 1.6, **sh, lintel=True), (6.1, 0, 1.75, 2.42, 'door', dict(side=.38, transom=.32, surround=True)),
                     W(8.2, .72, 1.05, 1.6, **sh, lintel=True), W(10.45, .72, 1.05, 1.6, **sh, lintel=True)],
              left=[W(2.6, .8), W(6.0, .8)], back=[(2.5, .02, 2.4, 2.1, 'slider'), W(6.2, 1.05, 1.5, 1.1, units=2), W(9.8, .72, 1.9, 1.5, units=2)])
    f = .32
    b.box(x0, x1, y0 - f, y0, z1 - .02, z1 + .14, 'trim')
    shell(b, x0, x1, y0 - f, y1, z1 + .14, z2, 'siding', gx=.5 * (y1 - y0 + f) / 2,
          front=[W(u, .62, .98, 1.42, **sh) for u in (1.75, 4.0, 6.1, 8.2, 10.45)], left=[W(2.6, .62), W(6.0, .62)], right=[W(2.6, .62), W(6.4, .62)],
          back=[W(u, .62) for u in (1.8, 4.6, 7.4, 10.3)])
    corners(b, x0, x1, y0 - f, y1, z1 + .14, z2)
    b.corner(x0, y1, F, z1, -1, 1)
    b.gable(x0, x1, y0 - f, y1, z2, .5)
    b.lantern(w[0], 4.95, 1.75)
    b.lantern(w[0], 7.25, 1.75)
    b.box(-4.5, -1.7, y0 - 1.5, y0, 0, F - .02, 'concrete')
    b.steps(-4.2, -2.0, y0 - 1.5, F - .02, 2)
    # garage
    gx0, gx1, gy0, gy1 = 3.0, 9.2, -3.4, 3.4
    g = shell(b, gx0, gx1, gy0, gy1, .08, 2.95, 'siding', gx=.5 * 3.4, front=[(3.1, .02, 4.88, 2.2, 'garage')], right=[W(3.4, 1.05, .9, 1.2)], back=[(4.9, .02, .95, 2.1, 'door', {})], mats={'front': 'brick'})
    b.gable(gx0, gx1, gy0, gy1, 2.95, .5, ends=(0, 1))
    corners(b, gx0, gx1, gy0, gy1, .08, 2.95, 'c')
    b.lantern(g[0], .33, 1.85)
    b.lantern(g[0], 5.87, 1.85)
    b.chimney(x0 - .55, x0, -.7, .8, 0, z2 + 3.1)


def ranch(b):
    """Long, low brick ranch with a hip roof and a picture window."""
    x0, x1, y0, y1 = -9.0, 9.0, -4.0, 4.0
    z = F + 2.6
    base(b, x0, 3.2, y0, y1)
    w = shell(b, x0, 3.2, y0, y1, F, z, 'brick', front=[W(1.6, 1.0, 1.0, 1.15, grid=(2, 2), shutters=True), W(4.1, 1.0, 1.0, 1.15, grid=(2, 2), shutters=True), W(7.55, .55, 2.9, 1.65, units=3, grid=None, style='fixed'), (10.7, 0, 1.5, 2.1, 'door', dict(side=.27))],
              left=[W(2.2, 1.0, 1.2, 1.1, units=2, grid=None), W(5.8, 1.0, 1.2, 1.1, units=2, grid=None)], back=[(3.2, .02, 2.4, 2.1, 'slider'), W(6.4, 1.1, 1.4, 1.0, units=2), W(9, 1.0), W(11, 1.0)])
    g = shell(b, 3.2, x1, y0 - 1.2, y1, .08, z, 'brick', front=[(2.9, .02, 4.88, 2.2, 'garage')], right=[W(4.2, 1.2, .9, 1.1)], back=[(1.6, .02, .95, 2.1, 'door', {})])
    b.hip(x0, x1, y0, y1, z, .36, oh=.6)
    b.gable(3.2, x1, y0 - 1.2, .2, z, .36, axis='y', oh=.6, rake=.45, ends=(1, 0), down=False)
    import arch
    f = arch.Wall(b, (3.2, y0 - 1.2), (x1, y0 - 1.2), z)
    b.poly([f.p(0, 0), f.p(5.8, 0), f.p(2.9, .36 * 2.9)], 'siding2')
    b.box(.6, 3.2, y0 - 1.5, y0, 0, F - .02, 'concrete')
    b.steps(.8, 3.0, y0 - 1.5, F - .02, 1, .35)
    b.column(.75, y0 - 1.2, F - .02, z + .02, .06, True)
    b.box(.55, 3.2, y0 - 1.35, y0 - 1.05, z - .02, z + .18, 'trim')
    b.poly([(.3, y0 - 1.55, z + .2), (3.2, y0 - 1.55, z + .2), (3.2, y0 + .6, z + .92), (.3, y0 + .6, z + .92)], 'roof')
    b.poly([(.3, y0 - 1.55, z + .03), (3.2, y0 - 1.55, z + .03), (3.2, y0 - 1.55, z + .2), (.3, y0 - 1.55, z + .2)], 'trim')
    b.poly([(.3, y0 + .6, z + .03), (.3, y0 - 1.55, z + .03), (.3, y0 - 1.55, z + .2), (.3, y0 + .6, z + .92)], 'trim')
    b.poly([(.3, y0 + .2, z + .03), (3.2, y0 + .2, z + .03), (3.2, y0 - 1.55, z + .03), (.3, y0 - 1.55, z + .03)], 'trim')
    b.lantern(w[0], 9.65, 1.7)
    b.lantern(g[0], .22, 1.95)
    b.lantern(g[0], 5.58, 1.95)
    b.chimney(-3.6, -2.4, 1.2, 2.0, 2.5, z + 2.5)


def split_level(b):
    """1960s split level: living room in the middle, bedrooms over the garage on the right."""
    x0, xm, x1, y0, y1 = -7.6, .4, 7.6, -3.9, 3.9
    zl = F + 2.65
    base(b, x0, xm, y0, y1)
    w = shell(b, x0, xm, y0, y1, F, zl, 'siding', gx=.36 * 3.9, mats={'front': 'brick'}, front=[W(2.6, .5, 3.0, 1.7, units=3, grid=None, style='fixed'), (6.4, 0, 1.45, 2.1, 'door', dict(side=.25))],
              left=[W(2.4, .9), W(5.4, .9)], back=[(5.6, .02, 2.4, 2.1, 'slider'), W(2.2, 1.05, 1.5, 1.1, units=2)])
    b.gable(x0, xm, y0, y1, zl, .36, oh=.5, ends=(1, 0))
    b.corner(x0, y1, F, zl, -1, 1)
    # tall part
    zg, zu = 2.55, 5.25
    g = shell(b, xm, x1, y0 - .9, y1, .08, zg, 'brick', front=[(4.35, .02, 4.6, 2.12, 'garage'), W(1.0, .95, .9, 1.1, grid=(2, 2))], right=[W(4.4, 1.1, 1.3, .9, units=2, grid=None)], back=[W(3.4, .95, 1.8, 1.1, units=2, grid=None)])
    f = .45
    b.box(xm, x1, y0 - .9 - f, y1, zg, zg + .16, 'trim')
    shell(b, xm, x1, y0 - .9 - f, y1, zg + .16, zu, 'siding', gx=.36 * (y1 - y0 + .9 + f) / 2, front=[W(1.85, .75, 1.5, 1.3, units=2, grid=(2, 2), shutters=True), W(5.35, .75, 1.5, 1.3, units=2, grid=(2, 2), shutters=True)],
          right=[W(2.6, .8), W(6.4, .8)], back=[W(1.8, .8), W(3.7, 1.2, .8, .8, grid=None), W(5.5, .8)], left=[W(1.7, 1.5, .8, .8, grid=None)])
    corners(b, xm, x1, y0 - .9 - f, y1, zg + .16, zu)
    b.gable(xm, x1, y0 - .9 - f, y1, zu, .36, oh=.45)
    b.box(-2.1, xm, y0 - 1.4, y0, 0, F - .02, 'concrete')
    b.steps(-2.0, .2, y0 - 1.4, F - .02, 1, .35)
    b.lantern(w[0], 5.42, 1.7)
    b.lantern(g[0], 6.95, 1.85)
    b.chimney(-4.6, -3.5, 1.0, 1.8, 2.4, zl + 2.5)


def georgian(b):
    """Two-storey brick Georgian: hip roof, columned portico."""
    x0, x1, y0, y1 = -6.6, 6.6, -4.8, 4.8
    z1, z2 = F + 3.0, F + 5.95
    base(b, x0, x1, y0, y1, F + .1)
    sh = dict(shutters=True, lintel=True, grid=(3, 2))
    us = (1.6, 4.1, 9.1, 11.6)
    w = shell(b, x0, x1, y0, y1, F, z1, 'brick', front=[W(u, .65, 1.1, 1.8, **sh) for u in us] + [(6.6, 0, 1.95, 2.55, 'door', dict(side=.45, transom=.38))],
              left=[W(2.4, .65, 1.05, 1.8, lintel=True), W(7.2, .65, 1.05, 1.8, lintel=True)], right=[W(2.4, .65, 1.05, 1.8, lintel=True), W(7.2, .65, 1.05, 1.8, lintel=True)],
              back=[(6.6, .02, 2.6, 2.15, 'slider'), W(2.4, .65, 1.9, 1.7, units=2), W(10.8, 1.0, 1.6, 1.3, units=2)])
    b.box(x0 - .03, x1 + .03, y0 - .03, y1 + .03, z1, z1 + .13, 'concrete')
    shell(b, x0, x1, y0, y1, z1 + .13, z2, 'brick', front=[W(u, .7, 1.05, 1.55, **sh) for u in us + (6.6,)], left=[W(2.4, .7, lintel=True), W(7.2, .7, lintel=True)], right=[W(2.4, .7, lintel=True), W(7.2, .7, lintel=True)],
          back=[W(u, .7, lintel=True) for u in (1.8, 4.9, 8.3, 11.4)])
    b.box(x0 - .06, x1 + .06, y0 - .06, y1 + .06, z2 - .32, z2 + .03, 'trim')
    import arch
    if not arch.LOW:
        for i in range(56):
            x = x0 + .05 + i * (x1 - x0 - .1) / 55
            b.box(x - .055, x + .055, y0 - .17, y0 - .06, z2 - .12, z2 + .03, 'trim')
    b.hip(x0, x1, y0, y1, z2, .58, oh=.5)
    # portico
    py = y0 - 1.7
    b.box(-1.75, 1.75, py - .1, y0, 0, F - .02, 'concrete')
    b.steps(-1.45, 1.45, py - .1, F - .02, 2)
    zp = F + 2.75
    for x in (-1.45, 1.45):
        b.column(x, py + .15, F - .02, zp, .14)
        b.box(x - .1, x + .1, y0 - .06, y0, F, zp, 'trim')
    b.box(-1.65, 1.65, py - .05, y0, zp, zp + .3, 'trim')
    b.gable(-1.65, 1.65, py - .05, y0, zp + .3, .5, axis='y', oh=.16, rake=.14, t=.1, ends=(1, 0), down=False, gut=False)
    b.poly([(-1.65, py - .05, zp + .3), (1.65, py - .05, zp + .3), (0, py - .05, zp + .3 + .825)], 'trim')
    b.lantern(w[0], 5.3, 1.85)
    b.lantern(w[0], 7.9, 1.85)
    for s in (-1, 1):
        b.chimney(min(s * 6.6, s * 7.05), max(s * 6.6, s * 7.05), -.7, .7, 0, z2 + 3.4)


def cape_cod(b):
    """Storey and a half with a steep roof and two dormers."""
    x0, x1, y0, y1 = -5.6, 5.6, -4.1, 4.1
    z, p = F + 2.6, .95
    base(b, x0, x1, y0, y1)
    sh = dict(shutters=True, grid=(3, 2))
    w = shell(b, x0, x1, y0, y1, F, z, 'siding', gx=p * 4.1, front=[W(1.7, .7, 1.0, 1.5, **sh), W(3.7, .7, 1.0, 1.5, **sh), (5.6, 0, 1.0, 2.1, 'door', dict(surround=True)), W(7.5, .7, 1.0, 1.5, **sh), W(9.5, .7, 1.0, 1.5, **sh)],
              left=[W(2.2, .7), W(6.0, .7)], right=[W(2.2, .7), W(6.0, .7)], back=[(3.4, .02, 2.2, 2.1, 'slider'), W(7.2, 1.0, 1.4, 1.1, units=2), W(9.7, .7)])
    corners(b, x0, x1, y0, y1, F, z)
    # upstairs windows in the gable ends stand just proud of the wall
    for a, c in (((x1, y0), (x1, y1)), ((x0, y1), (x0, y0))):
        b.wall((a[0] + (.03 if a[0] > 0 else -.03), a[1] * .22), (c[0] + (.03 if a[0] > 0 else -.03), c[1] * .22), z + .55, z + 2.15, 'siding', [W(.902, .1, .95, 1.4)], depth=.03)
    b.gable(x0, x1, y0, y1, z, p, oh=.28, rake=.2)
    for x in (-2.9, 2.9):
        yf, zd = y0 + .75, z + 2.05
        b.wall((x - .8, yf), (x + .8, yf), z + .45, zd, 'siding', [W(.8, .38, .85, 1.12, grid=(3, 2))], gable=.72 * .8)
        b.wall((x + .8, yf), (x + .8, yf + 2.2), z + .3, zd, 'siding')
        b.wall((x - .8, yf + 2.2), (x - .8, yf), z + .3, zd, 'siding')
        b.gable(x - .8, x + .8, yf, yf + 2.6, zd, .72, axis='y', oh=.14, rake=.16, t=.09, ends=(1, 0), down=False, gut=False)
        corners(b, x - .8, x + .8, yf, yf, z + .45, zd, 'ab')
    b.box(-1.2, 1.2, y0 - 1.3, y0, 0, F - .02, 'concrete')
    b.steps(-1.0, 1.0, y0 - 1.3, F - .02, 2)
    b.lantern(w[0], 4.5, 1.7)
    b.chimney(-.5, .6, -.4, .4, z + 2.6, z + 5.1)


def farmhouse(b):
    """New-build modern farmhouse with a full front porch and a gabled wing."""
    x0, x1, y0, y1 = -8.6, 2.6, -3.6, 5.2
    z1, z2 = F + 2.95, F + 5.75
    base(b, x0, x1, y0, y1)
    gr = dict(grid=(2, 1))
    w = shell(b, x0, x1, y0, y1, F, z1 + .02, 'siding', front=[W(2.0, .5, 1.9, 1.95, units=2, **gr), (5.0, 0, 1.75, 2.5, 'door', dict(side=.36, transom=.36, glazed=True)), W(8.8, .5, 2.7, 1.95, units=3, **gr)],
              left=[W(2.4, .6, 1.0, 1.8, **gr), W(6.4, .6, 1.0, 1.8, **gr)], back=[(3.0, .02, 3.0, 2.2, 'slider'), W(7.0, 1.0, 1.8, 1.3, units=2, **gr), W(9.8, .6, 1.0, 1.8, **gr)])
    shell(b, x0, x1, y0, y1, z1, z2, 'siding', gx=.62 * 4.4, front=[W(2.0, .75, 1.7, 1.5, units=2, **gr), W(5.0, .75, .9, 1.5, **gr), W(8.8, .75, 1.7, 1.5, units=2, **gr)],
          left=[W(2.4, .7, **gr), W(6.4, .7, **gr)], right=[W(6.8, .7, **gr)], back=[W(u, .7, **gr) for u in (2, 5, 9)])
    corners(b, x0, x1, y0, y1, F, z2, 'ad')
    b.gable(x0, x1, y0, y1, z2, .62, oh=.35, rake=.3)
    # porch
    py = y0 - 2.1
    b.box(x0, x1, py, y0, 0, F - .02, 'concrete')
    b.steps(-4.75, -2.45, py, F - .02, 2)
    zp = F + 2.55
    n = 5
    for i in range(n):
        b.column(x0 + .16 + (x1 - x0 - .32) * i / (n - 1), py + .16, F - .02, zp, .10, True)
    b.box(x0, x1, py + .04, py + .28, zp, zp + .26, 'trim')
    zt = zp + .30
    b.poly([(x0 - .2, py - .3, zt + .1), (x1, py - .3, zt + .1), (x1, y0, zt + .82), (x0 - .2, y0, zt + .82)], 'metal')
    b.poly([(x0 - .2, y0, zt - .02), (x1, y0, zt - .02), (x1, py - .3, zt - .02), (x0 - .2, py - .3, zt - .02)], 'trim')
    b.poly([(x0 - .2, py - .3, zt - .02), (x1, py - .3, zt - .02), (x1, py - .3, zt + .1), (x0 - .2, py - .3, zt + .1)], 'trim')
    b.poly([(x0 - .2, y0, zt - .02), (x0 - .2, py - .3, zt - .02), (x0 - .2, py - .3, zt + .1), (x0 - .2, y0, zt + .82)], 'siding')
    import arch
    if not arch.LOW:
        k = int((x1 - x0) / .42)
        for i in range(k + 1):                      # standing seams
            x = x0 - .18 + i * (x1 - x0 + .16) / k
            for dx, fl in ((-.012, 1), (.012, 0)):
                q = [(x + dx, py - .3, zt + .1), (x + dx, y0, zt + .82), (x + dx, y0, zt + .86), (x + dx, py - .3, zt + .14)]
                b.poly(q if not fl else q[::-1], 'metal')
            b.poly([(x - .012, py - .3, zt + .14), (x + .012, py - .3, zt + .14), (x + .012, y0, zt + .86), (x - .012, y0, zt + .86)], 'metal')
        xs = [x0 + .16 + (x1 - x0 - .32) * i / (n - 1) for i in range(n)]
        for i in (0, 2, 3):
            b.railing((xs[i] + .1, py + .16), (xs[i + 1] - .1, py + .16), F - .02)
    # garage wing
    gx0, gx1, gy0, gy1 = 2.6, 8.8, -6.4, 2.8
    zg = 3.15
    g = shell(b, gx0, gx1, gy0, gy1, .08, 5.55, 'siding', gy=0, front=[(3.1, .02, 4.88, 2.35, 'garage'), W(3.1, 3.6, 1.9, 1.35, units=2, **gr)], right=[W(3, 1.0, 1.0, 1.4, **gr), W(7, 1.0, 1.0, 1.4, **gr), W(4.6, 3.5, .95, 1.35, **gr)], back=[(5, .02, .95, 2.1, 'door', {})], left=[])
    f = arch.Wall(b, (gx0, gy0), (gx1, gy0), 5.55)
    b.poly([f.p(0, 0), f.p(6.2, 0), f.p(3.1, .85 * 3.1)], 'siding2')
    f = arch.Wall(b, (gx1, gy1), (gx0, gy1), 5.55)
    b.poly([f.p(0, 0), f.p(6.2, 0), f.p(3.1, .85 * 3.1)], 'siding')
    b.box(gx0 - .03, gx1 + .03, gy0 - .03, gy0 + .1, 5.47, 5.65, 'trim')
    corners(b, gx0, gx1, gy0, gy1, .08, 5.55)
    b.gable(gx0, gx1, gy0, gy1, 5.55, .85, axis='y', oh=.3, rake=.3)
    b.lantern(g[0], .33, 1.95)
    b.lantern(g[0], 5.87, 1.95)
    b.lantern(w[0], 3.8, 1.8)
    b.lantern(w[0], 6.2, 1.8)
    b.chimney(-6.6, -5.4, 2.2, 3.2, z2 + .5, z2 + 4.0, 'stone')


def townhomes(b):
    """Row of four townhouses with garages in front."""
    n, u, y0, y1 = 4, 6.4, -5.2, 5.2
    X = -n * u / 2
    z1, z2 = 2.95, 5.85
    base(b, X, -X, y0 + .8, y1, .3)
    import arch
    for i in range(n):
        x0 = X + i * u
        fl = i % 2                                   # mirrored pairs
        m = lambda c: u - c if fl else c
        mt = 'brick' if i in (0, 3) else 'stone'
        g = b.wall((x0, y0), (x0 + u, y0), .08, z1, mt, sorted([(m(4.05), .02, 4.1, 2.2, 'garage', dict(cols=8)), (m(1.0), .02, 1.0, 2.15, 'door', {})]))
        b.lantern(g, m(1.75), 1.8)
        front = y0 - (.5 if i % 2 == 0 else 0)
        b.wall((x0, front), (x0 + u, front), z1 + .14, z2, 'siding2' if i % 2 else 'siding', sorted([W(m(1.35), .7, .95, 1.4), W(m(4.3), .6, 1.9, 1.5, units=2)]), gable=0)
        b.box(x0, x0 + u, front, y0 + .1, z1, z1 + .14, 'trim')
        if front < y0:
            b.wall((x0, y0), (x0, front), z1 + .14, z2, 'siding')
            b.wall((x0 + u, front), (x0 + u, y0), z1 + .14, z2, 'siding')
            f = arch.Wall(b, (x0, front), (x0 + u, front), z2)
            b.poly([f.p(0, 0), f.p(u, 0), f.p(u / 2, .7 * u / 2)], 'siding2')
            b.gable(x0, x0 + u, front, 0, z2, .7, axis='y', oh=.22, rake=.25, ends=(1, 0), down=False, gut=False)
        corners(b, x0, x0 + u, front, y1, z1 + .14, z2, 'ab')
        b.wall((x0 + u, y1), (x0, y1), .3, z2, 'siding', [(m(2.0), .02, 2.2, 2.1, 'slider'), W(m(4.8), 1.0, 1.2, 1.2, units=2), W(m(1.6), 3.4), W(m(4.6), 3.4, 1.6, 1.4, units=2)])
        b.box(x0 + (u - 2.0 if fl else 0), x0 + (u if fl else 2.0), y0 - 1.2, y0, 0, .09, 'concrete')
        if i:
            b.box(x0 - .05, x0 + .05, y1, y1 + 2.4, 0, 1.8, 'trim')
    b.wall((-X, y0), (-X, y1), .08, z2, 'siding', [W(3, 3.6), W(7, 3.6), W(5, .9)], gable=.5 * 5.2)
    b.wall((X, y1), (X, y0), .08, z2, 'siding', [W(3, 3.6), W(7, 3.6), W(5, .9)], gable=.5 * 5.2)
    b.gable(X, -X, y0, y1, z2, .5)


ALL = dict(colonial=colonial, ranch=ranch, split_level=split_level, georgian=georgian, cape_cod=cape_cod, farmhouse=farmhouse, townhomes=townhomes)
