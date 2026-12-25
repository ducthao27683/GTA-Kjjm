"""
Studio-Standard All-Quad Female Anatomical Body & 53-Bone Game-Engine Rig Builder
=================================================================================
Builds a 100% pure, single-piece, all-quad, Subdivision-smoothed Female Human Body
from MakeHuman/MPFB (`base.obj` + official Female anatomical morph targets +
`hm08.mirror` symmetry + `rig.game_engine.json` + `weights.game_engine.json`),
calibrated 1:1 to Kjjm's stylized ~7.2-head feminine proportions:
- Graceful visible cylindrical neck (`z = 1.275..1.375m`, width ~9.0cm = ~61% face width)
- Lowered natural feminine shoulders (`z_top ~ 1.270m`, outer width ~37.5cm = ~2.55x face width)
- Natural proportionate B/C-cup bust (never over-inflated), smooth hourglass waist (~25.5cm),
  balanced feminine hips (~35.0cm), round symmetrical buttocks, shapely thighs/calves,
  5-toed feet, 10 articulated fingers, and clean 18.5° A-pose arms (~10cm clear of hips).
- Polar contour neck-rim matching (`match_neck_to_head_rim`) so neck-to-head has ZERO step or offset!
"""

import gzip
import json
import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector


def _find_mpfb_data_dir() -> str:
    candidates = [
        os.path.expandvars(
            r"%APPDATA%\Blender Foundation\Blender\5.3\extensions\blender_org\mpfb\data"
        ),
        os.path.expandvars(
            r"%APPDATA%\Blender Foundation\Blender\5.3\extensions\user_default\mpfb\data"
        ),
    ]
    for c in candidates:
        if os.path.exists(os.path.join(c, "3dobjs", "base.obj")):
            return c
    raise FileNotFoundError("MPFB data directory containing 3dobjs/base.obj not found.")


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - e0) / max(e1 - e0, 1e-6)))
    return t * t * (3.0 - 2.0 * t)


def align_pose_bone_direction_world(arm_obj, bname: str, target_dir_world: Vector):
    pb = arm_obj.pose.bones.get(bname)
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    head_w = arm_obj.matrix_world @ pb.head
    tail_w = arm_obj.matrix_world @ pb.tail
    cur_dir = (tail_w - head_w).normalized()
    if cur_dir.length < 1e-6 or target_dir_world.length < 1e-6:
        return
    dq = cur_dir.rotation_difference(target_dir_world.normalized())
    cur_m = pb.matrix.copy()
    rot4 = dq.to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(cur_m.to_translation()) @ rot4 @ cur_m.to_3x3().to_4x4()
    bpy.context.view_layer.update()


def create_studio_female_body_and_rig(
    arm_name: str = "Armature",
    body_name: str = "Mesh_Body",
    trim_head_fn=None,
    head_bone_pos: tuple[float, float, float] | None = (0.0, -0.0150, 1.3850),
):
    """
    Creates and returns `(body_obj, arm_obj)` with harmonious head-to-body proportions:
    - Crown height aligned to 1.5588m, sole at 0.0320m (zero shoulder/trapezius upward hunch!)
    - Healthy feminine limb & hip volume balanced for a ~14.6cm stylized head.
    - Clean 18.5° A-pose arms (~10cm clear of hips/thighs, zero sleeve bunching).
    """
    mpfb_data = _find_mpfb_data_dir()
    base_obj_path = os.path.join(mpfb_data, "3dobjs", "base.obj")
    vg_path = os.path.join(mpfb_data, "mesh_metadata", "basemesh_vertex_groups.json")
    mirror_path = os.path.join(mpfb_data, "mesh_metadata", "hm08.mirror")
    rig_path = os.path.join(mpfb_data, "rigs", "standard", "rig.game_engine.json")
    weights_path = os.path.join(mpfb_data, "rigs", "standard", "weights.game_engine.json")

    verts = []
    uvs = []
    faces_v = []
    faces_vt = []

    with open(base_obj_path, "r", encoding="utf-8") as f:
        for line in f:
            if line.startswith("v "):
                p = line.split()
                verts.append([float(p[1]) * 0.1, -float(p[3]) * 0.1, float(p[2]) * 0.1])
            elif line.startswith("vt "):
                p = line.split()
                uvs.append((float(p[1]), float(p[2])))
            elif line.startswith("f "):
                p = line.split()[1:]
                fv = []
                fvt = []
                for tok in p:
                    sp = tok.split("/")
                    fv.append(int(sp[0]) - 1)
                    fvt.append(int(sp[1]) - 1 if len(sp) > 1 and sp[1] else 0)
                faces_v.append(fv)
                faces_vt.append(fvt)

    # Harmonious ~7.3-head young Asian/Universal female proportions:
    # - Slender taller neck & relaxed sloped shoulders (NEVER hunched into chin!)
    # - Natural proportionate B/C-cup bust (NEVER over-inflated under T-shirts!)
    # - Healthy feminine hips & thighs matching Kjjm's head scale!
    target_stack = [
        ("macrodetails/asian-female-young.target.gz", 0.58),
        ("macrodetails/caucasian-female-young.target.gz", 0.42),
        ("macrodetails/universal-female-young-averagemuscle-averageweight.target.gz", 0.76),
        ("macrodetails/universal-female-young-minmuscle-averageweight.target.gz", 0.24),
        ("macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target.gz", 0.60),
        # Natural, graceful B/C-cup feminine bust (smooth dome, proportionate to torso & casual tees!)
        ("breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness.target.gz", 0.82),
        ("breast/female-young-averagemuscle-averageweight-maxcup-maxfirmness.target.gz", 0.16),
        ("breast/breast-volume-vert-up.target.gz", 0.14),
        ("breast/breast-dist-decr.target.gz", 0.12),
        ("breast/breast-point-decr.target.gz", 0.88),
        ("breast/nipple-size-decr.target.gz", 1.00),
        # Graceful compact neck & balanced horizontal shoulders + shortened proportionate feminine arms!
        ("neck/measure-neck-height-incr.target.gz", 0.08),
        ("torso/measure-shoulder-dist-decr.target.gz", 0.04),
        ("arms/measure-upperarm-length-decr.target.gz", 0.80),
        ("arms/measure-lowerarm-length-decr.target.gz", 0.94),
        # Balanced hourglass waist, smooth back/scapulae, toned belly & shapely feminine hips/buttocks
        ("torso/measure-waist-circ-decr.target.gz", 0.16),
        ("stomach/stomach-tone-incr.target.gz", 0.36),
        ("pelvis/pelvis-tone-incr.target.gz", 0.28),
        ("hip/hip-scale-horiz-incr.target.gz", 0.10),
        ("buttocks/buttocks-volume-incr.target.gz", 0.30),
    ]

    targets_root = os.path.join(mpfb_data, "targets")
    for rel_path, weight in target_stack:
        full_p = os.path.join(targets_root, rel_path.replace("/", os.sep))
        if not os.path.exists(full_p):
            continue
        s = 0.1 * weight
        with gzip.open(full_p, "rt", encoding="utf-8") as gz:
            for line in gz:
                t = line.strip()
                if not t or t.startswith("#") or t.startswith('"'):
                    continue
                parts = t.split()
                idx = int(parts[0])
                if idx < len(verts):
                    verts[idx][0] += float(parts[1]) * s
                    verts[idx][1] += -float(parts[3]) * s
                    verts[idx][2] += float(parts[2]) * s

    # Enforce 100.000% left-right mirror symmetry
    with open(mirror_path, "r", encoding="utf-8") as mf:
        for line in mf:
            t = line.strip()
            if not t:
                continue
            p = t.split()
            if len(p) >= 3 and p[2] == "l":
                li, ri = int(p[0]), int(p[1])
                verts[ri][0] = -verts[li][0]
                verts[ri][1] = verts[li][1]
                verts[ri][2] = verts[li][2]

    vg_data = json.load(open(vg_path, "r", encoding="utf-8"))
    rig_data = json.load(open(rig_path, "r", encoding="utf-8"))
    weights_data = json.load(open(weights_path, "r", encoding="utf-8"))

    def cube_center(cube_name: str) -> Vector:
        idxs = [i for r in vg_data[cube_name] for i in range(r[0], r[1] + 1)]
        n = len(idxs)
        return Vector((
            sum(verts[i][0] for i in idxs) / n,
            sum(verts[i][1] for i in idxs) / n,
            sum(verts[i][2] for i in idxs) / n,
        ))

    # Scale crown-to-sole directly to Kjjm's 1.5588m height (sole at 0.0320m -> body span 1.5268m),
    # with a gentle +1.045x lateral/depth fullness below the neck so body mass balances the ~14.6cm stylized head!
    body_idxs = [i for r in vg_data["body"] for i in range(r[0], r[1] + 1)]
    raw_sole_z = min(verts[i][2] for i in body_idxs)
    raw_crown_z = max(verts[i][2] for i in body_idxs)
    scale_z = (1.5588 - 0.0320) / (raw_crown_z - raw_sole_z)

    for v in verts:
        v[0] *= scale_z
        v[1] *= scale_z
        v[2] = (v[2] - raw_sole_z) * scale_z + 0.0320

    # Anchor foot ankle `Y` dead-center inside shoes (`y = -0.028m`), keep upright balanced vertical spine
    # plumb line (`+0.0165m`, ZERO backward lean!), carve trapezius neck-shoulder web, and level horizontal shoulders!
    ankle_c = 0.5 * (cube_center("joint-l-ankle") + cube_center("joint-r-ankle"))
    y_shift = -0.0280 - ankle_c.y
    for v in verts:
        v[1] += y_shift + 0.0165 * smoothstep(0.50, 1.33, v[2])
        full_w = 1.0 - smoothstep(1.25, 1.36, v[2])
        ax = abs(v[0])
        # 1. Carve diagonal fleshy trapezius web cleanly at neck-to-shoulder junction (|x| ∈ [0.045, 0.118])
        #    pulling slightly inward toward the neck axis & downward without creating an S-dip!
        if 0.044 < ax < 0.122 and 1.232 < v[2] < 1.326:
            t_trap = clamp((ax - 0.044) / 0.078, 0.0, 1.0)
            trap_bell = (math.sin(t_trap * math.pi) ** 1.45) * smoothstep(1.232, 1.272, v[2]) * (1.0 - smoothstep(1.304, 1.326, v[2]))
            v[2] -= 0.0110 * trap_bell
            v[0] -= math.copysign(0.0042 * trap_bell, v[0])
            v[1] = -0.004 + (v[1] + 0.004) * (1.0 - 0.065 * trap_bell)
        # 2. Monotonic smooth outer shoulder leveling (|x| ∈ [0.100, 0.240]) for a graceful horizontal collarbone (zero hump!)
        acrom_lift = (
            smoothstep(0.096, 0.176, ax)
            * (1.0 - smoothstep(0.198, 0.258, ax))
            * smoothstep(1.14, 1.220, v[2])
            * (1.0 - smoothstep(1.280, 1.318, v[2]))
        )
        v[2] += 0.0092 * acrom_lift
        # Healthy neck girth (+5.0% above z=1.26) so upper neck never looks skinny under the jaw
        neck_girth = smoothstep(1.255, 1.315, v[2]) * (1.0 - smoothstep(0.048, 0.075, ax))
        v[0] *= 1.0 + 0.048 * full_w + 0.050 * neck_girth
        v[1] = -0.006 + (v[1] + 0.006) * (1.0 + 0.042 * full_w + 0.052 * neck_girth)

    def resolve_pos(info) -> Vector:
        if info["strategy"] == "CUBE":
            return cube_center(info["cube_name"])
        elif info["strategy"] == "MEAN":
            idxs = info["vertex_indices"]
            n = len(idxs)
            return Vector((
                sum(verts[i][0] for i in idxs) / n,
                sum(verts[i][1] for i in idxs) / n,
                sum(verts[i][2] for i in idxs) / n,
            ))
        return Vector(info["default_position"])

    body_vset = set(body_idxs)
    old_to_new = {}
    new_verts = []
    for old_i in sorted(body_vset):
        old_to_new[old_i] = len(new_verts)
        new_verts.append(verts[old_i])

    new_faces = []
    new_face_uvs = []
    for fv, fvt in zip(faces_v, faces_vt):
        if all(vi in old_to_new for vi in fv):
            new_faces.append([old_to_new[vi] for vi in fv])
            new_face_uvs.append([uvs[ti] if ti < len(uvs) else (0.0, 0.0) for ti in fvt])

    me = bpy.data.meshes.new(body_name)
    me.from_pydata(new_verts, [], new_faces)
    uv_layer = me.uv_layers.new(name="UVMap")
    loop_idx = 0
    for f_uv in new_face_uvs:
        for uv_pt in f_uv:
            uv_layer.data[loop_idx].uv = uv_pt
            loop_idx += 1
    for p in me.polygons:
        p.use_smooth = True
    me.update()

    body_obj = bpy.data.objects.new(body_name, me)
    bpy.context.collection.objects.link(body_obj)

    arm_data = bpy.data.armatures.new(arm_name)
    arm_obj = bpy.data.objects.new(arm_name, arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    ebones = {}
    for bname, binfo in rig_data.items():
        eb = arm_data.edit_bones.new(bname)
        eb.head = resolve_pos(binfo["head"])
        eb.tail = resolve_pos(binfo["tail"])
        eb.roll = float(binfo.get("roll", 0.0))
        eb.use_connect = bool(binfo.get("use_connect", False))
        ebones[bname] = eb
    for bname, binfo in rig_data.items():
        pname = binfo.get("parent")
        if pname and pname in ebones:
            ebones[bname].parent = ebones[pname]
    bpy.ops.object.mode_set(mode="OBJECT")

    for bname in rig_data.keys():
        body_obj.vertex_groups.new(name=bname)
    for bname, pairs in weights_data.get("weights", {}).items():
        vg = body_obj.vertex_groups.get(bname)
        if not vg:
            continue
        for old_vi, w in pairs:
            new_vi = old_to_new.get(old_vi)
            if new_vi is not None and w > 1e-5:
                vg.add([new_vi], float(w), "REPLACE")

    body_obj.parent = arm_obj
    arm_mod = body_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj

    cs = body_obj.modifiers.new(name="PoseRelax", type="CORRECTIVE_SMOOTH")
    cs.factor = 0.55
    cs.iterations = 10
    cs.rest_source = "ORCO"

    # Straighten legs to x_ankle = ±0.085m (exact Kjjm shoe center + healthy feminine inner-thigh line)
    thigh_h = arm_obj.data.bones["thigh_l"].head_local
    foot_h = arm_obj.data.bones["foot_l"].head_local
    cur_dx = foot_h.x - thigh_h.x
    leg_len = (thigh_h - foot_h).length
    target_dx = 0.0850 - thigh_h.x
    leg_adduct_deg = math.degrees(math.asin(cur_dx / leg_len) - math.asin(target_dx / leg_len))

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    def rot_bone_world(bname: str, euler_xyz_deg):
        pb = arm_obj.pose.bones[bname]
        pb.rotation_mode = "QUATERNION"
        dq = Euler([math.radians(a) for a in euler_xyz_deg], "XYZ").to_quaternion()
        m_rest = pb.bone.matrix_local.to_3x3().to_quaternion()
        pb.rotation_quaternion = m_rest.inverted() @ dq @ m_rest @ pb.rotation_quaternion
        bpy.context.view_layer.update()

    rot_bone_world("thigh_l", (0.0, leg_adduct_deg, 0.0))
    rot_bone_world("thigh_r", (0.0, -leg_adduct_deg, 0.0))
    rot_bone_world("foot_l", (0.0, -leg_adduct_deg, 0.0))
    rot_bone_world("foot_r", (0.0, leg_adduct_deg, 0.0))

    # Natural, relaxed 19° A-pose arms (~10cm clear of hips/thighs, zero sideways flare or armpit bunching!)
    arm_ang = math.radians(19.0)
    for side_s, sfx in ((1.0, "l"), (-1.0, "r")):
        u_dir = Vector((side_s * math.sin(arm_ang), -0.015, -math.cos(arm_ang))).normalized()
        f_dir = Vector((side_s * math.sin(arm_ang + math.radians(1.5)), -0.045, -math.cos(arm_ang + math.radians(1.5)))).normalized()
        h_dir = Vector((side_s * math.sin(arm_ang + math.radians(2.0)), -0.055, -math.cos(arm_ang + math.radians(2.0)))).normalized()
        align_pose_bone_direction_world(arm_obj, f"upperarm_{sfx}", u_dir)
        align_pose_bone_direction_world(arm_obj, f"lowerarm_{sfx}", f_dir)
        align_pose_bone_direction_world(arm_obj, f"hand_{sfx}", h_dir)

    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.modifier_apply(modifier=arm_mod.name)
    bpy.ops.object.modifier_apply(modifier=cs.name)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    if head_bone_pos is not None:
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.mode_set(mode="EDIT")
        hb = arm_obj.data.edit_bones.get("head")
        nb = arm_obj.data.edit_bones.get("neck_01")
        if hb:
            delta_h = Vector(head_bone_pos) - hb.head
            hb.head = Vector(head_bone_pos)
            hb.tail = hb.tail + delta_h
        if nb and hb:
            nb.tail = Vector((0.0, head_bone_pos[1] + 0.010, head_bone_pos[2] + 0.012))
        bpy.ops.object.mode_set(mode="OBJECT")

    # Gently thicken upper arms ("bắp tay to lên 1 chút xíu") and ankles ("cổ chân to lên 1 chút xíu")
    # symmetrically for BOTH Kjjm and Hương before final Subsurf so arms & ankles look healthy and balanced!
    for sfx, side_sign in (("l", 1.0), ("r", -1.0)):
        ua_b = arm_obj.data.bones.get(f"upperarm_{sfx}")
        if ua_b:
            ua_h = ua_b.head_local.copy()
            ua_t = ua_b.tail_local.copy()
            ua_vec = ua_t - ua_h
            ua_len = max(ua_vec.length, 1e-4)
            ua_dir = ua_vec / ua_len
            for v in body_obj.data.vertices:
                if v.co.x * side_sign < 0.132:
                    continue
                rel = v.co - ua_h
                t_ax = rel.dot(ua_dir) / ua_len
                if 0.08 <= t_ax <= 0.94:
                    proj = ua_h + ua_dir * (t_ax * ua_len)
                    rad_v = v.co - proj
                    if rad_v.length < 0.088:
                        u_bell = math.sin(clamp((t_ax - 0.08) / 0.86, 0.0, 1.0) * math.pi) ** 0.85
                        v.co = proj + rad_v * (1.0 + 0.085 * u_bell)

        # Thicken slim ankle zone (`z = 0.068..0.245`, peaking at ankle neck `z ~ 0.130`)
        ankle_verts = [
            v for v in body_obj.data.vertices
            if 0.068 <= v.co.z <= 0.245 and v.co.x * side_sign > 0.015
        ]
        if ankle_verts:
            # Slice-by-slice centroid keeps ankle centered cleanly inside shoes
            z_bins = {}
            for v in ankle_verts:
                zb = int(round(v.co.z * 100.0))
                z_bins.setdefault(zb, []).append(v)
            for zb, vlist in z_bins.items():
                cx = sum(v.co.x for v in vlist) / len(vlist)
                cy = sum(v.co.y for v in vlist) / len(vlist)
                z_val = zb / 100.0
                ank_env = (
                    smoothstep(0.068, 0.115, z_val)
                    * (1.0 - smoothstep(0.148, 0.245, z_val))
                )
                if ank_env > 1e-4:
                    scale_xy = 1.0 + 0.105 * ank_env
                    for v in vlist:
                        v.co.x = cx + (v.co.x - cx) * scale_xy
                        v.co.y = cy + (v.co.y - cy) * scale_xy
    body_obj.data.update()

    bpy.context.view_layer.objects.active = body_obj
    sub = body_obj.modifiers.new(name="StudioSubsurf", type="SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    if trim_head_fn is not None:
        bm = bmesh.new()
        dvert_lay = bm.verts.layers.deform.verify()
        bm.from_mesh(body_obj.data)
        _ = dvert_lay
        del_faces = [f for f in bm.faces if trim_head_fn(f.calc_center_median())]
        if del_faces:
            bmesh.ops.delete(bm, geom=del_faces, context="FACES")
        loose_v = [v for v in bm.verts if not v.link_faces]
        if loose_v:
            bmesh.ops.delete(bm, geom=loose_v, context="VERTS")
        bm.to_mesh(body_obj.data)
        bm.free()
        body_obj.data.update()

    for p in body_obj.data.polygons:
        p.use_smooth = True

    arm_mod_final = body_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod_final.object = arm_obj
    body_obj.parent = arm_obj
    body_obj.matrix_parent_inverse.identity()
    return body_obj, arm_obj


def match_neck_to_head_rim(
    body_obj,
    head_obj,
    z_band_low: float = 1.272,
    z_band_high: float = 1.395,
    inset: float = 0.0003,
    is_closed_head: bool = False,
):
    """
    Sculpts a natural anatomical submental & jawline bevel (`độ vát tiếp xúc với cằm`) across the upper
    neck (`z_band_low .. z_band_high`) and fuses the neck seamlessly into `head_obj`:
    - For open-rim heads (Kjjm `Mesh_Face_Kjjm`): blends 360° polar contour directly into the true
      sub-jaw/sub-chin boundary loop (including the forward submental bevel under the chin!) with zero step.
    - For closed watertight heads (Hương `Mesh_Face_Huong`): flares the visible upper neck forward & outward
      with a smooth cervicomental bevel right up to the jaw/chin contact surface, and sockets the top
      `1.5-2.5 cm` of the neck cleanly INSIDE the closed skull volume (`BVHTree` signed-inside tuck)
       while blending upper-neck bone weights smoothly to `"head"` so neck & head NEVER detach!
    """
    from mathutils.bvhtree import BVHTree

    bm_h = bmesh.new()
    bm_h.from_mesh(head_obj.data)
    b_verts = [
        v.co.copy()
        for v in bm_h.verts
        if any(e.is_boundary for e in v.link_edges)
        and v.co.z < z_band_high + 0.025
        and abs(v.co.x) < 0.085
    ]
    bm_h.free()

    min_hz = min(v.co.z for v in head_obj.data.vertices)
    if is_closed_head or len(b_verts) < 12:
        # Sample lower jaw/sub-chin/nape cross-section of closed head (`Mesh_Face_Huong`)
        b_verts = [
            v.co.copy()
            for v in head_obj.data.vertices
            if min_hz + 0.004 <= v.co.z <= min_hz + 0.046 and abs(v.co.x) < 0.072
        ]
    if len(b_verts) < 8:
        return

    # Include sub-chin bevel contour up to `y >= -0.086` so the anterior throat slopes forward to meet the chin!
    neck_pts = [p for p in b_verts if p.y > -0.086] or b_verts
    cy = 0.5 * (min(p.y for p in neck_pts if p.y > -0.068) + max(p.y for p in neck_pts))
    z_rim_avg = sum(p.z for p in neck_pts) / len(neck_pts)

    n_bins = 64
    r_bins = [None] * n_bins
    z_bins = [None] * n_bins
    for p in neck_pts:
        dx = p.x
        dy = p.y - cy
        ang = math.atan2(dy, dx)
        bi = int(round(((ang + math.pi) / (2.0 * math.pi)) * n_bins)) % n_bins
        r = math.hypot(dx, dy)
        if 0.030 <= r <= 0.076:
            if is_closed_head:
                # For closed head, take outer sub-jaw contour in lower jaw band so neck flares cleanly to jaw
                r_bins[bi] = r if r_bins[bi] is None else (0.65 * max(r_bins[bi], r) + 0.35 * min(r_bins[bi], r))
                z_bins[bi] = p.z if z_bins[bi] is None else min(z_bins[bi], p.z)
            else:
                r_bins[bi] = r if r_bins[bi] is None else min(r_bins[bi], r)
                z_bins[bi] = p.z if z_bins[bi] is None else min(z_bins[bi], p.z)

    valid_rs = [r for r in r_bins if r is not None]
    if not valid_rs:
        return
    med_r = sorted(valid_rs)[len(valid_rs) // 2]
    for i in range(n_bins):
        if r_bins[i] is None:
            r_bins[i] = med_r * 1.02
        if z_bins[i] is None:
            z_bins[i] = z_rim_avg

    # Gentle concave anatomical submental chin bevel (`ang ≈ -pi/2`, front `-Y`):
    # NEVER wider than the chin/jaw (zero double-chin/goiter bulge!), just a sleek concave throat-to-chin taper!
    for i in range(n_bins):
        ang = -math.pi + (2.0 * math.pi * i) / n_bins
        front_chin = max(0.0, -math.sin(ang)) ** 2.0
        side_jaw = abs(math.cos(ang)) ** 1.6
        if is_closed_head:
            # Slender 8.8cm mid-neck flaring gently only right at jaw/sub-chin contact (`0.044 -> 0.053m` front, `0.047m` side)
            bevel_target = 0.0445 + 0.0085 * front_chin + 0.0030 * side_jaw
            r_bins[i] = clamp(min(r_bins[i], bevel_target + 0.003), 0.042, 0.054)
        else:
            # Match Kjjm's sub-jaw front/side contour while keeping posterior nape (`sin(ang) > 0.2`) vertical (no backward flare!)
            back_nape = max(0.0, math.sin(ang)) ** 1.6
            max_r = 0.060 - 0.014 * back_nape
            r_bins[i] = clamp(r_bins[i], 0.041, max_r)

    # Circular Gaussian smooth `r_bins` & `z_bins` so target sub-jaw bevel contour is silky-smooth
    for _ in range(7):
        r_bins = [
            0.22 * r_bins[(i - 1) % n_bins] + 0.56 * r_bins[i] + 0.22 * r_bins[(i + 1) % n_bins]
            for i in range(n_bins)
        ]
        z_bins = [
            0.22 * z_bins[(i - 1) % n_bins] + 0.56 * z_bins[i] + 0.22 * z_bins[(i + 1) % n_bins]
            for i in range(n_bins)
        ]

    b_top = [
        v.co
        for v in body_obj.data.vertices
        if z_band_low <= v.co.z <= z_rim_avg + 0.015 and abs(v.co.x) < 0.085
    ]
    if not b_top:
        return
    cur_cy = 0.5 * (min(p.y for p in b_top) + max(p.y for p in b_top))

    head_bvh = None
    if is_closed_head:
        bm_bvh = bmesh.new()
        bm_bvh.from_mesh(head_obj.data)
        bmesh.ops.recalc_face_normals(bm_bvh, faces=bm_bvh.faces)
        head_bvh = BVHTree.FromBMesh(bm_bvh)
        bm_bvh.free()

    for v in body_obj.data.vertices:
        if z_band_low <= v.co.z <= z_band_high + 0.045 and abs(v.co.x) < 0.100:
            dx = v.co.x
            dy = v.co.y - cur_cy
            cur_r = max(math.hypot(dx, dy), 1e-5)
            ang = math.atan2(dy, dx)
            uf = ((ang + math.pi) / (2.0 * math.pi)) * n_bins
            i0 = int(math.floor(uf)) % n_bins
            i1 = (i0 + 1) % n_bins
            frac = uf - math.floor(uf)
            target_r = max(0.038, (r_bins[i0] * (1.0 - frac) + r_bins[i1] * frac) - inset)
            z_contact = z_bins[i0] * (1.0 - frac) + z_bins[i1] * frac

            # CONCAVE anatomical submental bevel (`t^2.15`): keeps lower/mid neck sleek & slender,
            # flaring smoothly outward & forward ONLY in the top ~1.8cm right where it meets the chin & jaw!
            t_up = clamp((v.co.z - z_band_low) / max(z_contact - z_band_low, 0.018), 0.0, 1.0)
            w_bevel = (t_up ** 2.15) if is_closed_head else (t_up ** 1.75)
            w_center = smoothstep(z_band_low + 0.010, z_contact, v.co.z)

            # Keep mid-neck slender (~8.8cm diameter) on front/sides without hollowing out the posterior nape
            back_keep = max(0.0, math.sin(ang)) ** 1.5
            mid_slim = 1.0 - (0.065 * (1.0 - 0.65 * back_keep)) * math.sin(t_up * math.pi)
            base_r = cur_r * mid_slim

            new_cy = cur_cy + (cy - cur_cy) * w_center
            new_r = base_r + (target_r - base_r) * w_bevel

            # Above `z_contact` on closed head (socketed inside Hương's skull), taper inward so it stays 100% hidden inside skull!
            if is_closed_head and v.co.z > z_contact + 0.001:
                over_t = smoothstep(z_contact + 0.001, z_contact + 0.020, v.co.z)
                new_r *= 1.0 - 0.28 * over_t

            v.co.x = new_r * math.cos(ang)
            v.co.y = new_cy + new_r * math.sin(ang)

            # Guarantee upper socketed neck sleeve (`z > z_contact + 2mm`) stays strictly inside closed head surface
            if head_bvh is not None and v.co.z > z_contact + 0.002:
                loc, norm, _idx, _dist = head_bvh.find_nearest(v.co)
                if loc is not None and norm.length > 1e-4:
                    signed = (v.co - loc).dot(norm)
                    if signed > -0.0035:
                        v.co -= norm * (signed + 0.0035)

    # For open-rim heads (Kjjm `Mesh_Face_Kjjm`), snap top boundary vertices of `body_obj` directly to nearest
    # sub-jaw boundary vertex of `head_obj` (within 5mm) so there is ZERO shadow crease or normal discontinuity!
    if not is_closed_head and len(b_verts) >= 12:
        bm_b = bmesh.new()
        bm_b.from_mesh(body_obj.data)
        top_b_verts = [
            v for v in bm_b.verts
            if any(e.is_boundary for e in v.link_edges) and v.co.z > z_band_low + 0.025 and abs(v.co.x) < 0.085
        ]
        for bv in top_b_verts:
            nearest_hp = min(b_verts, key=lambda hp: (hp - bv.co).length_squared)
            if (nearest_hp - bv.co).length < 0.012:
                bv.co = bv.co.lerp(nearest_hp, 0.92)
        bm_b.to_mesh(body_obj.data)
        bm_b.free()

    # Lock upper neck rim bone weights smoothly to `"head"` so head rotations NEVER pull the neck seam apart!
    vg_head = body_obj.vertex_groups.get("head")
    vg_neck = body_obj.vertex_groups.get("neck_01")
    if vg_head and vg_neck:
        head_gid = vg_head.index
        for v in body_obj.data.vertices:
            if v.co.z >= z_band_low + 0.026 and abs(v.co.x) < 0.090:
                w_lock = smoothstep(z_band_low + 0.026, z_rim_avg - 0.003, v.co.z)
                if w_lock <= 1e-4:
                    continue
                cur_ws = {g.group: g.weight for g in v.groups if g.weight > 1e-5}
                rem_scale = 1.0 - w_lock
                new_ws = {}
                for gid, val in cur_ws.items():
                    if gid == head_gid:
                        continue
                    new_ws[gid] = val * rem_scale
                new_ws[head_gid] = cur_ws.get(head_gid, 0.0) * rem_scale + w_lock
                tot = sum(new_ws.values())
                if tot > 1e-6:
                    vg_map = {vg.index: vg for vg in body_obj.vertex_groups}
                    for gid, val in new_ws.items():
                        if gid in vg_map:
                            vg_map[gid].add([v.index], val / tot, "REPLACE")

    body_obj.data.update()


def fit_garment_max_drape_to_body(
    garment_obj,
    body_obj,
    z_min: float,
    z_max: float,
    max_hip_drape: float = 0.0072,
    max_hem_drape: float = 0.0115,
    hem_band_top: float = 0.735,
    protect_crotch: bool = True,
):
    """
    Eliminates unnatural baggy/puffy cloth ballooning (especially around the buttocks & hips on shorts
    and lower-back shirt hems) by pulling vertices that float further than `max_drape` back toward a
    tailored silhouette over `body_obj`, followed by smooth neighbor relaxation so cloth stays soft!
    """
    from mathutils.bvhtree import BVHTree

    deps = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(body_obj, deps)
    mesh = garment_obj.data
    n_verts = len(mesh.vertices)
    if n_verts == 0:
        return

    adj = [set() for _ in range(n_verts)]
    for e in mesh.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].add(b)
        adj[b].add(a)

    grid = {}
    seam_groups = []
    for i, v in enumerate(mesh.vertices):
        key = (round(v.co.x * 6666), round(v.co.y * 6666), round(v.co.z * 6666))
        gi = grid.get(key)
        if gi is None:
            grid[key] = len(seam_groups)
            seam_groups.append([i])
        else:
            seam_groups[gi].append(i)
    for grp in seam_groups:
        if len(grp) > 1:
            merged = set()
            for idx in grp:
                merged.update(adj[idx])
            merged.difference_update(grp)
            for idx in grp:
                adj[idx] = set(merged)

    deltas = [Vector((0.0, 0.0, 0.0)) for _ in range(n_verts)]
    for i, v in enumerate(mesh.vertices):
        co = v.co
        if co.z < z_min or co.z > z_max:
            continue
        if protect_crotch and abs(co.x) < 0.036 and co.z < 0.755 and abs(co.y) < 0.065:
            continue
        loc, norm, _idx, _dist = bvh.find_nearest(co)
        if loc is None or norm.length < 1e-4:
            continue
        signed = (co - loc).dot(norm)
        hem_t = 1.0 - smoothstep(z_min, hem_band_top, co.z) if hem_band_top > z_min else 0.0
        allowed = max_hip_drape + (max_hem_drape - max_hip_drape) * hem_t
        if signed > allowed:
            excess = signed - allowed
            deltas[i] = -norm * (excess * 0.88)

    for _s in range(4):
        next_d = []
        for i in range(n_verts):
            nbs = adj[i]
            if not nbs or mesh.vertices[i].co.z < z_min or mesh.vertices[i].co.z > z_max:
                next_d.append(deltas[i])
                continue
            avg_nb = sum((deltas[nb] for nb in nbs), Vector((0.0, 0.0, 0.0))) / len(nbs)
            next_d.append(deltas[i] * 0.55 + avg_nb * 0.45)
        for grp in seam_groups:
            if len(grp) > 1:
                avg_g = sum((next_d[idx] for idx in grp), Vector((0.0, 0.0, 0.0))) / len(grp)
                for idx in grp:
                    next_d[idx] = avg_g
        deltas = next_d

    for i, d in enumerate(deltas):
        if d.length > 1e-6:
            mesh.vertices[i].co += d
    mesh.update()


def tuck_feet_inside_shoes(body_obj, shoe_objs, inner_margin: float = 0.0030):
    valid_shoes = [s for s in shoe_objs if s is not None and s.type == "MESH"]
    if not valid_shoes:
        return

    for side in (-1, 1):
        s_pts = [
            v.co.copy()
            for s in valid_shoes
            for v in s.data.vertices
            if (v.co.x > 0.005 if side > 0 else v.co.x < -0.005) and v.co.z < 0.105
        ]
        if not s_pts:
            continue
        x_min = min(p.x for p in s_pts) + inner_margin + 0.004
        x_max = max(p.x for p in s_pts) - inner_margin - 0.004
        y_min = min(p.y for p in s_pts) + inner_margin + 0.007
        y_max = max(p.y for p in s_pts) - inner_margin - 0.004
        z_min = min(p.z for p in s_pts) + 0.012
        cx = 0.5 * (x_min + x_max)
        cy = 0.5 * (y_min + y_max)

        f_verts = [
            v for v in body_obj.data.vertices
            if (v.co.x > 0.0 if side > 0 else v.co.x < 0.0) and v.co.z < 0.098
        ]
        if not f_verts:
            continue
        f_xmin = min(v.co.x for v in f_verts)
        f_xmax = max(v.co.x for v in f_verts)
        f_ymin = min(v.co.y for v in f_verts)
        f_ymax = max(v.co.y for v in f_verts)

        sx_neg = min(1.0, (cx - x_min) / max(cx - f_xmin, 1e-4))
        sx_pos = min(1.0, (x_max - cx) / max(f_xmax - cx, 1e-4))
        sy_neg = min(1.0, (cy - y_min) / max(cy - f_ymin, 1e-4))
        sy_pos = min(1.0, (y_max - cy) / max(f_ymax - cy, 1e-4))

        for v in f_verts:
            w = 1.0 - smoothstep(0.074, 0.098, v.co.z)
            dx = v.co.x - cx
            dy = v.co.y - cy
            tx = cx + dx * (sx_pos if dx >= 0 else sx_neg)
            ty = cy + dy * (sy_pos if dy >= 0 else sy_neg)
            tz = max(v.co.z, z_min)
            v.co.x = v.co.x + (tx - v.co.x) * w
            v.co.y = v.co.y + (ty - v.co.y) * w
            v.co.z = v.co.z + (tz - v.co.z) * w

    body_obj.data.update()


def pose_donor_meshes_to_target_rig(donor_arm, target_arm, mesh_objs):
    bpy.context.view_layer.objects.active = donor_arm
    bpy.ops.object.mode_set(mode="POSE")
    for bname in (
        "clavicle_l", "clavicle_r",
        "upperarm_l", "upperarm_r",
        "lowerarm_l", "lowerarm_r",
        "hand_l", "hand_r",
        "thigh_l", "thigh_r",
    ):
        tb = target_arm.data.bones.get(bname)
        if tb:
            t_dir = (tb.tail_local - tb.head_local).normalized()
            align_pose_bone_direction_world(donor_arm, bname, t_dir)
    bpy.ops.object.mode_set(mode="OBJECT")

    for mo in mesh_objs:
        if mo is None or mo.type != "MESH":
            continue
        arm_m = next((m for m in mo.modifiers if m.type == "ARMATURE"), None)
        if not arm_m:
            arm_m = mo.modifiers.new(name="TmpPoseArm", type="ARMATURE")
            arm_m.object = donor_arm
        bpy.context.view_layer.objects.active = mo
        bpy.ops.object.modifier_apply(modifier=arm_m.name)
        mo.parent = None


def regularize_garment_boundary_loops(garment_obj, iterations: int = 10):
    bm = bmesh.new()
    bm.from_mesh(garment_obj.data)
    for _ in range(iterations):
        updates = []
        for v in bm.verts:
            b_nbs = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(b_nbs) == 2:
                updates.append((v, v.co * 0.42 + (b_nbs[0].co + b_nbs[1].co) * 0.29))
        for v, nco in updates:
            v.co = nco
    bm.to_mesh(garment_obj.data)
    bm.free()
    garment_obj.data.update()
