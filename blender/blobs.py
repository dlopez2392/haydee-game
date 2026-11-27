"""Models the six blobs (and the stone), bakes ambient occlusion into vertex colours,
and exports public/assets/blobs.glb.

Each colour has its own silhouette and face so that colour is never the only cue:
  1 magenta  - Kit:    round with two pointed ears
  2 cyan     - Drip:   teardrop with a pointed top
  3 lime     - Block:  rounded cube
  4 yellow   - Star:   five soft points
  5 violet   - Ghost:  dome with a scalloped hem
  6 orange   - Gourd:  squat, ribbed, with a stem
Blobs always face the camera in game, so the silhouettes are designed for the front view.

Eyes are drawn by the game (they track the pointer); this script exports where they go as
custom properties: eye_x (half spacing), eye_y, eye_z, eye_size.

Usage: blender -b -P blender/blobs.py [-- --preview]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Vector

from common import (
    ASSETS,
    PALETTE,
    RENDERS,
    bvh_of,
    export_glb,
    hex_linear,
    icosphere,
    join,
    new_object,
    principled,
    render_still,
    reset_scene,
    script_args,
    select_only,
    set_view,
    setup_cycles,
    to_blender,
)

R = 0.43  # nominal blob radius; a lattice cell is 1 unit wide


def bump(d, centre, width):
    """Gaussian falloff of the angle between unit direction d and `centre`."""
    c = Vector(centre).normalized()
    angle = math.acos(max(-1.0, min(1.0, d.dot(c))))
    return math.exp(-((angle / width) ** 2))


# ---- silhouettes: unit direction (game space) -> surface point (game space)


def kit(d):
    r = R * 0.95
    r *= 1 + 0.5 * bump(d, (0.55, 0.78, 0.05), 0.27) + 0.5 * bump(d, (-0.55, 0.78, 0.05), 0.27)
    return Vector((d.x * r, d.y * r * 0.94, d.z * r))


def drip(d):
    r = R * 0.98
    y = d.y
    pinch = 1 - 0.62 * max(0.0, y) ** 1.6  # narrow toward the top
    lift = 1 + 0.42 * max(0.0, y) ** 2  # and pull the top up into a point
    return Vector((d.x * r * pinch, (y * lift - 0.1) * r, d.z * r * pinch))


def block(d):
    n = (abs(d.x) ** 4 + abs(d.y) ** 4 + abs(d.z) ** 4) ** 0.25
    return d * (R * 0.88 / n)


def star(d):
    theta = math.atan2(d.y, d.x)
    planar = 1 - d.z * d.z  # the points live in the front-facing plane
    r = R * 0.86 * (1 + 0.3 * planar * math.cos(5 * (theta - math.pi / 2)))
    return Vector((d.x * r, d.y * r, d.z * R * 0.74))


def ghost(d):
    r = R
    y = d.y
    phi = math.atan2(d.z, d.x)
    if y < 0:
        hem = min(1.0, -y / 0.7)
        r_side = r * (1 + 0.1 * hem + 0.16 * hem * math.cos(6 * phi))
        return Vector((d.x * r_side, max(y, -0.74) * r * 1.02, d.z * r_side))
    return Vector((d.x * r * 0.97, y * r * 1.08, d.z * r * 0.97))


def gourd(d):
    phi = math.atan2(d.z, d.x)
    ribs = 1 - 0.09 * (1 - abs(math.cos(4 * phi))) * (1 - d.y * d.y)
    r = R * ribs
    p = Vector((d.x * r * 1.12, d.y * r * 0.7, d.z * r * 1.05))  # clearly wider than tall
    p.y += R * 0.26 * bump(d, (0.0, 1.0, 0.0), 0.1)  # a short, stubby stem
    return p


# ---- faces: mouth builder and eye placement, in game space on the front surface

SHAPES = {
    1: dict(name="Kit", fn=kit, eye=(0.15, 0.04, 1.0), mouth="cat"),
    2: dict(name="Drip", fn=drip, eye=(0.125, -0.06, 0.9), mouth="o"),
    3: dict(name="Block", fn=block, eye=(0.17, 0.08, 1.0), mouth="flat"),
    4: dict(name="Star", fn=star, eye=(0.12, 0.03, 0.88), mouth="grin"),
    5: dict(name="Ghost", fn=ghost, eye=(0.15, 0.1, 1.08), mouth="oval"),
    6: dict(name="Gourd", fn=gourd, eye=(0.17, 0.02, 0.95), mouth="smile"),
}


def build_body(name, fn, subdivisions=4):
    bm = icosphere(subdivisions)
    for v in bm.verts:
        g = Vector((v.co.x, v.co.z, -v.co.y)).normalized()  # Blender -> game direction
        v.co = to_blender(fn(g))
    return new_object(name, bm)


def front_z(bvh, x, y):
    """Game-space z of the front surface at (x, y), found by casting a ray from in front."""
    hit, _normal, _index, _dist = bvh.ray_cast(to_blender((x, y, 2.0)), to_blender((0, 0, -1)) - to_blender((0, 0, 0)))
    if hit is None:
        raise RuntimeError(f"no surface at ({x}, {y})")
    return -hit.y


def tube(points, radius, name):
    """A capped tube along game-space points: used for line mouths."""
    bm = bmesh.new()
    rings = []
    sides = 6
    for i, p in enumerate(points):
        a = points[max(0, i - 1)]
        b = points[min(len(points) - 1, i + 1)]
        tangent = (Vector(b) - Vector(a)).normalized()
        side = tangent.cross(Vector((0, 0, 1))).normalized()
        out = Vector((0, 0, 1))
        ring = []
        for s in range(sides):
            ang = 2 * math.pi * s / sides
            offset = side * math.cos(ang) * radius + out * math.sin(ang) * radius * 0.4
            ring.append(bm.verts.new(to_blender(Vector(p) + offset)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for s in range(sides):
            bm.faces.new((a[s], a[(s + 1) % sides], b[(s + 1) % sides], b[s]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object(name, bm)


def disc(centre, rx, ry, name, depth=0.009):
    """A flattened ellipsoid lying on the front surface: used for open mouths."""
    bm = icosphere(2)
    for v in bm.verts:
        g = Vector((v.co.x * rx, v.co.z * ry, -v.co.y * depth))
        v.co = to_blender(Vector(centre) + g)
    return new_object(name, bm)


def build_mouth(kind, bvh):
    def on_surface(x, y, lift=0.004):
        return (x, y, front_z(bvh, x, y) + lift)

    if kind == "cat":  # a small "w"
        xs = [-0.075, -0.04, 0.0, 0.04, 0.075]
        ys = [-0.115, -0.15, -0.12, -0.15, -0.115]
        return tube([on_surface(x, y) for x, y in zip(xs, ys)], 0.016, "mouth")
    if kind == "o":
        return disc(on_surface(0.0, -0.21, 0.0), 0.04, 0.045, "mouth")
    if kind == "flat":
        return tube([on_surface(x, -0.13) for x in (-0.09, -0.03, 0.03, 0.09)], 0.017, "mouth")
    if kind == "grin":  # an open, happy half-moon
        return disc(on_surface(0.0, -0.1, 0.0), 0.075, 0.05, "mouth")
    if kind == "oval":
        return disc(on_surface(0.0, -0.12, 0.0), 0.045, 0.07, "mouth")
    if kind == "smile":
        pts = []
        for i in range(7):
            t = -1 + 2 * i / 6
            pts.append(on_surface(0.11 * t, -0.17 + 0.05 * t * t))
        return tube(pts, 0.017, "mouth")
    raise ValueError(kind)


def mark(obj, value):
    """Tag every vertex with a float attribute so mouth vertices can be found after joining."""
    attr = obj.data.attributes.new("is_mouth", "FLOAT", "POINT")
    for item in attr.data:
        item.value = value


def bake_ao(obj):
    """Bake ambient occlusion into a per-corner colour attribute, then darken the mouth."""
    mesh = obj.data
    colour = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    mesh.color_attributes.active_color = colour
    mesh.color_attributes.render_color_index = mesh.color_attributes.find("Col")
    if not mesh.materials:
        mesh.materials.append(principled("bake", Base_Color=(0.8, 0.8, 0.8, 1)))
    select_only(obj)
    scene = bpy.context.scene
    scene.cycles.samples = 96
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    is_mouth = mesh.attributes["is_mouth"].data
    colours = mesh.color_attributes["Col"].data
    for loop in mesh.loops:
        if is_mouth[loop.vertex_index].value > 0.5:
            colours[loop.index].color = (0.035, 0.02, 0.05, 1.0)
        else:
            # Keep AO gentle: it should shade creases, not dull the saturated colour.
            c = colours[loop.index].color
            v = 0.55 + 0.45 * c[0]
            colours[loop.index].color = (v, v, v, 1.0)
    mesh.attributes.remove(mesh.attributes["is_mouth"])
    mesh.materials.clear()


def build_blob(index):
    spec = SHAPES[index]
    body = build_body(f"Blob{index}", spec["fn"])
    bvh = bvh_of(body)
    mouth = build_mouth(spec["mouth"], bvh)
    half, eye_y, eye_size = spec["eye"]
    eye_z = front_z(bvh, half, eye_y)
    mark(body, 0.0)
    mark(mouth, 1.0)
    obj = join([body, mouth], f"Blob{index}")
    bake_ao(obj)
    obj["shape"] = spec["name"]
    obj["eye_x"] = half
    obj["eye_y"] = eye_y
    obj["eye_z"] = round(eye_z, 4)
    obj["eye_size"] = eye_size
    obj.hide_render = True  # keep it out of the next blob's occlusion bake
    return obj


def build_stone():
    """An inert, faceted rock: flat shaded so it reads as hard next to the soft blobs."""
    import random

    rng = random.Random(7)
    bm = icosphere(1)
    for v in bm.verts:
        v.co *= R * (0.82 + 0.3 * rng.random())
        v.co.z *= 0.9
    obj = new_object("Stone", bm, smooth=False)
    mark(obj, 0.0)
    bake_ao(obj)
    obj["shape"] = "Stone"
    return obj


def preview(blobs):
    """Render a contact sheet of the blobs for checking silhouettes and faces."""
    scene = bpy.context.scene
    for i, obj in enumerate(blobs):
        obj.hide_render = False
        obj.location = ((i % 4 - 1.5) * 1.15, 0, (0.6 if i < 4 else -0.6))
        colour = hex_linear(PALETTE[i + 1]) if i < 6 else (0.3, 0.3, 0.33, 1)
        mat = bpy.data.materials.new(f"prev{i}")
        mat.use_nodes = True
        bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Col"
        mix = mat.node_tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["A"].default_value = colour
        mat.node_tree.links.new(attr.outputs["Color"], mix.inputs["B"])
        mat.node_tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.25
        bsdf.inputs["Coat Weight"].default_value = 1.0
        obj.data.materials.append(mat)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = (0, -10, 0)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    cam.data.lens = 60
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.05, 0.055, 0.08, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    scene.world = world
    setup_cycles(scene, 48, 1280, 640)
    set_view(scene, "Standard")
    render_still(scene, os.path.join(RENDERS, "preview_blobs.png"))


def main():
    reset_scene()
    blobs = [build_blob(i) for i in range(1, 7)]
    blobs.append(build_stone())
    for obj in blobs:
        obj.hide_render = False
    export_glb(os.path.join(ASSETS, "blobs.glb"), blobs)
    if "--preview" in script_args():
        preview(blobs)


if __name__ == "__main__":
    main()
