"""
Blender 5.3 Headless Batch Script:
Convert all VRM reference models in `public/models/npcs/thamkhao/` (excluding NPC1.vrm)
into cinematic PBR, optimized, fully rigged GLB files in `public/models/npcs/`:
  - NPC2.vrm  -> npc2.glb
  - NPC3.vrm  -> npc3.glb
  - NPC4.vrm  -> npc4.glb
  - NPC5.vrm  -> npc5.glb
  - NPC6.vrm  -> npc6.glb
  - NPC7.vrm  -> npc7.glb
  - NPC8.vrm  -> npc8.glb
  - NPC9.vrm  -> npc9.glb
  - NPC10.vrm -> npc10.glb
  - BaoVe.vrm -> npc_baove.glb

Each model gets:
  - Principled BSDF PBR material upgrade (skin, eyes, hair, cloth, shoes, accessories)
  - Exact face/eye/hair alphaMode patching (MASK cutoff 0.5 for skin/face/hair/cloth/shoes/eyewhite;
    BLEND only for iris/highlight/brow/eyeline overlays -> zero ghost-face artifacts!)
  - Facing alignment (+Z in Three.js), grounded at Z=0, natural human height normalization
  - 1024px WebP texture optimization for fast loading & crisp quality
  - Full intact humanoid skeleton + secondary hair/cloth bones for live 60fps Three.js procedural animation
"""

import json
import math
import os
import shutil
import struct
import bpy
from mathutils import Vector

SRC_DIR = r"d:\Projects\GTA\GTA-Kjjm\public\models\npcs\thamkhao"
OUT_DIR = r"d:\Projects\GTA\GTA-Kjjm\public\models\npcs"
TMP_GLB = r"d:\Projects\GTA\GTA-Kjjm\scripts\_tmp_vrm_batch_import.glb"

TARGETS = [
    ("NPC2.vrm", "npc2.glb", 1.68),
    ("NPC3.vrm", "npc3.glb", 1.65),
    ("NPC4.vrm", "npc4.glb", 1.71),
    ("NPC5.vrm", "npc5.glb", 1.66),
    ("NPC6.vrm", "npc6.glb", 1.64),
    ("NPC7.vrm", "npc7.glb", 1.70),
    ("NPC8.vrm", "npc8.glb", 1.65),
    ("NPC9.vrm", "npc9.glb", 1.69),
    ("NPC10.vrm", "npc10.glb", 1.67),
    ("BaoVe.vrm", "npc_baove.glb", 1.76),
]


def find_image_node(mat):
    if not mat.use_nodes or not mat.node_tree:
        return None
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            return node
    return None


def rebuild_cinematic_pbr_material(mat):
    name_l = mat.name.lower()
    old_tex_node = find_image_node(mat)
    img = old_tex_node.image if old_tex_node else None
    old_blend = getattr(mat, "blend_method", "OPAQUE")

    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    is_eye_overlay = any(k in name_l for k in ("eyehighlight", "eyeiris", "facebrow", "faceeyeline", "eyelash", "eyebrow"))
    is_eye_white = "eyewhite" in name_l or "sclera" in name_l
    is_skin = "skin" in name_l or "face_00" in name_l or "facemouth" in name_l or "body_00" in name_l
    is_hair = "hair" in name_l
    is_shoes = "shoe" in name_l or "boot" in name_l or "sneaker" in name_l
    is_cloth = any(k in name_l for k in ("top", "cloth", "bottom", "skirt", "pant", "jacket", "shirt", "coat", "dress", "acc", "hat", "cap"))

    if is_eye_overlay or is_eye_white:
        bsdf.inputs["Roughness"].default_value = 0.14
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.85
            bsdf.inputs["Coat Roughness"].default_value = 0.06
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 0.12 if "highlight" in name_l else 0.06
    elif is_skin:
        bsdf.inputs["Roughness"].default_value = 0.52
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.36
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 0.055
    elif is_hair:
        bsdf.inputs["Roughness"].default_value = 0.36
        bsdf.inputs["Metallic"].default_value = 0.04
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.54
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.28
            bsdf.inputs["Coat Roughness"].default_value = 0.22
    elif is_shoes:
        bsdf.inputs["Roughness"].default_value = 0.32
        bsdf.inputs["Metallic"].default_value = 0.08
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.38
            bsdf.inputs["Coat Roughness"].default_value = 0.16
    elif is_cloth:
        bsdf.inputs["Roughness"].default_value = 0.72
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Sheen Weight" in bsdf.inputs:
            bsdf.inputs["Sheen Weight"].default_value = 0.35
            bsdf.inputs["Sheen Roughness"].default_value = 0.55
    else:
        bsdf.inputs["Roughness"].default_value = 0.55
        bsdf.inputs["Metallic"].default_value = 0.0

    if img is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.location = (-220, 0)
        tex.image = img
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if "Emission Color" in bsdf.inputs and bsdf.inputs["Emission Strength"].default_value > 0.0:
            links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])

        if is_eye_overlay or old_blend == "BLEND":
            links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            if hasattr(mat, "blend_method"):
                mat.blend_method = "BLEND"
            mat.use_backface_culling = False
        elif is_hair or "body" in name_l or is_cloth or is_shoes or old_blend == "HASHED":
            links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            if hasattr(mat, "blend_method"):
                mat.blend_method = "CLIP"
            if hasattr(mat, "alpha_threshold"):
                mat.alpha_threshold = 0.45
            mat.use_backface_culling = False
        else:
            if hasattr(mat, "blend_method"):
                mat.blend_method = "OPAQUE"


def downscale_large_images(max_dim=1024):
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            continue
        if max(w, h) > max_dim:
            scale = max_dim / float(max(w, h))
            nw = max(64, int(round(w * scale)))
            nh = max(64, int(round(h * scale)))
            try:
                img.scale(nw, nh)
                img.pack()
            except Exception as e:
                print(f"WARN_IMG_SCALE: {img.name}: {e}")


def compute_world_bounds(mesh_objs):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for obj in mesh_objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    return min_v, max_v


def patch_glb_material_alpha_modes(glb_path):
    with open(glb_path, "rb") as f:
        data = f.read()

    magic, version, _total_len = struct.unpack("<4sII", data[:12])
    if magic != b"glTF":
        raise RuntimeError("Invalid GLB magic")

    j_len, j_type = struct.unpack("<I4s", data[12:20])
    j_bytes = data[20 : 20 + j_len]
    bin_chunk = data[20 + j_len :]
    gltf = json.loads(j_bytes.decode("utf-8"))

    blend_keywords = ("eyeiris", "eyehighlight", "facebrow", "faceeyeline", "eyelash", "eyebrow")
    double_sided_keywords = (
        "eyehighlight", "face_00", "facebrow", "faceeyeline",
        "tops", "bottoms", "skirt", "shoes", "hair", "cloth", "coat", "jacket", "acc"
    )

    for mat in gltf.get("materials", []):
        name_l = mat.get("name", "").lower()
        if any(k in name_l for k in blend_keywords):
            mat["alphaMode"] = "BLEND"
            mat.pop("alphaCutoff", None)
        else:
            mat["alphaMode"] = "MASK"
            mat["alphaCutoff"] = 0.5
        mat["doubleSided"] = any(k in name_l for k in double_sided_keywords)

    new_json = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    pad = (4 - (len(new_json) % 4)) % 4
    new_json += b" " * pad
    new_total = 12 + 8 + len(new_json) + len(bin_chunk)

    with open(glb_path, "wb") as f:
        f.write(struct.pack("<4sII", magic, version, new_total))
        f.write(struct.pack("<I4s", len(new_json), j_type))
        f.write(new_json)
        f.write(bin_chunk)


def convert_one(src_name, out_name, target_h):
    src_path = os.path.join(SRC_DIR, src_name)
    out_path = os.path.join(OUT_DIR, out_name)
    if not os.path.exists(src_path):
        print(f"SKIP_MISSING: {src_path}")
        return

    shutil.copyfile(src_path, TMP_GLB)
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=TMP_GLB)
    finally:
        if os.path.exists(TMP_GLB):
            os.remove(TMP_GLB)

    arm_obj = None
    mesh_objs = []
    stray_objs = []
    for obj in list(bpy.data.objects):
        if obj.type == "ARMATURE":
            arm_obj = obj
        elif obj.type == "MESH":
            if obj.name.lower().startswith("icosphere"):
                stray_objs.append(obj)
            else:
                mesh_objs.append(obj)

    for obj in stray_objs:
        bpy.data.objects.remove(obj, do_unlink=True)

    if not arm_obj or not mesh_objs:
        raise RuntimeError(f"Missing armature/meshes in {src_name} (arm={arm_obj}, meshes={len(mesh_objs)})")

    # Facing check: compare Face mesh Y vs Head bone Y; rotate 180 deg Z if facing +Y in Blender
    face_obj = next((m for m in mesh_objs if "face" in m.name.lower()), None)
    head_bone = arm_obj.data.bones.get("J_Bip_C_Head")
    if face_obj and head_bone:
        head_world = arm_obj.matrix_world @ head_bone.head_local
        face_center = sum((face_obj.matrix_world @ Vector(c) for c in face_obj.bound_box), Vector()) / 8.0
        if (face_center.y - head_world.y) > 0.0:
            arm_obj.rotation_euler[2] += math.pi
            bpy.context.view_layer.update()

    # Scale to target height & ground cleanly at Z = 0
    bpy.context.view_layer.update()
    min_v, max_v = compute_world_bounds(mesh_objs)
    cur_h = max(0.01, max_v.z - min_v.z)
    sf = target_h / cur_h
    arm_obj.scale = (arm_obj.scale.x * sf, arm_obj.scale.y * sf, arm_obj.scale.z * sf)
    bpy.context.view_layer.update()

    min_v, max_v = compute_world_bounds(mesh_objs)
    arm_obj.location.x -= (min_v.x + max_v.x) * 0.5
    arm_obj.location.y -= (min_v.y + max_v.y) * 0.5
    arm_obj.location.z -= min_v.z
    bpy.context.view_layer.update()

    for m in mesh_objs:
        if m.data and hasattr(m.data, "polygons"):
            m.data.polygons.foreach_set("use_smooth", [True] * len(m.data.polygons))
            m.data.update()

    for mat in bpy.data.materials:
        rebuild_cinematic_pbr_material(mat)

    downscale_large_images(max_dim=1024)

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for m in mesh_objs:
        m.select_set(True)
    for obj in bpy.data.objects:
        if obj.parent == arm_obj:
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=False,
        export_skins=True,
        export_morph=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=85,
        export_draco_mesh_compression_enable=False,
    )

    patch_glb_material_alpha_modes(out_path)

    min_v, max_v = compute_world_bounds(mesh_objs)
    out_kb = os.path.getsize(out_path) / 1024.0
    print(
        f"OK: {src_name} -> {out_name} | h={max_v.z - min_v.z:.2f}m | "
        f"bones={len(arm_obj.data.bones)} | mats={len(bpy.data.materials)} | size={out_kb:.0f} KB"
    )


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for src_name, out_name, target_h in TARGETS:
        convert_one(src_name, out_name, target_h)
    print("ALL_THAMKHAO_NPCS_DONE")


if __name__ == "__main__":
    main()
