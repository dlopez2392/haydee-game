"""Renders the marketing images from the same models the game uses:

    art/icon-1024.png      app icon (also scaled to public/icons/ for the PWA)
    art/keyart.png         1920x1080 key art over the Mirror Sea world
    art/turntable.mp4      a 5 second turntable of the cube

The Mirror Sea panorama must exist first (blender/renders/stairs.exr, written by worlds.py);
without it the scene falls back to a plain dark sky.

Usage:
    blender -b -P blender/promo.py -- icon keyart turntable
    blender -b -P blender/promo.py -- icon --draft        quick low-sample check
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
from mathutils import Matrix, Vector

from blobs import build_blob
from common import PALETTE, RENDERS, ROOT, emission, hex_linear, icosphere, new_object, render_still, reset_scene, script_args, set_view, setup_cycles
from core import crystal

ART = os.path.join(ROOT, "art")
ICONS = os.path.join(ROOT, "public", "icons")

# A 3x3x3 arrangement (x + 3y + 9z, game axes) with a few gaps so the Core shows through.
LAYOUT = [
    1, 2, 3,  4, 1, 2,  3, 4, 1,
    2, 3, 4,  1, 0, 2,  4, 1, 3,
    3, 4, 1,  2, 0, 4,  1, 0, 0,
]


def blob_material(index):
    """Glossy, slightly translucent candy with a glow, matching the in-game look."""
    colour = hex_linear(PALETTE[index])
    mat = bpy.data.materials.new(f"blob{index}")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    ao = nodes.new("ShaderNodeVertexColor")
    ao.layer_name = "Col"
    tint = nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 1.0
    tint.inputs["A"].default_value = colour
    links.new(ao.outputs["Color"], tint.inputs["B"])
    links.new(tint.outputs["Result"], bsdf.inputs["Base Color"])
    links.new(tint.outputs["Result"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.12
    bsdf.inputs["Roughness"].default_value = 0.18
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = 0.08
    bsdf.inputs["Transmission Weight"].default_value = 0.08
    bsdf.inputs["IOR"].default_value = 1.4
    return mat


def build_cast():
    """One mesh per colour, with eyes attached, ready to be instanced around the cube."""
    white = bpy.data.materials.new("eye_white")
    white.use_nodes = True
    next(n for n in white.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Roughness"].default_value = 0.2
    pupil = bpy.data.materials.new("eye_pupil")
    pupil.use_nodes = True
    next(n for n in pupil.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.004, 0.005, 0.01, 1)
    cast = {}
    for index in sorted(set(LAYOUT) - {0}):
        body = build_blob(index)
        body.hide_render = False
        body.data.materials.append(blob_material(index))
        parts = [body]
        for side in (-1, 1):
            # Game (x, y, z) sits at Blender (x, -z, y); the face looks toward -Y.
            size = body["eye_size"]
            centre = Vector((side * body["eye_x"], -(body["eye_z"] - 0.05), body["eye_y"]))
            eye = new_object("eye", icosphere(3, 0.105 * size))
            eye.location = centre
            eye.data.materials.append(white)
            dot = new_object("pupil", icosphere(2, 0.062 * size))
            dot.location = centre + Vector((0.015 * side * -1, -0.068 * size, 0.01))
            dot.data.materials.append(pupil)
            parts += [eye, dot]
        for part in parts[1:]:
            part.parent = body
        body.hide_render = True  # the originals are templates; instances are rendered
        for part in parts[1:]:
            part.hide_render = True
        cast[index] = parts
    return cast


def place_cube(cast, yaw_deg, pitch_deg=25.0):
    """Instance the blobs on the lattice. The cube turns; every blob keeps facing the camera."""
    turn = Matrix.Rotation(math.radians(pitch_deg), 4, "X") @ Matrix.Rotation(math.radians(yaw_deg), 4, "Z")
    placed = []
    for cell, index in enumerate(LAYOUT):
        if index == 0 or cell == 13:
            continue
        gx, gy, gz = cell % 3 - 1, (cell // 3) % 3 - 1, cell // 9 - 1
        home = Vector((gx, -gz, gy))  # game -> Blender
        root = bpy.data.objects.new("blob", None)
        bpy.context.scene.collection.objects.link(root)
        root.location = turn @ home
        for part in cast[index]:
            copy = part.copy()  # shares the mesh
            copy.hide_render = False
            copy.parent = root
            if part is not cast[index][0]:
                copy.matrix_parent_inverse = Matrix.Identity(4)
            bpy.context.scene.collection.objects.link(copy)
        placed.append((root, home))
    return placed


def add_core():
    obj = new_object("Core", crystal(), smooth=False)
    obj.data.materials.append(emission("core", (1.0, 0.8, 0.45, 1), 4.0))
    obj.scale = (1.15, 1.15, 1.15)
    glow = bpy.data.lights.new("core_glow", "POINT")
    glow.energy = 120
    glow.color = (1.0, 0.85, 0.6)
    glow.shadow_soft_size = 0.3
    light = bpy.data.objects.new("core_glow", glow)
    bpy.context.scene.collection.objects.link(light)
    return obj


def lighting(scene, world_strength=1.0, backdrop=True):
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    background = nodes["Background"]
    exr = os.path.join(RENDERS, "stairs.exr")
    if backdrop and os.path.exists(exr):
        env = nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(exr)
        mapping = nodes.new("ShaderNodeMapping")
        mapping.inputs["Rotation"].default_value = (0, 0, math.radians(200))
        coord = nodes.new("ShaderNodeTexCoord")
        links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
        links.new(mapping.outputs["Vector"], env.inputs["Vector"])
        links.new(env.outputs["Color"], background.inputs["Color"])
        background.inputs["Strength"].default_value = world_strength
    else:
        background.inputs["Color"].default_value = (0.012, 0.014, 0.03, 1)
        background.inputs["Strength"].default_value = 1.0
    scene.world = world
    for name, energy, size, location in (
        ("key", 330, 5, (4.5, -6, 6)),
        ("rim", 260, 4, (-6, 4, 3)),
        ("fill", 50, 6, (-4, -6, -2)),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.size = size
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        obj.rotation_euler = (Vector((0, 0, 0)) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(obj)


def camera(scene, distance, lens, offset=(0.0, 0.0)):
    data = bpy.data.cameras.new("cam")
    data.lens = lens
    data.shift_x, data.shift_y = offset
    obj = bpy.data.objects.new("cam", data)
    obj.location = (0, -distance, 0)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(obj)
    scene.camera = obj
    return obj


def scene_with_cube(yaw=-35.0, backdrop=True, world_strength=1.0):
    scene = reset_scene()
    cast = build_cast()
    placed = place_cube(cast, yaw)
    add_core()
    lighting(scene, world_strength, backdrop)
    scene.cycles.max_bounces = 6
    scene.cycles.sample_clamp_indirect = 6.0
    set_view(scene, "Standard")
    return scene, placed


def make_icon(draft):
    scene, _ = scene_with_cube(backdrop=False)
    camera(scene, 15, 128)
    setup_cycles(scene, 16 if draft else 96, 1024, 1024)
    path = os.path.join(ART, "icon-1024.png")
    render_still(scene, path)
    os.makedirs(ICONS, exist_ok=True)
    for size in (512, 192, 180):
        image = bpy.data.images.load(path)
        image.scale(size, size)
        scene.render.image_settings.file_format = "PNG"
        image.save_render(os.path.join(ICONS, f"icon-{size}.png"), scene=scene)
        bpy.data.images.remove(image)


def make_keyart(draft):
    scene, _ = scene_with_cube(world_strength=1.6)
    camera(scene, 17, 60, offset=(-0.16, 0.0))  # cube to the right, space for a title on the left
    setup_cycles(scene, 16 if draft else 128, 1920, 1080)
    render_still(scene, os.path.join(ART, "keyart.png"))


def make_turntable(draft):
    scene, placed = scene_with_cube(world_strength=1.6)
    camera(scene, 15, 85)
    fps, seconds = 24, 5
    frames = fps * seconds
    scene.render.fps = fps
    scene.frame_start, scene.frame_end = 1, frames
    pitch = Matrix.Rotation(math.radians(25), 4, "X")
    for frame in range(1, frames + 1):
        yaw = -35 + 360 * (frame - 1) / frames
        turn = pitch @ Matrix.Rotation(math.radians(yaw), 4, "Z")
        for root, home in placed:
            root.location = turn @ home
            root.keyframe_insert("location", frame=frame)
    setup_cycles(scene, 8 if draft else 40, 360 if draft else 720, 360 if draft else 720)
    settings = scene.render.image_settings
    settings.media_type = "VIDEO"
    settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.ffmpeg.constant_rate_factor = "HIGH"
    scene.render.ffmpeg.audio_codec = "NONE"
    if draft:
        scene.frame_end = 6
    scene.render.filepath = os.path.join(ART, "turntable-draft.mp4" if draft else "turntable.mp4")
    bpy.ops.render.render(animation=True)
    print("rendered", scene.render.filepath)


def main():
    args = script_args()
    draft = "--draft" in args
    os.makedirs(ART, exist_ok=True)
    targets = [a for a in args if a in ("icon", "keyart", "turntable")] or ["icon", "keyart", "turntable"]
    if "icon" in targets:
        make_icon(draft)
    if "keyart" in targets:
        make_keyart(draft)
    if "turntable" in targets:
        make_turntable(draft)


if __name__ == "__main__":
    main()
