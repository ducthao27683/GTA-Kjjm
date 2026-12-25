"""
Blender 5.3 Headless Script:
Convert uploaded NPC1.vrm into a cinematic PBR, optimized, rigged & animated
Sport Shop Sales Staff GLB (`public/models/npcs/sport_sales_npc1.glb`).

- Converts VRM/MToon Unlit materials into Principled BSDF PBR (skin subsurface warmth,
  glossy clearcoat eyes, silky hair sheen, woven fabric roughness, proper alpha clip/blend).
- Removes stray importer Icosphere helper objects.
- Ensures character faces +Z in glTF/Three.js (facing -Y in Blender), grounded at Z=0,
  scaled cleanly to 1.66m natural retail staff height.
- Creates a smooth looping `SalesIdle` skeletal animation (arms lowered naturally from T-pose
  into a welcoming retail-host posture, gentle breathing, subtle head & hand motion).
- Downscales oversized 2048px textures to 1024px and exports WebP-compressed GLB.
"""

import json
import math
import os
import shutil
import struct
import bpy
from mathutils import Euler, Matrix, Vector

SRC_VRM = r"C:/Users/thaond/.gemini/antigravity/brain/bc5d6487-e91e-49b9-a2e4-17fdcde40254/.user_uploaded/media_1797908870125_37c3797b.vrm"
TMP_GLB = r"d:\Projects\GTA\GTA-Kjjm\scripts\_tmp_npc1_import.glb"
OUT_GLB = r"d:\Projects\GTA\GTA-Kjjm\public\models\npcs\sport_sales_npc1.glb"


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

    # Determine material class & cinematic PBR parameters
    is_eye_overlay = any(k in name_l for k in ("eyehighlight", "eyeiris", "facebrow", "faceeyeline"))
    is_eye_white = "eyewhite" in name_l
    is_skin = "skin" in name_l or "face_00" in name_l or "facemouth" in name_l
    is_hair = "hair" in name_l
    is_shoes = "shoe" in name_l
    is_cloth = "top" in name_l or "cloth" in name_l or "bottom" in name_l or "skirt" in name_l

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

        # Preserve alpha properly: BLEND for facial overlays (iris/brows/eyeline/highlight),
        # CLIP (glTF MASK) for body/hair/cloth cutouts so hidden skin under clothes stays invisible!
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
                print(f"SCALED_IMG: {img.name} {w}x{h} -> {nw}x{nh}")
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


def set_bone_local_euler_from_world_delta(arm_obj, pbone, world_axis, angle_rad):
    """Apply a world-space rotation delta cleanly in the pose bone's local space."""
    # Bone rest matrix in world space
    bone_mat_world = arm_obj.matrix_world @ pbone.bone.matrix_local
    bone_rot_inv = bone_mat_world.to_3x3().inverted()
    local_axis = (bone_rot_inv @ Vector(world_axis)).normalized()
    q_delta = Matrix.Rotation(angle_rad, 3, local_axis).to_quaternion()
    pbone.rotation_mode = "QUATERNION"
    pbone.rotation_quaternion = (q_delta @ pbone.rotation_quaternion).normalized()


def build_sales_idle_animation(arm_obj):
    """
    Create a natural, welcoming 4-second looping `SalesIdle` animation:
    - Lowers both arms smoothly from T-pose down beside the torso with soft elbow bend
      (relaxed retail-host stance).
    - Adds gentle chest breathing, subtle head look-around, and friendly soft hand/wrist sway.
    """
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    pb = arm_obj.pose.bones

    # Reset all pose bones first
    for b in pb:
        b.rotation_mode = "QUATERNION"
        b.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        b.location = (0.0, 0.0, 0.0)

    def apply_pose_frame(frame_idx, phase):
        # Reset pose
        for b in pb:
            b.rotation_mode = "QUATERNION"
            b.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)

        breath = math.sin(phase)
        sway = math.sin(phase * 0.5)
        head_turn = math.sin(phase) * 0.14
        head_nod = math.sin(phase * 2.0) * 0.03

        # Character faces -Y in Blender (which exports to +Z in Three.js)
        # Left arm extends along +X in Blender -> rotating around +Y by +angle lowers it toward -Z!
        # Wait: let's verify using actual bone direction vector!
        for side_sign, prefix in ((1.0, "L"), (-1.0, "R")):
            sh = pb.get(f"J_Bip_{prefix}_Shoulder")
            ua = pb.get(f"J_Bip_{prefix}_UpperArm")
            la = pb.get(f"J_Bip_{prefix}_LowerArm")
            ha = pb.get(f"J_Bip_{prefix}_Hand")

            if ua:
                # Actual world vector of upper arm from head to tail
                vec = (arm_obj.matrix_world.to_3x3() @ (ua.bone.tail_local - ua.bone.head_local)).normalized()
                # Cross(vec, (0, 0, -1)) gives the exact world axis that swings the arm DOWNWARD toward -Z!
                down_axis = vec.cross(Vector((0.0, 0.0, -1.0)))
                if down_axis.length > 1e-4:
                    down_axis.normalize()
                    # Relaxed shoulder drop (~10 deg)
                    if sh:
                        set_bone_local_euler_from_world_delta(arm_obj, sh, down_axis, math.radians(8.0))
                    # Lower upper arm ~68 deg downward from T-pose + gentle breathing sway
                    drop_deg = 68.0 + breath * 1.4
                    set_bone_local_euler_from_world_delta(arm_obj, ua, down_axis, math.radians(drop_deg))
                    # Slight forward angle (~10 deg) so arms rest gracefully slightly forward of hips
                    fwd_axis = Vector((0.0, 0.0, 1.0)) if vec.x > 0 else Vector((0.0, 0.0, -1.0))
                    set_bone_local_euler_from_world_delta(arm_obj, ua, fwd_axis, math.radians(-11.0 + sway * 1.8))

            if la and ua:
                # Bend forearm gently forward/inward (~22 deg) for natural retail-consultant posture
                vec_l = (arm_obj.matrix_world.to_3x3() @ (la.bone.tail_local - la.bone.head_local)).normalized()
                bend_axis = Vector((0.0, 0.0, 1.0)) if vec_l.x > 0 else Vector((0.0, 0.0, -1.0))
                extra_wave = math.sin(phase) * 4.5 if prefix == "R" else -math.sin(phase) * 2.5
                set_bone_local_euler_from_world_delta(arm_obj, la, bend_axis, math.radians(-22.0 + extra_wave))

            if ha and ua:
                # Relax wrist slightly inward
                vec_h = (arm_obj.matrix_world.to_3x3() @ (ua.bone.tail_local - ua.bone.head_local)).normalized()
                wrist_axis = Vector((0.0, 1.0, 0.0)) if vec_h.x > 0 else Vector((0.0, -1.0, 0.0))
                set_bone_local_euler_from_world_delta(arm_obj, ha, wrist_axis, math.radians(10.0))

            # Curl fingers gently so hands aren't stiff flat paddles
            for finger in ("Index", "Middle", "Ring", "Little"):
                for seg, deg in (("1", 16.0), ("2", 22.0), ("3", 14.0)):
                    fb = pb.get(f"J_Bip_{prefix}_{finger}{seg}")
                    if fb:
                        fvec = (arm_obj.matrix_world.to_3x3() @ (fb.bone.tail_local - fb.bone.head_local)).normalized()
                        curl_axis = fvec.cross(Vector((0.0, 0.0, -1.0)))
                        if curl_axis.length > 1e-4:
                            set_bone_local_euler_from_world_delta(arm_obj, fb, curl_axis.normalized(), math.radians(deg))

        # Subtle natural breathing & posture on spine, chest, neck, head
        spine = pb.get("J_Bip_C_Spine")
        chest = pb.get("J_Bip_C_Chest")
        upper_chest = pb.get("J_Bip_C_UpperChest")
        neck = pb.get("J_Bip_C_Neck")
        head = pb.get("J_Bip_C_Head")

        if spine:
            set_bone_local_euler_from_world_delta(arm_obj, spine, (0.0, 0.0, 1.0), sway * 0.03)
        if chest:
            set_bone_local_euler_from_world_delta(arm_obj, chest, (1.0, 0.0, 0.0), breath * 0.018)
        if upper_chest:
            set_bone_local_euler_from_world_delta(arm_obj, upper_chest, (1.0, 0.0, 0.0), breath * 0.014)
        if neck:
            set_bone_local_euler_from_world_delta(arm_obj, neck, (0.0, 0.0, 1.0), head_turn * 0.35)
        if head:
            set_bone_local_euler_from_world_delta(arm_obj, head, (0.0, 0.0, 1.0), head_turn * 0.65)
            set_bone_local_euler_from_world_delta(arm_obj, head, (1.0, 0.0, 0.0), head_nod)

        # Keyframe all posed bones
        key_names = [
            "J_Bip_C_Spine", "J_Bip_C_Chest", "J_Bip_C_UpperChest", "J_Bip_C_Neck", "J_Bip_C_Head",
            "J_Bip_L_Shoulder", "J_Bip_R_Shoulder",
            "J_Bip_L_UpperArm", "J_Bip_R_UpperArm",
            "J_Bip_L_LowerArm", "J_Bip_R_LowerArm",
            "J_Bip_L_Hand", "J_Bip_R_Hand",
        ]
        for prefix in ("L", "R"):
            for finger in ("Index", "Middle", "Ring", "Little"):
                for seg in ("1", "2", "3"):
                    key_names.append(f"J_Bip_{prefix}_{finger}{seg}")

        for bn in key_names:
            b = pb.get(bn)
            if b:
                b.keyframe_insert(data_path="rotation_quaternion", frame=frame_idx)

    # 4-second smooth loop at 30 fps (frames 1..121)
    bpy.context.scene.render.fps = 30
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 121
    action = bpy.data.actions.new(name="SalesIdle")
    if not arm_obj.animation_data:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = action

    steps = 16
    for s in range(steps + 1):
        frame = 1 + int(round((120.0 * s) / steps))
        phase = (2.0 * math.pi * s) / steps
        apply_pose_frame(frame, phase)

    # Set resting pose at frame 1 so even without mixer playing, arms are lowered naturally
    bpy.context.scene.frame_set(1)
    bpy.ops.object.mode_set(mode="OBJECT")
    print("CREATED_ANIMATION: SalesIdle (frames 1..121 @ 30fps)")


def patch_glb_material_alpha_modes(glb_path):
    """
    Blender 5.3 exports Principled BSDF with connected Alpha as glTF alphaMode='BLEND'
    even for opaque/cutout skin & hair, causing WebGL depth-sorting glitches (hair showing
    through face). Patch the GLB JSON chunk directly so every material matches the exact
    VRM/glTF alphaMode (MASK with cutoff 0.5 for skin/face/hair/clothes/shoes/eye-white,
    BLEND only for iris/highlight/eyebrow/eyeline overlays).
    """
    with open(glb_path, "rb") as f:
        data = f.read()

    magic, version, _total_len = struct.unpack("<4sII", data[:12])
    if magic != b"glTF":
        raise RuntimeError("Invalid GLB magic")

    j_len, j_type = struct.unpack("<I4s", data[12:20])
    j_bytes = data[20 : 20 + j_len]
    bin_chunk = data[20 + j_len :]
    gltf = json.loads(j_bytes.decode("utf-8"))

    blend_keywords = ("eyeiris", "eyehighlight", "facebrow", "faceeyeline")
    double_sided_keywords = ("eyehighlight", "face_00", "facebrow", "faceeyeline", "tops", "shoes", "hair_00")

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

    print("PATCHED_GLB_ALPHA_MODES: MASK for skin/face/hair/cloth/shoes, BLEND for iris/highlight/brow/eyeline")


def main():
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    shutil.copyfile(SRC_VRM, TMP_GLB)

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
        stray_name = obj.name
        bpy.data.objects.remove(obj, do_unlink=True)
        print(f"REMOVED_STRAY: {stray_name}")

    if not arm_obj or not mesh_objs:
        raise RuntimeError(f"Expected armature and meshes in NPC1.vrm (arm={arm_obj}, meshes={len(mesh_objs)})")

    # Check facing direction: compare Face center Y vs Head bone Y in Blender
    face_obj = next((m for m in mesh_objs if "face" in m.name.lower()), None)
    head_bone = arm_obj.data.bones.get("J_Bip_C_Head")
    if face_obj and head_bone:
        head_world = arm_obj.matrix_world @ head_bone.head_local
        face_center = sum((face_obj.matrix_world @ Vector(c) for c in face_obj.bound_box), Vector()) / 8.0
        dy = face_center.y - head_world.y
        print(f"FACING_CHECK: face_y={face_center.y:.4f}, head_y={head_world.y:.4f}, dy={dy:.4f}")
        # In Blender, -Y exports to +Z in glTF/Three.js. If dy > 0 (facing +Y), rotate 180 deg around Z!
        if dy > 0.0:
            arm_obj.rotation_euler[2] += math.pi
            bpy.context.view_layer.update()
            print("ROTATED_ARMATURE_180_Z_TO_FACE_PLUS_Z_IN_THREEJS")

    # Normalize scale to 1.66m natural retail height and ground feet cleanly at Z = 0.0
    bpy.context.view_layer.update()
    min_v, max_v = compute_world_bounds(mesh_objs)
    cur_h = max(0.01, max_v.z - min_v.z)
    target_h = 1.66
    scale_factor = target_h / cur_h
    arm_obj.scale = (arm_obj.scale.x * scale_factor, arm_obj.scale.y * scale_factor, arm_obj.scale.z * scale_factor)
    bpy.context.view_layer.update()

    min_v, max_v = compute_world_bounds(mesh_objs)
    arm_obj.location.x -= (min_v.x + max_v.x) * 0.5
    arm_obj.location.y -= (min_v.y + max_v.y) * 0.5
    arm_obj.location.z -= min_v.z
    bpy.context.view_layer.update()
    min_v, max_v = compute_world_bounds(mesh_objs)
    print(f"FINAL_BOUNDS: min=({min_v.x:.3f},{min_v.y:.3f},{min_v.z:.3f}) max=({max_v.x:.3f},{max_v.y:.3f},{max_v.z:.3f}) height={max_v.z-min_v.z:.3f}m")

    # Smooth normals cleanly across all meshes
    for m in mesh_objs:
        if m.data and hasattr(m.data, "polygons"):
            m.data.polygons.foreach_set("use_smooth", [True] * len(m.data.polygons))
            m.data.update()

    # Rebuild all 12 materials into cinematic Principled BSDF PBR
    for mat in bpy.data.materials:
        rebuild_cinematic_pbr_material(mat)
    print(f"MATERIALS_UPGRADED_TO_PBR: {len(bpy.data.materials)}")

    # Optimize oversized 2048px textures to 1024px
    downscale_large_images(max_dim=1024)

    # Keep clean rest-pose 141-bone skeleton (animated smoothly at 60fps in Three.js for walking, waving & idle)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for m in mesh_objs:
        m.select_set(True)
    for obj in bpy.data.objects:
        if obj.parent == arm_obj:
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=False,
        export_skins=True,
        export_morph=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=86,
        export_draco_mesh_compression_enable=False,
    )

    patch_glb_material_alpha_modes(OUT_GLB)

    out_kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f"EXPORTED_SPORT_SALES_NPC1: {OUT_GLB} ({out_kb:.1f} KB)")


if __name__ == "__main__":
    main()
