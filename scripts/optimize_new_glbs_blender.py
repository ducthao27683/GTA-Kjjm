"""
Blender 5.3 Headless Optimizer for the 7 new GLBs in `public/models/glbs/`:
- Keeps originals untouched in `public/models/glbs/`
- Outputs fast, normalized, grounded, Draco + WebP compressed GLBs into `public/models/glbs_opt/`
  (reduces 130MB LinhCS.glb & 37MB XE_Mec.glb to ~1-3 MB each so WebGL loads smoothly at 60fps!)
"""

import math
import os
import bpy
from mathutils import Vector

SRC_DIR = r"d:\Projects\GTA\GTA-Kjjm\public\models\glbs"
OUT_DIR = r"d:\Projects\GTA\GTA-Kjjm\public\models\glbs_opt"

# (filename, target_size_m, axis_mode, max_tex_dim, decimate_target_tris)
# axis_mode: 'height' (normalize Z in Blender), 'length' (normalize max(X,Y)), 'wingspan' (normalize max(X,Y,Z))
SPECS = [
    ("LinhCS.glb", 1.76, "height", 1024, 32000),
    ("XE_Mec.glb", 4.65, "length", 1024, 95000),
    ("HOT_CayThong1.glb", 4.60, "height", 1024, 45000),
    ("HOT_CayThong2.glb", 2.65, "height", 1024, 45000),
    ("HOT_ChimPhuong.glb", 3.20, "wingspan", 1024, 35000),
    ("XE_TrucThang.glb", 5.80, "length", 1024, 65000),
    ("SUNG_Aka47.glb", 0.88, "length", 1024, 24000),
]


def compute_bounds(mesh_objs):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in mesh_objs:
        for c in obj.bound_box:
            wc = obj.matrix_world @ Vector(c)
            mn.x = min(mn.x, wc.x); mn.y = min(mn.y, wc.y); mn.z = min(mn.z, wc.z)
            mx.x = max(mx.x, wc.x); mx.y = max(mx.y, wc.y); mx.z = max(mx.z, wc.z)
    return mn, mx


def downscale_images(max_dim):
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            continue
        if max(w, h) > max_dim:
            sc = max_dim / float(max(w, h))
            nw = max(64, int(round(w * sc)))
            nh = max(64, int(round(h * sc)))
            try:
                img.scale(nw, nh)
                img.pack()
            except Exception as e:
                print(f"WARN_IMG: {img.name}: {e}")


def decimate_if_heavy(mesh_objs, max_total_tris):
    total_tris = sum(len(m.data.polygons) for m in mesh_objs if m.data)
    if total_tris <= max_total_tris:
        return total_tris
    ratio = max(0.08, min(0.85, float(max_total_tris) / float(total_tris)))
    print(f"  DECIMATE: {total_tris} polys -> target {max_total_tris} (ratio={ratio:.3f})")
    for obj in mesh_objs:
        if not obj.data or len(obj.data.polygons) < 300:
            continue
        # Skip skinned meshes to preserve bone weights
        if any(mod.type == "ARMATURE" for mod in obj.modifiers):
            continue
        mod = obj.modifiers.new(name="OptDecimate", type="DECIMATE")
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            obj.modifiers.remove(mod)
    return sum(len(m.data.polygons) for m in mesh_objs if m.data)


def process_one(fn, target_size, axis_mode, max_tex_dim, max_tris):
    src = os.path.join(SRC_DIR, fn)
    dst = os.path.join(OUT_DIR, fn)
    if not os.path.exists(src):
        print(f"SKIP_MISSING: {src}")
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    roots = [o for o in bpy.data.objects if o.parent is None]
    if not mesh_objs:
        print(f"SKIP_NO_MESH: {fn}")
        return

    # Wrap all top-level roots under a clean normalization empty so scaling/grounding preserves animations & skins
    norm = bpy.data.objects.new("NormRoot", None)
    bpy.context.collection.objects.link(norm)
    for r in roots:
        r.parent = norm
    bpy.context.view_layer.update()

    mn, mx = compute_bounds(mesh_objs)
    dx, dy, dz = mx.x - mn.x, mx.y - mn.y, mx.z - mn.z
    if axis_mode == "height":
        cur = max(0.001, dz)
    elif axis_mode == "length":
        cur = max(0.001, max(dx, dy))
    else:
        cur = max(0.001, max(dx, dy, dz))

    sf = target_size / cur
    norm.scale = (sf, sf, sf)
    bpy.context.view_layer.update()

    mn, mx = compute_bounds(mesh_objs)
    cx = (mn.x + mx.x) * 0.5
    cy = (mn.y + mx.y) * 0.5
    norm.location.x -= cx
    norm.location.y -= cy
    if fn == "SUNG_Aka47.glb":
        # Center rifle vertically around origin for easy hand attachment
        norm.location.z -= (mn.z + mx.z) * 0.5
    else:
        # Ground cleanly at Z = 0 in Blender (Y = 0 in Three.js)
        norm.location.z -= mn.z
    bpy.context.view_layer.update()

    # Smooth normals & optimize materials slightly
    for m in mesh_objs:
        if m.data and hasattr(m.data, "polygons"):
            m.data.polygons.foreach_set("use_smooth", [True] * len(m.data.polygons))
            m.data.update()

    final_polys = decimate_if_heavy(mesh_objs, max_tris)
    downscale_images(max_tex_dim)

    bpy.ops.export_scene.gltf(
        filepath=dst,
        export_format="GLB",
        export_apply=False,
        export_animations=False,
        export_skins=True,
        export_morph=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )

    mn, mx = compute_bounds(mesh_objs)
    out_kb = os.path.getsize(dst) / 1024.0
    print(
        f"OPT_OK: {fn:20s} | size={out_kb:6.0f}KB | polys={final_polys:6d} | "
        f"dims=({mx.x-mn.x:.2f}, {mx.y-mn.y:.2f}, {mx.z-mn.z:.2f})"
    )


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for spec in SPECS:
        process_one(*spec)
    print("ALL_GLBS_OPTIMIZED")


if __name__ == "__main__":
    main()
