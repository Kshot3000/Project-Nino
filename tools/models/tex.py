"""Procedural, seamless PBR textures for the house models. All original, nothing downloaded.
Runs inside Blender (numpy + bpy image saving). Colour maps that the site may recolour are near white."""
import os
import numpy as np
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'tex')


def noise(n, cells, seed, octaves=4, aspect=1):
    """Tileable value noise, 0..1. aspect > 1 stretches it along x."""
    rng = np.random.default_rng(seed)
    out, amp, tot = np.zeros((n, n)), 1., 0.
    for o in range(octaves):
        cy = cells * 2 ** o
        cx = max(1, int(cy / aspect))
        if cy > n:
            break
        g = rng.random((cy, cx))
        y, x = np.arange(n) * cy / n, np.arange(n) * cx / n
        yi, xi = y.astype(int), x.astype(int)
        fy, fx = y - yi, x - xi
        fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None]
        a, b = g[yi][:, xi], g[yi][:, (xi + 1) % cx]
        c, d = g[(yi + 1) % cy][:, xi], g[(yi + 1) % cy][:, (xi + 1) % cx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp
        amp *= .5
    return out / tot


def normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    v = np.stack([-dx, -dy, np.ones_like(h)], -1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True) * .5 + .5


def save(name, rgb):
    """rgb: HxWx3 in 0..1, row 0 is the BOTTOM of the picture (v = 0)."""
    n = rgb.shape[0]
    px = np.ones((n, n, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    im = bpy.data.images.new(name, n, n, alpha=False)
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = os.path.join(OUT, name + '.png')
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)


def put(name, col, h, strength, rough):
    save(name + '_c', col)
    save(name + '_n', normal(h, strength))
    r = np.zeros(col.shape)
    r[..., 0] = 1
    r[..., 1] = rough
    save(name + '_r', r)


def grey(a):
    return np.repeat(a[..., None], 3, -1)


def siding(n=512, laps=8):
    y = np.arange(n) * laps / n
    f = (y % 1)[:, None] * np.ones((1, n))
    h = 1 - f                                       # each board leans out at its bottom edge
    line = np.exp(-((f - .985) / .022) ** 2) + np.exp(-(f / .012) ** 2) * .6
    grain = noise(n, 64, 3, 3, aspect=24)
    col = .93 - .30 * line - .05 * np.clip((f - .8) / .2, 0, 1) + (grain - .5) * .05 + (noise(n, 4, 5) - .5) * .05
    put('siding', grey(col), h * 6 + grain * .25, .55, .62 + (grain - .5) * .15)


def shake(n=1024, rows=8):
    rng = np.random.default_rng(8)
    y = np.arange(n) * rows / n
    h, col = np.zeros((n, n)), np.zeros((n, n))
    grain = noise(n, 128, 6, 3)
    xs = np.arange(n) / n
    for r in range(rows):
        w = rng.uniform(.5, 1.4, 10)
        e = np.concatenate([[0], np.cumsum(w) / w.sum()])
        idx = np.clip(np.searchsorted(e, xs, 'right') - 1, 0, 9)
        d = np.minimum(xs - e[idx], e[idx + 1] - xs)
        gap = np.exp(-(d / .0022) ** 2)
        tone = rng.uniform(.84, .98, 10)[idx]
        m = (y.astype(int) == r)
        f = (y[m] % 1)[:, None]
        line = np.exp(-((f - .985) / .025) ** 2)
        col[m] = tone[None] * (1 - .45 * gap[None]) * (1 - .4 * line)
        h[m] = (1 - f) * 7 - gap[None] * 4
    put('shake', grey(col + (grain - .5) * .08), h + grain * .5, .5, np.full((n, n), .75))


def brick(n=1024, cols=6, rows=18):
    rng = np.random.default_rng(1)
    y, x = np.arange(n) * rows / n, np.arange(n) * cols / n
    r = y.astype(int)
    xx = x[None] + (r[:, None] % 2) * .5
    c = xx.astype(int) % cols
    fx, fy = xx % 1, np.repeat((y % 1)[:, None], n, 1)
    wob = (noise(n, 48, 2, 3) - .5) * .012
    dx = np.minimum(fx, 1 - fx) * .2032 + wob * .25
    dy = np.minimum(fy, 1 - fy) * .0677 + wob * .25
    d = np.minimum(dx, dy)
    face = np.clip((d - .0045) / .0028, 0, 1)
    tone = rng.random((rows, cols))[r[:, None], c]
    hue = rng.random((rows, cols))[r[:, None], c]
    a, b, dk = np.array([.56, .31, .25]), np.array([.65, .41, .33]), np.array([.40, .21, .18])
    base = a + (b - a) * tone[..., None]
    base = np.where((hue > .86)[..., None], dk + (a - dk) * tone[..., None] * .6, base)
    speck = noise(n, 128, 4, 3)
    base = base * (1 + (speck[..., None] - .5) * .45) * (1 + (noise(n, 6, 9)[..., None] - .5) * .22)
    mort = np.array([.69, .66, .61]) * (.9 + .2 * noise(n, 200, 7, 2)[..., None])
    col = mort + (base - mort) * face[..., None]
    put('brick', col, face * 5 + speck * 1.6 * face, .5, .86 + (speck - .5) * .12)
    lum = col.mean(-1, keepdims=True)
    save('brickpaint_c', np.clip(.80 + (lum - lum.mean()) * .35, 0, 1) * np.ones((1, 1, 3)))


def roof(n=1024, rows=14):
    """Laminated asphalt shingles, 2 m tile, 143 mm courses."""
    rng = np.random.default_rng(12)
    y, xs = np.arange(n) * rows / n, np.arange(n) / n
    h, col = np.zeros((n, n)), np.zeros((n, n))
    for r in range(rows):
        w = rng.uniform(.5, 1.6, 15)
        e = np.concatenate([[0], np.cumsum(w) / w.sum()])
        roll = rng.random()
        x = (xs + roll) % 1
        idx = np.clip(np.searchsorted(e, x, 'right') - 1, 0, 14)
        up = (idx % 2) * 1.
        up[idx == 14] = 1
        tone = rng.uniform(.80, 1., 15)[idx]
        d = np.minimum(x - e[idx], e[idx + 1] - x)
        m = y.astype(int) == r
        f = (y[m] % 1)[:, None]
        shadow = np.exp(-((1 - f) / .10) ** 2)
        edge = np.exp(-(d / .0016) ** 2)[None]
        col[m] = tone[None] * (.88 + .12 * up[None]) * (1 - .55 * shadow) * (1 - .3 * edge)
        h[m] = (1 - f) * 3 + up[None] * 2.2
    g = np.random.default_rng(5).random((n, n))
    g = (g + np.roll(g, 1, 0) + np.roll(g, 1, 1)) / 3
    col = col * (.72 + .56 * g) * (.90 + .2 * noise(n, 5, 21))
    put('roof', grey(np.clip(col * .95, 0, 1)), h + g * 2, .5, .93 + (g - .5) * .1)


def stone(n=1024, cells=9):
    rng = np.random.default_rng(31)
    ys, xs = np.mgrid[0:n, 0:n] / n * cells
    ys, xs = ys + (noise(n, 12, 32, 3) - .5) * .35, xs + (noise(n, 12, 33, 3) - .5) * .35
    pts = rng.random((cells, cells, 2))
    f1, f2, who = np.full((n, n), 9.), np.full((n, n), 9.), np.zeros((n, n), int)
    cy, cx = np.floor(ys).astype(int), np.floor(xs).astype(int)
    for oy in (-2, -1, 0, 1, 2):
        for ox in (-1, 0, 1):
            gy, gx = (cy + oy) % cells, (cx + ox) % cells
            p = pts[gy, gx]
            d = np.hypot((cy + oy + p[..., 0] - ys) * 1.5, cx + ox + p[..., 1] - xs)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            who = np.where(near, gy * cells + gx, who)
            f1 = np.where(near, d, f1)
    face = np.clip((f2 - f1 - .05) / .10, 0, 1)
    pal = np.array([[.55, .51, .45], [.64, .58, .49], [.46, .45, .43], [.70, .66, .58], [.51, .44, .37]])
    base = pal[rng.integers(0, 5, cells * cells)][who] * rng.uniform(.85, 1.12, cells * cells)[who][..., None]
    s = noise(n, 24, 35, 5)
    base = base * (.72 + .56 * s[..., None])
    col = np.array([.60, .57, .52]) * .85 * (1 - face[..., None]) + base * face[..., None]
    put('stone', col, np.sqrt(face) * 9 + s * 9, .5, .88 + (s - .5) * .15)


def concrete(n=512):
    a, b = noise(n, 4, 41, 6), np.random.default_rng(42).random((n, n))
    col = .62 + (a - .5) * .22 + (b - .5) * .05
    put('concrete', col[..., None] * np.array([1.02, 1., .96]), a * 2 + b * .5, .5, .9 + (a - .5) * .1)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in (siding, shake, brick, roof, stone, concrete):
        f()
        print('made', f.__name__)
