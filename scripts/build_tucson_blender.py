"""
Blender 5.3 Procedural Subdivision-Surface 3D Model Generator
for 2024/2025 Facelift Hyundai Tucson SUV (White Pearl + Black/Charcoal Interior)

Outputs:
1. public/models/hyundai_tucson_2025.glb (Full articulated drivable & showroom SUV)
2. public/assets/images/models/showroom/vehicle_tucson_suv_lod2.glb
3. public/assets/images/models/showroom/vehicle_tucson_suv_lod1.glb
4. public/assets/images/models/showroom/vehicle_tucson_suv_lod0.glb
5. Optional EEVEE multi-angle studio preview renders when --render-dir <dir> is passed.

Coordinate Convention:
Game / Three.js vehicle space (tx, ty, tz):
  +X = Left (Driver side), -X = Right (Passenger side), trackHalf = 0.82, halfWidth = 0.93
  +Y = Up from floor (y = 0 tire contact, y = 0.36 wheel axle, y = 1.665 roof peak)
  +Z = Front nose (+2.28), -Z = Rear tailgate (-2.28), wheelbase = 2.72 (axles at z = ±1.36)

Mapped to Blender (bx, by, bz) = (tx, -tz, ty) so glTF (+Y Up) exports 1:1 with identity axes.
"""

import bpy
import bmesh
import math
import os
import sys
import struct
import zlib
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree


# ==============================================================================
# 0. CLI ARGUMENTS & PATHS
# ==============================================================================
argv = sys.argv
custom_args = argv[argv.index("--") + 1:] if "--" in argv else []

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MAIN_GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "hyundai_tucson_2025.glb")
LOD_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "images", "models", "showroom")
RENDER_DIR = None
for idx, a in enumerate(custom_args):
    if a == "--render-dir" and idx + 1 < len(custom_args):
        RENDER_DIR = os.path.abspath(custom_args[idx + 1])


# ==============================================================================
# 1. COORDINATE & MATH HELPERS (Three.js <-> Blender)
# ==============================================================================
def b_pt(tx: float, ty: float, tz: float) -> tuple[float, float, float]:
    """Convert Three.js (tx, ty, tz) to Blender (bx, by, bz) for 1:1 glTF +Y-up export."""
    return (float(tx), float(-tz), float(ty))


def b_rot(rx: float = 0.0, ry: float = 0.0, rz: float = 0.0) -> Euler:
    """Convert Three.js Euler (rx, ry, rz) to Blender XYZ Euler."""
    return Euler((float(rx), float(-rz), float(ry)), "XYZ")


def clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else (hi if v > hi else v)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def smoothstep(e0: float, e1: float, x: float) -> float:
    if abs(e1 - e0) < 1e-8:
        return 0.0
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def eval_piecewise_catmull(knots: list[tuple[float, float]], z: float) -> float:
    """Smooth C1 piecewise cubic Hermite interpolation over monotonic knots."""
    if z <= knots[0][0]:
        return knots[0][1]
    if z >= knots[-1][0]:
        return knots[-1][1]
    n = len(knots)
    slopes = [0.0] * n
    for i in range(n):
        if i == 0:
            slopes[i] = (knots[1][1] - knots[0][1]) / (knots[1][0] - knots[0][0])
        elif i == n - 1:
            slopes[i] = (knots[-1][1] - knots[-2][1]) / (knots[-1][0] - knots[-2][0])
        else:
            slopes[i] = (knots[i + 1][1] - knots[i - 1][1]) / (knots[i + 1][0] - knots[i - 1][0])
    for i in range(n - 1):
        z0, y0 = knots[i]
        z1, y1 = knots[i + 1]
        if z0 <= z <= z1:
            h = z1 - z0
            t = (z - z0) / h
            t2 = t * t
            t3 = t2 * t
            return (
                (2 * t3 - 3 * t2 + 1) * y0
                + (t3 - 2 * t2 + t) * h * slopes[i]
                + (-2 * t3 + 3 * t2) * y1
                + (t3 - t2) * h * slopes[i + 1]
            )
    return knots[-1][1]


# ==============================================================================
# 2. PURE-PYTHON PNG GENERATOR FOR EMBEDDED COCKPIT SCREEN
# ==============================================================================
def write_rgba_png(filepath: str, width: int, height: int, rgba_bytes: bytearray) -> None:
    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)
        row_start = y * stride
        raw_rows.extend(rgba_bytes[row_start:row_start + stride])

    def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    compressed = zlib.compress(bytes(raw_rows), 6)
    png_data = (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", compressed)
        + png_chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "wb") as f:
        f.write(png_data)


def generate_panoramic_screen_png(filepath: str) -> str:
    """Generates crisp 512x128 2024/2025 Tucson Dual-12.3'' Panoramic Screen texture (Photos 7 & 8)."""
    w, h = 512, 128
    buf = bytearray(w * h * 4)

    def set_px(x: int, y: int, r: int, g: int, b: int, a: int = 255):
        if 0 <= x < w and 0 <= y < h:
            idx = (y * w + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = a

    for y in range(h):
        vf = y / max(1, h - 1)
        for x in range(w):
            if x < 248:
                r = int(8 + 6 * (1.0 - vf))
                g = int(14 + 14 * (1.0 - vf))
                b = int(26 + 22 * (1.0 - vf))
            elif x < 260:
                r, g, b = 10, 14, 20
            else:
                uf = (x - 260) / 252.0
                r = int(18 + 24 * uf * (1.0 - 0.4 * vf))
                g = int(42 + 46 * (1.0 - 0.5 * vf))
                b = int(46 + 38 * uf)
            set_px(x, y, r, g, b)

    for cx in (76, 182):
        cy = 64
        for y in range(cy - 48, cy + 49):
            for x in range(cx - 48, cx + 49):
                d = math.hypot(x - cx, y - cy)
                if 37.5 <= d <= 42.5:
                    t = 1.0 - abs(d - 40.0) / 2.6
                    set_px(x, y, int(70 + 130 * t), int(190 + 60 * t), 255)
                elif d < 37.5:
                    glow = max(0.0, (d - 22.0) / 15.5) * 0.35
                    if glow > 0:
                        idx = (y * w + x) * 4
                        buf[idx] = min(255, buf[idx] + int(35 * glow))
                        buf[idx + 1] = min(255, buf[idx + 1] + int(115 * glow))
                        buf[idx + 2] = min(255, buf[idx + 2] + int(180 * glow))

    for y in range(44, 84):
        for x in range(122, 137):
            if x in (122, 136) or y in (44, 83):
                set_px(x, y, 110, 210, 255)
            else:
                set_px(x, y, 28, 62, 96)
    for y in range(98, 106):
        for x in range(42, 216):
            set_px(x, y, 36, 148, 224)

    for y in range(18, 110):
        for x in range(266, 282):
            set_px(x, y, 14, 24, 28)
    dock_colors = [(72, 218, 118), (64, 178, 255), (42, 212, 106), (235, 242, 248)]
    for di, col in enumerate(dock_colors):
        cy = 30 + di * 21
        for y in range(cy - 6, cy + 7):
            for x in range(268, 280):
                set_px(x, y, col[0], col[1], col[2])

    for y in range(20, 104):
        for x in range(408, 492):
            d = math.hypot(x - 450, y - 58)
            v = int(clamp(235 - d * 2.8, 45, 240))
            set_px(x, y, int(v * 0.86), v, int(v * 0.90))

    for x in range(316, 376):
        for y in range(36, 42):
            set_px(x, y, 232, 245, 242)
    for x in range(328, 364):
        for y in range(48, 52):
            set_px(x, y, 164, 204, 196)
    for x in range(298, 394):
        set_px(x, 84, 145, 190, 182)
        set_px(x, 85, 145, 190, 182)
    for x in range(298, 344):
        set_px(x, 84, 245, 255, 252)
        set_px(x, 85, 245, 255, 252)

    write_rgba_png(filepath, w, h, buf)
    return filepath


# ==============================================================================
# 3. BLENDER SCENE RESET & PBR AUTOMOTIVE MATERIALS
# ==============================================================================
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def srgb_to_lin(c: float) -> float:
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def hex_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    return (
        srgb_to_lin(int(h[0:2], 16) / 255.0),
        srgb_to_lin(int(h[2:4], 16) / 255.0),
        srgb_to_lin(int(h[4:6], 16) / 255.0),
        alpha,
    )


def make_pbr_material(
    name: str,
    base_color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.05,
    emission_color: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
    blend: bool = False,
    double_sided: bool = False,
    image_path: str | None = None,
    emissive_image: bool = False,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED" if blend else "DITHERED"
    elif hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND" if blend else "OPAQUE"

    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if emission_color is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_color
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if image_path and os.path.exists(image_path):
        img = bpy.data.images.load(image_path, check_existing=True)
        img.pack()
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        if emissive_image and "Emission Color" in bsdf.inputs:
            nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = max(emission_strength, 0.85)

    return mat


def create_all_materials(temp_dir: str) -> dict[str, bpy.types.Material]:
    screen_png = generate_panoramic_screen_png(os.path.join(temp_dir, "tucson_panoramic_screen.png"))
    return {
        "Mat_BodyPearlWhite": make_pbr_material(
            "Mat_BodyPearlWhite", hex_rgba("#F5F7FB"), metallic=0.12, roughness=0.13, coat_weight=1.0, coat_roughness=0.04
        ),
        "Mat_PianoBlack": make_pbr_material(
            "Mat_PianoBlack", hex_rgba("#0C0E13"), metallic=0.20, roughness=0.10, coat_weight=0.95, coat_roughness=0.04
        ),
        "Mat_CladdingBlack": make_pbr_material(
            "Mat_CladdingBlack", hex_rgba("#1A1D23"), metallic=0.05, roughness=0.60
        ),
        "Mat_DarkChrome": make_pbr_material(
            "Mat_DarkChrome", hex_rgba("#2B313C"), metallic=0.88, roughness=0.18, coat_weight=0.6
        ),
        "Mat_BumperGunmetal": make_pbr_material(
            "Mat_BumperGunmetal", hex_rgba("#525B63"), metallic=0.72, roughness=0.28, coat_weight=0.35
        ),
        "Mat_SatinSilver": make_pbr_material(
            "Mat_SatinSilver", hex_rgba("#DCE3ED"), metallic=0.88, roughness=0.19, coat_weight=0.4
        ),
        "Mat_WheelGunmetal": make_pbr_material(
            "Mat_WheelGunmetal", hex_rgba("#191D25"), metallic=0.78, roughness=0.22, coat_weight=0.8
        ),
        "Mat_TireRubber": make_pbr_material(
            "Mat_TireRubber", hex_rgba("#181A1F"), metallic=0.03, roughness=0.78
        ),
        "Mat_BrakeSteel": make_pbr_material(
            "Mat_BrakeSteel", hex_rgba("#7A8390"), metallic=0.86, roughness=0.32
        ),
        "Mat_DRL": make_pbr_material(
            "Mat_DRL", hex_rgba("#F6FBFF"), metallic=0.06, roughness=0.09, coat_weight=1.0,
            emission_color=hex_rgba("#FFFFFF"), emission_strength=0.95
        ),
        "Mat_Headlight": make_pbr_material(
            "Mat_Headlight", hex_rgba("#FFFFFF"), metallic=0.15, roughness=0.06, coat_weight=1.0,
            emission_color=hex_rgba("#F2F8FF"), emission_strength=0.35
        ),
        "Mat_Taillight": make_pbr_material(
            "Mat_Taillight", hex_rgba("#E01220"), metallic=0.06, roughness=0.10, coat_weight=1.0,
            emission_color=hex_rgba("#FF1626"), emission_strength=1.15
        ),
        "Mat_ReverseLight": make_pbr_material(
            "Mat_ReverseLight", hex_rgba("#F5F8FC"), metallic=0.10, roughness=0.14,
            emission_color=hex_rgba("#FFF7E4"), emission_strength=0.12
        ),
        "Mat_ReflectorRed": make_pbr_material(
            "Mat_ReflectorRed", hex_rgba("#B6141E"), metallic=0.25, roughness=0.18,
            emission_color=hex_rgba("#9E1018"), emission_strength=0.22
        ),
        "Mat_LicensePlate": make_pbr_material(
            "Mat_LicensePlate", hex_rgba("#F7F9FC"), metallic=0.04, roughness=0.26
        ),
        "Mat_WindshieldGlass": make_pbr_material(
            "Mat_WindshieldGlass", hex_rgba("#9AB8CC", 0.28), metallic=0.10, roughness=0.05,
            coat_weight=1.0, alpha=0.28, blend=True, double_sided=True
        ),
        "Mat_SideGlass": make_pbr_material(
            "Mat_SideGlass", hex_rgba("#6E889B", 0.34), metallic=0.12, roughness=0.05,
            coat_weight=1.0, alpha=0.34, blend=True, double_sided=True
        ),
        "Mat_RearGlass": make_pbr_material(
            "Mat_RearGlass", hex_rgba("#485B6B", 0.44), metallic=0.14, roughness=0.06,
            coat_weight=1.0, alpha=0.44, blend=True, double_sided=True
        ),
        "Mat_SunroofGlass": make_pbr_material(
            "Mat_SunroofGlass", hex_rgba("#A2C5DA", 0.20), metallic=0.12, roughness=0.04,
            coat_weight=1.0, alpha=0.20, blend=True, double_sided=True
        ),
        "Mat_HeadlampLens": make_pbr_material(
            "Mat_HeadlampLens", hex_rgba("#DCEBFA", 0.22), metallic=0.10, roughness=0.04,
            coat_weight=1.0, alpha=0.22, blend=True
        ),
        "Mat_CabinLeather": make_pbr_material(
            "Mat_CabinLeather", hex_rgba("#181B22"), metallic=0.03, roughness=0.65
        ),
        "Mat_SeatPerforatedLeather": make_pbr_material(
            "Mat_SeatPerforatedLeather", hex_rgba("#21252E"), metallic=0.04, roughness=0.70
        ),
        "Mat_DashSoftTouch": make_pbr_material(
            "Mat_DashSoftTouch", hex_rgba("#242832"), metallic=0.04, roughness=0.68
        ),
        "Mat_HeadlinerGrey": make_pbr_material(
            "Mat_HeadlinerGrey", hex_rgba("#363C46"), metallic=0.02, roughness=0.84
        ),
        "Mat_CabinCarpet": make_pbr_material(
            "Mat_CabinCarpet", hex_rgba("#0E1015"), metallic=0.01, roughness=0.92
        ),
        "Mat_AmbientCyan": make_pbr_material(
            "Mat_AmbientCyan", hex_rgba("#52B8FF"), roughness=0.2,
            emission_color=hex_rgba("#3CAEFF"), emission_strength=0.85
        ),
        "Mat_HazardRed": make_pbr_material(
            "Mat_HazardRed", hex_rgba("#D61F2C"), roughness=0.25,
            emission_color=hex_rgba("#E0202C"), emission_strength=0.50
        ),
        "Mat_PanoramicScreen": make_pbr_material(
            "Mat_PanoramicScreen", hex_rgba("#FFFFFF"), metallic=0.05, roughness=0.08, coat_weight=0.9,
            emission_strength=0.90, image_path=screen_png, emissive_image=True
        ),
    }


# ==============================================================================
# 4. MESH & MODIFIER BUILDER UTILITIES (Balanced Smooth Game-Ready Topology!)
# ==============================================================================
def link_object(obj: bpy.types.Object, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_empty(name: str, tx: float = 0.0, ty: float = 0.0, tz: float = 0.0,
               rx: float = 0.0, ry: float = 0.0, rz: float = 0.0,
               parent: bpy.types.Object | None = None) -> bpy.types.Object:
    emp = bpy.data.objects.new(name, None)
    emp.location = b_pt(tx, ty, tz)
    emp.rotation_euler = b_rot(rx, ry, rz)
    return link_object(emp, parent)


def finalize_smooth_mesh(
    bm: bmesh.types.BMesh,
    name: str,
    material: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    subsurf_levels: int = 0,
    bevel_width: float = 0.0,
    bevel_segments: int = 3,
    bevel_angle_deg: float = 30.0,
    solidify_thickness: float = 0.0,
    solidify_offset: float = -1.0,
    recalc_normals: bool = True,
    flip_normals: bool = False,
    outward_dir_three: tuple[float, float, float] | None = None,
) -> bpy.types.Object:
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if outward_dir_three is not None and len(bm.faces) > 0:
        target_b = Vector(b_pt(*outward_dir_three))
        if target_b.length_squared > 1e-12:
            target_b.normalize()
            avg_n = Vector((0.0, 0.0, 0.0))
            for f in bm.faces:
                avg_n += f.normal * f.calc_area()
            if avg_n.dot(target_b) < 0.0:
                for f in bm.faces:
                    f.normal_flip()
    elif flip_normals:
        for f in bm.faces:
            f.normal_flip()
    for f in bm.faces:
        f.smooth = True

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    link_object(obj, parent)

    if solidify_thickness > 0.0:
        sol = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
        sol.thickness = solidify_thickness
        sol.offset = solidify_offset
        sol.use_even_offset = True
        sol.use_rim = True

    if bevel_width > 0.0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = bevel_segments
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(bevel_angle_deg)
        bev.harden_normals = False
        bev.use_clamp_overlap = True

    if subsurf_levels > 0:
        sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
        sub.uv_smooth = "PRESERVE_BOUNDARIES"

    return obj


def make_grid_surface_bm(grid_pts: list[list[tuple[float, float, float]]],
                         closed_u: bool = False,
                         closed_v: bool = False) -> bmesh.types.BMesh:
    bm = bmesh.new()
    nu = len(grid_pts)
    nv = len(grid_pts[0])
    verts = [[bm.verts.new(b_pt(*grid_pts[i][j])) for j in range(nv)] for i in range(nu)]
    bm.verts.ensure_lookup_table()

    u_max = nu if closed_u else nu - 1
    v_max = nv if closed_v else nv - 1
    for i in range(u_max):
        i1 = (i + 1) % nu
        for j in range(v_max):
            j1 = (j + 1) % nv
            v00, v10, v11, v01 = verts[i][j], verts[i1][j], verts[i1][j1], verts[i][j1]
            if len({v00, v10, v11, v01}) == 4:
                try:
                    bm.faces.new((v00, v10, v11, v01))
                except ValueError:
                    pass
    return bm


def make_extruded_2d_polygon_obj(
    name: str,
    poly_2d: list[tuple[float, float]],
    depth: float,
    plane: str,
    tx: float,
    ty: float,
    tz: float,
    material: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    rx: float = 0.0,
    ry: float = 0.0,
    rz: float = 0.0,
    bevel_r: float = 0.004,
    bevel_segs: int = 3,
    subsurf: int = 0,
) -> bpy.types.Object:
    """Extrudes a custom 2D polygon cleanly along X ('YZ' plane), Y ('XZ' plane), or Z ('XY' plane)."""
    bm = bmesh.new()
    n = len(poly_2d)
    hd = depth * 0.5
    front_verts = []
    back_verts = []
    for u, v in poly_2d:
        if plane == "YZ":
            p_front, p_back = (hd, u, v), (-hd, u, v)
        elif plane == "XZ":
            p_front, p_back = (u, hd, v), (u, -hd, v)
        else:
            p_front, p_back = (u, v, hd), (u, v, -hd)
        front_verts.append(bm.verts.new(b_pt(*p_front)))
        back_verts.append(bm.verts.new(b_pt(*p_back)))

    bm.faces.new(front_verts)
    bm.faces.new(list(reversed(back_verts)))
    for i in range(n):
        i1 = (i + 1) % n
        bm.faces.new((front_verts[i], back_verts[i], back_verts[i1], front_verts[i1]))

    obj = finalize_smooth_mesh(
        bm, name, material, parent=parent,
        bevel_width=bevel_r, bevel_segments=bevel_segs, bevel_angle_deg=28.0, subsurf_levels=subsurf
    )
    obj.location = b_pt(tx, ty, tz)
    obj.rotation_euler = b_rot(rx, ry, rz)
    return obj


def make_rounded_box_obj(
    name: str,
    sx: float,
    sy: float,
    sz: float,
    tx: float,
    ty: float,
    tz: float,
    material: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    rx: float = 0.0,
    ry: float = 0.0,
    rz: float = 0.0,
    radius: float = 0.018,
    bevel_segs: int = 3,
    subsurf: int = 0,
) -> bpy.types.Object:
    """Creates a smooth rounded-corner block without redundant Subsurf explosion."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        px = v.co.x * sx
        py = v.co.z * sy
        pz = -v.co.y * sz
        v.co = Vector(b_pt(px, py, pz))

    r = min(radius, min(sx, sy, sz) * 0.44)
    obj = finalize_smooth_mesh(
        bm, name, material, parent=parent,
        bevel_width=r, bevel_segments=bevel_segs, bevel_angle_deg=25.0, subsurf_levels=subsurf
    )
    obj.location = b_pt(tx, ty, tz)
    obj.rotation_euler = b_rot(rx, ry, rz)
    return obj


def make_cylinder_obj(
    name: str,
    radius_top: float,
    radius_bottom: float,
    depth: float,
    segs: int,
    tx: float,
    ty: float,
    tz: float,
    material: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    axis: str = "Y",
    rx: float = 0.0,
    ry: float = 0.0,
    rz: float = 0.0,
    bevel_r: float = 0.0,
    cap_ends: bool = True,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=cap_ends, cap_tris=False, segments=segs,
        radius1=radius_bottom, radius2=radius_top, depth=depth
    )
    for v in bm.verts:
        c1, c2, h = v.co.x, v.co.y, v.co.z
        if axis == "X":
            pt = (h, c2, c1)
        elif axis == "Z":
            pt = (c1, c2, h)
        else:
            pt = (c1, h, c2)
        v.co = Vector(b_pt(*pt))

    obj = finalize_smooth_mesh(
        bm, name, material, parent=parent,
        bevel_width=bevel_r, bevel_segments=2 if bevel_r > 0 else 1, bevel_angle_deg=35.0
    )
    obj.location = b_pt(tx, ty, tz)
    obj.rotation_euler = b_rot(rx, ry, rz)
    return obj


def make_torus_obj(
    name: str,
    major_r: float,
    minor_r: float,
    major_segs: int,
    minor_segs: int,
    tx: float,
    ty: float,
    tz: float,
    material: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    plane: str = "XY",
    rx: float = 0.0,
    ry: float = 0.0,
    rz: float = 0.0,
    scale_xyz: tuple[float, float, float] = (1.0, 1.0, 1.0),
) -> bpy.types.Object:
    grid = []
    sx, sy, sz = scale_xyz
    for i in range(major_segs):
        u = (i / major_segs) * math.tau
        cu, su = math.cos(u), math.sin(u)
        ring = []
        for j in range(minor_segs):
            v = (j / minor_segs) * math.tau
            cv, sv = math.cos(v), math.sin(v)
            r = major_r + minor_r * cv
            h = minor_r * sv
            if plane == "YZ":
                pt = (h * sx, r * cu * sy, r * su * sz)
            elif plane == "XZ":
                pt = (r * cu * sx, h * sy, r * su * sz)
            else:
                pt = (r * cu * sx, r * su * sy, h * sz)
            ring.append(pt)
        grid.append(ring)

    obj = finalize_smooth_mesh(make_grid_surface_bm(grid, closed_u=True, closed_v=True), name, material, parent=parent)
    obj.location = b_pt(tx, ty, tz)
    obj.rotation_euler = b_rot(rx, ry, rz)
    return obj


# ==============================================================================
# 5. SEAMLESS 360-DEGREE HYUNDAI TUCSON AUTOMOTIVE BODY SURFACING
# ==============================================================================
BELT_KNOTS = [
    (-2.22, 1.038),
    (-2.05, 1.090),
    (-1.78, 1.215),
    (-1.35, 1.162),
    (-0.85, 1.122),
    (-0.40, 1.096),
    (0.25, 1.078),
    (0.86, 1.066),
    (1.45, 1.032),
    (1.92, 0.980),
    (2.16, 0.935),
    (2.26, 0.905),
]

LOWER_SILL_KNOTS = [
    (-2.22, 0.365),
    (-1.96, 0.345),
    (-1.76, 0.305),
    (-0.95, 0.282),
    (0.95, 0.282),
    (1.76, 0.300),
    (2.00, 0.320),
    (2.26, 0.340),
]

HALF_WIDTH_KNOTS = [
    (-2.22, 0.650),
    (-2.08, 0.775),
    (-1.82, 0.848),
    (-1.36, 0.884),
    (-0.70, 0.880),
    (0.00, 0.882),
    (0.70, 0.882),
    (1.36, 0.884),
    (1.80, 0.846),
    (2.08, 0.768),
    (2.25, 0.640),
]

ROOF_PROFILE_KNOTS = [
    (-2.13, 1.068),
    (-1.95, 1.290),
    (-1.72, 1.530),
    (-1.25, 1.616),
    (-0.52, 1.654),
    (0.05, 1.632),
    (0.30, 1.588),
    (0.58, 1.355),
    (0.86, 1.066),
]

ROOF_HALF_WIDTH_KNOTS = [
    (-2.13, 0.660),
    (-1.72, 0.600),
    (-1.15, 0.634),
    (-0.40, 0.656),
    (0.30, 0.636),
    (0.86, 0.758),
]


def eval_wheel_cutout_y(z: float, base_y: float) -> float:
    y = base_y
    for cz in (-1.36, 1.36):
        dz = abs(z - cz)
        arch_r = 0.440
        if dz < arch_r:
            u = dz / arch_r
            arch_h = 0.36 + 0.432 * math.sqrt(max(0.0, 1.0 - u * u))
            blend = smoothstep(1.0, 0.85, u)
            y = max(y, lerp(base_y, arch_h, blend))
    return y


def eval_fender_flare_x(z: float, y: float) -> float:
    swell = 0.0
    for cz in (-1.36, 1.36):
        d = math.hypot((z - cz) / 0.56, (y - 0.52) / 0.44)
        if d < 1.0:
            t = 1.0 - d * d
            swell += 0.022 * t * t
    return swell


def eval_tucson_side_point(z: float, v: float, side: float = 1.0) -> tuple[float, float, float]:
    """Smooth outer side body flank point for z ∈ [-2.18, +2.20], v ∈ [0, 1]."""
    y_low = eval_wheel_cutout_y(z, eval_piecewise_catmull(LOWER_SILL_KNOTS, z))
    y_top = eval_piecewise_catmull(BELT_KNOTS, z)
    v_smooth = 0.5 - 0.5 * math.cos(clamp(v, 0.0, 1.0) * math.pi)
    y = lerp(y_low, y_top, v_smooth)

    base_w = eval_piecewise_catmull(HALF_WIDTH_KNOTS, z)
    belly = 0.038 * math.sin(v_smooth * math.pi)
    lower_tuck = -0.030 * ((1.0 - v_smooth) ** 2.4)
    upper_shoulder_roll = -0.032 * (v_smooth ** 3.2)

    door_mask = smoothstep(-1.55, -0.95, z) * (1.0 - smoothstep(0.45, 0.95, z))
    diag_line = 0.58 + 0.22 * ((z + 0.3) / 1.1)
    z_contour = 0.0075 * door_mask * math.exp(-((v_smooth - diag_line) / 0.24) ** 2)

    flare = eval_fender_flare_x(z, y) * (1.0 - 0.55 * (v_smooth ** 2))
    x = side * (base_w + belly + lower_tuck + upper_shoulder_roll + z_contour + flare)
    return (x, y, z)


def front_nose_z(x: float, y: float = 0.84) -> float:
    """Exact 3D surface Z of the U-wrapped front nose shell at lateral x and height y."""
    x_c, _, _ = eval_tucson_side_point(2.00, clamp((y - 0.335) / 0.583, 0.0, 1.0), side=1.0)
    st = clamp(abs(x) / max(abs(x_c), 0.78), 0.0, 0.992)
    ct = math.sqrt(max(0.0, 1.0 - st * st))
    v_sm = clamp((y - 0.335) / 0.583, 0.0, 1.0)
    grille_recess = -0.028 * (1.0 - smoothstep(0.52, 0.82, st)) * smoothstep(0.25, 0.48, v_sm)
    return lerp(2.00, 2.256 + 0.010 * math.sin(v_sm * math.pi) + grille_recess, ct ** 0.85)


def rear_tail_z(x: float, y: float = 0.96) -> float:
    """Exact 3D surface Z of the U-wrapped rear tailgate & quarter haunch at lateral x and height y."""
    x_c, _, _ = eval_tucson_side_point(-1.86, clamp((y - 0.340) / 0.720, 0.0, 1.0), side=1.0)
    st = clamp(abs(x) / max(abs(x_c), 0.78), 0.0, 0.992)
    ct = math.sqrt(max(0.0, 1.0 - st * st))
    return lerp(-1.86, -2.215, ct ** 0.86)


def build_rolled_flank_panel(
    name: str,
    z_min: float,
    z_max: float,
    nz: int,
    nv: int,
    side: float,
    material: bpy.types.Material,
    parent: bpy.types.Object,
    parent_world_pivot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    inward_flange: float = 0.024,
    subsurf_levels: int = 1,
    tuck_front_end: bool = True,
    tuck_rear_end: bool = True,
) -> bpy.types.Object:
    """
    Builds a smooth stamped-steel flank panel.
    NOTE: When parent is already positioned at parent_world_pivot (e.g. TucsonDriverDoor at 0.84, 0, 0.62),
    vertices are offset by -parent_world_pivot AND obj.location stays (0, 0, 0) so the offset is NEVER doubled!
    """
    px0, py0, pz0 = parent_world_pivot
    zs = [lerp(z_min, z_max, i / (nz - 1)) for i in range(nz)]
    v_samples = [-0.03] + [j / (nv - 1) for j in range(nv)] + [1.03]

    grid = []
    for idx_z, z in enumerate(zs):
        end_tuck = 0.0
        if idx_z == 0 and tuck_rear_end:
            end_tuck = 0.0025
        elif idx_z == nz - 1 and tuck_front_end:
            end_tuck = 0.0025

        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            x, y, zp = eval_tucson_side_point(z, vc, side=side)
            if v < 0.0:
                x -= side * inward_flange
                y += 0.004
            elif v > 1.0:
                x -= side * (inward_flange * 1.15)
                y -= 0.004
            else:
                x -= side * end_tuck
            col.append((x - px0, y - py0, zp - pz0))
        grid.append(col)

    bm = make_grid_surface_bm(grid)
    obj = finalize_smooth_mesh(
        bm, name, material, parent=parent, subsurf_levels=subsurf_levels, flip_normals=False
    )
    # Guarantee outward X-facing normals on both left (+X) and right (-X) door panels
    if sum(p.normal.x * side for p in obj.data.polygons) < 0.0:
        obj.data.flip_normals()
        obj.data.update()
    obj.location = (0.0, 0.0, 0.0)
    return obj


# ==============================================================================
# 6. EXTERIOR BODY: SEAMLESS CORNERS, WIDE D-PILLAR SAIL, HOOD, ROOF & LIGHTS
# ==============================================================================
def build_exterior_body(chassis: bpy.types.Object, driver_door: bpy.types.Object, mats: dict) -> None:
    white = mats["Mat_BodyPearlWhite"]
    piano = mats["Mat_PianoBlack"]
    cladding = mats["Mat_CladdingBlack"]
    silver = mats["Mat_SatinSilver"]
    dark_chrome = mats["Mat_DarkChrome"]
    gunmetal = mats["Mat_BumperGunmetal"]

    # --------------------------------------------------------------------------
    # 6A. Continuous Seamless U-Wrapped Front Nose + Front Fenders (z = +0.604 .. +2.265)
    #     AND Continuous U-Wrapped Rear Quarters + Rear Tailgate (z = -2.215 .. -0.402)!
    #     Eliminates ALL front/rear corner gaps completely!
    # --------------------------------------------------------------------------
    # 1. SEAMLESS FRONT U-WRAP SHELL: Left Fender (+0.604..+2.05) -> Smooth Rounded Nose (+2.265) -> Right Fender (+2.05..+0.604)
    front_path: list[tuple[float, float]] = []  # list of (side_x_factor, z) or parametric u
    # Sample parameter s around the U-curve:
    # - Left flank: z from 0.604 to 2.02 (18 steps)
    # - Nose wraparound arc: angle theta from +pi/2 (left corner z=2.02) through 0 (center nose z=2.265) to -pi/2 (right corner z=2.02) (25 steps)
    # - Right flank: z from 2.02 down to 0.604 (18 steps)
    v_samples = [-0.03] + [j / 14.0 for j in range(15)] + [1.03]
    front_u_grid = []

    # Left front fender stations
    for i in range(16):
        z = lerp(0.604, 2.00, i / 15.0)
        tuck = 0.0025 if i == 0 else 0.0
        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            x, y, _ = eval_tucson_side_point(z, vc, side=1.0)
            if v < 0.0:
                x -= 0.024
            elif v > 1.0:
                x -= 0.026
            else:
                x -= tuck
            col.append((x, y, z))
        front_u_grid.append(col)

    # Smooth continuous rounded front nose arc (theta: +0.46*pi -> -0.46*pi)
    for i in range(1, 24):
        th = lerp(0.46 * math.pi, -0.46 * math.pi, i / 24.0)
        st = math.sin(th)
        ct = math.cos(th)
        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            v_sm = 0.5 - 0.5 * math.cos(vc * math.pi)
            # Blend smoothly between left/right flank endpoint at z=2.00 and front nose profile at x=0
            x_corner, y_corner, _ = eval_tucson_side_point(2.00, vc, side=1.0)
            y_center = lerp(0.335, 0.946, v_sm)
            y = lerp(y_center, y_corner, abs(st) ** 1.4)
            px = st * abs(x_corner)
            grille_recess = -0.028 * (1.0 - smoothstep(0.52, 0.82, abs(st))) * smoothstep(0.25, 0.48, v_sm)
            pz = lerp(2.00, 2.256 + 0.010 * math.sin(v_sm * math.pi) + grille_recess, ct ** 0.85)
            if v < 0.0:
                pz -= 0.024 * ct
                px -= math.copysign(0.024 * abs(st), px) if abs(st) > 0.05 else 0.0
            elif v > 1.0:
                pz -= 0.024 * ct
                px -= math.copysign(0.024 * abs(st), px) if abs(st) > 0.05 else 0.0
            col.append((px, y, pz))
        front_u_grid.append(col)

    # Right front fender stations (z from 2.00 back down to 0.604)
    for i in range(16):
        z = lerp(2.00, 0.604, i / 15.0)
        tuck = 0.0025 if i == 15 else 0.0
        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            x, y, _ = eval_tucson_side_point(z, vc, side=-1.0)
            if v < 0.0:
                x += 0.024
            elif v > 1.0:
                x += 0.026
            else:
                x += tuck
            col.append((x, y, z))
        front_u_grid.append(col)

    front_wrap_obj = finalize_smooth_mesh(
        make_grid_surface_bm(front_u_grid),
        "Body_FrontUnibodyWrap",
        white,
        parent=chassis,
        subsurf_levels=1,
        flip_normals=False,
    )

    # 2. SEAMLESS REAR U-WRAP SHELL: Left Rear Door & Quarter (-0.402..-2.00) -> Smooth Rounded Tailgate (-2.215) -> Right Rear Quarter (-2.00..-0.402)
    rear_u_grid = []
    for i in range(20):
        z = lerp(-0.402, -2.00, i / 19.0)
        tuck = 0.0025 if i == 0 else 0.0
        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            x, y, _ = eval_tucson_side_point(z, vc, side=1.0)
            if v < 0.0:
                x -= 0.024
            elif v > 1.0:
                x -= 0.026
            else:
                x -= tuck
            col.append((x, y, z))
        rear_u_grid.append(col)

    for i in range(1, 24):
        th = lerp(0.46 * math.pi, -0.46 * math.pi, i / 24.0)
        st = math.sin(th)
        ct = math.cos(th)
        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            v_sm = 0.5 - 0.5 * math.cos(vc * math.pi)
            x_corner, y_corner, _ = eval_tucson_side_point(-2.00, vc, side=1.0)
            y_center = lerp(0.355, 1.068, v_sm)
            y = lerp(y_center, y_corner, abs(st) ** 1.35)
            px = st * abs(x_corner)
            # Subtle smooth license-plate recess in center tailgate (0.62 < v_sm < 0.88, |x| < 0.34)
            plate_recess = 0.022 * (1.0 - smoothstep(0.24, 0.42, abs(px))) * math.exp(-((v_sm - 0.74) / 0.14) ** 2)
            pz = lerp(-2.00, -2.212 - 0.014 * math.sin(v_sm * math.pi) + plate_recess, ct ** 0.86)
            if v < 0.0 or v > 1.0:
                pz += 0.024 * ct
                px -= math.copysign(0.024 * abs(st), px) if abs(st) > 0.05 else 0.0
            col.append((px, y, pz))
        rear_u_grid.append(col)

    for i in range(20):
        z = lerp(-2.00, -0.402, i / 19.0)
        tuck = 0.0025 if i == 19 else 0.0
        col = []
        for v in v_samples:
            vc = clamp(v, 0.0, 1.0)
            x, y, _ = eval_tucson_side_point(z, vc, side=-1.0)
            if v < 0.0:
                x += 0.024
            elif v > 1.0:
                x += 0.026
            else:
                x += tuck
            col.append((x, y, z))
        rear_u_grid.append(col)

    rear_wrap_obj = finalize_smooth_mesh(
        make_grid_surface_bm(rear_u_grid),
        "Body_RearUnibodyWrap",
        white,
        parent=chassis,
        subsurf_levels=1,
        flip_normals=False,
    )

    # 3. Right Passenger Front Door (-X) on Chassis + Hinged Left Driver Front Door (+X) on TucsonDriverDoor!
    build_rolled_flank_panel("Body_RightFrontDoor", -0.396, 0.598, 16, 15, -1.0, white, chassis, subsurf_levels=1)
    build_rolled_flank_panel(
        "Door_DriverOuterSkin",
        -0.396,
        0.598,
        16,
        15,
        1.0,
        white,
        driver_door,
        parent_world_pivot=(0.84, 0.0, 0.62),
        subsurf_levels=1,
    )

    # --------------------------------------------------------------------------
    # 6B. Smooth Crowned Clamshell Hood (z = +0.86 .. +2.24)
    # --------------------------------------------------------------------------
    nz_hood, nx_hood = 20, 23
    hood_grid = []
    for i in range(nz_hood):
        tz = lerp(0.86, 2.18, i / (nz_hood - 1))
        sx_edge, sy_edge, _ = eval_tucson_side_point(min(tz, 2.02), 1.0, side=1.0)
        nose_t = smoothstep(1.70, 2.18, tz)
        row = []
        for j in range(nx_hood):
            u = (j / (nx_hood - 1)) * 2.0 - 1.0
            au = abs(u)
            w_h = lerp(sx_edge - 0.010, 0.734, nose_t)
            x = u * w_h
            dome = 0.044 * (math.cos(au * math.pi * 0.5) ** 1.4)
            power_bulge = 0.006 * math.exp(-((au - 0.52) / 0.18) ** 2) * math.sin(smoothstep(0.92, 2.08, tz) * math.pi)
            z_bow = 0.052 * (1.0 - au * au) * nose_t
            drop_nose = -0.026 * nose_t * (1.0 - 0.25 * au * au)
            y = sy_edge + dome + power_bulge + drop_nose - 0.002
            row.append((x, y, tz + z_bow))
        hood_grid.append(row)

    finalize_smooth_mesh(
        make_grid_surface_bm(hood_grid),
        "Body_ClamshellHood",
        white,
        parent=chassis,
        solidify_thickness=0.018,
        solidify_offset=-1.0,
        bevel_width=0.005,
        bevel_segments=2,
        subsurf_levels=1,
    )
    make_rounded_box_obj("Body_WindshieldCowl", 1.50, 0.036, 0.14, 0.0, 1.064, 0.89, cladding, chassis, radius=0.010)

    # --------------------------------------------------------------------------
    # 6C. Sweeping A-Pillar / Roof Arches + WIDE SCULPTED D-PILLAR SAIL PANELS (Photos 1 & 4!)
    # --------------------------------------------------------------------------
    def eval_greenhouse_arch(z: float, side: float) -> tuple[float, float, float]:
        ry = eval_piecewise_catmull(ROOF_PROFILE_KNOTS, z)
        rw = eval_piecewise_catmull(ROOF_HALF_WIDTH_KNOTS, z)
        return (side * rw, ry, z)

    for side, sname in ((1.0, "Left"), (-1.0, "Right")):
        # Continuous A-pillar -> Roof Cant Rail -> Rear D-pillar frame
        n_arch = 36
        arch_grid = []
        for i in range(n_arch):
            tz = lerp(-2.12, 0.87, i / (n_arch - 1))
            ax, ay, _ = eval_greenhouse_arch(tz, side)
            rail_h = 0.050 + 0.036 * smoothstep(-1.50, -2.05, tz)
            ring = []
            for k in range(8):
                ang = (k / 8) * math.tau
                ca, sa = math.cos(ang), math.sin(ang)
                ox = side * (ca * 0.028 - 0.012)
                oy = sa * (rail_h * 0.5)
                oz = ca * 0.014 * smoothstep(0.30, 0.86, tz)
                ring.append((ax + ox, ay + oy, tz + oz))
            arch_grid.append(ring)
        finalize_smooth_mesh(
            make_grid_surface_bm(arch_grid, closed_u=False, closed_v=True),
            f"Body_RoofArch_{sname}", white, parent=chassis, subsurf_levels=1
        )

        # WIDE SCULPTED PEARL-WHITE D-PILLAR SAIL PANEL (Bridges rear haunch beltline smoothly into roof & rear glass! Zero gap!)
        # Spans from forward-angled rear quarter window edge (z_front: -1.72 at bottom -> -1.42 at roof)
        # back to rear tailgate glass edge (z_back: -2.10 at bottom -> -1.74 at roof)!
        sail_grid = []
        for j in range(11):
            v = j / 10.0
            zf = lerp(-1.74, -1.42, v)
            zb = lerp(-2.08, -1.73, v)
            row = []
            for i in range(9):
                u = i / 8.0
                tz = lerp(zf, zb, u)
                bx, by_belt, _ = eval_tucson_side_point(clamp(tz, -2.06, -1.35), 0.98, side=side)
                rx, ry_roof, _ = eval_greenhouse_arch(tz, side)
                px = lerp(bx - side * 0.006, rx + side * 0.012, v ** 0.90) + side * 0.010 * math.sin(v * math.pi)
                py = lerp(by_belt - 0.012, ry_roof - 0.010, v)
                row.append((px, py, tz))
            sail_grid.append(row)
        finalize_smooth_mesh(
            make_grid_surface_bm(sail_grid),
            f"Body_DPillarSailPanel_{sname}",
            white,
            parent=chassis,
            solidify_thickness=0.022,
            solidify_offset=-1.0 if side > 0 else 1.0,
            bevel_width=0.005,
            subsurf_levels=1,
            flip_normals=(side > 0),
        )

        # Signature Satin-Silver Chrome Upper Window Molding widening into the Sculpted Silver D-Pillar Blade (Photos 1 & 4!)
        mold_grid = []
        for i in range(32):
            tz = lerp(-2.04, 0.78, i / 31.0)
            ax, ay, _ = eval_greenhouse_arch(tz, side)
            d_widen = 0.075 * smoothstep(-1.32, -1.86, tz) * (1.0 - 0.35 * smoothstep(-1.88, -2.04, tz))
            blade_h = 0.015 + d_widen
            ring = []
            for k in range(8):
                ang = (k / 8) * math.tau
                ca, sa = math.cos(ang), math.sin(ang)
                ring.append((ax + side * (0.022 + 0.006 * ca), ay - 0.022 - d_widen * 0.35 + sa * blade_h * 0.5, tz))
            mold_grid.append(ring)
        finalize_smooth_mesh(
            make_grid_surface_bm(mold_grid, closed_u=False, closed_v=True),
            f"Trim_ChromeWindowArch_{sname}", silver, parent=chassis, subsurf_levels=1
        )

        # Smooth Gloss-Black Roof Rails
        rail_grid = []
        for i in range(20):
            tz = lerp(-1.58, 0.24, i / 19.0)
            _, ry, _ = eval_greenhouse_arch(tz, side)
            end_taper = math.sin(clamp((tz - (-1.58)) / 1.82, 0.0, 1.0) * math.pi) ** 0.35
            rh = 0.022 * max(0.30, end_taper)
            rw = 0.020 * max(0.35, end_taper)
            rx_pos = side * 0.565
            ry_pos = ry + 0.025 + 0.008 * end_taper
            rail_grid.append([
                (rx_pos + math.cos(a) * rw, ry_pos + math.sin(a) * rh, tz)
                for a in [k * math.tau / 8 for k in range(8)]
            ])
        finalize_smooth_mesh(
            make_grid_surface_bm(rail_grid, closed_u=False, closed_v=True),
            f"Trim_RoofRail_{sname}", piano, parent=chassis
        )

    # --------------------------------------------------------------------------
    # 6D. Crowned Roof Canopy Ring WITH Open 4-Rounded-Corner Panoramic Sunroof
    # --------------------------------------------------------------------------
    def eval_roof_surface_y(x: float, z: float) -> float:
        base_y = eval_piecewise_catmull(ROOF_PROFILE_KNOTS, clamp(z, -1.75, 0.32))
        xn = clamp(abs(x) / 0.64, 0.0, 1.0)
        return base_y + 0.036 * (math.cos(xn * math.pi * 0.5) ** 1.5)

    def rounded_rect_loop(hw: float, z_min: float, z_max: float, r: float, n_pts: int = 48) -> list[tuple[float, float]]:
        cz = 0.5 * (z_min + z_max)
        hl = 0.5 * (z_max - z_min)
        rc = min(r, hw * 0.45, hl * 0.45)
        ix, iz = hw - rc, hl - rc
        pts = []
        for k in range(n_pts):
            ang = (k / n_pts) * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            pts.append((math.copysign(ix, ca) + rc * ca, cz + math.copysign(iz, sa) + rc * sa))
        return pts

    outer_loop = rounded_rect_loop(0.618, -1.73, 0.30, 0.09, 48)
    inner_loop = rounded_rect_loop(0.485, -1.16, 0.18, 0.135, 48)
    roof_ring_grid = []
    for k in range(48):
        ox, oz = outer_loop[k]
        ix, iz = inner_loop[k]
        roof_ring_grid.append([
            (lerp(ox, ix, t), eval_roof_surface_y(lerp(ox, ix, t), lerp(oz, iz, t)), lerp(oz, iz, t))
            for t in (0.0, 0.35, 0.72, 1.0)
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(roof_ring_grid, closed_u=True, closed_v=False),
        "Body_RoofCanopyFrame", white, parent=chassis, solidify_thickness=0.018, solidify_offset=-1.0, subsurf_levels=1
    )

    bezel_outer = rounded_rect_loop(0.495, -1.175, 0.195, 0.14, 48)
    bezel_inner = rounded_rect_loop(0.458, -1.135, 0.155, 0.115, 48)
    bezel_grid = [
        [
            (bezel_outer[k][0], eval_roof_surface_y(*bezel_outer[k]) + 0.002, bezel_outer[k][1]),
            (bezel_inner[k][0], eval_roof_surface_y(*bezel_inner[k]) - 0.002, bezel_inner[k][1]),
        ]
        for k in range(48)
    ]
    finalize_smooth_mesh(
        make_grid_surface_bm(bezel_grid, closed_u=True, closed_v=False),
        "Trim_SunroofBezel", piano, parent=chassis, solidify_thickness=0.020, solidify_offset=-1.0
    )

    mull_grid = [
        [
            (px, eval_roof_surface_y(px, -0.50) - 0.002, -0.50),
            (px, eval_roof_surface_y(px, -0.44) - 0.002, -0.44),
        ]
        for px in [lerp(-0.47, 0.47, i / 12.0) for i in range(13)]
    ]
    finalize_smooth_mesh(make_grid_surface_bm(mull_grid), "Trim_SunroofCrossbar", piano, parent=chassis, solidify_thickness=0.014)

    # Smooth Curved Panoramic Sunroof Glass
    sg_grid = []
    for i in range(16):
        u = (i / 15.0) * 2.0 - 1.0
        row = []
        for j in range(20):
            v = (j / 19.0) * 2.0 - 1.0
            hw, hl, cr = 0.464, 0.650, 0.118
            px, pz_loc = u * hw, v * hl
            ax, az = abs(px), abs(pz_loc)
            ix, iz = hw - cr, hl - cr
            if ax > ix and az > iz:
                dx, dz = ax - ix, az - iz
                d = math.hypot(dx, dz)
                if d > 1e-6:
                    m = max(dx, dz)
                    px = math.copysign(ix + dx * m / d, px)
                    pz_loc = math.copysign(iz + dz * m / d, pz_loc)
            pz = -0.49 + pz_loc
            row.append((px, eval_roof_surface_y(px, pz) - 0.001, pz))
        sg_grid.append(row)
    finalize_smooth_mesh(make_grid_surface_bm(sg_grid), "Glass_PanoramicSunroof", mats["Mat_SunroofGlass"], parent=chassis)

    # Shark-Fin Antenna + Integrated Rear Roof Spoiler + High-Mount Stop LED
    shark_bm = bmesh.new()
    bmesh.ops.create_cube(shark_bm, size=1.0)
    for v in shark_bm.verts:
        top = 1.0 if v.co.z > 0 else 0.0
        front = 1.0 if v.co.y < 0 else 0.0
        px = v.co.x * (0.012 if top else 0.054)
        py = (0.072 if top else 0.0) * (0.35 if (top and front) else 1.0)
        pz = (-v.co.y) * (0.075 if top else 0.175) - (0.045 if top else 0.0)
        v.co = Vector(b_pt(px, py, pz))
    shark_obj = finalize_smooth_mesh(shark_bm, "Body_SharkFinAntenna", piano, parent=chassis, subsurf_levels=2)
    shark_obj.location = b_pt(0.0, eval_roof_surface_y(0.0, -1.42) - 0.005, -1.42)

    sp_grid = []
    for i in range(19):
        u = (i / 18.0) * 2.0 - 1.0
        px = u * 0.61
        crown = 0.032 * (1.0 - u * u)
        sweep_z = -0.045 * (u * u)
        sp_grid.append([
            (px, 1.528 + crown, -1.68 + sweep_z),
            (px, 1.552 + crown, -1.80 + sweep_z),
            (px, 1.542 + crown, -1.94 + sweep_z),
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(sp_grid), "Body_RearRoofSpoiler", white, parent=chassis,
        solidify_thickness=0.026, solidify_offset=-1.0, bevel_width=0.006, subsurf_levels=1
    )
    make_rounded_box_obj("Lamp_HighMountStopLED", 0.42, 0.015, 0.020, 0.0, 1.533, -1.935, mats["Mat_Taillight"], chassis, radius=0.005)

    # --------------------------------------------------------------------------
    # 6E. EXACT TRAPEZOIDAL FLUSH AUTOMOTIVE WINDOWS (100% Inside A & D Pillars!)
    # --------------------------------------------------------------------------
    ws_grid = []
    for i in range(17):
        u = (i / 16.0) * 2.0 - 1.0
        col = []
        for j in range(10):
            v = j / 9.0
            px = u * lerp(0.742, 0.616, v)
            bow_z = lerp(0.066, 0.044, v) * (1.0 - u * u)
            crown_y = lerp(0.015, 0.033, v) * (1.0 - u * u)
            col.append((px, lerp(1.068, 1.584, v) + crown_y, lerp(0.858, 0.302, v) + bow_z))
        ws_grid.append(col)
    finalize_smooth_mesh(make_grid_surface_bm(ws_grid), "Glass_Windshield", mats["Mat_WindshieldGlass"], parent=chassis)

    for wx, wz_off, wlen in ((0.06, 0.90, 0.52), (-0.46, 0.88, 0.46)):
        make_rounded_box_obj(
            f"Trim_WiperBlade_{wx:.2f}", wlen, 0.014, 0.018, wx + wlen * 0.42, 1.090, wz_off,
            piano, chassis, ry=-0.08, rz=0.05, radius=0.004
        )

    rg_grid = []
    for i in range(17):
        u = (i / 16.0) * 2.0 - 1.0
        col = []
        for j in range(10):
            v = j / 9.0
            px = u * lerp(0.658, 0.584, v)
            bow_z = -lerp(0.056, 0.038, v) * (1.0 - u * u)
            crown_y = lerp(0.012, 0.028, v) * (1.0 - u * u)
            col.append((px, lerp(1.072, 1.520, v) + crown_y, lerp(-2.115, -1.735, v) + bow_z))
        rg_grid.append(col)
    finalize_smooth_mesh(make_grid_surface_bm(rg_grid), "Glass_RearTailgate", mats["Mat_RearGlass"], parent=chassis)
    make_rounded_box_obj("Trim_RearWiper", 0.32, 0.014, 0.018, 0.14, 1.112, -2.142, piano, chassis, rx=0.45, radius=0.004)

    def eval_window_pane_pt(z: float, v: float, side: float) -> tuple[float, float, float]:
        sx, sy_belt, _ = eval_tucson_side_point(clamp(z, -2.05, 0.88), 1.0, side=side)
        rx, ry_roof, _ = eval_greenhouse_arch(clamp(z, -2.05, 0.88), side)
        t = clamp(v, 0.0, 1.0)
        x = lerp(sx - side * 0.018, rx - side * 0.012, t ** 0.92) + side * 0.010 * math.sin(t * math.pi)
        y = lerp(sy_belt - 0.006, ry_roof - 0.024, t)
        return (x, y, z)

    def build_trapezoidal_side_glass(
        gname: str,
        z_rear_bot: float,
        z_rear_top: float,
        z_front_bot: float,
        z_front_top: float,
        side: float,
        target_parent: bpy.types.Object,
        parent_world_pivot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        mat_glass=None,
    ):
        """Builds a trapezoidal side window following the exact A-pillar or D-pillar slope so ZERO glass protrudes!"""
        px0, py0, pz0 = parent_world_pivot
        g_grid = []
        for j in range(9):
            tv = j / 8.0
            zr = lerp(z_rear_bot, z_rear_top, tv)
            zf = lerp(z_front_bot, z_front_top, tv)
            row = []
            for i in range(13):
                tu = i / 12.0
                tz = lerp(zr, zf, tu)
                gx, gy, gz = eval_window_pane_pt(tz, tv, side)
                row.append((gx - px0, gy - py0, gz - pz0))
            g_grid.append(row)
        obj_g = finalize_smooth_mesh(
            make_grid_surface_bm(g_grid), gname, mat_glass or mats["Mat_SideGlass"],
            parent=target_parent, flip_normals=(side > 0)
        )
        obj_g.location = (0.0, 0.0, 0.0)
        return obj_g

    # Front Door Windows: bottom z=[-0.38..+0.80], top z=[-0.38..+0.28] (hugs sloped A-pillar!)
    build_trapezoidal_side_glass("Glass_FrontRight", -0.38, -0.38, 0.80, 0.28, -1.0, chassis)
    build_trapezoidal_side_glass(
        "Door_DriverGlass", -0.38, -0.38, 0.80, 0.28, 1.0, driver_door, parent_world_pivot=(0.84, 0.0, 0.62)
    )

    # Rear Door + Quarter Windows: bottom z=[-1.74..-0.42], top z=[-1.43..-0.42] (hugs sloped D-pillar sail!)
    build_trapezoidal_side_glass("Glass_RearRight", -1.74, -1.43, -0.42, -0.42, -1.0, chassis, mat_glass=mats["Mat_RearGlass"])
    build_trapezoidal_side_glass("Glass_RearLeft", -1.74, -1.43, -0.42, -0.42, 1.0, chassis, mat_glass=mats["Mat_RearGlass"])

    # Slim Gloss-Black Upper Window Seal Arch on hinged Driver Door (follows A-pillar -> roof rail -> B-pillar!)
    door_arch_pts = []
    for k in range(8):
        tv = k / 7.0
        door_arch_pts.append(eval_window_pane_pt(lerp(0.80, 0.28, tv), tv, 1.0))
    for k in range(1, 9):
        tz = lerp(0.28, -0.39, k / 8.0)
        door_arch_pts.append(eval_window_pane_pt(tz, 1.0, 1.0))
    df_grid = [
        [
            (px - 0.84 + math.cos(a) * 0.012, py + math.sin(a) * 0.014, pz - 0.62)
            for a in [m * math.tau / 8 for m in range(8)]
        ]
        for (px, py, pz) in door_arch_pts
    ]
    df_obj = finalize_smooth_mesh(make_grid_surface_bm(df_grid, closed_v=True), "Door_DriverWindowFrame", piano, parent=driver_door)
    df_obj.location = (0.0, 0.0, 0.0)

    # Flush Gloss-Black Vertical B-Pillars (z ≈ -0.40) & C-Pillars (z ≈ -1.18)
    for side, sname in ((1.0, "Left"), (-1.0, "Right")):
        for p_name, z0, z1 in (("BPillar", -0.44, -0.36), ("CPillar", -1.22, -1.15)):
            p_grid = [
                [
                    (eval_window_pane_pt(tz, j / 6.0, side)[0] + side * 0.005,
                     eval_window_pane_pt(tz, j / 6.0, side)[1],
                     tz)
                    for j in range(7)
                ]
                for tz in (z0, 0.5 * (z0 + z1), z1)
            ]
            finalize_smooth_mesh(
                make_grid_surface_bm(p_grid), f"Trim_{p_name}_{sname}", piano, parent=chassis,
                solidify_thickness=0.014, solidify_offset=-1.0, flip_normals=(side < 0)
            )

    # --------------------------------------------------------------------------
    # 6F. Aerodynamic Two-Tone Wing Mirrors & Smooth Ergonomic Door Handles
    # --------------------------------------------------------------------------
    def build_wing_mirror(mname: str, side: float, target_parent: bpy.types.Object,
                          local_pos: tuple[float, float, float]):
        m_grp = make_empty(mname, *local_pos, parent=target_parent)
        make_rounded_box_obj(
            f"{mname}_Stalk", 0.11, 0.034, 0.056, -side * 0.055, -0.036, 0.01,
            piano, m_grp, rz=-side * 0.30, radius=0.012
        )
        cap_bm = bmesh.new()
        bmesh.ops.create_cube(cap_bm, size=1.0)
        for v in cap_bm.verts:
            outer = 1.0 if (v.co.x * side) > 0 else 0.0
            front = 1.0 if v.co.y < 0 else 0.0
            top = 1.0 if v.co.z > 0 else 0.0
            px = v.co.x * 0.172 + side * (0.012 if top else 0.0)
            py = (0.052 if top else -0.008) * (0.82 if outer else 1.0)
            pz = (-v.co.y) * (0.112 if front else 0.084) - (0.018 if outer and front else 0.0)
            v.co = Vector(b_pt(px, py, pz))
        finalize_smooth_mesh(cap_bm, f"{mname}_WhiteCap", white, parent=m_grp, subsurf_levels=2)
        make_rounded_box_obj(f"{mname}_LowerCup", 0.160, 0.042, 0.100, 0.0, -0.020, -0.004, piano, m_grp, radius=0.015, subsurf=1)
        make_rounded_box_obj(f"{mname}_Glass", 0.142, 0.082, 0.012, 0.0, 0.012, -0.048, silver, m_grp, ry=side * 0.10, radius=0.004)
        make_rounded_box_obj(f"{mname}_TurnLED", 0.130, 0.011, 0.018, side * 0.012, 0.006, 0.052, mats["Mat_DRL"], m_grp, ry=side * 0.18, radius=0.004)

    build_wing_mirror("Mirror_Right", -1.0, chassis, (-0.945, 1.115, 0.54))
    build_wing_mirror("Door_DriverMirror", 1.0, driver_door, (0.945 - 0.84, 1.115, 0.54 - 0.62))

    def build_door_handle(hname: str, side: float, z_world: float,
                          target_parent: bpy.types.Object, parent_world_pivot=(0.0, 0.0, 0.0)):
        hx, hy, _ = eval_tucson_side_point(z_world, 0.78, side=side)
        px0, py0, pz0 = parent_world_pivot
        make_rounded_box_obj(
            hname, 0.032, 0.034, 0.182, hx + side * 0.014 - px0, hy - py0, z_world - pz0,
            white, target_parent, radius=0.013, subsurf=1
        )
        make_rounded_box_obj(
            f"{hname}_Chrome", 0.010, 0.009, 0.142, hx + side * 0.028 - px0, hy + 0.005 - py0, z_world - pz0,
            silver, target_parent, radius=0.003
        )

    build_door_handle("Handle_FrontRight", -1.0, -0.14, chassis)
    build_door_handle("Handle_RearRight", -1.0, -0.96, chassis)
    build_door_handle("Handle_RearLeft", 1.0, -0.96, chassis)
    build_door_handle("Door_DriverHandle", 1.0, -0.14, driver_door, parent_world_pivot=(0.84, 0.0, 0.62))

    # --------------------------------------------------------------------------
    # 6G. Smooth Rounded Matte-Black Wheel-Arch Cladding & Rocker Skirts
    # --------------------------------------------------------------------------
    for side, sname in ((1.0, "Left"), (-1.0, "Right")):
        for axle_name, cz in (("Front", 1.36), ("Rear", -1.36)):
            arch_grid = []
            for i in range(22):
                ang = lerp(-0.08, math.pi + 0.08, i / 21.0)
                ca, sa = math.cos(ang), math.sin(ang)
                flat_top = 1.0 - 0.065 * (sa ** 4)
                r_in, r_out = 0.415 * flat_top, 0.490 * flat_top
                zi, yi = cz + ca * r_in, max(0.27, 0.36 + sa * r_in)
                zo, yo = cz + ca * r_out, max(0.27, 0.36 + sa * r_out)
                xi_surf, _, _ = eval_tucson_side_point(clamp(zi, -2.05, 2.05), clamp((yi - 0.30) / 0.78, 0.0, 0.72), side=side)
                xo, xi = xi_surf + side * 0.020, xi_surf - side * 0.055
                arch_grid.append([
                    (xi, yi, zi),
                    (xo, yi, zi),
                    (xo + side * 0.004, lerp(yi, yo, 0.5), lerp(zi, zo, 0.5)),
                    (xo - side * 0.008, yo, zo),
                ])
            finalize_smooth_mesh(
                make_grid_surface_bm(arch_grid), f"Cladding_WheelArch_{sname}_{axle_name}", cladding,
                parent=chassis, solidify_thickness=0.016, bevel_width=0.005, subsurf_levels=1, flip_normals=(side > 0)
            )

            liner_grid = [
                [
                    (side * 0.56, 0.36 + math.sin(a) * 0.422, cz + math.cos(a) * 0.422),
                    (side * 0.86, 0.36 + math.sin(a) * 0.422, cz + math.cos(a) * 0.422),
                ]
                for a in [lerp(0.0, math.pi, i / 17.0) for i in range(18)]
            ]
            finalize_smooth_mesh(
                make_grid_surface_bm(liner_grid), f"Body_WheelWellLiner_{sname}_{axle_name}",
                mats["Mat_CabinCarpet"], parent=chassis, solidify_thickness=0.016
            )

        rock_grid = []
        for i in range(16):
            tz = lerp(-0.92, 0.92, i / 15.0)
            x0, _, _ = eval_tucson_side_point(tz, 0.04, side=side)
            kick = 0.032 * smoothstep(0.1, -0.88, tz)
            rock_grid.append([
                (x0 - side * 0.065, 0.255, tz),
                (x0 + side * 0.014, 0.280, tz),
                (x0 + side * 0.018, 0.365 + kick, tz),
                (x0 - side * 0.005, 0.390 + kick, tz),
            ])
        finalize_smooth_mesh(
            make_grid_surface_bm(rock_grid), f"Cladding_Rocker_{sname}", cladding,
            parent=chassis, solidify_thickness=0.016, bevel_width=0.005, subsurf_levels=1, flip_normals=(side < 0)
        )

    make_rounded_box_obj("Body_UnderbodyFloorPan", 1.54, 0.06, 3.86, 0.0, 0.285, 0.0, mats["Mat_CabinCarpet"], chassis, radius=0.018)

    # --------------------------------------------------------------------------
    # 6H. FLUSH-INTEGRATED 2024/2025 FACELIFT FRONT GRILLE, 8 CONTOUR-HUGGING PARAMETRIC
    #     JEWEL DRLs HUGGING THE BLACK GRILLE BORDER, CHEEK BI-LED PODS & GARNISH (Photos 2, 5, 6!)
    # --------------------------------------------------------------------------
    # Build exact Subsurf-evaluated BVHTrees on Body_FrontUnibodyWrap & Body_RearUnibodyWrap so
    # EVERY front grille/DRL/bumper element and EVERY rear lightbar + 3-fang taillight cluster
    # sits 100% flush & proud on the true curved 3D body shell (zero burial, zero floating)!
    bpy.context.view_layer.update()
    depsgraph_shell = bpy.context.evaluated_depsgraph_get()
    front_shell_bvh = BVHTree.FromObject(front_wrap_obj, depsgraph_shell)
    rear_shell_bvh = BVHTree.FromObject(rear_wrap_obj, depsgraph_shell)

    def eval_front_shell_z(tx: float, ty: float, proud: float = 0.0) -> float:
        ty_q = clamp(ty, 0.340, 0.942)
        loc, _, _, _ = front_shell_bvh.ray_cast(Vector((tx, -3.20, ty_q)), Vector((0.0, 1.0, 0.0)))
        if loc is not None and loc.y < -1.55:
            return float(-loc.y) + proud
        loc_n, _, _, _ = front_shell_bvh.find_nearest(Vector((tx, -2.10, ty_q)))
        if loc_n is not None:
            return float(-loc_n.y) + proud
        return front_nose_z(tx, ty_q) + proud

    def eval_rear_shell_z(tx: float, ty: float, proud: float = 0.0) -> float:
        ty_q = clamp(ty, 0.360, 1.064)
        loc, _, _, _ = rear_shell_bvh.ray_cast(Vector((tx, 3.20, ty_q)), Vector((0.0, -1.0, 0.0)))
        if loc is not None and loc.y > 1.55:
            return float(-loc.y) - proud
        loc_n, _, _, _ = rear_shell_bvh.find_nearest(Vector((tx, 2.08, ty_q)))
        if loc_n is not None:
            return float(-loc_n.y) - proud
        return rear_tail_z(tx, ty_q) - proud

    # Exact 2025 Facelift Black Parametric Grille Wing Border (`eval_grille_outer_x(ty)`):
    # - Lower/mid grille (`y = 0.670..0.886`) widens along a crisp diagonal cheek border (`0.478 -> 0.586`)
    #   cleanly inside the cheek Bi-LED headlamp pods!
    # - Upper brow wing (`y = 0.886..0.936`) sweeps smoothly out to `|x| = 0.722` strictly inside the white
    #   fender & under the clamshell hood shutline (`|x_hood| = 0.720..0.758`), framing the top-outer brow DRL!
    def eval_grille_outer_x(ty: float) -> float:
        if ty < 0.886:
            return lerp(0.478, 0.586, clamp((ty - 0.670) / (0.886 - 0.670), 0.0, 1.0))
        return lerp(0.586, 0.722, smoothstep(0.886, 0.922, ty))

    gr_y_rows = (0.670, 0.738, 0.808, 0.876, 0.906, 0.936)
    gr_grid = []
    for i in range(37):
        u = (i / 36.0) * 2.0 - 1.0
        col = []
        for ty in gr_y_rows:
            w_tier = eval_grille_outer_x(ty)
            px = u * w_tier
            wing_sweep_y = 0.012 * smoothstep(0.56, 0.722, abs(px)) * smoothstep(0.88, 0.93, ty)
            py = ty + wing_sweep_y
            pz = eval_front_shell_z(px, py, proud=0.008)
            col.append((px, py, pz))
        gr_grid.append(col)
    finalize_smooth_mesh(
        make_grid_surface_bm(gr_grid), "Front_GrilleBacking", piano, parent=chassis,
        solidify_thickness=0.024, solidify_offset=-1.0, bevel_width=0.005, subsurf_levels=1,
        outward_dir_three=(0.0, 0.0, 1.0),
    )

    # Crisp Gloss-Black Outer Perimeter Rim Bezel hugging the exact black grille border (Photo 2 & 6!)
    for side, sname in ((1.0, "L"), (-1.0, "R")):
        rim_pts = [
            (0.0, 0.670),
            (side * eval_grille_outer_x(0.670), 0.670),
            (side * eval_grille_outer_x(0.742), 0.742),
            (side * eval_grille_outer_x(0.814), 0.814),
            (side * eval_grille_outer_x(0.886), 0.886),
            (side * 0.722, 0.916 + 0.012),
            (side * 0.718, 0.936 + 0.012),
            (side * 0.560, 0.936),
            (0.0, 0.935),
        ]
        rim_grid = []
        for rx_p, ry_p in rim_pts:
            rz_p = eval_front_shell_z(rx_p, ry_p, proud=0.012)
            rim_grid.append([
                (rx_p + math.cos(a) * 0.008, ry_p + math.sin(a) * 0.008, rz_p + math.sin(a) * 0.005)
                for a in [k * math.tau / 8 for k in range(8)]
            ])
        finalize_smooth_mesh(
            make_grid_surface_bm(rim_grid, closed_u=False, closed_v=True),
            f"Front_GrillePerimeterTrim_{sname}", piano, parent=chassis
        )

    # Flush Smoked Dark-Chrome Horizontal Grille Bars (strictly inside center grille columns!)
    for row_idx, gy in enumerate((0.892, 0.824, 0.758, 0.698)):
        bar_cols = (-0.268, -0.155, 0.155, 0.268) if row_idx < 2 else (-0.268, -0.136, 0.0, 0.136, 0.268)
        for gx in bar_cols:
            if row_idx < 2 and abs(gx) < 0.12:
                continue
            gz = eval_front_shell_z(gx, gy, proud=0.014)
            make_rounded_box_obj(
                f"Front_GrilleBar_{row_idx}_{gx:.2f}", 0.098, 0.028, 0.014,
                gx, gy, gz, dark_chrome, chassis, ry=-gx * 0.38, radius=0.006
            )

    # Central 3D Smoked Dark-Satin Slanted Hyundai Oval 'H' Emblem
    emb_z = eval_front_shell_z(0.0, 0.846, proud=0.020)
    make_torus_obj("Front_HyundaiOval", 0.074, 0.0105, 28, 10, 0.0, 0.846, emb_z, dark_chrome, chassis, plane="XY", scale_xyz=(1.42, 0.78, 0.50))
    for hx_off in (-0.032, 0.032):
        make_rounded_box_obj(f"Front_HyundaiHLeg_{hx_off:.2f}", 0.016, 0.084, 0.013, hx_off, 0.846, emb_z, dark_chrome, chassis, rz=-0.30, radius=0.004)
    make_rounded_box_obj("Front_HyundaiHBar", 0.072, 0.015, 0.013, 0.0, 0.846, emb_z + 0.001, dark_chrome, chassis, rz=0.22, radius=0.004)

    # 8 CURVED CONTOUR-HUGGING Parametric Hidden Jewel DRL Blades (4 per side):
    # Every glowing bar's outer slanted edge is derived directly from `eval_grille_outer_x(py) - 0.015`
    # AND raycast onto `front_shell_bvh` so it curves smoothly around the 3D nose & hugs the black grille border!
    drl_row_specs = [
        # 0: Top-Outer Swept Brow Wing DRL (hugs upper-outer black brow border flush under hood shutline!)
        ("wing", 0.580, 0.696, 0.902, 0.918, 0.0130),
        # 1: Upper-Inner Grille DRL (outer slanted edge locked 15mm inside `eval_grille_outer_x(py)`!)
        ("grille", 0.368, 0.015, 0.890, 0.896, 0.0165),
        # 2: Mid Grille DRL (outer slanted edge steps inward 1:1 along diagonal black grille border!)
        ("grille", 0.364, 0.015, 0.824, 0.830, 0.0165),
        # 3: Lower Grille DRL (outer slanted edge steps further inward 1:1 along diagonal black grille border!)
        ("grille", 0.360, 0.015, 0.758, 0.762, 0.0160),
    ]
    for side, sname in ((1.0, "L"), (-1.0, "R")):
        for idx, (mode, x_in_base, x_out_param, yin, yout, half_h) in enumerate(drl_row_specs):
            bezel_grid = []
            lens_grid = []
            n_u = 13
            for ui in range(n_u):
                tu = ui / (n_u - 1)
                ym = lerp(yin, yout, tu)
                tip_taper = 1.0 - 0.42 * smoothstep(0.68, 1.0, tu) if mode == "wing" else 1.0
                hh = half_h * tip_taper
                col_bz = []
                col_ln = []
                for sv in (-1.0, 0.0, 1.0):
                    py = ym + sv * hh
                    if mode == "wing":
                        x_in_row = x_in_base + 0.008 * sv
                        x_out_row = x_out_param + 0.006 * sv
                    else:
                        x_in_row = x_in_base + 0.005 * sv
                        x_out_row = eval_grille_outer_x(clamp(py, 0.675, 0.885)) - x_out_param
                    px = side * lerp(x_in_row, x_out_row, tu)
                    crown_out = 0.0040 * (1.0 - sv * sv) * math.sin(clamp(tu * math.pi, 0.08, 3.06))
                    pz_bz = eval_front_shell_z(px, py, proud=0.0115 + crown_out * 0.5)
                    pz_ln = eval_front_shell_z(px, py, proud=0.0165 + crown_out)
                    col_bz.append((px, py + sv * 0.0035, pz_bz))
                    col_ln.append((px, py, pz_ln))
                bezel_grid.append(col_bz)
                lens_grid.append(col_ln)
            finalize_smooth_mesh(
                make_grid_surface_bm(bezel_grid), f"Front_DRLBezel_{sname}_{idx}", dark_chrome,
                parent=chassis, solidify_thickness=0.011, solidify_offset=-1.0, bevel_width=0.003,
                subsurf_levels=1, outward_dir_three=(side * 0.35, 0.0, 1.0),
            )
            finalize_smooth_mesh(
                make_grid_surface_bm(lens_grid), f"Front_DRLLens_{sname}_{idx}", mats["Mat_DRL"],
                parent=chassis, solidify_thickness=0.008, solidify_offset=-1.0, bevel_width=0.003,
                subsurf_levels=1, outward_dir_three=(side * 0.35, 0.0, 1.0),
            )

        # FLUSH-PROUD Cheek Headlamp Pod + Dual Stacked Bi-LED Projectors (Framed cleanly outside diagonal grille border!)
        hx = side * 0.665
        hy = 0.595
        hz = eval_front_shell_z(hx, hy, proud=0.010)
        hyaw = -side * 0.44
        pod_grp = make_empty(f"Front_HeadlampPod_{sname}", hx, hy, hz, ry=hyaw, parent=chassis)
        make_rounded_box_obj(f"Front_HeadlampHousing_{sname}", 0.175, 0.205, 0.054, 0.0, 0.0, -0.006, piano, pod_grp, radius=0.022, subsurf=1)
        for p_idx, py_off in enumerate((0.046, -0.042)):
            make_rounded_box_obj(f"Front_ProjectorCup_{sname}_{p_idx}", 0.120, 0.060, 0.022, 0.0, py_off, 0.016, silver, pod_grp, radius=0.012)
            make_cylinder_obj(
                f"Front_ProjectorLens_{sname}_{p_idx}", 0.023, 0.025, 0.018, 20,
                0.0, py_off, 0.024, mats["Mat_Headlight"], pod_grp, axis="Z", bevel_r=0.004
            )
        make_rounded_box_obj(
            f"Front_HeadlampCoverGlass_{sname}", 0.170, 0.195, 0.010,
            0.0, 0.0, 0.032, mats["Mat_HeadlampLens"], pod_grp, radius=0.020
        )

    # Smooth Contour-Hugging Satin-Gunmetal Boomerang Bumper Garnish (Photo 2 & 5)
    wing_grid = []
    for i in range(29):
        u = (i / 28.0) * 2.0 - 1.0
        px = u * 0.76
        au = abs(u)
        y_mid = 0.618 - 0.145 * (au ** 1.65)
        h_band = 0.048 + 0.052 * smoothstep(0.35, 0.85, au)
        wing_grid.append([
            (px, y_mid - h_band * 0.5, eval_front_shell_z(px, y_mid - h_band * 0.5, proud=0.014)),
            (px, y_mid, eval_front_shell_z(px, y_mid, proud=0.026)),
            (px, y_mid + h_band * 0.5, eval_front_shell_z(px, y_mid + h_band * 0.5, proud=0.016)),
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(wing_grid), "Front_GunmetalBoomerangGarnish", gunmetal, parent=chassis,
        solidify_thickness=0.022, solidify_offset=-1.0, bevel_width=0.007, subsurf_levels=1,
        outward_dir_three=(0.0, 0.0, 1.0),
    )

    # Lower Gloss-Black Air Intake + Slats + Satin-Silver Lower Skid Plate + Front Plate
    intake_grid = [
        [
            (u * 0.68, 0.345, eval_front_shell_z(u * 0.68, 0.345, proud=0.008)),
            (u * 0.68, 0.450, eval_front_shell_z(u * 0.68, 0.450, proud=0.013)),
            (u * 0.68, 0.558, eval_front_shell_z(u * 0.68, 0.558, proud=0.014)),
        ]
        for u in [(i / 22.0) * 2.0 - 1.0 for i in range(23)]
    ]
    finalize_smooth_mesh(
        make_grid_surface_bm(intake_grid), "Front_LowerAirIntake", piano, parent=chassis,
        solidify_thickness=0.026, solidify_offset=-1.0, bevel_width=0.007, subsurf_levels=1,
        outward_dir_three=(0.0, 0.0, 1.0),
    )

    for sy in (0.398, 0.448):
        slat_grid = [
            [
                (u * 0.54, sy - 0.007, eval_front_shell_z(u * 0.54, sy - 0.007, proud=0.018)),
                (u * 0.54, sy + 0.007, eval_front_shell_z(u * 0.54, sy + 0.007, proud=0.021)),
            ]
            for u in [(i / 16.0) * 2.0 - 1.0 for i in range(17)]
        ]
        finalize_smooth_mesh(
            make_grid_surface_bm(slat_grid), f"Front_LowerSlat_{sy:.3f}", dark_chrome, parent=chassis,
            solidify_thickness=0.012, solidify_offset=-1.0, outward_dir_three=(0.0, 0.0, 1.0)
        )

    skid_grid = []
    for i in range(25):
        u = (i / 24.0) * 2.0 - 1.0
        px = u * 0.74
        wing_up = 0.038 * smoothstep(0.58, 0.95, abs(u))
        skid_grid.append([
            (px, 0.305, eval_front_shell_z(px, 0.340, proud=0.002)),
            (px, 0.335 + wing_up * 0.5, eval_front_shell_z(px, 0.345 + wing_up * 0.5, proud=0.018)),
            (px, 0.366 + wing_up, eval_front_shell_z(px, 0.366 + wing_up, proud=0.012)),
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(skid_grid), "Front_SilverSkidPlate", silver, parent=chassis,
        solidify_thickness=0.022, solidify_offset=-1.0, bevel_width=0.007, subsurf_levels=1,
        outward_dir_three=(0.0, 0.0, 1.0),
    )

    make_rounded_box_obj("Front_LicensePlateFrame", 0.45, 0.130, 0.020, 0.0, 0.535, eval_front_shell_z(0.0, 0.535, proud=0.024), piano, chassis, radius=0.008)
    make_rounded_box_obj("Front_LicensePlate", 0.42, 0.110, 0.010, 0.0, 0.535, eval_front_shell_z(0.0, 0.535, proud=0.032), mats["Mat_LicensePlate"], chassis, radius=0.005)

    # --------------------------------------------------------------------------
    # 6I. FLUSH CONTOUR-HUGGING REAR FULL-WIDTH LED BAR, TWIN ROUNDED LED FANGS,
    #     SLEEK HYUNDAI 'H' GLASS EMBLEM & SATIN-SILVER REAR DIFFUSER (Photo 4!)
    # --------------------------------------------------------------------------
    # Sleek Proportionate Silver Hyundai Oval 'H' Emblem at lower edge of rear glass (Photo 4)
    remb_z = -2.118
    make_torus_obj(
        "Rear_HyundaiOval", 0.048, 0.0075, 24, 8,
        0.0, 1.112, remb_z, silver, chassis, plane="XY", rx=0.40, scale_xyz=(1.42, 0.76, 0.50)
    )
    for hx_off in (-0.020, 0.020):
        make_rounded_box_obj(
            f"Rear_HyundaiHLeg_{hx_off:.2f}", 0.011, 0.056, 0.010,
            hx_off, 1.112, remb_z, silver, chassis, rx=0.40, rz=0.28, radius=0.003
        )
    make_rounded_box_obj(
        "Rear_HyundaiHBar", 0.050, 0.011, 0.010,
        0.0, 1.112, remb_z - 0.001, silver, chassis, rx=0.40, rz=-0.20, radius=0.003
    )

    # Seamless Curved Full-Width Ruby-Red LED Light Bar + Wraparound Corner Wings (Hugs RearUnibodyWrap!)
    lb_housing_grid = []
    lb_lens_grid = []
    # Wrap smoothly from left haunch (x=+0.82, z=-1.98) across tailgate (-2.225) to right haunch (x=-0.82, z=-1.98)
    for i in range(33):
        th = lerp(0.46 * math.pi, -0.46 * math.pi, i / 32.0)
        st, ct = math.sin(th), math.cos(th)
        px = st * 0.842
        pz = lerp(-1.98, -2.224, ct ** 0.86)
        nx_out = st * 0.010
        nz_out = -ct * 0.010
        lb_housing_grid.append([
            (px + nx_out * 0.4, 1.022, pz + nz_out * 0.4),
            (px + nx_out * 1.1, 1.046, pz + nz_out * 1.1),
            (px + nx_out * 0.4, 1.070, pz + nz_out * 0.4),
        ])
        lb_lens_grid.append([
            (px + nx_out * 0.9, 1.032, pz + nz_out * 0.9),
            (px + nx_out * 1.5, 1.046, pz + nz_out * 1.5),
            (px + nx_out * 0.9, 1.060, pz + nz_out * 0.9),
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(lb_housing_grid), "Rear_LightBarHousing", piano, parent=chassis,
        solidify_thickness=0.018, bevel_width=0.005, subsurf_levels=1
    )
    finalize_smooth_mesh(
        make_grid_surface_bm(lb_lens_grid), "Rear_LightBarLED", mats["Mat_Taillight"], parent=chassis,
        solidify_thickness=0.012, bevel_width=0.004, subsurf_levels=1
    )

    # TRIPLE Contour-Hugging Rounded Downward-Angled LED Fang Clusters on Left & Right Tailgate/Haunch (Exact Photo 4: 3 glowing fangs per side!)
    # Format per fang: (x_top_center, x_bot_center, half_width, y_top, y_bot)
    triple_fang_specs = (
        (0.706, 0.654, 0.036, 1.036, 0.886),  # 0: Outer rear-quarter/tailgate wraparound glowing claw
        (0.588, 0.538, 0.034, 1.036, 0.894),  # 1: Middle tailgate glowing claw
        (0.474, 0.428, 0.032, 1.036, 0.902),  # 2: Inner tailgate glowing claw
    )
    for side, sname in ((1.0, "L"), (-1.0, "R")):
        # Unified smoked gloss-black rear wing cluster housing framing all 3 glowing fangs flush on the tailgate/haunch!
        ch_grid = []
        for ui in range(15):
            tu = ui / 14.0
            col_h = []
            for tv in (0.0, 0.5, 1.0):
                x_in = lerp(0.388, 0.432, tv)
                x_out = lerp(0.700, 0.760, tv)
                px = side * lerp(x_in, x_out, tu)
                py = lerp(lerp(0.886, 0.872, tu), 1.042, tv)
                pz = eval_rear_shell_z(px, py, proud=0.0085)
                col_h.append((px, py, pz))
            ch_grid.append(col_h)
        finalize_smooth_mesh(
            make_grid_surface_bm(ch_grid), f"Rear_FangClusterHousing_{sname}", piano,
            parent=chassis, solidify_thickness=0.018, solidify_offset=-1.0, bevel_width=0.005,
            subsurf_levels=1, outward_dir_three=(side * 0.38, 0.0, -1.0),
        )

        # 3 Distinct Parallel Slanted Glowing Ruby-Red LED Parallelogram Fangs per side (all 3 sculpted flush on rear haunch/tailgate!)
        for f_idx, (xt_c, xb_c, hw_f, yt_f, yb_f) in enumerate(triple_fang_specs):
            fang_grid = []
            for ui in range(7):
                su = (ui / 6.0) * 2.0 - 1.0
                col_f = []
                for vj in range(9):
                    tv = vj / 8.0
                    xc = lerp(xb_c, xt_c, tv) + su * hw_f
                    px = side * xc
                    py = lerp(yb_f, yt_f, tv)
                    crown = 0.0055 * (1.0 - su * su) * math.sin(clamp(tv * math.pi, 0.08, 3.06))
                    pz = eval_rear_shell_z(px, py, proud=0.0165 + crown)
                    col_f.append((px, py, pz))
                fang_grid.append(col_f)
            finalize_smooth_mesh(
                make_grid_surface_bm(fang_grid), f"Rear_FangLED_{sname}_{f_idx}", mats["Mat_Taillight"],
                parent=chassis, solidify_thickness=0.010, solidify_offset=-1.0, bevel_width=0.0035,
                subsurf_levels=1, outward_dir_three=(side * 0.38, 0.0, -1.0),
            )

    make_rounded_box_obj("Rear_LicensePlate", 0.42, 0.110, 0.010, 0.0, 0.828, eval_rear_shell_z(0.0, 0.828, proud=0.012), mats["Mat_LicensePlate"], chassis, radius=0.005)

    # Smooth U-Wrapped Matte-Black Lower Rear Bumper + Satin-Silver Rear Diffuser & Fins (Photo 4)
    rb_grid = []
    for i in range(33):
        th = lerp(0.48 * math.pi, -0.48 * math.pi, i / 32.0)
        st, ct = math.sin(th), math.cos(th)
        px = st * 0.865
        pz = lerp(-1.86, -2.226, ct ** 0.86)
        rb_grid.append([
            (px * 0.97, 0.310, pz + 0.028 * ct),
            (px * 1.00, 0.430, pz - 0.008 * ct),
            (px * 0.99, 0.535, pz + 0.006 * ct),
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(rb_grid), "Rear_LowerBumperCladding", cladding, parent=chassis,
        solidify_thickness=0.026, solidify_offset=1.0, bevel_width=0.008, subsurf_levels=1
    )

    rd_grid = []
    for i in range(25):
        u = (i / 24.0) * 2.0 - 1.0
        px = u * 0.68
        pz = rear_tail_z(px) - 0.014
        rd_grid.append([
            (px, 0.305, pz + 0.032),
            (px, 0.362, pz - 0.006),
            (px, 0.425 - 0.022 * (u * u), pz + 0.002),
        ])
    finalize_smooth_mesh(
        make_grid_surface_bm(rd_grid), "Rear_SilverDiffuser", silver, parent=chassis,
        solidify_thickness=0.022, solidify_offset=1.0, bevel_width=0.008, subsurf_levels=1
    )
    for fin_x in (-0.24, 0.24):
        make_rounded_box_obj(
            f"Rear_DiffuserFin_{fin_x:.2f}", 0.024, 0.082, 0.048,
            fin_x, 0.356, rear_tail_z(fin_x) - 0.018, silver, chassis, radius=0.008
        )

    for side, sname in ((1.0, "L"), (-1.0, "R")):
        rx_pos = side * 0.60
        rz_pos = rear_tail_z(rx_pos) - 0.016
        ryaw = side * 0.28
        make_rounded_box_obj(f"Rear_Reflector_{sname}", 0.19, 0.022, 0.014, rx_pos, 0.468, rz_pos, mats["Mat_ReflectorRed"], chassis, ry=ryaw, radius=0.005)
        make_rounded_box_obj(f"Rear_ReverseLamp_{sname}", 0.16, 0.022, 0.014, rx_pos - side * 0.015, 0.442, rz_pos, mats["Mat_ReverseLight"], chassis, ry=ryaw, radius=0.005)


# ==============================================================================
# 7. TRUE OPEN-SPOKE 19" FACELIFT PINWHEEL ALLOY WHEELS & PLUMP TIRES (Photo 3!)
# ==============================================================================
def build_tucson_wheel(name_prefix: str, is_left: bool, parent: bpy.types.Object, mats: dict) -> None:
    s = 1.0 if is_left else -1.0

    # 1. Plump Smooth Revolved Toroidal Tire Carcass (40 circum × 16 profile = silky round, lean tris!)
    profile_pts = [
        (-0.106, 0.240),
        (-0.118, 0.264),
        (-0.125, 0.298),
        (-0.122, 0.332),
        (-0.110, 0.350),
        (-0.086, 0.358),
        (-0.042, 0.360),
        (0.042, 0.360),
        (0.086, 0.358),
        (0.110, 0.350),
        (0.122, 0.332),
        (0.125, 0.298),
        (0.118, 0.264),
        (0.106, 0.240),
        (0.068, 0.236),
        (-0.068, 0.236),
    ]
    n_circ = 40
    tire_grid = [
        [(wx, wr * math.cos(a), wr * math.sin(a)) for (wx, wr) in profile_pts]
        for a in [(i / n_circ) * math.tau for i in range(n_circ)]
    ]
    finalize_smooth_mesh(
        make_grid_surface_bm(tire_grid, closed_u=True, closed_v=True),
        f"{name_prefix}_Tire", mats["Mat_TireRubber"], parent=parent
    )

    # 2. OPEN-FRONT Deep Dark Wheel Barrel (cap_ends=False + recessed inner backplate at s*-0.075!)
    #    Creates genuine deep dark negative-space openings between the 5 alloy spokes just like Photo 3!
    make_cylinder_obj(
        f"{name_prefix}_OpenBarrel", 0.238, 0.238, 0.195, 36,
        s * 0.008, 0.0, 0.0, mats["Mat_CabinCarpet"], parent, axis="X", cap_ends=False
    )
    make_cylinder_obj(
        f"{name_prefix}_DeepBackplate", 0.236, 0.236, 0.014, 32,
        s * -0.078, 0.0, 0.0, mats["Mat_CabinCarpet"], parent, axis="X", cap_ends=True
    )
    # Bright Diamond-Cut Outer Rim Lip Ring
    make_torus_obj(
        f"{name_prefix}_OuterLip", 0.236, 0.011, 40, 10,
        s * 0.106, 0.0, 0.0, mats["Mat_SatinSilver"], parent, plane="YZ"
    )

    # 3. Gleaming Ventilated Steel Brake Rotor Disc & Metallic Brake Caliper clearly visible inside spokes!
    make_cylinder_obj(
        f"{name_prefix}_BrakeDisc", 0.182, 0.182, 0.020, 32,
        s * 0.032, 0.0, 0.0, mats["Mat_BrakeSteel"], parent, axis="X", bevel_r=0.002
    )
    make_cylinder_obj(
        f"{name_prefix}_BrakeHat", 0.088, 0.094, 0.028, 24,
        s * 0.048, 0.0, 0.0, mats["Mat_WheelGunmetal"], parent, axis="X"
    )
    make_rounded_box_obj(
        f"{name_prefix}_BrakeCaliper", 0.046, 0.118, 0.072,
        s * 0.048, 0.062, -0.118, mats["Mat_SatinSilver"], parent, rx=0.44, radius=0.010
    )

    # 4. 5 Continuous Sculpted Geometric Split-Y Pinwheel Two-Tone Diamond-Cut Blades (Exact Photo 3!)
    def p2c(r: float, deg: float) -> tuple[float, float]:
        rad = math.radians(deg)
        return (r * math.cos(rad), r * math.sin(rad))

    # Full-radius twisted geometric Y-hook machined silver blade starting from center hub (r=0.056) to outer lip (r=0.234)
    blade_poly_base = [
        p2c(0.056, -8.0),
        p2c(0.145, 8.0),
        p2c(0.206, 28.0),
        p2c(0.234, 24.0),
        p2c(0.234, -18.0),
        p2c(0.214, -20.0),
        p2c(0.214, 12.0),
        p2c(0.165, -2.0),
        p2c(0.195, -26.0),
        p2c(0.234, -30.0),
        p2c(0.234, -42.0),
        p2c(0.176, -36.0),
        p2c(0.132, -8.0),
        p2c(0.056, -20.0),
    ]
    gunmetal_poly_base = [
        p2c(0.054, -24.0),
        p2c(0.155, -14.0),
        p2c(0.232, -44.0),
        p2c(0.232, 26.0),
        p2c(0.140, 14.0),
        p2c(0.054, -4.0),
    ]

    def rot_poly(poly: list[tuple[float, float]], ang: float) -> list[tuple[float, float]]:
        ca, sa = math.cos(ang), math.sin(ang)
        return [(u * ca - v * sa, u * sa + v * ca) for (u, v) in poly]

    for sp in range(5):
        ang = (sp / 5.0) * math.tau * (-1.0 if is_left else 1.0)
        make_extruded_2d_polygon_obj(
            f"{name_prefix}_GunmetalSpider_{sp}",
            rot_poly(gunmetal_poly_base, ang),
            depth=0.022,
            plane="YZ",
            tx=s * 0.094, ty=0.0, tz=0.0,
            material=mats["Mat_WheelGunmetal"],
            parent=parent,
            bevel_r=0.003,
            bevel_segs=2,
        )
        make_extruded_2d_polygon_obj(
            f"{name_prefix}_DiamondCutBlade_{sp}",
            rot_poly(blade_poly_base, ang),
            depth=0.014,
            plane="YZ",
            tx=s * 0.106, ty=0.0, tz=0.0,
            material=mats["Mat_SatinSilver"],
            parent=parent,
            bevel_r=0.0025,
            bevel_segs=2,
        )

    # 5. Center Hub Cap + Silver Hyundai Oval Ring + 5 Chrome Lug Bolts
    make_cylinder_obj(
        f"{name_prefix}_CenterHub", 0.054, 0.058, 0.026, 24,
        s * 0.102, 0.0, 0.0, mats["Mat_WheelGunmetal"], parent, axis="X", bevel_r=0.004
    )
    make_torus_obj(
        f"{name_prefix}_HubLogoRing", 0.020, 0.003, 20, 8,
        s * 0.116, 0.0, 0.0, mats["Mat_SatinSilver"], parent, plane="YZ", scale_xyz=(1.0, 0.72, 1.28)
    )
    for li in range(5):
        la = (li / 5.0) * math.tau + 0.31
        make_cylinder_obj(
            f"{name_prefix}_Lug_{li}", 0.007, 0.007, 0.016, 10,
            s * 0.109, math.cos(la) * 0.038, math.sin(la) * 0.038,
            mats["Mat_SatinSilver"], parent, axis="X", bevel_r=0.0015
        )


# ==============================================================================
# 8. 2024/2025 FACELIFT INTERIOR CABIN (Photos 7 & 8!)
# ==============================================================================
def build_interior_cabin(
    chassis: bpy.types.Object,
    driver_door: bpy.types.Object,
    steering_wheel: bpy.types.Object,
    gas_pedal_pivot: bpy.types.Object,
    mats: dict,
) -> None:
    leather = mats["Mat_CabinLeather"]
    perf_leather = mats["Mat_SeatPerforatedLeather"]
    dash_mat = mats["Mat_DashSoftTouch"]
    carpet = mats["Mat_CabinCarpet"]
    headliner = mats["Mat_HeadlinerGrey"]
    piano = mats["Mat_PianoBlack"]
    silver = mats["Mat_SatinSilver"]

    # Cabin Floor, Firewall, Cargo Deck & Headliner Perimeter
    make_rounded_box_obj("Cabin_CarpetFloor", 1.48, 0.055, 2.94, 0.0, 0.405, -0.50, carpet, chassis, radius=0.016)
    make_rounded_box_obj("Cabin_FrontFirewall", 1.48, 0.72, 0.08, 0.0, 0.74, 0.86, carpet, chassis, radius=0.02)
    make_rounded_box_obj("Cabin_CargoDeck", 1.44, 0.07, 0.88, 0.0, 0.46, -1.56, carpet, chassis, radius=0.018)
    make_rounded_box_obj("Cabin_RearTailgateInner", 1.42, 0.62, 0.08, 0.0, 0.76, -1.96, leather, chassis, radius=0.02)

    for sx in (-0.54, 0.54):
        make_rounded_box_obj(f"Cabin_HeadlinerSide_{sx:.2f}", 0.14, 0.030, 1.90, sx, 1.562, -0.68, headliner, chassis, radius=0.010)
    make_rounded_box_obj("Cabin_HeadlinerFrontHeader", 1.22, 0.040, 0.16, 0.0, 1.552, 0.28, headliner, chassis, rx=-0.18, radius=0.012)
    make_rounded_box_obj("Cabin_HeadlinerRearHeader", 1.16, 0.042, 0.34, 0.0, 1.532, -1.46, headliner, chassis, rx=0.14, radius=0.014)
    make_rounded_box_obj("Cabin_RearviewMirror", 0.20, 0.052, 0.032, 0.0, 1.47, 0.42, piano, chassis, radius=0.012)

    # Inboard Door Cards (Right continuous + Left Rear + Hinged Driver Door Inner Card!)
    make_rounded_box_obj("Cabin_RightInnerWall", 0.065, 0.68, 2.55, -0.73, 0.74, -0.38, leather, chassis, radius=0.020)
    make_rounded_box_obj("Cabin_RightUpperBolster", 0.072, 0.14, 2.48, -0.725, 1.00, -0.38, dash_mat, chassis, radius=0.022, subsurf=1)
    make_rounded_box_obj("Cabin_RightArmrest", 0.088, 0.065, 0.72, -0.695, 0.72, 0.08, perf_leather, chassis, radius=0.022, subsurf=1)
    make_rounded_box_obj("Cabin_RightDoorChromePull", 0.024, 0.030, 0.14, -0.695, 0.87, 0.32, silver, chassis, radius=0.007)

    make_rounded_box_obj("Cabin_LeftRearInnerWall", 0.065, 0.68, 1.38, 0.73, 0.74, -1.12, leather, chassis, radius=0.020)
    make_rounded_box_obj("Cabin_LeftRearUpperBolster", 0.072, 0.14, 1.34, 0.725, 1.00, -1.12, dash_mat, chassis, radius=0.022, subsurf=1)

    # Hinged Driver Door Inner Door Card (local to TucsonDriverDoor at 0.84, 0, 0.62!)
    make_rounded_box_obj("Door_DriverInnerCard", 0.065, 0.68, 0.95, -0.075, 0.72, -0.50, leather, driver_door, radius=0.020)
    make_rounded_box_obj("Door_DriverUpperRoll", 0.074, 0.14, 0.93, -0.072, 0.99, -0.50, dash_mat, driver_door, radius=0.026, subsurf=1)
    make_rounded_box_obj("Door_DriverPaddedArmrest", 0.090, 0.064, 0.64, -0.105, 0.71, -0.48, perf_leather, driver_door, radius=0.022, subsurf=1)
    make_rounded_box_obj("Door_DriverSwitchBezel", 0.054, 0.018, 0.24, -0.108, 0.742, -0.34, piano, driver_door, radius=0.006)
    make_rounded_box_obj("Door_DriverInteriorHandle", 0.025, 0.032, 0.13, -0.098, 0.87, -0.26, silver, driver_door, radius=0.008)
    make_cylinder_obj("Door_DriverBoseSpeaker", 0.074, 0.074, 0.018, 20, -0.096, 0.53, -0.22, piano, driver_door, axis="X", bevel_r=0.003)

    # Wraparound Soft-Touch Dashboard, Passenger Shelf, Slim Chrome Vent Band & Curved Dual-12.3" Panoramic Screen
    make_rounded_box_obj("Dash_UpperPad", 1.44, 0.095, 0.32, 0.0, 0.985, 0.74, dash_mat, chassis, radius=0.036, subsurf=1)
    make_rounded_box_obj("Dash_LowerBody", 1.44, 0.26, 0.34, 0.0, 0.81, 0.72, leather, chassis, radius=0.032, subsurf=1)
    make_rounded_box_obj("Dash_PassengerShelfRecess", 0.58, 0.065, 0.12, -0.38, 0.945, 0.56, piano, chassis, radius=0.016)
    make_rounded_box_obj("Dash_AmbientLightStrip", 0.54, 0.010, 0.014, -0.38, 0.972, 0.58, mats["Mat_AmbientCyan"], chassis, radius=0.004)
    make_rounded_box_obj("Dash_PassengerShelfLip", 0.62, 0.032, 0.08, -0.38, 0.905, 0.53, dash_mat, chassis, radius=0.014, subsurf=1)

    make_rounded_box_obj("Dash_FullWidthVentSlot", 1.42, 0.042, 0.045, 0.0, 0.875, 0.535, piano, chassis, radius=0.010)
    for vy in (0.892, 0.858):
        make_rounded_box_obj(f"Dash_ChromeVentLine_{vy:.3f}", 1.42, 0.009, 0.032, 0.0, vy, 0.518, silver, chassis, radius=0.003)
    for vx in (-0.54, -0.22, 0.14, 0.60):
        make_rounded_box_obj(f"Dash_VentKnob_{vx:.2f}", 0.038, 0.016, 0.024, vx, 0.875, 0.510, silver, chassis, radius=0.005)

    # Curved Freestanding Dual-12.3" Panoramic Display (Photos 7 & 8)
    pan_nu, pan_nv = 20, 6
    pan_housing_grid = []
    pan_screen_grid = []
    for i in range(pan_nu):
        u = i / (pan_nu - 1)
        px = lerp(-0.24, 0.64, u)
        curve_z = 0.545 - 0.055 * math.sin(u * math.pi) - 0.025 * u
        col_h, col_s = [], []
        for j in range(pan_nv):
            v = j / (pan_nv - 1)
            py = lerp(0.965, 1.155, v)
            tilt_z = (v - 0.5) * 0.022
            col_h.append((px, py, curve_z + tilt_z + 0.016))
            col_s.append((lerp(-0.225, 0.625, u), lerp(0.978, 1.142, v), curve_z + tilt_z - 0.004))
        pan_housing_grid.append(col_h)
        pan_screen_grid.append(col_s)

    finalize_smooth_mesh(
        make_grid_surface_bm(pan_housing_grid), "Dash_PanoramicDisplayFrame", silver, parent=chassis,
        solidify_thickness=0.022, solidify_offset=1.0, bevel_width=0.006, subsurf_levels=1
    )
    bm_scr = make_grid_surface_bm(pan_screen_grid)
    uv_layer = bm_scr.loops.layers.uv.new("UVMap")
    for f in bm_scr.faces:
        for loop in f.loops:
            tx_v, ty_v = loop.vert.co.x, loop.vert.co.z
            u_tex = clamp((0.625 - tx_v) / (0.625 - (-0.225)), 0.0, 1.0)
            v_tex = clamp((ty_v - 0.978) / (1.142 - 0.978), 0.0, 1.0)
            loop[uv_layer].uv = (u_tex, v_tex)
    finalize_smooth_mesh(bm_scr, "Dash_PanoramicScreen", mats["Mat_PanoramicScreen"], parent=chassis, flip_normals=True)

    # Climate Stack + Twin Rotary Dials
    clim_grp = make_empty("Dash_ClimateStack", 0.0, 0.775, 0.495, rx=0.38, parent=chassis)
    make_rounded_box_obj("Dash_ClimateTouchPanel", 0.34, 0.135, 0.032, 0.0, 0.0, 0.0, piano, clim_grp, radius=0.012)
    make_rounded_box_obj("Dash_HazardButton", 0.028, 0.024, 0.012, 0.0, 0.034, -0.016, mats["Mat_HazardRed"], clim_grp, radius=0.004)
    for kx in (-0.125, 0.125):
        make_cylinder_obj(f"Dash_ClimateRotaryDial_{kx:.3f}", 0.024, 0.026, 0.022, 20, kx, -0.022, -0.018, silver, clim_grp, axis="Z", bevel_r=0.003)
        make_cylinder_obj(f"Dash_ClimateRotaryCore_{kx:.3f}", 0.019, 0.019, 0.025, 16, kx, -0.022, -0.019, piano, clim_grp, axis="Z")

    # Floating Bridge Center Console + Plush Rounded Armrest
    make_rounded_box_obj("Console_LowerBase", 0.28, 0.24, 1.14, 0.0, 0.52, -0.02, leather, chassis, radius=0.034, subsurf=1)
    make_rounded_box_obj("Console_FloatingBridgeDeck", 0.27, 0.075, 0.62, 0.0, 0.715, 0.10, leather, chassis, radius=0.026, subsurf=1)
    make_rounded_box_obj("Console_GlossTopBezel", 0.23, 0.024, 0.54, 0.0, 0.754, 0.11, piano, chassis, radius=0.010)
    make_rounded_box_obj("Console_WirelessPad", 0.105, 0.012, 0.18, 0.045, 0.766, 0.22, dash_mat, chassis, radius=0.005)
    make_rounded_box_obj("Console_FrontSilverButtonBar", 0.20, 0.016, 0.042, 0.0, 0.770, 0.35, silver, chassis, radius=0.005)
    for cz in (0.14, 0.01):
        make_torus_obj(f"Console_CupholderRing_{cz:.2f}", 0.040, 0.005, 20, 8, -0.052, 0.768, cz, silver, chassis, plane="XZ")
        make_cylinder_obj(f"Console_CupWell_{cz:.2f}", 0.037, 0.034, 0.05, 16, -0.052, 0.742, cz, carpet, chassis, axis="Y")
    make_rounded_box_obj("Console_PlushArmrest", 0.26, 0.11, 0.42, 0.0, 0.79, -0.34, perf_leather, chassis, radius=0.044, subsurf=2)

    # Facelift 3-Spoke Circular Steering Wheel + Morse-Code Horizontal Silver Bar + Column Gear Stalk
    col_grp = make_empty("Cabin_SteeringColumnGroup", 0.41, 0.94, 0.45, rx=-0.36, parent=chassis)
    make_cylinder_obj("Cabin_SteeringColumnShroud", 0.046, 0.056, 0.22, 18, 0.0, 0.0, 0.06, leather, col_grp, axis="Z", bevel_r=0.008)
    make_rounded_box_obj("Cabin_ColumnGearShifter", 0.13, 0.034, 0.040, -0.095, -0.032, 0.02, dash_mat, col_grp, rz=0.22, radius=0.013, subsurf=1)
    make_rounded_box_obj("Cabin_ColumnGearSilverCap", 0.030, 0.038, 0.044, -0.155, -0.046, 0.02, silver, col_grp, rz=0.22, radius=0.011, subsurf=1)

    make_torus_obj("SW_LeatherRim", 0.176, 0.022, 42, 16, 0.0, 0.0, 0.0, leather, steering_wheel, plane="XY")
    make_cylinder_obj("SW_AirbagHub", 0.068, 0.074, 0.048, 28, 0.0, 0.0, -0.004, leather, steering_wheel, axis="Z", bevel_r=0.014)
    make_torus_obj("SW_HubChromeRing", 0.052, 0.0032, 28, 8, 0.0, 0.0, -0.028, silver, steering_wheel, plane="XY")
    make_rounded_box_obj("SW_MorseHorizontalBar", 0.058, 0.010, 0.008, 0.0, 0.0, -0.029, silver, steering_wheel, radius=0.003)
    for s_dir in (-1.0, 1.0):
        make_rounded_box_obj(f"SW_SideSpoke_{s_dir:.0f}", 0.095, 0.044, 0.024, s_dir * 0.112, 0.004, 0.0, silver, steering_wheel, radius=0.009)
        make_rounded_box_obj(f"SW_SwitchPod_{s_dir:.0f}", 0.054, 0.036, 0.012, s_dir * 0.112, 0.004, -0.014, piano, steering_wheel, radius=0.005)
        make_rounded_box_obj(f"SW_Paddle_{s_dir:.0f}", 0.034, 0.062, 0.010, s_dir * 0.115, 0.032, 0.028, silver, steering_wheel, radius=0.004)
    for lx in (-0.018, 0.018):
        make_rounded_box_obj(f"SW_LowerSpoke_{lx:.3f}", 0.020, 0.102, 0.022, lx, -0.112, 0.0, silver, steering_wheel, rz=-lx * 3.5, radius=0.006)

    make_rounded_box_obj("Pedal_GasMesh", 0.052, 0.145, 0.018, 0.0, 0.0, 0.0, silver, gas_pedal_pivot, radius=0.006)
    make_rounded_box_obj("Pedal_BrakeMesh", 0.092, 0.068, 0.018, 0.42, 0.50, 0.71, silver, chassis, rx=-0.28, radius=0.006)

    # Plush Subdivision-Surfaced Perforated Black Leather Front Bucket Seats & Rear 60/40 Bench
    for sx, sname in ((0.41, "Driver"), (-0.41, "Passenger")):
        seat_grp = make_empty(f"Seat_{sname}", sx, 0.46, -0.08, parent=chassis)
        make_rounded_box_obj(f"Seat_{sname}_Cushion", 0.46, 0.11, 0.50, 0.0, 0.045, 0.04, perf_leather, seat_grp, radius=0.048, subsurf=1)
        for bx in (-0.215, 0.215):
            make_rounded_box_obj(f"Seat_{sname}_ThighBolster_{bx:.3f}", 0.092, 0.105, 0.47, bx, 0.072, 0.045, leather, seat_grp, rz=-bx * 0.45, radius=0.038, subsurf=1)
        make_rounded_box_obj(f"Seat_{sname}_Backrest", 0.44, 0.58, 0.115, 0.0, 0.375, -0.21, perf_leather, seat_grp, rx=-0.19, radius=0.048, subsurf=1)
        for bx in (-0.21, 0.21):
            make_rounded_box_obj(f"Seat_{sname}_BackBolster_{bx:.3f}", 0.094, 0.50, 0.135, bx, 0.36, -0.18, leather, seat_grp, rx=-0.19, ry=bx * 0.42, radius=0.040, subsurf=1)
        for rx_post in (-0.06, 0.06):
            make_cylinder_obj(f"Seat_{sname}_HRPost_{rx_post:.2f}", 0.008, 0.008, 0.10, 10, rx_post, 0.675, -0.265, silver, seat_grp, axis="Y", rx=-0.16)
        make_rounded_box_obj(f"Seat_{sname}_Headrest", 0.245, 0.175, 0.11, 0.0, 0.76, -0.275, leather, seat_grp, rx=-0.10, radius=0.046, subsurf=1)

    rear_seat = make_empty("Seat_RearBench", 0.0, 0.47, -0.98, parent=chassis)
    make_rounded_box_obj("Seat_RearCushion", 1.36, 0.135, 0.48, 0.0, 0.06, 0.05, perf_leather, rear_seat, radius=0.052, subsurf=1)
    make_rounded_box_obj("Seat_RearBackrest", 1.34, 0.56, 0.125, 0.0, 0.37, -0.18, perf_leather, rear_seat, rx=-0.17, radius=0.052, subsurf=1)
    for hx in (-0.44, 0.0, 0.44):
        make_rounded_box_obj(f"Seat_RearHeadrest_{hx:.2f}", 0.235, 0.155, 0.10, hx, 0.70, -0.225, leather, rear_seat, rx=-0.12, radius=0.044, subsurf=1)


# ==============================================================================
# 9. BUILD FULL ARTICULATED VEHICLE + EXPORT MAIN GLB & 3 LOD GLBS
# ==============================================================================
def build_full_tucson_scene(temp_dir: str) -> dict[str, bpy.types.Object]:
    reset_scene()
    mats = create_all_materials(temp_dir)

    root = make_empty("TucsonVehicleRoot", 0.0, 0.0, 0.0)
    chassis = make_empty("TucsonChassis", 0.0, 0.0, 0.0, parent=root)
    driver_door = make_empty("TucsonDriverDoor", 0.84, 0.0, 0.62, parent=chassis)
    steering_pivot = make_empty("TucsonSteeringPivot", 0.41, 0.94, 0.39, rx=-0.36, parent=chassis)
    steering_wheel = make_empty("TucsonSteeringWheel", 0.0, 0.0, 0.0, parent=steering_pivot)
    gas_pedal = make_empty("TucsonGasPedal", 0.29, 0.48, 0.72, rx=-0.34, parent=chassis)

    build_exterior_body(chassis, driver_door, mats)
    build_interior_cabin(chassis, driver_door, steering_wheel, gas_pedal, mats)

    steer_fl = make_empty("TucsonSteerFL", 0.82, 0.36, 1.36, parent=root)
    spin_fl = make_empty("TucsonSpinFL", 0.0, 0.0, 0.0, parent=steer_fl)
    build_tucson_wheel("WheelFL", True, spin_fl, mats)

    steer_fr = make_empty("TucsonSteerFR", -0.82, 0.36, 1.36, parent=root)
    spin_fr = make_empty("TucsonSpinFR", 0.0, 0.0, 0.0, parent=steer_fr)
    build_tucson_wheel("WheelFR", False, spin_fr, mats)

    axle_rl = make_empty("TucsonAxleRL", 0.82, 0.36, -1.36, parent=root)
    spin_rl = make_empty("TucsonSpinRL", 0.0, 0.0, 0.0, parent=axle_rl)
    build_tucson_wheel("WheelRL", True, spin_rl, mats)

    axle_rr = make_empty("TucsonAxleRR", -0.82, 0.36, -1.36, parent=root)
    spin_rr = make_empty("TucsonSpinRR", 0.0, 0.0, 0.0, parent=axle_rr)
    build_tucson_wheel("WheelRR", False, spin_rr, mats)

    return {"root": root, "chassis": chassis, "driver_door": driver_door, "steering_wheel": steering_wheel, "mats": mats}


RIG_ANCHOR_NAMES = {
    "TucsonChassis",
    "TucsonDriverDoor",
    "TucsonSteeringWheel",
    "TucsonGasPedal",
    "TucsonSpinFL",
    "TucsonSpinFR",
    "TucsonSpinRL",
    "TucsonSpinRR",
}


def find_nearest_rig_anchor(obj: bpy.types.Object) -> bpy.types.Object | None:
    cur = obj.parent
    while cur is not None:
        if cur.name in RIG_ANCHOR_NAMES:
            return cur
        cur = cur.parent
    return None


def consolidate_meshes_by_rig_and_material() -> None:
    """
    Evaluates all Subdivision/Bevel/Solidify modifiers and merges static child meshes sharing
    the same articulated rig anchor and PBR material, cutting WebGL draw calls by ~6x while
    preserving 100% smooth normals, UVs, and articulated pivots.
    """
    depsgraph = bpy.context.evaluated_depsgraph_get()
    buckets: dict[tuple[str, str], list[bpy.types.Object]] = {}
    anchors: dict[str, bpy.types.Object] = {
        o.name: o for o in bpy.context.scene.objects if o.name in RIG_ANCHOR_NAMES
    }

    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        anchor = find_nearest_rig_anchor(obj)
        if anchor is None or not obj.data.materials:
            continue
        mat = obj.data.materials[0]
        if mat is None:
            continue
        buckets.setdefault((anchor.name, mat.name), []).append(obj)

    for (anchor_name, mat_name), obj_list in buckets.items():
        anchor = anchors[anchor_name]
        anchor_inv = anchor.matrix_world.inverted()
        merged_bm = bmesh.new()
        uv_layer = merged_bm.loops.layers.uv.new("UVMap")
        target_mat = obj_list[0].data.materials[0]

        for src_obj in obj_list:
            eval_obj = src_obj.evaluated_get(depsgraph)
            temp_mesh = bpy.data.meshes.new_from_object(eval_obj)
            rel_mat = anchor_inv @ src_obj.matrix_world

            sub_bm = bmesh.new()
            sub_bm.from_mesh(temp_mesh)
            if not sub_bm.loops.layers.uv:
                sub_bm.loops.layers.uv.new("UVMap")
            bmesh.ops.transform(sub_bm, matrix=rel_mat, verts=sub_bm.verts)

            temp_transfer = bpy.data.meshes.new("_tmp_transfer")
            sub_bm.to_mesh(temp_transfer)
            sub_bm.free()
            merged_bm.from_mesh(temp_transfer)
            bpy.data.meshes.remove(temp_transfer)
            bpy.data.meshes.remove(temp_mesh)

        for f in merged_bm.faces:
            f.smooth = True
        _ = uv_layer
        out_name = f"{anchor_name}_{mat_name}"
        out_mesh = bpy.data.meshes.new(out_name)
        merged_bm.to_mesh(out_mesh)
        merged_bm.free()
        out_mesh.materials.append(target_mat)

        out_obj = bpy.data.objects.new(out_name, out_mesh)
        link_object(out_obj, parent=anchor)
        out_obj.location = (0.0, 0.0, 0.0)
        out_obj.rotation_euler = (0.0, 0.0, 0.0)

        for src_obj in obj_list:
            bpy.data.objects.remove(src_obj, do_unlink=True)

    # Remove leftover intermediate helper empties that no longer have children
    changed = True
    while changed:
        changed = False
        for obj in list(bpy.context.scene.objects):
            if obj.type == "EMPTY" and obj.name not in RIG_ANCHOR_NAMES and obj.name not in {
                "TucsonVehicleRoot", "TucsonSteeringPivot", "TucsonSteerFL", "TucsonSteerFR", "TucsonAxleRL", "TucsonAxleRR"
            }:
                if len(obj.children) == 0:
                    bpy.data.objects.remove(obj, do_unlink=True)
                    changed = True


def export_glb(filepath: str) -> tuple[int, int]:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            eval_obj = obj.evaluated_get(depsgraph)
            m = eval_obj.to_mesh()
            m.calc_loop_triangles()
            total_tris += len(m.loop_triangles)
            eval_obj.to_mesh_clear()
    size_bytes = os.path.getsize(filepath)
    print(f"EXPORTED_GLB: {filepath} | {size_bytes / 1024.0:.1f} KB | {total_tris} tris")
    return size_bytes, total_tris


def export_decimated_lod_glb(filepath: str, ratio: float, drop_interior: bool = False) -> tuple[int, int]:
    added_mods = []
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        if drop_interior and any(
            obj.name.startswith(pref)
            for pref in ("Cabin_", "Dash_", "Console_", "SW_", "Pedal_", "Seat_", "Door_DriverInner", "Door_DriverUpper", "Door_DriverPadded", "Door_DriverSwitch", "Door_DriverInterior", "Door_DriverBose")
        ):
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        dec = obj.modifiers.new(name="LOD_Decimate", type="DECIMATE")
        dec.ratio = ratio
        added_mods.append((obj, dec))

    size_b, tris = export_glb(filepath)
    for obj, dec in added_mods:
        if obj and dec.name in obj.modifiers:
            obj.modifiers.remove(dec)
    return size_b, tris


# ==============================================================================
# 10. FAST EEVEE MULTI-ANGLE STUDIO PREVIEW RENDERS
# ==============================================================================
def render_studio_previews(render_dir: str, refs: dict) -> None:
    os.makedirs(render_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    if hasattr(scene, "eevee"):
        for attr in ("taa_render_samples", "samples"):
            if hasattr(scene.eevee, attr):
                setattr(scene.eevee, attr, 16)
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.34, 0.38, 0.44, 1.0)
        bg.inputs[1].default_value = 1.15

    floor_mat = make_pbr_material("StudioFloor", hex_rgba("#262B34"), metallic=0.15, roughness=0.35)
    make_rounded_box_obj("StudioFloorSlab", 18.0, 0.1, 18.0, 0.0, -0.05, 0.0, floor_mat, radius=0.01)

    def add_studio_light(lname: str, ltype: str, energy: float, pos: tuple[float, float, float], size: float = 3.0):
        ldata = bpy.data.lights.new(name=lname, type=ltype)
        ldata.energy = energy
        if hasattr(ldata, "size"):
            ldata.size = size
        lobj = bpy.data.objects.new(name=lname, object_data=ldata)
        lobj.location = b_pt(*pos)
        direction = Vector(b_pt(0.0, 0.85, 0.0)) - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return link_object(lobj)

    lights = [
        add_studio_light("KeyLight", "AREA", 1150.0, (3.8, 3.6, 4.2), size=4.5),
        add_studio_light("FillLight", "AREA", 780.0, (-4.2, 2.8, 3.2), size=4.5),
        add_studio_light("RimLight", "AREA", 980.0, (-3.2, 3.4, -4.5), size=4.5),
        add_studio_light("OverheadSoftbox", "AREA", 920.0, (0.0, 4.6, 0.0), size=5.5),
        add_studio_light("CabinLight", "POINT", 55.0, (0.0, 1.38, 0.05)),
    ]

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    link_object(cam_obj)
    scene.camera = cam_obj

    views = [
        ("preview_front_34.png", (2.85, 1.30, 3.85), (0.0, 0.78, 0.25), 42.0, False),
        ("preview_rear_34.png", (2.95, 1.34, -3.95), (0.0, 0.84, -0.25), 42.0, False),
        ("preview_side_profile.png", (4.85, 1.00, 0.05), (0.0, 0.82, 0.0), 46.0, False),
        ("preview_wheel_closeup.png", (1.95, 0.44, 1.36), (0.82, 0.38, 1.36), 50.0, False),
        ("preview_interior_cockpit.png", (1.28, 1.26, -0.46), (-0.05, 0.90, 0.56), 28.0, True),
    ]

    driver_door = refs["driver_door"]
    for fname, cam_pos, target_pos, lens_mm, open_door in views:
        driver_door.rotation_euler = b_rot(0.0, -1.12 if open_door else 0.0, 0.0)
        cam_data.lens = lens_mm
        cam_obj.location = b_pt(*cam_pos)
        look_vec = Vector(b_pt(*target_pos)) - cam_obj.location
        cam_obj.rotation_euler = look_vec.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(render_dir, fname)
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED_PREVIEW: {scene.render.filepath}")

    driver_door.rotation_euler = b_rot(0.0, 0.0, 0.0)
    for lobj in lights:
        bpy.data.objects.remove(lobj, do_unlink=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)


def main():
    temp_dir = os.path.join(PROJECT_ROOT, "scripts", ".tmp_tucson_tex")
    os.makedirs(temp_dir, exist_ok=True)

    refs = build_full_tucson_scene(temp_dir)
    if RENDER_DIR:
        render_studio_previews(RENDER_DIR, refs)

    # Rebuild clean scene, consolidate meshes by rig anchor + material, and export main GLB
    build_full_tucson_scene(temp_dir)
    consolidate_meshes_by_rig_and_material()
    export_glb(MAIN_GLB_PATH)

    lod2_path = os.path.join(LOD_DIR, "vehicle_tucson_suv_lod2.glb")
    lod1_path = os.path.join(LOD_DIR, "vehicle_tucson_suv_lod1.glb")
    lod0_path = os.path.join(LOD_DIR, "vehicle_tucson_suv_lod0.glb")

    b2, t2 = export_glb(lod2_path)

    # Build clean decimated LOD1 & LOD0 without interior
    build_full_tucson_scene(temp_dir)
    b1, t1 = export_decimated_lod_glb(lod1_path, ratio=0.35, drop_interior=True)
    build_full_tucson_scene(temp_dir)
    b0, t0 = export_decimated_lod_glb(lod0_path, ratio=0.12, drop_interior=True)
    print(f"LOD_SUMMARY_JSON: {{\"bytes\": [{b0}, {b1}, {b2}], \"triangles\": [{t0}, {t1}, {t2}]}}")


if __name__ == "__main__":
    main()
