"""Things to use, ride and befriend: the detailed models. Every part says what it is made of."""
import math
import numpy as np
from geo import *
from geo import _hash

TAU = 2 * math.pi
R = rng.random
GOLD, AMBER, TEAL = "#ffc52e", "#ff9d1f", "#19c8c8"


def solid(g):
    """Turns a closed shape right side out."""
    t = g.tris(); a, b, c = (g.v[t[:, k]] for k in range(3))
    if (np.cross(a, b) * c).sum() < 0:
        g.f = [q[::-1] for q in g.f]
    return g


_lathe = lathe


def lathe(*a, **k): return solid(_lathe(*a, **k))  # profiles may run either way


def col(c): return hexc(c) if isinstance(c, str) else np.asarray(c, float)


def dress(g, c=None, mat=None, glow=None, sway=None):
    if c is not None: g.c[:] = col(c)
    if mat: g.of(mat)
    if glow is not None: g.g[:] = glow
    if sway is not None: g.s[:] = sway
    return g


def ball(x, y, z, rx, ry, rz, c, sub=2, glow=0.0, sway=0.0, mat=None):
    return dress(ico(sub, 1.0).scale(rx, ry, rz).move(x, y, z), c, mat, glow, sway)


def hoop(rad, thick, tall, sides=40, y=0.0, sq=1.0):
    """A band round the y axis with rolled edges."""
    p = [(rad - thick, y + tall), (rad + thick * .3, y + tall), (rad + thick, y + tall * .72), (rad + thick * .72, y + tall * .5), (rad + thick * .72, y - tall * .5), (rad + thick, y - tall * .72), (rad + thick * .3, y - tall), (rad - thick, y - tall)]
    g = lathe(p, sides); g.v[:, 2] *= sq; return g


def torus(rad, r, sides=28, seg=10, axis="y"):
    a = np.linspace(0, TAU, sides, endpoint=False); b = np.linspace(0, TAU, seg, endpoint=False)
    g = solid(grid([[((rad + r * math.cos(q)) * math.cos(p), r * math.sin(q), (rad + r * math.cos(q)) * math.sin(p)) for q in b] for p in a], close_u=True))
    return g.rot("x", math.pi / 2) if axis == "z" else g.rot("z", math.pi / 2) if axis == "x" else g


def coin(r=.15, h=.022, sides=18):
    g = lathe([(.001, h * .7), (r * .72, h * .7), (r * .80, h * 1.5), (r * .95, h * 1.5), (r, h), (r, -h), (r * .95, -h * 1.5), (r * .80, -h * 1.5), (r * .72, -h * .7), (.001, -h * .7)], sides); return dress(g, GOLD, "metal", .10)


def gem(r, c, sides=8, glow=.35):
    g = solid(lathe([(.001, -r * 1.05), (r * .55, -r * .5), (r, 0), (r * .92, r * .16), (r * .58, r * .46), (.001, r * .46)], sides)); return dress(g, c, "ice", glow)


def aim(g, d, at=(0, 0, 0)):
    """Stands a model built along +Y on a surface whose normal is d."""
    d = np.asarray(d, float); d = d / np.linalg.norm(d); a = np.array([0, 0, 1.0]) if abs(d[2]) < .9 else np.array([1.0, 0, 0]); x = np.cross(d, a); x /= np.linalg.norm(x); z = np.cross(x, d)
    g.v = g.v @ np.stack([x, d, z]) + np.asarray(at, float); return g


def star5(r, h, c, mat="coral", glow=0.0):
    """A plump five-armed star lying in xz."""
    a = np.linspace(0, TAU, 40, endpoint=False); k = (.5 + .5 * np.cos(a * 5)) ** 1.4 * .62 + .38
    return dress(solid(grid([[(r * s * q * math.cos(t), y, r * s * q * math.sin(t)) for t, q in zip(a, k)] for s, y in ((.05, h), (.45, h * .86), (.80, h * .55), (1, h * .1), (.94, -h * .2))], cap0=True, cap1=True)), c, mat, glow)


def barnacle(r, c="#f4e6d2"):
    g = lathe([(r, 0), (r * .86, r * .45), (r * .60, r * .95), (r * .46, r), (r * .36, r * .86), (r * .28, r * .35), (.001, r * .3)], 11); a = np.arctan2(g.v[:, 2], g.v[:, 0]); g.v[:, [0, 2]] *= (1 + .10 * np.sin(a * 5))[:, None]
    dress(g, c, "shell"); g.c = np.where((np.hypot(g.v[:, 0], g.v[:, 2]) < r * .33)[:, None], col("#5a3a4a"), g.c); return g


def mottle(g, amt=.16, f=6):
    g.c *= (1 - amt + 2 * amt * fbm(g.v * f + 7, 3))[:, None]; return g


def eyes(x, y, z, r, look=(.35, .1, -.9), hue=.33, lid="#7be08a", droop=.35, mat="skin"):
    """A pair of big friendly eyes with lids, mirrored across x. Their colours hold the direction, for the shader's iris."""
    parts = []
    for s in (-1, 1):
        f = np.array([s * look[0], look[1], look[2]]); f /= np.linalg.norm(f); u = np.array([0, 1.0, 0]) - f * f[1]; u /= np.linalg.norm(u); w = np.cross(f, u); o = np.array([s * x, y, z])
        e = ico(4, 1.0); l = np.stack([e.v @ w, e.v @ u, -(e.v @ f)], 1); e.c = l * .5 + .5; e.of("eye"); e.w[:] = hue; e.v = e.v * r + o; parts.append(e)
        ax = u * (1 - droop * .5) - f * .55; ax /= np.linalg.norm(ax); rows = []
        for th, k in [(q, 1.10) for q in np.linspace(.12, 1.30, 9)] + [(1.38, 1.13), (1.45, 1.10), (1.44, 1.03), (1.36, 1.0)]:
            a1 = np.cross(ax, w); rows.append([o + r * k * (ax * math.cos(th) + math.sin(th) * (math.cos(p) * w + math.sin(p) * a1)) for p in np.linspace(0, TAU, 24, endpoint=False)])
        g = grid(rows, cap0=True); c = g.v.mean(0); t = g.tris(); fn = np.cross(g.v[t[:, 1]] - g.v[t[:, 0]], g.v[t[:, 2]] - g.v[t[:, 0]]); out = ((g.v[t[:, 0]] - o) * fn).sum(1).sum()
        if out < 0: g.f = [q[::-1] for q in g.f]
        parts.append(dress(g, lid, mat))
    return parts


def blade(lead, trail, thick, n=(0, 1, 0), nu=14, nv=8, ribs=0, depth=.0):
    """A fin between two curves, thick at the root, with raised rays."""
    n = np.asarray(n, float); rows = []
    for u in np.linspace(0, 1, nu):
        a, b = np.asarray(lead(u), float), np.asarray(trail(u), float); v = np.concatenate([np.linspace(0, 1, nv), np.linspace(1, 0, nv)[1:-1]]); sd = np.concatenate([np.ones(nv), -np.ones(nv - 2)])
        h = thick * (1 - .82 * u) * np.sin(np.pi * np.clip(v, 0, 1) ** .75) * sd * (1 + depth * np.cos(v * TAU * ribs)) if ribs else thick * (1 - .82 * u) * np.sin(np.pi * np.clip(v, 0, 1) ** .75) * sd
        rows.append(a * (1 - v[:, None]) + b * v[:, None] + n * h[:, None])
    return solid(grid(rows, cap0=True, cap1=True))


def bez(*p):
    p = [np.array(q, float) for q in p]
    def f(t):
        q = p
        while len(q) > 1: q = [a * (1 - t) + b * t for a, b in zip(q, q[1:])]
        return q[0]
    return f


# ------------------------------------------------------------------ to open and burst
def barrel():  # floats upright and bursts when you touch it, 1.9 m tall
    n = 14; ys = np.array([-.95, -.80, -.52, -.22, 0, .22, .52, .80, .95]); prof = lambda y: .945 - .265 * np.abs(y / .95) ** 2.1; parts = []
    core = lathe([(.001, .80), (.62, .80), (.80, .45), (.86, 0), (.80, -.45), (.62, -.80), (.001, -.80)], 20); parts.append(dress(core, "#4a1f12", "wood"))
    for i in range(n):
        a0, a1 = (i + .035) * TAU / n, (i + .965) * TAU / n; j = 1 + (R() - .5) * .022; top = .95 + (R() - .5) * .05; rows = []
        for y in ys * (top / .95):
            o = prof(y) * j; q = np.linspace(a0, a1, 6); ring = [(math.cos(t) * (o + .016 * math.sin(math.pi * k / 5) - (.022 if k in (0, 5) else 0)), y, math.sin(t) * (o + .016 * math.sin(math.pi * k / 5) - (.022 if k in (0, 5) else 0))) for k, t in enumerate(q)]
            rows.append(ring + [(math.cos(t) * (o - .10), y, math.sin(t) * (o - .10)) for t in q[::-1][1:-1]])
        g = solid(grid(rows, cap0=True, cap1=True)); c = mix(col("#e8702a"), col("#ffb765"), R()); g.c[:] = c; g.c *= (1 - .32 * ss(.72, .95, np.abs(g.v[:, 1])))[:, None]; parts.append(g.of("wood"))
    for sy in (1, -1):  # planked ends, set in from the rim
        for k in range(5):
            x0 = -.60 + k * .24; h = .84 * sy; w = math.sqrt(max(.02, .60 ** 2 - (x0 + .12) ** 2)); g = crate(x0 + .008, x0 + .232, h - .04, h + .04, -w, w, ["#ffb765", "#ee7f35", "#ffa24e"][k % 3], 0, .02); parts.append(g.of("wood"))
    for y, tall in ((.66, .085), (-.66, .085), (.30, .060), (-.30, .060)):
        r = float(prof(np.array(y))) + .012; h = hoop(r, .055, tall, 40, y); a = np.arctan2(h.v[:, 2], h.v[:, 0]); o = np.hypot(h.v[:, 0], h.v[:, 2]) + prof(h.v[:, 1]) - prof(np.array(y)); h.v[:, 0], h.v[:, 2] = np.cos(a) * o, np.sin(a) * o; parts.append(dress(h, GOLD, "metal", .03))
        for k in range(14):
            q = (k + .5) * TAU / 14; d = np.array([math.cos(q), 0, math.sin(q)]); parts.append(aim(dress(lathe([(.034, 0), (.030, .018), (.016, .030), (.001, .033)], 8), "#fff0b0", "metal", .04), d, d * (r + .040) + [0, y, 0]))
    for k in range(3): parts.append(dress(torus(.965, .040, 44, 8).move(0, -.07 + k * .07, 0), "#ffe7b8", "rope"))
    for k in range(4):  # a sea-star badge between two pearls on each side
        q = k * TAU / 4 + .3; d = np.array([math.cos(q), 0, math.sin(q)]); parts.append(aim(star5(.23, .075, "#ff4f6e", "coral", .15), d, d * .985))
        parts.append(aim(ball(0, .05, 0, .075, .055, .075, "#fff6dc", 2, .5, mat="none"), d, d * 1.02))
    for q, y, r in ((1.2, -.48, .085), (1.32, -.60, .06), (1.08, -.62, .05), (3.7, .50, .075), (3.83, .42, .05), (5.4, -.50, .08), (5.25, -.42, .05)):
        d = np.array([math.cos(q), .08 * np.sign(y), math.sin(q)]); parts.append(aim(barnacle(r), d, [math.cos(q) * float(prof(np.array(y))), y, math.sin(q) * float(prof(np.array(y)))]))
    return join(*parts)


def crate(x0, x1, y0, y1, z0, z1, c, glow=0.0, e=.05):
    q = [(x0 + e, z0), (x1 - e, z0), (x1, z0 + e), (x1, z1 - e), (x1 - e, z1), (x0 + e, z1), (x0, z1 - e), (x0, z0 + e)]; m = np.array(q).mean(0)
    def inn(d): return [(p[0] - math.copysign(d, p[0] - m[0]), p[1] - math.copysign(d, p[1] - m[1])) for p in q]
    return dress(solid(grid([[(p[0], y, p[1]) for p in r] for r, y in ((inn(e), y0), (q, y0 + e), (q, (y0 + y1) / 2), (q, y1 - e), (inn(e), y1))], cap0=True, cap1=True)), c, None, glow)


def rivets(pts, d, r=.035): return [aim(dress(lathe([(r, 0), (r * .85, r * .55), (r * .45, r * .85), (.001, r * .92)], 8), "#fff0b0", "metal", .04), d, p) for p in pts]


def chest():  # base of the treasure chest, 2.4 m wide, heaped with gold
    parts = [dress(crate(-1.12, 1.12, .06, .86, -.68, .68, "#3a1510"), None, "plank")]
    for k in range(4):  # planks, front and back, then the ends
        y0 = .09 + k * .205
        for z in (-.75, .67): parts.append(crate(-1.17, 1.17, y0, y0 + .197, z, z + .08, mix(col("#c23a22"), col("#ff7a48"), R())[0] if False else col("#c23a22") * (1 - (q := R())) + col("#ff7a48") * q, 0, .022).of("plank"))
        for x in (-1.20, 1.12): parts.append(crate(x, x + .08, y0, y0 + .197, -.67, .67, "#d8492c", 0, .022).of("stone" if False else "wood"))
    for x in (-.62, .62):
        parts += [crate(x - .11, x + .11, .02, .97, -.80, .80, GOLD, .03, .03).of("metal")]; parts += rivets([(x, y, -.80) for y in (.20, .48, .76)], (0, 0, -1)) + rivets([(x, y, .80) for y in (.20, .48, .76)], (0, 0, 1))
    for x in (-1, 1):
        for z in (-1, 1):  # cast corners, capped top and bottom
            for y in (.13, .85): parts.append(crate(*sorted((x * .93, x * 1.265)), y - .16, y + .16, *sorted((z * .52, z * .815)), GOLD, .03, .05).of("metal")); parts += rivets([(x * 1.10, y, z * .815)], (0, 0, z), .045)
        parts.append(dress(torus(.17, .034, 24, 8, "x").move(x * 1.31, .46, 0), AMBER, "metal", .04)); parts.append(ball(x * 1.24, .64, 0, .08, .07, .10, GOLD, 2, .03, mat="metal"))
        for z in (-1, 1): parts.append(ball(x * 1.08, -.03, z * .64, .13, .10, .13, AMBER, 2, .02, mat="metal"))
    for a in (((-1.23, 1.23), (-.81, -.70)), ((-1.23, 1.23), (.70, .81)), ((-1.23, -1.12), (-.78, .78)), ((1.12, 1.23), (-.78, .78))): parts.append(crate(*a[0], .87, 1.0, *a[1], GOLD, .04, .03).of("metal"))
    parts += [crate(-.24, .24, .42, .92, -.86, -.76, GOLD, .04, .05).of("metal"), dress(torus(.10, .028, 20, 8, "z").move(0, .70, -.87), "#fff0b0", "metal", .05), ball(0, .70, -.86, .06, .06, .02, "#1a0d18", 2), crate(-.025, .025, .52, .69, -.875, -.85, "#1a0d18", 0, .01)]; parts += rivets([(x, y, -.86) for x in (-.18, .18) for y in (.49, .86)], (0, 0, -1), .03)
    mound = ico(4, 1.0); mound.v[:, 1] = np.maximum(mound.v[:, 1], -.1); mound.scale(1.08, .34, .63).move(0, .84, 0); mound.displace(lambda v: .05 * noise(v * 11)); parts.append(dress(mound, AMBER, "metal", .10))
    for i in range(46):
        q, r = R() * TAU, R() ** .55 * .92; x, z = math.cos(q) * r * 1.02, math.sin(q) * r * .58; y = .86 + .33 * math.sqrt(max(0, 1 - r * r * .97)); parts.append(aim(coin(.13 + .035 * R(), .02, 12), (x * .8 + (R() - .5) * 1.3, 1, z * 1.1 + (R() - .5) * 1.3), (x, y, z)))
    for i, (x, z, r, c) in enumerate(((-.66, -.24, .15, "#ff2f62"), (-.20, -.36, .12, "#22e0c8"), (.34, -.28, .17, "#3f8bff"), (.78, -.06, .12, "#b45cff"), (-.36, .12, .14, "#3fe07a"), (.10, .16, .13, "#ff5fc0"), (.56, .24, .13, "#ffe45c"), (-.80, .20, .11, "#3f8bff"))):
        y = .93 + .33 * math.sqrt(max(0, 1 - (x / 1.05) ** 2 - (z / .62) ** 2)); parts.append(aim(gem(r, c), (x * .5, 1, z * .9 - .35), (x, y, z)))
    for i in range(17):  # a string of pearls spilling over the front
        t = i / 16; x = .95 - .55 * t + .10 * math.sin(t * 7); z = -.10 - .72 * ss(0, .55, t); y = float(np.interp(t, [0, .3, .52, .62, 1], [1.06, 1.10, 1.06, .96, .50])); parts.append(ball(x, y, float(z) - (.07 if t > .5 else 0), .058, .058, .058, "#fff6e8", 2, .30, mat="none"))
    cup = lathe([(.001, .30), (.11, .30), (.15, .42), (.17, .42), (.155, .22), (.10, .13), (.035, .10), (.03, -.02), (.10, -.06), (.11, -.09), (.001, -.09)], 18); parts.append(aim(dress(cup, GOLD, "metal", .08), (-.35, 1, -.25), (-.92, 1.05, -.02)))
    return join(*parts)


def lid():  # hinged along the back edge at the origin, reaching towards -Z
    a = np.linspace(0, math.pi, 17); parts = []
    def arc(x0, x1, r, c, mat, glow=0.0, e=.03, a0=0, a1=16):
        b = a[a0:a1 + 1]; rows = [[(x, (r - k) * .78 * math.sin(t), -.78 - (r - k) * math.cos(t)) for t in b] + [(x, (r - .10) * .78 * math.sin(t), -.78 - (r - .10) * math.cos(t)) for t in b[::-1]] for x, k in ((x0, e), (x0 + e, 0), (x1 - e, 0), (x1, e))]
        return dress(solid(grid(rows, cap0=True, cap1=True)), c, mat, glow)
    for k in range(8): q = R(); parts.append(arc(-1.18, 1.18, .765, col("#d8492c") * (1 - q) + col("#ff8a55") * q, "plank", 0, .022, k * 2, k * 2 + 2))
    for x in (-1.16, 1.16):  # domed ends
        rows = [[(x + (.03 if x > 0 else -.03) * k, r * .78 * math.sin(t), -.78 - r * math.cos(t)) for t in a] for r, k in ((.74, 0), (.70, 1), (.02, 1.6))]; g = grid(rows); parts.append(dress(g, "#d8492c", "wood")); h = g.copy(); h.f = [q[::-1] for q in h.f]; parts.append(h)
    for x in (-1.10, -.62, .62, 1.10):
        w = .13 if abs(x) > 1 else .11; parts.append(arc(x - w, x + w, .815, GOLD, "metal", .03)); parts += [r for t in (.35, .95, 1.57, 2.2, 2.8) for r in rivets([(x, .80 * .78 * math.sin(t), -.78 - .815 * math.cos(t))], (0, math.sin(t) * 1.2, -math.cos(t)))]
    for z in (-1.57, .02): parts.append(crate(-1.22, 1.22, -.03, .09, z - .05, z + .05, GOLD, .04, .025).of("metal"))
    parts.append(crate(-.16, .16, -.20, .24, -1.68, -1.60, GOLD, .05, .04).of("metal")); parts.append(aim(gem(.12, "#22e8d8", 8, .7), (0, 0, -1), (0, .06, -1.69))); parts.append(dress(torus(.13, .026, 22, 8, "z").move(0, .06, -1.69), "#fff0b0", "metal", .05))
    lining = [[(x, .64 * .78 * math.sin(t), -.78 - .64 * math.cos(t)) for t in a] for x in (-1.12, 1.12)]; g = grid(lining); parts.append(dress(g, "#7a1fa8", "skin", .05)); h = g.copy(); h.f = [q[::-1] for q in h.f]; parts.append(h)
    return join(*parts)


# ------------------------------------------------------------------ to ride
def wing(span, root, sweep, thick, nu=57, ns=26):
    """A ray's body and wings in one skin, span along x, nose at -Z."""
    rows = []
    for u in np.linspace(-1, 1, nu):
        k = abs(u); lead = -root * (1 - k ** 1.35) + sweep * k ** 1.6; trail = root * .85 * (1 - k ** .8) + sweep * (k ** 1.6 + .22 * k * (1 - k)) + .02 + root * .025 * math.sin(k * 26) * k; h = thick * (1 - k) ** 1.3 + thick * .05
        c, d = (lead + trail) / 2, max(.02, (trail - lead) / 2); q = np.linspace(0, TAU, ns, endpoint=False); spine = thick * .13 * max(0, 1 - k * 9)
        rows.append([(u * span, h * math.sin(t) * (1.0 if math.sin(t) > 0 else .7) * (1 - .35 * math.cos(t)) + .10 * k + (spine if math.sin(t) > .8 else 0), c + d * math.cos(t)) for t in q])
    g = solid(grid(rows, cap0=True, cap1=True)); g.s = np.clip(np.abs(g.v[:, 0]) / span, 0, 1) ** 1.4; return g


def ray(span, root, sweep, thick, top, tip, spot, eye, hue):
    b = wing(span, root, sweep, thick)
    def skin(v, n):
        k = np.abs(v[:, 0]) / span; c = mix(hexc(top), hexc(tip), ss(.30, 1, k)); f = v / span * 9; c = mix(c, hexc(spot), ss(.68, .80, noise(f * [1.5, 0, 1.5] + 3)) * .75 * ss(1, .6, k)); c = mix(c, c * .45, ss(.10, 0, k) * .6)
        lead = -root * (1 - k ** 1.35) + sweep * k ** 1.6; c = mix(c, hexc(spot), ss(.10 * root, 0, v[:, 2] - lead) * .8); return mix(hexc("#f4fbff") * (1 - .22 * ss(.4, 1, k))[:, None], c, ss(-.25, .15, n[:, 1]))
    b.paint(skin); parts = [b]
    for s in (-1, 1):
        for i in range(6):  # lights down each wing, set in dark rings
            u = .14 + i * .13; z = -root * .42 * (1 - u) + sweep * u ** 1.6 + .1; y = thick * (1 - u) ** 1.3 * 1.02 + .10 * u; w = span * (.046 - .005 * i)
            parts.append(ball(s * u * span, y - .012 * span / 3, z, w * 1.35, .030 * span / 3, w * 2.0, "#10206a", 3, 0, u ** 1.4)); parts.append(ball(s * u * span, y, z, w, .036 * span / 3, w * 1.5, spot, 3, 1, u ** 1.4, "none"))
        h = tube([(s * root * .20, 0, -root * .90), (s * root * .29, -.02, -root * 1.10), (s * root * .30, -.06, -root * 1.28), (s * root * .20, -.12, -root * 1.40)], [root * .115, root * .10, root * .075, root * .02], 14); h.c = mix(hexc(top), hexc(tip), ss(-root * 1.0, -root * 1.35, h.v[:, 2])); parts.append(h)
        for i in range(5): parts.append(dress(tube([(s * root * (.16 + .01 * i), -thick * .60, -root * (.45 - .13 * i)), (s * root * (.27 + .02 * i), -thick * .58, -root * (.42 - .13 * i)), (s * root * (.36 + .02 * i), -thick * .50, -root * (.36 - .13 * i))], [root * .012, root * .02, root * .008], 6), "#8fa8d8"))
        parts.append(dress(blade(bez((s * root * .10, thick * .1, root * .62), (s * root * .30, thick * .12, root * .8), (s * root * .34, thick * .1, root * 1.12)), bez((s * root * .02, thick * .1, root * .8), (s * root * .16, thick * .12, root * .95), (s * root * .34, thick * .1, root * 1.15)), thick * .10), tip))
    t = tube([(0, thick * .15, root * .6), (0, thick * .16, root * 1.0), (0, thick * .1, root * 1.4), (0, thick * .16, root * 1.9), (0, thick * .3, root * 2.3)], [root * .13, root * .085, root * .055, root * .035, .008], 12); t.c = mix(hexc(tip), hexc(spot), ss(root * 1.6, root * 2.3, t.v[:, 2])); parts.append(t)
    parts.append(dress(blade(bez((0, thick * .2, root * .72), (0, thick * .75, root * .95), (0, thick * .85, root * 1.18)), bez((0, thick * .1, root * 1.1), (0, thick * .4, root * 1.12), (0, thick * .85, root * 1.2)), thick * .07, (1, 0, 0)), tip, "fin"))
    return join(*parts, *eyes(root * .36, thick * .55, -root * .72, eye, (.75, .2, -.65), hue, top, .3))


# ------------------------------------------------------------------ friends
def turtle():
    sh = ico(5, 1.0); d = sh.v.copy(); up = d[:, 1] > 0; cen = [(0, z, 1.0) for z in (-.66, -.34, 0, .34, .66)] + [(s * .50, z, 1.0) for s in (-1, 1) for z in (-.48, -.16, .17, .49)]; P = np.array([(x, z) for x, z, _ in cen]); q = d[:, [0, 2]]; D = np.sort(np.linalg.norm(q[:, None] - P[None], axis=2) , axis=1); I = np.linalg.norm(q[:, None] - P[None], axis=2).argmin(1); edge = D[:, 1] - D[:, 0]; rad = np.hypot(q[:, 0], q[:, 1])
    rim = ss(.80, .86, rad); a = np.arctan2(q[:, 1], q[:, 0]) * 22 / TAU; mar = np.abs(a - np.floor(a) - .5); plate = np.where(rad > .83, ss(.5, .40, mar), ss(0, .13, edge)); dome = np.where(up, d[:, 1] * .40, d[:, 1] * .15); out = np.where(up, .045 * plate + .022 * (1 - np.clip(D[:, 0] / .28, 0, 1)) * (rad < .83), 0)
    sh.v = np.stack([d[:, 0] * .47 * (1 + .05 * rim), dome + out, d[:, 2] * .55 * (1 + .05 * rim)], 1); f = _hash(I + 5, I * 3 + 1, I * 0 + 2)
    c = mix(hexc("#0fa06a"), hexc("#9be84a"), f * .8); c = mix(c, hexc("#ffe45c"), (1 - np.clip(D[:, 0] / .20, 0, 1)) * .55); c = np.where((rad > .83)[:, None], mix(hexc("#ffb52e"), hexc("#ffe27a"), (np.floor(a) % 2)), c); c = c * (.30 + .70 * plate)[:, None]; sh.c = np.where(up[:, None], c, hexc("#fff0c0")); sh.of("shell"); parts = [sh]
    skin = "#5fd68a"; head = ico(4, 1.0); head.v[:, 1] *= 1 - .10 * (head.v[:, 2] < -.4); head.scale(.205, .195, .235).move(0, .11, -.70); head.paint(lambda v, n: mix(mix(hexc("#d8f7a0"), hexc(skin), ss(-.5, .2, n[:, 1])), hexc("#1f9c6a"), ss(.62, .72, noise(v * 13)) * ss(.1, .5, n[:, 1]))); parts.append(head)
    nk = tube([(0, .05, -.36), (0, .08, -.50), (0, .10, -.62)], [.15, .135, .13], 18); parts.append(mottle(dress(nk, skin))); parts.append(ball(0, .045, -.895, .085, .05, .06, "#ffd98a", 3, mat="shell"))
    parts.append(dress(tube([(-.10, .035, -.885), (-.05, .010, -.93), (0, .004, -.945), (.05, .010, -.93), (.10, .035, -.885)], [.004, .010, .011, .010, .004], 6), "#2a5a4a"))
    for s in (-1, 1): parts += [ball(s * .03, .085, -.945, .010, .012, .010, "#2a5a4a", 1), ball(s * .15, .06, -.83, .05, .036, .03, "#ff9a9a", 3)]
    t = tube([(0, .01, .50), (0, 0, .62), (0, -.02, .72)], [.06, .04, .006], 10); parts.append(dress(t, skin))
    for s in (-1, 1):
        f = blade(bez((s * .30, .03, -.36), (s * .62, .06, -.50), (s * 1.02, .0, -.10)), bez((s * .30, .03, -.12), (s * .56, .03, -.14), (s * 1.02, 0, -.06)), .045, (0, 1, 0), 22, 10); f.c = mix(hexc("#39c486"), hexc("#b8f08a"), ss(.3, 1, np.abs(f.v[:, 0]))); f.c = mix(f.c, hexc("#178a5c"), ss(.52, .62, noise(f.v * [12, 0, 12])) * .8); f.s = np.clip((np.abs(f.v[:, 0]) - .3) / .6, 0, 1); parts.append(f.of("scales"))
        f = blade(bez((s * .26, .0, .28), (s * .46, .0, .30), (s * .60, -.02, .60)), bez((s * .20, .0, .44), (s * .36, 0, .50), (s * .60, -.02, .63)), .032, (0, 1, 0), 14, 8); f.c = mix(hexc("#39c486"), hexc("#b8f08a"), ss(.2, .6, np.abs(f.v[:, 0]))); f.s = np.clip((np.abs(f.v[:, 0]) - .3) / .6, 0, .5); parts.append(f.of("scales"))
    return join(*parts, *eyes(.130, .165, -.80, .090, hue=.92, lid="#3fb878"))


def puffer():
    b = ico(5, .46); b.scale(1, .94, 1.04); b.displace(lambda v: .012 * noise(v * 9))
    b.paint(lambda v, n: mix((1, .97, .88), mix(mix(hexc("#ffb01f"), hexc("#ff6a3d"), ss(.05, .45, v[:, 1])), hexc("#b8321f"), ss(.60, .68, noise(v * 8 + 2)) * .85), ss(-.14, .08, v[:, 1] + .05 * noise(v * 9)))); parts = [b]
    for i in range(74):
        y = 1 - 2 * (i + .5) / 74; q = i * 2.39996; r = math.sqrt(1 - y * y); d = np.array([math.cos(q) * r, y, math.sin(q) * r])
        if d[2] < -.70 or (abs(d[0]) > .86 and abs(y) < .3) or d[2] > .95: continue
        g = lathe([(.060, -.02), (.044, .018), (.026, .055), (.013, .115), (.001, .165)], 9); g.c = mix(hexc("#ffe9b8" if y < 0 else "#ff8a3d"), hexc("#fffdf0" if y < 0 else "#ff2f55"), ss(.02, .12, g.v[:, 1])); parts.append(aim(g.of("shell"), d, d * [.455, .43, .475]))
    for s in (-1, 1):
        f = blade(bez((s * .42, .10, -.04), (s * .60, .20, .02), (s * .78, .15, .16)), bez((s * .42, -.10, .02), (s * .60, -.17, .10), (s * .78, -.08, .20)), .022, (-s * .5, 0, 1), 16, 13, 5, .35); f.c = mix(hexc("#ff5a3a"), hexc("#ffd86a"), ss(.44, .78, np.abs(f.v[:, 0]))); f.s = np.clip((np.abs(f.v[:, 0]) - .45) / .3, 0, 1); parts.append(f.of("skin")); parts.append(ball(s * .30, -.07, -.385, .075, .05, .03, "#ff8f8a", 3))
    f = blade(bez((0, .10, .44), (0, .24, .60), (0, .26, .82)), bez((0, -.10, .44), (0, -.24, .60), (0, -.26, .82)), .035, (1, 0, 0), 14, 15, 6, .35); f.c = mix(hexc("#ff5a3a"), hexc("#ffd86a"), ss(.46, .8, f.v[:, 2])); f.s = np.clip((f.v[:, 2] - .45) / .4, 0, .6); parts.append(f.of("skin"))
    f = blade(bez((0, .38, .02), (0, .60, .06), (0, .64, .22)), bez((0, .36, .26), (0, .50, .30), (0, .64, .26)), .025, (1, 0, 0), 12, 9); f.c = mix(hexc("#ff5a3a"), hexc("#ffd86a"), ss(.4, .64, f.v[:, 1])); parts.append(f.of("fin"))
    parts += [dress(torus(.052, .024, 22, 10, "z").scale(1.25, .85, 1).move(0, -.055, -.482), "#ff7f8f"), ball(0, -.055, -.470, .045, .03, .02, "#5a1a2a", 2)]
    return join(*parts, *eyes(.205, .135, -.350, .140, hue=.5, lid="#f07a2a", droop=.2))


def seahorse():
    n = 56; t = np.linspace(0, 1, n); path = np.array([(0, .40 - 1.02 * q, .12 * math.sin(q * 5.2) + (0 if q < .8 else -(q - .8) * 1.1)) for q in t]); k = np.interp(t, [0, .15, .38, .62, 1], [.13, .15, .21, .11, .025]); ring = np.abs(np.sin(t * math.pi * 14)) ** .6; r = k * (.90 + .15 * ring); b = tube(path, r, 20, cap0=True)
    b.paint(lambda v, m: mix(mix(mix(hexc("#ff4f9e"), hexc("#ff9a3d"), ss(-.1, -.6, v[:, 1])), hexc("#ffd23f"), ss(.60, .72, noise(v * 14)) * .7), hexc("#fff0c0"), ss(.25, .75, -m[:, 2]) * ss(-.55, -.25, v[:, 1]))); b.c *= np.concatenate([np.repeat(.62 + .38 * ring, 20), [1, 1]])[:, None]; parts = [b]
    for i in range(1, 13):  # a row of little knobs down each side and the back
        q = (i + .5) / 14; j = int(q * (n - 1)); o = path[j]; w = r[j]
        for d in ((.85, .15, .4), (-.85, .15, .4), (0, .1, 1)): g = lathe([(.026, -.01), (.018, .02), (.001, .055)], 7); parts.append(aim(dress(g, "#ffe27a", "shell", .12), d, o + np.array(d) / np.linalg.norm(d) * w * .96))
    hd = ball(0, .48, -.08, .165, .165, .20, "#ff4f9e", 4); hd.paint(lambda v, m: mix(mix(hexc("#ff4f9e"), hexc("#ffb0d8"), ss(-.1, -.8, m[:, 1])), hexc("#c81f7a"), ss(.62, .72, noise(v * 16)) * .8)); parts.append(hd)
    sn = tube([(0, .45, -.20), (0, .43, -.32), (0, .42, -.42), (0, .42, -.47), (0, .42, -.505), (0, .42, -.50)], [.085, .056, .050, .062, .066, .034], 16); sn.c = mix(hexc("#ff7ab8"), hexc("#ffd0e8"), ss(-.3, -.5, sn.v[:, 2])); parts.append(sn)
    for i in range(7):
        q = -.95 + i * .317; g = tube([(0, .60, -.04), (.10 * math.sin(q), .60 + .12 * math.cos(q), .0), (.19 * math.sin(q), .60 + .21 * math.cos(q), .05)], [.042, .026, .006], 9); g.c = mix(hexc("#ff9a3d"), hexc("#fff27a"), ss(.62, .80, g.v[:, 1])); g.g[:] = .35; parts += [g.of("coral"), ball(.19 * math.sin(q), .60 + .21 * math.cos(q), .05, .018, .018, .018, "#fff6b0", 2, .8, mat="none")]
    f = blade(bez((0, .14, .24), (0, .24, .38), (0, .16, .50)), bez((0, -.20, .24), (0, -.24, .36), (0, -.10, .50)), .020, (1, 0, 0), 14, 17, 7, .4); f.c = mix(hexc("#ff9a3d"), hexc("#fff08a"), ss(.24, .5, f.v[:, 2])); f.g[:] = .25; f.s = np.clip((f.v[:, 2] - .2) / .25, 0, 1); parts.append(f.of("skin"))
    for s in (-1, 1): f = blade(bez((s * .13, .50, .05), (s * .22, .56, .12), (s * .30, .54, .22)), bez((s * .13, .40, .05), (s * .20, .36, .12), (s * .30, .44, .23)), .012, (-s * .6, 0, .8), 9, 9, 3, .4); f.c = mix(hexc("#ff9a3d"), hexc("#fff08a"), ss(.12, .3, np.abs(f.v[:, 0]))); parts.append(f.of("skin"))
    return join(*parts, *eyes(.115, .525, -.17, .092, (.8, .1, -.6), .33, "#e83a8c"))


def octo():
    h = ico(5, 1.0); h.v[:, 2] *= np.where(h.v[:, 2] > 0, 1.12, 1); h.scale(.36, .38, .44).move(0, .12, .02); h.displace(lambda v: .010 * noise(v * 14)); h.paint(lambda v, n: mix(mix(hexc("#8a3df8"), hexc("#ff7ae0"), ss(.05, .5, v[:, 1]) * .8), hexc("#ffb8f4"), ss(.64, .70, noise(v * 8 + 5)) * .85)); parts = [h]
    for i in range(8):
        q = (i + .5) * TAU / 8; x, y = math.cos(q), math.sin(q); t = np.linspace(0, 1, 26); o = .22 + .40 * np.sin(t * 2.5); cx = x * o; cy = -.12 + y * o * .62 - .20 * t + .05 * np.sin(t * 5 + i); cz = .10 + .78 * t + .10 * np.sin(t * 6 + i); rad = np.interp(t, [0, .5, 1], [.112, .072, .014]); p = np.stack([cx + .05 * np.sin(t * 7 + i * 2) * t, cy, cz], 1)
        w = tube(p, rad, 14); k = np.clip((w.v[:, 2] - .3) / .8, 0, 1); w.c = mix(hexc("#7a32e8"), hexc("#ff9af0"), k); w.c = mix(w.c, hexc("#ffd0f8"), ss(.66, .74, noise(w.v * 13)) * .7); sw = lambda v: np.clip((v[:, 2] - .25) / .9, 0, 1) * .6; w.s = sw(w.v); parts.append(w)
        dn = np.array([-x * .5, -1, 0]); dn /= np.linalg.norm(dn); sd = np.cross(dn, [0, 0, 1.0])
        for j in range(1, 11):  # two rows of suckers
            a = j / 11.5; m = int(a * 25); s2 = 1 if j % 2 else -1; o = p[m] + dn * rad[m] * .86 + sd * s2 * rad[m] * .38; g = lathe([(rad[m] * .36, 0), (rad[m] * .36, rad[m] * .16), (rad[m] * .22, rad[m] * .16), (rad[m] * .14, rad[m] * .03), (.001, rad[m] * .02)], 9); g = aim(dress(g, "#ffd8f4", "none"), dn, o); g.s = sw(g.v); parts.append(g)
    for s in (-1, 1): parts += [ball(s * .27, -.03, -.30, .06, .04, .03, "#ff7ab8", 3), dress(tube([(s * .30, .02, .10), (s * .37, -.02, .02), (s * .40, -.03, -.05)], [.05, .042, .046], 12), "#a85cff")]
    parts.append(dress(tube([(-.075, -.035, -.418), (-.03, -.062, -.430), (.03, -.062, -.430), (.075, -.035, -.418)], [.005, .012, .012, .005], 7), "#4a1a8a"))
    return join(*parts, *eyes(.185, .135, -.315, .135, hue=.92, lid="#7430e0", droop=.3))


def drake():  # a serpent's child: gold, teal and pleased with itself
    n = 60; t = np.linspace(0, 1, n); p = np.stack([.0 * t, .12 * np.sin(t * 7), -.42 + 1.75 * t], 1); rad = np.interp(t, [0, .08, .3, 1], [.15, .17, .19, .02]); b = tube(p, rad, 22, cap0=True); n0 = b.normals(); bel = ss(-.25, -.65, n0[:, 1]); band = np.concatenate([np.repeat(np.abs(np.sin(t * math.pi * 26)), 22), [0, 0]]); b.v += n0 * (.016 * band * bel)[:, None]
    b.c = mix(mix(mix(hexc("#0fc4b0"), hexc("#2a6af0"), ss(0, 1.2, b.v[:, 2])), hexc("#ffe27a"), ss(.62, .72, noise(b.v * 11)) * .55), hexc("#fff0b0") * (.55 + .45 * band)[:, None], bel); b.m = np.where(bel > .5, SURFACES["shell"], SURFACES["scales"]); b.s = np.clip((b.v[:, 2] - .1) / 1.4, 0, 1) * .5; parts = [b]
    hd = ball(0, .06, -.55, .21, .19, .25, "#12d0b8", 4); hd.paint(lambda v, m: mix(hexc("#d8ffe8"), mix(hexc("#12d0b8"), hexc("#0a8a9a"), ss(.6, .72, noise(v * 12))), ss(-.6, -.1, m[:, 1]))); mz = ball(0, .0, -.76, .13, .10, .12, "#8ffff0", 4); parts += [hd, mz.of("skin")]
    for s in (-1, 1): parts += [ball(s * .045, .055, -.862, .018, .014, .014, "#0a4a5a", 2), ball(s * .17, -.02, -.68, .05, .035, .03, "#ff9a8a", 3, mat="skin")]
    parts.append(dress(tube([(-.10, -.02, -.815), (-.05, -.045, -.865), (0, -.050, -.880), (.05, -.045, -.865), (.10, -.02, -.815)], [.004, .009, .010, .009, .004], 6), "#0a4a5a", "none"))
    for i in range(13):
        k = i / 12; z = -.36 + 1.50 * k; y = .12 * math.sin((z + .42) / 1.75 * 7) + float(np.interp((z + .42) / 1.75, t, rad)) * .92; h = .20 - .13 * k; f = blade(bez((0, y, z - .05), (0, y + h * .8, z), (0, y + h, z + .12)), bez((0, y, z + .09), (0, y + h * .4, z + .10), (0, y + h, z + .13)), .020, (1, 0, 0), 8, 7); f.c = mix(hexc("#ff7a2f"), hexc("#ffe45c"), ss(y, y + h, f.v[:, 1])); f.g[:] = .30; f.s[:] = max(0, (z - .1) / 1.4) * .5; parts.append(f.of("fin"))
    for s in (-1, 1):
        c = tube([(s * .10, .20, -.48), (s * .16, .30, -.44), (s * .21, .38, -.34), (s * .19, .50, -.18)], [.050, .042, .030, .005], 12); c.c = mix(hexc("#ffb52e"), hexc("#fff6c0"), ss(.25, .5, c.v[:, 1])); c.g[:] = .15; parts.append(c.of("shell"))
        for k in range(3): a = -.35 + .42 * k; f = blade(bez((s * .17, .08 + .03 * k, -.45), (s * .30, .10 + a * .20, -.38), (s * .42, .12 + a * .38, -.22)), bez((s * .17, .02 + .03 * k, -.38), (s * .28, .05 + a * .18, -.30), (s * .42, .10 + a * .38, -.19)), .012, (0, .5, .8), 9, 7); f.c = mix(hexc("#ff7a2f"), hexc("#ffe45c"), ss(.17, .42, np.abs(f.v[:, 0]))); f.g[:] = .2; f.s[:] = .3; parts.append(f.of("skin"))
        w = tube([(s * .09, .0, -.84), (s * .20, .03, -.88), (s * .30, .0, -.78), (s * .36, .05, -.62)], [.013, .011, .008, .002], 7); parts.append(dress(w, "#ffd23f", "none", .3))
        f = blade(bez((s * .14, .02, -.20), (s * .34, .10, -.24), (s * .52, .12, .02)), bez((s * .14, .02, -.02), (s * .32, .04, -.02), (s * .52, .12, .05)), .018, (0, 1, 0), 14, 9, 3, .3); f.c = mix(hexc("#ff7a2f"), hexc("#ffe45c"), ss(.15, .5, np.abs(f.v[:, 0]))); f.g[:] = .2; f.s[:] = .5; parts.append(f.of("skin"))
    tl = blade(bez((0, -.02, 1.22), (0, .16, 1.34), (0, .20, 1.56)), bez((0, -.10, 1.22), (0, -.20, 1.34), (0, -.20, 1.56)), .014, (1, 0, 0), 10, 11, 4, .4).move(0, .07, 0); tl.c = mix(hexc("#ff7a2f"), hexc("#ffe45c"), ss(1.25, 1.5, tl.v[:, 2])); tl.g[:] = .3; tl.s[:] = .5; parts.append(tl.of("fin"))
    return join(*parts, *eyes(.130, .135, -.665, .100, hue=.06, lid="#0aa89a", mat="scales"))


# ------------------------------------------------------------------ tools
def plate2(poly, depth, c, mat="metal", glow=0.0, bevel=.10, sub=4):
    """An outline in x and y, seen from the front, with a rounded edge and a slightly domed face."""
    q = np.asarray(poly, float); m = q.mean(0); d = depth / 2; q = np.concatenate([[a + (b - a) * k / sub for k in range(sub)] for a, b in zip(q, np.roll(q, -1, 0))]); rows = []
    for k, z in ((.02, 1.10), (.45, 1.08), (1 - bevel * 1.5, 1.02), (1 - bevel * .5, .82), (1, .42), (1, -.42), (1 - bevel * .5, -.82), (1 - bevel * 1.5, -1.02), (.45, -1.08), (.02, -1.10)): rows.append([(*(m + (p - m) * k), -z * d) for p in q])
    return dress(solid(grid(rows, cap0=True, cap1=True)), c, mat, glow)


def tdash():  # a stubby rocket, nose up
    b = lathe([(.001, .92), (.05, .90), (.14, .80), (.24, .62), (.31, .40), (.345, .15), (.345, -.10), (.31, -.36), (.25, -.52), (.22, -.55), (.001, -.55)], 30); b.paint(lambda v, n: np.where((v[:, 1] > .48)[:, None], hexc("#ff3d5e"), np.where((np.abs(v[:, 1] + .22) < .07)[:, None], hexc("#ff3d5e"), hexc("#fff4e0")))); parts = [b.of("none")]
    for y, r in ((.47, .295), (-.40, .305)): parts.append(dress(hoop(r, .026, .034, 30, y), GOLD, "metal", .05))
    parts += [dress(torus(.135, .038, 26, 10, "z").move(0, .18, .315), GOLD, "metal", .05), ball(0, .18, .305, .125, .125, .045, "#29d8ff", 3, .45, mat="none"), ball(-.04, .22, .345, .03, .035, .012, "#ffffff", 2, .8, mat="none"), dress(lathe([(.17, -.52), (.20, -.60), (.26, -.70), (.23, -.70), (.15, -.58), (.001, -.57)], 26), "#ff9d1f", "metal", .05)]
    for i in range(3):
        q = i * TAU / 3 + math.pi / 2 + math.pi; d = np.array([math.cos(q), 0, math.sin(q)]); f = blade(lambda u, d=d: d * (.28 + .36 * u) + np.array([0, -.08 - .42 * u ** 1.4, 0]), lambda u, d=d: d * (.24 + .42 * u) + np.array([0, -.52 - .22 * u, 0]), .055, np.cross(d, [0, 1, 0]), 10, 9); f.c = mix(hexc("#ff3d5e"), hexc("#ff8a3c"), ss(.3, .7, np.hypot(f.v[:, 0], f.v[:, 2]))); parts.append(f.of("none"))
    for k in range(10): q = k * TAU / 10; d = np.array([math.cos(q), .25, math.sin(q)]); parts += rivets([d * [.305, 0, .305] + [0, .405, 0]], d, .020)
    for r, h, c, g in ((.19, .52, "#ff7a1f", .8), (.13, .38, "#ffd23f", .95), (.07, .24, "#fffbe0", 1)): fl = lathe([(.001, 0), (r * .7, -.02), (r, -h * .25), (r * .72, -h * .6), (.001, -h)], 16); a = np.arctan2(fl.v[:, 2], fl.v[:, 0]); fl.v[:, [0, 2]] *= (1 + .14 * np.sin(a * 5))[:, None]; parts.append(dress(fl.move(0, -.62, 0), c, "none", g))
    return join(*parts).scale(.92).move(0, .08, 0).rot("z", -.42)


def tmagnet():
    q = np.linspace(-.02, math.pi + .02, 25); arc = [(.42, y, 0) for y in (-.30, -.15, .0)] + [(.42 * math.cos(a), .10 + .42 * math.sin(a), 0) for a in q] + [(-.42, y, 0) for y in (.0, -.15, -.30)]
    def bar(path, c, mat, glow, w=.175, d=.155):
        s = np.linspace(0, TAU, 20, endpoint=False); path = np.asarray(path, float); tan = np.gradient(path, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); sq = lambda v: np.sign(v) * np.abs(v) ** .55
        return dress(solid(grid([[p + np.array([-t[1], t[0], 0]) * w * sq(np.cos(a)) + np.array([0, 0, 1]) * d * sq(np.sin(a)) for a in s] for p, t in zip(path, tan)], cap0=True, cap1=True)), c, mat, glow)
    g = bar(arc, "#ff2f4f", "none", .10); g.c = np.where((g.v[:, 0] > 0)[:, None], hexc("#ff2f4f"), hexc("#2f7dff")); parts = [g]
    for s in (-1, 1):
        x = s * .42; parts += [bar([(x, -.30, 0), (x, -.45, 0), (x, -.62, 0)], "#e8f4ff", "metal", .02, .180, .160), bar([(x, -.25, 0), (x, -.29, 0), (x, -.33, 0)], GOLD, "metal", .05, .200, .180)]; parts += rivets([(x + k * .10, -.29, .18) for k in (-1, 0, 1)], (0, 0, 1), .026) + rivets([(x + k * .10, -.29, -.18) for k in (-1, 0, 1)], (0, 0, -1), .026)
        for k in range(2): z = [(x + s * .02, -.68, 0), (x - .07, -.76 - .06 * k, .02), (x + .06, -.82 - .06 * k, -.02), (x - .02, -.92 - .05 * k, 0)]; parts.append(dress(tube([np.array(v) + [(.12 if k else -.10), 0, 0] for v in z], [.024, .020, .016, .003], 7), "#7df4ff", "none", 1))
    parts += [bar([(0, .32, 0), (0, .52, 0), (0, .72, 0)], GOLD, "metal", .05, .07, .175)]; parts += rivets([(0, .52, .18)], (0, 0, 1), .045) + rivets([(0, .52, -.18)], (0, 0, -1), .045)
    return join(*parts).scale(.94).move(0, .06, 0)


def tstorm():
    z = [(.16, .92), (-.44, .02), (-.08, .02), (-.26, -.78), (.46, .22), (.08, .22), (.50, .92)]
    def bolt(k, depth, c, mat, glow):  # two convex halves joined at the waist
        q = np.array(z); m = q.mean(0); q = m + (q - m) * k; a = [q[0], q[1], (q[2] + q[5]) / 2 + [.12, .02], q[5], q[6]]; b = [(q[2] + q[5]) / 2 - [.12, .02], q[2], q[3], q[4], q[5]]; return [plate2(a, depth, c, mat, glow, .07), plate2(b, depth, c, mat, glow, .07)]
    parts = bolt(1.0, .20, "#ff9d1f", "metal", .10) + bolt(.80, .30, "#ffe45c", "none", .65) + bolt(.42, .36, "#fffbd0", "none", .9)
    for x, y, zz, r in ((-.52, -.34, .02, .20), (-.30, -.46, .10, .25), (.0, -.52, .16, .27), (.30, -.46, .08, .24), (.54, -.36, .0, .19), (-.12, -.38, -.16, .24), (.20, -.38, -.18, .23), (-.40, -.36, -.12, .18)): c = ball(x, y, zz, r, r * .86, r, "#7a6cf0", 4); c.displace(lambda v: .022 * noise(v * 9)); c.paint(lambda v, n: mix(hexc("#5a48d8"), hexc("#d8e4ff"), ss(-.5, .7, n[:, 1]))); parts.append(c.of("none"))
    for x in (-.34, .02, .36): parts.append(ball(x, -.80 + .05 * math.cos(x * 9), .06, .035, .075, .035, "#5de0ff", 3, .6, mat="none"))
    return join(*parts).scale(.96).move(0, .02, 0)


def tbubble():
    o = [(0, .88), (.20, .80), (.42, .74), (.70, .72), (.74, .36), (.68, .02), (.54, -.34), (.30, -.66), (0, -.90), (-.30, -.66), (-.54, -.34), (-.68, .02), (-.74, .36), (-.70, .72), (-.42, .74), (-.20, .80)]; s = lambda k, dy=.0: [(x * k, y * k + dy) for x, y in o]
    parts = [plate2(s(1), .22, GOLD, "metal", .05, .07), plate2(s(.84), .30, "#0fb4cc", "none", .22, .06), plate2(s(.62), .36, "#e8fffb", "none", .30, .08)]
    for i, (x, y) in enumerate(o):
        if i % 2 == 0 or abs(x) > .6: parts += rivets([(x * .92, y * .92, .115)], (0, 0, 1), .034) + rivets([(x * .92, y * .92, -.115)], (0, 0, -1), .034)
    for z in (1, -1):  # a gem in a gold collar, and two curling waves
        parts += [aim(gem(.17, "#29e0ff", 10, .55), (0, 0, z), (0, .10, z * .19)), dress(torus(.185, .032, 28, 9, "z").move(0, .10, z * .19), GOLD, "metal", .05)]
        for k in range(2): x = np.linspace(-.30 + .08 * k, .30 - .08 * k, 15); parts.append(dress(tube(np.stack([x, -.20 - .13 * k + .035 * np.sin(x * 21), x * 0 + z * .195], 1), np.interp(x, [-.3, 0, .3], [.008, .030, .008]), 8), "#19b8d8", "none", .25))
    return join(*parts)


# ------------------------------------------------------------------ pictures for the menus
def purse():
    b = ico(5, 1.0); a = np.arctan2(b.v[:, 2], b.v[:, 0]); y = b.v[:, 1]; b.v[:, [0, 2]] *= (1 - .42 * ss(.35, 1, y) + .05 * np.sin(a * 11) * ss(-.2, .7, y))[:, None]; b.scale(.72, .66, .60).move(0, -.18, 0); parts = [dress(mottle(b, .10, 5), "#c23ad8", "skin")]
    nk = lathe([(.30, .34), (.36, .44), (.50, .60), (.46, .60), (.30, .46), (.001, .42)], 44); a = np.arctan2(nk.v[:, 2], nk.v[:, 0]); nk.v[:, [0, 2]] *= (1 + .09 * np.sin(a * 11))[:, None]; parts.append(dress(nk, "#e05cf0", "skin"))
    for k in range(2): parts.append(dress(torus(.355, .042, 34, 9).move(0, .34 + .07 * k, 0), GOLD, "rope", .05))
    for i, (x, y, z) in enumerate(((0, .58, .12), (.22, .55, .02), (-.22, .56, .03), (.10, .66, -.10), (-.10, .68, -.02), (.02, .74, .06))): parts.append(ball(x, y, z, .135, .135, .135, "#ffeccb", 3, .42, mat="none"))
    parts += [aim(star5(.26, .07, GOLD, "metal", .05), (0, .1, 1), (0, -.14, .57))]
    for i in range(5): parts.append(aim(coin(.17, .026, 24), (.3 * (i % 3 - 1), 1, .25), (-.62 + .31 * i, -.78 + .03 * (i % 2), .36 - .05 * i)))
    return join(*parts)


def tail():
    b = tube([(0, -.95, 0), (0, -.55, .0), (0, -.15, 0), (0, .10, 0)], [.30, .25, .15, .09], 24, cap0=True); b.c[:] = hexc("#ff4f7b"); parts = [b.of("scales")]
    for s in (-1, 1): f = blade(bez((s * .02, -.10, 0), (s * .55, .10, 0), (s * .80, .50, 0), (s * .95, .95, 0)), bez((0, .12, 0), (s * .10, .34, 0), (s * .45, .45, 0), (s * .95, .98, 0)), .085, (0, 0, 1), 26, 17, 5, .28); f.c = mix(hexc("#ff6a4a"), hexc("#ffe04a"), ss(.1, .95, f.v[:, 1])); f.g = ss(.4, 1, f.v[:, 1]) * .3; parts.append(f.of("fin"))
    return join(*parts)


def fins():
    parts = []
    for k, (a, l) in enumerate(((.95, 1.0), (.50, 1.12), (.05, 1.0))):
        d = np.array([math.cos(a), math.sin(a), 0]); e = np.array([-d[1], d[0], 0]); f = blade(lambda u, d=d, e=e, l=l: d * l * 1.45 * u + e * (.20 * math.sin(u * 2.6) + .04), lambda u, d=d, e=e, l=l: d * l * 1.45 * u - e * (.20 * math.sin(u * 2.6) + .04), .07, (0, 0, 1), 24, 13, 4, .3); c = np.linalg.norm(f.v[:, :2], axis=1); f.c = mix(hexc("#3f6df8"), hexc("#8ff4ff"), ss(.2, 1.5, c)); parts.append(f.of("skin").move(0, 0, .06 * k))
    parts.append(ball(0, 0, .06, .24, .24, .18, "#ffd23f", 4, .05, mat="metal"))
    for q, r, x in ((1.35, .13, .9), (1.6, .10, 1.2), (-.45, .12, .95)): parts.append(ball(math.cos(q) * x, math.sin(q) * x, .1, r, r, r, "#ffeccb", 3, .42, mat="none"))
    return join(*parts).move(-.62, -.52, 0)


def tide():
    t = np.linspace(0, 1, 34); parts = []
    for k, (c, r) in enumerate((("#ff4f8a", .90), ("#ffb52e", .73), ("#5df0c8", .56), ("#4a8bff", .39))):
        a = t * math.pi; parts.append(dress(tube(np.stack([-r * np.cos(a), -.42 + r * 1.12 * np.sin(a), 0 * t], 1), np.full(34, .092), 16, cap0=True), c, "none", .28))
    for s in (-1, 1):
        for x, y, z, r in ((.92, -.46, .10, .21), (.66, -.40, .20, .27), (.40, -.50, .16, .22), (.72, -.60, .22, .22), (.52, -.60, .10, .20)): parts.append(ball(s * x, y, z, r, r * .84, r, "#f4fcff", 4, .30, mat="none"))
    for x, y, r in ((0, -.30, .10), (.05, .82, .06), (-.72, .66, .05), (.74, .60, .07)): parts.append(aim(star5(r * 1.6, r * .5, "#ffe45c", "none", .6), (0, 0, 1), (x, y, .1)))
    return join(*parts)


def medal():
    parts = [plate2([(math.cos(a) * .62, math.sin(a) * .62 - .18) for a in np.linspace(0, TAU, 44, endpoint=False)], .22, GOLD, "metal", .05, .08, 2), plate2([(math.cos(a) * .47, math.sin(a) * .47 - .18) for a in np.linspace(0, TAU, 44, endpoint=False)], .27, "#ff8a1f", "metal", .03, .06, 2), star5(.40, .12, "#fff0a0", "metal", .10).rot("x", math.pi / 2).rot("z", math.pi / 2).move(0, -.18, .13)]
    for s in (-1, 1): parts.append(plate2([(s * .02, .36), (s * .20, .30), (s * .52, .92), (s * .22, .96)], .08, "#ff3d6e" if s > 0 else "#3f7dff", "skin", .05, .06))
    return join(*parts)


def flag():
    parts = [dress(tube([(-.42, -.95, 0), (-.42, .95, 0)], [.05, .045], 14, cap0=True), GOLD, "metal", .03), ball(-.42, .98, 0, .10, .10, .10, "#ffe27a", 3, .1, mat="metal")]; rows = []
    for y in np.linspace(.84, .02, 14): rows.append([(x, y - .10 * (x + .4) * (1 if False else .6), .10 * math.sin((x + .4) * 6.5) * min(1, (x + .42) * 3)) for x in np.linspace(-.40, .80, 26)])
    g = grid(rows); g.f = [q for q in g.f if abs(q[0] % 26 - q[1] % 26) == 1]; g.c = np.where(((np.floor((g.v[:, 0] + .4) / .24) + np.floor((g.v[:, 1] - .02) / .205)) % 2 > .5)[:, None], hexc("#ffffff"), hexc("#19c8d8")); g.of("skin"); h = g.copy(); h.f = [q[::-1] for q in h.f]; h.move(0, 0, -.015); parts += [g, h]
    m = ico(4, 1.0); m.v[:, 1] = np.maximum(m.v[:, 1], -.1); m.scale(.72, .34, .5).move(-.2, -.98, 0); m.displace(lambda v: .05 * noise(v * 6)); parts.append(m.paint(lambda v, n: mix(hexc("#ffcf8a"), hexc("#fff0c8"), noise(v * 7))).of("stone")); return join(*parts)


def pearls():
    parts = []
    for x, y, z, r in ((0, .22, .10, .50), (-.52, -.32, .16, .38), (.50, -.30, .20, .40), (0, -.42, .42, .32), (-.02, -.30, -.3, .4)): parts.append(ball(x, y, z, r, r, r, "#ffe6b8", 4, .38, mat="none"))
    return join(*parts)


def calendar():
    parts = [crate(-.72, .72, -.74, .66, -.12, .12, "#fff8ec", .04, .06).of("none"), crate(-.76, .76, .34, .74, -.15, .15, "#ff3d6e", .04, .06).of("none")]
    for x in (-.40, .40): parts.append(dress(torus(.11, .034, 22, 9, "x").move(x, .72, .05), GOLD, "metal", .04))
    for r in range(3):
        for c in range(4):
            if (r, c) != (1, 2): parts.append(crate(-.56 + c * .30, -.36 + c * .30, .10 - r * .27, .24 - r * .27, .11, .14, "#7fc4e8", .02, .012).of("none"))
    parts.append(star5(.24, .08, GOLD, "metal", .10).rot("x", math.pi / 2).rot("z", math.pi / 2).move(.14, -.10, .15)); return join(*parts)


def THINGS(asset):
    asset("barrel", crease=42, rays=20, reach=.35)(barrel)
    asset("chest", crease=40, ground=-.1, rays=22, reach=.6)(chest)
    asset("lid", crease=40, rays=18, reach=.5)(lid)
    asset("manta", rays=20, reach=1.2)(lambda: ray(3.5, 1.75, 1.0, .55, "#2a49e8", "#8a3dff", "#5dffef", .20, .5))
    asset("raylet", rays=16, reach=.4)(lambda: ray(.95, .52, .30, .20, "#17a8e8", "#7a5cff", "#c8fff6", .115, .92))
    for fn in (turtle, puffer, seahorse, octo, drake): asset(fn.__name__, rays=20, reach=.3, crease=75)(fn)
    for fn in (tdash, tmagnet, tstorm, tbubble): asset(fn.__name__, crease=42, rays=18, reach=.3)(fn)


def PICTURES(asset):
    """Only ever seen in the menus, so they are not packed into the game."""
    for fn in (purse, tail, fins, tide, medal, flag, pearls, calendar): asset(fn.__name__, crease=60, rays=18, reach=.4)(fn)
