"""Sculpts the game's surface library: ten tileable materials as height fields, turned into normals and cavities.

    python3 tools/materials.py   # writes public/assets/surface.webp, one 512 px tile per material, stacked

Red and green hold the slope, blue holds the height (dark in cracks, bright on ridges).
The order must match SURFACES in blender/geo.py and MAT in src/render/glsl.ts.
"""
import os
import numpy as np
from PIL import Image

N = 512
rng = np.random.default_rng(11)
U, V = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N)
TAU = 2 * np.pi


def norm(h):
    lo, hi = np.percentile(h, [.5, 99.5]); return np.clip((h - lo) / (hi - lo), 0, 1)


def noise(f, slope=1.0, sx=1.0, sy=1.0):
    """Tileable noise: random phases shaped in the frequency domain. sx and sy stretch it."""
    k = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(k * sx, k * sy); r = np.hypot(kx, ky)
    amp = np.where(r > 0, 1 / (1 + (r / f) ** 2) ** (slope + .5), 0)
    return norm(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * amp).real)


def at(h, u, v):
    """Looks a tile up at warped coordinates."""
    x, y = (u % 1) * N, (v % 1) * N; i, j = np.floor(x).astype(int), np.floor(y).astype(int); a, b = x - i, y - j
    g = lambda p, q: h[(j + q) % N, (i + p) % N]
    return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b


def cells(n, jitter=.85, u=U, v=V):
    """Tileable Voronoi on an n by n grid: nearest and second nearest distance (in cells), and a value per cell."""
    p = rng.random((n, n, 2)) * jitter + (1 - jitter) / 2; val = rng.random((n, n)); x, y = u * n, v * n; i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a = np.full(x.shape, 9.0); b = a.copy(); w = np.zeros(x.shape)
    for dj in range(-2, 3):
        for di in range(-2, 3):
            q = p[(j + dj) % n, (i + di) % n]; d = np.hypot(i + di + q[..., 0] - x, j + dj + q[..., 1] - y); m = d < a
            b = np.where(m, a, np.minimum(b, d)); w = np.where(m, val[(j + dj) % n, (i + di) % n], w); a = np.where(m, d, a)
    return a, b, w


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def wood():
    warp = noise(3, 1.4) - .5; k = 6; u = U + warp * .10
    rings = .5 + .5 * np.sin(TAU * (u * k + 1.6 * at(noise(2, 1.5, 1, 4), U, V)))
    grain = at(noise(60, .5, 1, 26), u, V); pores = ss(.60, .78, at(noise(90, .3, 1, 18), u, V))
    d, _, _ = cells(2, .5); knot = np.exp(-(d / .13) ** 2)
    return norm(rings ** 2.2 * .45 + grain * .75 - pores * .55 - knot * .9 + .25 * np.sin(d * 60) * np.exp(-(d / .28) ** 2))


def metal():
    a, b, w = cells(9); dent = np.clip(1 - a * 1.15, 0, 1); scratch = sum(ss(.80, .93, noise(120, .2, *q)) for q in ((1, 34), (30, 1.4)))
    return norm(-ss(0, 1, dent) * .8 + noise(6) * .25 - scratch * .16 - ss(.80, .95, noise(40)) * .30)


def scales():
    n = 8; h = np.full((N, N), -9.0); y = V * n * 2
    for r in range(-2, 3):  # each row laps over the one behind it
        j = np.floor(y) + r; x = U * n + (j % 2) * .5; fx = x - np.floor(x) - .5; fy = (y - j) / 2
        d = np.hypot(fx * 1.0, (fy - .10) * .92); tip = ss(.66, .60, d); z = np.where((d < .66) & (fy > -.4), fy * 1.15 + .30 * np.cos(np.clip(fx * 2.3, -1.5, 1.5)) - .5 * ss(.52, .66, d) + .035 * np.sin(d * 60), -9)
        h = np.maximum(h, np.where(tip > 0, z, -9))
    return norm(np.maximum(h, -.4) + noise(50, .6) * .06)


def skin():
    a, b, w = cells(20); c, d, _ = cells(44)
    return norm(ss(0, .42, b - a) * (.65 + .5 * w) + .30 * ss(0, .4, d - c) + noise(5) * .35)


def stone():
    wu, wv = U + (noise(6) - .5) * .12, V + (noise(6) - .5) * .12; a, b, w = cells(5, 1, wu, wv); c, d, w2 = cells(13, 1, wu, wv); rough = noise(14, .75); fine = noise(90, .35)
    return norm(rough * 1.1 + w * .35 + w2 * .22 + fine * .28 - .75 * ss(.09, 0, b - a) - .32 * ss(.10, 0, d - c) + .16 * np.sin(TAU * (wv * 7 + noise(3) * 1.5)))


def coral():
    a, b, w = cells(15); ring = np.exp(-((a - .30) / .10) ** 2); hole = np.exp(-(a / .17) ** 2); c, d, _ = cells(46)
    return norm(ring * (.8 + .4 * w) - hole * .8 + .28 * ss(0, .5, d - c) + noise(7) * .30)


def shell():
    w = noise(3, 1.4); q = V * 22 + w * 3.2; saw = q - np.floor(q)
    return norm(saw ** 1.6 * .8 + .25 * noise(26, .5, 1, 5) + .22 * np.sin(TAU * (U * 26 + w * 1.2)) - .55 * ss(.80, .92, noise(34)))


def fin():
    q = U * 10 + (noise(2, 1.5) - .5) * .5; f = q - np.floor(q) - .5; rib = np.exp(-(f / .13) ** 2); split = np.exp(-((np.abs(f) - .25 * ss(0, 1, .5 - .5 * np.cos(TAU * V))) / .06) ** 2) * .5
    seg = .5 + .5 * np.cos(TAU * V * 30); return norm(np.maximum(rib * (.85 + .15 * seg), split) + noise(24, .6) * .30)


def ice():
    h = np.zeros((N, N)); a, b, w = cells(6, 1)
    crack = ss(.05, 0, b - a); c, d, w2 = cells(3, 1, U + (noise(4) - .5) * .1, V); frost = noise(110, .3) * noise(8)
    h = w * .7 + a * .35 + w2 * .4 + frost * .55 - crack * .55 - ss(.03, 0, d - c) * .8; return norm(h)


def rope():
    n = 7; q = U * n; s = q - np.floor(q) - .5; dome = np.sqrt(np.clip(1 - (s * 2) ** 2, 0, 1)); t = V * n * 1 + s * .9; strand = np.abs(np.sin(np.pi * t * 2)); fibre = .5 + .5 * np.sin(TAU * (t * 11 + s * 3))
    return norm(dome * .6 + strand ** .6 * .6 + fibre * .13)


LAYERS = [(wood, 5), (metal, 3), (scales, 9), (skin, 6), (stone, 9), (coral, 8), (shell, 6), (fin, 7), (ice, 5), (rope, 9)]
if __name__ == "__main__":
    out = []
    for fn, k in LAYERS:
        h = fn(); gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(1 + gx ** 2 + gy ** 2)
        out.append(np.stack([-gx / l * .5 + .5, -gy / l * .5 + .5, h], -1)); print(f"{fn.__name__:7s} slope {np.hypot(gx, gy).mean():.2f}")
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "assets", "surface.webp")
    Image.fromarray((np.concatenate(out) * 255 + .5).astype("uint8")).save(p, quality=78, method=6, exact=True); print(os.path.getsize(p) // 1024, "kB")
