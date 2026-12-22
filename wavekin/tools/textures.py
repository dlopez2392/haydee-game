"""Builds the two tileable utility textures. Run: python3 tools/textures.py

caustic.jpg  light focused by a wavy surface, found by refracting 16 million photons through it
water.png    R,G = small-wave slope, B = foam lace
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "assets")
rng = np.random.default_rng(3)


def waves(n, lo, hi, power, seed):
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n, 1 / n)
    k = np.hypot(*np.meshgrid(f, f))
    a = np.where((k >= lo) & (k <= hi), np.maximum(k, 1.0) ** -power, 0)
    h = np.fft.ifft2(a * np.exp(2j * np.pi * r.random((n, n)))).real
    return h / h.std()


def slope(h):
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2


def bilinear(img, x, y):
    n = img.shape[0]; i, j = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - i, y - j
    g = lambda a, b: img[(j + b) % n, (i + a) % n]
    return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy


N = 512
h = waves(N, 2, 9, 1.3, 5)
sx, sy = slope(h)
acc = np.zeros(N * N)
for _ in range(16):
    x, y = rng.random((2, 1_000_000)) * N
    for focus, w in ((330, 1.0),):
        u = (x + bilinear(sx, x, y) * focus) % N; v = (y + bilinear(sy, x, y) * focus) % N
        acc += np.bincount(v.astype(int) % N * N + u.astype(int) % N, minlength=N * N) * w
c = acc.reshape(N, N) / acc.mean()
f = np.fft.fftfreq(N)
c = np.fft.ifft2(np.fft.fft2(c) * np.exp(-(np.hypot(*np.meshgrid(f, f)) ** 2) * 14)).real
c = np.clip(c / 5.0, 0, 1) ** .75
Image.fromarray((c * 255).astype("uint8")).save(os.path.join(OUT, "caustic.jpg"), quality=88)

h = waves(N, 3, 60, 1.55, 8)
sx, sy = slope(h); k = 3.2 * max(sx.std(), sy.std())
# foam: distance between nearest and second-nearest feature points gives a lace of cell walls
def lace(cells, seed):
    r = np.random.default_rng(seed); p = r.random((cells * cells, 2)); p = (p + np.stack(np.meshgrid(range(cells), range(cells)), -1).reshape(-1, 2)) / cells
    g = (np.stack(np.meshgrid(range(N), range(N)), -1) + .5) / N; g = g + np.stack([waves(N, 2, 12, 1.2, seed + 1), waves(N, 2, 12, 1.2, seed + 2)], -1) * .012
    d = np.full((2, N, N), 9.0)
    for q in p:
        e = np.abs(g % 1 - q); e = np.minimum(e, 1 - e); e = np.hypot(e[..., 0], e[..., 1]); d[1] = np.minimum(d[1], np.maximum(d[0], e)); d[0] = np.minimum(d[0], e)
    return 1 - np.clip((d[1] - d[0]) * cells * 2.1, 0, 1)
foam = np.clip(lace(9, 1) ** 1.5 * .8 + lace(21, 5) ** 1.8 * .55, 0, 1)
img = np.stack([np.clip(sx / k * .5 + .5, 0, 1), np.clip(sy / k * .5 + .5, 0, 1), foam], -1)
Image.fromarray((img * 255).astype("uint8")).save(os.path.join(OUT, "water.png"), optimize=True)
Image.fromarray((np.hstack([np.stack([c] * 3, -1), img]) * 255).astype("uint8")).save(os.environ.get("PREVIEW", "/dev/null"), format="PNG")
