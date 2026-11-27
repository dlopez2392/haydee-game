"""Models the Core: a faceted crystal, plus the same crystal pre-fractured into shards for the
cracking finale. Exports public/assets/core.glb with one "Core" mesh and "Shard_N" meshes whose
origins sit at their own centroids, so the game can throw and spin them.

Usage: blender -b -P blender/core.py
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Vector

from common import ASSETS, export_glb, new_object, reset_scene

RADIUS = 0.4


def crystal():
    """A double-terminated crystal: a hexagonal girdle with a point above and below."""
    rng = random.Random(11)
    bm = bmesh.new()
    pts = []
    for ring_z, ring_r, twist in ((0.42, 0.62, 0.0), (0.0, 0.8, 0.5), (-0.42, 0.62, 0.0)):
        for i in range(6):
            a = (i + twist) / 6 * 2 * math.pi
            r = ring_r * (0.9 + 0.2 * rng.random())
            pts.append(Vector((math.cos(a) * r, math.sin(a) * r, ring_z + 0.08 * (rng.random() - 0.5))))
    pts.append(Vector((0.05, 0.0, 1.0)))
    pts.append(Vector((-0.04, 0.03, -1.0)))
    for p in pts:
        bm.verts.new(p * RADIUS)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def split(bm, co, no):
    """Cut a closed mesh by a plane and return the two capped halves."""
    halves = []
    for clear_inner, clear_outer in ((True, False), (False, True)):
        half = bm.copy()
        geom = half.verts[:] + half.edges[:] + half.faces[:]
        bmesh.ops.bisect_plane(half, geom=geom, plane_co=co, plane_no=no, clear_inner=clear_inner, clear_outer=clear_outer)
        bmesh.ops.holes_fill(half, edges=half.edges[:])
        bmesh.ops.recalc_face_normals(half, faces=half.faces[:])
        if len(half.faces) >= 4:
            halves.append(half)
        else:
            half.free()
    return halves


def fracture(bm, cuts=4):
    rng = random.Random(23)
    pieces = [bm.copy()]
    for _ in range(cuts):
        no = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized()
        co = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * RADIUS * 0.25
        next_pieces = []
        for piece in pieces:
            next_pieces.extend(split(piece, co, no))
            piece.free()
        pieces = next_pieces
    return pieces


def main():
    reset_scene()
    whole = crystal()
    shards = fracture(whole)
    objects = [new_object("Core", whole, smooth=False)]
    for i, piece in enumerate(shards):
        centroid = sum((v.co for v in piece.verts), Vector()) / len(piece.verts)
        for v in piece.verts:
            v.co -= centroid
        shard = new_object(f"Shard_{i:02d}", piece, smooth=False)
        shard.location = centroid
        objects.append(shard)
    print(f"{len(shards)} shards")
    export_glb(os.path.join(ASSETS, "core.glb"), objects)


if __name__ == "__main__":
    main()
