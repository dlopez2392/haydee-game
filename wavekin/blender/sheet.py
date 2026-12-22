"""Contact sheets of the kit, for checking the models by eye."""
import bpy, math, os
import numpy as np
from mathutils import Vector


def render(kit, out):
    os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene
    for o in list(sc.objects):
        bpy.data.objects.remove(o)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 12; sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); w.use_nodes = True; sc.world = w
    w.node_tree.nodes["Background"].inputs[0].default_value = (.35, .55, .9, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .7
    mat = bpy.data.materials.new("m"); mat.use_nodes = True; nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "c"
    nt.links.new(a.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = .45
    names = list(kit) * (4 if os.environ.get("TURN") else 1); per = 4 if os.environ.get("TURN") else 5  # TURN=1 with ONLY=name shows one model from four sides
    for i, name in enumerate(names):
        v, n, c, ao, s, g, t = kit[name][:7]
        k = 2.0 / max(v.max(0) - v.min(0)); m = (v.max(0) + v.min(0)) / 2; q = (v - m) * k
        me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in q], [], [tuple(int(x) for x in f) for f in t])
        ca = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        ca.data.foreach_set("color", np.concatenate([np.clip(c, 0, 1) * ao[:, None], np.ones((len(c), 1))], 1).ravel().astype("f4"))
        me.normals_split_custom_set_from_vertices([(p[0], -p[2], p[1]) for p in n]); me.materials.append(mat)
        o = bpy.data.objects.new(name, me); o.location = ((i % per) * 2.5, 0, -(i // per) * 2.4)
        o.rotation_euler = (.35, 0, float(os.environ.get("SPIN", .6)) + (i * .9 if os.environ.get("TURN") else 0)); sc.collection.objects.link(o)
    rows = (len(names) + per - 1) // per
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = "ORTHO"; cam.data.ortho_scale = max(per * 2.5, rows * 2.4); cam.location = ((per - 1) * 1.25, -30, -(rows - 1) * 1.2); cam.rotation_euler = (math.pi / 2, 0, 0)
    l = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); l.data.energy = 3.5; l.rotation_euler = (.7, .3, .5); sc.collection.objects.link(l)
    sc.render.resolution_x = 1300; sc.render.resolution_y = int(1300 * rows * 2.4 / (per * 2.5)); sc.render.filepath = os.path.join(out, "kit.png")
    bpy.ops.render.render(write_still=True)

