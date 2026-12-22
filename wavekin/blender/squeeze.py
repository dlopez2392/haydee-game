"""Packs the models small: neighbouring vertices differ by little, so store the differences, byte plane by byte plane, and zip that.

    python3 blender/squeeze.py file.json   # rewrites an old, unsqueezed pack
"""
import base64, gzip, json, sys
import numpy as np

KEYS = (("nor", 3), ("col", 4), ("ext2", 4))


def _delta(a): return np.diff(a, axis=0, prepend=a[:1] * 0)


def save(path, meta, raw):
    """meta: name -> n, i, lo, ext, hi and byte offsets into raw. Offsets are not written: both sides walk in the same order."""
    out, small = [], {}
    for name, m in meta.items():
        q = _delta(np.frombuffer(raw, "<u2", m["n"] * 4, m["pos"]).reshape(-1, 4)[:, :3]).astype("<u2"); out += [(q & 255).astype("u1").T.tobytes(), (q >> 8).astype("u1").T.tobytes()]
        for k, c in KEYS: out.append(_delta(np.frombuffer(raw, "u1", m["n"] * 4, m[k]).reshape(-1, 4)[:, :c]).astype("u1").T.tobytes())
        z = _delta(np.frombuffer(raw, "<u2", m["i"], m["idx"]).astype(int)); z = (z * 2) ^ (z >> 31); z = z.astype("<u4"); assert z.max() < 1 << 24, name
        out += [((z >> s) & 255).astype("u1").tobytes() for s in (0, 8, 16)]; small[name] = {k: m[k] for k in ("n", "i", "lo", "ext", "hi")}
    data = base64.b64encode(gzip.compress(b"".join(out), 9, mtime=0)).decode(); json.dump({"meshes": small, "zip": data}, open(path, "w"), separators=(",", ":")); return len(data)


def load(path):
    d = json.load(open(path))
    if "data" in d: return d["meshes"], base64.b64decode(d["data"])
    b, o, blob = np.frombuffer(gzip.decompress(base64.b64decode(d["zip"])), "u1"), 0, bytearray()
    def take(n, c):
        nonlocal o
        a = b[o:o + n * c].reshape(c, n).T; o += n * c; return a
    def put(a): p = len(blob); blob.extend(a.tobytes()); return p
    for m in d["meshes"].values():
        n = m["n"]; q = (take(n, 3).astype(int) + take(n, 3).astype(int) * 256).cumsum(0).astype("<u2"); m["pos"] = put(np.concatenate([q, np.zeros((n, 1), "<u2")], 1))
        for k, c in KEYS: a = take(n, c).astype(int).cumsum(0).astype("u1"); m[k] = put(np.concatenate([a, np.zeros((n, 4 - c), "u1")], 1))
        z = sum(take(m["i"], 1)[:, 0].astype(int) << s for s in (0, 8, 16)); m["idx"] = put(((z >> 1) ^ -(z & 1)).cumsum().astype("<u2"))
        while len(blob) % 4: blob.append(0)
    return d["meshes"], bytes(blob)


if __name__ == "__main__":
    m, raw = load(sys.argv[1]); size = save(sys.argv[1], m, raw); m2, raw2 = load(sys.argv[1])
    for k in m:
        for f, t, c in (("pos", "<u2", m[k]["n"] * 4), ("nor", "u1", m[k]["n"] * 4), ("col", "u1", m[k]["n"] * 4), ("ext2", "u1", m[k]["n"] * 4), ("idx", "<u2", m[k]["i"])): assert (np.frombuffer(raw, t, c, m[k][f]) == np.frombuffer(raw2, t, c, m2[k][f])).all(), (k, f)
    print(f"{len(raw) / 1024:.0f} kB -> {size / 1024:.0f} kB, read back identical")
