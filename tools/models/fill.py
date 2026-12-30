"""Cleans baked light: hidden texels (behind mouldings, under trim) take the colour of the visible surface beside them,
then every island spreads outward so distance blending never picks up black or a stray colour."""
import numpy as np


def grow(img, ok, room, steps):
    """Spread ok texels into room, one texel ring a step. Only the rim is touched, so it stays quick at 4096."""
    h, w = ok.shape
    P = np.zeros((h + 2, w + 2), bool)                # one empty row and column round the edge
    P[1:-1, 1:-1] = ok
    F = np.zeros_like(P)
    F[1:-1, 1:-1] = room & ~ok
    I = np.zeros((h + 2, w + 2, 3), 'f')
    I[1:-1, 1:-1] = img
    p, f, c = P.ravel(), F.ravel(), I.reshape(-1, 3)
    near = (1, -1, w + 2, -w - 2)
    todo = np.flatnonzero(F & (np.roll(P, 1, 0) | np.roll(P, -1, 0) | np.roll(P, 1, 1) | np.roll(P, -1, 1)))
    for _ in range(steps):
        if not len(todo):
            break
        s, k = np.zeros((len(todo), 3), 'f'), np.zeros(len(todo), 'f')
        for d in near:
            q = p[todo + d]
            k += q
            s += c[todo + d] * q[:, None]
        c[todo] = s / k[:, None]
        p[todo], f[todo] = True, False
        n = np.unique(np.concatenate([todo + d for d in near]))
        todo = n[f[n]]
    return I[1:-1, 1:-1].copy(), P[1:-1, 1:-1].copy()


def rest(img, ok):
    """What is still empty gets a soft average from a smaller copy."""
    if ok.all() or min(ok.shape) < 4:
        img[~ok] = img[ok].mean(0) if ok.any() else 0
        return img
    h, w = ok.shape[0] // 2, ok.shape[1] // 2
    k = ok.astype('f').reshape(h, 2, w, 2).sum((1, 3))
    s = (img * ok[..., None]).reshape(h, 2, w, 2, 3).sum((1, 3)) / np.maximum(k, 1)[..., None]
    s = rest(s, k > 0)
    img[~ok] = np.repeat(np.repeat(s, 2, 0), 2, 1)[~ok]
    return img


def near(m, r):
    """m widened by r texels."""
    m = m.copy()
    for _ in range(r):
        a = m.copy()
        a[1:] |= m[:-1]
        a[:-1] |= m[1:]
        a[:, 1:] |= m[:, :-1]
        a[:, :-1] |= m[:, 1:]
        m = a
    return m


def spread(a, r, f):
    for _ in range(r):
        b = a.copy()
        f(b[1:], a[:-1], out=b[1:])
        f(b[:-1], a[1:], out=b[:-1])
        f(b[:, 1:], a[:, :-1], out=b[:, 1:])
        f(b[:, :-1], a[:, 1:], out=b[:, :-1])
        a = b
    return a


def closed(a, cover, r):
    """a without its dark lines thinner than 2 r texels."""
    return spread(np.where(cover, spread(np.where(cover, a, 0), r, np.maximum), 1e9).astype('f'), r, np.minimum)


def clean(img, cover, seen, gap, rim=4, albedo=None):
    lum = np.array([.2126, .7152, .0722], 'f')
    if albedo is not None:                             # black although near open space: the wall just behind the edge of a frame
        al = albedo @ lum
        sh = (img @ lum) / np.maximum(al, .02)
        seen = seen & ~((al > .3) & (sh < .04 * np.median(sh[cover & seen & (al > .3)])))
    hidden = cover & ~seen
    edge = cover & seen & near(hidden, rim)            # half covered texels: nearly black, and seen as a thin line from afar
    g, ok = grow(img, cover & seen & ~edge, cover, 40)
    dark = edge & ok & ((img @ lum) < .8 * (g @ lum))
    a = img.copy()
    a[dark] = g[dark] * .88                            # keeps a hint of the contact shadow
    if albedo is not None:                             # black slits on a pale surface: a soft line instead, they flicker from afar
        al = albedo @ lum
        sh = (a @ lum) / np.maximum(al, .02)
        thin = cover & (al > .3) & (al > .85 * closed(al, cover, 5)) & (sh < .6 * closed(sh, cover, 5))
        g, ok = grow(a, cover & seen & ~near(thin, 1), cover, 12)
        thin &= ok
        a[thin] = np.maximum(a[thin], g[thin] * .6)
        # slivers with a scrap of texture of their own, squeezed between two parts: nothing bright beside them to copy
        core = spread(cover.astype('f'), 7, np.minimum) > 0
        sliver = cover & ~near(core, 9) & (al > .3)
        mid = np.median(sh[cover & seen & (al > .3)])
        k = sliver & (sh < .4 * mid)
        a[k] = albedo[k] * mid * .55
    b, ok = grow(a, cover & seen, cover, 40)
    b, ok = grow(b, ok, hidden, 200)                   # walls run on behind frames and cabinets: their edge shows as a hairline at the corner
    b[cover & ~ok] = img[cover & ~ok]                  # a deep groove with nothing visible beside it keeps its own colour
    a, ok = grow(b, cover, ~cover, gap)
    return rest(a, ok)
