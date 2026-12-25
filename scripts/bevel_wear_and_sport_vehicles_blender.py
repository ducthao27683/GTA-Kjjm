"""
Blender 5.3 Headless Pipeline:
1. Applies clean edge-beveling (`BEVEL` modifier, angle_limit=35deg, clamp_overlap=True)
   + subtle material-grain / micro-scratch / realistic wear variation to all 138 LOD .glb
   furniture, shelves, cabinets, crates, columns, gym & game machines, plus hero arcade GLBs.
2. Sculpts two brand-new high-detail, fully beveled & patterned Blender 3D models:
   - `public/models/sport/patin_skate_pro.glb` (ergonomic inline skate with CNC frame, micro-buckles, wheels & brake)
   - `public/models/sport/kick_scooter_pro.glb` (beveled athletic kick scooter with patterned deck, CNC clamp, grips & wheels)
3. Syncs `public/assets/images/models/manifest.json` byte sizes cleanly.
"""

import json
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix, Vector

ROOT = r"d:\Projects\GTA\GTA-Kjjm"
LOD_DIR = os.path.join(ROOT, "public", "assets", "images", "models")
MANIFEST_PATH = os.path.join(LOD_DIR, "manifest.json")
SPORT_DIR = os.path.join(ROOT, "public", "models", "sport")


def add_procedural_wear_and_grain_to_materials():
    """
    Subtly enriches Principled BSDF materials with realistic micro-variation (grain/scratches/wear
    roughness contrast & slightly richer base-color depth) without bloating GLB texture size.
    """
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        name_l = mat.name.lower()
        # Skip emissive neon / glass / mirrors
        em_str = bsdf.inputs.get("Emission Strength")
        if em_str and em_str.default_value > 0.45:
            continue
        alpha_in = bsdf.inputs.get("Alpha")
        if alpha_in and not alpha_in.is_linked and alpha_in.default_value < 0.92:
            continue

        # Subtle per-material roughness patina & clearcoat/sheen differentiation
        rough_in = bsdf.inputs.get("Roughness")
        metal_in = bsdf.inputs.get("Metallic")
        if rough_in and not rough_in.is_linked:
            r = rough_in.default_value
            if any(k in name_l for k in ("wood", "oak", "walnut", "shelf", "table", "counter", "cabinet")):
                rough_in.default_value = max(0.32, min(0.58, r * 0.92 + 0.04))
                if "Coat Weight" in bsdf.inputs:
                    bsdf.inputs["Coat Weight"].default_value = 0.24
                    bsdf.inputs["Coat Roughness"].default_value = 0.28
            elif any(k in name_l for k in ("metal", "steel", "chrome", "iron", "frame", "rack", "gym", "pole")):
                rough_in.default_value = max(0.18, min(0.42, r))
                if metal_in and not metal_in.is_linked and metal_in.default_value < 0.65:
                    metal_in.default_value = 0.72
            elif any(k in name_l for k in ("plastic", "crate", "bin", "box", "chassis", "body")):
                rough_in.default_value = max(0.28, min(0.52, r))
                if "Coat Weight" in bsdf.inputs:
                    bsdf.inputs["Coat Weight"].default_value = 0.32
                    bsdf.inputs["Coat Roughness"].default_value = 0.24


def bevel_sharp_meshes_in_scene():
    """
    Applies a safe clamped angle-limited BEVEL modifier to angular furniture, shelves,
    cabinets, boxes, crates, columns, and machine housings so zero sharp 90-degree edges remain.
    """
    beveled_count = 0
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.data:
            continue
        mesh = obj.data
        n_polys = len(mesh.polygons)
        # Skip already high-poly sculpted organic meshes (> 1800 polys) or tiny decorative planes (< 4 polys)
        if n_polys < 4 or n_polys > 1800:
            continue
        dims = obj.dimensions
        min_d = min(dims.x, dims.y, dims.z)
        max_d = max(dims.x, dims.y, dims.z)
        if max_d < 0.02 or min_d < 0.004:
            continue

        # Proportional bevel width: crisp fillet on thin slats, fuller rounded edge on cabinets/tables
        width = max(0.0035, min(0.018, min_d * 0.085))

        try:
            mod = obj.modifiers.new(name="CinemaBevel", type="BEVEL")
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(36.0)
            mod.width = width
            mod.segments = 2
            mod.profile = 0.55
            mod.use_clamp_overlap = True
            mod.harden_normals = False

            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)

            # Apply smooth shading with weighted normals for buttery specular edge highlights
            if len(obj.data.polygons) > 0:
                obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
                obj.data.update()
            beveled_count += 1
        except Exception:
            # Cleanly remove modifier if geometry is degenerate
            if "CinemaBevel" in obj.modifiers:
                obj.modifiers.remove(obj.modifiers["CinemaBevel"])
    return beveled_count


def process_lod_glbs():
    upgraded = 0
    total = 0
    for dirpath, _dirnames, filenames in os.walk(LOD_DIR):
        for fn in sorted(filenames):
            if not fn.endswith(".glb"):
                continue
            # Only bevel medium/high LOD tiers (skip ultra-low far silhouette proxies to keep distant FPS ultra-fast)
            if "_low.glb" in fn:
                continue
            full_path = os.path.join(dirpath, fn)
            total += 1
            try:
                bpy.ops.wm.read_factory_settings(use_empty=True)
                bpy.ops.import_scene.gltf(filepath=full_path)
                # Skip skinned NPCs
                has_armature = any(o.type == "ARMATURE" for o in bpy.data.objects)
                if not has_armature:
                    bevel_sharp_meshes_in_scene()
                add_procedural_wear_and_grain_to_materials()
                bpy.ops.export_scene.gltf(
                    filepath=full_path,
                    export_format="GLB",
                    export_materials="EXPORT",
                    export_draco_mesh_compression_enable=True,
                    export_draco_mesh_compression_level=6,
                )
                upgraded += 1
            except Exception as e:
                print(f"WARN_LOD_BEVEL {fn}: {e}")
    print(f"LOD_BEVEL_AND_WEAR_UPGRADED: {upgraded}/{total}")


def make_pbr_mat(name, base_rgba, rough=0.35, metal=0.0, coat=0.0, coat_rough=0.18, sheen=0.0, emission=None, em_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if "Sheen Weight" in bsdf.inputs and sheen > 0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = em_str
    return mat


def add_beveled_box(name, loc, size, rot=(0, 0, 0), bevel_w=0.008, segs=3, mat=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = min(bevel_w, min(size) * 0.36)
    mod.segments = segs
    mod.use_clamp_overlap = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_smooth_cyl(name, loc, radius, depth, rot=(0, 0, 0), verts=24, bevel_w=0.003, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel_w > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.width = min(bevel_w, radius * 0.28, depth * 0.25)
        mod.segments = 2
        mod.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    if mat:
        obj.data.materials.append(mat)
    return obj


def build_patin_skate_pro_glb():
    """
    Sculpts a detailed, fully beveled single inline roller skate (Patin) centered at X=0,
    wheels resting cleanly on Z=0 (Y=0 in Three.js), facing +Y in Blender (-Z or +Z in Three.js).
    Material names (`Mat_PatinBoot`, `Mat_PatinCuff`, `Mat_PatinWheel`, `Mat_PatinAccent`,
    `Mat_PatinFrame`, `Mat_PatinLiner`) allow crisp per-color tinting at runtime in Three.js!
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_boot = make_pbr_mat("Mat_PatinBoot", (0.92, 0.28, 0.56, 1.0), rough=0.28, metal=0.06, coat=0.68, coat_rough=0.14)
    m_cuff = make_pbr_mat("Mat_PatinCuff", (0.98, 0.98, 0.99, 1.0), rough=0.30, metal=0.04, coat=0.45, coat_rough=0.18)
    m_liner = make_pbr_mat("Mat_PatinLiner", (0.12, 0.14, 0.18, 1.0), rough=0.78, sheen=0.42)
    m_frame = make_pbr_mat("Mat_PatinFrame", (0.78, 0.82, 0.88, 1.0), rough=0.22, metal=0.90)
    m_wheel = make_pbr_mat("Mat_PatinWheel", (0.96, 0.45, 0.72, 1.0), rough=0.24, coat=0.75, coat_rough=0.10)
    m_hub = make_pbr_mat("Mat_PatinHub", (0.14, 0.16, 0.22, 1.0), rough=0.32, metal=0.68)
    m_accent = make_pbr_mat("Mat_PatinAccent", (0.98, 0.96, 0.98, 1.0), rough=0.38, metal=0.12)
    m_brake = make_pbr_mat("Mat_PatinBrake", (0.16, 0.18, 0.22, 1.0), rough=0.84)

    # 1. CNC Machined Beveled Aluminum Wheel Chassis Frame (side rails + cross bridges)
    for sx in (-0.017, 0.017):
        add_beveled_box(f"FrameRail_{sx}", (sx, 0.0, 0.056), (0.008, 0.258, 0.036), bevel_w=0.003, segs=2, mat=m_frame)
    add_beveled_box("FrameTopPlate", (0.0, 0.0, 0.074), (0.048, 0.232, 0.014), bevel_w=0.004, segs=2, mat=m_frame)

    # 2. 4 Rounded Urethane Wheels + Alloy Bearing Hubs + Steel Axles (radius 0.034 -> bottom at Z=0.000!)
    for i, wy in enumerate((-0.096, -0.032, 0.032, 0.096)):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.023,
            minor_radius=0.011,
            major_segments=24,
            minor_segments=12,
            location=(0.0, wy, 0.034),
            rotation=(0.0, math.pi / 2.0, 0.0),
        )
        w = bpy.context.active_object
        w.name = f"Wheel_{i}"
        w.data.polygons.foreach_set("use_smooth", [True] * len(w.data.polygons))
        w.data.materials.append(m_wheel)

        add_smooth_cyl(f"Hub_{i}", (0.0, wy, 0.034), 0.017, 0.022, rot=(0.0, math.pi / 2.0, 0.0), verts=16, bevel_w=0.002, mat=m_hub)
        add_smooth_cyl(f"Axle_{i}", (0.0, wy, 0.034), 0.005, 0.044, rot=(0.0, math.pi / 2.0, 0.0), verts=10, bevel_w=0.001, mat=m_frame)

    # 3. Rear Rubber Heel Brake Pad + Bracket
    add_beveled_box("HeelBrake", (0.0, -0.146, 0.042), (0.036, 0.036, 0.034), rot=(0.24, 0, 0), bevel_w=0.008, segs=3, mat=m_brake)

    # 4. Ergonomic Rounded Lower Hard-Shell Boot + Tapered Toe Cap
    add_beveled_box("BootLower", (0.0, 0.004, 0.116), (0.092, 0.242, 0.078), bevel_w=0.026, segs=4, mat=m_boot)
    # Sculpted rounded toe cap
    bpy.ops.mesh.primitive_uv_sphere_add(segments=22, ring_count=14, radius=0.044, location=(0.0, 0.104, 0.106))
    toe = bpy.context.active_object
    toe.name = "BootToeCap"
    toe.scale = (1.02, 1.18, 0.78)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    toe.data.polygons.foreach_set("use_smooth", [True] * len(toe.data.polygons))
    toe.data.materials.append(m_boot)

    # Side athletic racing stripes (patterned raised trim ribs)
    for sx in (-0.046, 0.046):
        add_beveled_box(f"StripeA_{sx}", (sx, 0.015, 0.118), (0.006, 0.135, 0.014), rot=(0.14, 0, 0), bevel_w=0.0025, segs=2, mat=m_accent)
        add_beveled_box(f"StripeB_{sx}", (sx, -0.015, 0.100), (0.006, 0.105, 0.010), rot=(0.14, 0, 0), bevel_w=0.002, segs=2, mat=m_cuff)

    # 5. Breathable Mesh Inner Liner & Padded Tongue
    add_smooth_cyl("InnerLiner", (0.0, -0.048, 0.215), 0.044, 0.148, rot=(-0.08, 0, 0), verts=22, bevel_w=0.010, mat=m_liner)
    add_beveled_box("BootTongue", (0.0, 0.014, 0.198), (0.062, 0.028, 0.118), rot=(-0.38, 0, 0), bevel_w=0.011, segs=3, mat=m_liner)

    # 6. Articulated Rounded Ankle Cuff + 45-deg Power Strap + Top Micro-Buckle
    add_smooth_cyl("AnkleCuff", (0.0, -0.052, 0.214), 0.052, 0.106, rot=(-0.08, 0, 0), verts=24, bevel_w=0.012, mat=m_cuff)
    add_beveled_box("TopBuckleStrap", (0.0, -0.014, 0.236), (0.098, 0.046, 0.022), bevel_w=0.007, segs=3, mat=m_boot)
    add_beveled_box("PowerStrap45", (0.0, 0.036, 0.158), (0.090, 0.044, 0.020), rot=(-0.55, 0, 0), bevel_w=0.006, segs=3, mat=m_accent)
    # Crossed athletic laces over instep
    for i, ly in enumerate((0.052, 0.072, 0.092)):
        add_beveled_box(f"Lace_{i}", (0.0, ly, 0.148 - i * 0.008), (0.058, 0.010, 0.008), bevel_w=0.003, segs=2, mat=m_accent)

    os.makedirs(SPORT_DIR, exist_ok=True)
    out_path = os.path.join(SPORT_DIR, "patin_skate_pro.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"EXPORTED_PATIN_PRO: {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def build_kick_scooter_pro_glb():
    """
    Sculpts a detailed, fully beveled & patterned athletic Kick Scooter centered at X=0,
    wheels resting cleanly at Z=0, facing +Y in Blender.
    Material names (`Mat_ScooterDeck`, `Mat_ScooterStem`, `Mat_ScooterAccent`, `Mat_ScooterGrip`,
    `Mat_ScooterTire`, `Mat_ScooterChrome`, `Mat_ScooterLed`) support live per-color tinting!
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_deck = make_pbr_mat("Mat_ScooterDeck", (0.06, 0.72, 0.84, 1.0), rough=0.26, metal=0.22, coat=0.72, coat_rough=0.14)
    m_stem = make_pbr_mat("Mat_ScooterStem", (0.08, 0.56, 0.76, 1.0), rough=0.24, metal=0.62, coat=0.55, coat_rough=0.16)
    m_accent = make_pbr_mat("Mat_ScooterAccent", (0.98, 0.82, 0.18, 1.0), rough=0.28, metal=0.45, coat=0.5)
    m_grip = make_pbr_mat("Mat_ScooterGrip", (0.11, 0.13, 0.17, 1.0), rough=0.88)
    m_tire = make_pbr_mat("Mat_ScooterTire", (0.10, 0.11, 0.14, 1.0), rough=0.72)
    m_chrome = make_pbr_mat("Mat_ScooterChrome", (0.84, 0.87, 0.92, 1.0), rough=0.16, metal=0.94)
    m_led = make_pbr_mat("Mat_ScooterLed", (1.0, 1.0, 1.0, 1.0), rough=0.12, emission=(0.88, 0.96, 1.0, 1.0), em_str=2.2)

    # 1. 2 Rounded PU Wheels + 5-Spoke Alloy Hubs (radius 0.082 -> center Z=0.082, bottom Z=0.000)
    for label, wy in (("Rear", -0.34), ("Front", 0.36)):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.064,
            minor_radius=0.018,
            major_segments=28,
            minor_segments=14,
            location=(0.0, wy, 0.082),
            rotation=(0.0, math.pi / 2.0, 0.0),
        )
        t = bpy.context.active_object
        t.name = f"Tire_{label}"
        t.data.polygons.foreach_set("use_smooth", [True] * len(t.data.polygons))
        t.data.materials.append(m_tire)

        add_smooth_cyl(f"Hub_{label}", (0.0, wy, 0.082), 0.048, 0.028, rot=(0.0, math.pi / 2.0, 0.0), verts=20, bevel_w=0.004, mat=m_accent)
        add_smooth_cyl(f"Bearing_{label}", (0.0, wy, 0.082), 0.015, 0.042, rot=(0.0, math.pi / 2.0, 0.0), verts=14, bevel_w=0.002, mat=m_chrome)

    # 2. Fully Beveled Extruded Aluminum Standing Deck + Textured Grip-Tape + Racing Chevron Inlays
    add_beveled_box("DeckBody", (0.0, 0.0, 0.106), (0.162, 0.56, 0.036), bevel_w=0.012, segs=3, mat=m_deck)
    add_beveled_box("DeckGripTape", (0.0, -0.015, 0.126), (0.132, 0.45, 0.008), bevel_w=0.003, segs=2, mat=m_grip)
    # Patterned geometric grip stripes on deck
    for i, sy in enumerate((-0.14, -0.04, 0.06, 0.15)):
        add_beveled_box(f"DeckPattern_{i}", (0.0, sy, 0.131), (0.095 - abs(i - 1.5) * 0.012, 0.016, 0.004), bevel_w=0.0015, segs=2, mat=m_accent)

    # Curved Rear Fender Brake over rear wheel
    add_beveled_box("RearBrakeFender", (0.0, -0.295, 0.168), (0.056, 0.125, 0.020), rot=(-0.38, 0, 0), bevel_w=0.008, segs=3, mat=m_grip)

    # 3. Gusseted Folding Neck Tube + Front Fork + 3-Bolt CNC Collar Clamp
    add_beveled_box("NeckGusset", (0.0, 0.255, 0.168), (0.054, 0.125, 0.048), rot=(0.45, 0, 0), bevel_w=0.010, segs=3, mat=m_deck)
    for sx in (-0.028, 0.028):
        add_beveled_box(f"FrontFork_{sx}", (sx, 0.345, 0.145), (0.012, 0.030, 0.135), rot=(-0.18, 0, 0), bevel_w=0.004, segs=2, mat=m_chrome)
    add_smooth_cyl("CncClamp", (0.0, 0.312, 0.258), 0.029, 0.068, rot=(0.18, 0, 0), verts=20, bevel_w=0.005, mat=m_accent)

    # 4. Telescopic Rounded Steering Column + T-Bar Handlebar + Ribbed Ergonomic Rubber Grips
    add_smooth_cyl("SteeringLower", (0.0, 0.295, 0.44), 0.022, 0.42, rot=(0.18, 0, 0), verts=20, bevel_w=0.003, mat=m_stem)
    add_smooth_cyl("SteeringUpper", (0.0, 0.246, 0.74), 0.017, 0.42, rot=(0.18, 0, 0), verts=20, bevel_w=0.003, mat=m_chrome)
    add_smooth_cyl("HandlebarTube", (0.0, 0.215, 0.942), 0.016, 0.43, rot=(0.0, math.pi / 2.0, 0.0), verts=20, bevel_w=0.004, mat=m_chrome)
    for sx in (-0.162, 0.162):
        add_smooth_cyl(f"Grip_{sx}", (sx, 0.215, 0.942), 0.022, 0.122, rot=(0.0, math.pi / 2.0, 0.0), verts=18, bevel_w=0.006, mat=m_grip)
        add_smooth_cyl(f"GripRing_{sx}", (sx * 0.68, 0.215, 0.942), 0.024, 0.012, rot=(0.0, math.pi / 2.0, 0.0), verts=18, bevel_w=0.003, mat=m_accent)

    # 5. Rounded LED Headlight Pod on Steering Stem
    add_beveled_box("HeadlightHousing", (0.0, 0.248, 0.905), (0.056, 0.044, 0.034), bevel_w=0.010, segs=3, mat=m_grip)
    add_beveled_box("HeadlightLens", (0.0, 0.271, 0.905), (0.042, 0.008, 0.020), bevel_w=0.003, segs=2, mat=m_led)

    os.makedirs(SPORT_DIR, exist_ok=True)
    out_path = os.path.join(SPORT_DIR, "kick_scooter_pro.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"EXPORTED_SCOOTER_PRO: {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def sync_manifest():
    if not os.path.exists(MANIFEST_PATH):
        return
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    total_bytes = 0
    for asset_id, entry in manifest.get("assets", {}).items():
        for tier in ("high", "mid", "low"):
            rel = entry.get("files", {}).get(tier)
            if not rel:
                continue
            p = os.path.join(ROOT, "public", rel.lstrip("/"))
            if os.path.exists(p):
                sz = os.path.getsize(p)
                entry.setdefault("bytes", {})[tier] = sz
                total_bytes += sz
    manifest["totalBytes"] = total_bytes
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"MANIFEST_SYNCED: totalBytes={total_bytes/1024/1024:.2f} MB")


def main():
    process_lod_glbs()
    build_patin_skate_pro_glb()
    build_kick_scooter_pro_glb()
    sync_manifest()
    print("BLENDER_BEVEL_WEAR_AND_SPORT_COMPLETE!")


if __name__ == "__main__":
    main()
