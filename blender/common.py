"""Shared helpers for the MELTCUBE art pipeline.

Written for Blender 5.2 (bpy 5.2.5). Run every script headless, for example:
    blender -b -P blender/blobs.py

Game space is right-handed with +X right, +Y up, +Z toward the viewer (glTF convention).
Blender is Z-up, and the glTF exporter maps Blender (x, y, z) to glTF (x, z, -y), so
game (x, y, z) is built at Blender (x, -z, y). `to_blender` does that conversion.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "public", "assets")
RENDERS = os.path.join(ROOT, "blender", "renders")

# The six blob hues, as sRGB hex. Keep in sync with src/game/palette.ts.
PALETTE = {
    1: "#fc2cc5",  # hot magenta
    2: "#0ffaf4",  # electric cyan
    3: "#20d95e",  # acid green
    4: "#fff019",  # sun yellow
    5: "#570af5",  # ultraviolet
    6: "#f35905",  # tangerine
}


def script_args():
    """Arguments after `--` on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    return scene


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_linear(hex_colour, alpha=1.0):
    """'#rrggbb' sRGB -> linear RGBA tuple, as Blender shader inputs expect."""
    h = hex_colour.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def to_blender(v):
    """Game-space (x, y, z) -> Blender-space vector."""
    return Vector((v[0], -v[2], v[1]))


def new_object(name, bm, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def icosphere(subdivisions, radius=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    return bm


def bvh_of(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(obj, depsgraph)


def select_only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    return obj


def principled(name, **inputs):
    """A Principled BSDF material. Keyword names are input names with spaces as underscores."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for key, value in inputs.items():
        bsdf.inputs[key.replace("_", " ")].default_value = value
    return mat


def emission(name, colour, strength):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    em = nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = colour
    em.inputs["Strength"].default_value = strength
    mat.node_tree.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def setup_cycles(scene, samples, width, height, denoise=True):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = denoise
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = "AUTO"


def set_view(scene, transform, look=None, exposure=0.0):
    """Pick a view transform by name, tolerating builds that lack it."""
    try:
        scene.view_settings.view_transform = transform
    except TypeError:
        print(f"view transform {transform!r} unavailable; keeping {scene.view_settings.view_transform!r}")
    if look:
        try:
            scene.view_settings.look = look
        except TypeError:
            print(f"look {look!r} unavailable")
    scene.view_settings.exposure = exposure


def render_still(scene, path, file_format="PNG", colour_mode="RGB", depth="8", quality=90):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    settings = scene.render.image_settings
    settings.media_type = "IMAGE"
    settings.file_format = file_format
    settings.color_mode = colour_mode
    if file_format in ("PNG", "OPEN_EXR"):
        settings.color_depth = depth
    if file_format == "JPEG":
        settings.quality = quality
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("rendered", path)


def export_glb(path, objects):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_tangents=False,
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_all_vertex_colors=False,
        export_extras=True,
    )
    print("exported", path, f"{os.path.getsize(path) / 1024:.0f} kB")
