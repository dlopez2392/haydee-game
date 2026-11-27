"""Builds the four backdrop worlds and renders each in Cycles to an equirectangular panorama.

For each world it writes two files under public/assets/worlds/:
    <name>.jpg   the visible skybox (display-referred, 8-bit)
    <name>.hdr   a small Radiance HDR for image-based lighting (scene-linear)

Contrast rule: backdrops stay dark and desaturated so the blobs own the bright, saturated band.
The panorama camera sits at the origin; the main feature of every world lies toward +Y, which is
the centre of the image.

Usage:
    blender -b -P blender/worlds.py                       all four at full size
    blender -b -P blender/worlds.py -- stairs --width 1024 --samples 16
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from common import ASSETS, RENDERS, emission, icosphere, new_object, principled, reset_scene, script_args, set_view, setup_cycles

OUT = os.path.join(ASSETS, "worlds")


# ------------------------------------------------------------------ helpers


def fogged(mat, fog_colour, start, end):
    """Blend a material toward a flat fog colour with distance from the camera (the origin)."""
    tree = mat.node_tree
    nodes, links = tree.nodes, tree.links
    out = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
    surface = out.inputs["Surface"].links[0].from_socket
    geo = nodes.new("ShaderNodeNewGeometry")
    length = nodes.new("ShaderNodeVectorMath")
    length.operation = "LENGTH"
    links.new(geo.outputs["Position"], length.inputs[0])
    ramp = nodes.new("ShaderNodeMapRange")
    ramp.interpolation_type = "SMOOTHSTEP"
    ramp.inputs["From Min"].default_value = start
    ramp.inputs["From Max"].default_value = end
    links.new(length.outputs["Value"], ramp.inputs["Value"])
    fog = nodes.new("ShaderNodeEmission")
    fog.inputs["Color"].default_value = (*fog_colour, 1)
    mix = nodes.new("ShaderNodeMixShader")
    links.new(ramp.outputs["Result"], mix.inputs["Fac"])
    links.new(surface, mix.inputs[1])
    links.new(fog.outputs["Emission"], mix.inputs[2])
    links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def gradient_world(scene, horizon, zenith, nadir=None, power=0.5, stars=0.0):
    """A sky that blends from a horizon colour to a zenith colour, with optional stars."""
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    background = nodes["Background"]
    coord = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(coord.outputs["Generated"], sep.inputs[0])
    up = nodes.new("ShaderNodeMath")
    up.operation = "ABSOLUTE"
    links.new(sep.outputs["Z"], up.inputs[0])
    curve = nodes.new("ShaderNodeMath")
    curve.operation = "POWER"
    curve.inputs[1].default_value = power
    links.new(up.outputs[0], curve.inputs[0])
    sky = nodes.new("ShaderNodeMix")
    sky.data_type = "RGBA"
    sky.inputs["A"].default_value = (*horizon, 1)
    sky.inputs["B"].default_value = (*zenith, 1)
    links.new(curve.outputs[0], sky.inputs["Factor"])
    colour = sky.outputs["Result"]
    if nadir is not None:
        below = nodes.new("ShaderNodeMath")
        below.operation = "LESS_THAN"
        below.inputs[1].default_value = 0.0
        links.new(sep.outputs["Z"], below.inputs[0])
        ground = nodes.new("ShaderNodeMix")
        ground.data_type = "RGBA"
        ground.inputs["B"].default_value = (*nadir, 1)
        links.new(below.outputs[0], ground.inputs["Factor"])
        links.new(colour, ground.inputs["A"])
        colour = ground.outputs["Result"]
    if stars > 0:
        tex = nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = 260.0
        tex.inputs["Detail"].default_value = 0.0
        links.new(coord.outputs["Generated"], tex.inputs["Vector"])
        dots = nodes.new("ShaderNodeMapRange")
        dots.inputs["From Min"].default_value = 0.8
        dots.inputs["From Max"].default_value = 0.84
        dots.inputs["To Max"].default_value = stars
        links.new(tex.outputs["Fac"], dots.inputs["Value"])
        add = nodes.new("ShaderNodeMix")
        add.data_type = "RGBA"
        add.blend_type = "ADD"
        add.inputs["Factor"].default_value = 1.0
        links.new(colour, add.inputs["A"])
        links.new(dots.outputs["Result"], add.inputs["B"])
        colour = add.outputs["Result"]
    links.new(colour, background.inputs["Color"])
    background.inputs["Strength"].default_value = 1.0
    scene.world = world


def box(name, size, location, rotation_z=0.0, material=None, tilt=(0.0, 0.0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    obj = new_object(name, bm, smooth=False)
    obj.location = location
    obj.rotation_euler = (tilt[0], tilt[1], rotation_z)
    if material:
        obj.data.materials.append(material)
    return obj


def plane(name, size, z, material, segments=1):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=segments, y_segments=segments, size=size / 2)
    obj = new_object(name, bm, smooth=True)
    obj.location = (0, 0, z)
    obj.data.materials.append(material)
    return obj


def ball(name, radius, location, material, subdivisions=3):
    obj = new_object(name, icosphere(subdivisions, radius))
    obj.location = location
    obj.data.materials.append(material)
    return obj


def sun(scene, strength, colour, elevation_deg, azimuth_deg, angle_deg=4.0):
    light = bpy.data.lights.new("sun", "SUN")
    light.energy = strength
    light.color = colour
    light.angle = math.radians(angle_deg)
    obj = bpy.data.objects.new("sun", light)
    # A sun shines along its local -Z. Point it from the given sky position toward the origin.
    obj.rotation_euler = (math.radians(90 - elevation_deg), 0, math.radians(azimuth_deg))
    scene.collection.objects.link(obj)
    return obj


def point(scene, strength, colour, location, radius=1.0):
    light = bpy.data.lights.new("glow", "POINT")
    light.energy = strength
    light.color = colour
    light.shadow_soft_size = radius
    obj = bpy.data.objects.new("glow", light)
    obj.location = location
    scene.collection.objects.link(obj)
    return obj


def bump_from_noise(mat, scale, strength, distortion=0.0):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    tex = nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    tex.inputs["Detail"].default_value = 3.0
    tex.inputs["Distortion"].default_value = distortion
    geo = nodes.new("ShaderNodeNewGeometry")
    links.new(geo.outputs["Position"], tex.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    links.new(tex.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


# ------------------------------------------------------------------- worlds


def world_stairs(scene):
    """Staircases floating over a mirror sea."""
    rng = random.Random(3)
    fog = (0.035, 0.05, 0.075)
    gradient_world(scene, horizon=(0.07, 0.1, 0.14), zenith=(0.004, 0.006, 0.014), power=0.45, stars=0.22)
    sea = principled("sea", Base_Color=(0.01, 0.014, 0.022, 1), Metallic=1.0, Roughness=0.05)
    bump_from_noise(sea, 0.35, 0.03)
    plane("sea", 1200, -9, fogged(sea, fog, 60, 420))
    stone = fogged(principled("stone", Base_Color=(0.38, 0.4, 0.46, 1), Roughness=0.75), fog, 25, 200)
    lamp = emission("lamp", (1.0, 0.72, 0.45, 1), 14.0)

    def flight(azimuth, distance, base_z, steps, width, curve, heading):
        """One staircase: steps climb along a gently curving line."""
        a = math.radians(azimuth)
        pos = Vector((math.sin(a) * distance, math.cos(a) * distance, base_z))
        direction = math.radians(heading)
        for i in range(steps):
            box("step", (width, 1.7, 0.95), pos, rotation_z=-direction, material=stone)
            pos = pos + Vector((math.sin(direction) * 1.5, math.cos(direction) * 1.5, 0.7))
            direction += math.radians(curve)
        # A landing with a lantern at the top.
        box("landing", (width * 1.3, width * 1.3, 0.5), pos + Vector((0, 0, -0.1)), rotation_z=-direction, material=stone)
        ball("lantern", 0.42, pos + Vector((0, 0, 1.2)), lamp, 2)

    # Hero flights toward +Y (image centre), then a ring of others at every bearing.
    flight(-22, 20, -8, 24, 6.0, 2.5, 55)
    flight(24, 30, -5, 30, 7.0, -2.2, -65)
    flight(0, 60, 2, 44, 10.0, 1.4, 95)
    for k in range(24):
        azimuth = 40 + k * 12.5 + rng.uniform(-5, 5)
        flight(azimuth, rng.uniform(22, 85), rng.uniform(-9, 9), rng.randint(18, 36), rng.uniform(5, 9), rng.uniform(-3, 3), rng.uniform(0, 360))
    sun(scene, 1.6, (0.72, 0.82, 1.0), 24, 140, angle_deg=6)


def world_desert(scene):
    """A melting checkerboard desert under two moons."""
    fog = (0.05, 0.043, 0.05)
    gradient_world(scene, horizon=(0.075, 0.06, 0.07), zenith=(0.003, 0.003, 0.008), nadir=(0.02, 0.018, 0.02), power=0.4, stars=0.3)

    # Dunes: a displaced grid.
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=220, y_segments=220, size=320)
    for v in bm.verts:
        p = Vector((v.co.x, v.co.y, 0))
        dune = 5.5 * noise.noise(p * 0.012) + 1.6 * noise.noise(p * 0.045 + Vector((7, 3, 0)))
        v.co.z = dune - 7.5
    ground = new_object("dunes", bm, smooth=True)

    # Checker whose coordinates are pushed around by noise, so the squares sag and run.
    mat = principled("checker", Roughness=0.62)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    geo = nodes.new("ShaderNodeNewGeometry")
    warp = nodes.new("ShaderNodeTexNoise")
    warp.inputs["Scale"].default_value = 0.035
    warp.inputs["Detail"].default_value = 2.0
    links.new(geo.outputs["Position"], warp.inputs["Vector"])
    centre = nodes.new("ShaderNodeVectorMath")
    centre.operation = "SUBTRACT"
    centre.inputs[1].default_value = (0.5, 0.5, 0.5)
    links.new(warp.outputs["Color"], centre.inputs[0])
    amount = nodes.new("ShaderNodeVectorMath")
    amount.operation = "SCALE"
    amount.inputs["Scale"].default_value = 26.0
    links.new(centre.outputs["Vector"], amount.inputs[0])
    moved = nodes.new("ShaderNodeVectorMath")
    moved.operation = "ADD"
    links.new(geo.outputs["Position"], moved.inputs[0])
    links.new(amount.outputs["Vector"], moved.inputs[1])
    flat = nodes.new("ShaderNodeVectorMath")  # ignore height so squares do not shear on slopes
    flat.operation = "MULTIPLY"
    flat.inputs[1].default_value = (1, 1, 0)
    links.new(moved.outputs["Vector"], flat.inputs[0])
    checker = nodes.new("ShaderNodeTexChecker")
    checker.inputs["Scale"].default_value = 0.11
    checker.inputs["Color1"].default_value = (0.46, 0.42, 0.37, 1)
    checker.inputs["Color2"].default_value = (0.03, 0.03, 0.035, 1)
    links.new(flat.outputs["Vector"], checker.inputs["Vector"])
    links.new(checker.outputs["Color"], bsdf.inputs["Base Color"])
    ground.data.materials.append(fogged(mat, fog, 40, 300))

    # Two moons toward +Y.
    big = emission("moon_a", (0.78, 0.8, 0.9, 1), 2.6)
    small = emission("moon_b", (0.9, 0.58, 0.5, 1), 2.2)
    ball("moon_a", 34, (-70, 300, 120), big, 4)
    ball("moon_b", 11, (95, 280, 175), small, 4)
    sun(scene, 1.3, (0.8, 0.84, 1.0), 22, 193, angle_deg=5)  # light arriving from the big moon
    sun(scene, 0.35, (1.0, 0.6, 0.5), 32, 161, angle_deg=5)

    # A few half-sunk slabs, like pieces left on the board.
    slab = fogged(principled("slab", Base_Color=(0.3, 0.28, 0.27, 1), Roughness=0.8), fog, 40, 300)
    rng = random.Random(9)
    for k in range(14):
        a = rng.uniform(0, 2 * math.pi)
        d = rng.uniform(30, 150)
        h = rng.uniform(6, 22)
        box("slab", (rng.uniform(3, 6), rng.uniform(3, 6), h), (math.sin(a) * d, math.cos(a) * d, h * 0.25 - 7),
            rotation_z=rng.uniform(0, 3), material=slab, tilt=(rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25)))


def world_clouds(scene):
    """An upside-down ocean: water overhead, a floor of clouds below."""
    rng = random.Random(5)
    fog = (0.07, 0.078, 0.095)
    gradient_world(scene, horizon=(0.1, 0.105, 0.12), zenith=(0.02, 0.03, 0.045), nadir=(0.012, 0.014, 0.018), power=0.6)

    water = principled("water", Base_Color=(0.012, 0.03, 0.04, 1), Metallic=0.0, Roughness=0.07, IOR=1.33)
    bump_from_noise(water, 0.16, 0.5, distortion=1.2)
    ocean = plane("ocean", 1400, 16, fogged(water, fog, 50, 380))
    ocean.visible_shadow = False  # the sun must reach the clouds through the water overhead

    cloud = principled("cloud", Base_Color=(0.42, 0.43, 0.46, 1), Roughness=1.0, Subsurface_Weight=0.4, Subsurface_Scale=2.0)
    cloud = fogged(cloud, fog, 35, 260)
    for k in range(150):
        a = rng.uniform(0, 2 * math.pi)
        d = rng.uniform(18, 240) ** 1.0
        centre = Vector((math.sin(a) * d, math.cos(a) * d, rng.uniform(-16, -9)))
        for _ in range(rng.randint(4, 8)):
            r = rng.uniform(3.0, 8.0) * (1 + d / 260)
            offset = Vector((rng.uniform(-1, 1) * r * 1.4, rng.uniform(-1, 1) * r * 1.4, rng.uniform(-0.3, 0.5) * r))
            ball("puff", r, centre + offset, cloud, 3 if d < 90 else 2)
    # A towering cloud column toward +Y to give the view a subject.
    for i in range(16):
        r = 9 - i * 0.35
        ball("tower", r, (rng.uniform(-4, 4) - 10, 95 + rng.uniform(-4, 4), -8 + i * 2.6), cloud, 3)
    sun(scene, 1.9, (1.0, 0.93, 0.84), 16, 150, angle_deg=8)
    sun(scene, 0.6, (0.6, 0.75, 1.0), 60, 20, angle_deg=30)


def world_arches(scene):
    """Monolithic arches standing in violet fog."""
    fog = (0.065, 0.047, 0.095)
    gradient_world(scene, horizon=(0.08, 0.055, 0.115), zenith=(0.012, 0.008, 0.026), nadir=(0.02, 0.012, 0.035), power=0.55)
    floor = principled("floor", Base_Color=(0.02, 0.015, 0.03, 1), Roughness=0.16)
    bump_from_noise(floor, 0.5, 0.06)
    plane("floor", 1200, -6, fogged(floor, fog, 30, 240))
    stone = fogged(principled("monolith", Base_Color=(0.2, 0.18, 0.24, 1), Roughness=0.85), fog, 12, 170)

    def arch(azimuth, distance, width, height, depth):
        a = math.radians(azimuth)
        centre = Vector((math.sin(a) * distance, math.cos(a) * distance, -6))
        rot = Matrix.Rotation(-a, 4, "Z")
        thick = width * 0.24
        leg_h = height - width / 2
        for side in (-1, 1):
            local = Vector((side * (width / 2 + thick / 2), 0, leg_h / 2))
            box("leg", (thick, depth, leg_h), centre + rot @ local, rotation_z=-a, material=stone)
        # The curved top, from wedge-like blocks along a half circle.
        segments = 11
        radius = width / 2 + thick / 2
        for s in range(segments):
            t = math.pi * (s + 0.5) / segments
            local = Vector((math.cos(t) * radius, 0, leg_h + math.sin(t) * radius))
            block = box("voussoir", (thick, depth, radius * math.pi / segments * 1.12), centre + rot @ local, rotation_z=-a, material=stone)
            block.rotation_euler = (0, math.pi / 2 - t, -a)

    rng = random.Random(13)
    arch(0, 46, 22, 52, 9)  # the hero arch, straight ahead
    for k in range(1, 7):
        arch(k * 360 / 7 + rng.uniform(-8, 8), rng.uniform(30, 44), rng.uniform(12, 18), rng.uniform(26, 40), 7)
    for k in range(11):
        arch(k * 360 / 11 + 15 + rng.uniform(-8, 8), rng.uniform(75, 100), rng.uniform(24, 34), rng.uniform(60, 85), 12)
    for k in range(15):
        arch(k * 360 / 15 + rng.uniform(-8, 8), rng.uniform(150, 190), rng.uniform(40, 55), rng.uniform(110, 150), 18)
    # Dim glows seen through the arches.
    point(scene, 60000, (0.75, 0.45, 1.0), (0, 110, 18), radius=14)
    point(scene, 22000, (1.0, 0.55, 0.8), (-90, -40, 10), radius=10)
    point(scene, 22000, (0.5, 0.5, 1.0), (85, -70, 12), radius=10)
    sun(scene, 0.35, (0.75, 0.7, 1.0), 55, 30, angle_deg=30)


WORLDS = {
    "stairs": world_stairs,
    "desert": world_desert,
    "clouds": world_clouds,
    "arches": world_arches,
}


# ------------------------------------------------------------------- render


def render_world(name, width, samples):
    scene = reset_scene()
    WORLDS[name](scene)
    cam_data = bpy.data.cameras.new("pano")
    cam_data.type = "PANO"
    cam_data.panorama_type = "EQUIRECTANGULAR"
    cam_data.clip_end = 5000
    cam = bpy.data.objects.new("pano", cam_data)
    cam.rotation_euler = (math.pi / 2, 0, 0)  # level horizon, +Y at the image centre
    scene.collection.objects.link(cam)
    scene.camera = cam

    setup_cycles(scene, samples, width, width // 2)
    scene.cycles.max_bounces = 4
    scene.cycles.sample_clamp_indirect = 4.0
    set_view(scene, "Standard")

    os.makedirs(OUT, exist_ok=True)
    os.makedirs(RENDERS, exist_ok=True)
    settings = scene.render.image_settings
    settings.media_type = "IMAGE"

    # 1. Render once to a float EXR (kept out of the web bundle).
    exr = os.path.join(RENDERS, f"{name}.exr")
    settings.file_format = "OPEN_EXR"
    settings.color_mode = "RGB"
    settings.color_depth = "32"
    scene.render.filepath = exr
    bpy.ops.render.render(write_still=True)

    # 2. The visible skybox: 8-bit JPEG through the display transform.
    image = bpy.data.images.load(exr)
    settings.file_format = "JPEG"
    settings.color_mode = "RGB"
    settings.quality = 88
    image.save_render(os.path.join(OUT, f"{name}.jpg"), scene=scene)

    # 3. The lighting probe: a small scene-linear Radiance HDR.
    image.scale(512, 256)
    settings.file_format = "HDR"
    image.save_render(os.path.join(OUT, f"{name}.hdr"), scene=scene)
    for ext in ("jpg", "hdr"):
        path = os.path.join(OUT, f"{name}.{ext}")
        print("wrote", path, f"{os.path.getsize(path) / 1024:.0f} kB")


def main():
    args = script_args()
    width = int(args[args.index("--width") + 1]) if "--width" in args else 4096
    samples = int(args[args.index("--samples") + 1]) if "--samples" in args else 48
    names = [a for a in args if a in WORLDS] or list(WORLDS)
    for name in names:
        render_world(name, width, samples)


main()
