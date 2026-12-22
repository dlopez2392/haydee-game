"""The great set pieces of the Voyage: the rock that splits the way, gates that grind shut, and fuel for a surge."""
import math
import numpy as np
from geo import *
from things import torus, dress, solid, gem, crate, hoop, GOLD, TAU, R


def splitter(paint):  # 8.4 m of a rock fin along Z, from the bed to a broken crest; two of them meet end to end
    def f():
        a = np.linspace(0, TAU, 72, endpoint=False); rows = []
        for y in np.linspace(-15, 5.6, 60):
            w = .80 + 1.7 * ss(-6, -15, y) - .20 * ss(-1.4, -.2, y) * ss(1.2, .1, y) + .16 * ss(1, 3, y); k = 1 - .90 * ss(3.4, 5.7, y)
            c, s = np.cos(-a), np.sin(-a); rows.append(np.stack([np.sign(c) * np.abs(c) ** .55 * w * k, np.full(72, y), np.sign(s) * np.abs(s) ** .35 * 4.35 * (1 - .10 * ss(3, 5.7, y))], 1))
        g = grid(rows, cap1=True)
        # the crest is notched, the flanks are bedded in leaning layers
        crest = lambda z: 1.5 * np.abs(np.sin(z * .9 + .6)) + .9 * noise(np.stack([z * .8, 0 * z, 0 * z + 3], 1))
        g.v[:, 1] -= crest(g.v[:, 2]) * ss(1.5, 5.6, g.v[:, 1])
        edge = ss(4.4, 3.4, np.abs(g.v[:, 2]))
        d = (ridge(g.v * [.6, .30, .45] + 3, 4) - .56) * 1.0 + (np.abs((g.v[:, 1] * .55 + g.v[:, 2] * .22 + fbm(g.v * .4, 2) * 2) % 1 - .5) - .25) * .42 + (fbm(g.v * 2.1, 3) - .5) * .22
        g.v = g.v + g.normals() * (d * (.35 + .65 * edge))[:, None] * [1, .5, .4]
        return decimate(g, 900).paint(paint).of("stone")
    return f


def press(marble):  # half a gate, 15.6 m wide and 9.5 m tall; its teeth are at y = 0 and it reaches up
    def f():
        p = [crate(-7.8, 7.8, .55, 9.5, -.95, .95, "#ffffff", 0, .10)]
        for i in range(13):  # teeth that would mesh with the other half
            x = -7.2 + i * 1.2; h = .62 if i % 2 else .0; p.append(crate(x - .50, x + .50, h - .04, .75, -.86, .86, "#ffffff", 0, .07))
        for y, h, z in ((1.05, .20, 1.10), (3.55, .16, 1.06), (3.95, .16, 1.06), (7.3, .26, 1.12)): p.append(crate(-7.85, 7.85, y, y + h, -z, z, "#ffffff", 0, .05))
        for s in (-1, 1):
            for x in ((-6.6, -2.2, 2.2, 6.6) if s > 0 else ()): p.append(crate(x - .34, x + .34, 4.1, 7.3, s * .98 - .16, s * .98 + .16, "#ffffff", 0, .05))
        g = join(*p).displace(lambda v: (fbm(v * 1.4, 3) - .5) * .10).paint(marble).of("stone"); q = [g]
        for s in (1,):  # on the face you see: a frieze of waves in gold, and three eyes that burn while it moves
            for x in np.arange(-6.6, 6.7, 1.65):
                c = [(x + (.12 + .50 * t) * math.cos(1.2 + t * 7.4) * .9, 2.35 + (.12 + .50 * t) * math.sin(1.2 + t * 7.4), s * 1.00) for t in np.linspace(0, 1, 12)]; q.append(dress(tube(c, np.linspace(.05, .105, 12), 5, cap0=True), GOLD, "metal", .30))
            for x in (-4.4, 0, 4.4):
                q.append(dress(torus(.92, .13, 22, 7, "z").move(x, 5.7, s * 1.02), GOLD, "metal", .22)); q.append(gem(.60, "#ffb347", 10, 1).rot("x", s * math.pi / 2).move(x, 5.7, s * 1.02))
        return join(*q)
    return f


def charge():  # a bolt of lightning in a ring of gold: 1.9 m across
    z = [(-.10, .78), (.38, .78), (.10, .16), (.46, .16), (-.22, -.86), (-.02, -.12), (-.40, -.12)]
    def slab(k, t): return [[(x * k, y * k, t) for x, y in z]]
    rows = slab(.84, -.20) + slab(1, -.10) + slab(1, .10) + slab(.84, .20)
    b = dress(solid(grid(rows, cap0=True, cap1=True)), "#fff27a", "metal", 1.0); b.m[:] = SURFACES["none"]
    p = [b, dress(torus(.98, .075, 44, 9, "z"), GOLD, "metal", .35)]
    for i in range(6):
        a = i * TAU / 6 + .52; p.append(gem(.15, ["#ff5fd0", "#29e6ff"][i % 2], 6, 1).rot("x", math.pi / 2).move(.98 * math.cos(a), .98 * math.sin(a), .06))
    return join(*p)


def GRAND(asset, stone, marble):
    asset("ridge", crease=44, rays=22, reach=3)(splitter(stone)); asset("press", crease=40, rays=16, reach=1.4)(press(marble)); asset("charge", crease=50, ao=False)(charge)
