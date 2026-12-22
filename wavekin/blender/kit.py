"""Builds every WAVEKIN model and packs them into public/assets/kit.json.

    blender -b -P blender/kit.py            # build and pack
    blender -b -P blender/kit.py -- sheet   # also render contact sheets to blender/renders/
    blender -b -P blender/kit.py -- pictures   # build the models that only the menus show

The pack is quantised (16-bit positions, 8-bit normals and colours) and base64-wrapped so it can be
served by any static host.
"""
import base64, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from geo import *

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "assets", "kit.json")
TAU = 2 * math.pi
R = rng.random
KIT = {}
ONLY = set(filter(None, os.environ.get("ONLY", "").split(",")))  # rebuild a few models and merge them into the pack


# what each model is made of, where its parts do not say
MADE = dict(staghorn="coral", fan="coral", tubes="coral", brain="coral", table="coral", anemone="skin", kelp="fin", grass="fin", starfish="coral", boulder="stone", stack="stone", stack2="stone", arch="stone",
            island="stone", spire="stone", column="stone", fallen="stone", gate="stone", crystal="ice", cspire="ice", berg="ice", bigberg="ice", slab="ice", plate="ice", log="plank", urchin="shell", ring="metal",
            star="metal", lily="fin", fish="scales", whale="skin", serpent="scales", barrel="wood", chest="plank", lid="plank", manta="skin", raylet="skin", turtle="skin", puffer="skin", seahorse="skin", octo="skin", drake="scales")


def asset(name, crease=180, ao=True, ground=None, rays=48, reach=None):
    def deco(fn):
        if ONLY and name not in ONLY:
            return fn
        g = fn()
        g.m = np.where(g.m < 0, SURFACES[MADE.get(name, 'none')], g.m); g.w = np.where(g.w < 0, wear(g), g.w)
        a = bake_ao(g, rays=rays, ground=ground, reach=reach) if ao else np.ones(len(g.v))
        KIT[name] = split_normals(g, a, crease)
        print(f"{name:12s} {len(KIT[name][6]):6d} tris  {len(KIT[name][0]):6d} verts")
        return fn
    return deco


# ------------------------------------------------------------------ the hero: a sea-dragon called a kin
def fin(lead, trail, n_vec, thick, nu=12, nv=6, mat=0.0):
    """A lens-section fin between two edge curves. Colour channel B carries the root-to-tip gradient."""
    u = np.linspace(0, 1, nu)
    L, T = np.array([lead(k) for k in u]), np.array([trail(k) for k in u])
    v = np.concatenate([np.linspace(0, 1, nv), np.linspace(1, 0, nv)[1:-1]])
    side = np.concatenate([np.ones(nv), -np.ones(nv - 2)])
    lens = np.sin(np.pi * np.clip(v, 0, 1) ** .7) * side
    n_vec = np.asarray(n_vec, float)
    pts = L[:, None] * (1 - v[None, :, None]) + T[:, None] * v[None, :, None]
    pts = pts + n_vec * (thick * (1 - .85 * u)[:, None] * lens[None])[..., None]
    g = grid(pts, cap0=True, cap1=True)
    k = np.concatenate([np.repeat(u, len(v)), [0, 1]])
    g.c = np.stack([np.zeros(len(k)), np.zeros(len(k)), k], 1)
    g.s[:] = mat
    return g


def bez(*p):
    p = [np.array(q, float) for q in p]
    def f(t):
        q = p
        while len(q) > 1:
            q = [a * (1 - t) + b * t for a, b in zip(q, q[1:])]
        return q[0]
    return f


def kin(rings, segs, chub=1.0, finres=(12, 6), eye=1.0):
    z = np.array([-1.18, -1.15, -1.06, -.92, -.72, -.45, -.12, .22, .52, .80, 1.02, 1.18])
    w = np.array([.02, .13, .27, .39, .46, .455, .40, .315, .22, .135, .085, .06]) * chub
    h = np.array([.02, .10, .22, .33, .415, .425, .385, .305, .215, .14, .095, .06]) * chub
    y = np.array([-.05, -.05, -.035, -.01, .02, .03, .02, 0, 0, .005, .01, .01])
    t = np.linspace(0, 1, rings)
    zz = -1.18 + 2.36 * (t * .8 + .2 * t * t)
    def sm(vals):
        # Catmull-Rom through the control sections
        out = []
        for q in zz:
            i = int(np.clip(np.searchsorted(z, q) - 1, 0, len(z) - 2)); f = (q - z[i]) / (z[i + 1] - z[i])
            a, b, c, d = vals[max(i - 1, 0)], vals[i], vals[i + 1], vals[min(i + 2, len(z) - 1)]
            out.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
        return np.maximum(np.array(out), .001) if vals is not y else np.array(out)
    W, H, Y = sm(w), sm(h), sm(y)
    a = -np.linspace(0, TAU, segs, endpoint=False)
    pts = [[(W[i] * math.copysign(abs(math.cos(q)) ** .92, math.cos(q)),
             Y[i] + H[i] * (math.sin(q) if math.sin(q) > 0 else .88 * math.sin(q)), zz[i]) for q in a] for i in range(rings)]
    body = grid(pts, cap0=True, cap1=True)
    n = body.normals()
    body.c = np.stack([ss(-.25, .45, n[:, 1]), np.zeros(len(n)), np.zeros(len(n))], 1)
    parts = [body]
    nu, nv = finres
    for s in (-1, 1):
        # wing-like pectorals: the silhouette players see from behind
        parts.append(fin(bez((s * .34, -.06, -.52), (s * .95, .02, -.66), (s * 1.42, .06, -.20), (s * 1.62, .05, .42)),
                         bez((s * .34, -.06, .10), (s * .70, -.02, .06), (s * 1.12, .02, .16), (s * 1.62, .05, .46)),
                         (0, 1, 0), .062, nu, nv))
        # small pelvic fins
        parts.append(fin(bez((s * .17, -.08, .42), (s * .38, -.13, .46), (s * .52, -.17, .82)),
                         bez((s * .13, -.08, .66), (s * .30, -.12, .72), (s * .52, -.17, .86)), (0, 1, 0), .03, max(4, nu // 2), nv))
        # tail fluke
        parts.append(fin(bez((s * .02, .01, 1.02), (s * .42, .02, 1.12), (s * .74, .04, 1.42), (s * .84, .05, 1.78)),
                         bez((s * .0, .01, 1.30), (s * .22, .01, 1.38), (s * .50, .03, 1.50), (s * .84, .05, 1.82)), (0, 1, 0), .042, nu, nv))
        # three feathered gill-frills behind the head
        for k, (ang, ln) in enumerate([(1.05, .60), (.55, .72), (.08, .56)]):
            c, q = math.cos(ang), math.sin(ang)
            b = np.array([s * .37 * c, .04 + .34 * q, -.62 + .05 * k]) * [chub, chub, 1]
            d = np.array([s * c * .72, q * .72 + .10, .62]) * ln
            parts.append(fin(bez(b, b + d * .5 + [0, .10, -.10], b + d + [0, .02, .14]),
                             bez(b + [0, 0, .17], b + d * .45 + [0, -.04, .20], b + d + [0, 0, .17]),
                             (-s * q, c, 0), .034, max(5, nu * 2 // 3), max(4, nv - 1)))
        # eyes: white, iris/pupil handled by the shader from the local position stored in colour
        e = ico(3 if rings > 30 else 2, .148 * eye)
        loc = e.v / (.148 * eye)
        e.c = loc * .5 + .5
        e.s[:] = 1.0
        e.scale(.72, 1.06, 1.0).rot("y", -s * .38).move(s * .335 * chub, .10, -.86)
        parts.append(e)
    # dorsal crest
    parts.append(fin(bez((0, .36 * chub, -.42), (0, .62, -.30), (0, .80, .12), (0, .74, .46)),
                     bez((0, .27 * chub, .30), (0, .36, .30), (0, .50, .34), (0, .74, .50)), (1, 0, 0), .040, nu, nv))
    return join(*parts)


asset("kin", rays=40, reach=.7)(lambda: kin(52, 36, 1.0, (16, 8), 1.24))
asset("kinlet", rays=24, reach=.7)(lambda: kin(20, 16, 1.16, (6, 4), 1.35))


# ------------------------------------------------------------------ corals and plants (white-ish: tinted per instance)
def branching():
    parts = []
    def grow(p, d, r, depth):
        n = 5
        path = [p]
        for _ in range(n - 1):
            d = d + (R(3) - .5) * .34 + np.array([0, .10, 0]); d /= np.linalg.norm(d)
            path.append(path[-1] + d * (.13 + .05 * depth))
        t = tube(path, np.linspace(r, r * .72, n), sides=6 if depth > 1 else 5)
        k = t.v[:, 1]
        parts.append(t)
        if depth == 0:
            return
        for _ in range(2 if R() < .6 else 3):
            a = R() * TAU
            grow(path[-1], d * .75 + np.array([math.cos(a), .25, math.sin(a)]) * .7, r * .70, depth - 1)
    for a in np.linspace(0, TAU, 4, endpoint=False):
        grow(np.array([math.cos(a) * .12, 0, math.sin(a) * .12]), np.array([math.cos(a) * .7, 1, math.sin(a) * .7]), .115, 3)
    g = join(*parts)
    h = g.v[:, 1] / g.v[:, 1].max()
    g.c = mix((.42, .42, .50), (1, 1, 1), ss(0, .55, h)); g.c = mix(g.c, (1.0, .98, .86), ss(.72, 1, h))
    g.g = ss(.55, 1, h) * .55; g.s = h * .10
    return g
asset("staghorn", ground=0, rays=32)(branching)


@asset("fan", ground=0, rays=24)
def _():
    parts = []
    def grow(p, a, r, ln, depth):
        path = [p]
        for _ in range(3):
            a += (R() - .5) * .28
            path.append(path[-1] + np.array([math.sin(a), math.cos(a), (R() - .5) * .10]) * ln / 3)
        parts.append(tube(path, np.linspace(r, r * .75, 4), sides=4))
        if depth:
            for s in (-1, 1):
                grow(path[-1], a + s * (.30 + .22 * R()), r * .72, ln * .86, depth - 1)
    for a in (-.55, 0, .55):
        grow(np.array([a * .1, 0, 0]), a, .062, .46, 5)
    g = join(*parts)
    h = g.v[:, 1] / g.v[:, 1].max()
    g.c = mix((.55, .55, .62), (1, 1, 1), h); g.g = ss(.5, 1, h) * .4; g.s = h * .55
    return g


@asset("tubes", ground=0, rays=40)
def _():
    parts = []
    for i in range(9):
        a, r = i * 2.4, .13 * math.sqrt(i)
        H, w = 1.5 - .11 * i + .2 * R(), .15 + .05 * R()
        lean = np.array([math.cos(a), 0, math.sin(a)]) * (.10 + .05 * i)
        prof = [(w * .75, 0), (w * .82, .3), (w, .7), (w * 1.18, .93), (w * 1.22, 1), (w * 1.0, 1.0), (w * .80, .9), (w * .62, .55)]
        t = lathe([(p, q * H) for p, q in prof], 11)
        k = t.v[:, 1] / H
        t.v += np.outer(k ** 1.6, lean) + np.array([math.cos(a) * r, 0, math.sin(a) * r])
        inner = np.repeat(np.array([0, 0, 0, .3, .9, 1, .9, .3]), 11)
        t.c = mix((.55, .52, .60), (1, 1, 1), ss(0, .8, k)); t.c = mix(t.c, (1, .92, .60), inner)
        t.g = inner * .8; t.s = k * .05
        parts.append(t)
    return join(*parts)


@asset("brain", ground=0, rays=32)
def _():
    g = ico(5, 1.0)
    g.v[:, 1] = np.where(g.v[:, 1] < -.15, -.15, g.v[:, 1])
    p = g.v.copy()
    warp = p * 1.6 + (fbm(p * 2.1, 3)[:, None] - .5) * 2.6
    r = np.abs(np.sin(warp[:, 0] * 5.2 + np.sin(warp[:, 2] * 3.3) * 1.7 + warp[:, 1] * 3))
    g.scale(1, .78, 1).displace(lambda v: (r - .5) * .085 + (fbm(v * 1.3, 3) - .5) * .35)
    h = g.v[:, 1]
    g.c = mix((.34, .30, .42), (1, 1, 1), ss(.12, .75, r)); g.g = (1 - ss(.05, .35, r)) * .35 * ss(0, .4, h)
    return g


@asset("table", ground=0, rays=40)
def _():
    parts = [tube([(0, 0, 0), (.05, .35, 0), (0, .8, .05)], [.24, .14, .22], 8)]
    for k, (y, r, x, z) in enumerate([(.80, 1.25, 0, 0), (1.12, .85, .25, .1), (.52, .7, -.55, .3)]):
        a = np.linspace(0, TAU, 40, endpoint=False)
        edge = 1 + .16 * np.sin(a * 5 + k) + .10 * np.sin(a * 11 + 2 * k)
        rows = []
        for f, dy in [(.05, -.10), (.55, -.06), (.96, .03), (1.0, .07), (.95, .10), (.5, .02), (.05, -.02)]:
            wob = .05 * np.sin(a * 7 + k) * f
            rows.append(np.stack([np.cos(a) * r * f * (1 + (edge - 1) * f), y + dy + wob + .12 * f * f, np.sin(a) * r * f * (1 + (edge - 1) * f)], 1) + [x, 0, z])
        t = grid(rows, cap0=True, cap1=True)
        rim = np.append(np.repeat([0, .1, .8, 1, .9, .2, 0], 40), [0, 0])
        t.c = mix((.50, .48, .58), (1, 1, 1), rim); t.g = rim * .45
        parts.append(t)
    return join(*parts)


@asset("anemone", ground=0, rays=24)
def _():
    parts = [lathe([(.42, 0), (.34, .22), (.46, .42), (.30, .46), (.02, .40)], 14, col=(.75, .62, .72))]
    for i in range(46):
        a, r = i * 2.39996, .42 * math.sqrt((i + 1) / 46)
        d = np.array([math.cos(a) * r * 1.9, 0, math.sin(a) * r * 1.9])
        p0 = np.array([math.cos(a) * r, .42, math.sin(a) * r])
        path = [p0 + d * t * .55 + np.array([0, (t - .32 * t * t) * (.85 - r * .5), 0]) for t in np.linspace(0, 1, 5)]
        t = tube(path, [.045, .040, .034, .034, .052], 5)
        k = np.append(np.repeat(np.linspace(0, 1, 5), 5), 1)
        t.c = mix((.70, .70, .80), (1, 1, 1), k); t.g = ss(.7, 1, k); t.s = k * .55
        parts.append(t)
    return join(*parts)


@asset("kelp", ao=False)
def _():
    n = 26
    y = np.linspace(0, 9.5, n)
    parts = [tube(np.stack([.10 * np.sin(y * .9), y, .10 * np.cos(y * .7)], 1), np.linspace(.07, .02, n), 4)]
    for i in range(1, n):
        for s in (0, 1):
            a = i * 2.1 + s * 3.1
            p = np.array([.10 * math.sin(y[i] * .9), y[i], .10 * math.cos(y[i] * .7)])
            d = np.array([math.cos(a), .42, math.sin(a)]); side = np.array([-math.sin(a), 0, math.cos(a)])
            ln = 1.15 * (1 - .35 * i / n)
            rows = []
            for t in np.linspace(0, 1, 5):
                c = p + d * ln * t + np.array([0, -.55 * t * t * ln, 0]); hw = .15 * math.sin(math.pi * min(.97, t * .85 + .12)) * (1 + .25 * math.sin(t * 14))
                rows.append([c - side * hw, c + side * hw])
            rows = np.array(rows); v = rows.reshape(-1, 3)
            parts.append(Geo(v, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(4)], glow=.0))
    g = join(*parts); h = np.clip(g.v[:, 1] / 9.5, 0, 1)
    g.c = mix((.10, .22, .05), (.62, .80, .16), ss(0, 1, h)); g.s = h ** 1.4 * 1.0; g.g = ss(.6, 1, h) * .25
    return g


@asset("grass", ao=False)
def _():
    parts = []
    for i in range(26):
        a, r, H = R() * TAU, .55 * math.sqrt(R()), .55 + .75 * R()
        p = np.array([math.cos(a) * r, 0, math.sin(a) * r]); b = R() * TAU
        s = np.array([math.cos(b), 0, math.sin(b)]) * .045; l = np.array([math.cos(a), 0, math.sin(a)]) * .35 * H
        v = [q for t in (0, .35, .7) for q in (p + l * t * t + [0, H * t, 0] - s * (1 - t * .6), p + l * t * t + [0, H * t, 0] + s * (1 - t * .6))] + [p + l + [0, H, 0]]
        parts.append(Geo(v, [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 6)]))
    g = join(*parts); h = g.v[:, 1] / 1.3
    g.c = mix((.10, .26, .12), (.72, 1.0, .42), h); g.s = h * .5; g.g = h * .25
    return g


@asset("starfish", ground=0, rays=16)
def _():
    a = np.linspace(0, TAU, 40, endpoint=False); prof = .20 + .80 * np.abs(np.cos(a * 2.5)) ** 2.4
    rows = [np.stack([np.cos(a) * prof * f, np.full(40, y), np.sin(a) * prof * f], 1) for f, y in [(1, 0), (.92, .10), (.55, .19), (.12, .25)]]
    g = grid(rows, cap1=True).scale(.45); g.c[:] = (1, 1, 1); g.g[:] = .1
    return g


# ------------------------------------------------------------------ stone
def stone_paint(low, high, moss=None, moss_at=.55, wet=True):
    def f(v, n):
        c = mix(low, high, np.clip(fbm(v * .9, 4) * 1.5 - .25, 0, 1))
        c = c * (.72 + .5 * ss(.35, .7, noise(np.stack([v[:, 0] * .15, v[:, 1] * 2.1 + fbm(v * .5, 2) * 1.5, v[:, 2] * .15], 1))))[:, None]
        if wet:
            c = mix(c, c * [.42, .46, .50], ss(1.0, .25, v[:, 1] + fbm(v * 1.3, 2) * .5) * ss(-3, -.4, v[:, 1]))
            c = mix(c, np.array([.55, .22, .50]) * (.6 + .8 * noise(v * 2.2))[:, None], ss(.52, .66, fbm(v * .8 + 40, 3)) * ss(-.3, -1.6, v[:, 1]) * .85)
        if moss is not None:
            k = ss(moss_at - .18, moss_at + .10, n[:, 1] + (fbm(v * 1.1, 3) - .5) * .7) * ss(.7, 1.8, v[:, 1])
            c = mix(c, np.asarray(moss) * (.55 + .9 * fbm(v * 2.6, 3))[:, None], k)
        return c
    return f


ROCK_LO, ROCK_HI = hexc("#6d5a6b"), hexc("#d9b79a")
MOSS = hexc("#4fc23a")


@asset("boulder", crease=42, ground=0)
def _():
    g = ico(5, 1).displace(lambda v: (ridge(v * .9, 4) - .55) * .9 + (fbm(v * 3, 3) - .5) * .18).scale(1.25, .85, 1.05)
    g = decimate(g, 520)
    g.paint(lambda v, n: mix(ROCK_LO, ROCK_HI, fbm(v * 1.6, 3)) * (.75 + .5 * noise(v * 4))[:, None])
    return g


def pillar_geo(seed, height, tris, lean=.0):
    a = np.linspace(0, TAU, 56, endpoint=False); ys = np.linspace(-15, height, 78)
    rows = []
    for y in ys:
        t = (y - ys[0]) / (height - ys[0])
        r = 1.55 + 1.9 * ss(-5, -15, y) + .30 * math.sin(y * .55 + seed) - .25 * ss(-1.6, -.2, y) * ss(1.4, .1, y)
        r += .45 * ss(height - 3.2, height - 1.2, y); r *= 1 - .96 * ss(height - 1.1, height + .02, y)
        rows.append(np.stack([np.cos(-a) * r + lean * math.sin(y * .3), np.full(56, y), np.sin(-a) * r], 1))
    g = grid(rows, cap1=True)
    g.displace(lambda v: (ridge(np.stack([v[:, 0] * .55, v[:, 1] * .22, v[:, 2] * .55], 1) + seed, 4) - .58) * 1.25
               + (np.abs((v[:, 1] * .62 + fbm(v * .4, 2) * 2) % 1 - .5) - .25) * .34 + (fbm(v * 2.3 + seed, 3) - .5) * .24)
    g = decimate(g, tris)
    return g.paint(stone_paint(ROCK_LO, ROCK_HI, MOSS))


def foliage(cx, cy, cz, r, tris=90, col="#3fb52f"):
    g = ico(3, r).displace(lambda v: (fbm(v * 2.2 / r + cx, 3) - .45) * r * 1.0)
    g = decimate(g.scale(1.15, .72, 1.15), tris).move(cx, cy, cz)
    c = hexc(col)
    g.paint(lambda v, n: mix(c * .35, c * 1.35 + [.10, .10, 0], ss(-.5, .9, n[:, 1])) * (.7 + .6 * noise(v * 3))[:, None])
    g.s[:] = .05
    return g


def palm(h=5.2, lean=1.1, x=0, y=0, z=0, a=0, fronds=9):
    t = np.linspace(0, 1, 9)
    path = np.stack([lean * t ** 1.8, h * t, 0 * t], 1)
    tr = tube(path, .17 - .075 * t + .02 * (np.arange(9) % 2), 7)
    tr.c = mix(hexc("#6b4a36"), hexc("#c79a6c"), noise(tr.v * [.5, 6, .5])); tr.s = np.clip(tr.v[:, 1] / h, 0, 1) ** 2 * .10
    parts = [tr]; top = path[-1]
    for i in range(fronds):
        b = i * TAU / fronds + .2 * R(); up = .55 + .5 * (i % 2) + .2 * R(); ln = 2.3 + .5 * R()
        d = np.array([math.cos(b), 0, math.sin(b)]); s = np.array([-math.sin(b), 0, math.cos(b)])
        v, f, col, sw = [], [], [], []
        N = 8
        for k in range(N + 1):
            q = k / N; c = top + d * ln * q + np.array([0, up * q * 1.5 - 2.3 * q * q, 0]); w = .46 * math.sin(math.pi * min(.985, q * .86 + .13)) * (1 if k % 2 else .62)
            v += [c - s * w + [0, -.22 * w / .46, 0], c + [0, .05, 0], c + s * w + [0, -.22 * w / .46, 0]]
            for e in (.55, 1, .55):
                col.append(mix(hexc("#1f7a2e"), hexc("#b6ea46"), np.array([q * .8 * e + .1]))[0]); sw.append(.10 + .5 * q)
            if k:
                m = 3 * k
                f += [(m - 3, m - 2, m + 1, m), (m - 2, m - 1, m + 2, m + 1)]
        fr = Geo(v, f); fr.c = np.array(col); fr.s = np.array(sw); parts.append(fr)
    for i in range(3):
        parts.append(ico(1, .15).move(*(top + [math.cos(i * 2.1) * .17, -.12, math.sin(i * 2.1) * .17])).paint(lambda v, n: hexc("#7a4b2a")))
    return join(*parts).rot("y", a).move(x, y, z)


asset("palm", rays=16)(lambda: palm())
asset("stack", crease=50, rays=32, reach=2.5)(lambda: join(pillar_geo(3.1, 7.2, 1500), foliage(0, 7.1, 0, 1.25), foliage(.9, 6.5, .5, .7), foliage(-.8, 6.6, -.4, .8)))
asset("stack2", crease=50, rays=32, reach=2.5)(lambda: join(pillar_geo(8.4, 4.6, 1300, .3), palm(3.6, .9, -.2, 4.1, 0, 1.0, 8), foliage(.3, 4.3, .5, .8)))


@asset("arch", crease=50, rays=32, reach=4)
def _():
    t = np.linspace(0, 1, 64); an = math.pi * (1.0 - t)
    path = np.stack([12.5 * np.cos(an) * (1 + .10 * np.sin(an * 3)), np.where(np.sin(an) > 0, 11.5 * np.sin(an) ** .8, 0), 1.2 * np.sin(an * 2)], 1)
    path = np.concatenate([np.stack([np.full(14, path[0][0] - .4), np.linspace(-16, -.6, 14), np.zeros(14)], 1), path,
                           np.stack([np.full(14, path[-1][0] + .4), np.linspace(-.6, -16, 14), np.zeros(14)], 1)])
    k = np.linspace(-1, 1, len(path)); rad = 2.0 + 1.6 * np.abs(k) ** 1.5 + .35 * np.sin(k * 17)
    g = tube(path, rad, 30)
    g.displace(lambda v: (ridge(v * .28, 5) - .56) * 3.0 + (np.abs((v[:, 1] * .45 + fbm(v * .3, 2) * 2) % 1 - .5) - .25) * .55 + (fbm(v * 1.4, 3) - .5) * .5)
    g = decimate(g, 3400).paint(stone_paint(ROCK_LO, ROCK_HI, MOSS, .5))
    parts = [g]
    for i in range(9):
        x = -8 + 2.0 * i + R(); parts.append(foliage(x, 11.6 * math.sqrt(max(.05, 1 - (x / 12.8) ** 2)) + 1.9, (R() - .5) * 1.6, .9 + .7 * R(), 70, "#46c033" if i % 3 else "#ff5fa8"))
    for i in range(16): # hanging vines
        x = -7.5 + 15 * R(); y = 11.0 * math.sqrt(1 - (x / 12.6) ** 2) - 1.3; ln = 1.5 + 3 * R(); z = (R() - .5) * 2.2
        v = tube([(x + .1 * math.sin(q * 5), y - q * ln, z) for q in np.linspace(0, 1, 6)], [.05, .10, .07, .10, .06, .03], 4)
        q = np.clip((y - v.v[:, 1]) / ln, 0, 1); v.c = mix(hexc("#2f8f2c"), hexc("#a9ec4c"), q); v.s = q * .5; parts.append(v)
    return join(*parts)


@asset("island", crease=46, rays=32, reach=7)
def _():
    n = 92; a = np.linspace(0, TAU, n, endpoint=False); rows = []
    for f in np.linspace(1, .02, 44):
        x, z = np.cos(-a) * f, np.sin(-a) * f
        q = np.stack([x * 1.7, 0 * x, z * 1.7], 1) + 3.3
        lump = fbm(q, 4); r = f * (1 + .35 * (lump - .5))
        cliff = ss(.78, .55, r) * (3.2 + 9 * ss(.40, .75, fbm(q * 1.2 + 9, 3))) + ss(.45, .1, r) * 5
        y = -9 + 9.7 * ss(1.02, .80, r) + cliff
        rows.append(np.stack([x * 19, y, z * 15], 1))
    g = grid(rows, cap1=True).displace(lambda v: (ridge(v * .30, 4) - .55) * 1.7 * ss(.8, 2.2, v[:, 1]))
    g = decimate(g, 3000)
    sand = hexc("#ffe2ad")
    def paint(v, nn):
        c = stone_paint(ROCK_LO, ROCK_HI, MOSS, .62)(v, nn)
        return mix(c, sand * (.85 + .25 * noise(v * 1.5))[:, None], ss(2.0, 1.1, v[:, 1]) * ss(-3, -.5, v[:, 1]) * ss(.45, .75, nn[:, 1]))
    g.paint(paint); parts = [g]
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    bvh = BVHTree.FromPolygons([Vector(p) for p in g.v], [tuple(q) for q in g.tris()])
    def ground(x, z):
        h = bvh.ray_cast(Vector((x, 60, z)), Vector((0, -1, 0)))
        return h[0].y if h[0] else -9
    for i in range(70):
        b, r = R() * TAU, 13 * math.sqrt(R()); x, z = math.cos(b) * r * 1.15, math.sin(b) * r * .9; y = ground(x, z)
        if y > 2.4:
            parts.append(foliage(x, y + .3, z, .9 + 1.1 * R(), 60, ["#3fb52f", "#63cf35", "#2a9d4a", "#ff6fb0"][int(R() * 3.25)]))
    k = 0
    while k < 13:
        b, r = R() * TAU, 11 + 5 * R(); x, z = math.cos(b) * r * 1.15, math.sin(b) * r * .9; y = ground(x, z)
        if .7 < y < 3.5:
            parts.append(palm(4.5 + 2.5 * R(), .8 + 1.2 * R(), x, y - .2, z, -b + (R() - .5), 8)); k += 1
    return join(*parts)


@asset("spire", crease=50, rays=24, reach=14)
def _(): # tall limestone tower for the horizon
    a = np.linspace(0, TAU, 40, endpoint=False); rows = []
    for y in np.linspace(-4, 34, 60):
        r = 8.5 * (1 - .55 * ss(0, 30, y)) * (1 + .12 * math.sin(y * .5)); r *= 1 - .97 * ss(28, 34.1, y)
        rows.append(np.stack([np.cos(-a) * r, np.full(40, y), np.sin(-a) * r * .8], 1))
    g = grid(rows, cap1=True).displace(lambda v: (ridge(np.stack([v[:, 0] * .16, v[:, 1] * .05, v[:, 2] * .16], 1), 5) - .56) * 7 + (fbm(v * .6, 3) - .5) * 1.3)
    g = decimate(g, 1500).paint(stone_paint(ROCK_LO, ROCK_HI, MOSS, .42))
    return join(g, *[foliage(math.cos(b) * q, 29 + 3 * R(), math.sin(b) * q, 2.2, 60) for b, q in [(0, 0), (1, 2.6), (3, 2.8), (5, 2.4)]])


# ------------------------------------------------------------------ sunken ruins
MARB_LO, MARB_HI = hexc("#a98a86"), hexc("#fff0d8")
def marble(v, n):
    c = mix(MARB_LO, MARB_HI, np.clip(fbm(v * .8, 4) * 1.6 - .25, 0, 1))
    c = mix(c, c * [.45, .55, .55], ss(.52, .7, fbm(v * 1.7 + 8, 3)) * .7)
    c = mix(c, hexc("#2f9f7f") * (.5 + noise(v * 3))[:, None], ss(-.2, -4, v[:, 1]) * ss(.48, .62, fbm(v * .9 + 21, 3)))
    return mix(c, MOSS * .9, ss(.55, .85, n[:, 1]) * ss(.45, .6, fbm(v * 1.2 + 3, 3)) * ss(.5, 1.2, v[:, 1]))


def column(y0, y1, r, broken=True, sides=40):
    ys = np.concatenate([[y0, y0 + .5, y0 + .5, y0 + .9], np.linspace(y0 + 1, y1 - .9, 16), [y1 - .8, y1 - .5, y1 - .5, y1]])
    a = -np.linspace(0, TAU, sides, endpoint=False); rows = []
    for i, y in enumerate(ys):
        flute = 1 - .085 * np.abs(np.sin(a * 5)) if 4 <= i < 20 else 1
        k = {0: 1.45, 1: 1.45, 2: 1.22, 3: 1.05, 20: 1.10, 21: 1.32, 22: 1.5, 23: 1.5}.get(i, 1.0 + .06 * math.sin(math.pi * (y - y0) / (y1 - y0)))
        yy = np.full(sides, y)
        if broken and i > 18:
            yy = y1 - 1.0 + (noise(np.stack([np.cos(a) * 2, 0 * a + 5, np.sin(a) * 2], 1)) - .5) * 2.2 + (i - 19) * .02; k = 1.0 if i < 22 else .55
        rows.append(np.stack([np.cos(a) * r * k * flute, yy, np.sin(a) * r * k * flute], 1))
    return grid(rows, cap0=True, cap1=True)


asset("column", crease=38, rays=28, reach=2)(lambda: join(column(-15, 6.2, 1.25).displace(lambda v: (fbm(v * 1.6, 3) - .5) * .16).paint(marble)))
asset("fallen", crease=38, rays=28, reach=2)(lambda: column(-4.6, 4.6, .82, True).displace(lambda v: (fbm(v * 1.6, 3) - .5) * .14).rot("z", math.pi / 2).paint(marble))


@asset("gate", crease=38, rays=28, reach=4)
def _():
    parts = []
    for s in (-1, 1):
        parts += [column(-15, 10, 1.35, False).move(s * 10.5), column(-15, 10, 1.35, False).move(s * 10.5, 0, 4.2)]
    def box(x0, x1, y0, y1, z0, z1, n=10):
        rows = []
        for t in np.linspace(0, 1, n):
            x = x0 + (x1 - x0) * t; e = .12
            rows.append([(x, y0, z0), (x, y0, z1), (x, y1 - e, z1), (x, y1, z1 - e), (x, y1, z0 + e), (x, y1 - e, z0)][::-1])
        return grid(rows, cap0=True, cap1=True)
    parts += [box(-13, 13, 10, 11.5, -1.7, 5.9, 24), box(-12.4, 12.4, 11.5, 12.7, -1.3, 5.5, 24), box(-13.4, 13.4, 12.7, 13.4, -2.1, 6.3, 24)]
    g = join(*parts).displace(lambda v: (fbm(v * .9, 3) - .5) * .22).paint(marble)
    for i in range(9): # glowing glyph roundels along the frieze
        t = lathe([(.42, 0), (.42, .16), (.30, .20), (.26, .10), (.02, .10)], 14).rot("x", math.pi / 2).move(-9.6 + i * 2.4, 12.1, 5.55)
        t.c[:] = (1, .72, .30); t.g[:] = 1; g = join(g, t)
    ped = Geo([(-9, 13.4, -1.6), (9, 13.4, -1.6), (0, 17.6, -1.6), (-9, 13.4, 5.8), (9, 13.4, 5.8), (0, 17.6, 5.8)], [(0, 2, 1), (3, 4, 5), (0, 3, 5, 2), (1, 2, 5, 4), (0, 1, 4, 3)])
    ped.paint(marble); return join(g, ped)


# ------------------------------------------------------------------ crystal and ice
def prism(h, r, sides=6, tip=.28):
    a = -np.linspace(0, TAU, sides, endpoint=False) + R()
    j = 1 + (R(sides) - .5) * .3
    ring = lambda k, y: np.stack([np.cos(a) * r * k * j, np.full(sides, y), np.sin(a) * r * k * j], 1)
    g = grid([ring(.80, 0), ring(1, h * (1 - tip))], cap0=True)
    k = len(g.v); g2 = Geo(np.concatenate([g.v, [[r * .1, h, 0]]]), g.f + [(sides + (s + 1) % sides, k, sides + s)[::-1] if False else (sides + s, sides + (s + 1) % sides, k) for s in range(sides)])
    y = g2.v[:, 1] / h; g2.c = mix((.42, .42, .62), (1, 1, 1), y); g2.g = .25 + .75 * ss(.2, 1, y)
    return g2


def cluster(n, h, r, spread):
    parts = []
    for i in range(n):
        a, k = i * 2.4, math.sqrt(i / n)
        parts.append(prism(h * (1 - .62 * k) * (.8 + .4 * R()), r * (1 - .4 * k)).rot("z", -.75 * k * spread).rot("y", a).move(math.cos(a) * k * r * 1.6, -.15, -math.sin(a) * k * r * 1.6))
    return join(*parts)


asset("crystal", crease=10, ground=0, rays=32)(lambda: cluster(11, 2.7, .34, 1))
@asset("cspire", crease=10, rays=32, reach=4)
def _(): # crystal pillar hazard, seabed to sky
    g = cluster(9, 21, 1.35, .22).move(0, -15, 0)
    return join(g, cluster(7, 5, .55, .9).move(0, -2.0, 0).rot("y", 1))


def ice_paint(v, n):
    c = mix(hexc("#3fa8ea"), hexc("#f4fbff"), ss(-.35, .75, n[:, 1] + (fbm(v * .7, 3) - .5) * .8))
    c = mix(c, hexc("#17c0d8"), ss(1.0, -.6, v[:, 1]) * .7)
    return c * (.88 + .24 * noise(np.stack([v[:, 0] * .3, v[:, 1] * 2.4, v[:, 2] * .3], 1)))[:, None]


@asset("berg", crease=24, rays=32, reach=4)
def _():
    a = np.linspace(0, TAU, 44, endpoint=False); rows = []
    for y in np.linspace(-15, 8.0, 46):
        r = 1.75 + 1.3 * ss(-2, -11, y) - .35 * ss(-1.2, 0, y) * ss(1.2, .2, y); r *= 1 - .93 * ss(2.0, 8.1, y)
        rows.append(np.stack([np.cos(-a) * r, np.full(44, y), np.sin(-a) * r], 1))
    g = grid(rows, cap1=True).displace(lambda v: (ridge(v * .34 + 4, 2) - .55) * 2.1)
    g = decimate(g, 420).paint(ice_paint); g.g = ss(1, -2, g.v[:, 1]) * .16 + .03
    return g


@asset("bigberg", crease=24, rays=32, reach=9)
def _():
    a = np.linspace(0, TAU, 60, endpoint=False); rows = []
    for t in np.linspace(0, 1, 46):
        y = -9 + 30 * t; r = 12 * (1 - .9 * t ** 1.5) * (1 + .12 * ss(-6, 0, y))
        rows.append(np.stack([np.cos(-a) * r * 1.35 + 3 * t, np.full(60, y), np.sin(-a) * r], 1))
    g = grid(rows, cap1=True).displace(lambda v: (ridge(v * .085 + 2, 3) - .55) * 13)
    g = decimate(g, 1100).paint(ice_paint); g.g = ss(1, -2, g.v[:, 1]) * .16 + .03
    return g


@asset("slab", crease=24, rays=28, reach=2)
def _(): # ice raft hazard, long axis X, 9.2 m
    a = np.linspace(0, TAU, 40, endpoint=False); e = 1 + .18 * np.sin(a * 3 + 1) + .12 * np.sin(a * 7)
    g = grid([np.stack([np.cos(-a) * 4.3 * k * e, np.full(40, y), np.sin(-a) * 1.35 * k * e], 1) for k, y in [(.55, -1.1), (.9, -.7), (1, -.1), (.99, .42), (.9, .58), (.4, .66)]], cap0=True, cap1=True)
    g.displace(lambda v: (ridge(v * .8, 2) - .5) * .35); g = decimate(g, 300)
    return join(g, prism(1.7, .45).rot("z", .3).move(1.6, .3, 0), prism(1.2, .34).rot("z", -.4).move(-1.9, .3, .2)).paint(ice_paint)


@asset("log", crease=46, rays=28, reach=2)
def _(): # driftwood hazard, long axis X, 9.2 m
    x = np.linspace(-4.6, 4.6, 26)
    g = tube(np.stack([x, .18 * np.sin(x * .7), .15 * np.cos(x)], 1), .62 + .12 * np.sin(x * 1.3) - .10 * np.abs(x / 4.6) ** 3, 18, cap0=True)
    g.displace(lambda v: (ridge(np.stack([v[:, 0] * .35, v[:, 1] * 2.2, v[:, 2] * 2.2], 1), 3) - .55) * .34)
    parts = [decimate(g, 700)]
    for px, a, l in [(-2.8, .4, 1.3), (-.6, -.9, 1.0), (1.4, .7, 1.6), (3.2, -.3, 1.1)]:
        parts.append(tube([(px, .3, 0), (px + .2, .3 + l * .5 * math.cos(a), l * .5 * math.sin(a)), (px + .5, .3 + l * math.cos(a), l * math.sin(a))], [.17, .12, .05], 6))
    g = join(*parts).paint(lambda v, n: mix(mix(hexc("#5a3a2c"), hexc("#d39a6a"), noise(v * [.6, 7, 7])), MOSS, ss(.55, .8, n[:, 1]) * ss(.46, .58, fbm(v * 1.3, 3))))
    for i in range(7): # luminous shelf mushrooms read as a warning at night
        m = lathe([(.02, .16), (.16, .12), (.22, .02), (.08, 0)], 9).move(-3.9 + i * 1.3, .56 + .1 * R(), .25 * (R() - .5)); m.c[:] = (1, .55, .25); m.g[:] = .8; g = join(g, m)
    return g


# ------------------------------------------------------------------ hazards, pickups, wildlife
@asset("urchin", crease=60, rays=24)
def _():
    g = ico(3, .62); g.displace(lambda v: (noise(v * 7) - .5) * .06); g.c[:] = (.22, .05, .20); g.g[:] = .06
    parts = [g]
    for i in range(46):
        y = 1 - 2 * (i + .5) / 46; r = math.sqrt(1 - y * y); a = i * 2.39996; d = np.array([math.cos(a) * r, y, math.sin(a) * r])
        L = 1.18 + .16 * R(); s = tube([d * .55, d * .85, d * L], [.075, .05, .008], 5)
        k = np.linalg.norm(s.v, axis=1); s.c = mix((.50, .05, .28), (1, .30, .26), ss(.7, 1.15, k)); s.g = ss(.80, 1.2, k); parts.append(s)
    return join(*parts)


@asset("jelly", ao=False)
def _():
    a = np.linspace(0, TAU, 28, endpoint=False); rows = []
    for r, y in [(.04, .98), (.34, .93), (.62, .74), (.82, .44), (.92, .12), (.94, -.10), (.84, -.14), (.74, .10), (.45, .50), (.04, .62)]:
        k = 1 + (.07 * np.cos(a * 7) if r > .6 else 0); rows.append(np.stack([np.cos(-a) * r * k, np.full(28, y) + (.06 * np.cos(a * 7) if y < .2 else 0), np.sin(-a) * r * k], 1))
    b = grid(rows, cap1=True); e = np.append(np.repeat([.35, .3, .25, .35, .8, 1, 1, .5, .3, .3], 28), .4)
    b.g = e; b.c = mix((.85, .80, 1), (1, 1, 1), e); b.s[:] = .0; parts = [b]
    for i in range(14):
        q = i * TAU / 14; r = .80 if i % 2 else .30; L = 2.3 if i % 2 else 1.7; n = 9; t = np.linspace(0, 1, n)
        p = np.stack([math.cos(q) * (r - .2 * t) + .10 * np.sin(t * 9 + i), -.05 - L * t, math.sin(q) * (r - .2 * t) + .10 * np.cos(t * 8 + i)], 1)
        w = tube(p, np.linspace(.035 if i % 2 else .11, .012, n), 4); k = np.clip(-w.v[:, 1] / L, 0, 1); w.g = .85 - .4 * k; w.s = k * .8; parts.append(w)
    return join(*parts)


asset("pearl", ao=False)(lambda: ico(3, .30))
asset("bubble", ao=False)(lambda: ico(4, 1.0))


@asset("ring", rays=20, reach=.5)
def _():
    a = np.linspace(0, TAU, 60, endpoint=False); b = -np.linspace(0, TAU, 9, endpoint=False); rows = []
    for q in a:
        r = .17 + .045 * math.cos(q * 24); rows.append([((2.15 + r * math.cos(k)) * math.cos(q), (2.15 + r * math.cos(k)) * math.sin(q), r * 1.25 * math.sin(k)) for k in b])
    g = grid(rows, close_u=True); g.c[:] = hexc("#ffc53a"); g.g[:] = .10; parts = [g]
    for i in range(8):
        q = i * TAU / 8; p = prism(.62, .15, 5, .5).rot("z", q - math.pi / 2).move(2.24 * math.cos(q), 2.24 * math.sin(q), 0); p.c[:] = (.35, 1, .95); p.g[:] = 1; parts.append(p)
    return join(*parts)


def fishy(prof, L, tall, sides, colf, fins, rings=10):
    t = np.linspace(0, 1, rings); a = -np.linspace(0, TAU, sides, endpoint=False)
    g = grid([[(math.cos(q) * prof(k), math.sin(q) * prof(k) * tall, (k - .5) * L) for q in a] for k in t], cap0=True, cap1=True)
    g = join(g, *fins); g.paint(colf); return g


@asset("fish", ao=False)
def _():
    pr = lambda k: .012 + .15 * math.sin(math.pi * min(1, k * 1.02)) ** .8 * (1 - .45 * k)
    f = [Geo([(0, .02, .42), (0, .26, .78), (0, 0, .64), (0, -.26, .78), (0, -.02, .42)], [(0, 1, 2), (0, 2, 4), (4, 2, 3)]), Geo([(0, .22, -.15), (0, .42, .12), (0, .14, .28)], [(0, 1, 2)]),
         Geo([(0, -.20, -.02), (0, -.36, .18), (0, -.12, .25)], [(0, 1, 2)])]
    def col(v, n):
        c = mix((1, 1, 1), (.55, .55, .7), ss(-.1, .25, v[:, 1])); c = np.where((np.abs((v[:, 2] * 3.4) % 1 - .5) < .17)[:, None], [.10, .08, .20], c)
        return mix(c, (1, .75, .1), ss(.40, .55, v[:, 2]))
    g = fishy(pr, 1.0, 1.75, 8, col, f); g.s = ss(-.1, .7, g.v[:, 2]); g.g[:] = .12; return g


@asset("whale", rays=20, reach=4)
def _():
    xs = [0, .05, .15, .3, .45, .6, .75, .9, 1]; rs = [.12, .95, 1.75, 2.25, 2.2, 1.7, 1.0, .42, .22]
    pr = lambda k: float(np.interp(k, xs, rs)); f = []
    for s in (-1, 1):
        f.append(fin(bez((s * 1.7, -.8, -4), (s * 4, -1.4, -3.6), (s * 6.4, -2.2, -.6)), bez((s * 1.7, -.8, -2), (s * 3.4, -1.4, -1.6), (s * 6.4, -2.2, -.3)), (0, 1, 0), .28, 9, 5))
        f.append(fin(bez((0, 0, 7.4), (s * 2, .1, 7.6), (s * 4.2, .3, 9.8)), bez((0, 0, 8.8), (s * 1.4, .1, 8.9), (s * 4.2, .3, 10.1)), (0, 1, 0), .2, 9, 5))
    f.append(fin(bez((0, 1.4, 2.6), (0, 2.2, 3.4), (0, 2.5, 4.4)), bez((0, 1.0, 4.4), (0, 1.5, 4.5), (0, 2.5, 4.6)), (1, 0, 0), .15, 6, 4))
    def col(v, n):
        c = mix(hexc("#e9f3ff"), hexc("#23489e"), ss(-.75, -.25, v[:, 1] + .35 * np.sin(v[:, 0] * 9) * (v[:, 2] < -1) * (v[:, 1] < -.2)))
        return mix(c, hexc("#8fe6ff"), ss(.63, .70, noise(v * 1.6)) * ss(-.2, .5, v[:, 1]))
    g = fishy(pr, 16, .92, 26, col, f, 34); g.s = ss(-2, 9, g.v[:, 2]); g.g = ss(.64, .72, noise(g.v * 1.6)) * ss(-.2, .5, g.v[:, 1]) * .9; return g


@asset("gull", ao=False)
def _():
    pr = lambda k: .01 + .11 * math.sin(math.pi * k) ** .7
    f = [Geo([(s * .06, .04, -.18), (s * .75, .16, -.26), (s * 1.45, .06, .10), (s * .72, .12, .02), (s * .06, .03, .16)], [(0, 1, 3, 4), (1, 2, 3)]) for s in (-1, 1)]
    f.append(Geo([(0, .02, .40), (-.18, .02, .70), (.18, .02, .70)], [(0, 1, 2)]))
    g = fishy(pr, 1.0, .9, 6, lambda v, n: mix((1, 1, 1), (.25, .28, .38), ss(1.0, 1.35, np.abs(v[:, 0]))), f, 7); g.s = np.abs(g.v[:, 0]); g.g[:] = .1; return g


def tint(g, root, tip, glow=0.0):
    """Turns a fin's root-to-tip gradient into colour."""
    k = g.c[:, 2]; g.c = mix(hexc(root), hexc(tip), k ** .8); g.g = glow * k ** 2; return g


@asset("serpent", rays=28, reach=2.2)
def _():  # the great serpent's head, 7 m long, facing -Z; the neck joins a 1.5 m tube at z = 3
    z = [3.2, 2.2, 1.2, .3, -.5, -1.3, -2.1, -2.9, -3.6, -4.15, -4.45]
    w = [1.50, 1.52, 1.62, 1.86, 1.92, 1.62, 1.22, 1.04, .98, .74, .22]
    h = [1.50, 1.50, 1.52, 1.60, 1.48, 1.18, .86, .68, .62, .44, .14]
    y = [0, .02, .08, .20, .28, .26, .16, .08, .08, .06, .02]
    t = np.linspace(3.2, -4.45, 44); I = lambda q: np.interp(-t, -np.array(z), q)
    W, H, Y = (np.convolve(np.pad(I(q), 2, mode="edge"), np.ones(5) / 5, "valid") for q in (w, h, y)); W[-1] = .1; H[-1] = .06
    a = -np.linspace(0, TAU, 34, endpoint=False)
    def lower(zz): return 1 - .52 * ss(-.6, -2.2, zz)  # flat palate where the jaw opens
    skull = grid([[(W[i] * math.cos(q), Y[i] + H[i] * (math.sin(q) if math.sin(q) > 0 else lower(t[i]) * math.sin(q)), t[i]) for q in a] for i in range(len(t))], cap1=True)
    def brow(v):
        r = np.exp(-((np.abs(v[:, 0]) - 1.15) ** 2 / .16 + (v[:, 2] + 1.2) ** 2 / .55)) * (v[:, 1] > .5) * .42
        n = np.exp(-((np.abs(v[:, 0]) - .42) ** 2 / .05 + (v[:, 2] + 4.0) ** 2 / .06)) * (v[:, 1] > .1) * .20
        return r + n + (np.abs(np.sin(v[:, 2] * 5 + np.cos(np.arctan2(v[:, 1], v[:, 0]) * 7))) - .6) * .035 * ss(-.2, 1.2, v[:, 2])
    skull.displace(brow)
    def hide(v, n):
        c = mix(hexc("#ffe7bd"), hexc("#12a0ae"), ss(-.55, .05, n[:, 1] + .08 * np.sin(v[:, 2] * 6)))
        c = mix(c, hexc("#4a2bb8"), ss(.35, .95, n[:, 1]) * .85)
        return mix(c, hexc("#ffd75a"), ss(.80, .97, np.sin(v[:, 2] * 4.2 + np.abs(v[:, 0]) * 2.6)) * ss(.1, .4, n[:, 1]) * ss(-3.4, -2.2, v[:, 2]))
    skull.paint(hide); skull.g = .55 * ss(.80, .97, np.sin(skull.v[:, 2] * 4.2 + np.abs(skull.v[:, 0]) * 2.6)) * (skull.v[:, 1] > .5)
    parts = [skull]
    u = np.linspace(0, 1, 18); jw = np.interp(u, [0, .3, .7, .92, 1], [1.45, 1.12, .84, .60, .10]); jh = np.interp(u, [0, .3, .8, 1], [.62, .46, .32, .08])
    jaw = grid([[(jw[i] * math.cos(q), -.62 - .55 * u[i] + jh[i] * math.sin(q) * (1 if math.sin(q) < 0 else .35), .2 - 4.0 * u[i]) for q in a] for i in range(18)], cap0=True, cap1=True)
    jaw.paint(lambda v, n: mix(hexc("#ffe7bd"), hexc("#e8527a"), ss(.3, .8, n[:, 1]))); parts.append(jaw)
    for s in (-1, 1):
        e = ico(3, .46); d = e.v / .46; look = np.array([s * .80, .22, -.56]); look /= np.linalg.norm(look); k = d @ look; side = np.abs(d @ np.cross(look, [0, 1, 0]))
        c = mix((1, .93, .70), hexc("#ffb300"), ss(.45, .55, k)); c = mix(c, (.02, .01, .05), ss(.05, .0, side - .20 * np.sqrt(np.clip(1 - (1 - k) * 2.2, 0, 1))) * (k > .5)); e.c = c; e.g = .75 * ss(.45, .6, k) * (c[:, 0] > .3)
        parts.append(e.move(s * 1.36, .84, -1.42))
        # antlers of living gold
        for path, r in [([(s * .75, 1.35, -.1), (s * 1.2, 2.3, .7), (s * 1.9, 3.1, 1.9), (s * 2.1, 4.2, 3.0)], .26), ([(s * 1.35, 2.45, .95), (s * 2.3, 2.9, .9), (s * 2.9, 3.7, 1.1)], .16), ([(s * 1.85, 3.1, 1.85), (s * 2.9, 3.4, 2.2), (s * 3.5, 4.2, 2.6)], .13)]:
            f = bez(*path); n = 14; g = tube([f(q) for q in np.linspace(0, 1, n)], np.linspace(r, .03, n), 8); q = np.linalg.norm(g.v - np.array(path[0]), axis=1); g.c = mix(hexc("#b8741a"), hexc("#fff0a0"), ss(0, 3.2, q)); g.g = .8 * ss(.8, 3.4, q); parts.append(g)
        # mane: great feathered fins sweeping back
        for k, (ang, ln) in enumerate([(1.25, 3.6), (.82, 4.6), (.38, 5.2), (-.08, 4.4), (-.5, 3.0)]):
            c, q = math.cos(ang), math.sin(ang); b = np.array([s * 1.5 * c, .15 + 1.4 * q, .1 + .28 * k]); d = np.array([s * c * .80, q * .80 + .05, .72]) * ln
            f = fin(bez(b, b + d * .5 + [0, .5, -.5], b + d + [0, .1, .4]), bez(b + [0, 0, 1.3], b + d * .45 + [0, -.2, 1.3], b + d + [0, 0, .6]), (-s * q, c, 0), .16, 14, 7)
            tint(f, ["#7a2be0", "#e0318c"][k % 2], ["#ff7ad0", "#ffc23d"][k % 2], .9); f.s = np.linspace(0, 1, 14).repeat(12).tolist() + [0, 1]; f.s = np.array(f.s) ** 2; parts.append(f)
        # whiskers
        n = 22; q = np.linspace(0, 1, n); p = np.stack([s * (.7 + 2.6 * np.sin(q * 2.0)), -.05 + .9 * np.sin(q * 4.2), -3.8 + 7.5 * q ** 1.3], 1); g = tube(p, np.linspace(.13, .02, n), 6); k = (g.v[:, 2] + 3.8) / 7.5; g.c = mix(hexc("#ffd75a"), hexc("#ff6fc0"), k); g.g = .5 * np.clip(k, 0, 1); g.s = np.clip(k, 0, 1) ** 1.5; parts.append(g)
        for zz in (-3.7, -3.0, -2.3):  # friendly little teeth
            f = lathe([(.02, -.34), (.10, 0)], 7).move(s * (.70 + (zz + 3.7) * .16), -.28, zz); f.c[:] = (1, .97, .88); parts.append(f)
    parts.append(tint(fin(bez((0, 1.6, -1.0), (0, 3.4, .2), (0, 3.8, 3.0)), bez((0, 1.4, 2.6), (0, 1.9, 2.8), (0, 3.8, 3.3)), (1, 0, 0), .16, 16, 7), "#7a2be0", "#ff7ad0", .9))
    return join(*parts)


@asset("star", crease=40, rays=16)
def _():
    n = 10; v = [(0, 0, .42), (0, 0, -.42)]
    for i in range(n):
        q = i * TAU / n + math.pi / 2; r = 1.15 if i % 2 == 0 else .56; v.append((r * math.cos(q), r * math.sin(q), 0))
    f = [(0, 2 + i, 2 + (i + 1) % n) for i in range(n)] + [(1, 2 + (i + 1) % n, 2 + i) for i in range(n)]
    g = Geo(v, f); g.c[:] = hexc("#ffd23f"); g.g[:] = .55; return g


@asset("lily", rays=20, reach=1.2)
def _():  # floating flower you can bounce on, 2.6 m across the petals
    parts = []; pad = lathe([(.02, .10), (.8, .12), (1.5, .05), (1.75, .16), (1.72, .02), (1.2, -.18), (.02, -.24)], 40); pad.paint(lambda v, n: mix(hexc("#0fd08a"), hexc("#b8ff6a"), ss(.9, 1.7, np.hypot(v[:, 0], v[:, 2])))); pad.g = .35 * ss(1.3, 1.75, np.hypot(pad.v[:, 0], pad.v[:, 2])); parts.append(pad)
    for ring, (m, r0, r1, up) in enumerate([(12, 1.1, 2.75, .55), (10, .8, 1.95, .95), (8, .45, 1.2, 1.05)]):
        for i in range(m):
            q = (i + ring * .5) * TAU / m; f = fin(bez((r0, .08, -.10), ((r0 + r1) / 2, .10, -.58), (r1, up, 0)), bez((r0, .08, .10), ((r0 + r1) / 2, .10, .58), (r1, up, .03)), (0, 1, 0), .05, 9, 6)
            tint(f, ["#ff4fa0", "#ff7a3d", "#ffd23f"][ring], ["#ffd0f0", "#ffe08a", "#fffbe0"][ring], .7).rot("y", q); parts.append(f)
    c = ico(2, .36).move(0, .22, 0); c.c[:] = (1, .9, .35); c.g[:] = 1; parts.append(c)
    return join(*parts)


@asset("plate", crease=35, rays=16)
def _():  # a pane of sea ice, etched with a frost star
    n = 14; rad = 2.45 + .32 * R(n); q = np.linspace(0, TAU, n, endpoint=False); parts = []
    top = [(rad[i] * math.cos(-q[i]), .13, rad[i] * math.sin(-q[i])) for i in range(n)]; inner = [(p[0] * .82, .20, p[2] * .82) for p in top]; low = [(p[0] * .93, -.16, p[2] * .93) for p in top]
    g = grid([low, top, inner], cap0=True, cap1=True); k = np.hypot(g.v[:, 0], g.v[:, 2]) / 2.6; g.c = mix((.62, .88, 1), (.96, .99, 1), ss(.6, 1, k)); g.g = .35 * ss(.8, 1, k); parts.append(g)
    for i in range(6):
        a = i * TAU / 6
        for at, ln, turn in [(0, 1.7, 0), (.7, .6, .9), (.7, .6, -.9), (1.15, .42, .9), (1.15, .42, -.9)]:
            b = np.array([math.cos(a), 0, math.sin(a)]) * at + [0, .21, 0]; d = np.array([math.cos(a + turn), 0, math.sin(a + turn)]) * ln
            w = tube([b, b + d * .5, b + d], [.055, .045, .01], 5); w.c[:] = (.55, .95, 1); w.g[:] = .9; parts.append(w)
    return join(*parts)


# ------------------------------------------------------------------ things to use, ride and befriend
import squeeze
from things import *  # the detailed models live in their own file
THINGS(asset)


from perils import PERILS
PERILS(asset, ice_paint, marble, column)


from grand import GRAND
GRAND(asset, stone_paint(ROCK_LO, ROCK_HI, MOSS), marble)


from land import LAND
LAND(asset, marble, foliage)


# ------------------------------------------------------------------ pack
def pack():
    blob, meta = bytearray(), {}
    if ONLY:
        old, raw = squeeze.load(OUT)
        for name, m in old.items():
            if name in KIT:
                continue
            m = dict(m)
            for key, size in (("pos", m["n"] * 8), ("nor", m["n"] * 4), ("col", m["n"] * 4), ("ext2", m["n"] * 4), ("idx", m["i"] * 2)):
                while len(blob) % 4:
                    blob.append(0)
                o = len(blob); blob.extend(raw[m[key]:m[key] + size]); m[key] = o
            meta[name] = m
    def put(a):
        while len(blob) % 4:
            blob.append(0)
        o = len(blob); blob.extend(a.tobytes()); return o
    for name, (v, n, c, ao, s, g, t, m, w) in KIT.items():
        lo, hi = v.min(0), v.max(0); ext = np.maximum((hi - lo).max(), 1e-6)
        assert len(v) < 65536, name
        q = np.round((v - lo) / ext * 65535).astype("<u2"); q = np.concatenate([q, np.zeros((len(q), 1), "<u2")], 1)
        nn = np.concatenate([np.round(n * 127).astype("i1"), np.zeros((len(n), 1), "i1")], 1)
        srgb = np.clip(c, 0, 1) if name in ("kin", "kinlet") else np.where((m == SURFACES["eye"])[:, None], np.clip(c, 0, 1), np.clip(c, 0, 1) ** (1 / 2.2))
        col = np.round(np.concatenate([srgb, np.clip(ao, 0, 1)[:, None]], 1) * 255).astype("u1")
        ex = np.round(np.clip(np.stack([s, g, m / 255, w], 1), 0, 1) * 255).astype("u1")
        meta[name] = dict(n=len(v), i=len(t) * 3, lo=[round(float(k), 5) for k in lo], ext=round(float(ext), 5),
                          hi=[round(float(k), 4) for k in hi], pos=put(q), nor=put(nn), col=put(col), ext2=put(ex), idx=put(t.astype("<u2")))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    size = squeeze.save(OUT, meta, bytes(blob))
    print(f"packed {len(KIT)} meshes, {len(blob) / 1024:.0f} kB in {size / 1024:.0f}, {sum(len(k[6]) for k in KIT.values())} tris")


if "pictures" in sys.argv:  # models that only the menus show: node tools/studio.cjs photographs them
    KIT.clear(); ONLY.clear(); OUT = os.path.join(HERE, "renders", "pictures.json"); PICTURES(asset)
pack()
if "sheet" in sys.argv:
    from sheet import render
    render(KIT, os.path.join(HERE, "renders"))
