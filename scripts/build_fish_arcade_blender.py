"""
Blender 5.3 generator for:
  1) Smoothly Beveled & Rounded 3D Fish Shooting Arcade Table (`Fish_Table_Chassis`)
     with decorative ocean shark/dragon UV decals, 4 rounded player control pods,
     glossy ball-top joysticks, domed buttons, stainless coin slots & payout bowls.
  2) 11 Organic Subdivision-Sculpted & UV-Textured 3D Sea Creatures (ZERO blocky boxes/cylinders!):
     - Fish_clownfish        (Cá Hề Nemo - orange/white/black banded scale UV texture)
     - Fish_blue_stripe      (Cá Thiên Thần Xanh-Hồng - cyan/royal-blue/pink ribbon UV texture)
     - Fish_goldfish         (Cá Đèn Lồng Vàng - golden-tangerine scale UV texture + glowing lure)
     - Fish_seahorse         (Cá Ngựa San Hô - curved organic seahorse + sakura-gold UV texture)
     - Fish_turtle           (Rùa Biển Mai Ngọc - hexagonal tortoiseshell scute UV texture)
     - Fish_stingray         (Cá Đuối Sao Đại Dương - winged manta ray + bioluminescent spot UV texture)
     - Fish_pufferfish       (Cá Nóc Gai Sắc Nhọn - organic sphere + 22 sharp 3D conical spines + spotted UV)
     - Fish_jellyfish        (Sứa Phát Sáng Pha Lê - translucent bell dome + 6 undulating ribbon tentacles)
     - Fish_bomb_crab        (Cua Bom Kho Báu - sculpted carapace + sharp pincers + glowing mine core)
     - Fish_boss_hammerhead  (Cá Mập Đầu Búa Hoàng Kim - sculpted cephalofoil shark + 24K gold scale UV)
     - Fish_boss_mermaid     (Nàng Tiên Cá Hoàng Gia - sculpted feminine figure + magenta-gold scaled tail)

Exports:
  public/models/fish_arcade_assets.glb
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector

OUT_GLB = r"d:\Projects\GTA\GTA-Kjjm\public\models\fish_arcade_assets.glb"
VERIFY_IMG = r"C:\Users\thaond\.gemini\antigravity\brain\bc5d6487-e91e-49b9-a2e4-17fdcde40254\scratch\verify_fish_arcade_3d.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba_srgb(h: str, a: float = 1.0):
    s = h.lstrip("#")
    return (int(s[0:2], 16) / 255.0, int(s[2:4], 16) / 255.0, int(s[4:6], 16) / 255.0, a)


def hex_rgba_lin(h: str, a: float = 1.0):
    r, g, b, al = hex_rgba_srgb(h, a)
    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), al)


def lerp_c(c1, c2, t: float):
    t = max(0.0, min(1.0, t))
    return (
        c1[0] + (c2[0] - c1[0]) * t,
        c1[1] + (c2[1] - c1[1]) * t,
        c1[2] + (c2[2] - c1[2]) * t,
        1.0,
    )


# ============================================================================
# PROCEDURAL PACKED UV IMAGE TEXTURES FOR FISH SCALES, SHELLS & TABLE DECALS
# ============================================================================
def make_packed_texture(name: str, w: int, h: int, pixel_fn):
    img = bpy.data.images.new(name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = "sRGB"
    buf = [1.0] * (w * h * 4)
    for py in range(h):
        v = py / max(1, h - 1)
        row_off = py * w * 4
        for px in range(w):
            u = px / max(1, w - 1)
            r, g, b, a = pixel_fn(u, v)
            idx = row_off + px * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = a
    img.pixels[:] = buf
    img.update()
    img.pack()
    return img


def make_textured_material(name: str, img, roughness=0.28, metallic=0.08, emissive_hex=None, emissive_str=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_rgba_lin(emissive_hex)
        bsdf.inputs["Emission Strength"].default_value = emissive_str
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    return mat


def make_solid_mat(name: str, hex_col: str, roughness=0.24, metallic=0.0, emissive_hex=None, emissive_str=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba_lin(hex_col)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_rgba_lin(emissive_hex)
        bsdf.inputs["Emission Strength"].default_value = emissive_str
    return mat


def scale_shimmer(u: float, v: float, freq_u=14.0, freq_v=8.0) -> float:
    row = math.floor(v * freq_v)
    su = (u * freq_u + (0.5 if row % 2 else 0.0)) % 1.0
    sv = (v * freq_v) % 1.0
    d = math.hypot(su - 0.5, sv - 0.5)
    rim = math.exp(-((d - 0.42) / 0.11) ** 2)
    return rim


def build_species_textures():
    c_orange = hex_rgba_srgb("#ff5e0e")
    c_white = hex_rgba_srgb("#fff8f0")
    c_black = hex_rgba_srgb("#111827")
    c_cyan = hex_rgba_srgb("#06b6d4")
    c_royal = hex_rgba_srgb("#1d4ed8")
    c_pink = hex_rgba_srgb("#f43f8e")
    c_gold = hex_rgba_srgb("#facc15")
    c_amber = hex_rgba_srgb("#d97706")
    c_deep_gold = hex_rgba_srgb("#92400e")
    c_emerald = hex_rgba_srgb("#15803d")
    c_lime = hex_rgba_srgb("#84cc16")
    c_violet = hex_rgba_srgb("#9333ea")
    c_indigo = hex_rgba_srgb("#312e81")
    c_crimson = hex_rgba_srgb("#dc2626")

    # 1. Clownfish (Nemo: orange + 3 black-rimmed white bands + scales)
    def fn_clown(u, v):
        # u along head->tail [0..1]
        d1 = abs(u - 0.28)
        d2 = abs(u - 0.56)
        d3 = abs(u - 0.82)
        d = min(d1, d2, d3)
        if d < 0.055:
            col = c_white
        elif d < 0.082:
            col = c_black
        else:
            col = lerp_c(c_orange, c_gold, (1.0 - v) * 0.25)
        sc = scale_shimmer(u, v, 16, 9) * 0.16
        return (min(1.0, col[0] + sc), min(1.0, col[1] + sc * 0.6), max(0.0, col[2] - sc * 0.2), 1.0)

    # 2. Blue-Pink Kissing Angelfish
    def fn_angel(u, v):
        base = lerp_c(c_royal, c_cyan, math.sin(v * math.pi))
        stripe = 0.5 + 0.5 * math.sin(u * 26.0 + math.sin(v * 6.0) * 1.4)
        col = lerp_c(base, c_pink if u > 0.58 else c_gold, stripe * 0.42)
        sc = scale_shimmer(u, v, 18, 10) * 0.18
        return (min(1.0, col[0] + sc), min(1.0, col[1] + sc), min(1.0, col[2] + sc), 1.0)

    # 3. Goldfish / Lantern Fish
    def fn_goldfish(u, v):
        col = lerp_c(c_crimson, c_gold, 0.35 + 0.65 * (1.0 - v))
        sc = scale_shimmer(u, v, 14, 8) * 0.25
        return (min(1.0, col[0] + sc), min(1.0, col[1] + sc * 0.8), min(1.0, col[2] + sc * 0.3), 1.0)

    # 4. Coral Seahorse / Flying Fish
    def fn_seahorse(u, v):
        rib = 0.5 + 0.5 * math.sin(u * 38.0)
        col = lerp_c(c_pink, c_gold, rib * 0.38 + (1.0 - v) * 0.25)
        return col

    # 5. Emerald-Gold Hexagonal Tortoiseshell Sea Turtle
    def fn_turtle(u, v):
        gu = (u * 7.0) % 1.0 - 0.5
        gv = (v * 5.0 + (0.5 if int(u * 7.0) % 2 else 0.0)) % 1.0 - 0.5
        dist = max(abs(gu), abs(gv) * 0.86 + abs(gu) * 0.5)
        if dist > 0.41:
            return c_gold
        return lerp_c(c_emerald, c_deep_gold, dist * 1.5)

    # 6. Bioluminescent Spotted Manta Stingray
    def fn_ray(u, v):
        base = lerp_c(c_indigo, c_royal, 1.0 - abs(v - 0.5) * 1.6)
        su = (u * 9.0) % 1.0 - 0.5
        sv = (v * 9.0) % 1.0 - 0.5
        spot = math.exp(-(su * su + sv * sv) / 0.032)
        return lerp_c(base, c_cyan, spot * 0.88)

    # 7. Tiger-Spotted Spiny Pufferfish
    def fn_puffer(u, v):
        if v < 0.42:
            return c_white
        su = (u * 11.0) % 1.0 - 0.5
        sv = (v * 8.0) % 1.0 - 0.5
        spot = math.exp(-(su * su + sv * sv) / 0.04)
        base = lerp_c(c_lime, c_gold, 0.6)
        return lerp_c(base, c_deep_gold, spot * 0.85)

    # 8. Crystal Bioluminescent Jellyfish
    def fn_jelly(u, v):
        ring = 0.5 + 0.5 * math.sin(u * 18.0)
        return lerp_c(c_violet, c_pink, ring * 0.65)

    # 9. Armored Treasure Bomb Crab
    def fn_crab(u, v):
        sc = 0.5 + 0.5 * math.sin(u * 20.0) * math.cos(v * 14.0)
        return lerp_c(c_crimson, c_gold, sc * 0.35)

    # 10. Boss 24K Golden Hammerhead Shark
    def fn_shark(u, v):
        belly = max(0.0, 1.0 - v * 2.1)
        base = lerp_c(c_amber, c_gold, 0.45 + 0.55 * math.sin(v * math.pi))
        base = lerp_c(base, c_white, belly * 0.55)
        sc = scale_shimmer(u, v, 24, 12) * 0.24
        return (min(1.0, base[0] + sc), min(1.0, base[1] + sc * 0.9), min(1.0, base[2] + sc * 0.4), 1.0)

    # 11. Boss Royal Mermaid Tail Scales (Magenta -> Violet -> Cyan-Gold shimmer)
    def fn_mermaid_tail(u, v):
        grad = lerp_c(c_pink, c_violet, u * 0.65)
        grad = lerp_c(grad, c_cyan, max(0.0, (u - 0.62) * 2.4))
        sc = scale_shimmer(u, v, 22, 12)
        return lerp_c(grad, c_gold, sc * 0.52)

    # 12. Decorative Arcade Fish Table Side & Deck Artwork Texture
    def fn_table_decal(u, v):
        ocean = lerp_c(hex_rgba_srgb("#fff7ed"), hex_rgba_srgb("#fef08a"), v * 0.7)
        wave = 0.5 + 0.5 * math.sin(u * 18.0 + v * 7.0)
        if v < 0.28:
            return lerp_c(c_cyan, c_royal, wave * 0.7)
        if abs(v - 0.52 - 0.12 * math.sin(u * 9.0)) < 0.11:
            return lerp_c(c_pink, c_amber, u)
        return ocean

    return {
        "clown": make_packed_texture("Tex_Fish_Clown", 128, 64, fn_clown),
        "angel": make_packed_texture("Tex_Fish_Angel", 128, 64, fn_angel),
        "goldfish": make_packed_texture("Tex_Fish_Gold", 128, 64, fn_goldfish),
        "seahorse": make_packed_texture("Tex_Fish_Seahorse", 128, 64, fn_seahorse),
        "turtle": make_packed_texture("Tex_Fish_Turtle", 128, 64, fn_turtle),
        "ray": make_packed_texture("Tex_Fish_Ray", 128, 64, fn_ray),
        "puffer": make_packed_texture("Tex_Fish_Puffer", 128, 64, fn_puffer),
        "jelly": make_packed_texture("Tex_Fish_Jelly", 128, 64, fn_jelly),
        "crab": make_packed_texture("Tex_Fish_Crab", 128, 64, fn_crab),
        "shark": make_packed_texture("Tex_Fish_Shark", 192, 96, fn_shark),
        "mermaid_tail": make_packed_texture("Tex_Fish_MermaidTail", 192, 96, fn_mermaid_tail),
        "table_decal": make_packed_texture("Tex_Fish_TableDecal", 256, 128, fn_table_decal),
    }


# ============================================================================
# ORGANIC LOFTED + SUBDIVIDED + UV-MAPPED MESH HELPERS (ZERO BOXY BLOCKS!)
# ============================================================================
def assign_axial_uvs(obj):
    """Project clean cylindrical/axial UVs: U along length (Y/Z forward), V from belly to back [0..1]."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data

    ys = [v.co.y for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    span_y = max(0.01, max_y - min_y)
    span_z = max(0.01, max_z - min_z)

    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            # Note: in Blender before glTF export (-Y = +Z in Three.js, +Z = +Y in Three.js!)
            # Wait: Blender glTF exporter maps Blender (X, -Y, Z) -> glTF (X, Z_up->Y_up, +Z_forward)!
            # Specifically: Blender (x, y, z) -> Three.js (x, z, -y)!
            # So Three.js +Z (forward head) = Blender -Y!
            u = (co.y - min_y) / span_y  # 0 at head (-Y), 1 at tail (+Y)
            v = (co.z - min_z) / span_z  # 0 at belly (-Z), 1 at dorsal (+Z)
            uv_layer[li].uv = (u, v)


def build_organic_fusiform_body(name, length, rx_fn, rz_fn, z_camber_fn, mat, rings=24, segs=18, subsurf=1):
    """
    Lofts a smooth organic hydrofoil body along Blender -Y (head at -length/2) to +Y (tail at +length/2),
    which exports directly to Three.js +Z = head, -Z = tail, +Y = dorsal!
    """
    bm = bmesh.new()
    ring_loops = []
    for i in range(rings + 1):
        t = i / rings  # 0 = nose tip (-Y), 1 = tail base (+Y)
        y = -length * 0.5 + t * length
        rx = max(0.004, rx_fn(t))
        rz = max(0.004, rz_fn(t))
        zc = z_camber_fn(t)
        loop = []
        for j in range(segs):
            ang = (j / segs) * math.pi * 2.0
            vx = math.cos(ang) * rx
            vz = zc + math.sin(ang) * rz
            loop.append(bm.verts.new((vx, y, vz)))
        ring_loops.append(loop)

    # Cap nose & tail cleanly
    nose_v = bm.verts.new((0.0, -length * 0.5 - 0.012, z_camber_fn(0.0)))
    tail_v = bm.verts.new((0.0, length * 0.5 + 0.012, z_camber_fn(1.0)))
    for j in range(segs):
        jn = (j + 1) % segs
        bm.faces.new((nose_v, ring_loops[0][jn], ring_loops[0][j]))
        bm.faces.new((tail_v, ring_loops[-1][j], ring_loops[-1][jn]))

    for i in range(rings):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((ring_loops[i][j], ring_loops[i][jn], ring_loops[i + 1][jn], ring_loops[i + 1][j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True

    if subsurf > 0:
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.modifier_apply(modifier="Subsurf")

    assign_axial_uvs(obj)
    return obj


def build_swept_fin(name, pts_2d, thickness, mat, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Builds a smooth, curved, tapered 3D hydrofoil fin (dorsal, pectoral, or crescent caudal fluke)."""
    bm = bmesh.new()
    top_v = []
    bot_v = []
    n = len(pts_2d)
    for idx, (py, pz) in enumerate(pts_2d):
        # Taper thickness cleanly toward outer edges
        edge_t = math.sin((idx / max(1, n - 1)) * math.pi)
        th = thickness * (0.28 + 0.72 * edge_t)
        top_v.append(bm.verts.new((th, py, pz)))
        bot_v.append(bm.verts.new((-th, py, pz)))

    if n >= 3:
        bm.faces.new(top_v)
        bm.faces.new(list(reversed(bot_v)))
        for i in range(n):
            inext = (i + 1) % n
            bm.faces.new((top_v[i], bot_v[i], bot_v[inext], top_v[inext]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = 1
    bpy.ops.object.modifier_apply(modifier="Subsurf")

    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    assign_axial_uvs(obj)
    return obj


def add_expressive_eyes(parts, x_off, y_pos, z_pos, r, mats):
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=r, location=(sx * x_off, y_pos, z_pos))
        ew = bpy.context.active_object
        ew.data.materials.append(mats["eye_white"])
        for p in ew.data.polygons:
            p.use_smooth = True
        parts.append(ew)

        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=12,
            ring_count=8,
            radius=r * 0.62,
            location=(sx * (x_off + r * 0.36), y_pos - r * 0.34, z_pos + r * 0.06),
        )
        ep = bpy.context.active_object
        ep.data.materials.append(mats["eye_black"])
        for p in ep.data.polygons:
            p.use_smooth = True
        parts.append(ep)


def join_into(parts, final_name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = final_name
    obj.location = (0, 0, 0)
    return obj


# ============================================================================
# 11 ORGANIC SCULPTED 3D SEA CREATURES
# (Remember: Blender -Y -> Three.js +Z forward head; Blender +Z -> Three.js +Y up!)
# ============================================================================
def build_clownfish(mats):
    parts = [
        build_organic_fusiform_body(
            "cf_body",
            1.02,
            rx_fn=lambda t: 0.23 * math.sin(math.pi * (t ** 0.72)) + 0.03,
            rz_fn=lambda t: 0.33 * math.sin(math.pi * (t ** 0.70)) + 0.035,
            z_camber_fn=lambda t: 0.02 * math.sin(t * math.pi),
            mat=mats["clown"],
        ),
        build_swept_fin(
            "cf_dorsal",
            [(-0.22, 0.26), (-0.06, 0.45), (0.12, 0.38), (0.28, 0.24)],
            0.018,
            mats["clown"],
        ),
        build_swept_fin(
            "cf_tail",
            [(0.45, 0.08), (0.76, 0.30), (0.82, 0.0), (0.76, -0.30), (0.45, -0.08)],
            0.018,
            mats["clown"],
        ),
    ]
    for sx in (-1, 1):
        parts.append(
            build_swept_fin(
                f"cf_pec_{sx}",
                [(-0.14, 0.04), (0.04, 0.14), (0.12, -0.08), (-0.08, -0.10)],
                0.014,
                mats["clown"],
                loc=(sx * 0.20, -0.06, -0.04),
                rot=(0, sx * 0.55, sx * 0.65),
            )
        )
    add_expressive_eyes(parts, 0.15, -0.34, 0.08, 0.068, mats)
    return join_into(parts, "Fish_clownfish")


def build_angelfish(mats):
    parts = [
        build_organic_fusiform_body(
            "af_body",
            1.05,
            rx_fn=lambda t: 0.17 * math.sin(math.pi * (t ** 0.75)) + 0.022,
            rz_fn=lambda t: 0.44 * math.sin(math.pi * (t ** 0.68)) + 0.03,
            z_camber_fn=lambda t: 0.0,
            mat=mats["angel"],
        ),
        # Sweeping streamer dorsal & ventral fins (Photo 7 Kissing Angelfish!)
        build_swept_fin(
            "af_dorsal",
            [(-0.18, 0.32), (0.15, 0.72), (0.52, 0.54), (0.32, 0.22)],
            0.014,
            mats["angel"],
        ),
        build_swept_fin(
            "af_ventral",
            [(-0.12, -0.30), (0.18, -0.68), (0.50, -0.50), (0.30, -0.20)],
            0.014,
            mats["angel"],
        ),
        build_swept_fin(
            "af_tail",
            [(0.46, 0.07), (0.86, 0.34), (0.74, 0.0), (0.86, -0.34), (0.46, -0.07)],
            0.014,
            mats["angel"],
        ),
    ]
    add_expressive_eyes(parts, 0.12, -0.34, 0.09, 0.072, mats)
    return join_into(parts, "Fish_blue_stripe")


def build_goldfish(mats):
    parts = [
        build_organic_fusiform_body(
            "gf_body",
            0.98,
            rx_fn=lambda t: 0.28 * math.sin(math.pi * (t ** 0.65)) + 0.03,
            rz_fn=lambda t: 0.32 * math.sin(math.pi * (t ** 0.65)) + 0.03,
            z_camber_fn=lambda t: -0.02 * math.sin(t * math.pi),
            mat=mats["goldfish"],
        ),
        # Twin flowing veil tail lobes
        build_swept_fin(
            "gf_tail_l",
            [(0.42, 0.06), (0.88, 0.38), (0.94, -0.10), (0.68, -0.36), (0.42, -0.06)],
            0.012,
            mats["goldfish"],
            rot=(0, 0.22, 0.18),
        ),
        build_swept_fin(
            "gf_tail_r",
            [(0.42, 0.06), (0.88, 0.38), (0.94, -0.10), (0.68, -0.36), (0.42, -0.06)],
            0.012,
            mats["goldfish"],
            rot=(0, -0.22, -0.18),
        ),
    ]
    # Curved glowing lantern lure antenna (Photo 1 & 6!)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=10, radius=0.065, location=(0, -0.58, 0.26))
    lure = bpy.context.active_object
    lure.data.materials.append(mats["glow_orb"])
    parts.append(lure)
    add_expressive_eyes(parts, 0.19, -0.34, 0.08, 0.082, mats)
    return join_into(parts, "Fish_goldfish")


def build_seahorse(mats):
    # Sculpted S-curved flying dragonet / coral seahorse
    parts = [
        build_organic_fusiform_body(
            "sh_body",
            1.15,
            rx_fn=lambda t: 0.18 * math.sin(math.pi * (t ** 0.62)) * (1.0 - 0.35 * t) + 0.025,
            rz_fn=lambda t: 0.22 * math.sin(math.pi * (t ** 0.62)) * (1.0 - 0.35 * t) + 0.025,
            z_camber_fn=lambda t: 0.12 * math.sin(t * math.pi * 1.6),
            mat=mats["seahorse"],
        ),
    ]
    for sx in (-1, 1):
        parts.append(
            build_swept_fin(
                f"sh_wing_{sx}",
                [(-0.22, 0.05), (0.08, 0.48), (0.35, 0.32), (0.14, -0.04)],
                0.012,
                mats["seahorse"],
                loc=(sx * 0.14, -0.08, 0.04),
                rot=(0, sx * 1.15, sx * 0.35),
            )
        )
    add_expressive_eyes(parts, 0.12, -0.44, 0.08, 0.065, mats)
    return join_into(parts, "Fish_seahorse")


def build_turtle(mats):
    parts = []
    # Smooth organic domed oval carapace (Subsurf sphere dome)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.64, location=(0, 0.04, 0.02))
    shell = bpy.context.active_object
    shell.scale = (0.94, 1.16, 0.46)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    shell.data.materials.append(mats["turtle"])
    for p in shell.data.polygons:
        p.use_smooth = True
    assign_axial_uvs(shell)
    parts.append(shell)

    # Smooth organic head
    head = build_organic_fusiform_body(
        "tu_head",
        0.44,
        rx_fn=lambda t: 0.17 * math.sin(math.pi * (0.15 + 0.75 * t)),
        rz_fn=lambda t: 0.15 * math.sin(math.pi * (0.15 + 0.75 * t)),
        z_camber_fn=lambda t: 0.04 * (1.0 - t),
        mat=mats["turtle_skin"],
        rings=12,
        segs=14,
    )
    head.location = (0, -0.74, 0.04)
    bpy.context.view_layer.objects.active = head
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    parts.append(head)

    # 4 Curved hydrofoil flippers
    for sx in (-1, 1):
        parts.append(
            build_swept_fin(
                f"tu_ff_{sx}",
                [(-0.18, 0.0), (0.04, 0.56), (0.24, 0.42), (0.12, -0.06)],
                0.026,
                mats["turtle_skin"],
                loc=(sx * 0.52, -0.32, -0.02),
                rot=(0.15, sx * 1.48, sx * 0.28),
            )
        )
        parts.append(
            build_swept_fin(
                f"tu_rf_{sx}",
                [(-0.10, 0.0), (0.12, 0.34), (0.26, 0.22), (0.14, -0.05)],
                0.022,
                mats["turtle_skin"],
                loc=(sx * 0.42, 0.56, -0.03),
                rot=(0.1, sx * 1.45, sx * -0.32),
            )
        )
    add_expressive_eyes(parts, 0.13, -0.84, 0.10, 0.058, mats)
    return join_into(parts, "Fish_turtle")


def build_stingray(mats):
    parts = [
        build_organic_fusiform_body(
            "sr_core",
            1.28,
            rx_fn=lambda t: 0.38 * math.sin(math.pi * (t ** 0.7)) + 0.02,
            rz_fn=lambda t: 0.13 * math.sin(math.pi * (t ** 0.7)) + 0.015,
            z_camber_fn=lambda t: 0.02 * math.sin(t * math.pi),
            mat=mats["ray"],
        )
    ]
    for sx in (-1, 1):
        parts.append(
            build_swept_fin(
                f"sr_wing_{sx}",
                [(-0.46, 0.0), (0.02, 1.05), (0.46, 0.35), (0.38, -0.05)],
                0.032,
                mats["ray"],
                loc=(sx * 0.18, -0.04, 0.0),
                rot=(0, sx * (math.pi / 2.0), 0),
            )
        )
    # Sleek whip tail
    whip = build_organic_fusiform_body(
        "sr_whip",
        1.15,
        rx_fn=lambda t: 0.045 * (1.0 - t) + 0.006,
        rz_fn=lambda t: 0.045 * (1.0 - t) + 0.006,
        z_camber_fn=lambda t: 0.04 * math.sin(t * math.pi * 2.0),
        mat=mats["ray"],
        rings=12,
        segs=10,
        subsurf=0,
    )
    whip.location = (0, 1.12, 0.0)
    bpy.context.view_layer.objects.active = whip
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    parts.append(whip)
    add_expressive_eyes(parts, 0.22, -0.44, 0.10, 0.058, mats)
    return join_into(parts, "Fish_stingray")


def build_pufferfish(mats):
    parts = [
        build_organic_fusiform_body(
            "pf_body",
            0.96,
            rx_fn=lambda t: 0.42 * math.sin(math.pi * (t ** 0.78)) + 0.03,
            rz_fn=lambda t: 0.40 * math.sin(math.pi * (t ** 0.78)) + 0.03,
            z_camber_fn=lambda t: 0.0,
            mat=mats["puffer"],
        ),
        build_swept_fin(
            "pf_tail",
            [(0.42, 0.08), (0.72, 0.24), (0.72, -0.24), (0.42, -0.08)],
            0.016,
            mats["puffer"],
        ),
    ]
    # 22 Sharp 3D Conical Spines ("tròn kết hợp gai sắc nhọn")!
    for i in range(22):
        phi = (i * 2.39996) % (math.pi * 2.0)
        u = (i + 0.5) / 22.0
        y = -0.30 + u * 0.62
        r_ring = 0.40 * math.sin(math.pi * ((0.18 + u * 0.65) ** 0.78))
        nx = math.cos(phi)
        nz = math.sin(phi)
        px = nx * r_ring
        pz = nz * r_ring
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.038, radius2=0.002, depth=0.14, location=(px + nx * 0.05, y, pz + nz * 0.05))
        sp = bpy.context.active_object
        direction = Vector((nx, 0.12, nz)).normalized()
        sp.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        sp.data.materials.append(mats["gold_accent"])
        for p in sp.data.polygons:
            p.use_smooth = True
        parts.append(sp)

    add_expressive_eyes(parts, 0.24, -0.34, 0.12, 0.075, mats)
    return join_into(parts, "Fish_pufferfish")


def build_jellyfish(mats):
    parts = []
    # Scalloped translucent bell umbrella oriented forward (-Y)
    bell = build_organic_fusiform_body(
        "jf_bell",
        0.64,
        rx_fn=lambda t: 0.48 * (t ** 0.48) * (1.0 + 0.08 * math.sin(t * 10.0)),
        rz_fn=lambda t: 0.48 * (t ** 0.48) * (1.0 + 0.08 * math.sin(t * 10.0)),
        z_camber_fn=lambda t: 0.0,
        mat=mats["jelly"],
        rings=14,
        segs=20,
    )
    bell.location = (0, -0.22, 0)
    bpy.context.view_layer.objects.active = bell
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    parts.append(bell)

    # 6 Sinuous trailing bioluminescent tentacles
    for k in range(6):
        ang = (k / 6.0) * math.pi * 2.0
        ox = math.cos(ang) * 0.24
        oz = math.sin(ang) * 0.24
        tent = build_organic_fusiform_body(
            f"jf_tent_{k}",
            1.08,
            rx_fn=lambda t: 0.036 * (1.0 - t * 0.72) + 0.006,
            rz_fn=lambda t: 0.024 * (1.0 - t * 0.72) + 0.006,
            z_camber_fn=lambda t: 0.06 * math.sin(t * math.pi * 2.5 + k),
            mat=mats["jelly"],
            rings=14,
            segs=8,
            subsurf=0,
        )
        tent.location = (ox, 0.56, oz)
        bpy.context.view_layer.objects.active = tent
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        parts.append(tent)

    add_expressive_eyes(parts, 0.18, -0.38, 0.12, 0.068, mats)
    return join_into(parts, "Fish_jellyfish")


def build_bomb_crab(mats):
    parts = []
    bpy.ops.mesh.primitive_uv_sphere_add(segments=22, ring_count=16, radius=0.56, location=(0, 0, 0))
    carapace = bpy.context.active_object
    carapace.scale = (1.24, 0.92, 0.48)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    carapace.data.materials.append(mats["crab"])
    for p in carapace.data.polygons:
        p.use_smooth = True
    assign_axial_uvs(carapace)
    parts.append(carapace)

    # Glowing naval bomb orb + spikes on crab's back
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.26, location=(0, 0.04, 0.30))
    orb = bpy.context.active_object
    orb.data.materials.append(mats["glow_red"])
    for p in orb.data.polygons:
        p.use_smooth = True
    parts.append(orb)

    # Twin curved sharp pincers
    for sx in (-1, 1):
        pincer = build_organic_fusiform_body(
            f"cb_claw_{sx}",
            0.62,
            rx_fn=lambda t: 0.18 * math.sin(math.pi * (t ** 0.65)) + 0.02,
            rz_fn=lambda t: 0.13 * math.sin(math.pi * (t ** 0.65)) + 0.02,
            z_camber_fn=lambda t: 0.06 * math.sin(t * math.pi),
            mat=mats["crab"],
            rings=12,
            segs=12,
        )
        pincer.location = (sx * 0.64, -0.44, 0.04)
        pincer.rotation_euler = (0, 0, sx * -0.35)
        bpy.context.view_layer.objects.active = pincer
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
        parts.append(pincer)

    add_expressive_eyes(parts, 0.24, -0.46, 0.18, 0.072, mats)
    return join_into(parts, "Fish_bomb_crab")


def build_boss_hammerhead(mats):
    """BOSS 24K Golden Hammerhead Shark: sleek hydrodynamic shark torso + sculpted T-cephalofoil + falcate fins!"""
    parts = [
        build_organic_fusiform_body(
            "shk_torso",
            2.45,
            rx_fn=lambda t: 0.38 * math.sin(math.pi * (t ** 0.58)) * (1.0 - 0.30 * t) + 0.025,
            rz_fn=lambda t: 0.34 * math.sin(math.pi * (t ** 0.58)) * (1.0 - 0.28 * t) + 0.025,
            z_camber_fn=lambda t: 0.04 * math.sin(t * math.pi),
            mat=mats["shark"],
            rings=28,
            segs=20,
        ),
        # Tall sharp falcate dorsal fin
        build_swept_fin(
            "shk_dorsal",
            [(-0.34, 0.26), (0.08, 0.92), (0.24, 0.52), (0.18, 0.22)],
            0.028,
            mats["shark"],
        ),
        # Asymmetric sharp crescent shark caudal fin
        build_swept_fin(
            "shk_caudal",
            [(1.10, 0.08), (1.72, 0.72), (1.46, 0.04), (1.58, -0.48), (1.10, -0.06)],
            0.024,
            mats["shark"],
        ),
    ]
    # Organic sculpted T-shaped Hammerhead Cephalofoil Wing (along X at head Y = -1.10)
    bm = bmesh.new()
    segs = 14
    rings = 16
    loops = []
    for i in range(rings + 1):
        u = i / rings
        x = -0.74 + u * 1.48
        w_t = 1.0 - 0.18 * abs(u - 0.5) * 2.0
        ry = 0.19 * w_t
        rz = 0.095 * w_t
        yc = -1.08 - 0.08 * math.cos((u - 0.5) * math.pi)
        lp = []
        for j in range(segs):
            a = (j / segs) * math.pi * 2.0
            lp.append(bm.verts.new((x, yc + math.cos(a) * ry, 0.03 + math.sin(a) * rz)))
        loops.append(lp)
    cap_l = bm.verts.new((-0.77, -1.08, 0.03))
    cap_r = bm.verts.new((0.77, -1.08, 0.03))
    for j in range(segs):
        jn = (j + 1) % segs
        bm.faces.new((cap_l, loops[0][jn], loops[0][j]))
        bm.faces.new((cap_r, loops[-1][j], loops[-1][jn]))
    for i in range(rings):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((loops[i][j], loops[i][jn], loops[i + 1][jn], loops[i + 1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hm_mesh = bpy.data.meshes.new("shk_hammer")
    bm.to_mesh(hm_mesh)
    bm.free()
    hm = bpy.data.objects.new("shk_hammer", hm_mesh)
    bpy.context.collection.objects.link(hm)
    hm.data.materials.append(mats["shark"])
    for p in hm.data.polygons:
        p.use_smooth = True
    assign_axial_uvs(hm)
    parts.append(hm)

    for sx in (-1, 1):
        parts.append(
            build_swept_fin(
                f"shk_pec_{sx}",
                [(-0.36, 0.0), (0.12, 0.86), (0.34, 0.42), (0.10, -0.06)],
                0.024,
                mats["shark"],
                loc=(sx * 0.28, -0.34, -0.10),
                rot=(0.12, sx * 1.48, sx * 0.22),
            )
        )
    add_expressive_eyes(parts, 0.72, -1.10, 0.06, 0.072, mats)
    return join_into(parts, "Fish_boss_hammerhead")


def build_boss_mermaid(mats):
    """BOSS Royal Mermaid (Photos 1, 4, 6, 8): graceful feminine upper body, flowing golden hair, scaled tail & lyrical crescent fluke!"""
    parts = []
    # Sinuous shimmering scaled mermaid tail (from waist Y=-0.15 to ankle Y=+1.25)
    tail = build_organic_fusiform_body(
        "mm_tail",
        1.48,
        rx_fn=lambda t: 0.27 * ((1.0 - t * 0.78) ** 0.75) + 0.035,
        rz_fn=lambda t: 0.23 * ((1.0 - t * 0.78) ** 0.75) + 0.03,
        z_camber_fn=lambda t: 0.06 * math.sin(t * math.pi * 1.3),
        mat=mats["mermaid_tail"],
        rings=24,
        segs=20,
    )
    tail.location = (0, 0.56, 0.0)
    bpy.context.view_layer.objects.active = tail
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    parts.append(tail)

    # Wide lyrical bifurcated translucent-cyan/magenta tail fluke (Photo 1!)
    for sx in (-1, 1):
        parts.append(
            build_swept_fin(
                f"mm_fluke_{sx}",
                [(1.22, 0.02), (1.58, 0.52), (1.92, 0.68), (1.66, 0.16), (1.34, -0.02)],
                0.016,
                mats["mermaid_tail"],
                rot=(math.pi / 2.0, 0, sx * 0.12 if sx > 0 else math.pi - 0.12),
            )
        )

    # Porcelain-peach feminine torso (waist Y=-0.16 to shoulders Y=-0.72)
    torso = build_organic_fusiform_body(
        "mm_torso",
        0.64,
        rx_fn=lambda t: 0.21 + 0.04 * math.sin((1.0 - t) * math.pi),
        rz_fn=lambda t: 0.16 + 0.04 * math.sin((1.0 - t) * math.pi),
        z_camber_fn=lambda t: 0.04 * (1.0 - t),
        mat=mats["skin"],
        rings=14,
        segs=18,
    )
    torso.location = (0, -0.44, 0.03)
    bpy.context.view_layer.objects.active = torso
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    parts.append(torso)

    # Royal Gold Belt + Emerald Gem + Violet Seashell Bodice (Photo 1 & 6!)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.23, minor_radius=0.032, location=(0, -0.14, 0.02), rotation=(math.pi / 2, 0, 0))
    belt = bpy.context.active_object
    belt.scale = (1.05, 0.85, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    belt.data.materials.append(mats["gold_accent"])
    parts.append(belt)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.065, location=(0, -0.14, 0.22))
    gem = bpy.context.active_object
    gem.data.materials.append(mats["glow_orb"])
    parts.append(gem)

    for sx in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.115, location=(sx * 0.11, -0.52, 0.16))
        shell = bpy.context.active_object
        shell.scale = (1.0, 0.85, 0.65)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        shell.data.materials.append(mats["angel"])
        parts.append(shell)

        # Graceful outstretched swimming arms
        arm = build_organic_fusiform_body(
            f"mm_arm_{sx}",
            0.66,
            rx_fn=lambda t: 0.058 * (1.0 - 0.35 * t) + 0.014,
            rz_fn=lambda t: 0.055 * (1.0 - 0.35 * t) + 0.014,
            z_camber_fn=lambda t: 0.03 * math.sin(t * math.pi),
            mat=mats["skin"],
            rings=10,
            segs=10,
            subsurf=0,
        )
        arm.location = (sx * 0.44, -0.68, 0.05)
        arm.rotation_euler = (0.1, 0, sx * 0.72)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
        parts.append(arm)

    # Head + Flowing Golden Hair + Tiara Crown
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=16, radius=0.22, location=(0, -0.96, 0.08))
    head = bpy.context.active_object
    head.data.materials.append(mats["skin"])
    for p in head.data.polygons:
        p.use_smooth = True
    parts.append(head)

    hair = build_organic_fusiform_body(
        "mm_hair",
        0.92,
        rx_fn=lambda t: 0.28 * (1.0 - 0.35 * t) + 0.05,
        rz_fn=lambda t: 0.14 * (1.0 - 0.4 * t) + 0.03,
        z_camber_fn=lambda t: -0.06 - 0.04 * math.sin(t * math.pi * 2.0),
        mat=mats["gold_accent"],
        rings=14,
        segs=14,
    )
    hair.location = (0, -0.68, -0.02)
    bpy.context.view_layer.objects.active = hair
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    parts.append(hair)

    add_expressive_eyes(parts, 0.085, -1.04, 0.24, 0.042, mats)
    return join_into(parts, "Fish_boss_mermaid")


# ============================================================================
# SMOOTHLY BEVELED & ROUNDED 3D FISH SHOOTING ARCADE TABLE (`Fish_Table_Chassis`)
# ============================================================================
def add_smooth_beveled_box(name, loc, dims, bevel_w, segs, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = bevel_w
    mod.segments = segs
    mod.limit_method = "NONE"
    bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    assign_axial_uvs(obj)
    return obj


def build_smooth_fish_arcade_table(mats):
    """
    Smoothly rounded & beveled 4-Station Arcade Fish Shooting Table (3.48m x 2.32m x 0.90m).
    Note: Blender (X, Y, Z_up) -> Three.js (X, Y_up=Z, Z=-Y)!
    """
    parts = []
    # 1. Main Molded Fiberglass White Body with generous 12cm smooth rounded corners
    parts.append(add_smooth_beveled_box("tbl_core", (0, 0, 0.43), (3.36, 2.18, 0.80), 0.11, 5, mats["pearl_white"]))

    # 2. 4 Sculpted Rounded Corner Bolster Pillars with Decorative Ocean Shark/Dragon Decal Panels (Photo 5!)
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(
                add_smooth_beveled_box(
                    f"tbl_corner_{sx}_{sy}",
                    (sx * 1.56, sy * 0.98, 0.45),
                    (0.42, 0.42, 0.84),
                    0.12,
                    5,
                    mats["table_decal"],
                )
            )

    # 3. Side Decorative Ocean Decal Inserts (East/West & North/South)
    for sx in (-1, 1):
        parts.append(
            add_smooth_beveled_box(
                f"tbl_side_art_{sx}",
                (sx * 1.69, 0, 0.44),
                (0.04, 1.44, 0.56),
                0.015,
                3,
                mats["table_decal"],
            )
        )

    # 4. Smooth Beveled Upper Bezel Deck framing the recessed Touch-Glass Screen
    # Outer bezel lips (leaving central 2.34 x 1.44 recessed screen opening at Z = 0.865)
    for sy in (-1, 1):
        parts.append(
            add_smooth_beveled_box(
                f"bezel_ns_{sy}",
                (0, sy * 0.94, 0.86),
                (3.46, 0.44, 0.08),
                0.032,
                4,
                mats["pearl_white"],
            )
        )
    for sx in (-1, 1):
        parts.append(
            add_smooth_beveled_box(
                f"bezel_ew_{sx}",
                (sx * 1.45, 0, 0.86),
                (0.56, 1.46, 0.08),
                0.032,
                4,
                mats["pearl_white"],
            )
        )

    # 5. 4 Rounded Cantilevered Player Control Pods (cx = +-0.78, cy = +-1.12 in Blender -> +-1.12 Z in Three.js!)
    for cx in (-0.78, 0.78):
        for sy in (-1, 1):
            cy = sy * 1.12
            # Smooth rounded control deck pod with colorful ocean-coral graphic top
            parts.append(
                add_smooth_beveled_box(
                    f"pod_{cx}_{sy}",
                    (cx, cy, 0.89),
                    (1.16, 0.44, 0.085),
                    0.036,
                    4,
                    mats["table_decal"],
                )
            )
            # Joystick chrome dust washer + shaft + glowing magenta-pink ball top (exact Photo 5!)
            jx = cx - 0.34 * sy
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.048, depth=0.012, location=(jx, cy, 0.936))
            washer = bpy.context.active_object
            washer.data.materials.append(mats["chrome"])
            parts.append(washer)

            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.011, depth=0.085, location=(jx, cy, 0.98))
            shaft = bpy.context.active_object
            shaft.data.materials.append(mats["chrome"])
            parts.append(shaft)

            bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=14, radius=0.036, location=(jx, cy, 1.028))
            ball = bpy.context.active_object
            ball.data.materials.append(mats["joy_pink"])
            for p in ball.data.polygons:
                p.use_smooth = True
            parts.append(ball)

            # Domed Arcade Fire Button + Bet-/Bet+/Lock Buttons with Chrome Bezels
            for bi, (bx_off, b_mat, b_rad) in enumerate([
                (-0.04 * sy, mats["btn_cyan"], 0.058),
                (0.11 * sy, mats["btn_gold"], 0.040),
                (-0.17 * sy, mats["btn_green"], 0.036),
            ]):
                bx = cx + bx_off
                bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=b_rad * 1.16, depth=0.016, location=(bx, cy + 0.03 * sy, 0.938))
                rim = bpy.context.active_object
                rim.data.materials.append(mats["chrome"])
                parts.append(rim)

                bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=10, radius=b_rad, location=(bx, cy + 0.03 * sy, 0.942))
                dome = bpy.context.active_object
                dome.scale = (1.0, 1.0, 0.42)
                bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
                dome.data.materials.append(b_mat)
                for p in dome.data.polygons:
                    p.use_smooth = True
                parts.append(dome)

            # Recessed Stainless-Steel Coin Insert Slot & Round Token Payout Bowl (Photo 5!)
            sx_pos = cx + 0.34 * sy
            parts.append(
                add_smooth_beveled_box(
                    f"cslot_{cx}_{sy}",
                    (sx_pos, cy - 0.05 * sy, 0.938),
                    (0.13, 0.10, 0.018),
                    0.006,
                    2,
                    mats["chrome"],
                )
            )
            bpy.ops.mesh.primitive_torus_add(major_radius=0.072, minor_radius=0.012, location=(sx_pos, cy + 0.08 * sy, 0.936))
            bowl = bpy.context.active_object
            bowl.data.materials.append(mats["chrome"])
            for p in bowl.data.polygons:
                p.use_smooth = True
            parts.append(bowl)

            # Lower Rounded Lime-Neon Coin/Token Return Bay on Front Door
            parts.append(
                add_smooth_beveled_box(
                    f"chute_{cx}_{sy}",
                    (cx, sy * 1.11, 0.32),
                    (0.38, 0.08, 0.22),
                    0.028,
                    4,
                    mats["btn_green"],
                )
            )

    return join_into(parts, "Fish_Table_Chassis")


def main():
    clear_scene()
    texs = build_species_textures()

    mats = {
        "clown": make_textured_material("Mat_Fish_Clown", texs["clown"], roughness=0.28),
        "angel": make_textured_material("Mat_Fish_Angel", texs["angel"], roughness=0.26, metallic=0.14),
        "goldfish": make_textured_material("Mat_Fish_Gold", texs["goldfish"], roughness=0.24, metallic=0.16),
        "seahorse": make_textured_material("Mat_Fish_Seahorse", texs["seahorse"], roughness=0.30),
        "turtle": make_textured_material("Mat_Fish_Turtle", texs["turtle"], roughness=0.26, metallic=0.12),
        "turtle_skin": make_solid_mat("Mat_Fish_TurtleSkin", "#4ade80", roughness=0.38),
        "ray": make_textured_material("Mat_Fish_Ray", texs["ray"], roughness=0.25, emissive_hex="#0284c7", emissive_str=0.35),
        "puffer": make_textured_material("Mat_Fish_Puffer", texs["puffer"], roughness=0.32),
        "jelly": make_textured_material("Mat_Fish_Jelly", texs["jelly"], roughness=0.14, emissive_hex="#d946ef", emissive_str=0.65, alpha=0.82),
        "crab": make_textured_material("Mat_Fish_Crab", texs["crab"], roughness=0.24, metallic=0.22),
        "shark": make_textured_material("Mat_Fish_Shark", texs["shark"], roughness=0.18, metallic=0.72, emissive_hex="#d97706", emissive_str=0.25),
        "mermaid_tail": make_textured_material("Mat_Fish_MermaidTail", texs["mermaid_tail"], roughness=0.20, metallic=0.38, emissive_hex="#ec4899", emissive_str=0.22),
        "table_decal": make_textured_material("Mat_Fish_TableDecal", texs["table_decal"], roughness=0.22, metallic=0.06),
        "pearl_white": make_solid_mat("Mat_Table_PearlWhite", "#f8fafc", roughness=0.16, metallic=0.08),
        "chrome": make_solid_mat("Mat_Table_Chrome", "#e2e8f0", roughness=0.10, metallic=0.96),
        "joy_pink": make_solid_mat("Mat_Table_JoyPink", "#ec4899", roughness=0.12, emissive_hex="#f43f5e", emissive_str=0.45),
        "btn_cyan": make_solid_mat("Mat_Table_BtnCyan", "#38bdf8", roughness=0.14, emissive_hex="#22d3ee", emissive_str=1.2),
        "btn_gold": make_solid_mat("Mat_Table_BtnGold", "#facc15", roughness=0.16, emissive_hex="#eab308", emissive_str=0.9),
        "btn_green": make_solid_mat("Mat_Table_BtnGreen", "#a3e635", roughness=0.22, emissive_hex="#4ade80", emissive_str=0.6),
        "skin": make_solid_mat("Mat_Mermaid_Skin", "#fbdcc8", roughness=0.42),
        "gold_accent": make_solid_mat("Mat_Gold_Accent", "#facc15", roughness=0.18, metallic=0.88, emissive_hex="#d97706", emissive_str=0.3),
        "glow_orb": make_solid_mat("Mat_Glow_Orb", "#22d3ee", roughness=0.1, emissive_hex="#38bdf8", emissive_str=2.2),
        "glow_red": make_solid_mat("Mat_Glow_Red", "#ef4444", roughness=0.2, metallic=0.5, emissive_hex="#dc2626", emissive_str=1.8),
        "eye_white": make_solid_mat("Mat_Eye_White", "#ffffff", roughness=0.08),
        "eye_black": make_solid_mat("Mat_Eye_Black", "#09090b", roughness=0.04),
    }

    table_obj = build_smooth_fish_arcade_table(mats)
    creatures = [
        build_clownfish(mats),
        build_angelfish(mats),
        build_goldfish(mats),
        build_seahorse(mats),
        build_turtle(mats),
        build_stingray(mats),
        build_pufferfish(mats),
        build_jellyfish(mats),
        build_bomb_crab(mats),
        build_boss_hammerhead(mats),
        build_boss_mermaid(mats),
    ]

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED_FISH_GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB)} bytes)")

    # Arrange verification lineup render
    table_obj.location = (0, 2.2, 0)
    for idx, c in enumerate(creatures):
        row = idx // 4
        col = idx % 4
        c.location = ((col - 1.5) * 1.9, -0.6 - row * 1.8, 0.8)

    scn = bpy.context.scene
    scn.render.engine = "BLENDER_EEVEE"
    scn.render.resolution_x = 1400
    scn.render.resolution_y = 900
    w = bpy.data.worlds.new("FishW")
    scn.world = w
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.04, 0.14, 0.24, 1.0)
    for loc, eng in [((2.5, -5.5, 5.5), 3.2), ((-3.5, -3.5, 4.0), 1.8), ((0, 4.5, 4.5), 2.0)]:
        ld = bpy.data.lights.new("Sun", "SUN")
        ld.energy = eng
        lo = bpy.data.objects.new("Sun", ld)
        lo.location = loc
        lo.rotation_euler = (0.72, 0.0, 0.2)
        scn.collection.objects.link(lo)

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 38
    co = bpy.data.objects.new("Cam", cd)
    scn.collection.objects.link(co)
    scn.camera = co
    co.location = Vector((0.0, -7.8, 5.4))
    d = Vector((0.0, -0.2, 0.9)) - co.location
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    os.makedirs(os.path.dirname(VERIFY_IMG), exist_ok=True)
    scn.render.filepath = VERIFY_IMG
    bpy.ops.render.render(write_still=True)
    print("FISH_ARCADE_3D_VERIFIED")


if __name__ == "__main__":
    main()
