"""
Blender 5.3 generator for detailed 3D Claw Machine Mechanical Claw + 8 Richly-Colored Vivid 3D Plushies.
Exports a single compact PBR-textured GLB:
  public/models/claw_arcade_assets.glb

Upgraded with true sRGB -> Linear PBR color conversion, rich saturated multi-tone fabrics,
knit sweaters, strawberry hoods, collars, bells, skirts, bows, and subtle vertex AO shading
matching the uploaded arcade plushie reference photos!
"""

import bpy
import math
import os
from mathutils import Vector

OUT_GLB = r"d:\Projects\GTA\GTA-Kjjm\public\models\claw_arcade_assets.glb"
VERIFY_IMG = r"C:\Users\thaond\.gemini\antigravity\brain\bc5d6487-e91e-49b9-a2e4-17fdcde40254\scratch\verify_claw_plushies_v2.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_channel_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def srgb_hex(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (
        srgb_channel_to_linear(r),
        srgb_channel_to_linear(g),
        srgb_channel_to_linear(b),
        alpha,
    )


def make_plush_material(name, hex_color, roughness=0.86, sheen=0.78):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    # Set Base Color directly on Principled BSDF so Blender's glTF 2.0 exporter writes exact baseColorFactor!
    bsdf.inputs["Base Color"].default_value = srgb_hex(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.48
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    return mat


def make_metal_material(name, base_rgba, metallic=0.96, roughness=0.14):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def make_glossy_material(name, hex_color, roughness=0.06):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb_hex(hex_color)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_uv_sphere(name, loc, scale, mat, segs=22, rings=16, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_cylinder(name, loc, radius, depth, mat, verts=24, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_cone(name, loc, r1, r2, depth, mat, verts=22, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_box(name, loc, dims, mat, rot=(0, 0, 0), bevel_w=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel_w > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_w
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def bake_plush_vertex_shading(obj):
    """Bake soft bottom-to-top & crease AO vertex shading so saturated plush fabric looks plush & dimensional."""
    mesh = obj.data
    if "Col" not in mesh.color_attributes:
        mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    col_layer = mesh.color_attributes["Col"]

    zs = [v.co.z for v in mesh.vertices]
    min_z = min(zs) if zs else 0.0
    max_z = max(zs) if zs else 0.22
    span_z = max(0.05, max_z - min_z)

    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            v = mesh.vertices[vi]
            n = v.normal
            h_t = (v.co.z - min_z) / span_z
            # Neck crease & under-belly soft ambient occlusion
            neck_dist = abs(v.co.z - 0.102)
            neck_ao = 0.76 + 0.24 * min(1.0, neck_dist / 0.032)
            # Directional warm top-front key light shading
            top_shade = 0.76 + 0.24 * h_t
            normal_lift = 0.88 + 0.12 * max(0.0, 0.55 * n.z - 0.45 * n.y)
            val = max(0.58, min(1.06, neck_ao * top_shade * normal_lift))
            # Slightly warmer shadow tint
            r = min(1.0, val * 1.02)
            g = min(1.0, val * 0.97)
            b = min(1.0, val * 0.95)
            col_layer.data[li].color = (r, g, b, 1.0)


def join_parts(parts, final_name, origin_world=(0, 0, 0), is_plush=False):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = final_name
    ox, oy, oz = origin_world
    if ox != 0 or oy != 0 or oz != 0:
        for v in obj.data.vertices:
            v.co.x -= ox
            v.co.y -= oy
            v.co.z -= oz
        obj.data.update()
    obj.location = (0, 0, 0)
    if is_plush:
        bake_plush_vertex_shading(obj)
    return obj


# ============================================================================
# 1. CHROME + GOLD SOLENOID HEAD & ARTICULATED 3-PRONG CLAW
# ============================================================================
def build_claw_solenoid_head(mats):
    parts = []
    parts.append(add_cylinder("cap_top", (0, 0, -0.008), 0.032, 0.016, mats["chrome"], verts=28))
    parts.append(add_cylinder("sol_upper", (0, 0, -0.044), 0.029, 0.058, mats["chrome"], verts=28))
    parts.append(add_cylinder("ring_top", (0, 0, -0.075), 0.034, 0.010, mats["chrome"], verts=28))
    parts.append(add_cylinder("gold_collar", (0, 0, -0.095), 0.031, 0.032, mats["gold"], verts=28))
    parts.append(add_cylinder("ring_bot", (0, 0, -0.114), 0.033, 0.009, mats["chrome"], verts=28))
    parts.append(add_cylinder("sol_lower", (0, 0, -0.136), 0.025, 0.038, mats["chrome"], verts=24))
    parts.append(add_cylinder("plunger_hub", (0, 0, -0.160), 0.022, 0.014, mats["steel_dark"], verts=24))

    for k in range(3):
        ang = k * (2.0 * math.pi / 3.0)
        rx = math.cos(ang) * 0.034
        ry = math.sin(ang) * 0.034
        parts.append(add_box(f"clevis_{k}", (rx, ry, -0.098), (0.014, 0.012, 0.018), mats["gold"], rot=(0, 0, ang), bevel_w=0.0015))
        parts.append(add_cylinder(f"pin_{k}", (math.cos(ang) * 0.039, math.sin(ang) * 0.039, -0.100), 0.0032, 0.016, mats["steel_dark"], verts=12, rot=(math.pi / 2, 0, ang)))
        vx = math.cos(ang) * 0.018
        vy = math.sin(ang) * 0.018
        parts.append(add_box(f"vent_{k}", (vx, vy, -0.0005), (0.006, 0.014, 0.003), mats["steel_dark"], rot=(0, 0, ang)))

    return join_parts(parts, "Claw_Solenoid_Head", origin_world=(0, 0, 0))


def build_claw_prong_unit(mats):
    parts = []
    parts.append(add_box("link_bar", (0.032, 0, -0.028), (0.010, 0.010, 0.072), mats["chrome_blue"], rot=(0, -0.46, 0), bevel_w=0.0015))
    parts.append(add_box("arm_shoulder", (0.056, 0, -0.068), (0.012, 0.009, 0.056), mats["chrome"], rot=(0, -0.52, 0), bevel_w=0.0018))
    parts.append(add_cylinder("elbow_pin", (0.070, 0, -0.092), 0.005, 0.013, mats["steel_dark"], verts=12, rot=(math.pi / 2, 0, 0)))
    parts.append(add_box("arm_mid", (0.076, 0, -0.130), (0.010, 0.009, 0.066), mats["chrome"], rot=(0, -0.10, 0), bevel_w=0.0018))
    parts.append(add_box("arm_lower", (0.064, 0, -0.180), (0.009, 0.009, 0.056), mats["chrome"], rot=(0, 0.48, 0), bevel_w=0.0018))
    parts.append(add_uv_sphere("spoon_tip", (0.034, 0, -0.205), (0.022, 0.012, 0.0045), mats["chrome"], segs=16, rings=10, rot=(0, 0.36, 0)))
    parts.append(add_uv_sphere("grip_pad", (0.034, 0, -0.201), (0.016, 0.009, 0.0025), mats["rubber_tip"], segs=12, rings=8, rot=(0, 0.36, 0)))
    return join_parts(parts, "Claw_Prong_Unit", origin_world=(0, 0, 0))


# ============================================================================
# 2. VIVID RICH-COLORED 3D PLUSHIE BUILDER (Matching Uploaded Photos!)
# ============================================================================
def add_cute_face(parts, eye_z, face_y, eye_x, mats, blush_mat=None, blush_x=None, blush_z=None):
    bm = blush_mat if blush_mat is not None else mats["rose_blush"]
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"eye_{sx}", (sx * eye_x, face_y, eye_z), (0.0105, 0.0075, 0.0105), mats["eye"], segs=12, rings=10))
        parts.append(add_uv_sphere(f"catch_{sx}", (sx * eye_x + 0.003, face_y - 0.006, eye_z + 0.0032), (0.0028, 0.002, 0.0028), mats["white_gloss"], segs=8, rings=6))
        bx = blush_x if blush_x is not None else eye_x * 1.48
        bz = blush_z if blush_z is not None else eye_z - 0.014
        parts.append(add_uv_sphere(f"blush_{sx}", (sx * bx, face_y + 0.005, bz), (0.016, 0.0065, 0.011), bm, segs=12, rings=8))


def add_chubby_body_limbs(parts, torso_mat, arm_mat=None, belly_mat=None, paw_mat=None, foot_sole_mat=None):
    am = arm_mat if arm_mat is not None else torso_mat
    pm = paw_mat if paw_mat is not None else torso_mat
    parts.append(add_uv_sphere("torso", (0, 0, 0.056), (0.068, 0.060, 0.060), torso_mat, segs=22, rings=16))
    if belly_mat is not None:
        parts.append(add_uv_sphere("belly", (0, -0.045, 0.056), (0.045, 0.022, 0.041), belly_mat, segs=18, rings=12))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"arm_{sx}", (sx * 0.067, -0.016, 0.072), (0.024, 0.022, 0.029), am, segs=14, rings=10, rot=(0.25, 0, sx * -0.45)))
        parts.append(add_uv_sphere(f"foot_{sx}", (sx * 0.037, -0.043, 0.022), (0.026, 0.031, 0.023), pm, segs=14, rings=10))
        if foot_sole_mat is not None:
            parts.append(add_uv_sphere(f"sole_{sx}", (sx * 0.037, -0.071, 0.022), (0.017, 0.006, 0.016), foot_sole_mat, segs=10, rings=8))


def build_plush_pig(mats):
    """Vivid Strawberry-Berry Pink Piggy with Emerald Strawberry Leaf Crown & Crimson Belly Heart!"""
    parts = []
    add_chubby_body_limbs(parts, mats["berry_pink"], belly_mat=mats["soft_cream"], foot_sole_mat=mats["deep_magenta"])
    # Cute crimson strawberry emblem on tummy
    parts.append(add_uv_sphere("straw_badge", (0, -0.064, 0.058), (0.020, 0.008, 0.022), mats["crimson_red"], segs=14, rings=10))
    parts.append(add_uv_sphere("head", (0, -0.004, 0.145), (0.078, 0.072, 0.068), mats["berry_pink"], segs=24, rings=16))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"ear_{sx}", (sx * 0.057, -0.004, 0.200), (0.025, 0.016, 0.023), mats["deep_magenta"], segs=14, rings=10, rot=(0.25, sx * 0.45, 0)))
    parts.append(add_uv_sphere("snout", (0, -0.074, 0.136), (0.025, 0.015, 0.017), mats["deep_magenta"], segs=16, rings=12))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"nostril_{sx}", (sx * 0.008, -0.088, 0.137), (0.0038, 0.003, 0.0054), mats["espresso"], segs=8, rings=6))
    # Emerald strawberry leaf crown on head
    for k in range(4):
        a = k * (math.pi / 2.0) + 0.4
        parts.append(add_uv_sphere(f"leaf_{k}", (math.cos(a) * 0.018, math.sin(a) * 0.018, 0.212), (0.020, 0.010, 0.006), mats["emerald_green"], segs=10, rings=8, rot=(0, 0, a)))
    add_cute_face(parts, eye_z=0.148, face_y=-0.067, eye_x=0.030, mats=mats, blush_mat=mats["crimson_red"])
    return join_parts(parts, "Plush_Pig", origin_world=(0, 0, 0), is_plush=True)


def build_plush_bunny(mats):
    """Coral-Apricot Carrot Bunny in Vibrant Emerald-Green Ruffled Dress (Reference Photo far right!)"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["carrot_coral"],
        arm_mat=mats["warm_peach"],
        paw_mat=mats["carrot_coral"],
        foot_sole_mat=mats["soft_cream"],
    )
    # Emerald-green flared skirt & matching bow at chest!
    parts.append(add_cone("skirt", (0, 0, 0.044), 0.082, 0.054, 0.052, mats["emerald_green"], verts=24))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"chest_bow_{sx}", (sx * 0.014, -0.062, 0.088), (0.014, 0.008, 0.011), mats["emerald_green"], segs=10, rings=8))
    # Coral bunny hood wrapping a warm creamy-peach face
    parts.append(add_uv_sphere("hood", (0, 0.002, 0.146), (0.080, 0.073, 0.070), mats["carrot_coral"], segs=24, rings=16))
    parts.append(add_uv_sphere("face", (0, -0.024, 0.143), (0.064, 0.054, 0.055), mats["soft_cream"], segs=20, rings=14))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"ear_out_{sx}", (sx * 0.095, 0.004, 0.144), (0.028, 0.022, 0.074), mats["carrot_coral"], segs=16, rings=12, rot=(0.1, sx * -0.56, 0)))
        parts.append(add_uv_sphere(f"ear_in_{sx}", (sx * 0.093, -0.009, 0.142), (0.018, 0.010, 0.054), mats["deep_magenta"], segs=12, rings=10, rot=(0.1, sx * -0.56, 0)))
    parts.append(add_uv_sphere("nose", (0, -0.076, 0.138), (0.0075, 0.005, 0.006), mats["crimson_red"], segs=10, rings=8))
    add_cute_face(parts, eye_z=0.146, face_y=-0.070, eye_x=0.026, mats=mats)
    return join_parts(parts, "Plush_Bunny", origin_world=(0, 0, 0), is_plush=True)


def build_plush_elephant(mats):
    """Vivid Cobalt-Blue Ocean Elephant / Dora-Blue with Snow-White Pocket, Crimson Collar & Gold Bell!"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["cobalt_blue"],
        belly_mat=mats["snow_white"],
        paw_mat=mats["cobalt_blue"],
        foot_sole_mat=mats["snow_white"],
    )
    # Crimson collar + gleaming golden bell
    parts.append(add_cylinder("collar", (0, -0.002, 0.098), 0.058, 0.018, mats["crimson_red"], verts=20))
    parts.append(add_uv_sphere("gold_bell", (0, -0.062, 0.094), (0.011, 0.011, 0.011), mats["sun_gold"], segs=12, rings=10))
    parts.append(add_uv_sphere("head", (0, -0.004, 0.145), (0.077, 0.070, 0.068), mats["cobalt_blue"], segs=24, rings=16))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"ear_out_{sx}", (sx * 0.080, 0.008, 0.156), (0.046, 0.016, 0.052), mats["cobalt_blue"], segs=18, rings=12, rot=(0, sx * -0.18, sx * -0.25)))
        parts.append(add_uv_sphere(f"ear_in_{sx}", (sx * 0.080, -0.004, 0.156), (0.031, 0.009, 0.037), mats["sky_cyan"], segs=14, rings=10, rot=(0, sx * -0.18, sx * -0.25)))
    parts.append(add_cylinder("trunk_top", (0, -0.074, 0.128), 0.016, 0.044, mats["cobalt_blue"], verts=16, rot=(0.45, 0, 0)))
    parts.append(add_uv_sphere("trunk_tip", (0, -0.086, 0.105), (0.015, 0.015, 0.014), mats["sky_cyan"], segs=14, rings=10))
    add_cute_face(parts, eye_z=0.150, face_y=-0.065, eye_x=0.028, mats=mats)
    return join_parts(parts, "Plush_Elephant", origin_world=(0, 0, 0), is_plush=True)


def build_plush_bear(mats):
    """Rich Roasted-Caramel Teddy Bear wearing Cozy Royal-Navy Knit Sweater (Reference Photo Row 2 & 3!)"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["navy_sweater"],
        arm_mat=mats["navy_sweater"],
        paw_mat=mats["caramel_brown"],
        foot_sole_mat=mats["honey_gold"],
    )
    # Sweater ribbed hem + gold crest badge on chest
    parts.append(add_cylinder("sweater_collar", (0, -0.002, 0.097), 0.055, 0.016, mats["sky_cyan"], verts=20))
    parts.append(add_uv_sphere("crest", (0.022, -0.060, 0.068), (0.013, 0.006, 0.014), mats["sun_gold"], segs=10, rings=8))
    parts.append(add_uv_sphere("head", (0, -0.004, 0.146), (0.077, 0.070, 0.068), mats["caramel_brown"], segs=24, rings=16))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"ear_o_{sx}", (sx * 0.058, 0.004, 0.204), (0.025, 0.016, 0.025), mats["caramel_brown"], segs=14, rings=10))
        parts.append(add_uv_sphere(f"ear_i_{sx}", (sx * 0.058, -0.007, 0.204), (0.014, 0.008, 0.014), mats["honey_gold"], segs=10, rings=8))
    parts.append(add_uv_sphere("muzzle", (0, -0.066, 0.134), (0.026, 0.017, 0.019), mats["honey_gold"], segs=14, rings=10))
    parts.append(add_uv_sphere("nose", (0, -0.082, 0.140), (0.009, 0.006, 0.007), mats["espresso"], segs=10, rings=8))
    add_cute_face(parts, eye_z=0.152, face_y=-0.065, eye_x=0.027, mats=mats)
    return join_parts(parts, "Plush_Bear", origin_world=(0, 0, 0), is_plush=True)


def build_plush_duck(mats):
    """Golden-Yellow Pikachu / Sun-Duck with Bright Crimson Cheeks, Cobalt Scarf & Tangerine Bill!"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["sun_gold"],
        belly_mat=mats["soft_cream"],
        paw_mat=mats["tangerine"],
    )
    parts.append(add_uv_sphere("head", (0, -0.004, 0.145), (0.077, 0.070, 0.066), mats["sun_gold"], segs=24, rings=16))
    parts.append(add_cylinder("collar", (0, -0.002, 0.098), 0.058, 0.020, mats["cobalt_blue"], verts=20))
    parts.append(add_uv_sphere("bell", (0, -0.062, 0.094), (0.010, 0.010, 0.010), mats["crimson_red"], segs=10, rings=8))
    parts.append(add_uv_sphere("bill", (0, -0.074, 0.135), (0.032, 0.019, 0.013), mats["tangerine"], segs=16, rings=10))
    # Emerald-trimmed adventurer sun hat
    parts.append(add_cylinder("hat_brim", (0, 0.002, 0.194), 0.084, 0.010, mats["emerald_green"], verts=24, rot=(-0.10, 0, 0)))
    parts.append(add_uv_sphere("hat_crown", (0, 0.004, 0.208), (0.056, 0.054, 0.034), mats["tangerine"], segs=18, rings=12, rot=(-0.10, 0, 0)))
    add_cute_face(parts, eye_z=0.152, face_y=-0.065, eye_x=0.028, mats=mats, blush_mat=mats["crimson_red"])
    return join_parts(parts, "Plush_Duck", origin_world=(0, 0, 0), is_plush=True)


def build_plush_dino(mats):
    """Deep Emerald-Jade Dino / Frog with Golden-Amber Tummy & Scarlet Spikes!"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["emerald_green"],
        belly_mat=mats["sun_gold"],
        foot_sole_mat=mats["sun_gold"],
    )
    parts.append(add_uv_sphere("head", (0, -0.004, 0.146), (0.075, 0.074, 0.068), mats["emerald_green"], segs=24, rings=16))
    parts.append(add_uv_sphere("snout", (0, -0.060, 0.132), (0.045, 0.030, 0.028), mats["emerald_green"], segs=16, rings=12))
    for i, (sy, sz) in enumerate([(0.025, 0.214), (0.062, 0.188), (0.072, 0.145), (0.068, 0.095)]):
        parts.append(add_uv_sphere(f"spike_{i}", (0, sy, sz), (0.012, 0.016, 0.017), mats["crimson_red"], segs=10, rings=8))
    parts.append(add_uv_sphere("tail", (0, 0.068, 0.040), (0.029, 0.045, 0.025), mats["emerald_green"], segs=14, rings=10, rot=(-0.25, 0, 0)))
    add_cute_face(parts, eye_z=0.158, face_y=-0.064, eye_x=0.026, mats=mats, blush_mat=mats["carrot_coral"])
    return join_parts(parts, "Plush_Dino", origin_world=(0, 0, 0), is_plush=True)


def build_plush_penguin(mats):
    """Crimson Strawberry-Hooded Panda (Reference Photo Center Row: Red Hood + Black/White Panda!)"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["snow_white"],
        arm_mat=mats["jet_velvet"],
        belly_mat=mats["snow_white"],
        paw_mat=mats["jet_velvet"],
        foot_sole_mat=mats["soft_cream"],
    )
    # Black panda chest band
    parts.append(add_cylinder("panda_band", (0, 0, 0.084), 0.062, 0.022, mats["jet_velvet"], verts=20))
    # Vivid crimson strawberry hood with green leaf stem on top!
    parts.append(add_uv_sphere("hood", (0, 0.003, 0.147), (0.081, 0.074, 0.071), mats["crimson_red"], segs=24, rings=16))
    parts.append(add_uv_sphere("panda_face", (0, -0.024, 0.143), (0.065, 0.054, 0.056), mats["snow_white"], segs=20, rings=14))
    for k in range(4):
        a = k * (math.pi / 2.0)
        parts.append(add_uv_sphere(f"sleaf_{k}", (math.cos(a) * 0.018, math.sin(a) * 0.018, 0.218), (0.020, 0.010, 0.006), mats["emerald_green"], segs=10, rings=8, rot=(0, 0, a)))
    # Cute black panda eye patches & button nose
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"patch_{sx}", (sx * 0.026, -0.068, 0.147), (0.017, 0.008, 0.015), mats["jet_velvet"], segs=12, rings=10, rot=(0, sx * 0.25, 0)))
    parts.append(add_uv_sphere("nose", (0, -0.077, 0.136), (0.008, 0.005, 0.006), mats["jet_velvet"], segs=10, rings=8))
    add_cute_face(parts, eye_z=0.148, face_y=-0.073, eye_x=0.026, mats=mats, blush_mat=mats["berry_pink"])
    return join_parts(parts, "Plush_Penguin", origin_world=(0, 0, 0), is_plush=True)


def build_plush_lamb(mats):
    """Royal Amethyst-Violet Plush Kitty/Lamb with Orchid Wool Puffs & Golden Bow!"""
    parts = []
    add_chubby_body_limbs(
        parts,
        torso_mat=mats["royal_violet"],
        belly_mat=mats["orchid_lilac"],
        foot_sole_mat=mats["sun_gold"],
    )
    # Bright golden ribbon bow at neck
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"gold_bow_{sx}", (sx * 0.017, -0.060, 0.095), (0.016, 0.009, 0.012), mats["sun_gold"], segs=10, rings=8))
    parts.append(add_uv_sphere("head", (0, -0.004, 0.145), (0.077, 0.070, 0.068), mats["royal_violet"], segs=24, rings=16))
    for k in range(5):
        ang = -0.9 + k * 0.45
        parts.append(add_uv_sphere(f"puff_{k}", (math.sin(ang) * 0.056, -0.032, 0.198 + math.cos(ang) * 0.014), (0.026, 0.024, 0.024), mats["orchid_lilac"], segs=12, rings=8))
    for sx in (-1, 1):
        parts.append(add_uv_sphere(f"horn_{sx}", (sx * 0.046, -0.006, 0.212), (0.012, 0.010, 0.018), mats["sun_gold"], segs=10, rings=8, rot=(0, sx * -0.35, 0)))
        parts.append(add_uv_sphere(f"ear_{sx}", (sx * 0.082, 0.004, 0.158), (0.028, 0.015, 0.016), mats["royal_violet"], segs=12, rings=8, rot=(0, sx * 0.35, 0)))
    parts.append(add_uv_sphere("nose", (0, -0.073, 0.136), (0.007, 0.005, 0.0055), mats["berry_pink"], segs=10, rings=8))
    add_cute_face(parts, eye_z=0.146, face_y=-0.066, eye_x=0.025, mats=mats, blush_mat=mats["berry_pink"])
    return join_parts(parts, "Plush_Lamb", origin_world=(0, 0, 0), is_plush=True)


def main():
    clear_scene()

    mats = {
        "chrome": make_metal_material("Claw_Chrome", (0.90, 0.93, 0.96, 1.0), metallic=0.98, roughness=0.10),
        "chrome_blue": make_metal_material("Claw_ChromeBlue", (0.52, 0.76, 0.90, 1.0), metallic=0.94, roughness=0.16),
        "gold": make_metal_material("Claw_Gold", (0.94, 0.74, 0.24, 1.0), metallic=0.95, roughness=0.18),
        "steel_dark": make_metal_material("Claw_SteelDark", (0.18, 0.20, 0.24, 1.0), metallic=0.88, roughness=0.28),
        "rubber_tip": make_plush_material("Claw_RubberTip", "#1f2937", roughness=0.72, sheen=0.05),
        "eye": make_glossy_material("Plush_Eye", "#09090b", roughness=0.04),
        "white_gloss": make_glossy_material("Plush_EyeHighlight", "#ffffff", roughness=0.05),
        # Rich, saturated sRGB colors matching the uploaded plushie reference photos!
        "rose_blush": make_plush_material("Plush_RoseBlush", "#f43f5e", roughness=0.90, sheen=0.6),
        "berry_pink": make_plush_material("Plush_BerryPink", "#ec4899"),
        "deep_magenta": make_plush_material("Plush_DeepMagenta", "#be185d"),
        "crimson_red": make_plush_material("Plush_CrimsonRed", "#dc2626"),
        "carrot_coral": make_plush_material("Plush_CarrotCoral", "#f97316"),
        "tangerine": make_plush_material("Plush_Tangerine", "#ea580c"),
        "sun_gold": make_plush_material("Plush_SunGold", "#eab308"),
        "honey_gold": make_plush_material("Plush_HoneyGold", "#fbbf24"),
        "emerald_green": make_plush_material("Plush_EmeraldGreen", "#16a34a"),
        "cobalt_blue": make_plush_material("Plush_CobaltBlue", "#1d4ed8"),
        "navy_sweater": make_plush_material("Plush_NavySweater", "#1e3a8a", roughness=0.93, sheen=0.85),
        "sky_cyan": make_plush_material("Plush_SkyCyan", "#38bdf8"),
        "caramel_brown": make_plush_material("Plush_CaramelBrown", "#92400e"),
        "espresso": make_plush_material("Plush_Espresso", "#29150b"),
        "royal_violet": make_plush_material("Plush_RoyalViolet", "#7e22ce"),
        "orchid_lilac": make_plush_material("Plush_OrchidLilac", "#c084fc"),
        "jet_velvet": make_plush_material("Plush_JetVelvet", "#18181b"),
        "snow_white": make_plush_material("Plush_SnowWhite", "#f1f5f9"),
        "soft_cream": make_plush_material("Plush_SoftCream", "#fef3c7"),
        "warm_peach": make_plush_material("Plush_WarmPeach", "#fdba74"),
    }

    claw_head = build_claw_solenoid_head(mats)
    claw_prong = build_claw_prong_unit(mats)

    plushies = [
        build_plush_pig(mats),
        build_plush_bunny(mats),
        build_plush_elephant(mats),
        build_plush_bear(mats),
        build_plush_duck(mats),
        build_plush_dino(mats),
        build_plush_penguin(mats),
        build_plush_lamb(mats),
    ]

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_attributes=True,
        export_all_vertex_colors=True,
    )
    print(f"EXPORTED_GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB)} bytes)")

    # Studio verification render
    claw_head.location = (0.0, 0.0, 0.60)
    claw_prong.location = (0.0, 0.0, 0.44)
    for k in (1, 2):
        dup = claw_prong.copy()
        dup.data = claw_prong.data
        dup.location = (0.0, 0.0, 0.44)
        dup.rotation_euler = (0, 0, k * 2.0 * math.pi / 3.0)
        bpy.context.scene.collection.objects.link(dup)

    for idx, p in enumerate(plushies):
        row = idx // 4
        col = idx % 4
        p.location = ((col - 1.5) * 0.24, row * 0.26, 0.0)

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 760
    world = bpy.data.worlds.new("StudioW")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.18, 0.16, 0.24, 1.0)

    for loc, energy in [((1.2, -1.8, 1.6), 190), ((-1.4, -1.2, 1.4), 110), ((0.0, 1.5, 1.6), 110)]:
        ld = bpy.data.lights.new("L", "POINT")
        ld.energy = energy
        lo = bpy.data.objects.new("L", ld)
        lo.location = loc
        scene.collection.objects.link(lo)

    cam_d = bpy.data.cameras.new("C")
    cam_d.lens = 55
    cam = bpy.data.objects.new("C", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((0.0, -1.55, 0.56))
    d = Vector((0.0, 0.05, 0.25)) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    os.makedirs(os.path.dirname(VERIFY_IMG), exist_ok=True)
    scene.render.filepath = VERIFY_IMG
    bpy.ops.render.render(write_still=True)
    print("CLAW_PLUSHIES_V2_VERIFIED")


if __name__ == "__main__":
    main()
