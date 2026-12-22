"""Landmarks you swim through: a leviathan's bones, a galleon's hold, a colossus astride the channel, a drowned forest's roots.

All of them leave the lane clear: nothing solid within 7 m of the middle between the bed and 9 m up.
"""
import math
import numpy as np
from geo import *
from things import ball, torus, dress, blade, bez, solid, lathe, gem, barnacle, crate, hoop, GOLD, TAU, R
from perils import timber, lerp_path


def bone(v, n):
    c = mix(hexc("#b79a72"), hexc("#fff3d8"), np.clip(fbm(v * [1.6, .7, 1.6], 4) * 1.7 - .30, 0, 1)); c = c * (.62 + .5 * ss(.25, .5, noise(v * [3.1, .8, 3.1] + 9)))[:, None]
    wet = ss(1.2, -.8, v[:, 1] + fbm(v * .8, 2) * 1.5); c = mix(c, c * [.62, .82, .78], wet)
    c = mix(c, hexc("#2f9f7f") * (.5 + noise(v * 3))[:, None], ss(.50, .62, fbm(v * .8 + 21, 3)) * wet); return mix(c, hexc("#d8568a") * (.5 + noise(v * 2))[:, None], ss(.58, .66, fbm(v * .7 + 50, 3)) * wet * .8)


def rib():  # one pair, from the bed to the backbone 12 m up; they stand 6.5 m apart
    p = []
    for s in (-1, 1):
        q = lerp_path([(s * 2.6, -12.6, 2.6), (s * 13.2, -15.5, 1.2), (s * 9.4, 10.5, -.6), (s * 1.0, 12.4, 0)], 34); t = np.linspace(0, 1, 34); g = tube(q, .12 + .74 * ss(0, .3, t) - .22 * ss(.7, 1, t), 9, cap0=True, flat=.62); p.append(g)
        for k in range(3): b = q[12 + k * 4]; p.append(tube(lerp_path([b, (b[0] + s * .5, b[1] + .5, b[2] + .4), (b[0] + s * (.7 + R()), b[1] + 1.2 + R(), b[2] + .8)], 5), np.linspace(.18, .03, 5), 5))
    for z in (-1.75, 1.75):  # two joints of the backbone, each with a fin of bone on top
        p.append(solid(lathe([(.001, -1.5), (1.0, -1.45), (1.18, -1.2), (.78, -.5), (.74, .5), (1.18, 1.2), (1.0, 1.45), (.001, 1.5)], 14)).rot("x", math.pi / 2).move(0, 12.9, z))
        p.append(solid(grid([[(x * w, 13.6 + y, z + d * k) for x, d in ((-.2, 0), (-.12, -.8), (.12, -.8), (.2, 0), (.12, .8), (-.12, .8))] for y, w, k in ((0, 1.3, 1), (1.0, .8, .72), (2.1, .62, .55), (2.7, .2, .3))], cap0=True, cap1=True)))
        for s in (-1, 1): p.append(tube([(s * .6, 13.1, z), (s * 1.9, 13.7, z - .3), (s * 2.7, 13.5, z - .7)], [.36, .24, .06], 7))
    g = join(*p).displace(lambda v: (fbm(v * 1.6, 3) - .5) * .16).paint(bone).of("shell"); q = [g]
    for i in range(9):
        a = R() * 2 - 1; s = 1 if a > 0 else -1; q.append(barnacle(.16 + .12 * R()).rot("z", s * 1.2).move(s * (8.4 + .8 * R()), -9 + 5 * R(), .4))
    return join(*q)


def skull():  # its open mouth faces +Z; you go in between the teeth and out through the back of the throat
    N, M = 30, 34; rows = []
    W = lambda z: 9.6 - 1.6 * ss(3, 12, z) - 3.4 * ss(9.5, 14.2, z) - 1.8 * ss(-5, -9, z)
    T = lambda z: 16.8 - 5.4 * ss(-3, 9, z) - 1.0 * ss(9, 14, z) + 1.3 * np.exp(-((z + 1.5) / 2.2) ** 2) - 2.2 * ss(-4, -9, z)
    P = lambda z: 8.6 + .5 * ss(4, 14, z)
    for z in np.linspace(-9, 14, N):
        w, t, b = float(W(z)), float(T(z)), float(P(z)); r = []
        for a in np.linspace(0, TAU, M, endpoint=False):
            c, s = math.cos(a), math.sin(a)
            r.append((w * math.copysign(abs(c) ** .80, c), b + (t - b) * s ** .72 if s > 0 else 0, z) if s > 1e-9 else (w * .90 * math.copysign(abs(c) ** .9, c), b - .7 + 1.9 * abs(s) ** .8, z))
        rows.append(r)
    top = solid(grid(rows, cap0=True, cap1=True)); v = top.v  # brow ridges, a sagittal crest and a groove down the snout
    v[:, 1] += 1.3 * np.exp(-(v[:, 0] / .7) ** 2) * ss(4, -2, v[:, 2]) * ss(11, 13, v[:, 1]) - .7 * np.exp(-((np.abs(v[:, 0]) - 2.6) / .9) ** 2) * ss(2, 6, v[:, 2]) * ss(9.6, 11, v[:, 1])
    v[:, 0] += np.sign(v[:, 0]) * .9 * np.exp(-((v[:, 2] - .2) / 2.4) ** 2 - ((v[:, 1] - 14.2) / 1.0) ** 2); p = [top]
    for s in (-1, 1):
        p.append(tube(lerp_path([(s * 6.4, 15, -4), (s * 10.5, 18.5, -7), (s * 13.4, 18, -13), (s * 12, 23, -17)], 16), np.linspace(1.35, .08, 16), 10))  # horns
        p.append(tube(lerp_path([(s * 8.9, 9.5, -7), (s * 12.2, 1, -6), (s * 11.4, -10.5, 0), (s * 5.4, -13.4, 13)], 26), 1.15 + .35 * np.sin(np.linspace(0, math.pi, 26)), 10, cap0=True))  # half the lower jaw
        for k in range(8):  # the teeth that matter: great curved ones at the front, smaller towards the hinge
            z = 13 - k * 2.2; L = [3.4, 4.6, 3.8, 3.2, 2.9, 2.6, 2.3, 2.0][k]; x = s * float(W(z)) * .90; x = s * max(abs(x), 4.6)
            p.append(tube(lerp_path([(x, 8.9, z), (x + s * .35, 8.6 - L * .5, z + .55), (x + s * .05, 8.6 - L, z + .1)], 7), np.linspace(.62, .05, 7) * (.8 + .06 * L), 8))
        for k in range(6):
            q = lerp_path([(s * 11.4, -10.5, 0), (s * 9.8, -12, 6), (s * 5.4, -13.4, 13)], 6)[k]; p.append(tube([(q[0], q[1], q[2]), (q[0] + s * .35, q[1] + 1.9, q[2] + .3), (q[0], q[1] + 3.3, q[2])], [.6, .4, .05], 8))
    g = join(*p).displace(lambda v: (fbm(v * .9, 4) - .5) * .42).paint(bone).of("shell"); q = [g]
    for s in (-1, 1):  # sockets, and a light nobody has explained
        q.append(ball(s * 6.6, 13.6, 2.2, 1.9, 1.5, 1.9, "#120c18", 3, 0, 0, "none")); q.append(torus(1.85, .42, 22, 8, "z").displace(lambda v: (fbm(v * 2, 2) - .5) * .2).paint(bone).of("shell").rot("y", s * .85).move(s * 6.9, 13.6, 3.5)); q.append(ball(s * 7.2, 13.6, 3.55, .55, .55, .55, "#46ffd8", 2, 1.0))
        q.append(ball(s * 1.6, 11.6, 12.7, .75, .5, 1.1, "#120c18", 2, 0, 0, "none"))
    return join(*q).scale(.86, 1, 1)


def planked(v, n):
    c = timber("#3f2c24", "#a87148", .64)(v, n); return c * (.52 + .5 * ss(.02, .10, np.abs((v[:, 1] * 1.25 + .06 * v[:, 2]) % 1 - .5)))[:, None]


SIDE = [(0, -14.2), (5.5, -13.6), (8.8, -10.5), (9.9, -5.5), (10.1, 0), (9.5, 4.2), (9.1, 6.6)]
def side_at(t): k = t * (len(SIDE) - 1); i = min(int(k), len(SIDE) - 2); f = k - i; return tuple(SIDE[i][q] * (1 - f) + SIDE[i + 1][q] * f for q in (0, 1))


def hold():  # nine metres of a galleon's hull with the decks gone; rows of them make a ship
    N, M = 13, 24; rows = []
    for t in np.linspace(-1, 1, 2 * M): x, y = side_at(abs(t)); rows.append([(math.copysign(x, t) if x else 0, y, z) for z in np.linspace(-4.6, 4.6, N)])
    v = np.array(rows); f = [(i * N + j, i * N + j + 1, (i + 1) * N + j + 1, (i + 1) * N + j) for i in range(2 * M - 1) for j in range(N - 1)]; hull = Geo(v.reshape(-1, 3), f); keep = []
    for q in f:  # planks have sprung, some whole runs of them
        c = hull.v[list(q)].mean(0); run = math.floor(c[1] * 1.25 + .06 * c[2] + .5); hole = noise(np.array([[run * 3.7 + (9 if c[0] > 0 else 0), 1.5, c[2] * .30 + 7]]))[0]
        if hole + .16 * ss(2, 7, c[1]) < .66: keep.append(q)
    hull.f = keep + [q[::-1] for q in keep]; hull.displace(lambda v: (noise(v * [.7, 2.2, .5]) - .5) * .22); p = [hull.paint(planked).of("plank")]
    for z in (-3.1, 0, 3.1):
        for s in (-1, 1):
            top = 1 if R() > .3 else .86; q = [(s * (side_at(t * top)[0] - .28), side_at(t * top)[1] + (.3 if t < .3 else 0), z) for t in np.linspace(.02, 1, 16)]; p.append(tube(q, np.linspace(.42, .26, 16), 7, cap0=True).paint(timber()).of("wood"))
    for s in (-1, 1):
        for y, r in ((6.7, .30), (2.4, .22), (-3.4, .24)): p.append(tube([(s * (9.15 if y > 5 else 9.95 if y > 0 else 10.1), y + .06 * math.sin(z), z) for z in np.linspace(-4.6, 4.6, 8)], r, 7, cap0=True).paint(timber("#5a3f2e", "#c08a5a")).of("wood"))
        for z in np.linspace(-4, 4, 6): p.append(dress(lathe([(.09, 0), (.17, .3), (.08, .7), (.15, 1.0), (.09, 1.25)], 7).move(s * 9.15, 6.8, z), "#c89a5a", "wood"))
        for z in (-1.55, 1.55):  # gun ports, the guns still run out
            p.append(crate(s * 9.6 - .3, s * 9.6 + .5, -1.9, -.3, z - .8, z + .8, "#ffffff").paint(timber("#7a2a22", "#c2543a")).of("plank"))
            p.append(solid(lathe([(.001, 0), (.36, 0), (.38, .3), (.30, .5), (.26, 1.7), (.34, 1.8), (.34, 2.0), (.20, 2.0), (.18, 1.5), (.001, 1.5)], 12)).rot("z", s * math.pi / 2).move(s * 9.4, -1.1, z).paint(lambda v, n: mix(hexc("#39424a"), hexc("#a8542c"), ss(.45, .65, fbm(v * 2 + 4, 3)))).of("metal"))
    p.append(tube([(0, -14.3, z) for z in np.linspace(-4.6, 4.6, 6)], .55, 7, cap0=True).paint(timber()).of("wood"))
    for z, s in ((-1.6, 1), (2.2, -1)):  # lamps that never went out
        p.append(tube([(s * 9.0, 5.6, z), (s * 8.0, 6.0, z), (s * 7.7, 5.4, z)], .07, 5, cap0=True).paint(timber()).of("wood")); p.append(dress(lathe([(.001, .5), (.30, .32), (.34, .2), (.28, .16), (.28, -.42), (.36, -.46), (.30, -.56), (.001, -.6)], 8).move(s * 7.7, 4.8, z), "#c08a3a", "metal")); p.append(ball(s * 7.7, 4.7, z, .24, .32, .24, "#ffc24a", 2, 1.0, 0, "none"))
    return join(*p).scale(.84, 1, 1)


def mast():  # stands beside the hull and leans in over it; its foot is at the origin
    m = tube([(0, -8, 0), (.2, 6, 0), (.7, 17, -.4), (1.0, 22, -.6)], [.75, .66, .46, .20], 12, cap0=True).paint(timber()).of("wood"); p = [m]
    for y, w in ((11.2, 6.6), (17.4, 4.4)):
        p.append(tube([(-w, y - .5, .5), (.4, y, .55), (w, y + .4, .5)], [.15, .27, .14], 8, cap0=True).paint(timber()).of("wood")); n = 17; sail = []
        for i in range(n):
            u = i / (n - 1); sail.append([(-w * .92 + 1.84 * w * u, y - .3 + .8 * u - (3.2 + 2.6 * noise(np.array([[u * 5, y, 1]]))[0]) * q, .5 + 1.3 * math.sin(math.pi * q) * math.sin(math.pi * u)) for q in np.linspace(0, 1, 10)])
        s = grid(sail); s.f = [f for f in s.f if noise(np.array([s.v[list(f)].mean(0) * .7 + 9]))[0] < .68 and max(f) - min(f) < 30]; s.f += [f[::-1] for f in s.f]
        s.paint(lambda v, n: mix(hexc("#b79a6e"), hexc("#fff0cc"), fbm(v, 3)) * (.72 + .4 * noise(v * [3, 1, 3]))[:, None]).of("fin"); s.s = ss(y - .5, y - 5, s.v[:, 1]) * .7; p.append(s)
    p.append(dress(solid(lathe([(.7, 0), (1.25, .2), (1.3, 1.0), (1.15, 1.0), (1.1, .3), (.6, .25)], 14)).move(.55, 14.2, -.3).paint(timber()), None, "wood"))
    for s in (-1, 1): p.append(tube([(s * 3.2, -6, 1.2), (.75, 14.4, -.2)], .06, 5).paint(timber("#6a5638", "#c8a878", 2)).of("rope"))
    return join(*p)


def stern():  # the great cabin across the far end, stove in below; windows lit, two lanterns above
    p = []; out = [(-9.6, -13.6), (-10.6, -5), (-10.9, 2), (-10.2, 9), (-8.6, 18), (8.6, 18), (10.2, 9), (10.9, 2), (10.6, -5), (9.6, -13.6)]; hole = [(-7.4, -14.2), (-8.2, -8), (-7.9, -1), (-8.3, 5), (-7.4, 9.7), (7.0, 9.9), (8.3, 4.6), (7.7, -1.6), (8.3, -8), (7.4, -14.2)]
    fine = lambda pts, k: np.array([np.interp(np.linspace(0, len(pts) - 1, k), range(len(pts)), [q[i] for q in pts]) for i in (0, 1)]).T
    a, b = fine(out, 64), fine(hole, 64); b = b + np.array([[.45 * (noise(np.array([[i * 1.7, 2, 0]]))[0] - .5) * 2, .5 * (R() - .5)] for i in range(64)]); rows = []
    for z in (.7, -.7): rows += [[(*(a[i] * (1 - t) + b[i] * t), z) for i in range(64)] for t in (np.linspace(0, 1, 9) if z > 0 else np.linspace(1, 0, 9))]
    v = np.array(rows); R0, S = v.shape[:2]; f = [(i * S + j, i * S + j + 1, ((i + 1) % R0) * S + j + 1, ((i + 1) % R0) * S + j) for i in range(R0) for j in range(S - 1)]; g = solid(Geo(v.reshape(-1, 3), f)); p.append(g.paint(planked).of("plank"))
    for x in np.linspace(-6.4, 6.4, 6):  # windows, with a carved frame each
        p.append(crate(x - .82, x + .82, 11.6, 14.4, -.86, .86, "#ffb84a", .85, .08)); p[-1].m[:] = 0
        for dx in (-.9, 0, .9): p.append(crate(x + dx - .10, x + dx + .10, 11.4, 14.6, -1.0, 1.0, GOLD, 0, .04).of("metal"))
        for y in (11.4, 13.0, 14.5): p.append(crate(x - 1.0, x + 1.0, y - .10, y + .10, -1.0, 1.0, GOLD, 0, .04).of("metal"))
    for y, w in ((10.6, 9.9), (15.6, 9.3), (17.9, 8.9)): p.append(crate(-w, w, y - .28, y + .28, -1.05, 1.05, GOLD, 0, .10).of("metal"))
    for s in (-1, 1):
        c = [(s * (6.6 - (.3 + 1.5 * t) * math.cos(t * 9)), 19.0 + (.3 + 1.5 * t) * math.sin(t * 9) * .8, 0) for t in np.linspace(0, 1, 26)]; p.append(dress(tube(c, np.linspace(.12, .42, 26), 8, cap0=True), GOLD, "metal"))
        p.append(tube([(s * 9.8, 9, 0), (s * 10.4, 14, .3), (s * 10.0, 18.4, 0)], [.5, .42, .3], 9, cap0=True).paint(timber()).of("wood")); p.append(dress(lathe([(.001, 1.5), (.55, .95), (.72, .7), (.6, .6), (.6, -.7), (.76, -.8), (.6, -1.1), (.001, -1.4)], 8).move(s * 10, 20.2, 0), GOLD, "metal")); p.append(ball(s * 10, 20.1, 0, .54, .68, .54, "#ffc24a", 2, 1.0, 0, "none"))
    p.append(gem(1.5, "#ff5a4a", 10, .9).rot("x", math.pi / 2).move(0, 16.8, 1.2)); return join(*p).scale(.88, 1, 1)


def colossus(marble):  # astride the channel with a flame held up in one hand and a trident in the other; it faces +Z
    def f():
        p, gold = [], []
        for s in (-1, 1):
            p.append(crate(s * 9.4 - 2.8, s * 9.4 + 2.8, -15.5, -12.6, -3.4, 3.4, "#ffffff", 0, .25)); p.append(ico(3, 1).scale(1.9, 1.2, 3.1).move(s * 9.3, -12.0, .8))
            p.append(tube(lerp_path([(s * 9.3, -12.2, 0), (s * 9.4, -5, -.3), (s * 8.7, 1.5, .5), (s * 7.4, 6, .3), (s * 5.2, 12, 0), (s * 2.6, 19, 0)], 24), np.interp(np.linspace(0, 1, 24), [0, .12, .28, .42, .5, .75, 1], [1.35, 1.2, 1.75, 1.45, 1.55, 2.35, 2.7]), 18, cap0=True))
            for y, x, r in ((-10.4, 9.32, 1.42), (2.4, 8.55, 1.72)): gold.append(hoop(r, .22, .42, 26).move(s * x, y, .3 if y > 0 else -.1))
            gold.append(ico(2, 1).scale(.9, 1.3, .5).move(s * 8.4, 3.0, 2.0))
        k = np.linspace(0, TAU, 72, endpoint=False)  # a pleated kilt under a banded belt
        p.append(solid(grid([[(math.cos(-a) * w * (1 + .055 * q * math.cos(a * 18)), y - .5 * q * abs(math.sin(a)), math.sin(-a) * w * .72 * (1 + .055 * q * math.cos(a * 18))) for a in k] for y, w, q in ((12.4, 5.5, 1), (12.6, 5.7, 1), (15, 5.0, .8), (17.5, 4.3, .5), (19.6, 3.75, .1), (19.8, 2.4, 0))], cap0=True, cap1=True)))
        gold.append(hoop(3.85, .30, .8, 40).scale(1, 1, .74).move(0, 19.8, 0))
        def loft(rows, n=34): return solid(grid([[(math.copysign(abs(math.cos(-a)) ** .85, math.cos(-a)) * w, y, z + math.copysign(abs(math.sin(-a)) ** .9, math.sin(-a)) * d) for a in np.linspace(0, TAU, n, endpoint=False)] for y, w, d, z in rows], cap0=True, cap1=True))
        t = loft([(19.4, 3.5, 2.5, 0), (21.5, 3.25, 2.3, 0), (24, 3.8, 2.6, .1), (26.5, 4.8, 3.0, .25), (28.4, 5.4, 3.0, .15), (29.8, 5.2, 2.6, 0), (30.8, 3.2, 1.9, 0), (31.5, 1.5, 1.4, 0), (33, 1.3, 1.3, .1)]); v = t.v  # chest, ribs and belly
        v[:, 2] += (ss(1, 2.6, v[:, 2]) * (.55 * np.exp(-((np.abs(v[:, 0]) - 2.2) / 1.5) ** 2 - ((v[:, 1] - 27.6) / 1.5) ** 2) + .22 * np.sin(v[:, 1] * 2.6) * np.exp(-(np.abs(v[:, 0]) / 2.0) ** 4) * ss(26, 25, v[:, 1]))); p.append(t)
        gold.append(torus(2.7, .34, 34, 8).scale(1.25, 1, .92).move(0, 30.7, .1)); gold.append(torus(1.0, .16, 24, 8, "z").move(0, 27.4, 3.35))
        p.append(tube(lerp_path([(4.7, 29.2, 0), (8.2, 28.6, .4), (9.2, 32, 1.4), (8.4, 38.4, 1.8)], 16), np.interp(np.linspace(0, 1, 16), [0, .3, .5, .65, 1], [1.75, 1.45, 1.1, 1.25, .75]), 14, cap0=True)); p.append(ico(3, 1).scale(1.0, 1.1, 1.0).move(8.4, 39, 1.8))
        gold.append(solid(lathe([(.001, 0), (.8, 0), (.5, .5), (.45, 1.1), (1.5, 1.8), (2.4, 2.7), (2.7, 3.5), (2.4, 3.5), (1.9, 2.6), (.001, 2.0)], 22)).move(8.4, 39.6, 1.8))
        p.append(tube(lerp_path([(-4.7, 29.2, 0), (-8.8, 28, 0), (-10.2, 23.5, .4), (-10.4, 19, 1.2)], 16), np.interp(np.linspace(0, 1, 16), [0, .3, .5, .65, 1], [1.75, 1.5, 1.1, 1.2, .8]), 14, cap0=True)); p.append(ico(3, 1).scale(1.1, 1.1, 1.1).move(-10.5, 18.4, 1.3))
        for y, x, r in ((21.5, -10.45, 1.22), (35.6, 8.95, 1.12)): gold.append(hoop(r, .2, .8, 22).move(x, y, .8 if x < 0 else 1.65))
        gold.append(tube([(-10.6, -14, 1.6), (-10.55, 12, 1.5), (-10.5, 36, 1.3)], .42, 10, cap0=True))
        for d in (-1, 0, 1): gold.append(tube(lerp_path([(-10.5, 35.4, 1.3), (-10.5 + d * 2.6, 35.8, 1.3), (-10.5 + d * 2.1, 40, 1.3), (-10.5 + d * 1.9, 42.4 + (1.6 if d == 0 else 0), 1.3)], 12), np.append(np.linspace(.40, .30, 9), [.62, .34, .03]), 9))
        # the helm hides whatever face it had
        h = loft([(32.4, 2.0, 2.0, .3), (33.0, 2.25, 2.35, .35), (35, 2.35, 2.55, .2), (37, 2.3, 2.5, 0), (38.4, 1.75, 1.95, -.1), (39.2, .7, .9, -.1)], 30); gold.append(h)
        gold.append(solid(grid([[(x * .26, 36.8 + math.sin(a) * r, -.4 - math.cos(a) * r * 1.05) for x, r in ((-1, 2.4), (-1.2, 4.1), (0, 4.5), (1.2, 4.1), (1, 2.4))] for a in np.linspace(.25, 2.9, 22)], cap0=True, cap1=True)))
        g = join(*p).displace(lambda v: (fbm(v * .8, 4) - .5) * .34).paint(marble).of("stone"); m = join(*gold).displace(lambda v: (fbm(v * 1.4, 3) - .5) * .10); m.paint(lambda v, n: mix(mix(hexc("#2f8f78"), hexc("#7fd8b0"), fbm(v * 1.5, 3)), hexc("#e8b04a"), ss(.40, .58, fbm(v * .9 + 5, 3) + .10 * n[:, 1]))).of("metal"); q = [g, m]
        for s in (-1, 1): q.append(ball(s * .85, 35.1, 2.62, .62, .26, .24, "#ffcf5a", 2, 1.0, 0, "none").rot("z", 0))
        q.append(crate(-.16, .16, 32.8, 34.6, 2.4, 2.95, "#15101a")); q.append(gem(.8, "#46ffd8", 10, 1).rot("x", math.pi / 2).move(0, 27.4, 3.4))
        for i, (x, y, z, r) in enumerate([(0, 0, 0, 1.7), (.6, 1.2, .2, 1.3), (-.6, 1.4, -.2, 1.2), (.1, 2.7, 0, 1.0), (-.2, 4.0, .1, .6), (.1, 5.0, 0, .3)]): q.append(ball(8.4 + x, 43.0 + y, 1.8 + z, r, r * 1.35, r, ["#ff7a2a", "#ff9a3a", "#ffb84a", "#ffd86a", "#fff0a0", "#fffbe0"][i], 2, 1.0, 0, "none"))
        return join(*q)
    return f


def roots(foliage):  # what is left of a forest: limbs from the bed that meet overhead, hung with lights
    def f():
        p, k = [], 0
        for s in (-1, 1):
            for z0, z1, w, h in ((-2.6, .8, 1.15, 12.2), (2.4, -1.0, .95, 13.2), (.2, 2.6, .65, 10.6)):
                a = lerp_path([(s * (11 + 2 * R()), -15.5, z0 * 1.4), (s * 7.8, -7, z0), (s * (12.5 + R()), 5, z0 * .6), (s * 6, h, z1), (-s * 2.6, h + .8, z1 * .6), (-s * 6, h - 1.4 + R(), z1)], 34); t = np.linspace(0, 1, 34); a = [np.array(q) + .34 * np.array([math.sin(i * .9 + k), .5 * math.sin(i * .7 + 2 * k), math.cos(i * .8 + k)]) for i, q in enumerate(a)]
                p.append(tube(a, w * (1.35 - .55 * ss(0, .2, t) - .45 * t - .28 * ss(.85, 1, t)), 10, cap0=True)); k += 1
                for _ in range(3):  # side shoots
                    i = 5 + int(R() * 18); b = a[i]; d = np.array([s * (1 + 1.6 * R()), .6 + 2 * R(), (R() - .5) * 4]); p.append(tube(lerp_path([b, b + d * .6 + [0, .5, 0], b + d * 1.3], 7), np.linspace(w * .42, .05, 7), 6))
        g = join(*p).displace(lambda v: (ridge(v * [1.1, .5, 1.1], 3) - .55) * .5).paint(timber("#3c2a2c", "#a87a56", .50)).of("wood"); q = [g]
        for x, y, z, r in ((-5, 12.8, .4, 1.5), (0, 13.6, 0, 1.7), (5.2, 12.6, -.6, 1.5), (11.6, 6.4, .8, 1.1), (-11.8, 6.2, -.8, 1.1)): q.append(foliage(x, y, z, r))
        for i in range(12):  # creepers, each with a light at the end
            x = -7.5 + 15 * (i + .5) / 12 + (R() - .5); L = 1.6 + 2.6 * R() * (1 if abs(x) > 3 else .45); y = 12.4 - .035 * x * x; z = (R() - .5) * 3; c = tube([(x, y, z), (x + .1, y - L * .5, z), (x, y - L, z)], .05, 4); c.paint(lambda v, n: np.broadcast_to(hexc("#4f9a4a"), v.shape)).of("coral"); c.s = ss(y, y - L, c.v[:, 1]) * .9; q.append(c)
            q.append(ball(x, y - L - .15, z, .20, .27, .20, ["#8affc0", "#ffe27a", "#7ad8ff"][i % 3], 1, 1.0, .9, "none"))
        return join(*q)
    return f


def LAND(asset, marble, foliage):
    asset("rib", crease=60, rays=16, reach=3)(rib); asset("skull", crease=60, rays=16, reach=5)(skull); asset("hold", crease=42, rays=14, reach=4)(hold); asset("mast", crease=48, rays=12, reach=3)(mast)
    asset("stern", crease=40, rays=12, reach=4)(stern); asset("colossus", crease=52, rays=16, reach=5)(colossus(marble)); asset("roots", crease=60, rays=14, reach=4)(roots(foliage))
