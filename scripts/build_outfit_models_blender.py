"""
Blender 5.3 headless generator for:
1. Kjjm's complete, watertight, silky-smooth Human Body + soft non-clipping default outfit (`public/models/character-studio.glb`)
   built idempotently from `public/models/FullOK1.glb` + `public/models/FullBody2.glb` while preserving 100% of Kjjm's
   12 facial morph targets, UV0 + UV1 expression projection (`Mat_Face_Studio`), and 53-bone canonical armature.
2. Soft, Subdivision-smoothed, non-clipping Boutique Wardrobe garments (`Mesh_Top`, `Mesh_Top_Oversize`,
   `Mesh_PoloCollar`, `Mesh_LongPants`, `Mesh_Skirt_MidiWrap`, `Mesh_Skirt_Pleated`) tailored directly over each
   character's complete watertight Human Body:
   - `public/models/character-wardrobe.glb` (for Kjjm)
   - `public/models/huong_wardrobe.glb` (for Hương)
3. Pre-fitted complete character outfits:
   - `public/models/huong_outfit_elegant.glb`
   - `public/models/huong_outfit_street.glb`
   - `public/models/kjj_outfit_chic.glb`
"""

import sys
import math
import os
import bmesh
import bpy
import mathutils
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
from female_body_studio_mpfb import (
    create_studio_female_body_and_rig,
    fit_garment_max_drape_to_body,
    match_neck_to_head_rim,
    pose_donor_meshes_to_target_rig,
    regularize_garment_boundary_loops,
    tuck_feet_inside_shoes,
)

PROJECT_ROOT = r"d:\Projects\GTA\GTA-Kjjm"
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
FULLOK1_GLB_PATH = os.path.join(MODELS_DIR, "FullOK1.glb")
FULLBODY2_GLB_PATH = os.path.join(MODELS_DIR, "FullBody2.glb")
KJJ_STUDIO_OUT_PATH = os.path.join(MODELS_DIR, "character-studio.glb")
HUONG_GLB_PATH = os.path.join(MODELS_DIR, "huong.glb")
NEUTRAL_FACE_PNG = os.path.join(PROJECT_ROOT, "public", "textures", "expressions", "neutral.png")
PREVIEW_DIR = r"C:\Users\thaond\.gemini\antigravity\brain\bc5d6487-e91e-49b9-a2e4-17fdcde40254\scratch"


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    denom = edge1 - edge0
    if abs(denom) < 1e-9:
        return 0.0
    t = clamp((x - edge0) / denom, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smooth_and_limit_vertex_weights(
    obj,
    factor: float = 0.55,
    repeat: int = 3,
    max_influences: int = 4,
    strip_fingers: bool = False,
):
    """Context-independent Laplacian vertex weight smoother + top-4 glTF normalizer."""
    mesh = obj.data
    n_verts = len(mesh.vertices)
    n_groups = len(obj.vertex_groups)
    if n_verts == 0 or n_groups == 0:
        return

    finger_gids = set()
    if strip_fingers:
        for vg in obj.vertex_groups:
            if any(k in vg.name for k in ("thumb", "index", "middle", "ring", "pinky")):
                finger_gids.add(vg.index)

    w_list = []
    for v in mesh.vertices:
        d = {}
        for g in v.groups:
            if g.group in finger_gids:
                continue
            if g.weight > 1e-5:
                d[g.group] = g.weight
        w_list.append(d)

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

    for _ in range(repeat):
        next_w = []
        for i in range(n_verts):
            nbs = adj[i]
            cur = w_list[i]
            if not nbs:
                next_w.append(cur)
                continue
            acc = {}
            inv_n = factor / len(nbs)
            keep_f = 1.0 - factor
            for gid, val in cur.items():
                acc[gid] = val * keep_f
            for nb in nbs:
                for gid, val in w_list[nb].items():
                    acc[gid] = acc.get(gid, 0.0) + val * inv_n
            next_w.append(acc)
        w_list = next_w

    all_v = list(range(n_verts))
    for vg in obj.vertex_groups:
        vg.remove(all_v)
    vg_map = {vg.index: vg for vg in obj.vertex_groups}
    for i, d in enumerate(w_list):
        if not d:
            continue
        top = sorted(d.items(), key=lambda kv: kv[1], reverse=True)[:max_influences]
        top = [(gid, val) for gid, val in top if val > 0.002 and gid in vg_map]
        tot = sum(val for _, val in top)
        if tot <= 1e-6:
            continue
        for gid, val in top:
            vg_map[gid].add([i], val / tot, "REPLACE")


def transfer_weights_from_body(target_obj, body_obj, arm_obj, factor=0.52, repeat=3):
    """Transfers smooth interpolated 53-bone weights from complete Human Body onto a garment."""
    for mod in list(target_obj.modifiers):
        target_obj.modifiers.remove(mod)
    target_obj.vertex_groups.clear()
    bpy.context.view_layer.objects.active = target_obj
    dt = target_obj.modifiers.new(name="TransferWeights", type="DATA_TRANSFER")
    dt.object = body_obj
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.datalayout_transfer(modifier=dt.name)
    bpy.ops.object.modifier_apply(modifier=dt.name)
    smooth_and_limit_vertex_weights(target_obj, factor=factor, repeat=repeat, max_influences=4, strip_fingers=True)
    target_obj.parent = arm_obj
    target_obj.matrix_parent_inverse.identity()
    arm_mod = target_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj


def smooth_clearance_field_over_colliders(
    garment_obj,
    collider_objs,
    min_clearance: float,
    z_min: float = 0.05,
    z_max: float = 1.40,
    passes: int = 4,
):
    """
    Enforces soft, smooth, non-spiky garment clearance over underlying body/garment colliders:
    Diffuses outward displacement deltas across connected neighbors (and UV-seam duplicates)
    so fabric drapes softly without ever spiking or letting body skin poke through!
    """
    deps = bpy.context.evaluated_depsgraph_get()
    bvhs = [BVHTree.FromObject(c, deps) for c in collider_objs if c is not None]
    if not bvhs:
        return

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

    for _it in range(passes):
        deltas = [Vector((0.0, 0.0, 0.0)) for _ in range(n_verts)]
        hits = 0
        for i, v in enumerate(mesh.vertices):
            co = v.co
            if co.z < z_min or co.z > z_max:
                continue
            best_push = None
            best_def = 0.0
            for bvh in bvhs:
                loc, norm, _idx, _dist = bvh.find_nearest(co)
                if loc is None or norm.length < 1e-4:
                    continue
                # Collider bodies & garments have consistent outward normals (`recalc_face_normals`),
                # so NEVER invert `norm` in concave armpits/inner-thighs!
                out_n = norm
                signed = (co - loc).dot(out_n)
                if signed < min_clearance:
                    deficit = min_clearance - signed
                    if deficit > best_def:
                        best_def = deficit
                        best_push = out_n * deficit
            if best_push is not None:
                deltas[i] = best_push
                hits += 1
        if hits == 0:
            break

        for _s in range(3):
            next_d = []
            for i in range(n_verts):
                nbs = adj[i]
                if not nbs or mesh.vertices[i].co.z < z_min or mesh.vertices[i].co.z > z_max:
                    next_d.append(deltas[i])
                    continue
                avg_nb = Vector((0.0, 0.0, 0.0))
                for nb in nbs:
                    avg_nb += deltas[nb]
                avg_nb /= len(nbs)
                blended = deltas[i] * 0.58 + avg_nb * 0.42
                if blended.length < deltas[i].length * 0.88:
                    blended = deltas[i] * 0.88 + avg_nb * 0.12
                next_d.append(blended)
            for grp in seam_groups:
                if len(grp) > 1:
                    avg_g = sum((next_d[idx] for idx in grp), Vector((0.0, 0.0, 0.0))) / len(grp)
                    for idx in grp:
                        next_d[idx] = avg_g
            deltas = next_d

        for i, d in enumerate(deltas):
            if d.length > 1e-6:
                mesh.vertices[i].co += d

    # Final strict anti-penetration clamp
    strict_c = min_clearance * 0.90
    for grp in seam_groups:
        co = mesh.vertices[grp[0]].co
        if co.z < z_min or co.z > z_max:
            continue
        push = Vector((0.0, 0.0, 0.0))
        for bvh in bvhs:
            loc, norm, _idx, _dist = bvh.find_nearest(co + push)
            if loc is None or norm.length < 1e-4:
                continue
            out_n = norm
            signed = ((co + push) - loc).dot(out_n)
            if signed < strict_c:
                push += out_n * (strict_c - signed)
        if push.length > 1e-6:
            for idx in grp:
                mesh.vertices[idx].co += push

    mesh.update()


def extract_anatomical_torso_solid():
    """Reads the closed watertight female anatomical torso solid from FullBody2.glb."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=FULLBODY2_GLB_PATH)
    core_obj = bpy.data.objects.get("Mesh_Body_AnatomicalCore")
    if not core_obj:
        raise RuntimeError("Mesh_Body_AnatomicalCore not found in FullBody2.glb")

    bm = bmesh.new()
    bm.from_mesh(core_obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
    bm.verts.ensure_lookup_table()
    visited = set()
    best = []
    for v in bm.verts:
        if v.index in visited:
            continue
        st = [v]
        cp = []
        visited.add(v.index)
        while st:
            c = st.pop()
            cp.append(c)
            for e in c.link_edges:
                nb = e.other_vert(c)
                if nb.index not in visited:
                    visited.add(nb.index)
                    st.append(nb)
        if len(cp) > len(best):
            best = cp
    keep = {v.index for v in best}
    del_v = [v for v in bm.verts if v.index not in keep]
    if del_v:
        bmesh.ops.delete(bm, geom=del_v, context="VERTS")
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    verts = [(v.co.x, v.co.y, v.co.z) for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return verts, faces


def sample_kjjm_porcelain_skin_colors():
    """Samples neutral.png perimeter pixels matching configureRefinedFaceMaterial in characterRefinement.ts (returns sRGB & IEC Linear)."""
    def srgb_to_iec(c_val: float) -> float:
        c = clamp(float(c_val), 0.0, 1.0)
        return c / 12.92 if c <= 0.04045 else pow((c + 0.055) / 1.055, 2.4)

    if os.path.exists(NEUTRAL_FACE_PNG):
        img = bpy.data.images.load(NEUTRAL_FACE_PNG, check_existing=True)
        w, h = img.size[0], img.size[1]
        px = img.pixels[:]
        coords = [(0.22, 0.50), (0.78, 0.50), (0.50, 0.24), (0.50, 0.78)]
        r_acc = g_acc = b_acc = 0.0
        for u, v in coords:
            ix = max(0, min(w - 1, int(u * w)))
            iy = max(0, min(h - 1, int((1.0 - v) * h)))
            off = (iy * w + ix) * 4
            r_acc += px[off]
            g_acc += px[off + 1]
            b_acc += px[off + 2]
        srgb = (clamp(r_acc * 0.25, 0.0, 1.0), clamp(g_acc * 0.25, 0.0, 1.0), clamp(b_acc * 0.25, 0.0, 1.0))
        bpy.data.images.remove(img)
        lin = (srgb_to_iec(srgb[0]), srgb_to_iec(srgb[1]), srgb_to_iec(srgb[2]))
        return srgb, lin
    srgb = (0.935, 0.772, 0.695)
    return srgb, (srgb_to_iec(srgb[0]), srgb_to_iec(srgb[1]), srgb_to_iec(srgb[2]))


def cap_all_open_boundary_loops(bm):
    """Finds every open boundary loop component in `bm` and caps it into a 100% watertight solid for OpenVDB Voxel Remesh."""
    for _ in range(48):
        bm.edges.ensure_lookup_table()
        b_edges = [e for e in bm.edges if e.is_boundary]
        if not b_edges:
            break
        comp_edges = []
        comp_verts = set()
        stack = [b_edges[0]]
        seen_e = {b_edges[0].index}
        while stack:
            ce = stack.pop()
            comp_edges.append(ce)
            for v in ce.verts:
                comp_verts.add(v)
                for ne in v.link_edges:
                    if ne.is_boundary and ne.index not in seen_e:
                        seen_e.add(ne.index)
                        stack.append(ne)
        center_co = sum((v.co for v in comp_verts), Vector((0.0, 0.0, 0.0))) / max(len(comp_verts), 1)
        c_vert = bm.verts.new(center_co)
        for ce in comp_edges:
            v0, v1 = ce.verts[0], ce.verts[1]
            if v0 != c_vert and v1 != c_vert:
                try:
                    bm.faces.new((v0, v1, c_vert))
                except ValueError:
                    pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def extract_head_with_morphs_and_uvs(src_body_obj, arm_obj):
    """
    Splits Kjjm's Head & Mid-Neck (z >= 1.325m, |x| < 0.115m) into `Mesh_Face_Kjjm` using native
    Edit Mode face deletion so Blender automatically preserves 100% of `Mat_Face_Studio`, `UVMap`,
    `UVMap.001`, vertex groups, and all 13 facial shape keys with zero vertex-order scrambling!
    """
    head_obj = src_body_obj.copy()
    head_obj.data = src_body_obj.data.copy()
    head_obj.name = "Mesh_Face_Kjjm"
    bpy.context.collection.objects.link(head_obj)

    me = head_obj.data
    bpy.ops.object.select_all(action="DESELECT")
    head_obj.select_set(True)
    bpy.context.view_layer.objects.active = head_obj
    head_obj.active_shape_key_index = 0

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")

    for poly in me.polygons:
        c = poly.center
        # Tilted sub-jaw cut: preserves 100% of front chin & submental curve (z >= 1.326 at y <= -0.09)
        # while trimming FullOK1's lower neck cylinder on sides/back (z >= 1.366 at back nape)!
        z_cut = 1.326 + 0.25 * clamp(c.y + 0.09, 0.0, 0.16)
        keep = (c.z >= z_cut) and (abs(c.x) < 0.115)
        poly.select = not keep

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.delete(type="FACE")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.mesh.select_mode(type="VERT")
    bpy.ops.mesh.select_loose()
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.object.mode_set(mode="OBJECT")

    head_obj.active_shape_key_index = 0
    head_obj.show_only_shape_key = False
    head_obj.parent = arm_obj
    me.update()
    return head_obj


def build_kjjm_complete_studio_model(_torso_verts=None, _torso_faces=None):
    """
    Builds `public/models/character-studio.glb` using our 100% pure all-quad MPFB Studio Female Body:
    - `Mesh_Face_Kjjm`: crisp head/face with `Mat_Face_Studio`, `UVMap` + `UVMap.001`, 13 morph targets
    - `Mesh_Body`: 100% pure all-quad Subdivision-smoothed Studio Female Body (clavicles, rounded breasts,
      full scapulae, hourglass waist, navel, smooth hips, round symmetrical buttocks, thighs, calves,
      5-toed feet tucked neatly inside Crocs, clean 27° A-pose arms, wrists, palms, 10 articulated fingers!)
    - Welded, soft, non-clipping Black Lotus Tee & Indigo Denim Shorts (zero back tears, zero Z-fighting!)
    """
    print("=== Building Kjjm All-Quad Studio Female Body (`character-studio.glb`) ===")
    skin_srgb, skin_lin = sample_kjjm_porcelain_skin_colors()

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=FULLOK1_GLB_PATH)
    old_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    old_arm.name = "Tmp_Old_KjjArm"
    old_body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("Mesh_Body"))

    # Capture canonical portal-anchor bone axes from FullOK1 so hand props & expressions sit 1:1
    kjj_axes = {}
    for b in old_arm.data.bones:
        m = b.matrix_local
        y_ax = Vector((m[0][1], m[1][1], m[2][1])).normalized()
        z_ax = Vector((m[0][2], m[1][2], m[2][2])).normalized()
        kjj_axes[b.name] = (y_ax, z_ax)

    # Remove stray Icosphere and coplanar Z-fighting Mesh_Hair_Strands
    for o in list(bpy.data.objects):
        if o.type == "MESH" and (
            o.name.startswith("Icosphere")
            or o.name.startswith("Mesh_Hair_Strands")
            or "Fine strands" in o.name
        ):
            bpy.data.objects.remove(o, do_unlink=True)

    # 1. Extract Kjjm's Head + Upper Sub-Chin (`Mesh_Face_Kjjm`) preserving all 13 shape keys & UVs,
    # then lower Head & Hair by -1.0cm (`-0.010m` Z) to shorten the neck by 1.0cm!
    head_obj = extract_head_with_morphs_and_uvs(old_body, old_arm)
    bpy.data.objects.remove(old_body, do_unlink=True)
    hair_obj = next((o for o in bpy.data.objects if o.type == "MESH" and "bob" in o.name.lower()), None)

    neck_shorten_dz = -0.010
    def apply_kjjm_head_shift_and_scalp_tuck(pt):
        pt.z += neck_shorten_dz
        # 0. Restore ORIGINAL eye width ("2 mắt trả lại kích thước cũ") while keeping outer temples & forehead softly balanced
        if pt.z >= 1.318:
            face_w_z = smoothstep(1.318, 1.360, pt.z) * (1.0 - smoothstep(1.505, 1.545, pt.z))
            forehead_extra = smoothstep(1.430, 1.472, pt.z) * (1.0 - smoothstep(1.498, 1.535, pt.z))
            # Protect the entire eye region (`z ∈ [1.384, 1.432], |x| < 0.058, y < -0.050`) at 1.00x original width!
            eye_z = smoothstep(1.382, 1.394, pt.z) * (1.0 - smoothstep(1.422, 1.434, pt.z))
            eye_x = 1.0 - smoothstep(0.046, 0.062, abs(pt.x))
            eye_y = smoothstep(-0.048, -0.072, pt.y)
            eye_protect = eye_z * eye_x * eye_y
            pt.x *= 1.0 + (0.022 * face_w_z + 0.032 * forehead_extra) * (1.0 - eye_protect)

        # 1. Anatomically refine Kjjm's side & front facial profile across Basis + all 13 shape keys:
        #    - Preserve & sculpt natural feminine 3D nose bridge + slightly-upturned rounded nose tip (z=1.391..1.406)
        #      so 90° side profile has clear, graceful nasal projection ("mũi cao thanh tú, không bị tẹt khi nhìn nghiêng")!
        #    - Softly recess inter-eye nasal root (nasion, z=1.422) for a natural feminine bridge curve
        #    - Keep philtrum concave strictly BELOW subnasale (1.369 <= z <= 1.382) while keeping upper & lower lips balanced!
        #    - Smooth, kink-free upper forehead curve & slender 3/4 cheekbones
        if pt.y < -0.068 and 1.340 <= pt.z <= 1.500 and abs(pt.x) < 0.068:
            front_w = smoothstep(-0.098, -0.116, pt.y)
            if abs(pt.x) < 0.036:
                # Sculpted feminine nasal dorsum & rounded nose tip projecting cleanly forward (-Y) in side profile!
                nose_tip_w = (
                    math.exp(-((pt.x / 0.0115) ** 2) - (((pt.z - 1.392) / 0.0115) ** 2))
                    * smoothstep(-0.096, -0.114, pt.y)
                )
                nose_bridge_w = (
                    math.exp(-((pt.x / 0.0105) ** 2) - (((pt.z - 1.406) / 0.0110) ** 2))
                    * smoothstep(-0.094, -0.110, pt.y)
                )
                # Inter-eye nasal root (nasion) softly recessed inward (+Y) strictly at eye level (z=1.423)
                nasion_w = (
                    math.exp(-((pt.x / 0.0135) ** 2) - (((pt.z - 1.423) / 0.0085) ** 2))
                    * smoothstep(-0.096, -0.112, pt.y)
                )
                # Philtrum dip strictly between subnasale (z <= 1.383) and upper lip border (z >= 1.369)
                philtrum_w = (
                    math.exp(-((pt.x / 0.018) ** 2) - (((pt.z - 1.376) / 0.0052) ** 2))
                    * smoothstep(1.369, 1.373, pt.z)
                    * (1.0 - smoothstep(1.380, 1.385, pt.z))
                    * front_w
                )
                # Balanced upper & lower lips sitting naturally behind the nose tip plane
                upper_lip_w = (
                    math.exp(-((pt.x / 0.021) ** 2) - (((pt.z - 1.365) / 0.0060) ** 2))
                    * front_w
                )
                lower_lip_w = (
                    math.exp(-((pt.x / 0.020) ** 2) - (((pt.z - 1.352) / 0.0072) ** 2))
                    * front_w
                )
                pt.y += (
                    -0.0034 * nose_tip_w
                    - 0.0022 * nose_bridge_w
                    + 0.0032 * nasion_w
                    + 0.0046 * philtrum_w
                    - 0.0026 * upper_lip_w
                    - 0.0016 * lower_lip_w
                )
                pt.z += 0.0015 * upper_lip_w + 0.0008 * nose_tip_w

            # Smooth, kink-free upper forehead curve right up into the hairline
            # ("Đỉnh top của trán giảm độ vát vào trong, không bị gấp khúc")
            if 1.438 <= pt.z <= 1.502 and abs(pt.x) < 0.068:
                fh_dome_w = (
                    math.exp(-((pt.x / 0.052) ** 2) - (((pt.z - 1.474) / 0.026) ** 2))
                    * smoothstep(-0.052, -0.088, pt.y)
                )
                pt.y -= 0.0092 * fh_dome_w

        # Gently RECESS the overly prominent anterior cheekbone/malar bulge ("Gò má vẫn lồi quá, giảm bớt độ lồi tròn")
        # smoothly inward (+Y) and slightly trimmer laterally (-X) so the 3/4 profile is soft and slender!
        if 0.018 <= abs(pt.x) <= 0.072 and 1.352 <= pt.z <= 1.412 and pt.y < -0.048:
            cheek_recess_w = (
                math.exp(-(((abs(pt.x) - 0.038) / 0.024) ** 2) - (((pt.z - 1.384) / 0.022) ** 2))
                * smoothstep(-0.048, -0.088, pt.y)
                * (1.0 - smoothstep(1.398, 1.412, pt.z))
            )
            pt.y += 0.0062 * cheek_recess_w
            pt.x -= math.copysign(0.0020 * cheek_recess_w, pt.x)

        # 1b. Lower top crown gently ONLY above z=1.474 (never across the visible forehead, preventing any kink!)
        if pt.z > 1.474:
            crown_drop_w = smoothstep(1.474, 1.518, pt.z)
            pt.z -= 0.0070 * crown_drop_w

        # 2. Straighten Kjjm's posterior nape / lower-occiput rim (z = 1.335..1.402, y > 0.035)
        #    forward (-Y) so the back of the neck rises vertically into the hairline without flaring backward!
        if pt.y > 0.035 and 1.330 <= pt.z <= 1.408 and abs(pt.x) < 0.068:
            nape_z_w = smoothstep(1.332, 1.356, pt.z) * (1.0 - smoothstep(1.376, 1.406, pt.z))
            nape_x_w = 1.0 - smoothstep(0.036, 0.066, abs(pt.x))
            target_nape_y = 0.049 + 0.012 * smoothstep(1.362, 1.398, pt.z)
            if pt.y > target_nape_y:
                pt.y -= (pt.y - target_nape_y) * 0.82 * nape_z_w * nape_x_w

        # 3. Gently recess ONLY concealed upper-crown scalp BEHIND the visible hairline (`pt.y > -0.062` AND `pt.z > 1.482`)
        #    so ZERO peach scalp peeks through bangs WITHOUT ever indenting or kinking the visible upper forehead!
        if pt.z > 1.482 and pt.y > -0.062:
            w_sc = smoothstep(1.482, 1.514, pt.z) * smoothstep(-0.062, -0.032, pt.y)
            dx_s = pt.x
            dy_s = pt.y - 0.005
            dz_s = pt.z - 1.445
            d_len = max(math.sqrt(dx_s * dx_s + dy_s * dy_s + dz_s * dz_s), 1e-4)
            tuck = 0.0085 * w_sc
            pt.x -= (dx_s / d_len) * tuck
            pt.y -= (dy_s / d_len) * tuck
            pt.z -= (dz_s / d_len) * tuck

    if head_obj.data.shape_keys and head_obj.data.shape_keys.key_blocks:
        for kb in head_obj.data.shape_keys.key_blocks:
            for pt in kb.data:
                apply_kjjm_head_shift_and_scalp_tuck(pt.co)
        basis_kb = head_obj.data.shape_keys.key_blocks["Basis"]
        for i, v in enumerate(head_obj.data.vertices):
            v.co = basis_kb.data[i].co.copy()
    else:
        for v in head_obj.data.vertices:
            apply_kjjm_head_shift_and_scalp_tuck(v.co)

    # 4. Iron out brow bumps & forehead wrinkles ("trán mịn hơn, không lồi lõm ở lông mày") via 16-pass Laplacian smoothing
    #    on Basis (`z ∈ [1.420, 1.500]`, `y < -0.064`, `|x| < 0.072`) and propagate exact delta to all 13 shape keys!
    n_hv = len(head_obj.data.vertices)
    fh_adj = [set() for _ in range(n_hv)]
    for e in head_obj.data.edges:
        a, b = e.vertices[0], e.vertices[1]
        fh_adj[a].add(b)
        fh_adj[b].add(a)
    orig_fh = [v.co.copy() for v in head_obj.data.vertices]
    cur_fh = [v.co.copy() for v in head_obj.data.vertices]
    fh_weights = []
    for co in orig_fh:
        w_tot = 0.0
        # Forehead smoothing (brow to hairline)
        if co.y < -0.064 and 1.420 <= co.z <= 1.500 and abs(co.x) < 0.072:
            wz = smoothstep(1.420, 1.434, co.z) * (1.0 - smoothstep(1.486, 1.500, co.z))
            wx = 1.0 - smoothstep(0.050, 0.072, abs(co.x))
            wy = smoothstep(-0.064, -0.092, co.y)
            w_tot = max(w_tot, wz * wx * wy)
        # Cheek smoothing (softens any sharp cheekbone ridge into a smooth round sphere, staying clear of eyes/nose/lips!)
        if co.y < -0.018 and 1.344 <= co.z <= 1.404 and 0.024 <= abs(co.x) <= 0.076:
            cwz = smoothstep(1.344, 1.358, co.z) * (1.0 - smoothstep(1.390, 1.404, co.z))
            cwx = smoothstep(0.024, 0.036, abs(co.x)) * (1.0 - smoothstep(0.064, 0.076, abs(co.x)))
            cwy = smoothstep(-0.018, -0.052, co.y)
            w_tot = max(w_tot, 0.72 * cwz * cwx * cwy)
        fh_weights.append(w_tot)
    for _pass in range(16):
        nxt_fh = [p.copy() for p in cur_fh]
        for i, w_fh in enumerate(fh_weights):
            if w_fh <= 1e-4 or not fh_adj[i]:
                continue
            avg = sum((cur_fh[nb] for nb in fh_adj[i]), Vector((0.0, 0.0, 0.0))) / len(fh_adj[i])
            nxt_fh[i] = cur_fh[i].lerp(avg, 0.64 * w_fh)
        cur_fh = nxt_fh
    fh_deltas = [cur_fh[i] - orig_fh[i] for i in range(n_hv)]
    if head_obj.data.shape_keys and head_obj.data.shape_keys.key_blocks:
        for kb in head_obj.data.shape_keys.key_blocks:
            for i, d in enumerate(fh_deltas):
                if d.length_squared > 1e-12:
                    kb.data[i].co += d
        basis_kb = head_obj.data.shape_keys.key_blocks["Basis"]
        for i, v in enumerate(head_obj.data.vertices):
            v.co = basis_kb.data[i].co.copy()
    else:
        for i, d in enumerate(fh_deltas):
            if d.length_squared > 1e-12:
                head_obj.data.vertices[i].co += d
    head_obj.data.update()

    if hair_obj:
        # Center of hemispherical back-of-head dome for smooth rounded bob crown ("bo tròn hình bán cầu")
        # Lowered smoothly in lockstep with skull crown (-10.5mm above z=1.450) so crown is never overly tall!
        dome_c = Vector((0.0, 0.004, 1.438))
        dome_r_max = 0.100
        for v in hair_obj.data.vertices:
            v.co.z += neck_shorten_dz
            # Lower hair crown 1:1 with skull crown above z=1.474 & bring front bangs root gently forward with upper forehead
            if v.co.z > 1.474:
                v.co.z -= 0.0070 * smoothstep(1.474, 1.518, v.co.z)
            if 1.448 <= v.co.z <= 1.502 and v.co.y < -0.045 and abs(v.co.x) < 0.072:
                bang_fwd = smoothstep(1.448, 1.476, v.co.z) * smoothstep(-0.045, -0.082, v.co.y) * (1.0 - smoothstep(0.048, 0.072, abs(v.co.x)))
                v.co.y -= 0.0052 * bang_fwd
            # Match face & forehead horizontal width expansion 1:1 so bangs & temples never clip!
            if v.co.z >= 1.318:
                h_w_z = smoothstep(1.318, 1.360, v.co.z) * (1.0 - smoothstep(1.505, 1.545, v.co.z))
                h_fh_extra = smoothstep(1.425, 1.468, v.co.z) * (1.0 - smoothstep(1.495, 1.535, v.co.z))
                v.co.x *= 1.0 + 0.042 * h_w_z + 0.033 * h_fh_extra
            # 1) Give upper-forehead V-part & front crown bangs (`z >= 1.465`, `y < 0.01`) +3.5mm fuller root coverage!
            if v.co.z > 1.462 and v.co.y < 0.015 and abs(v.co.x) < 0.078:
                part_cov = smoothstep(1.462, 1.495, v.co.z) * smoothstep(0.015, -0.045, v.co.y) * (1.0 - smoothstep(0.045, 0.078, abs(v.co.x)))
                v.co.z += 0.0032 * part_cov
                v.co.y -= 0.0028 * part_cov
            # 2) Round pointy back-of-head hair bulge seamlessly into a smooth spherical hemisphere (`y > 0.015`, `z >= 1.345`)
            if v.co.y > 0.015 and v.co.z >= 1.345:
                rel = v.co - dome_c
                dist = rel.length
                if dist > dome_r_max:
                    back_w = smoothstep(0.015, 0.062, v.co.y) * smoothstep(1.345, 1.375, v.co.z)
                    target_r = dome_r_max + (dist - dome_r_max) * 0.25
                    new_pos = dome_c + rel.normalized() * target_r
                    v.co = v.co.lerp(new_pos, back_w)
        hair_obj.data.update()

    # 2. Build 100% pure all-quad Studio Female Body (`Mesh_Body`) + 53-bone `Armature`!
    # Cut `trim_head_fn` right along `Mesh_Face_Kjjm`'s lowered `z_cut` (`1.316 + 0.25 * clamp(...)`) so rim edges meet 1:1 with zero overlap shadow!
    studio_body, arm_obj = create_studio_female_body_and_rig(
        arm_name="Armature",
        body_name="Mesh_Body",
        trim_head_fn=lambda p: abs(p.x) < 0.125 and p.z > (1.318 + 0.25 * clamp(p.y + 0.09, 0.0, 0.16)),
        head_bone_pos=(0.0, -0.0150, 1.3750),
    )
    # Sculpt anatomical submental chin bevel (`độ vát dưới cằm`) & fuse Studio Neck 360° contour into `Mesh_Face_Kjjm`!
    match_neck_to_head_rim(
        studio_body,
        head_obj,
        z_band_low=1.268,
        z_band_high=1.375,
        inset=0.0003,
        is_closed_head=False,
    )

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    ebones = arm_obj.data.edit_bones
    for bname in ("spine_02", "neck_01", "head", "hand_l", "hand_r"):
        if bname in ebones and bname in kjj_axes:
            eb = ebones[bname]
            length = max(0.035, eb.length)
            ky, kz = kjj_axes[bname]
            eb.tail = eb.head + ky * length
            eb.align_roll(kz)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Assign unified porcelain-peach skin material (`Mat_Body_Kjjm`) with packed sRGB `KjjmBodySkinTex`!
    kjj_skin_img = bpy.data.images.new("KjjmBodySkinTex", width=8, height=8, alpha=False)
    kjj_skin_img.colorspace_settings.name = "sRGB"
    kjj_px = [skin_srgb[0], skin_srgb[1], skin_srgb[2], 1.0] * 64
    kjj_skin_img.pixels[:] = kjj_px
    kjj_skin_img.update()
    kjj_skin_img.pack()

    mat_body = bpy.data.materials.new("Mat_Body_Kjjm")
    mat_body.use_nodes = True
    nt_kb = mat_body.node_tree
    bsdf_b = next(n for n in nt_kb.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf_b.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    tex_kb = nt_kb.nodes.new("ShaderNodeTexImage")
    tex_kb.image = kjj_skin_img
    tex_kb.label = "KjjmBodySkinTex"
    nt_kb.links.new(tex_kb.outputs["Color"], bsdf_b.inputs["Base Color"])
    bsdf_b.inputs["Roughness"].default_value = 0.50
    if "Specular IOR Level" in bsdf_b.inputs:
        bsdf_b.inputs["Specular IOR Level"].default_value = 0.26
    _ = skin_lin
    studio_body.data.materials.clear()
    studio_body.data.materials.append(mat_body)
    for p in studio_body.data.polygons:
        p.material_index = 0
        p.use_smooth = True

    if head_obj.data.materials and head_obj.data.materials[0].node_tree:
        bsdf_hf = next((n for n in head_obj.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf_hf:
            bsdf_hf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
            if "Specular IOR Level" in bsdf_hf.inputs:
                bsdf_hf.inputs["Specular IOR Level"].default_value = 0.26

    # Re-parent Head & Hair onto `arm_obj`
    for h_part in (head_obj, hair_obj):
        if not h_part:
            continue
        for m in list(h_part.modifiers):
            if m.type == "ARMATURE":
                m.object = arm_obj
        h_part.parent = arm_obj
        h_part.matrix_parent_inverse.identity()

    # 3. Align Wristwatch (`Mesh_Watch*`) coaxially onto Studio Left Wrist (`lowerarm_l` -> `hand_l`)
    watch_objs = [o for o in bpy.data.objects if o.type == "MESH" and "Watch" in o.name]
    if watch_objs:
        old_la = old_arm.data.bones["lowerarm_l"]
        old_ha = old_arm.data.bones["hand_l"]
        new_la = arm_obj.data.bones["lowerarm_l"]
        new_ha = arm_obj.data.bones["hand_l"]
        old_dir = (old_ha.head_local - old_la.head_local).normalized()
        new_dir = (new_ha.head_local - new_la.head_local).normalized()
        old_pos = old_la.head_local.lerp(old_ha.head_local, 0.90)
        new_pos = new_la.head_local.lerp(new_ha.head_local, 0.90)
        rot_m = old_dir.rotation_difference(new_dir).to_matrix()
        for wo in watch_objs:
            for m in list(wo.modifiers):
                wo.modifiers.remove(m)
            for v in wo.data.vertices:
                v.co = new_pos + (rot_m @ (v.co - old_pos))
            wo.data.update()
            wo.vertex_groups.clear()
            vg_w = wo.vertex_groups.new(name="lowerarm_l")
            vg_w.add(list(range(len(wo.data.vertices))), 1.0, "REPLACE")
            wo.parent = arm_obj
            wo.matrix_parent_inverse.identity()
            am_w = wo.modifiers.new(name="Armature", type="ARMATURE")
            am_w.object = arm_obj

    # 4. Fit Shoes (`Mesh_Shoes_*`, `Mesh_CrocsHoles_*`) & tuck 5-toed anatomical feet cleanly inside!
    shoe_objs = [
        o for o in bpy.data.objects
        if o.type == "MESH" and ("Shoes" in o.name or "Crocs" in o.name)
    ]
    tuck_feet_inside_shoes(studio_body, shoe_objs, inner_margin=0.0032)
    for so in shoe_objs:
        for m in list(so.modifiers):
            if m.type == "ARMATURE":
                m.object = arm_obj
        so.parent = arm_obj
        so.matrix_parent_inverse.identity()

    # 5. Weld, pose into 27° A-pose, and soft-drape Black Lotus Tee & Indigo Denim Shorts!
    bot_obj = bpy.data.objects.get("Mesh_Bottom")
    wb_obj = bpy.data.objects.get("Mesh_Bottom_Default_Waistband")
    st_obj = bpy.data.objects.get("Mesh_Bottom_Default_Stitching")
    top_obj = bpy.data.objects.get("Mesh_Top_Default")
    col_obj = bpy.data.objects.get("Mesh_Top_Default_Collar")

    # CRITICAL FIX: Weld 500 split interior triangle edges on `Mesh_Top_Default` (within 0.8mm, preserving UVs!)
    # BEFORE posing/draping so the back & shoulder panels NEVER split or tear!
    for g_weld in (top_obj, col_obj):
        if not g_weld:
            continue
        bm_w = bmesh.new()
        dvert_w = bm_w.verts.layers.deform.verify()
        bm_w.from_mesh(g_weld.data)
        _ = dvert_w
        bmesh.ops.remove_doubles(bm_w, verts=bm_w.verts, dist=0.0008)
        bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
        bm_w.to_mesh(g_weld.data)
        bm_w.free()
        g_weld.data.update()

    # Pose tee & collar via `old_arm` so sleeves rotate cleanly from 9° into our new 27° A-pose!
    pose_donor_meshes_to_target_rig(old_arm, arm_obj, [top_obj, col_obj])
    bpy.data.objects.remove(old_arm, do_unlink=True)

    # Gently seat denim shorts (-2.2cm Z, -0.8cm Y upright alignment) & trim lower thigh-cuff flare
    # while preserving 3D layered rear pocket relief (zero pocket Z-fighting!)
    for g in (bot_obj, wb_obj, st_obj):
        if not g:
            continue
        for m in list(g.modifiers):
            g.modifiers.remove(m)
        for v in g.data.vertices:
            v.co.z -= 0.020
            v.co.y -= 0.007
            if v.co.z <= 0.81 and (abs(v.co.x) > 0.095 or v.co.y > 0.03):
                flare_t = (1.0 - smoothstep(0.67, 0.81, v.co.z))
                v.co.x *= 1.0 - 0.085 * flare_t * smoothstep(0.095, 0.16, abs(v.co.x))
                if v.co.y > 0.03:
                    v.co.y -= 0.012 * flare_t * smoothstep(0.03, 0.09, v.co.y)
        for p in g.data.polygons:
            p.use_smooth = True
        g.data.update()

    if bot_obj:
        smooth_clearance_field_over_colliders(bot_obj, [studio_body], min_clearance=0.0056, z_min=0.64, z_max=0.98, passes=4)
        transfer_weights_from_body(bot_obj, studio_body, arm_obj, factor=0.52, repeat=3)
    if wb_obj:
        smooth_clearance_field_over_colliders(wb_obj, [studio_body], min_clearance=0.0072, z_min=0.90, z_max=0.99, passes=3)
        transfer_weights_from_body(wb_obj, studio_body, arm_obj, factor=0.52, repeat=3)
    if st_obj and bot_obj:
        bm_bn = bmesh.new()
        bm_bn.from_mesh(bot_obj.data)
        bmesh.ops.recalc_face_normals(bm_bn, faces=bm_bn.faces)
        bm_bn.to_mesh(bot_obj.data)
        bm_bn.free()
        bot_obj.data.update()
        smooth_clearance_field_over_colliders(st_obj, [studio_body], min_clearance=0.0078, z_min=0.75, z_max=0.95, passes=3)
        smooth_clearance_field_over_colliders(st_obj, [bot_obj], min_clearance=0.0018, z_min=0.75, z_max=0.95, passes=2)
        transfer_weights_from_body(st_obj, studio_body, arm_obj, factor=0.52, repeat=3)

    if top_obj:
        # Seat tee & crew collar cleanly onto Studio Body's horizontal shoulders & carved trapezius,
        # shift -0.8cm forward (-Y), and extend rear center hem -2.0cm Z so zero lower-back skin ever peeks!
        for g_sh in (top_obj, col_obj):
            if not g_sh:
                continue
            for v in g_sh.data.vertices:
                ax = abs(v.co.x)
                trap_dip = (math.sin(clamp((ax - 0.045) / 0.082, 0.0, 1.0) * math.pi) ** 1.3) * smoothstep(1.18, 1.27, v.co.z)
                outer_sh_lift = smoothstep(0.105, 0.168, ax) * smoothstep(1.14, 1.24, v.co.z)
                v.co.z -= 0.024 + 0.008 * smoothstep(1.10, 1.28, v.co.z) + 0.0085 * trap_dip - 0.0095 * outer_sh_lift
                v.co.y -= 0.008 * smoothstep(0.92, 1.26, v.co.z)
                if g_sh == top_obj and v.co.y > 0.015 and v.co.z < 1.04:
                    back_hem_drop = (1.0 - smoothstep(0.93, 1.03, v.co.z)) * smoothstep(0.015, 0.075, v.co.y)
                    v.co.z -= 0.020 * back_hem_drop
            g_sh.data.update()

        bpy.context.view_layer.objects.active = top_obj
        cs_t = top_obj.modifiers.new(name="TeeSoftRelax", type="CORRECTIVE_SMOOTH")
        cs_t.factor = 0.50
        cs_t.iterations = 5
        cs_t.smooth_type = "LENGTH_WEIGHTED"
        cs_t.use_only_smooth = True
        bpy.ops.object.modifier_apply(modifier=cs_t.name)
        regularize_garment_boundary_loops(top_obj, iterations=6)
        top_cols_kjj = [studio_body] + ([bot_obj] if bot_obj else []) + ([wb_obj] if wb_obj else [])
        smooth_clearance_field_over_colliders(top_obj, top_cols_kjj, min_clearance=0.0045, z_min=0.90, z_max=0.98, passes=3)
        smooth_clearance_field_over_colliders(top_obj, [studio_body], min_clearance=0.0086, z_min=0.86, z_max=1.34, passes=5)
        for p in top_obj.data.polygons:
            p.use_smooth = True
        transfer_weights_from_body(top_obj, studio_body, arm_obj, factor=0.55, repeat=3)
    if col_obj:
        # Remove the torn/legacy disconnected `Ribbed crew-neck band` mesh completely so ZERO grey jagged
        # collar gaps/tears ever appear on Kjjm's black crew-neck T-shirt!
        bpy.data.objects.remove(col_obj, do_unlink=True)
        col_obj = None
        # Add a crisp, 100% watertight, smooth extruded black collar binding directly on `top_obj`'s neckline rim!
        if top_obj:
            bm_tc = bmesh.new()
            bm_tc.from_mesh(top_obj.data)
            neck_edges = [
                e for e in bm_tc.edges
                if e.is_boundary
                and 0.5 * (e.verts[0].co.z + e.verts[1].co.z) > 1.18
                and abs(0.5 * (e.verts[0].co.x + e.verts[1].co.x)) < 0.135
            ]
            if neck_edges:
                ret_ex = bmesh.ops.extrude_edge_only(bm_tc, edges=neck_edges)
                ex_verts = [g for g in ret_ex["geom"] if isinstance(g, bmesh.types.BMVert)]
                for ev in ex_verts:
                    # Tuck rolled collar hem cleanly 4mm inward & 2mm downward for a finished seamless crew-neck edge!
                    r_xy = max(math.hypot(ev.co.x, ev.co.y + 0.008), 1e-4)
                    ev.co.x -= (ev.co.x / r_xy) * 0.0042
                    ev.co.y -= ((ev.co.y + 0.008) / r_xy) * 0.0042
                    ev.co.z -= 0.0018
                bmesh.ops.recalc_face_normals(bm_tc, faces=bm_tc.faces)
            bm_tc.to_mesh(top_obj.data)
            bm_tc.free()
            for p in top_obj.data.polygons:
                p.use_smooth = True
            top_obj.data.update()
            transfer_weights_from_body(top_obj, studio_body, arm_obj, factor=0.55, repeat=3)

    # Clear any glTF importer bone custom_shape Icosphere before exporting!
    for pb in arm_obj.pose.bones:
        pb.custom_shape = None
    for o in list(bpy.data.objects):
        if o.type == "MESH" and (o.name.startswith("Icosphere") or o.name.startswith("Cube")):
            bpy.data.objects.remove(o, do_unlink=True)

    export_glb(KJJ_STUDIO_OUT_PATH, include_morphs=True)
    print(f"  Built Kjjm Studio Mesh_Body: verts={len(studio_body.data.vertices)}, faces={len(studio_body.data.polygons)}")


def sample_body_radial_envelope(body_obj, z_val: float, dz: float, n_angles: int, cx: float = 0.0, cy: float = -0.005, x_sign: int = 0):
    """
    Samples the outer radial silhouette R(theta) of `body_obj` around `(cx, cy)` within `[z_val - dz, z_val + dz]`,
    bridging concave clefts softly via circular Gaussian smoothing so lofted skirts/trousers drape like real cloth!
    `x_sign`: 0 = full torso/hips, +1 = left leg (x > 0), -1 = right leg (x < 0).
    """
    # Exclude arm & hand vertices (by bone weights OR lateral X > 0.158) so skirts & pants NEVER measure hanging hands!
    arm_hand_gids = {
        vg.index
        for vg in body_obj.vertex_groups
        if any(k in vg.name for k in ("clavicle_", "upperarm_", "lowerarm_", "hand_", "thumb_", "index_", "middle_", "ring_", "pinky_"))
    }
    radii = [0.045] * n_angles
    for v in body_obj.data.vertices:
        co = v.co
        if abs(co.z - z_val) > dz:
            continue
        if arm_hand_gids:
            arm_w = sum(g.weight for g in v.groups if g.group in arm_hand_gids)
            if arm_w > 0.20:
                continue
        if x_sign == 0 and abs(co.x) > 0.156:
            continue  # exclude hanging arms/hands at ALL heights z!
        if x_sign > 0 and (co.x < 0.004 or co.x > 0.162):
            continue
        if x_sign < 0 and (co.x > -0.004 or co.x < -0.162):
            continue
        dx = co.x - cx
        dy = co.y - cy
        r = math.hypot(dx, dy)
        ang = math.atan2(dy, dx)  # [-pi, pi]
        u = (ang + math.pi) / (2.0 * math.pi)
        idx = int(round(u * n_angles)) % n_angles
        if r > radii[idx]:
            radii[idx] = r

    # Fill empty angular bins from nearest populated neighbors, then apply max-dilate + Gaussian cloth bridge
    for _ in range(6):
        filled = list(radii)
        for i in range(n_angles):
            nb_max = max(radii[(i - 1) % n_angles], radii[i], radii[(i + 1) % n_angles])
            filled[i] = max(radii[i], nb_max * 0.96)
        radii = filled
    for _ in range(5):
        sm = []
        for i in range(n_angles):
            val = (
                0.15 * radii[(i - 2) % n_angles]
                + 0.24 * radii[(i - 1) % n_angles]
                + 0.22 * radii[i]
                + 0.24 * radii[(i + 1) % n_angles]
                + 0.15 * radii[(i + 2) % n_angles]
            )
            sm.append(max(val, radii[i] * 0.985))
        radii = sm
    return radii


def measure_leg_center(body_obj, z_val: float, dz: float, side_sign: int):
    """Computes actual `(cx, cy)` centroid of left (+1) or right (-1) leg cross-section at height `z_val` (excluding arms/hands)."""
    arm_hand_gids = {
        vg.index
        for vg in body_obj.vertex_groups
        if any(k in vg.name for k in ("upperarm_", "lowerarm_", "hand_", "thumb_", "index_", "middle_", "ring_", "pinky_"))
    }
    xs = []
    ys = []
    for v in body_obj.data.vertices:
        co = v.co
        if abs(co.z - z_val) > dz:
            continue
        if arm_hand_gids and sum(g.weight for g in v.groups if g.group in arm_hand_gids) > 0.20:
            continue
        if side_sign > 0 and 0.005 < co.x < 0.158:
            xs.append(co.x)
            ys.append(co.y)
        elif side_sign < 0 and -0.158 < co.x < -0.005:
            xs.append(co.x)
            ys.append(co.y)
    if not xs:
        return (side_sign * 0.082, -0.010)
    return (0.5 * (min(xs) + max(xs)), 0.5 * (min(ys) + max(ys)))


def build_lofted_skirt_mesh(
    name: str,
    body_obj,
    arm_obj,
    z_waist: float,
    z_hem: float,
    n_cols: int,
    n_rows: int,
    pleated: bool,
):
    """Builds an ultra-smooth, plush-hemmed all-quad Skirt (`Mesh_Skirt_Pleated` or `Mesh_Skirt_MidiWrap`)."""
    bm = bmesh.new()
    uv_lay = bm.loops.layers.uv.new("UVMap")

    # Add turned-in inner waist lip (row 0) and turned-under bottom hem lip (last row) for real cloth thickness!
    z_samples = [z_waist - 0.006] + [
        z_waist - (z_waist - z_hem) * (r / (n_rows - 1)) for r in range(n_rows)
    ] + [z_hem + 0.006]
    is_inner_lip = [True] + [False] * n_rows + [True]

    rings = []
    cy_torso = -0.006
    for r_idx, z_val in enumerate(z_samples):
        t = clamp((z_waist - z_val) / max(z_waist - z_hem, 1e-4), 0.0, 1.0)
        base_radii = sample_body_radial_envelope(body_obj, clamp(z_val, 0.40, z_waist), 0.024, n_cols, 0.0, cy_torso, 0)
        ring_verts = []
        for c_idx in range(n_cols):
            ang = -math.pi + (2.0 * math.pi * c_idx) / n_cols
            r_body = base_radii[c_idx]
            if pleated:
                # High-waist soft A-line pleated mini skirt: fitted hip yoke -> 20 soft sinusoidal knife pleats
                flare = 0.0068 + 0.025 * math.pow(t, 1.25)
                pleat_env = smoothstep(0.16, 0.78, t)
                pleat_wave = 0.0036 * pleat_env * math.sin(20.0 * ang)
                rad = r_body + flare + pleat_wave
            else:
                # Chic soft-drape wrap midi skirt: sleek tailored hip -> fluid knee stride ease + front wrap overlap fold
                flare = 0.0072 + 0.019 * smoothstep(0.20, 0.92, t)
                wrap_ang = -0.58 * math.pi - 0.22 * t
                d_wrap = math.atan2(math.sin(ang - wrap_ang), math.cos(ang - wrap_ang))
                wrap_ridge = 0.0038 * math.exp(-((d_wrap / 0.16) ** 2)) * (0.4 + 0.6 * t)
                rad = r_body + flare + wrap_ridge

            if is_inner_lip[r_idx]:
                rad -= 0.0032
            vx = rad * math.cos(ang)
            vy = cy_torso + rad * math.sin(ang)
            ring_verts.append(bm.verts.new((vx, vy, z_val)))
        rings.append(ring_verts)

    bm.verts.ensure_lookup_table()
    total_r = len(rings)
    for r in range(total_r - 1):
        v_top = 1.0 - r / (total_r - 1)
        v_bot = 1.0 - (r + 1) / (total_r - 1)
        for c in range(n_cols):
            cn = (c + 1) % n_cols
            u0 = c / n_cols
            u1 = (c + 1) / n_cols
            f = bm.faces.new((rings[r][c], rings[r + 1][c], rings[r + 1][cn], rings[r][cn]))
            f.smooth = True
            f.loops[0][uv_lay].uv = (u0, v_top)
            f.loops[1][uv_lay].uv = (u0, v_bot)
            f.loops[2][uv_lay].uv = (u1, v_bot)
            f.loops[3][uv_lay].uv = (u1, v_top)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj

    cs = obj.modifiers.new(name="SkirtSoftDrape", type="CORRECTIVE_SMOOTH")
    cs.factor = 0.55
    cs.iterations = 4 if pleated else 8
    cs.smooth_type = "LENGTH_WEIGHTED"
    cs.use_only_smooth = True
    bpy.ops.object.modifier_apply(modifier=cs.name)

    smooth_clearance_field_over_colliders(obj, [body_obj], min_clearance=0.0075, z_min=z_hem - 0.02, z_max=z_waist + 0.02, passes=4)
    transfer_weights_from_body(obj, body_obj, arm_obj, factor=0.62, repeat=5)
    return obj


def build_tailored_long_pants_mesh(body_obj, arm_obj, z_waist: float, z_crotch: float, z_ankle: float):
    """
    Builds 100% poke-proof, silky-soft Tailored High-Waist Straight-Leg Trousers (`Mesh_LongPants`):
    Constructs closed watertight trouser leg + pelvis/hip volumes around `body_obj`, unifies via
    smooth Voxel Remesh (4.5mm) + Corrective Cloth Smooth, trims clean waist & ankle openings,
    unwraps clean cylindrical garment UVs, and enforces >= 8mm clearance over `body_obj`!
    """
    bm = bmesh.new()
    n_ang = 36

    # 1. Closed pelvis/hip/waist trouser block (z_crotch - 0.012 .. z_waist + 0.025) tapering smoothly into thighs (zero horizontal box shelf!)
    n_hip_r = 18
    hip_rings = []
    cy_t = -0.006
    for r in range(n_hip_r):
        t = r / (n_hip_r - 1)  # 0 at crotch base -> 1 at waist top
        zv = (z_crotch - 0.010) + t * ((z_waist + 0.025) - (z_crotch - 0.010))
        rads = sample_body_radial_envelope(body_obj, clamp(zv, z_crotch + 0.015, z_waist), 0.024, n_ang, 0.0, cy_t, 0)
        # Taper lower 35% of pelvis block smoothly inward & pinch center crotch saddle so hip flows seamlessly into legs!
        crotch_taper = 1.0 - smoothstep(0.0, 0.38, t)
        rv = []
        for c in range(n_ang):
            ang = -math.pi + (2.0 * math.pi * c) / n_ang
            rad = rads[c] + 0.0085 - 0.016 * crotch_taper
            vx = rad * math.cos(ang) * (1.0 - 0.10 * crotch_taper)
            # Pinch front/back center (cos(ang) ~ 0) gently at crotch base to form natural trouser saddle
            saddle_pinch = 1.0 - 0.28 * crotch_taper * (1.0 - abs(math.cos(ang)))
            vy = cy_t + rad * math.sin(ang) * saddle_pinch
            rv.append(bm.verts.new((vx, vy, zv)))
        hip_rings.append(rv)
    for r in range(n_hip_r - 1):
        for c in range(n_ang):
            cn = (c + 1) % n_ang
            bm.faces.new((hip_rings[r][c], hip_rings[r + 1][c], hip_rings[r + 1][cn], hip_rings[r][cn]))
    bmesh.ops.contextual_create(bm, geom=hip_rings[0])
    bmesh.ops.contextual_create(bm, geom=hip_rings[-1])

    # 2. Closed Left (+1) & Right (-1) straight-tapered trouser leg solids (z_ankle - 0.025 .. z_crotch + 0.045)
    n_leg_r = 26
    for side in (-1, 1):
        leg_rings = []
        for r in range(n_leg_r):
            t = r / (n_leg_r - 1)  # 0 at ankle -> 1 at upper thigh/crotch
            zv = (z_ankle - 0.025) + t * ((z_crotch + 0.045) - (z_ankle - 0.025))
            zs_clamped = clamp(zv, z_ankle, z_crotch + 0.02)
            cx_l, cy_l = measure_leg_center(body_obj, zs_clamped, 0.025, side)
            rads = sample_body_radial_envelope(body_obj, zs_clamped, 0.025, n_ang, cx_l, cy_l, side)
            # Generous straight-leg trouser drape below knee (+16mm at ankle/calf -> +9.5mm at upper thigh)
            ease = 0.0165 - 0.0070 * smoothstep(0.25, 0.85, t)
            rv = []
            for c in range(n_ang):
                ang = -math.pi + (2.0 * math.pi * c) / n_ang
                rad = max(rads[c] + ease, 0.056)
                vx = cx_l + rad * math.cos(ang)
                # Keep inner thigh seam slightly separated below crotch so legs never web together!
                if zv < z_crotch - 0.015:
                    if side > 0:
                        vx = max(vx, 0.007)
                    else:
                        vx = min(vx, -0.007)
                vy = cy_l + rad * math.sin(ang)
                rv.append(bm.verts.new((vx, vy, zv)))
            leg_rings.append(rv)
        for r in range(n_leg_r - 1):
            for c in range(n_ang):
                cn = (c + 1) % n_ang
                bm.faces.new((leg_rings[r][c], leg_rings[r + 1][c], leg_rings[r + 1][cn], leg_rings[r][cn]))
        bmesh.ops.contextual_create(bm, geom=leg_rings[0])
        bmesh.ops.contextual_create(bm, geom=leg_rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Mesh_LongPants")
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new("Mesh_LongPants", me)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj

    rem = obj.modifiers.new(name="PantsRemesh", type="REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = 0.0046
    bpy.ops.object.modifier_apply(modifier=rem.name)

    cs = obj.modifiers.new(name="PantsSmooth", type="CORRECTIVE_SMOOTH")
    cs.factor = 0.80
    cs.iterations = 28
    cs.smooth_type = "LENGTH_WEIGHTED"
    cs.use_only_smooth = True
    bpy.ops.object.modifier_apply(modifier=cs.name)

    # Slice crisp horizontal waist top (z > z_waist) and ankle cuffs (z < z_ankle)
    bm_trim = bmesh.new()
    bm_trim.from_mesh(obj.data)
    bmesh.ops.bisect_plane(
        bm_trim,
        geom=bm_trim.verts[:] + bm_trim.edges[:] + bm_trim.faces[:],
        plane_co=(0.0, 0.0, z_waist),
        plane_no=(0.0, 0.0, 1.0),
        clear_outer=True,
    )
    bmesh.ops.bisect_plane(
        bm_trim,
        geom=bm_trim.verts[:] + bm_trim.edges[:] + bm_trim.faces[:],
        plane_co=(0.0, 0.0, z_ankle),
        plane_no=(0.0, 0.0, -1.0),
        clear_outer=True,
    )
    bm_trim.to_mesh(obj.data)
    bm_trim.free()

    dec = obj.modifiers.new(name="PantsDecimate", type="DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = 0.28
    bpy.ops.object.modifier_apply(modifier=dec.name)

    # Assign clean cylindrical garment UVs
    bm_uv = bmesh.new()
    bm_uv.from_mesh(obj.data)
    uv_lay = bm_uv.loops.layers.uv.verify()
    for f in bm_uv.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            ref_x = (0.08 if co.x >= 0 else -0.08) if co.z < z_crotch else 0.0
            u = (math.atan2(co.y + 0.008, co.x - ref_x) + math.pi) / (2.0 * math.pi)
            v = clamp((co.z - z_ankle) / max(z_waist - z_ankle, 1e-4), 0.0, 1.0)
            loop[uv_lay].uv = (u, v)
    bm_uv.to_mesh(obj.data)
    bm_uv.free()

    smooth_clearance_field_over_colliders(obj, [body_obj], min_clearance=0.0082, z_min=z_ankle - 0.01, z_max=z_waist + 0.01, passes=5)
    transfer_weights_from_body(obj, body_obj, arm_obj, factor=0.58, repeat=4)
    return obj


def build_studio_draped_top_mesh(
    name: str,
    body_obj,
    arm_obj,
    is_oversize: bool,
):
    """
    Constructs a luxury soft-drape Short-Sleeve Knit Blouse (`Mesh_Top`) or Relaxed Oversize Tee
    (`Mesh_Top_Oversize`) directly from `body_obj`'s pure 27° A-pose Studio Female topology:
    - Razor-straight `bisect_plane` elliptical crew/scoop neckline, circular sleeve cuffs & horizontal waist hem!
    - Natural knit fabric bridge across sternum cleavage & underbust (drapes like soft cloth, not vacuum body-paint!).
    """
    obj = body_obj.copy()
    obj.data = body_obj.data.copy()
    obj.name = name
    obj.data.name = name
    bpy.context.collection.objects.link(obj)
    for mod in list(obj.modifiers):
        obj.modifiers.remove(mod)

    z_hem = 0.848 if is_oversize else 0.875
    slv_len = 0.168 if is_oversize else 0.112

    sh_l = arm_obj.data.bones["upperarm_l"].head_local.copy()
    el_l = arm_obj.data.bones["lowerarm_l"].head_local.copy()
    u_l = (el_l - sh_l).normalized()
    sh_r = arm_obj.data.bones["upperarm_r"].head_local.copy()
    el_r = arm_obj.data.bones["lowerarm_r"].head_local.copy()
    u_r = (el_r - sh_r).normalized()

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    # CRITICAL: Weld glTF UV-split seams (center-back spine & side waist) BEFORE draping & smoothing so zero back split ever opens!
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Pre-prune lower legs (z < z_hem - 0.05), forearms/hands far past sleeve cuff, AND tight circular neck hole!
    rx_neck = 0.060 if is_oversize else 0.056
    ry_neck = 0.060 if is_oversize else 0.056
    pre_del = []
    for f in bm.faces:
        fc = f.calc_center_median()
        if fc.z > 1.305:
            pre_del.append(f)  # strip any head/ear/upper-neck islands above collar!
        elif fc.z < z_hem - 0.045 and abs(fc.x) < 0.175:
            pre_del.append(f)
        elif fc.x > 0.145 and (fc - sh_l).dot(u_l) > slv_len + 0.035:
            pre_del.append(f)
        elif fc.x < -0.145 and (fc - sh_r).dot(u_r) > slv_len + 0.035:
            pre_del.append(f)
        elif fc.z > 1.245 and ((fc.x / rx_neck) ** 2 + ((fc.y - 0.004) / ry_neck) ** 2) < 1.0:
            pre_del.append(f)
    if pre_del:
        bmesh.ops.delete(bm, geom=pre_del, context="FACES")
    loose0 = [v for v in bm.verts if not v.link_faces]
    if loose0:
        bmesh.ops.delete(bm, geom=loose0, context="VERTS")

    # 1. Razor-clean horizontal waist hem slice
    torso_geom = (
        [v for v in bm.verts if abs(v.co.x) < 0.185]
        + [e for e in bm.edges if all(abs(v.co.x) < 0.185 for v in e.verts)]
        + [f for f in bm.faces if all(abs(v.co.x) < 0.185 for v in f.verts)]
    )
    bmesh.ops.bisect_plane(
        bm,
        geom=torso_geom,
        plane_co=(0.0, 0.0, z_hem),
        plane_no=(0.0, 0.0, -1.0),
        clear_outer=True,
    )

    # 2. Razor-clean circular left & right sleeve cuff slices perpendicular to 27° upper-arm axes
    for sgn, sh_p, u_dir in ((1.0, sh_l, u_l), (-1.0, sh_r, u_r)):
        arm_vs = [v for v in bm.verts if v.co.x * sgn > 0.135]
        arm_vset = set(arm_vs)
        arm_geom = (
            arm_vs
            + [e for e in bm.edges if all(v in arm_vset for v in e.verts)]
            + [f for f in bm.faces if all(v in arm_vset for v in f.verts)]
        )
        if arm_geom:
            bmesh.ops.bisect_plane(
                bm,
                geom=arm_geom,
                plane_co=sh_p + u_dir * slv_len,
                plane_no=u_dir,
                clear_outer=True,
            )

    # 3. Project open crew neckline boundary onto a smooth, tailored circular collar ring at z=1.278m!
    for v in bm.verts:
        if v.co.z > 1.235 and abs(v.co.x) < 0.095 and any(e.is_boundary for e in v.link_edges):
            ang = math.atan2(v.co.y - 0.004, v.co.x)
            v.co.x = rx_neck * math.cos(ang)
            v.co.y = 0.004 + ry_neck * math.sin(ang)
            v.co.z = 1.278 + 0.014 * math.sin(ang)

    loose1 = [v for v in bm.verts if not v.link_faces]
    if loose1:
        bmesh.ops.delete(bm, geom=loose1, context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # 4. Real loose knit cloth drape (relaxed tubular/A-line bodice — NEVER vacuum-cupping breasts, waist, or navel!)
    base_offset = 0.0145 if is_oversize else 0.0085
    bust_ys = [v.co.y for v in bm.verts if 1.11 <= v.co.z <= 1.19 and abs(v.co.x) < 0.11]
    y_bust_peak = min(bust_ys) if bust_ys else -0.125
    # Measure shoulder/ribcage lateral width at z=1.14..1.20 so waist drapes straight down instead of pinching inward!
    rib_xs = [abs(v.co.x) for v in bm.verts if 1.12 <= v.co.z <= 1.19 and abs(v.co.x) < 0.165]
    x_rib_max = max(rib_xs) if rib_xs else 0.132

    for v in bm.verts:
        n = v.normal.normalized() if v.normal.length > 1e-5 else Vector((0.0, 0.0, 1.0))
        v.co += n * base_offset
        x, y, z = v.co.x, v.co.y, v.co.z

        if abs(x) < 0.155 and z < 1.24:
            # Front curtain drape from bust peak down to waist hem (eliminates under-breast vacuum & navel dent!)
            if y < -0.01:
                lat_falloff = math.cos(clamp(abs(x) / 0.145, 0.0, 1.0) * (math.pi * 0.5))
                curtain_y = (y_bust_peak - base_offset * 0.75) * (0.62 + 0.38 * lat_falloff)
                if z <= 1.15:
                    t_down = 1.0 - smoothstep(z_hem, 1.15, z)
                    # Gentle natural hang slightly inward toward hem on blouse, straight loose hang on oversize tee
                    hang_y = curtain_y * (1.0 - (0.04 if is_oversize else 0.16) * t_down)
                    blend = (0.92 if is_oversize else 0.80) * smoothstep(0.01, 0.05, -y)
                    if v.co.y > hang_y:
                        v.co.y = v.co.y + (hang_y - v.co.y) * blend
                else:
                    # Smooth sternum cleavage bridge between breasts (1.12..1.24)
                    cleav_w = (1.0 - smoothstep(0.0, 0.085, abs(x))) * (1.0 - smoothstep(1.16, 1.24, z))
                    if v.co.y > curtain_y:
                        v.co.y = v.co.y + (curtain_y - v.co.y) * 0.85 * cleav_w

            # Relax side waist pinch (`z <= 1.15`) straight down THROUGH the bottom hem (zero balloon fold above hem!)
            waist_band = 1.0 - smoothstep(1.04, 1.16, z)
            if waist_band > 0.0 and abs(x) > 0.03:
                sgn_x = 1.0 if x >= 0 else -1.0
                target_wx = (x_rib_max + base_offset * (0.95 if is_oversize else 0.40)) * smoothstep(0.02, 0.12, abs(x))
                if abs(v.co.x) < target_wx:
                    v.co.x = sgn_x * (abs(v.co.x) + (target_wx - abs(v.co.x)) * (0.72 if is_oversize else 0.55) * waist_band)

            # Relax lower-back lumbar hollow (`y > 0.01, 0.90..1.15`) so back of shirt hangs smoothly
            if y > 0.01 and z < 1.16:
                back_target = 0.078 + base_offset * (1.1 if is_oversize else 0.6)
                back_lat = math.cos(clamp(abs(x) / 0.145, 0.0, 1.0) * (math.pi * 0.5))
                bt = back_target * (0.65 + 0.35 * back_lat)
                if v.co.y < bt:
                    v.co.y += (bt - v.co.y) * (0.78 if is_oversize else 0.55) * (1.0 - smoothstep(1.08, 1.16, z))

    # Unwrap clean cylindrical garment UVs
    uv_lay = bm.loops.layers.uv.verify()
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            u = (math.atan2(co.y + 0.006, co.x) + math.pi) / (2.0 * math.pi)
            v_uv = clamp((co.z - z_hem) / max(1.33 - z_hem, 1e-4), 0.0, 1.0)
            loop[uv_lay].uv = (u, v_uv)

    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    bpy.context.view_layer.objects.active = obj
    cs = obj.modifiers.new(name="TopKnitSmooth", type="CORRECTIVE_SMOOTH")
    cs.factor = 0.80
    cs.iterations = 42 if is_oversize else 34
    cs.smooth_type = "LENGTH_WEIGHTED"
    cs.use_only_smooth = True
    bpy.ops.object.modifier_apply(modifier=cs.name)

    regularize_garment_boundary_loops(obj, iterations=10)

    dec = obj.modifiers.new(name="TopCleanDensity", type="DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = 0.58
    dec.use_symmetry = True
    dec.symmetry_axis = "X"
    bpy.ops.object.modifier_apply(modifier=dec.name)
    cs2 = obj.modifiers.new(name="TopPostSmooth", type="CORRECTIVE_SMOOTH")
    cs2.factor = 0.55
    cs2.iterations = 8
    cs2.smooth_type = "LENGTH_WEIGHTED"
    cs2.use_only_smooth = True
    bpy.ops.object.modifier_apply(modifier=cs2.name)
    regularize_garment_boundary_loops(obj, iterations=6)

    min_c = 0.0115 if is_oversize else 0.0078
    smooth_clearance_field_over_colliders(obj, [body_obj], min_clearance=min_c, z_min=z_hem - 0.02, z_max=1.35, passes=5)

    mat = bpy.data.materials.new(f"Mat_{name}")
    mat.use_nodes = True
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.material_index = 0
        p.use_smooth = True

    transfer_weights_from_body(obj, body_obj, arm_obj, factor=0.58, repeat=4)
    return obj


def build_soft_polo_collar_mesh(body_obj, top_obj, arm_obj, is_huong: bool):
    """Builds a clean, folded all-quad turned-down Polo Collar (`Mesh_PoloCollar`) resting proudly above `Mesh_Top`'s neckline."""
    bm = bmesh.new()
    uv_lay = bm.loops.layers.uv.new("UVMap")

    z_base = 1.276
    cy_n = 0.004
    _ = is_huong
    base_rads = sample_body_radial_envelope(body_obj, z_base, 0.022, 64, 0.0, cy_n, 0)

    # Sweep from front-right V-placket (-pi/2 + 0.24) around back to front-left (-pi/2 + 2*pi - 0.24)
    n_u = 44
    ang_start = -0.5 * math.pi + 0.24
    ang_end = 1.5 * math.pi - 0.24

    # 5 cross-section profile points tilted matching neckline slope so collar sits cleanly outside blouse!
    prof_offsets = [
        (0.0085, -0.003),  # inner stand bottom
        (0.0080, 0.016),   # inner stand top
        (0.0125, 0.023),   # rolled crest
        (0.0235, 0.008),   # outer flap mid
        (0.0335, -0.011),  # outer collar point resting proudly over top shoulder
    ]

    grid = []
    for iu in range(n_u):
        tu = iu / (n_u - 1)
        ang = ang_start + tu * (ang_end - ang_start)
        ang_norm = math.atan2(math.sin(ang), math.cos(ang))
        b_idx = int(round(((ang_norm + math.pi) / (2.0 * math.pi)) * 64)) % 64
        r0 = max(base_rads[b_idx], 0.048)
        # Follow neckline front-to-back tilt (+12mm higher at back nape than front V-placket)
        tilt_dz = 0.012 * math.sin(ang)
        point_flare = 1.0 + 0.22 * (1.0 - smoothstep(0.0, 0.22, min(tu, 1.0 - tu)))
        col_v = []
        for ip, (dr, dz) in enumerate(prof_offsets):
            rad = r0 + dr * (point_flare if ip >= 3 else 1.0)
            zv = z_base + tilt_dz + dz * (point_flare if ip == 4 else 1.0)
            col_v.append(bm.verts.new((rad * math.cos(ang), cy_n + rad * math.sin(ang), zv)))
        grid.append(col_v)

    bm.verts.ensure_lookup_table()
    n_p = len(prof_offsets)
    for iu in range(n_u - 1):
        u0, u1 = iu / (n_u - 1), (iu + 1) / (n_u - 1)
        for ip in range(n_p - 1):
            v0, v1 = ip / (n_p - 1), (ip + 1) / (n_p - 1)
            f = bm.faces.new((grid[iu][ip], grid[iu + 1][ip], grid[iu + 1][ip + 1], grid[iu][ip + 1]))
            f.smooth = True
            f.loops[0][uv_lay].uv = (u0, v0)
            f.loops[1][uv_lay].uv = (u1, v0)
            f.loops[2][uv_lay].uv = (u1, v1)
            f.loops[3][uv_lay].uv = (u0, v1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Mesh_PoloCollar")
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new("Mesh_PoloCollar", me)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj

    sub = obj.modifiers.new(name="CollarSubsurf", type="SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    coll = [body_obj] + ([top_obj] if top_obj else [])
    smooth_clearance_field_over_colliders(obj, coll, min_clearance=0.0042, z_min=1.24, z_max=1.38, passes=4)

    mat = bpy.data.materials.new("Mat_PoloCollar")
    mat.use_nodes = True
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.material_index = 0
        p.use_smooth = True

    transfer_weights_from_body(obj, body_obj, arm_obj, factor=0.55, repeat=3)
    return obj


def build_6_boutique_garments_in_scene(body_obj, arm_obj, is_huong: bool):
    """Generates all 6 soft, non-clipping Boutique garments tailored directly to the Studio Female Body."""
    z_waist = 0.922
    z_crotch = 0.720

    g_top = build_studio_draped_top_mesh("Mesh_Top", body_obj, arm_obj, is_oversize=False)
    g_over = build_studio_draped_top_mesh("Mesh_Top_Oversize", body_obj, arm_obj, is_oversize=True)

    g_collar = build_soft_polo_collar_mesh(body_obj, g_top, arm_obj, is_huong=is_huong)
    g_pleat = build_lofted_skirt_mesh("Mesh_Skirt_Pleated", body_obj, arm_obj, z_waist=z_waist, z_hem=0.635, n_cols=96, n_rows=26, pleated=True)
    g_midi = build_lofted_skirt_mesh("Mesh_Skirt_MidiWrap", body_obj, arm_obj, z_waist=z_waist, z_hem=0.440, n_cols=80, n_rows=34, pleated=False)
    g_pants = build_tailored_long_pants_mesh(body_obj, arm_obj, z_waist=z_waist, z_crotch=z_crotch, z_ankle=0.115)

    # Guarantee both tops drape smoothly OUTSIDE all bottom waistbands with zero waistband poke-through!
    bottoms = [g_pleat, g_midi, g_pants]
    smooth_clearance_field_over_colliders(g_top, [body_obj] + bottoms, min_clearance=0.0055, z_min=0.86, z_max=1.02, passes=3)
    smooth_clearance_field_over_colliders(g_over, [body_obj] + bottoms, min_clearance=0.0075, z_min=0.83, z_max=1.02, passes=3)

    return {
        "Mesh_Top": g_top,
        "Mesh_Top_Oversize": g_over,
        "Mesh_PoloCollar": g_collar,
        "Mesh_Skirt_Pleated": g_pleat,
        "Mesh_Skirt_MidiWrap": g_midi,
        "Mesh_LongPants": g_pants,
    }


def style_garment_material(garment_obj, base_rgba, roughness=0.74):
    mat = garment_obj.data.materials[0] if garment_obj.data.materials else bpy.data.materials.new(f"Mat_{garment_obj.name}")
    if not garment_obj.data.materials:
        garment_obj.data.materials.append(mat)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.24


def export_glb(filepath: str, include_morphs: bool = True):
    for o in list(bpy.data.objects):
        if o.type == "ARMATURE":
            for pb in o.pose.bones:
                pb.custom_shape = None
        elif o.type == "MESH" and (o.name.startswith("Icosphere") or o.name.startswith("Cube")):
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.type in ("ARMATURE", "MESH"):
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        use_selection=True,
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_jpeg_quality=93,
        export_skins=True,
        export_all_influences=False,
        export_morph=include_morphs,
        export_morph_normal=False,
        export_morph_tangent=False,
        export_animations=False,
        export_yup=True,
    )
    mb = os.path.getsize(filepath) / (1024.0 * 1024.0)
    print(f"EXPORTED: {filepath} ({mb:.2f} MB)")


def build_wardrobe_and_outfits_for_character(is_huong: bool):
    base_glb = HUONG_GLB_PATH if is_huong else KJJ_STUDIO_OUT_PATH
    body_name = "Mesh_Body_Huong" if is_huong else "Mesh_Body"
    wardrobe_out = os.path.join(MODELS_DIR, "huong_wardrobe.glb" if is_huong else "character-wardrobe.glb")

    # 1. Build 6-piece soft Boutique Wardrobe GLB
    print(f"=== Building {os.path.basename(wardrobe_out)} ===")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=base_glb)
    arm_obj = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    body_obj = bpy.data.objects[body_name]
    garments = build_6_boutique_garments_in_scene(body_obj, arm_obj, is_huong=is_huong)

    for g_name, g_obj in garments.items():
        style_garment_material(g_obj, (0.92, 0.90, 0.88, 1.0), roughness=0.76)

    keep_objs = {arm_obj} | set(garments.values())
    for o in list(bpy.data.objects):
        if o not in keep_objs:
            bpy.data.objects.remove(o, do_unlink=True)
    export_glb(wardrobe_out, include_morphs=False)

    # 2. Build Pre-Fitted Complete Character Outfits
    if is_huong:
        specs = [
            (
                "huong_outfit_elegant.glb",
                ("Mesh_Top", "Mesh_PoloCollar", "Mesh_Skirt_Pleated"),
                {
                    "Mesh_Top": (0.96, 0.93, 0.90, 1.0),
                    "Mesh_PoloCollar": (0.48, 0.12, 0.20, 1.0),
                    "Mesh_Skirt_Pleated": (0.14, 0.17, 0.26, 1.0),
                },
            ),
            (
                "huong_outfit_street.glb",
                ("Mesh_Top_Oversize", "Mesh_LongPants"),
                {
                    "Mesh_Top_Oversize": (0.42, 0.50, 0.43, 1.0),
                    "Mesh_LongPants": (0.16, 0.18, 0.22, 1.0),
                },
            ),
        ]
        default_clothes = {"Mesh_Top_Default", "Mesh_Bottom", "Icosphere", "Cube"}
    else:
        specs = [
            (
                "kjj_outfit_chic.glb",
                ("Mesh_Top", "Mesh_PoloCollar", "Mesh_Skirt_MidiWrap"),
                {
                    "Mesh_Top": (0.94, 0.90, 0.86, 1.0),
                    "Mesh_PoloCollar": (0.16, 0.22, 0.34, 1.0),
                    "Mesh_Skirt_MidiWrap": (0.58, 0.44, 0.35, 1.0),
                },
            ),
        ]
        default_clothes = {
            "Mesh_Top_Default",
            "Mesh_Top_Default_Collar",
            "Mesh_Bottom",
            "Mesh_Bottom_Default_Stitching",
            "Mesh_Bottom_Default_Waistband",
            "Mesh_Hair_Strands",
            "Icosphere",
            "Cube",
        }

    for out_file, keep_garments, palette in specs:
        print(f"=== Building {out_file} ===")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=base_glb)
        arm_o = next(o for o in bpy.data.objects if o.type == "ARMATURE")
        for o in list(bpy.data.objects):
            if o.type == "MESH" and o.name in default_clothes:
                bpy.data.objects.remove(o, do_unlink=True)

        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=wardrobe_out)
        imp = [o for o in bpy.data.objects if o not in before]
        for o in list(imp):
            if o.type != "MESH":
                bpy.data.objects.remove(o, do_unlink=True)
                continue
            matched = next((k for k in keep_garments if o.name == k or o.name.startswith(k + ".")), None)
            if not matched:
                bpy.data.objects.remove(o, do_unlink=True)
                continue
            o.name = matched
            o.data.name = matched
            for mod in list(o.modifiers):
                if mod.type == "ARMATURE":
                    mod.object = arm_o
            o.parent = arm_o
            o.matrix_parent_inverse.identity()
            if matched in palette:
                style_garment_material(o, palette[matched], roughness=0.74)

        export_glb(os.path.join(MODELS_DIR, out_file), include_morphs=True)


def render_all_verification_sheets():
    """Renders front & back verification PNGs for Kjjm (naked body + clothed + chic) & Hương outfits."""
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    jobs = [
        (KJJ_STUDIO_OUT_PATH, "verify_kjjm_body", True),
        (KJJ_STUDIO_OUT_PATH, "verify_kjjm_default", False),
        (os.path.join(MODELS_DIR, "kjj_outfit_chic.glb"), "verify_kjjm_chic", False),
        (os.path.join(MODELS_DIR, "huong_outfit_elegant.glb"), "verify_huong_elegant", False),
        (os.path.join(MODELS_DIR, "huong_outfit_street.glb"), "verify_huong_street", False),
    ]
    for glb_path, prefix, hide_clothes in jobs:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        for o in list(bpy.data.objects):
            if o.type == "MESH" and hide_clothes:
                if any(k in o.name for k in ("Top", "Bottom", "Skirt", "Pants", "Polo", "Waistband", "Stitching")):
                    o.hide_render = True
        scn = bpy.context.scene
        scn.render.engine = "BLENDER_EEVEE"
        scn.render.resolution_x = 640
        scn.render.resolution_y = 880
        w = bpy.data.worlds.new("W")
        scn.world = w
        w.node_tree.nodes["Background"].inputs[0].default_value = (0.14, 0.14, 0.17, 1.0)
        for nm, loc, rot, e in [("Key", (1.2, -2.4, 1.8), (1.32, 0, 0.38), 2.5), ("Back", (-1.2, 2.4, 1.8), (1.32, 0, 2.75), 2.5)]:
            ld = bpy.data.lights.new(nm, type="SUN")
            ld.energy = e
            lo = bpy.data.objects.new(nm, ld)
            scn.collection.objects.link(lo)
            lo.location = loc
            lo.rotation_euler = rot
        cd = bpy.data.cameras.new("C")
        cd.lens = 56
        co = bpy.data.objects.new("C", cd)
        scn.collection.objects.link(co)
        scn.camera = co
        co.location = (0, -2.48, 0.85)
        co.rotation_euler = (math.pi / 2, 0, 0)
        scn.render.filepath = os.path.join(PREVIEW_DIR, f"{prefix}_front.png")
        bpy.ops.render.render(write_still=True)
        co.location = (0, 2.48, 0.85)
        co.rotation_euler = (math.pi / 2, 0, math.pi)
        scn.render.filepath = os.path.join(PREVIEW_DIR, f"{prefix}_back.png")
        bpy.ops.render.render(write_still=True)


def render_4view_character_body_turnaround(glb_path: str, out_filename: str, clothed: bool = False):
    """Renders a 4-angle turnaround (Front, Left Side, Back, Right Side) for naked body or clothed check!"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    keep_meshes = []
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            if o.name.startswith("Icosphere") or o.name.startswith("Cube"):
                bpy.data.objects.remove(o, do_unlink=True)
            elif not clothed and any(
                k in o.name
                for k in ("Top", "Bottom", "Skirt", "Pants", "Polo", "Waistband", "Stitching", "Shoes", "Crocs", "Watch")
            ):
                bpy.data.objects.remove(o, do_unlink=True)
            else:
                keep_meshes.append(o)

    for o in keep_meshes:
        o.hide_render = True

    angles_x = [(-1.35, 0.0), (-0.42, -math.pi / 2), (0.42, math.pi), (1.35, math.pi / 2)]
    for xpos, zrot in angles_x:
        root_empty = bpy.data.objects.new("TurnaroundSlot", None)
        bpy.context.collection.objects.link(root_empty)
        root_empty.location = (xpos, 0.0, 0.0)
        root_empty.rotation_euler = (0.0, 0.0, zrot)
        for o in keep_meshes:
            dup = o.copy()
            dup.data = o.data
            dup.modifiers.clear()
            dup.parent = root_empty
            dup.hide_render = False
            bpy.context.collection.objects.link(dup)

    scn = bpy.context.scene
    scn.render.engine = "BLENDER_EEVEE"
    scn.render.resolution_x = 1600
    scn.render.resolution_y = 900
    w = bpy.data.worlds.new("TurnaroundWorld")
    scn.world = w
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.05, 0.06, 1.0)

    for nm, loc, rot, eng in [
        ("Key", (0.8, -3.2, 2.4), (1.18, 0.0, 0.22), 2.8),
        ("Fill", (-2.6, -2.2, 1.4), (1.35, 0.0, -0.65), 1.4),
        ("RimR", (2.2, 2.4, 2.0), (1.20, 0.0, 2.45), 2.2),
        ("RimL", (-2.2, 2.4, 2.0), (1.20, 0.0, -2.45), 1.8),
    ]:
        ld = bpy.data.lights.new(nm, type="SUN")
        ld.energy = eng
        lo = bpy.data.objects.new(nm, ld)
        scn.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = rot

    cd = bpy.data.cameras.new("TurnCam")
    cd.type = "ORTHO"
    cd.ortho_scale = 3.65
    co = bpy.data.objects.new("TurnCam", cd)
    scn.collection.objects.link(co)
    scn.camera = co
    co.location = (0.0, -4.0, 0.82)
    co.rotation_euler = (math.pi / 2, 0.0, 0.0)
    scn.render.filepath = os.path.join(PREVIEW_DIR, out_filename)
    bpy.ops.render.render(write_still=True)


def render_closeup_head_profile_check(glb_path, out_filename):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    keep_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in keep_meshes:
        o.hide_render = True

    # Front (0°), 3/4 (-45°), and pure 90° Side Profile (-90°) head close-up!
    angles_x = [(-0.26, 0.0), (0.0, -math.pi / 4), (0.26, -math.pi / 2)]
    for xpos, zrot in angles_x:
        root_empty = bpy.data.objects.new("HeadSlot", None)
        bpy.context.collection.objects.link(root_empty)
        root_empty.location = (xpos, 0.0, 0.0)
        root_empty.rotation_euler = (0.0, 0.0, zrot)
        for o in keep_meshes:
            dup = o.copy()
            dup.data = o.data
            dup.modifiers.clear()
            dup.parent = root_empty
            dup.hide_render = False
            bpy.context.collection.objects.link(dup)

    scn = bpy.context.scene
    scn.render.engine = "BLENDER_EEVEE"
    scn.render.resolution_x = 1350
    scn.render.resolution_y = 650
    w = bpy.data.worlds.new("HeadWorld")
    scn.world = w
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.14, 0.17, 0.22, 1.0)
    for nm, loc, rot, eng in [
        ("Key", (0.8, -2.5, 1.9), (1.28, 0.0, 0.22), 2.5),
        ("Fill", (-2.2, -2.0, 1.5), (1.35, 0.0, -0.65), 1.3),
        ("Rim", (0.0, 2.2, 1.8), (1.25, 0.0, 3.14), 1.9),
    ]:
        ld = bpy.data.lights.new(nm, type="SUN")
        ld.energy = eng
        lo = bpy.data.objects.new(nm, ld)
        scn.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = rot

    cd = bpy.data.cameras.new("HeadCam")
    cd.type = "ORTHO"
    cd.ortho_scale = 0.82
    co = bpy.data.objects.new("HeadCam", cd)
    scn.collection.objects.link(co)
    scn.camera = co
    co.location = (0.0, -2.0, 1.40)
    co.rotation_euler = (math.pi / 2, 0.0, 0.0)
    scn.render.filepath = os.path.join(PREVIEW_DIR, out_filename)
    bpy.ops.render.render(write_still=True)


def main():
    import sys
    head_only = "--kjjm-head-only" in sys.argv
    build_kjjm_complete_studio_model()
    render_closeup_head_profile_check(KJJ_STUDIO_OUT_PATH, "verify_kjjm_nose_profile.png")
    if not head_only:
        build_wardrobe_and_outfits_for_character(is_huong=False)
        render_4view_character_body_turnaround(KJJ_STUDIO_OUT_PATH, "verify_kjjm_4view_body.png", clothed=False)
        render_4view_character_body_turnaround(KJJ_STUDIO_OUT_PATH, "verify_kjjm_4view_clothed.png", clothed=True)
    print("=== KJJM STUDIO BODY, WARDROBE, AND OUTFITS BUILT & RENDERED SUCCESSFULLY ===")


if __name__ == "__main__":
    main()
