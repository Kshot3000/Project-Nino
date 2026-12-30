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


def clean(img, cover, seen, gap):
    a, ok = grow(img, cover & seen, cover, 24)
    a[cover & ~ok] = img[cover & ~ok]                  # a deep groove with nothing visible beside it keeps its own colour
    a, ok = grow(a, cover, ~cover, gap)
    return rest(a, ok)
