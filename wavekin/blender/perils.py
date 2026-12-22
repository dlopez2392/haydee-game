"""The Voyage: what hunts, swings and falls, and the landmarks that tell one place from another."""
import math
import numpy as np
from geo import *
from things import ball, torus, dress, blade, bez, solid, lathe, gem, star5, barnacle, mottle, crate, rivets, col, hoop, GOLD, TAU, R


def lerp_path(pts, n):
    f = bez(*pts); return [f(q) for q in np.linspace(0, 1, n)]


def rusty(v, n):
    c = mix(hexc("#46525e"), hexc("#b4562a"), ss(.42, .66, fbm(v * 1.9 + 4, 4))); return c * (.7 + .5 * noise(v * 9))[:, None]


def timber(lo="#4a3226", hi="#a8764e", moss=.62):
    def f(v, n):
        c = mix(hexc(lo), hexc(hi), noise(v * [2.2, .9, 7]) * .6 + fbm(v * 1.1, 3) * .4); wet = ss(.9, -.6, v[:, 1] + fbm(v, 2) * .6)
        c = mix(c, c * [.50, .62, .60], wet); return mix(c, hexc("#3f9a52") * (.5 + noise(v * 3))[:, None], ss(moss - .08, moss + .08, fbm(v * .9 + 11, 3)) * ss(-.1, .7, n[:, 1] + .3 * wet))
    return f


# ---- Wreckers' Coast
def anchor():  # hangs by its ring at y = 1.7; 2.6 m tall
    p = [tube([(0, 1.35, 0), (0, .2, 0), (0, -1.02, 0)], [.13, .17, .24], 10, cap0=True)]
    p.append(torus(.26, .075, 20, 8, "x").move(0, 1.58, 0)); p.append(tube([(-.95, 1.02, 0), (0, 1.08, 0), (.95, 1.02, 0)], [.10, .14, .10], 9, cap0=True)); p += [ball(s * 1.0, 1.02, 0, .17, .17, .17, "#ffffff", 2) for s in (-1, 1)]
    for s in (-1, 1):
        p.append(tube(lerp_path([(0, -.98, 0), (s * .75, -1.06, 0), (s * 1.12, -.42, 0), (s * 1.16, -.02, 0)], 12), np.linspace(.23, .10, 12), 10))
        p.append(solid(grid([[(s * (1.08 + .02 * k) + x * .10, -.45 + y, z) for x, y, z in ((0, -.22, -.30 * w), (-1.2 * s, 0, 0), (0, -.22, .30 * w), (.8 * s, 0, 0))] for k, w, y0 in ((0, 1, 0),)] + [[(s * 1.10 + x * .07, .32 + y, z) for x, y, z in ((0, 0, -.05), (-.5 * s, .02, 0), (0, 0, .05), (.5 * s, .02, 0))]], cap0=True, cap1=True)))
    g = join(*p).paint(rusty).of("metal"); q = [g]
    for i in range(16):
        k = R() * 2 - 1; q.append(barnacle(.07 + .05 * R()).rot("x", math.pi / 2 * (1 if i % 2 else -1)).move(k * .75, -.95 + .25 * abs(k) + (R() - .5) * .1, (.2 if i % 2 else -.2)))
    for i in range(5): q.append(dress(blade(bez((-.6 + i * .3, -1.0, .1), (-.7 + i * .3, -1.4, .15), (-.6 + i * .32, -1.9 - .3 * R(), .2)), bez((-.45 + i * .3, -1.0, .1), (-.5 + i * .3, -1.4, .1), (-.55 + i * .32, -1.95, .2)), .02, (0, 0, 1), 8, 4), "#4fae5a", "fin", 0, .4))
    return join(*q)


def chain():  # 2 m of it, from y = 0 to 2
    p = []
    for i in range(5):
        g = torus(.15, .055, 14, 7, "z" if i % 2 else "x"); g.v[:, 1] *= 1.75; p.append(g.move(0, .2 + i * .4, 0))
    return join(*p).paint(rusty).of("metal")


def gallows():  # a wrecker's crane across the lane; the beam is at y = 14
    p = []
    for s in (-1, 1):
        for k in (-1, 1): p.append(tube([(s * 10.6 + k * .5, -15, k * 1.9), (s * 10.2 + k * .2, 0, k * .9), (s * 9.9, 15, 0)], [.55, .46, .36], 11, cap0=True))
        for y in (-3, 1.4, 6.5, 11): p.append(tube([(s * 10.3, y, -1.7 + y * .08), (s * 10.2, y + .8, 1.7 - y * .08)], [.2, .2], 7, cap0=True))
        p.append(tube([(s * 10, 8.5, 0), (s * 6.4, 13.9, 0)], [.28, .24], 8, cap0=True))
    x = np.linspace(-12.6, 12.6, 20); p.append(tube(np.stack([x, 14.2 + .25 * np.sin(x * .3), 0 * x], 1), .52 - .012 * np.abs(x), 12, cap0=True))
    g = join(*p).displace(lambda v: (noise(v * [2.5, .8, 2.5]) - .5) * .14).paint(timber()).of("plank"); q = [g]
    for s in (-1, 1):
        for y in (0.6, 11.2): q.append(dress(torus(.62, .10, 16, 6).move(s * 10.05, y, .3 if y < 5 else 0).scale(1, 1, 1), "#c9a878", "fin"))
        q += [ball(s * 7.4, 12.35, 0, .34, .42, .34, "#ffb347", 2, 1, 0, "none"), dress(hoop(.36, .04, .05, 12, 12.78).move(s * 7.4, 0, 0), "#4a4038", "metal"), dress(tube([(s * 7.4, 12.8, 0), (s * 7.4, 13.9, 0)], [.03, .03], 5), "#6a5a4a", "metal"), dress(torus(.40, .05, 12, 5).move(s * 7.4, 11.95, 0), "#4a4038", "metal")]
    for i in range(26):
        s = -1 if i % 2 else 1; q.append(barnacle(.12 + .10 * R()).rot("x", math.pi / 2).move(s * (10.2 + (R() - .5) * .8), -2.5 + 3.0 * R(), 1.45))
    return join(*q)


def pile():  # harbour piling: seven posts lashed together, 1.5 m in radius
    p = []; tops = []
    for i in range(7):
        a = i * TAU / 6; r = 0 if i == 6 else .98; h = 5.2 + 2.6 * R() if i < 6 else 8.4; x, z = r * math.cos(a), r * math.sin(a); tops.append((x, h, z))
        p.append(tube([(x * 1.5, -15, z * 1.5), (x * 1.06, -4, z * 1.06), (x, h - .25, z), (x, h, z)], [.62, .56, .50, .40], 11))
    g = join(*p).displace(lambda v: (noise(v * [2, .5, 2]) - .5) * .20).paint(timber()).of("wood"); q = [g]
    for y in (2.1, 2.45, 2.8, -4.2, -4.6): q.append(dress(torus(1.50 if y > 0 else 1.62, .13, 26, 7).rot("x", .05).move(0, y, 0), "#d8b98a", "fin"))
    for i in range(34):
        a = R() * TAU; y = -5 + 5.6 * R(); q.append(barnacle(.12 + .12 * R(), ["#f4e6d2", "#e8c8d8", "#c8e0d8"][i % 3]).rot("x", math.pi / 2).rot("y", a).move(1.46 * math.sin(a), y, 1.46 * math.cos(a)))
    for i in range(8):
        a = R() * TAU; b = np.array([1.4 * math.sin(a), .2, 1.4 * math.cos(a)]); q.append(dress(blade(bez(b, b * 1.12 + [0, -1, 0], b * 1.1 + [0, -2.6, 0]), bez(b + [.35, 0, 0], b * 1.1 + [.4, -1, 0], b * 1.1 + [.1, -2.7, 0]), .02, (0, 0, 1), 9, 4), "#4fae5a", "fin", 0, .5))
    return join(*q)


def wreck():  # the fore half of a galleon, heeled over, 24 m long; its bow points along -Z
    N, M = 34, 22; z = np.linspace(-14, 9, N); rows = []
    def half(zz): return 4.3 * ss(-14.2, -5, zz) ** .62 + .15
    def keel(zz): return -3.6 + 3.9 * ss(-9, -14.2, zz) ** 1.6
    def rail(zz): return 4.1 + 2.2 * ss(-4, -14, zz)
    for zz in z:
        b, k, r = half(zz), keel(zz), rail(zz); q = np.linspace(-1, 1, M); rows.append([(math.copysign(b * min(1, abs(s) * 1.9) ** .7 * (1 - .10 * ss(.5, 1, abs(s))), s), k + (r - k) * abs(s) ** 1.35, zz) for s in q])
    g = grid(rows); keep = []  # planks have sprung and rotted away towards the break
    for f in g.f:
        c = g.v[list(f)].mean(0); hole = noise(np.array([[c[0] * .35 + 5, c[1] * .9, c[2] * .28]]))[0]
        if hole + .42 * ss(2, 9.5, c[2]) < .80: keep.append(f)
    g.f = keep + [f[::-1] for f in keep]; hull = g
    def planks(v, n):
        c = timber("#3f2c24", "#9a6a46", .66)(v, n); seam = np.abs((v[:, 1] * 1.6 + .15 * v[:, 2]) % 1 - .5); c = c * (.55 + .5 * ss(.02, .10, seam))[:, None]
        return mix(c, hexc("#c89a3a") * .9, ss(.12, .05, np.abs(v[:, 1] - 3.2 - 2.0 * ss(-4, -14, v[:, 2]))) * .8)
    hull.paint(planks).of("plank"); p = [hull]
    for zz in np.arange(-12, 10.5, 1.55):
        b, k, r = half(zz) * .96, keel(zz) + .12, rail(zz) - (0 if zz < 4 else 2.2 * R())
        for s in (-1, 1): p.append(dress(tube([(s * b * min(1, q * 1.9) ** .7 * (1 - .10 * ss(.5, 1, q)), k + (r + .3 - k) * q ** 1.35, zz) for q in np.linspace(.02, 1, 9)], np.linspace(.26, .15, 9), 6, cap0=True).paint(timber()), None, "plank"))
    p.append(tube([(0, keel(q) - .15, q) for q in np.linspace(-14.2, 10.5, 16)], .34, 7, cap0=True).paint(timber()).of("plank"))
    for zz in np.arange(-11.5, 3, .55):  # deck
        if R() < .8: p.append(crate(-half(zz) * .86, half(zz) * .86, 2.7 + 1.7 * ss(-4, -14, zz), 2.86 + 1.7 * ss(-4, -14, zz), zz, zz + .48, "#8a6242").paint(timber("#5a3f2e", "#b08660")).of("plank"))
    p.append(tube([(0, 5.6, -12.5), (0, 8.2, -17.5), (0, 9.4, -21)], [.42, .30, .14], 9, cap0=True).paint(timber()).of("wood"))
    m = tube([(0, -2, -3), (.2, 6, -3.1), (.5, 14.5, -3.6), (.7, 15.2, -3.7)], [.55, .5, .38, .15], 11).paint(timber()).of("wood"); p.append(m)
    p.append(tube([(-5.2, 10.6, -3.3), (.4, 11.3, -3.8), (5.6, 12.4, -3.3)], [.14, .24, .12], 8, cap0=True).paint(timber()).of("wood"))
    n = 15; sail = []  # what is left of the sail
    for i in range(n):
        u = i / (n - 1); sail.append([(-4.6 + 9.6 * u, 10.75 + 1.4 * u - (3.0 + 3.6 * noise(np.array([[u * 5, 3, 1]]))[0]) * w, -4.0 - 1.1 * math.sin(math.pi * w) * math.sin(math.pi * u)) for w in np.linspace(0, 1, 9)])
    s = grid(sail); s.f = [f for f in s.f if noise(np.array([s.v[list(f)].mean(0) * .8 + 9]))[0] < .66]; s.f += [f[::-1] for f in s.f]; s.paint(lambda v, nn: mix(hexc("#c9b48e"), hexc("#f3e6c4"), fbm(v, 3)) * (.75 + .35 * noise(v * [3, 1, 3]))[:, None]).of("fin"); s.s = .35 * ss(11, 6, s.v[:, 1]); p.append(s)
    for a, b in [((.4, 14, -3.6), (3.9, 4.2, 1)), ((.4, 14, -3.6), (-3.9, 4.2, 1)), ((.4, 14, -3.6), (0, 8.4, -18)), ((.4, 13, -3.6), (3.8, 4.6, -6)), ((.4, 13, -3.6), (-3.8, 4.6, -6))]: p.append(dress(tube([a, tuple((np.array(a) + b) / 2 - [0, .8, 0]), b], [.045] * 3, 4), "#c9a878"))
    q = np.linspace(0, 1, 9); fig = [ball(0, 5.4, -15.1, .55, .75, .8, GOLD, 3, .10, 0, "metal")] + [dress(blade(bez((s * .3, 5.3, -14.6), (s * 1.6, 6.2, -14), (s * 2.0, 7.2, -12.6)), bez((s * .3, 4.8, -14), (s * 1.2, 5.4, -13.4), (s * 2.0, 7.0, -12.4)), .10), GOLD, "metal", .1) for s in (-1, 1)]; p += fig
    for i in range(30):
        zz = -11 + 18 * R(); s = 1 if R() < .5 else -1; q = .25 + .45 * R(); b = half(zz); p.append(barnacle(.16 + .16 * R(), ["#f4e6d2", "#e8c8d8", "#ff9f7a"][i % 3]).rot("z", -s * math.pi / 2).move(s * b * min(1, q * 1.9) ** .7 * 1.0, keel(zz) + (rail(zz) - keel(zz)) * q ** 1.35, zz))
    return join(*p).rot("z", .20).rot("x", -.10)


def lighthouse():  # on its own rock, 27 m to the lamp
    a = np.linspace(0, TAU, 40, endpoint=False); rows = [np.stack([np.cos(-a) * r, np.full(40, y), np.sin(-a) * r], 1) for y, r in zip(np.linspace(-9, 3.4, 18), 10.5 * (1 - .62 * np.linspace(0, 1, 18) ** 1.5))]
    rock = decimate(grid(rows, cap1=True).displace(lambda v: (ridge(v * .22, 4) - .55) * 3.0), 900); rock.paint(lambda v, n: mix(mix(hexc("#4a4a58"), hexc("#a89a94"), fbm(v * .7, 4)), hexc("#4fae4a") * .8, ss(.6, .85, n[:, 1]) * ss(1.5, 2.6, v[:, 1])) * (1 - .45 * ss(1.2, -.4, v[:, 1]))[:, None]).of("stone")
    y = np.linspace(2.4, 21, 40); r = 2.5 - .95 * (y - 2.4) / 18.6; t = lathe([(q, k) for q, k in zip(r, y)], 30); t.paint(lambda v, n: np.where((((v[:, 1] - 2.4) / 3.7).astype(int) % 2 == 0)[:, None], hexc("#f6ead8"), hexc("#d8352f")) * (.72 + .4 * fbm(v * 1.2, 3))[:, None]).of("stone")
    p = [rock, t, dress(lathe([(1.6, 21), (2.5, 21.2), (2.5, 21.6), (1.3, 21.6)], 30), "#4a4550", "stone"), dress(lathe([(1.15, 21.6), (1.15, 24.4)], 20), "#fff0b8", "none", 1), dress(lathe([(1.7, 24.3), (1.75, 24.6), (1.0, 25.8), (.2, 26.6), (.001, 27.4)], 20), "#b8322e", "metal"), dress(torus(2.4, .05, 26, 5).move(0, 22.5, 0), "#3a3640", "metal")]
    for i in range(12): q = i * TAU / 12; p.append(dress(tube([(2.4 * math.cos(q), 21.6, 2.4 * math.sin(q)), (2.4 * math.cos(q), 22.5, 2.4 * math.sin(q))], [.045, .045], 5), "#3a3640", "metal"))
    for i in range(6): q = i * TAU / 6; p.append(dress(tube([(1.2 * math.cos(q), 21.6, 1.2 * math.sin(q)), (1.2 * math.cos(q), 24.4, 1.2 * math.sin(q))], [.07, .07], 5), "#3a3640", "metal"))
    for k, (yy, q) in enumerate([(6, 1.2), (10, 2.0), (14, 1.0), (18, 1.7)]): rr = 2.5 - .95 * (yy - 2.4) / 18.6; p.append(crate(-.32, .32, -.55, .55, -.12, .12, "#ffc76a", .9).move(0, yy, rr + .02).rot("y", q - 1.4))
    return join(*p)


# ---- hunters and beasts
def shark():  # 4.6 m, nose at -Z
    t = np.linspace(0, 1, 38); xs = [0, .04, .12, .25, .40, .58, .75, .90, 1]; w = [.05, .28, .50, .68, .70, .52, .28, .11, .07]; h = [.04, .20, .44, .66, .72, .52, .28, .12, .10]
    a = -np.linspace(0, TAU, 28, endpoint=False); W, H = np.interp(t, xs, w), np.interp(t, xs, h)
    b = grid([[(W[i] * math.cos(q), H[i] * math.sin(q) * (1 if math.sin(q) > 0 else .84) + .10 * ss(0, .15, k) * (1 - k), -2.3 + 4.3 * k) for q in a] for i, k in enumerate(t)], cap0=True, cap1=True)
    def hide(v, n):
        c = mix(hexc("#f2f4ff"), hexc("#31476e"), ss(-.22, .10, n[:, 1] + .10 * np.sin(v[:, 2] * 5))); c = mix(c, hexc("#151f45"), ss(.5, 1, n[:, 1]) * .7); s = ss(.75, .95, np.sin(v[:, 2] * 6.5 + np.abs(v[:, 1]) * 2)) * ss(0, .4, n[:, 1]) * ss(-1.2, -.4, v[:, 2]); return mix(c, hexc("#0c1230"), s * .8)
    b.paint(hide); parts = [b]; f = "#22335a"
    parts.append(dress(blade(bez((0, .55, -.45), (0, 1.35, .05), (0, 1.62, .55)), bez((0, .52, .62), (0, .75, .55), (0, 1.62, .66)), .10, (1, 0, 0)), f))
    parts.append(dress(blade(bez((0, .05, 1.75), (0, .9, 2.2), (0, 1.55, 2.95)), bez((0, 0, 2.0), (0, .4, 2.35), (0, 1.55, 3.05)), .07, (1, 0, 0)), f)); parts.append(dress(blade(bez((0, 0, 1.75), (0, -.5, 2.1), (0, -.85, 2.55)), bez((0, .05, 2.0), (0, -.2, 2.25), (0, -.85, 2.65)), .07, (1, 0, 0)), f))
    for s in (-1, 1):
        parts.append(dress(blade(bez((s * .5, -.18, -.75), (s * 1.3, -.42, -.35), (s * 1.85, -.62, .35)), bez((s * .5, -.2, .05), (s * 1.0, -.38, .15), (s * 1.85, -.62, .45)), .09), f))
        parts.append(ball(s * .43, .20, -1.70, .10, .12, .13, "#ff2a18", 3, 1, 0, "none")); parts.append(ball(s * .42, .21, -1.70, .125, .15, .165, "#0a0c1c", 3))
        for i in range(4): parts.append(dress(tube([(s * .66, .20, -.95 + i * .13), (s * .70, -.02, -.98 + i * .13), (s * .64, -.26, -.93 + i * .13)], [.012, .028, .01], 5), "#0c1230"))
    m = grid([[(.40 * k * math.cos(q), -.17 - .20 * k + .10 * k * math.sin(q), -2.02 + .62 * k + .0 * q) for q in np.linspace(0, TAU, 18, endpoint=False)] for k in (.05, .5, 1)], cap0=True); m.f += [q[::-1] for q in m.f]; parts.append(dress(m, "#7a1230", "skin"))
    for i in range(13):
        q = math.pi * (.06 + .88 * i / 12); x, z = .36 * math.cos(q), -1.52 - .46 * math.sin(q)
        for s, y in ((-1, -.13), (1, -.40)): c = lathe([(.045, 0), (.03, .07), (.001, .15)], 5); parts.append(dress(c.rot("x", math.pi if s < 0 else 0).move(x, y, z), "#fffdf0", "none", .15))
    g = join(*parts); g.s = ss(-.4, 2.9, g.v[:, 2]) * 2.2; return g


def cinder():  # a lump of the mountain, still burning, 1.45 m in radius
    g = decimate(ico(5, 1.32).displace(lambda v: (ridge(v * 1.5 + 3, 4) - .55) * .75 + (fbm(v * 4, 3) - .5) * .10), 1500); r = np.linalg.norm(g.v, axis=1); hot = ss(1.30, 1.12, r)
    g.c = mix(mix(hexc("#2a1c20"), hexc("#ff6a14"), hot), hexc("#ffe27a"), ss(.75, 1, hot)); g.g = hot; return g.of("stone")


def tentacle():  # from the bed to 7.5 m above the water; the tip curls towards you
    n = 46; q = np.linspace(0, 1, n); y = -15 + 22.2 * np.clip(q * 1.13, 0, 1); z = 0 * q; k = np.clip((q - .885) / .115, 0, 1); ang = k * 4.6; rr = 1.25 * (1 - .55 * k)
    cy, cz = y.copy(), z.copy(); i0 = np.argmax(k > 0)
    for i in range(i0, n): cy[i] = y[i0] - .1 + rr[i] * math.sin(ang[i]); cz[i] = 1.25 - rr[i] * math.cos(ang[i])
    path = np.stack([.25 * np.sin(q * 9), cy, cz], 1); rad = np.interp(q, [0, .3, .62, .88, 1], [1.75, 1.35, 1.08, .72, .12]); b = tube(path, rad, 17, cap0=True)
    def hide(v, n): c = mix(hexc("#ff9fb0"), hexc("#7a1f8f"), ss(.55, -.15, n[:, 2])); c = mix(c, hexc("#2b1170"), ss(.1, -.9, n[:, 2]) * .8); return mix(c, hexc("#29ffd0"), ss(.70, .76, noise(v * [1.4, .9, 1.4] + 3)) * ss(.1, -.4, n[:, 2]))
    b.paint(hide); b.g = ss(.70, .76, noise(b.v * [1.4, .9, 1.4] + 3)) * (b.c[:, 1] > .6) * .9; parts = [b]
    for i in range(6, i0 + 2, 2):  # two rows of suckers up the front
        for s in (-1, 1):
            r = rad[i] * .30; g = lathe([(r * 1.05, -.05), (r * 1.1, .12), (r * .85, .20), (r * .62, .12), (.001, .02)], 9); g.c[:] = hexc("#ffd9cf"); g.c[np.hypot(g.v[:, 0], g.v[:, 2]) < r * .5] = hexc("#b02a6a"); parts.append(g.rot("x", math.pi / 2).rot("y", s * .52).move(path[i, 0] + s * rad[i] * .47, path[i, 1] + (.15 if s > 0 else -.15), path[i, 2] + rad[i] * .84))
    g = join(*parts); g.s = ss(-13, 7, g.v[:, 1]) * .8; return g


def kraken():  # head and shoulders above the water, 19 m wide, looking down +Z
    a = np.linspace(0, TAU, 48, endpoint=False); rows = []
    for t in np.linspace(0, 1, 38):
        y = -9 + 27 * t; r = np.interp(t, [0, .2, .38, .52, .74, .9, .97, 1], [7.4, 6.8, 5.7, 5.9, 6.6, 4.6, 2.2, .1]); rows.append(np.stack([np.cos(-a) * r * 1.12, np.full(48, y), np.sin(-a) * r * .92 - 5.0 * ss(.45, 1, t)], 1))
    g = grid(rows, cap1=True).displace(lambda v: (fbm(v * .30, 4) - .5) * 1.7 + (ridge(v * .16 + 3, 3) - .5) * 1.1)
    def hide(v, n): c = mix(hexc("#8a1f6f"), hexc("#3a1482"), ss(3, 15, v[:, 1])); c = mix(c, hexc("#ff7a8a"), ss(2, -5, v[:, 1]) * .6); c = mix(c, hexc("#29ffd0"), ss(.68, .75, noise(v * .62)) * ss(2, 8, v[:, 1])); return c * (.7 + .55 * fbm(v * .8, 3))[:, None]
    g.paint(hide); g.g = ss(.68, .75, noise(g.v * .62)) * ss(2, 8, g.v[:, 1]) * .9; parts = [g.of("skin")]
    for s in (-1, 1):
        parts.append(ball(s * 3.9, 3.2, 4.4, 1.55, 1.75, 1.3, "#ffd23f", 4, .85, 0, "none")); parts.append(ball(s * 3.95, 3.1, 5.35, .95, .42, .50, "#0a0418", 3, 0, 0, "skin"))
        lidr = ball(s * 3.9, 4.35, 4.5, 2.0, 1.05, 1.7, "#4a1880", 4, 0, 0, "skin"); lidr.rot("z", 0); parts.append(lidr); parts.append(ball(s * 3.9, 1.6, 4.4, 1.9, .75, 1.5, "#7a1f7f", 4, 0, 0, "skin"))
        parts.append(tube(lerp_path([(s * 1.6, 6.0, 4.9), (s * 3.9, 6.6, 5.4), (s * 6.4, 4.6, 3.6)], 12), np.linspace(.75, .45, 12), 12, cap0=True).paint(hide).of("skin"))
        for i, (x, y, l) in enumerate([(7.2, -1.5, 9), (9.2, -2.5, 7), (4.6, -3, 5.4)]):  # arms rolling out of the water
            q = np.linspace(0, 1, 26); pp = np.stack([s * (x + l * .55 * q + 1.6 * np.sin(q * 5)), y + l * .95 * np.sin(q * 2.9) * (1 - .15 * i), 2.2 + i * 1.3 + 2.4 * q], 1); m = tube(pp, np.linspace(1.25, .10, 26), 14).paint(hide).of("skin"); m.s = q.repeat(14)[:len(m.v)] * 1.2 if len(q.repeat(14)) >= len(m.v) else np.concatenate([q.repeat(14), np.ones(len(m.v) - 26 * 14)]) * 1.2; parts.append(m)
    beak = lathe([(1.9, 1.0), (1.5, 0), (.9, -1.3), (.001, -2.3)], 20); parts.append(dress(beak.move(0, .8, 5.0), "#1c1430", "shell")); return join(*parts)


def leviathan():  # what is behind you: 13 m across the jaws, open, facing -Z
    a = -np.linspace(0, TAU, 56, endpoint=False); ts = np.linspace(0, 1, 40); rows = []
    for t in ts:
        r = np.interp(t, [0, .08, .3, .6, 1], [5.2, 5.9, 6.4, 5.6, 3.8]); rows.append([(r * 1.06 * math.cos(q), r * .94 * math.sin(q) + (1.4 * (1 if math.sin(q) > 0 else -1) * abs(math.sin(q)) ** 1.5) * ss(.3, 0, t), -3 + 19 * t - 3.2 * abs(math.sin(q)) ** 2 * ss(.35, 0, t)) for q in a])
    skin = grid(rows, cap1=True).displace(lambda v: (ridge(v * .22 + 5, 4) - .55) * 1.6 + (fbm(v * .8, 3) - .5) * .5)
    skin.paint(lambda v, n: mix(mix(hexc("#0f2a4a"), hexc("#1c6a7a"), fbm(v * .3, 3)), hexc("#5dffe0"), ss(.69, .75, noise(v * .7 + 2)) * ss(-1, 3, v[:, 2])) * (.7 + .5 * noise(v * 1.4))[:, None]); skin.g = ss(.69, .75, noise(skin.v * .7 + 2)) * ss(-1, 3, skin.v[:, 2]) * .9; parts = [skin.of("skin")]
    th = grid([[(r * 1.06 * math.cos(q), r * .94 * math.sin(q) + 1.4 * math.sin(q) * abs(math.sin(q)) ** .5 * k, z - 3.2 * abs(math.sin(q)) ** 2 * k) for q in a] for r, z, k in [(5.15, -2.9, 1), (4.6, -1.5, .9), (3.8, 2, .5), (2.6, 6, .2), (1.2, 10, 0)]], cap1=True); th.f = th.f + [q[::-1] for q in th.f]; th.paint(lambda v, n: mix(hexc("#ff3d5a"), hexc("#2a0418"), ss(-3, 6, v[:, 2]))); th.g = .5 * ss(-1, 9, th.v[:, 2]); parts.append(th.of("skin"))
    for i in range(30):
        q = i * TAU / 30 + .05; big = 1 + .7 * (i % 3 == 0) + .3 * R(); x, y = 4.95 * 1.06 * math.cos(q), 4.95 * .94 * math.sin(q) + 1.4 * math.sin(q) * abs(math.sin(q)) ** .5; zz = -2.9 - 3.2 * math.sin(q) ** 2
        f = lerp_path([(x, y, zz + .3), (x * .90, y * .92, zz - .9 * big), (x * .66, y * .72, zz - 1.1 * big)], 7); parts.append(dress(tube(f, np.linspace(.40 * big ** .5, .03, 7), 8, cap0=True), "#fff6e0", "shell", .06))
    for s in (-1, 1):
        parts.append(ball(s * 5.0, 4.6, 1.2, 1.0, 1.0, 1.0, "#ffe04a", 4, 1, 0, "none")); parts.append(ball(s * 5.25, 4.7, .45, .30, .75, .42, "#0a0418", 3)); parts.append(ball(s * 4.9, 5.5, 1.5, 1.45, .75, 1.5, "#0f2a4a", 3, 0, 0, "skin"))
        parts.append(dress(blade(bez((s * 5.5, 0, 5), (s * 10, 2, 7), (s * 13, 3, 12)), bez((s * 5.4, -1, 10), (s * 8, 0, 11), (s * 13, 3, 13)), .5), "#1c6a7a", "fin"))
    parts.append(dress(blade(bez((0, 6, 3), (0, 10, 5), (0, 11, 11)), bez((0, 5, 12), (0, 7, 12), (0, 11, 12)), .5, (1, 0, 0)), "#1c6a7a", "fin")); lure = lerp_path([(0, 6.4, 1), (0, 11.5, -2), (0, 10.5, -8), (0, 7.4, -9)], 16)
    parts.append(dress(tube(lure, np.linspace(.32, .08, 16), 9), "#1c6a7a")); parts.append(ball(0, 7.0, -9, .75, .75, .75, "#8fffe8", 3, 1, 0, "none")); return join(*parts)


def fangs():  # half a mouth: a row of teeth curving across the view, points up, 9 m wide
    p = []; a = np.linspace(-1, 1, 11)
    gum = tube([(4.6 * k, -.55 + 1.0 * k * k, -1.3 * (1 - k * k)) for k in np.linspace(-1.12, 1.12, 24)], .72, 12, cap0=True).displace(lambda v: (fbm(v * 1.6, 3) - .5) * .28); p.append(gum.paint(lambda v, n: mix(hexc("#5a0a2a"), hexc("#e83a5e"), fbm(v * 1.2, 3))).of("skin"))
    for i, k in enumerate(a):
        h = (1.9 if i % 2 == 0 else 1.15) * (1 - .25 * k * k) + .25 * R(); x, y, z = 4.6 * k, -.3 + 1.0 * k * k, -1.3 * (1 - k * k); p.append(dress(tube(lerp_path([(x, y, z), (x * .98, y + h * .6, z - .25), (x * .93, y + h, z + .35)], 8), np.linspace(.42, .02, 8) * (1 if i % 2 == 0 else .75), 11), "#fff3d8", "shell"))
    g = join(*p); g.c *= (.62 + .38 * ss(-.2, 1.2, g.v[:, 1]))[:, None]; return g


# ---- caves
def fang(paint, seed, mat):
    def f():
        p = []  # tips at y = 0, one metre to either side; they reach up 9 m
        for i, (x, z, y, r) in enumerate([(-.62, .1, .0, .46), (.10, -.15, .05, .55), (.72, .15, .12, .42), (-.25, .55, .8, .36), (.42, -.65, .7, .38)]):
            a = np.linspace(0, TAU, 18, endpoint=False); rows = []
            for t in np.linspace(0, 1, 18): rr = r * (.10 + .90 * t ** .62) * (1 + .9 * t * t) * (1 + .10 * math.sin(t * 26 + i)); rows.append(np.stack([x * (1 + .4 * t) + np.cos(a) * rr, np.full(18, y + 9 * t), z + np.sin(a) * rr], 1))
            p.append(solid(grid(rows, cap0=True, cap1=True)))
        g = join(*p).displace(lambda v: (ridge(v * [1.3, .4, 1.3] + seed, 3) - .55) * .30); g = decimate(g, 760).paint(paint); g.of(mat); return g
    return f


# ---- Ember
def volcano():  # 70 m, for the horizon
    a = np.linspace(0, TAU, 90, endpoint=False); rows = []
    for t in np.linspace(0, 1, 52): r = 62 * (1 - t) ** 1.55 + 9; rows.append(np.stack([np.cos(-a) * r, np.full(90, -4 + 66 * t), np.sin(-a) * r * .85], 1))
    for y, r in ((60, 7), (54, 5)): rows.append(np.stack([np.cos(-a) * r, np.full(90, float(y)), np.sin(-a) * r], 1))
    g = grid(rows, cap1=True).displace(lambda v: (ridge(np.stack([np.arctan2(v[:, 2], v[:, 0]) * 2.2, v[:, 1] * .02, 0 * v[:, 0]], 1), 4) - .55) * 9 * ss(66, 30, v[:, 1]) + (fbm(v * .12, 4) - .5) * 5); g = decimate(g, 2600)
    def paint(v, n): c = mix(hexc("#2a1826"), hexc("#7a4a4a"), fbm(v * .08, 4)); return c * (.7 + .5 * noise(v * .5))[:, None]
    g.paint(paint); th = np.arctan2(g.v[:, 2], g.v[:, 0]); lava = np.zeros(len(g.v))
    for q, w, lo in [(1.2, .13, 4), (1.75, .10, 18), (2.4, .12, 10), (.55, .09, 26), (3.4, .1, 12), (-1.2, .12, 8), (-2.2, .1, 14)]: lava = np.maximum(lava, ss(w * 1.6, w * .3, np.abs(th - q - .10 * np.sin(g.v[:, 1] * .16 + q * 5))) * ss(lo - 3, lo + 6, g.v[:, 1]))
    lava = np.maximum(lava, ss(56, 61, g.v[:, 1])); g.c = mix(g.c, hexc("#ff5a10"), lava); g.c = mix(g.c, hexc("#ffd94a"), ss(.75, 1, lava)); g.g = lava; return g.of("stone")


def temple(marble, column):
    def f():
        p = []
        for i, (w, y) in enumerate([(9.5, -.6), (8.6, .3), (7.8, 1.2)]): p.append(crate(-w, w, y - 1, y, -w * .62, w * .62, "#ffffff", 0, .12))
        p.append(crate(-9.8, 9.8, -14, -1.5, -6.2, 6.2, "#ffffff", 0, .3))
        for s in (-1, 1):
            for k, x in enumerate((-6.4, -3.2, 0, 3.2, 6.4)):
                if (s, k) not in ((1, 3), (-1, 1)): p.append(column(1.2, 9.6, .72, (s, k) in ((1, 4), (-1, 0)), 20).move(x, 0, s * 3.7))
        p.append(crate(-7.4, 5.0, 9.6, 10.7, -4.6, 4.6, "#ffffff", 0, .12)); r = Geo(np.array([(-7.9, 10.7, z) for z in (-5, 5)] + [(5.2, 10.7, z) for z in (-5, 5)] + [(-1.4, 14, z) for z in (-5, 5)]), [(0, 4, 2), (1, 3, 5), (0, 1, 5, 4), (2, 4, 5, 3), (0, 2, 3, 1)]); p.append(solid(r))
        p.append(column(-3.8, 3.8, .72, True, 20).rot("z", math.pi / 2).rot("y", .5).move(6.2, 1.9, 1.5)); g = join(*p).displace(lambda v: (fbm(v * 1.1, 3) - .5) * .22).paint(marble).of("stone"); q = [g]
        for s in (-1, 1): q.append(ball(s * 2.2, 2.6, 4.4, .42, .62, .42, "#ffb040", 3, 1, 0, "none")); q.append(dress(lathe([(.2, 1.2), (.3, 1.3), (.2, 1.9), (.62, 2.3), (.7, 2.5), (.5, 2.45)], 16).move(s * 2.2, 0, 4.4), "#c8862e", "metal"))
        return join(*q)
    return f


# ---- the end of every level
def goal():  # a ring of gold and shell you swim through, 9.5 m in radius, centred on the water
    p = [dress(torus(9.6, .55, 72, 10, "z"), GOLD, "metal", .16)]
    for k, r in ((0, 9.05), (1, 10.2)): p.append(dress(torus(r, .16, 90, 8, "z"), "#fff2cf", "shell", .2))
    n = 170; q = np.linspace(0, TAU, n, endpoint=False)
    for ph in (0, math.pi): pts = np.stack([(9.6 + .72 * np.cos(q * 18 + ph)) * np.cos(q), (9.6 + .72 * np.cos(q * 18 + ph)) * np.sin(q), .72 * np.sin(q * 18 + ph)], 1); p.append(dress(tube(np.concatenate([pts, pts[:1]]), .13, 5), "#ff6f9f" if ph else "#29d8d0", "coral", .3))
    for i in range(12):
        a = i * TAU / 12 + TAU / 24; g = gem(.62, ["#29e6ff", "#ff5fd0", "#ffd23f", "#8effa0"][i % 4], 8, .9).rot("x", math.pi / 2); p.append(g.move(9.6 * math.cos(a), 9.6 * math.sin(a), .75)); p.append(dress(torus(.70, .12, 18, 6, "z").move(9.6 * math.cos(a), 9.6 * math.sin(a), .62), GOLD, "metal", .1))
    p.append(star5(2.3, .55, "#ffe27a", "metal", .55).rot("x", math.pi / 2).rot("z", math.pi).move(0, 11.6, .1))
    for s in (-1, 1): p.append(dress(blade(bez((s * 1.6, 10.6, 0), (s * 4.6, 14.2, 0), (s * 7.4, 13.0, .2)), bez((s * 2.6, 9.9, 0), (s * 4.6, 11.4, 0), (s * 7.4, 12.6, .2)), .30, (0, 0, 1), 20, 9), "#fff2cf", "shell", .18))
    return join(*p)


def orb():  # a living spark
    p = [ball(0, 0, 0, .42, .42, .42, "#d8fff6", 3, 1, 0, "none")]
    for ax, c in (("x", "#29ffd0"), ("y", "#7b9bff"), ("z", "#ff8be8")): p.append(dress(torus(.80, .05, 34, 6, ax).rot("z", .5), c, "metal", .9))
    return join(*p)


def PERILS(asset, ice_paint, marble, column):
    asset("anchor", crease=48, rays=20, reach=.6)(anchor); asset("chain", crease=70, rays=14, reach=.2)(chain); asset("gallows", crease=48, rays=16, reach=2)(gallows); asset("pile", crease=52, rays=20, reach=1)(pile)
    asset("wreck", crease=44, rays=20, reach=4)(wreck); asset("lighthouse", crease=42, rays=16, reach=4)(lighthouse)
    asset("shark", crease=70, rays=20, reach=.5)(shark); asset("cinder", crease=40, rays=16, reach=.6)(cinder); asset("tentacle", rays=16, reach=1)(tentacle); asset("kraken", rays=16, reach=5)(kraken); asset("leviathan", rays=16, reach=5)(leviathan); asset("fangs", crease=80, rays=20, reach=1.4)(fangs)
    rock = lambda v, n: mix(hexc("#5a4a5c"), hexc("#d0a890"), np.clip(fbm(v * [1.2, .5, 1.2], 4) * 1.5 - .25, 0, 1)) * (.7 + .45 * noise(v * [.6, 5, .6]))[:, None]
    asset("fang", crease=50, rays=20, reach=1.2)(fang(rock, 2, "stone")); asset("icefang", crease=30, rays=20, reach=1.2)(fang(lambda v, n: ice_paint(v + [0, 1.2, 0], n), 7, "ice"))
    asset("volcano", crease=46, rays=12, reach=14)(volcano); asset("temple", crease=36, rays=20, reach=4)(temple(marble, column)); asset("goal", crease=50, rays=12, reach=1)(goal); asset("orb", crease=80, ao=False)(orb)
