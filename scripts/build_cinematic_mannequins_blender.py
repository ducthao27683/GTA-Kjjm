"""
Blender 5.3 Headless Script:
Sculpts & exports 5 cinematic, high-contrast PBR retail mannequin GLBs based on the
user's 5 reference photos (compressed with Draco for fast WebGL/Mobile streaming):

1. `public/models/mannequins/mannequin_boutique_bust.glb`
   - Photo 1: Half-body sculpted feminine linen bust on mirror-chrome round pedestal stand,
     halter/tank top, pleated skirt/shorts waist & delicate belt/necklace.
2. `public/models/mannequins/mannequin_female_fashion.glb`
   - Photo 5 & 1: Full-body porcelain-white female mannequin with sculpted bob hair & hourglass
     silhouette, fitted top/dress, pleated/A-line skirt, heels & brushed steel baseplate.
3. `public/models/mannequins/mannequin_male_streetwear.glb`
   - Photo 3 & 4: Full-body porcelain/matte-white athletic male mannequin with layered open
     jacket/tee, slim drawstring joggers/jeans, baseball cap & sneakers on flat steel plate.
4. `public/models/mannequins/mannequin_sport_runner_male.glb`
   - Photo 2 (Left): Dynamic charcoal-black satin-clearcoat muscular male running mannequin
     in mid-stride pose, white athletic cap, compression tee, split-hem shorts & running shoes.
5. `public/models/mannequins/mannequin_sport_runner_female.glb`
   - Photo 2 (Right): Dynamic charcoal-black satin-clearcoat toned female running mannequin
     in mid-stride pose, white athletic cap, neon sports bra, white running shorts & sneakers.
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

OUT_DIR = r"d:\Projects\GTA\GTA-Kjjm\public\models\mannequins"


def make_pbr_mat(
    name,
    rgba,
    rough=0.42,
    metal=0.0,
    coat=0.0,
    coat_rough=0.14,
    sheen=0.0,
    spec=0.5,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if "Sheen Weight" in bsdf.inputs and sheen > 0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        if "Sheen Roughness" in bsdf.inputs:
            bsdf.inputs["Sheen Roughness"].default_value = 0.45
    return mat


def add_loft_mesh(name, rings, mat, cap_bottom=True, cap_top=True, segs=24, subdiv=1):
    """
    Creates a smooth sculpted organic loft mesh from a list of rings:
    each ring = (center_x, center_y, z, radius_x, radius_y, forward_shift_y)
    (In Blender: +X right, -Y front facing +Z in Three.js, +Z up).
    """
    bm = bmesh.new()
    ring_verts = []
    for cx, cy, z, rx, ry in rings:
        row = []
        for i in range(segs):
            a = (2.0 * math.pi * i) / segs
            vx = cx + math.cos(a) * rx
            vy = cy + math.sin(a) * ry
            row.append(bm.verts.new((vx, vy, z)))
        ring_verts.append(row)

    for r_idx in range(len(ring_verts) - 1):
        r0 = ring_verts[r_idx]
        r1 = ring_verts[r_idx + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    if cap_bottom and len(ring_verts) > 0:
        c0 = rings[0]
        cv = bm.verts.new((c0[0], c0[1], c0[2]))
        r0 = ring_verts[0]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[ni], r0[i], cv))

    if cap_top and len(ring_verts) > 0:
        c1 = rings[-1]
        cv = bm.verts.new((c1[0], c1[1], c1[2]))
        r1 = ring_verts[-1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r1[i], r1[ni], cv))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if subdiv > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subdiv
        mod.render_levels = subdiv
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()
    return obj


def add_limb_capsule(name, p0, p1, r0, r1, mat, segs=18):
    """Creates a smooth organic tapered limb segment between 3D points p0 and p1."""
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-4:
        return None
    mid = (v0 + v1) * 0.5
    z_axis = diff.normalized()
    rot_q = Vector((0, 0, 1)).rotation_difference(z_axis)

    rings = []
    steps = 7
    for i in range(steps + 1):
        t = i / steps
        z = -length * 0.5 + t * length
        # Slight anatomical muscle fullness around upper/mid limb
        muscle = math.sin(t * math.pi) * (r0 * 0.12)
        r = r0 * (1.0 - t) + r1 * t + muscle
        if i == 0 or i == steps:
            r *= 0.82
        rings.append((0.0, 0.0, z, r, r * 0.96))

    obj = add_loft_mesh(name, rings, mat, cap_bottom=True, cap_top=True, segs=segs, subdiv=1)
    obj.location = mid
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = rot_q
    return obj


def add_beveled_plate(name, loc, size, bevel_w, mat, round_cyl=False, radius=0.22):
    if round_cyl:
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=size[2], location=loc)
        obj = bpy.context.active_object
        obj.name = name
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.width = min(bevel_w, size[2] * 0.35)
        mod.segments = 2
        mod.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        obj = bpy.context.active_object
        obj.name = name
        obj.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel_w, min(size) * 0.35)
        mod.segments = 2
        mod.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.materials.append(mat)
    return obj


def add_sculpted_head_and_cap(base_z, is_female, body_mat, cap_mat=None, with_bob_hair=False):
    # Neck
    add_loft_mesh(
        "Neck",
        [
            (0.0, 0.0, base_z - 0.02, 0.056 if is_female else 0.064, 0.054 if is_female else 0.062),
            (0.0, -0.004, base_z + 0.045, 0.046 if is_female else 0.056, 0.046 if is_female else 0.055),
            (0.0, -0.006, base_z + 0.095, 0.048 if is_female else 0.058, 0.050 if is_female else 0.058),
        ],
        body_mat,
        segs=20,
        subdiv=1,
    )
    # Sculpted minimalist egg-oval mannequin head (facing -Y in Blender -> +Z in Three.js)
    hc = base_z + 0.195
    add_loft_mesh(
        "Head",
        [
            (0.0, -0.026, hc - 0.095, 0.032, 0.040),  # Chin
            (0.0, -0.022, hc - 0.055, 0.058 if is_female else 0.066, 0.072),
            (0.0, -0.014, hc - 0.005, 0.074 if is_female else 0.080, 0.088),
            (0.0, -0.006, hc + 0.050, 0.078 if is_female else 0.083, 0.094),
            (0.0, 0.004, hc + 0.095, 0.062 if is_female else 0.068, 0.076),
            (0.0, 0.006, hc + 0.118, 0.026, 0.032),
        ],
        body_mat,
        segs=24,
        subdiv=1,
    )

    if with_bob_hair:
        # Stylish white-porcelain sculpted bob bangs & crown (Photo 5!)
        add_loft_mesh(
            "BobHair",
            [
                (0.0, 0.010, hc - 0.030, 0.086, 0.096),
                (0.0, 0.002, hc + 0.025, 0.090, 0.102),
                (0.0, -0.006, hc + 0.072, 0.084, 0.098),
                (0.0, 0.002, hc + 0.115, 0.052, 0.062),
                (0.0, 0.004, hc + 0.128, 0.018, 0.022),
            ],
            body_mat,
            segs=24,
            subdiv=1,
        )

    if cap_mat is not None:
        # Athletic baseball cap dome + curved visor pointing toward -Y (front)
        add_loft_mesh(
            "CapCrown",
            [
                (0.0, -0.008, hc + 0.028, 0.085, 0.098),
                (0.0, -0.004, hc + 0.074, 0.082, 0.094),
                (0.0, 0.002, hc + 0.112, 0.058, 0.068),
                (0.0, 0.004, hc + 0.130, 0.016, 0.018),
            ],
            cap_mat,
            segs=22,
            subdiv=1,
        )
        # Curved brim visor pointing forward (-Y)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=22, radius=0.082, depth=0.012, location=(0.0, -0.095, hc + 0.022), rotation=(0.14, 0, 0)
        )
        visor = bpy.context.active_object
        visor.name = "CapVisor"
        visor.scale = (0.98, 1.15, 1.0)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        visor.data.polygons.foreach_set("use_smooth", [True] * len(visor.data.polygons))
        visor.data.materials.append(cap_mat)


def add_shoe(name, loc, yaw, is_heel, mat, sole_mat):
    # Rounded sneaker or high-heel pump facing -Y in Blender
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.052, location=(0, 0, 0))
    shoe = bpy.context.active_object
    shoe.name = name
    shoe.scale = (0.86, 2.05, 0.68 if is_heel else 0.86)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    shoe.location = (loc[0], loc[1] - 0.045, loc[2] + (0.038 if is_heel else 0.045))
    shoe.rotation_euler = (0, 0, yaw)
    shoe.data.polygons.foreach_set("use_smooth", [True] * len(shoe.data.polygons))
    shoe.data.materials.append(mat)

    if is_heel:
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=10, radius=0.008, depth=0.068, location=(loc[0], loc[1] + 0.042, loc[2] + 0.034)
        )
        heel = bpy.context.active_object
        heel.name = f"{name}_Heel"
        heel.data.polygons.foreach_set("use_smooth", [True] * len(heel.data.polygons))
        heel.data.materials.append(mat)
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.053, location=(0, 0, 0))
        sole = bpy.context.active_object
        sole.name = f"{name}_Sole"
        sole.scale = (0.90, 2.12, 0.32)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        sole.location = (loc[0], loc[1] - 0.045, loc[2] + 0.018)
        sole.rotation_euler = (0, 0, yaw)
        sole.data.polygons.foreach_set("use_smooth", [True] * len(sole.data.polygons))
        sole.data.materials.append(sole_mat)


def export_glb(filename):
    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"EXPORTED_MANNEQUIN: {filename} ({os.path.getsize(out_path)/1024:.1f} KB)")


def build_boutique_bust_glb():
    """Photo 1: Half-body sculpted feminine boutique torso on mirror-chrome stand (height ~0.62m for shelves)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_chrome = make_pbr_mat("Mat_BaseChrome", (0.86, 0.89, 0.93, 1.0), rough=0.08, metal=0.96, coat=0.4)
    m_body = make_pbr_mat("Mat_MannequinBody", (0.96, 0.94, 0.91, 1.0), rough=0.58, sheen=0.45)
    m_top = make_pbr_mat("Mat_GarmentTop", (0.98, 0.72, 0.80, 1.0), rough=0.62, sheen=0.52)
    m_bot = make_pbr_mat("Mat_GarmentBottom", (0.96, 0.62, 0.74, 1.0), rough=0.66, sheen=0.48)
    m_acc = make_pbr_mat("Mat_GarmentAccent", (0.90, 0.76, 0.42, 1.0), rough=0.18, metal=0.92)

    # Mirror-chrome round base + slim pole
    add_beveled_plate("BaseDisk", (0, 0, 0.011), (0.20, 0.20, 0.022), 0.007, m_chrome, round_cyl=True, radius=0.098)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.009, depth=0.22, location=(0, 0, 0.12))
    pole = bpy.context.active_object
    pole.name = "StandPole"
    pole.data.polygons.foreach_set("use_smooth", [True] * len(pole.data.polygons))
    pole.data.materials.append(m_chrome)

    # Sculpted feminine torso (Z = 0.20..0.58m)
    add_loft_mesh(
        "BustTorsoTop",
        [
            (0.0, 0.0, 0.27, 0.095, 0.072),
            (0.0, -0.002, 0.34, 0.076, 0.058),  # Cinched waist
            (0.0, -0.014, 0.42, 0.106, 0.086),  # Full sculpted bust
            (0.0, -0.006, 0.49, 0.126, 0.068),  # Rounded shoulders
            (0.0, 0.0, 0.525, 0.048, 0.046),    # Neck base
        ],
        m_top,
        segs=28,
        subdiv=1,
    )
    # Linen neck cap
    add_loft_mesh(
        "BustNeck",
        [
            (0.0, 0.0, 0.52, 0.044, 0.042),
            (0.0, 0.0, 0.575, 0.040, 0.038),
        ],
        m_body,
        segs=20,
        subdiv=1,
    )
    # Flared skirt / shorts lower section (Z = 0.17..0.29m)
    add_loft_mesh(
        "BustSkirt",
        [
            (0.0, 0.0, 0.17, 0.128, 0.102),
            (0.0, 0.0, 0.23, 0.114, 0.088),
            (0.0, 0.0, 0.29, 0.082, 0.064),
        ],
        m_bot,
        segs=28,
        subdiv=1,
    )
    # Chic waist belt ring + gold buckle
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.078, minor_radius=0.008, major_segments=28, minor_segments=10, location=(0.0, 0.0, 0.295)
    )
    belt = bpy.context.active_object
    belt.name = "WaistBelt"
    belt.scale = (1.04, 0.80, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    belt.data.polygons.foreach_set("use_smooth", [True] * len(belt.data.polygons))
    belt.data.materials.append(m_acc)

    export_glb("mannequin_boutique_bust.glb")


def build_female_fashion_glb():
    """Photo 5 & 1: Full-body porcelain-white female mannequin (1.70m) with sculpted bob hair & dress/skirt."""
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_chrome = make_pbr_mat("Mat_BaseChrome", (0.84, 0.87, 0.91, 1.0), rough=0.14, metal=0.88)
    m_body = make_pbr_mat("Mat_MannequinBody", (0.96, 0.94, 0.92, 1.0), rough=0.18, coat=0.78, coat_rough=0.10)
    m_top = make_pbr_mat("Mat_GarmentTop", (0.86, 0.14, 0.22, 1.0), rough=0.58, sheen=0.45)
    m_bot = make_pbr_mat("Mat_GarmentBottom", (0.84, 0.12, 0.20, 1.0), rough=0.60, sheen=0.48)
    m_acc = make_pbr_mat("Mat_GarmentAccent", (0.88, 0.74, 0.38, 1.0), rough=0.20, metal=0.90)
    m_shoe = make_pbr_mat("Mat_GarmentShoe", (0.12, 0.12, 0.15, 1.0), rough=0.20, coat=0.72)

    # Rounded square porcelain/steel baseplate
    add_beveled_plate("BasePlate", (0, 0, 0.009), (0.36, 0.36, 0.018), 0.008, m_chrome)

    # Slender sculpted legs (left slightly forward for graceful runway pose)
    add_limb_capsule("ThighL", (0.072, 0.0, 0.86), (0.068, -0.028, 0.47), 0.068, 0.044, m_body)
    add_limb_capsule("CalfL", (0.068, -0.028, 0.47), (0.066, -0.018, 0.06), 0.044, 0.028, m_body)
    add_limb_capsule("ThighR", (-0.072, 0.0, 0.86), (-0.076, 0.012, 0.47), 0.068, 0.044, m_body)
    add_limb_capsule("CalfR", (-0.076, 0.012, 0.47), (-0.074, 0.026, 0.06), 0.044, 0.028, m_body)

    add_shoe("ShoeL", (0.066, -0.018, 0.018), 0.08, True, m_shoe, m_shoe)
    add_shoe("ShoeR", (-0.074, 0.026, 0.018), -0.08, True, m_shoe, m_shoe)

    # Hourglass upper torso / fitted top (Z = 0.96..1.38m)
    add_loft_mesh(
        "FemaleTop",
        [
            (0.0, 0.0, 0.96, 0.118, 0.088),
            (0.0, 0.0, 1.05, 0.098, 0.074),   # Cinched waist
            (0.0, -0.018, 1.19, 0.138, 0.106), # Bust contour
            (0.0, -0.006, 1.32, 0.158, 0.086), # Shoulders
            (0.0, 0.0, 1.37, 0.056, 0.052),    # Collar
        ],
        m_top,
        segs=28,
        subdiv=1,
    )
    # Tailored pleated/A-line skirt (Z = 0.54..0.99m)
    add_loft_mesh(
        "FemaleSkirt",
        [
            (0.0, 0.0, 0.54, 0.215, 0.175),
            (0.0, 0.0, 0.70, 0.182, 0.146),
            (0.0, 0.006, 0.86, 0.156, 0.122),
            (0.0, 0.0, 0.99, 0.112, 0.084),
        ],
        m_bot,
        segs=30,
        subdiv=1,
    )
    # Waist belt accent
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.108, minor_radius=0.010, major_segments=28, minor_segments=10, location=(0.0, 0.0, 0.99)
    )
    belt = bpy.context.active_object
    belt.name = "FemaleBelt"
    belt.scale = (1.04, 0.80, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    belt.data.polygons.foreach_set("use_smooth", [True] * len(belt.data.polygons))
    belt.data.materials.append(m_acc)

    # Graceful slightly-open arms + short sleeves (Photo 5!)
    for sign, label in ((1, "L"), (-1, "R")):
        add_limb_capsule(f"Sleeve{label}", (sign * 0.155, 0.0, 1.31), (sign * 0.192, -0.005, 1.18), 0.048, 0.040, m_top)
        add_limb_capsule(f"UpperArm{label}", (sign * 0.185, -0.005, 1.20), (sign * 0.228, -0.010, 1.02), 0.036, 0.030, m_body)
        add_limb_capsule(f"Forearm{label}", (sign * 0.228, -0.010, 1.02), (sign * 0.275, -0.045, 0.79), 0.029, 0.022, m_body)

    add_sculpted_head_and_cap(1.37, True, m_body, cap_mat=None, with_bob_hair=True)
    export_glb("mannequin_female_fashion.glb")


def build_male_streetwear_glb():
    """Photo 3 & 4: Full-body porcelain/matte-white male fashion mannequin (1.76m) with cap, layered tee/jacket & slim pants."""
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_chrome = make_pbr_mat("Mat_BaseChrome", (0.76, 0.80, 0.85, 1.0), rough=0.20, metal=0.84)
    m_body = make_pbr_mat("Mat_MannequinBody", (0.95, 0.95, 0.96, 1.0), rough=0.22, coat=0.68, coat_rough=0.12)
    m_top = make_pbr_mat("Mat_GarmentTop", (0.58, 0.56, 0.46, 1.0), rough=0.68, sheen=0.42)
    m_inner = make_pbr_mat("Mat_GarmentInner", (0.96, 0.96, 0.97, 1.0), rough=0.72, sheen=0.38)
    m_bot = make_pbr_mat("Mat_GarmentBottom", (0.14, 0.16, 0.20, 1.0), rough=0.76, sheen=0.35)
    m_hat = make_pbr_mat("Mat_GarmentHat", (0.76, 0.66, 0.52, 1.0), rough=0.72, sheen=0.35)
    m_shoe = make_pbr_mat("Mat_GarmentShoe", (0.92, 0.93, 0.95, 1.0), rough=0.38, coat=0.25)

    add_beveled_plate("BasePlate", (0, 0, 0.009), (0.40, 0.38, 0.018), 0.008, m_chrome)

    # Athletic male trousers (slim jogger/chino silhouette) + bare ankles + sneakers
    add_limb_capsule("PantThighL", (0.092, 0.0, 0.90), (0.098, -0.015, 0.49), 0.084, 0.064, m_bot)
    add_limb_capsule("PantCalfL", (0.098, -0.015, 0.49), (0.096, -0.005, 0.16), 0.062, 0.044, m_bot)
    add_limb_capsule("AnkleL", (0.096, -0.005, 0.17), (0.096, -0.005, 0.06), 0.036, 0.032, m_body)

    add_limb_capsule("PantThighR", (-0.092, 0.0, 0.90), (-0.096, 0.012, 0.49), 0.084, 0.064, m_bot)
    add_limb_capsule("PantCalfR", (-0.096, 0.012, 0.49), (-0.094, 0.022, 0.16), 0.062, 0.044, m_bot)
    add_limb_capsule("AnkleR", (-0.094, 0.022, 0.17), (-0.094, 0.022, 0.06), 0.036, 0.032, m_body)

    add_shoe("ShoeL", (0.096, -0.005, 0.018), 0.06, False, m_shoe, m_chrome)
    add_shoe("ShoeR", (-0.094, 0.022, 0.018), -0.06, False, m_shoe, m_chrome)

    # Hip/pelvis pants block
    add_loft_mesh(
        "MalePelvis",
        [
            (0.0, 0.0, 0.82, 0.168, 0.118),
            (0.0, 0.0, 0.96, 0.158, 0.112),
        ],
        m_bot,
        segs=24,
        subdiv=1,
    )

    # Inner crew-neck tee + sculpted outer jacket/overshirt
    add_loft_mesh(
        "MaleInnerTee",
        [
            (0.0, -0.008, 0.95, 0.148, 0.104),
            (0.0, -0.012, 1.18, 0.168, 0.118),
            (0.0, -0.006, 1.38, 0.178, 0.102),
            (0.0, 0.0, 1.43, 0.068, 0.062),
        ],
        m_inner,
        segs=24,
        subdiv=1,
    )
    # Outer styled jacket shell (wraps back & sides cleanly showing inner tee chest strip!)
    add_loft_mesh(
        "MaleJacket",
        [
            (0.0, 0.018, 0.94, 0.172, 0.112),
            (0.0, 0.018, 1.16, 0.186, 0.122),
            (0.0, 0.010, 1.37, 0.202, 0.108),
            (0.0, 0.004, 1.42, 0.076, 0.068),
        ],
        m_top,
        segs=26,
        subdiv=1,
    )

    # Arms with rolled jacket sleeves + relaxed standing hands
    for sign, label in ((1, "L"), (-1, "R")):
        add_limb_capsule(f"Sleeve{label}", (sign * 0.195, 0.0, 1.36), (sign * 0.238, -0.015, 1.10), 0.058, 0.048, m_top)
        add_limb_capsule(f"Forearm{label}", (sign * 0.238, -0.015, 1.10), (sign * 0.232, -0.065, 0.85), 0.038, 0.030, m_body)

    add_sculpted_head_and_cap(1.43, False, m_body, cap_mat=m_hat, with_bob_hair=False)
    export_glb("mannequin_male_streetwear.glb")


def build_sport_runner_glb(is_female: bool):
    """
    Photo 2: Dynamic Charcoal-Black Satin-Clearcoat Running Mannequin (Male & Female)
    in mid-stride running pose, wearing white athletic cap, compression top/sport bra,
    athletic running shorts & sculpted running sneakers on sleek flat black steel base!
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_base = make_pbr_mat("Mat_BaseChrome", (0.14, 0.16, 0.19, 1.0), rough=0.32, metal=0.78)
    m_body = make_pbr_mat("Mat_MannequinBody", (0.11, 0.12, 0.14, 1.0), rough=0.20, metal=0.08, coat=0.78, coat_rough=0.14)
    m_top = make_pbr_mat(
        "Mat_GarmentTop",
        (0.98, 0.24, 0.44, 1.0) if is_female else (0.96, 0.97, 0.99, 1.0),
        rough=0.46,
        sheen=0.38,
    )
    m_bot = make_pbr_mat(
        "Mat_GarmentBottom",
        (0.95, 0.96, 0.98, 1.0) if is_female else (0.68, 0.72, 0.77, 1.0),
        rough=0.58,
        sheen=0.42,
    )
    m_hat = make_pbr_mat("Mat_GarmentHat", (0.96, 0.97, 0.99, 1.0), rough=0.52, sheen=0.30)
    m_shoe = make_pbr_mat(
        "Mat_GarmentShoe",
        (0.96, 0.24, 0.56, 1.0) if is_female else (0.14, 0.15, 0.18, 1.0),
        rough=0.34,
        coat=0.32,
    )
    m_sole = make_pbr_mat(
        "Mat_GarmentAccent",
        (0.96, 0.97, 0.99, 1.0) if is_female else (0.92, 0.18, 0.20, 1.0),
        rough=0.42,
    )

    # Sleek matte-dark steel baseplate + rear calf support strut (Photo 2!)
    add_beveled_plate("BasePlate", (0, 0, 0.008), (0.38, 0.36, 0.016), 0.005, m_base)
    add_limb_capsule("SupportStrut", (0.06, 0.05, 0.016), (0.075, -0.02, 0.30), 0.010, 0.010, m_base, segs=10)

    h_scale = 0.96 if is_female else 1.0
    hip_z = 0.88 * h_scale

    # Dynamic mid-stride running legs (Photo 2!):
    # Left leg planted forward supporting weight; Right leg lifted & bent sharply back in sprint stride!
    l_hip = (0.082 if is_female else 0.090, 0.0, hip_z)
    l_knee = (0.082 if is_female else 0.092, -0.065, 0.48 * h_scale)
    l_ankle = (0.080 if is_female else 0.088, -0.025, 0.07)

    r_hip = (-0.082 if is_female else -0.090, 0.0, hip_z)
    r_knee = (-0.086 if is_female else -0.094, -0.095, 0.54 * h_scale)
    r_ankle = (-0.092 if is_female else -0.100, 0.225, 0.32 * h_scale)

    r_thigh = 0.068 if is_female else 0.076
    r_calf = 0.044 if is_female else 0.050

    add_limb_capsule("ThighL", l_hip, l_knee, r_thigh, r_calf, m_body)
    add_limb_capsule("CalfL", l_knee, l_ankle, r_calf, 0.030, m_body)
    add_limb_capsule("ThighR", r_hip, r_knee, r_thigh, r_calf, m_body)
    add_limb_capsule("CalfR", r_knee, r_ankle, r_calf, 0.030, m_body)

    add_shoe("ShoeL", (l_ankle[0], l_ankle[1], 0.016), 0.04, False, m_shoe, m_sole)
    add_shoe("ShoeR", (r_ankle[0], r_ankle[1] + 0.04, r_ankle[2] - 0.04), -0.04, False, m_shoe, m_sole)

    # Athletic running shorts (sculpted around hips & upper thighs)
    add_loft_mesh(
        "SportShorts",
        [
            (0.0, -0.02, hip_z - 0.20, 0.168 if is_female else 0.176, 0.132),
            (0.0, -0.01, hip_z - 0.08, 0.162 if is_female else 0.168, 0.122),
            (0.0, 0.0, hip_z + 0.07, 0.132 if is_female else 0.148, 0.104),
        ],
        m_bot,
        segs=26,
        subdiv=1,
    )

    if is_female:
        # Toned black-satin exposed midriff + sculpted sports bra (Photo 2 Right!)
        add_loft_mesh(
            "FemaleMidriff",
            [
                (0.0, 0.0, hip_z + 0.05, 0.122, 0.094),
                (0.0, -0.004, hip_z + 0.16, 0.106, 0.082),
                (0.0, -0.008, hip_z + 0.25, 0.118, 0.090),
            ],
            m_body,
            segs=24,
            subdiv=1,
        )
        add_loft_mesh(
            "FemaleSportBra",
            [
                (0.0, -0.010, hip_z + 0.24, 0.122, 0.094),
                (0.0, -0.024, hip_z + 0.34, 0.140, 0.112),
                (0.0, -0.012, hip_z + 0.43, 0.148, 0.092),
            ],
            m_top,
            segs=26,
            subdiv=1,
        )
        # Exposed black-satin upper chest & shoulders above sports bra
        add_loft_mesh(
            "FemaleUpperChest",
            [
                (0.0, -0.008, hip_z + 0.41, 0.146, 0.086),
                (0.0, -0.004, hip_z + 0.49, 0.156, 0.082),
                (0.0, 0.0, hip_z + 0.53, 0.054, 0.050),
            ],
            m_body,
            segs=24,
            subdiv=1,
        )
    else:
        # Athletic fitted white compression tee (Photo 2 Left!)
        add_loft_mesh(
            "MaleCompressionTop",
            [
                (0.0, -0.004, hip_z + 0.02, 0.148, 0.106),
                (0.0, -0.010, hip_z + 0.22, 0.164, 0.118),
                (0.0, -0.016, hip_z + 0.38, 0.188, 0.126),
                (0.0, -0.006, hip_z + 0.50, 0.198, 0.104),
                (0.0, 0.0, hip_z + 0.55, 0.066, 0.062),
            ],
            m_top,
            segs=28,
            subdiv=1,
        )

    # Dynamic bent running arms (elbows bent ~95 deg in energetic sprint form!)
    sh_z = hip_z + (0.47 if is_female else 0.49)
    sh_x = 0.165 if is_female else 0.195
    # Left arm swinging slightly back, Right arm driving forward across torso
    l_sh = (sh_x, 0.0, sh_z)
    l_el = (sh_x + 0.06, 0.08, sh_z - 0.24)
    l_ha = (sh_x + 0.02, -0.14, sh_z - 0.18)

    r_sh = (-sh_x, 0.0, sh_z)
    r_el = (-sh_x - 0.06, -0.06, sh_z - 0.24)
    r_ha = (-sh_x + 0.05, -0.26, sh_z - 0.12)

    arm_r = 0.036 if is_female else 0.044
    if not is_female:
        # Short compression sleeves on male runner
        l_mid = Vector(l_sh).lerp(Vector(l_el), 0.55)
        r_mid = Vector(r_sh).lerp(Vector(r_el), 0.55)
        add_limb_capsule("SleeveL", l_sh, l_mid, 0.054, 0.048, m_top)
        add_limb_capsule("SleeveR", r_sh, r_mid, 0.054, 0.048, m_top)

    add_limb_capsule("UpperArmL", l_sh, l_el, arm_r, arm_r * 0.84, m_body)
    add_limb_capsule("ForearmL", l_el, l_ha, arm_r * 0.82, arm_r * 0.64, m_body)
    add_limb_capsule("UpperArmR", r_sh, r_el, arm_r, arm_r * 0.84, m_body)
    add_limb_capsule("ForearmR", r_el, r_ha, arm_r * 0.82, arm_r * 0.64, m_body)

    add_sculpted_head_and_cap(hip_z + (0.53 if is_female else 0.55), is_female, m_body, cap_mat=m_hat)
    export_glb("mannequin_sport_runner_female.glb" if is_female else "mannequin_sport_runner_male.glb")


def main():
    build_boutique_bust_glb()
    build_female_fashion_glb()
    build_male_streetwear_glb()
    build_sport_runner_glb(is_female=False)
    build_sport_runner_glb(is_female=True)
    print("ALL_5_CINEMATIC_MANNEQUIN_GLBS_COMPLETE!")


if __name__ == "__main__":
    main()
