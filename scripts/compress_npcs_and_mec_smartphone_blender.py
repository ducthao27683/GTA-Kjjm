"""
Blender 5.3 Smartphone GLB Compressor:
- Compresses all 21 NPC GLBs in `public/models/npcs/` with Draco level 7 + 512px WebP (q=78)
  while preserving exact VRM face/eye/hair alphaMode patching!
- Compresses `public/models/glbs_opt/XE_Mec.glb` with 512px WebP (q=78) + Draco level 8.
"""

import json
import os
import shutil
import struct
import time
import bpy

NPC_DIR = r"d:\Projects\GTA\GTA-Kjjm\public\models\npcs"
MEC_PATH = r"d:\Projects\GTA\GTA-Kjjm\public\models\glbs_opt\XE_Mec.glb"


def patch_glb_material_alpha_modes(glb_path):
    with open(glb_path, "rb") as f:
        data = f.read()
    magic, version, _ = struct.unpack("<4sII", data[:12])
    if magic != b"glTF":
        return
    j_len, j_type = struct.unpack("<I4s", data[12:20])
    gltf = json.loads(data[20 : 20 + j_len].decode("utf-8"))
    bin_chunk = data[20 + j_len :]

    blend_keywords = ("eyeiris", "eyehighlight", "facebrow", "faceeyeline", "eyelash", "eyebrow")
    double_sided_keywords = (
        "eyehighlight", "face_00", "facebrow", "faceeyeline",
        "tops", "bottoms", "skirt", "onepiece", "shoes", "hair", "cloth", "coat", "jacket", "acc"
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


def downscale_images(max_dim=512):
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
            except Exception:
                pass


def compress_glb(path, max_tex=512, draco_level=7, is_vrm_npc=True):
    before = os.path.getsize(path)
    if is_vrm_npc and before < 900 * 1024:
        print(f"SKIP_ALREADY_OPT: {os.path.basename(path):22s} | {before/1024:5.0f}KB")
        return before, before
    tmp_out = path + ".tmp.glb"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    downscale_images(max_tex)
    bpy.ops.export_scene.gltf(
        filepath=tmp_out,
        export_format="GLB",
        export_apply=False,
        export_animations=False,
        export_skins=True,
        export_morph=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=78,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=draco_level,
    )
    if is_vrm_npc:
        patch_glb_material_alpha_modes(tmp_out)
    after = os.path.getsize(tmp_out)
    if after < before:
        for attempt in range(5):
            try:
                os.replace(tmp_out, path)
                break
            except PermissionError:
                time.sleep(0.25)
                if attempt == 4:
                    shutil.copyfile(tmp_out, path)
                    os.remove(tmp_out)
        print(f"COMP_OK: {os.path.basename(path):22s} | {before/1024:6.0f}KB -> {after/1024:5.0f}KB")
        return before, after
    else:
        os.remove(tmp_out)
        print(f"COMP_KEEP: {os.path.basename(path):22s} | {before/1024:6.0f}KB")
        return before, before


def main():
    tot_b = 0
    tot_a = 0
    for fn in sorted(os.listdir(NPC_DIR)):
        if fn.endswith(".glb"):
            b, a = compress_glb(os.path.join(NPC_DIR, fn), max_tex=512, draco_level=7, is_vrm_npc=True)
            tot_b += b
            tot_a += a
    if os.path.exists(MEC_PATH):
        b, a = compress_glb(MEC_PATH, max_tex=512, draco_level=8, is_vrm_npc=False)
        tot_b += b
        tot_a += a
    print(f"GLB_COMP_TOTAL: {tot_b/1048576:.2f} MB -> {tot_a/1048576:.2f} MB (saved {(tot_b-tot_a)/1048576:.2f} MB)")


if __name__ == "__main__":
    main()
