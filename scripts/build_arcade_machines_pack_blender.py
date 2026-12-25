"""
Bake all complex Game Center arcade machines into ONE lightweight Draco-compressed `.glb` pack:
  `public/models/arcade_machines_pack.glb`

Objects exported (each pivoted cleanly at floor Y = 0, facing +Z):
  1. `Arcade_Stool_Blue`     — Royal-blue cushioned arcade barstool with chrome base & footrest ring
  2. `Arcade_Gun_XShot`      — X-Shot Top Gun dual pink-pistol shooting cabinet (rounded body, marquee, 2 pistols)
  3. `Arcade_Gun_Strike`     — Gun Strike tactical dual-rifle shooting cabinet (armored wings, arch, 2 rifles)
  4. `Arcade_Gun_Sniper`     — AR Sniper heavy sniper shooting cabinet (tactical chassis, mounted sniper rifle + scope)
  5. `Arcade_Ufo_Dome_Claw`  — UFO Dome Claw Machine (rounded pedestal, chrome ring, clear acrylic dome)
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix

OUT_PATH = r"d:\Projects\GTA\GTA-Kjjm\public\models\arcade_machines_pack.glb"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, metallic=0.0, roughness=0.4, emission=None, emission_strength=0.0, alpha=1.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        m.blend_method = "BLEND"
    return m


def add_box(bm, cx, cy, cz, sx, sy, sz, mat_idx=0, bevel=0.0, rot_x=0.0, rot_y=0.0, rot_z=0.0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    mat = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(rot_z, 4, "Z")
        @ Matrix.Rotation(rot_y, 4, "Y")
        @ Matrix.Rotation(rot_x, 4, "X")
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True
    if bevel > 0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)


def add_cyl(bm, cx, cy, cz, r1, r2, h, segs=20, mat_idx=0, rot_x=0.0, rot_y=0.0, rot_z=0.0):
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h
    )
    verts = res["verts"]
    mat = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(rot_z, 4, "Z")
        @ Matrix.Rotation(rot_y, 4, "Y")
        @ Matrix.Rotation(rot_x, 4, "X")
    )
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = mat_idx
        f.smooth = True


def add_torus(bm, cx, cy, cz, major_r, minor_r, maj_segs=24, min_segs=10, mat_idx=0):
    verts_grid = []
    for i in range(maj_segs):
        theta = 2.0 * math.pi * i / maj_segs
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(min_segs):
            phi = 2.0 * math.pi * j / min_segs
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            x = cx + r * ct
            y = cy + r * st
            z = cz + minor_r * sp
            ring.append(bm.verts.new((x, y, z)))
        verts_grid.append(ring)
    for i in range(maj_segs):
        ni = (i + 1) % maj_segs
        for j in range(min_segs):
            nj = (j + 1) % min_segs
            f = bm.faces.new((verts_grid[i][j], verts_grid[ni][j], verts_grid[ni][nj], verts_grid[i][nj]))
            f.material_index = mat_idx
            f.smooth = True


def add_sphere(bm, cx, cy, cz, rx, ry, rz, segs=20, rings=12, mat_idx=0):
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    verts = res["verts"]
    mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = mat_idx
        f.smooth = True


def finalize_object(name, bm, _mats):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def build_arcade_stool(mats):
    # Blender Z-up -> glTF Y-up automatically (so Z here = Three.js Y height, -Y here = Three.js +Z forward)
    bm = bmesh.new()
    # Weighted matte black floor ring + chrome base disc
    add_cyl(bm, 0, 0, 0.015, 0.215, 0.215, 0.03, 24, mats["rubber"])
    add_cyl(bm, 0, 0, 0.042, 0.205, 0.145, 0.036, 24, mats["chrome"])
    # Central chrome column
    add_cyl(bm, 0, 0, 0.29, 0.034, 0.034, 0.48, 18, mats["chrome"])
    # Chrome footrest ring + 4 spokes
    add_torus(bm, 0, 0, 0.20, 0.165, 0.011, 24, 10, mats["chrome"])
    for ang in (0, math.pi * 0.5, math.pi, math.pi * 1.5):
        add_box(bm, math.cos(ang) * 0.082, math.sin(ang) * 0.082, 0.20, 0.16, 0.016, 0.014, mats["chrome"], rot_z=ang)
    # Seat skirt + royal-blue padded cushion (top at Z = 0.59m)
    add_cyl(bm, 0, 0, 0.515, 0.198, 0.202, 0.065, 24, mats["royal_blue"])
    add_sphere(bm, 0, 0, 0.555, 0.202, 0.202, 0.048, 24, 12, mats["royal_blue"])
    add_torus(bm, 0, 0, 0.542, 0.199, 0.008, 24, 8, mats["cyan_led"])
    return finalize_object("Arcade_Stool_Blue", bm, list(mats.values()))


def build_gun_xshot(mats):
    # X-Shot Top Gun dual pink pistol cabinet (~1.42m W x 1.05m D x 2.28m H)
    bm = bmesh.new()
    # Main cabinet body & side wings
    add_box(bm, 0, 0.06, 0.96, 1.36, 0.88, 1.92, mats["navy_body"], bevel=0.04)
    add_box(bm, -0.70, 0.02, 1.02, 0.08, 0.96, 2.02, mats["pink_trim"], bevel=0.02)
    add_box(bm, 0.70, 0.02, 1.02, 0.08, 0.96, 2.02, mats["pink_trim"], bevel=0.02)
    # Glowing marquee topper
    add_box(bm, 0, -0.08, 2.08, 1.44, 0.52, 0.34, mats["pink_led"], bevel=0.03)
    add_box(bm, 0, -0.35, 2.08, 1.24, 0.03, 0.24, mats["cyan_led"])
    # Screen recess & vibrant display bezel
    add_box(bm, 0, -0.37, 1.42, 1.18, 0.06, 0.72, mats["dark_bezel"], bevel=0.015)
    add_box(bm, 0, -0.405, 1.42, 1.08, 0.02, 0.62, mats["screen_glow"])
    # Control deck & coin door
    add_box(bm, 0, -0.52, 0.86, 1.36, 0.42, 0.14, mats["navy_body"], bevel=0.025)
    add_box(bm, 0, -0.40, 0.44, 0.48, 0.04, 0.56, mats["chrome"], bevel=0.01)
    # Dual pink light-gun pistols in holsters
    for gx in (-0.34, 0.34):
        add_cyl(bm, gx, -0.62, 0.96, 0.045, 0.04, 0.14, 14, mats["dark_bezel"])
        add_box(bm, gx, -0.64, 1.04, 0.045, 0.24, 0.065, mats["pink_trim"], bevel=0.01)
        add_box(bm, gx, -0.58, 0.96, 0.042, 0.06, 0.12, mats["pink_trim"], bevel=0.008, rot_x=0.25)
    return finalize_object("Arcade_Gun_XShot", bm, list(mats.values()))


def build_gun_strike(mats):
    # Gun Strike tactical dual-rifle cabinet (~1.46m W x 1.08m D x 2.32m H)
    bm = bmesh.new()
    add_box(bm, 0, 0.06, 0.98, 1.40, 0.90, 1.96, mats["gunmetal"], bevel=0.04)
    add_box(bm, -0.72, 0.0, 1.06, 0.09, 0.98, 2.08, mats["amber_led"], bevel=0.02)
    add_box(bm, 0.72, 0.0, 1.06, 0.09, 0.98, 2.08, mats["amber_led"], bevel=0.02)
    add_box(bm, 0, -0.06, 2.12, 1.48, 0.56, 0.34, mats["red_trim"], bevel=0.03)
    add_box(bm, 0, -0.35, 2.12, 1.26, 0.03, 0.24, mats["amber_led"])
    add_box(bm, 0, -0.38, 1.44, 1.22, 0.06, 0.74, mats["dark_bezel"], bevel=0.015)
    add_box(bm, 0, -0.415, 1.44, 1.12, 0.02, 0.64, mats["screen_glow"])
    add_box(bm, 0, -0.54, 0.88, 1.40, 0.44, 0.14, mats["gunmetal"], bevel=0.025)
    # Dual mounted tactical rifles
    for gx in (-0.36, 0.36):
        add_cyl(bm, gx, -0.60, 0.98, 0.035, 0.035, 0.16, 12, mats["chrome"])
        add_box(bm, gx, -0.54, 1.06, 0.055, 0.46, 0.09, mats["dark_bezel"], bevel=0.01)
        add_cyl(bm, gx, -0.30, 1.07, 0.016, 0.016, 0.26, 12, mats["chrome"], rot_x=math.pi * 0.5)
    return finalize_object("Arcade_Gun_Strike", bm, list(mats.values()))


def build_gun_sniper(mats):
    # AR Sniper heavy mounted rifle cabinet (~1.42m W x 1.12m D x 2.30m H)
    bm = bmesh.new()
    add_box(bm, 0, 0.08, 0.98, 1.38, 0.92, 1.96, mats["tactical_green"], bevel=0.04)
    add_box(bm, -0.71, 0.02, 1.05, 0.08, 0.98, 2.04, mats["cyan_led"], bevel=0.02)
    add_box(bm, 0.71, 0.02, 1.05, 0.08, 0.98, 2.04, mats["cyan_led"], bevel=0.02)
    add_box(bm, 0, -0.08, 2.10, 1.44, 0.56, 0.34, mats["gunmetal"], bevel=0.03)
    add_box(bm, 0, -0.37, 2.10, 1.22, 0.03, 0.22, mats["cyan_led"])
    add_box(bm, 0, -0.38, 1.44, 1.18, 0.06, 0.74, mats["dark_bezel"], bevel=0.015)
    add_box(bm, 0, -0.415, 1.44, 1.08, 0.02, 0.64, mats["screen_glow"])
    add_box(bm, 0, -0.56, 0.88, 1.38, 0.46, 0.14, mats["gunmetal"], bevel=0.025)
    # Central heavy sniper rifle + optic scope
    add_cyl(bm, 0, -0.60, 0.98, 0.045, 0.045, 0.18, 14, mats["chrome"])
    add_box(bm, 0, -0.52, 1.09, 0.075, 0.64, 0.11, mats["dark_bezel"], bevel=0.012)
    add_cyl(bm, 0, -0.22, 1.11, 0.020, 0.018, 0.36, 12, mats["chrome"], rot_x=math.pi * 0.5)
    add_cyl(bm, 0, -0.56, 1.19, 0.032, 0.026, 0.24, 14, mats["cyan_led"], rot_x=math.pi * 0.5)
    return finalize_object("Arcade_Gun_Sniper", bm, list(mats.values()))


def build_ufo_dome_claw(mats):
    # UFO Dome Claw Machine (~1.25m diameter x 1.95m H)
    bm = bmesh.new()
    add_cyl(bm, 0, 0, 0.42, 0.60, 0.56, 0.84, 28, mats["navy_body"])
    add_torus(bm, 0, 0, 0.84, 0.58, 0.035, 28, 10, mats["pink_led"])
    add_torus(bm, 0, 0, 0.08, 0.60, 0.028, 28, 10, mats["cyan_led"])
    # Transparent acrylic dome
    add_sphere(bm, 0, 0, 1.24, 0.55, 0.55, 0.54, 24, 14, mats["clear_dome"])
    # Crown ring & topper
    add_cyl(bm, 0, 0, 1.78, 0.22, 0.16, 0.14, 20, mats["chrome"])
    add_torus(bm, 0, 0, 1.74, 0.24, 0.022, 20, 8, mats["amber_led"])
    return finalize_object("Arcade_Ufo_Dome_Claw", bm, list(mats.values()))


def main():
    clear_scene()
    mat_defs = {
        "rubber": make_mat("Rubber", (0.04, 0.05, 0.07), 0.1, 0.85),
        "chrome": make_mat("Chrome", (0.82, 0.86, 0.90), 0.92, 0.18),
        "royal_blue": make_mat("RoyalBlue", (0.09, 0.28, 0.78), 0.12, 0.34),
        "navy_body": make_mat("NavyBody", (0.07, 0.10, 0.19), 0.35, 0.32),
        "gunmetal": make_mat("Gunmetal", (0.12, 0.14, 0.18), 0.65, 0.34),
        "tactical_green": make_mat("TacticalGreen", (0.10, 0.20, 0.15), 0.35, 0.42),
        "dark_bezel": make_mat("DarkBezel", (0.03, 0.04, 0.06), 0.45, 0.28),
        "pink_trim": make_mat("PinkTrim", (0.92, 0.24, 0.58), 0.25, 0.28),
        "red_trim": make_mat("RedTrim", (0.86, 0.14, 0.18), 0.30, 0.30),
        "cyan_led": make_mat("CyanLED", (0.22, 0.78, 0.98), 0.1, 0.2, (0.22, 0.78, 0.98), 1.8),
        "pink_led": make_mat("PinkLED", (0.96, 0.30, 0.68), 0.1, 0.2, (0.96, 0.30, 0.68), 1.6),
        "amber_led": make_mat("AmberLED", (0.98, 0.68, 0.12), 0.1, 0.2, (0.98, 0.68, 0.12), 1.8),
        "screen_glow": make_mat("ScreenGlow", (0.08, 0.24, 0.44), 0.05, 0.15, (0.14, 0.42, 0.78), 0.9),
        "clear_dome": make_mat("ClearDome", (0.84, 0.94, 1.0), 0.05, 0.08, alpha=0.26),
    }
    mat_idx = {k: i for i, k in enumerate(mat_defs.keys())}
    mat_list = list(mat_defs.values())

    def wrap_build(fn):
        obj = fn(mat_idx)
        obj.data.materials.clear()
        for m in mat_list:
            obj.data.materials.append(m)
        return obj

    wrap_build(build_arcade_stool)
    wrap_build(build_gun_xshot)
    wrap_build(build_gun_strike)
    wrap_build(build_gun_sniper)
    wrap_build(build_ufo_dome_claw)

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_materials="EXPORT",
        export_yup=True,
    )
    print(f"[OK] Exported {OUT_PATH} ({os.path.getsize(OUT_PATH) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
