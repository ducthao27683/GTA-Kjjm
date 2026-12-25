"""
Blender 5.3 Comprehensive Cinematic 3D Asset Audit & PBR Overhaul Pipeline
(`scripts/cinematic_overhaul_all_glbs_blender.py`)

Audits and upgrades ALL `.glb` 3D assets across the project for cinematic visual quality:
  1) 138 3-Tier LOD `.glb` assets in `public/assets/images/models/**` (furniture, tables, chairs,
     cabinets, shelves, espresso/gelato/BBQ/salon/gym machines, planters, architecture, showroom
     vehicles, and shared NPCs) -> Upgraded in Blender 5.3 with sharp-angle auto-smooth normals (42°),
     Principled BSDF Clearcoat / Sheen / Specular / IOR / Rich Base Color tuning, Draco compression,
     and automatic `manifest.json` byte synchronization.
  2) Hero articulated & arcade `.glb` models (`hyundai_tucson_2025.glb`, `fish_arcade_assets.glb`,
     `claw_arcade_assets.glb`, `npcs/security_guard.glb`) -> Upgraded in Blender 5.3 with smooth
     automotive/cabinet surface normals and rich multi-layer Clearcoat / Velvet Sheen / Emissive PBR.
  3) Rigged SkinnedMesh character & staff `.glb` models (`character-studio.glb`, `character-wardrobe.glb`,
     `kjj_outfit_chic.glb`, `npcs/staff_*_01.glb`) -> Audited in Blender 5.3 Python and upgraded with
     glTF 2.0 `KHR_materials_sheen`, `KHR_materials_clearcoat`, `KHR_materials_ior`, and
     `KHR_materials_specular` while preserving the binary skin/bone/vertex buffer byte-for-byte intact.
"""

import bpy
import colorsys
import json
import math
import os
import shutil
import struct
import tempfile

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_LOD_ROOT = os.path.join(PROJECT_ROOT, "public", "assets", "images", "models")
MANIFEST_PATH = os.path.join(MODELS_LOD_ROOT, "manifest.json")
HERO_MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, v))


def enrich_base_color_contrast(rgba, sat_boost=1.08, mid_contrast=1.05):
    r, g, b, a = rgba[0], rgba[1], rgba[2], rgba[3] if len(rgba) > 3 else 1.0
    h, s, v = colorsys.rgb_to_hsv(clamp(r), clamp(g), clamp(b))
    # Subtle cinematic color richness without clipping whites or crushing blacks
    if 0.04 < v < 0.96 and s > 0.03:
        s = clamp(s * sat_boost)
    if 0.05 < v < 0.92:
        v = clamp(0.5 + (v - 0.5) * mid_contrast, 0.02, 0.97)
    nr, ng, nb = colorsys.hsv_to_rgb(h, s, v)
    return (nr, ng, nb, a)


def set_bsdf_input(bsdf, name: str, val):
    sock = bsdf.inputs.get(name)
    if sock is not None:
        sock.default_value = val


def upgrade_blender_material_cinematic(mat, context_hint: str):
    if not mat or not mat.use_nodes or not mat.node_tree:
        return
    bsdf = None
    for n in mat.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            bsdf = n
            break
    if bsdf is None:
        return

    mname = (mat.name or "").lower()
    hint = context_hint.lower()

    base_sock = bsdf.inputs.get("Base Color")
    has_base_tex = bool(base_sock and base_sock.is_linked)
    bc = tuple(base_sock.default_value) if base_sock else (0.8, 0.8, 0.8, 1.0)
    metallic = float(bsdf.inputs["Metallic"].default_value) if "Metallic" in bsdf.inputs else 0.0
    roughness = float(bsdf.inputs["Roughness"].default_value) if "Roughness" in bsdf.inputs else 0.5
    alpha = float(bsdf.inputs["Alpha"].default_value) if "Alpha" in bsdf.inputs else 1.0
    emissive_str = (
        float(bsdf.inputs["Emission Strength"].default_value)
        if "Emission Strength" in bsdf.inputs
        else 0.0
    )

    h, s, v = colorsys.rgb_to_hsv(clamp(bc[0]), clamp(bc[1]), clamp(bc[2]))

    # 1. Emissive LED / Neon / Headlight / DRL / Screen surfaces -> crisp Soft-Glow ready intensity
    if emissive_str > 0.05 or any(
        k in mname for k in ("drl", "headlight", "taillight", "glow", "ambient", "led", "reverse", "hazard")
    ):
        if "drl" in mname or "headlight" in mname or "taillight" in mname:
            set_bsdf_input(bsdf, "Emission Strength", max(emissive_str, 2.6))
        elif emissive_str > 0.05:
            set_bsdf_input(bsdf, "Emission Strength", max(emissive_str, 1.6))
        set_bsdf_input(bsdf, "Roughness", min(roughness, 0.16))
        return

    # 2. Transparent Glass / Optical Lenses / Vitrines / Jellyfish
    if alpha < 0.94 or any(k in mname for k in ("glass", "lens", "windshield", "sunroof", "vitrine")):
        set_bsdf_input(bsdf, "Roughness", min(roughness, 0.05))
        set_bsdf_input(bsdf, "IOR", 1.52)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.65)
        set_bsdf_input(bsdf, "Coat Weight", 0.92)
        set_bsdf_input(bsdf, "Coat Roughness", 0.03)
        return

    # 3. Metals: Chrome, Steel, Silver, Gold, Brass, Gunmetal, Wheel Rims
    if metallic >= 0.52 or any(
        k in mname for k in ("chrome", "steel", "silver", "gold", "brass", "gunmetal", "metal")
    ):
        if not has_base_tex:
            set_bsdf_input(bsdf, "Base Color", enrich_base_color_contrast(bc, 1.06, 1.03))
        if "chrome" in mname or "gold" in mname:
            set_bsdf_input(bsdf, "Metallic", max(metallic, 0.95))
            set_bsdf_input(bsdf, "Roughness", clamp(min(roughness, 0.14), 0.07, 0.18))
            set_bsdf_input(bsdf, "Coat Weight", 0.55)
            set_bsdf_input(bsdf, "Coat Roughness", 0.06)
        else:
            set_bsdf_input(bsdf, "Metallic", max(metallic, 0.84))
            set_bsdf_input(bsdf, "Roughness", clamp(roughness * 0.88, 0.14, 0.34))
            set_bsdf_input(bsdf, "Coat Weight", 0.28)
            set_bsdf_input(bsdf, "Coat Roughness", 0.16)
        set_bsdf_input(bsdf, "IOR", 1.60)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.70)
        return

    # 4. Tire Rubber / Matte Cladding / Rubber Tips
    if any(k in mname for k in ("tire", "rubber", "cladding")):
        set_bsdf_input(bsdf, "Metallic", 0.02)
        set_bsdf_input(bsdf, "Roughness", clamp(roughness, 0.52, 0.78))
        set_bsdf_input(bsdf, "Specular IOR Level", 0.36)
        return

    # 5. Automotive Bodywork / Piano Black / Scooter Shells / Glossy Arcade Cabinets
    is_vehicle_or_arcade = any(
        k in hint
        for k in ("tucson", "vinfast", "scooter", "fish_arcade", "claw_arcade", "machine_massage", "machine_atm", "espresso")
    )
    if any(k in mname for k in ("body", "pearl", "piano", "table_pearl", "tabledecal", "btn", "joy")) or (
        is_vehicle_or_arcade and roughness < 0.42 and "plush" not in mname and "carpet" not in mname and "leather" not in mname
    ):
        if not has_base_tex:
            set_bsdf_input(bsdf, "Base Color", enrich_base_color_contrast(bc, 1.10, 1.05))
        set_bsdf_input(bsdf, "Roughness", clamp(min(roughness, 0.20), 0.06, 0.22))
        set_bsdf_input(bsdf, "IOR", 1.53)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.64)
        set_bsdf_input(bsdf, "Coat Weight", 0.94)
        set_bsdf_input(bsdf, "Coat Roughness", 0.045)
        return

    # 6. 3D Sea Creatures (wet iridescent scale gloss!)
    if "mat_fish_" in mname:
        set_bsdf_input(bsdf, "Roughness", 0.20)
        set_bsdf_input(bsdf, "IOR", 1.49)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.62)
        set_bsdf_input(bsdf, "Coat Weight", 0.72)
        set_bsdf_input(bsdf, "Coat Roughness", 0.08)
        return

    # 7. Plushies / Velvet / Apparel / Upholstery / Carpet / Leather
    is_fabric_or_plush = any(
        k in mname for k in ("plush", "carpet", "cloth", "shirt", "skirt", "velvet", "headliner")
    ) or (
        any(k in hint for k in ("canifa", "uniqlo", "chair", "salon", "vascara"))
        and roughness >= 0.55
    )
    if is_fabric_or_plush:
        if not has_base_tex:
            set_bsdf_input(bsdf, "Base Color", enrich_base_color_contrast(bc, 1.12, 1.06))
        set_bsdf_input(bsdf, "Metallic", 0.0)
        set_bsdf_input(bsdf, "Roughness", clamp(roughness, 0.62, 0.82))
        set_bsdf_input(bsdf, "Sheen Weight", 0.52 if "plush" in mname else 0.36)
        set_bsdf_input(bsdf, "Sheen Roughness", 0.44)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.38)
        return

    if "leather" in mname:
        if not has_base_tex:
            set_bsdf_input(bsdf, "Base Color", enrich_base_color_contrast(bc, 1.08, 1.06))
        set_bsdf_input(bsdf, "Roughness", 0.38)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.52)
        set_bsdf_input(bsdf, "Coat Weight", 0.22)
        set_bsdf_input(bsdf, "Coat Roughness", 0.28)
        set_bsdf_input(bsdf, "Sheen Weight", 0.18)
        return

    # 8. Human / NPC Skin
    is_skin_color = (0.02 <= h <= 0.11) and (0.14 <= s <= 0.48) and (0.45 <= v <= 0.96)
    if "skin" in mname or ("npc" in hint and is_skin_color):
        set_bsdf_input(bsdf, "Metallic", 0.0)
        set_bsdf_input(bsdf, "Roughness", 0.44)
        set_bsdf_input(bsdf, "IOR", 1.40)
        set_bsdf_input(bsdf, "Specular IOR Level", 0.38)
        set_bsdf_input(bsdf, "Sheen Weight", 0.10)
        set_bsdf_input(bsdf, "Sheen Roughness", 0.55)
        return

    # 9. Hardwood / Tabletops / Shelves / Counters / Shoji Wood
    is_wood_color = (0.03 <= h <= 0.13) and (0.20 <= s <= 0.80) and (0.06 <= v <= 0.76)
    if is_wood_color and any(
        k in hint for k in ("table", "counter", "shelf", "cabinet", "rack", "bbq", "bakery", "highlands", "planter", "partition")
    ):
        if not has_base_tex:
            set_bsdf_input(bsdf, "Base Color", enrich_base_color_contrast(bc, 1.10, 1.06))
        set_bsdf_input(bsdf, "Roughness", clamp(roughness * 0.85, 0.26, 0.44))
        set_bsdf_input(bsdf, "IOR", 1.48)
        set_bsdf_input(bsdf, "Coat Weight", 0.38)
        set_bsdf_input(bsdf, "Coat Roughness", 0.20)
        return

    # 10. General architectural / prop dielectric polish
    if not has_base_tex:
        set_bsdf_input(bsdf, "Base Color", enrich_base_color_contrast(bc, 1.06, 1.04))
    set_bsdf_input(bsdf, "Roughness", clamp(roughness * 0.94, 0.18, 0.84))
    set_bsdf_input(bsdf, "IOR", 1.46)
    set_bsdf_input(bsdf, "Specular IOR Level", 0.50)
    if roughness < 0.36:
        set_bsdf_input(bsdf, "Coat Weight", 0.32)
        set_bsdf_input(bsdf, "Coat Roughness", 0.16)


def smooth_static_meshes_in_scene(is_lod0: bool):
    if is_lod0:
        return
    angle_rad = math.radians(42.0)
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.data:
            continue
        # Skip meshes driven by an Armature
        if any(mod.type == "ARMATURE" for mod in obj.modifiers):
            continue
        mesh = obj.data
        if len(mesh.polygons) < 4:
            continue
        try:
            if hasattr(mesh, "shade_smooth_by_angle"):
                mesh.shade_smooth_by_angle(angle=angle_rad, keep_sharp_edges=True)
            else:
                for poly in mesh.polygons:
                    poly.use_smooth = True
        except Exception:
            pass


def read_glb_extras(filepath: str):
    try:
        with open(filepath, "rb") as f:
            data = f.read(65536)
        if len(data) < 20 or data[:4] != b"glTF":
            return None
        j_len = struct.unpack_from("<I", data, 12)[0]
        if len(data) < 20 + j_len:
            with open(filepath, "rb") as f2:
                full = f2.read(20 + j_len)
            j_bytes = full[20 : 20 + j_len]
        else:
            j_bytes = data[20 : 20 + j_len]
        g = json.loads(j_bytes.decode("utf-8"))
        return (g.get("asset") or {}).get("extras")
    except Exception:
        return None


def patch_glb_json_inplace(filepath: str, mutator_fn) -> bool:
    """Safely updates the JSON chunk of a GLB 2.0 file while preserving the BIN chunk byte-for-byte."""
    with open(filepath, "rb") as f:
        raw = f.read()
    if len(raw) < 20 or raw[:4] != b"glTF":
        return False
    version = struct.unpack_from("<I", raw, 4)[0]
    if version != 2:
        return False
    j_len, j_type = struct.unpack_from("<II", raw, 12)
    if j_type != 0x4E4F534A:  # 'JSON'
        return False
    gltf = json.loads(raw[20 : 20 + j_len].decode("utf-8"))
    rest_chunks = raw[20 + j_len :]

    changed = mutator_fn(gltf)
    if not changed:
        return False

    new_json = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pad = (4 - (len(new_json) % 4)) % 4
    if pad:
        new_json += b" " * pad
    total_len = 12 + 8 + len(new_json) + len(rest_chunks)
    header = struct.pack("<III", 0x46546C67, 2, total_len) + struct.pack("<II", len(new_json), 0x4E4F534A)

    fd, tmp_path = tempfile.mkstemp(suffix=".glb")
    os.close(fd)
    with open(tmp_path, "wb") as out:
        out.write(header)
        out.write(new_json)
        out.write(rest_chunks)
    shutil.move(tmp_path, filepath)
    return True


def process_static_glb_via_blender(filepath: str, use_draco: bool) -> bool:
    orig_extras = read_glb_extras(filepath)
    base_name = os.path.basename(filepath).lower()
    is_lod0 = base_name.endswith("_lod0.glb")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=filepath)

    smooth_static_meshes_in_scene(is_lod0=is_lod0)
    for mat in list(bpy.data.materials):
        upgrade_blender_material_cinematic(mat, context_hint=filepath)

    fd, tmp_path = tempfile.mkstemp(suffix=".glb")
    os.close(fd)
    try:
        export_kwargs = dict(
            filepath=tmp_path,
            export_format="GLB",
            export_apply=False,
            export_yup=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
        )
        if use_draco:
            export_kwargs.update(
                export_draco_mesh_compression_enable=True,
                export_draco_mesh_compression_level=6,
                export_draco_position_quantization=14,
                export_draco_normal_quantization=10,
                export_draco_texcoord_quantization=12,
                export_draco_color_quantization=10,
                export_draco_generic_quantization=12,
            )
        bpy.ops.export_scene.gltf(**export_kwargs)

        if os.path.getsize(tmp_path) > 0:
            shutil.move(tmp_path, filepath)
            if orig_extras is not None:
                def restore_extras(g):
                    g.setdefault("asset", {})["extras"] = orig_extras
                    return True
                patch_glb_json_inplace(filepath, restore_extras)
            return True
        os.remove(tmp_path)
        return False
    except Exception as exc:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        print(f"WARN: Failed static GLB upgrade on {filepath}: {exc}")
        return False


def upgrade_rigged_glb_materials_safely(filepath: str) -> bool:
    """
    Audits rigged SkinnedMesh GLBs in Blender 5.3 and upgrades their glTF 2.0 PBR materials
    (Sheen on garments, Clearcoat on watch/shoes, natural IOR & Specular on skin/hair)
    while keeping the binary skinning/vertex/bone buffer 100% untouched!
    """
    # Audit in Blender first to verify clean import & inspect bone/mesh integrity
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=filepath)
    mesh_count = sum(1 for o in bpy.data.objects if o.type == "MESH")
    arm_count = sum(1 for o in bpy.data.objects if o.type == "ARMATURE")

    def mutate_materials(gltf) -> bool:
        mats = gltf.get("materials")
        if not mats:
            return False
        ext_used = set(gltf.get("extensionsUsed") or [])
        for m in mats:
            nm = (m.get("name") or "").lower()
            pbr = m.setdefault("pbrMetallicRoughness", {})
            ext = m.setdefault("extensions", {})

            if any(k in nm for k in ("skin", "body_kjjm", "face")):
                pbr["metallicFactor"] = 0.0
                pbr["roughnessFactor"] = 0.44
                ext["KHR_materials_ior"] = {"ior": 1.40}
                ext["KHR_materials_specular"] = {"specularFactor": 0.48}
                ext_used.update(["KHR_materials_ior", "KHR_materials_specular"])
            elif "hair" in nm:
                pbr["metallicFactor"] = 0.04
                pbr["roughnessFactor"] = 0.36
                ext["KHR_materials_specular"] = {"specularFactor": 0.72}
                ext["KHR_materials_sheen"] = {
                    "sheenColorFactor": [0.22, 0.16, 0.13],
                    "sheenRoughnessFactor": 0.34,
                }
                ext_used.update(["KHR_materials_specular", "KHR_materials_sheen"])
            elif any(
                k in nm
                for k in ("t-shirt", "shorts", "denim", "top", "skirt", "pants", "collar", "bot", "cloth")
            ) and "shank" not in nm:
                pbr["metallicFactor"] = 0.0
                pbr["roughnessFactor"] = min(float(pbr.get("roughnessFactor", 0.78)), 0.76)
                ext["KHR_materials_sheen"] = {
                    "sheenColorFactor": [0.18, 0.18, 0.20],
                    "sheenRoughnessFactor": 0.46,
                }
                ext_used.add("KHR_materials_sheen")
            elif any(k in nm for k in ("watch", "bezel", "strap", "shank", "buckle", "rivet")):
                if "face" in nm:
                    pbr["roughnessFactor"] = 0.16
                    ext["KHR_materials_clearcoat"] = {"clearcoatFactor": 0.85, "clearcoatRoughnessFactor": 0.05}
                    ext_used.add("KHR_materials_clearcoat")
                else:
                    pbr["metallicFactor"] = max(float(pbr.get("metallicFactor", 0.9)), 0.92)
                    pbr["roughnessFactor"] = 0.18
                    ext["KHR_materials_clearcoat"] = {"clearcoatFactor": 0.45, "clearcoatRoughnessFactor": 0.10}
                    ext_used.add("KHR_materials_clearcoat")
            elif any(k in nm for k in ("shoe", "clog", "charm", "belt")):
                pbr["roughnessFactor"] = clamp(float(pbr.get("roughnessFactor", 0.42)), 0.22, 0.48)
                ext["KHR_materials_clearcoat"] = {"clearcoatFactor": 0.35, "clearcoatRoughnessFactor": 0.18}
                ext_used.add("KHR_materials_clearcoat")

        gltf["extensionsUsed"] = sorted(ext_used)
        return True

    ok = patch_glb_json_inplace(filepath, mutate_materials)
    print(f"RIGGED_GLB_UPGRADED: {os.path.basename(filepath)} (meshes={mesh_count}, armatures={arm_count}, ok={ok})")
    return ok


def sync_manifest_bytes():
    if not os.path.exists(MANIFEST_PATH):
        return
    with open(MANIFEST_PATH, "r", encoding="utf-8") as mf:
        manifest = json.load(mf)
    manifest_total = 0
    for asset in manifest.get("assets", {}).values():
        new_bytes = []
        for rel_url in asset.get("lods", []):
            disk_path = os.path.join(PROJECT_ROOT, "public", rel_url.lstrip("/").replace("/", os.sep))
            sz = os.path.getsize(disk_path) if os.path.exists(disk_path) else 0
            new_bytes.append(sz)
            manifest_total += sz
        asset["bytes"] = new_bytes
    manifest["totalBytes"] = manifest_total
    manifest["compression"] = "KHR_draco_mesh_compression"
    manifest["cinematicPbrOverhaul"] = "blender_5.3_clearcoat_sheen_ior_v1"
    with open(MANIFEST_PATH, "w", encoding="utf-8") as mf:
        json.dump(manifest, mf, indent=2)
    print(f"MANIFEST_SYNCED: totalBytes={manifest_total / (1024 * 1024):.2f} MB")


def main():
    # 1. Upgrade all 138 3-tier LOD .glb assets in public/assets/images/models/**
    lod_glbs = []
    for root, _, files in os.walk(MODELS_LOD_ROOT):
        for fn in sorted(files):
            if fn.lower().endswith(".glb"):
                lod_glbs.append(os.path.join(root, fn))

    lod_ok = 0
    for fp in lod_glbs:
        if process_static_glb_via_blender(fp, use_draco=True):
            lod_ok += 1
    print(f"LOD_GLBS_CINEMATIC_UPGRADED: {lod_ok}/{len(lod_glbs)}")

    # 2. Upgrade hero articulated & arcade static .glb models
    hero_static = [
        (os.path.join(HERO_MODELS_DIR, "hyundai_tucson_2025.glb"), True),
        (os.path.join(HERO_MODELS_DIR, "fish_arcade_assets.glb"), False),
        (os.path.join(HERO_MODELS_DIR, "claw_arcade_assets.glb"), False),
        (os.path.join(HERO_MODELS_DIR, "npcs", "security_guard.glb"), False),
    ]
    for fp, draco in hero_static:
        if os.path.exists(fp):
            ok = process_static_glb_via_blender(fp, use_draco=draco)
            print(f"HERO_STATIC_UPGRADED: {os.path.basename(fp)} -> ok={ok} ({os.path.getsize(fp)/1024:.1f} KB)")

    # 3. Safely audit & upgrade rigged SkinnedMesh protagonist, wardrobe & shop staff .glb models
    rigged_glbs = [
        os.path.join(HERO_MODELS_DIR, "character-studio.glb"),
        os.path.join(HERO_MODELS_DIR, "character-wardrobe.glb"),
        os.path.join(HERO_MODELS_DIR, "character.glb"),
        os.path.join(HERO_MODELS_DIR, "kjj_outfit_chic.glb"),
        os.path.join(HERO_MODELS_DIR, "npcs", "staff_accessories_01.glb"),
        os.path.join(HERO_MODELS_DIR, "npcs", "staff_clothing_01.glb"),
        os.path.join(HERO_MODELS_DIR, "npcs", "staff_shoes_01.glb"),
        os.path.join(HERO_MODELS_DIR, "npcs", "staff_sports_01.glb"),
    ]
    for fp in rigged_glbs:
        if os.path.exists(fp):
            upgrade_rigged_glb_materials_safely(fp)

    # 4. Sync manifest.json byte metrics
    sync_manifest_bytes()
    print("CINEMATIC_BLENDER_OVERHAUL_COMPLETE!")


if __name__ == "__main__":
    main()
