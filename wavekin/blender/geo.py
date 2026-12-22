"""Small geometry toolkit for the WAVEKIN art pipeline (Blender 5.2, headless).

Everything is built directly in game space: +X right, +Y up, -Z forward, metres.
Each vertex carries colour (linear RGB), ambient occlusion, a sway weight and an emissive weight.
"""
import bpy, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

rng = np.random.default_rng(7)

# the surface library: must match tools/materials.py and MAT in src/render/glsl.ts
SURFACES = dict(none=0, wood=1, metal=2, scales=3, skin=4, stone=5, coral=6, shell=7, fin=8, ice=9, rope=10, plank=11, eye=12)


def hexc(h):
    h = h.lstrip("#")
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, float)
    if t.ndim == 1:
        t = t[:, None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def _hash(x, y, z):
    h = (x * 374761393 + y * 668265263 + z * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1103515245) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 16777215.0


def noise(p):
    p = np.asarray(p, float) + 1000.0
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    x, y, z = i.T
    fx, fy, fz = f.T
    n = lambda a, b, c: _hash(x + a, y + b, z + c)
    l = lambda a, b, t: a + (b - a) * t
    return l(l(l(n(0, 0, 0), n(1, 0, 0), fx), l(n(0, 1, 0), n(1, 1, 0), fx), fy),
             l(l(n(0, 0, 1), n(1, 0, 1), fx), l(n(0, 1, 1), n(1, 1, 1), fx), fy), fz)


def fbm(p, octaves=4):
    p = np.asarray(p, float)
    s, a, t = 0, .5, 0
    for _ in range(octaves):
        s = s + a * noise(p)
        t += a
        a *= .5
        p = p * 2.03 + 11.3
    return s / t


def ridge(p, octaves=4):
    p = np.asarray(p, float)
    s, a, t = 0, .5, 0
    for _ in range(octaves):
        s = s + a * (1 - np.abs(noise(p) * 2 - 1))
        t += a
        a *= .5
        p = p * 2.07 + 5.1
    return s / t


class Geo:
    def __init__(self, v, f, col=(1, 1, 1), sway=0.0, glow=0.0, mat=None):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.f = [tuple(int(i) for i in q) for q in f]
        n = len(self.v)
        self.c = np.broadcast_to(np.asarray(col, float), (n, 3)).copy()
        self.s = np.broadcast_to(np.asarray(sway, float), (n,)).copy()
        self.g = np.broadcast_to(np.asarray(glow, float), (n,)).copy()
        self.m = np.full(n, -1 if mat is None else SURFACES[mat])  # surface, -1 until the asset decides
        self.w = np.full(n, -1.0)  # wear, measured from the shape; for eyes, the hue of the iris

    def of(self, mat):
        self.m[:] = SURFACES[mat]
        return self

    def copy(self):
        o = Geo(self.v.copy(), self.f)
        o.c, o.s, o.g, o.m, o.w = self.c.copy(), self.s.copy(), self.g.copy(), self.m.copy(), self.w.copy()
        return o

    def move(self, x=0, y=0, z=0):
        self.v = self.v + np.array([x, y, z])
        return self

    def scale(self, x, y=None, z=None):
        self.v = self.v * np.array([x, x if y is None else y, x if z is None else z])
        return self

    def rot(self, axis, a):
        c, s = math.cos(a), math.sin(a)
        m = {"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]],
             "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]
        self.v = self.v @ np.array(m).T
        return self

    def tris(self):
        t = []
        for q in self.f:
            for k in range(1, len(q) - 1):
                t.append((q[0], q[k], q[k + 1]))
        return np.array(t, dtype=np.int64)

    def normals(self):
        t = self.tris()
        a, b, c = (self.v[t[:, k]] for k in range(3))
        fn = np.cross(b - a, c - a)
        n = np.zeros_like(self.v)
        for k in range(3):
            np.add.at(n, t[:, k], fn)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def displace(self, fn):
        self.v = self.v + self.normals() * np.asarray(fn(self.v)).reshape(-1, 1)
        return self

    def paint(self, fn):
        """fn(positions, normals) -> colours"""
        self.c = np.broadcast_to(np.asarray(fn(self.v, self.normals())), self.v.shape).copy()
        return self


def join(*parts):
    flat = []
    for p in parts:
        flat += p if isinstance(p, list) else [p]
    o = Geo(np.concatenate([p.v for p in flat]), [])
    o.c, o.s, o.g, o.m, o.w = (np.concatenate([getattr(p, k) for p in flat]) for k in "csgmw")
    k = 0
    for p in flat:
        o.f += [tuple(i + k for i in q) for q in p.f]
        k += len(p.v)
    return o


def grid(pts, close_u=False, cap0=False, cap1=False, **kw):
    """pts: (rings, segments, 3). Rings run along the first axis; segments wrap around."""
    pts = np.asarray(pts, float)
    R, S, _ = pts.shape
    f = []
    for r in range(R if close_u else R - 1):
        r2 = (r + 1) % R
        for s in range(S):
            s2 = (s + 1) % S
            f.append((r * S + s, r * S + s2, r2 * S + s2, r2 * S + s))
    v = list(pts.reshape(-1, 3))
    if cap0:
        v.append(pts[0].mean(0)); c = len(v) - 1
        f += [(c, (s + 1) % S, s) for s in range(S)]
    if cap1:
        v.append(pts[-1].mean(0)); c = len(v) - 1
        b = (R - 1) * S
        f += [(c, b + s, b + (s + 1) % S) for s in range(S)]
    return Geo(v, f, **kw)


def tube(path, radii, sides=7, cap0=False, cap1=True, flat=1.0, **kw):
    """Sweeps a circle along a path with a stable frame."""
    path = np.asarray(path, float)
    radii = np.broadcast_to(np.asarray(radii, float), (len(path),))
    tan = np.gradient(path, axis=0)
    tan /= np.maximum(np.linalg.norm(tan, axis=1, keepdims=True), 1e-9)
    up = np.array([0, 0, 1.0]) if abs(tan[0][2]) < .9 else np.array([1.0, 0, 0])
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rings = []
    for p, t, r in zip(path, tan, radii):
        x = np.cross(up, t); x /= max(np.linalg.norm(x), 1e-9)
        y = np.cross(t, x); up = y
        rings.append(p + r * (np.outer(np.cos(a), x) + np.outer(np.sin(a) * flat, y)))
    return grid(rings, cap0=cap0, cap1=cap1, **kw)


def ico(sub=3, r=1.0):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    v = [tuple(q.co) for q in bm.verts]
    f = [tuple(q.index for q in p.verts) for p in bm.faces]
    bm.free()
    return Geo(v, f)


def lathe(profile, sides=24, **kw):
    a = -np.linspace(0, 2 * math.pi, sides, endpoint=False)
    return grid([[(r * math.cos(t), y, r * math.sin(t)) for t in a] for r, y in profile], **kw)


def decimate(g, target):
    """Collapses to about `target` triangles; attributes are repainted by the caller afterwards."""
    me = bpy.data.meshes.new("d")
    me.from_pydata([tuple(p) for p in g.v], [], g.f)
    ob = bpy.data.objects.new("d", me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = min(1.0, target / max(1, len(g.tris())))
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out = Geo([tuple(q.co) for q in ev.vertices], [tuple(p.vertices) for p in ev.polygons]); out.m[:] = np.bincount(g.m + 1).argmax() - 1
    bpy.data.objects.remove(ob)
    return out


def bake_ao(g, rays=48, reach=None, ground=None, floor=.25):
    t = g.tris()
    v, n = g.v, g.normals()
    size = np.linalg.norm(v.max(0) - v.min(0))
    reach = reach or size * .35
    faces = [tuple(q) for q in t]
    verts = [Vector(p) for p in v]
    if ground is not None:
        k = len(verts); s = size * 3
        verts += [Vector(p) for p in [(-s, ground, -s), (s, ground, -s), (s, ground, s), (-s, ground, s)]]
        faces += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    bvh = BVHTree.FromPolygons(verts, faces)
    i = np.arange(rays) + .5
    ph = i * 2.399963
    z = np.sqrt(1 - i / rays); r = np.sqrt(i / rays)
    local = np.stack([r * np.cos(ph), r * np.sin(ph), z], 1)
    ao = np.empty(len(v))
    for k in range(len(v)):
        nn = n[k]
        a = np.array([0, 1.0, 0]) if abs(nn[1]) < .9 else np.array([1.0, 0, 0])
        x = np.cross(a, nn); x /= np.linalg.norm(x) + 1e-9
        d = local @ np.stack([x, np.cross(nn, x), nn])
        o = Vector(v[k] + nn * size * .004)
        occ = 0.0
        for q in d:
            hit = bvh.ray_cast(o, Vector(q), reach)
            if hit[0] is not None:
                occ += 1 - .6 * hit[3] / reach
        ao[k] = 1 - occ / rays
    return floor + (1 - floor) * np.clip(ao, 0, 1) ** 1.2


def wear(g):
    """How far each vertex stands proud of its neighbours: 1 on sharp edges, 0 in corners, .5 on the flat."""
    t = g.tris(); e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); e = np.concatenate([e, e[:, ::-1]]); n = g.normals()
    d = g.v[e[:, 0]] - g.v[e[:, 1]]; k = (n[e[:, 0]] * d).sum(1) / np.maximum(np.linalg.norm(d, axis=1), 1e-9)
    s, c = np.zeros(len(g.v)), np.zeros(len(g.v)); np.add.at(s, e[:, 0], k); np.add.at(c, e[:, 0], 1); return np.clip(.5 + s / np.maximum(c, 1) * 1.1, 0, 1)


def split_normals(g, ao, crease):
    """Returns triangle-indexed arrays with hard edges where faces meet at more than `crease` degrees."""
    t = g.tris()
    a, b, c = (g.v[t[:, k]] for k in range(3))
    fn = np.cross(b - a, c - a)
    area = np.linalg.norm(fn, axis=1)
    keep = area > 1e-12
    t, fn, area = t[keep], fn[keep], area[keep]
    unit = fn / area[:, None]
    if crease >= 180:
        return g.v, g.normals(), g.c, ao, g.s, g.g, t, g.m, g.w
    cosc = math.cos(math.radians(crease))
    inc = [[] for _ in range(len(g.v))]
    for k, q in enumerate(t):
        for i in q:
            inc[i].append(k)
    out, key, idx = [], {}, np.empty_like(t)
    for k, q in enumerate(t):
        for j, i in enumerate(q):
            fs = [m for m in inc[i] if unit[m] @ unit[k] >= cosc]
            nn = fn[fs].sum(0); nn = nn / (np.linalg.norm(nn) + 1e-12)
            kk = (i, *np.round(nn, 2))
            if kk not in key:
                key[kk] = len(out); out.append((i, nn))
            idx[k, j] = key[kk]
    src = np.array([o[0] for o in out])
    return g.v[src], np.array([o[1] for o in out]), g.c[src], ao[src], g.s[src], g.g[src], idx, g.m[src], g.w[src]
