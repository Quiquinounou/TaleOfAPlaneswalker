"""Benalish rampart section modelled in Blender (bpy), no AI: white stone, gold trim, crenellations, walkway, pilasters, doors, windows, banners.
Usage: python3 blender_wall.py out.glb [length]"""
import bpy, sys, math, random, os, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]; LEN = float(sys.argv[2]) if len(sys.argv) > 2 else 14.0
random.seed(3); np.random.seed(3)
bpy.ops.wm.read_factory_settings(use_empty=True)
tmp = tempfile.mkdtemp()

# ---------- textures (painted look: soft blocks, warm light, darker mortar)
def stone_tex(path, base=(226, 222, 212), n=8):
    S = 512; im = Image.new('RGB', (S, S), (150, 146, 138)); d = ImageDraw.Draw(im)
    rows = n; h = S // rows
    for r in range(rows):
        off = (r % 2) * (S // 6); x = -off
        while x < S:
            w = random.choice([S // 4, S // 3, S // 5 * 2])
            t = random.randint(-14, 10); c = tuple(min(255, max(0, v + t)) for v in base)
            d.rounded_rectangle([x + 3, r * h + 3, x + w - 3, r * h + h - 3], radius=6, fill=c)
            d.line([x + 6, r * h + 5, x + w - 8, r * h + 5], fill=tuple(min(255, v + 18) for v in c), width=3)  # lit top edge
            d.line([x + 6, r * h + h - 5, x + w - 8, r * h + h - 5], fill=tuple(v - 28 for v in c), width=3)  # shaded bottom edge
            x += w
    a = np.asarray(im).astype(np.float32)
    a += np.random.normal(0, 4, a.shape[:2])[..., None]
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    im.save(path); return path
def plank_tex(path):
    S = 256; im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im)
    for i in range(8):
        c = (150 + random.randint(-12, 12), 112 + random.randint(-10, 10), 78 + random.randint(-8, 8))
        d.rectangle([0, i * 32, S, i * 32 + 30], fill=c); d.line([0, i * 32 + 31, S, i * 32 + 31], fill=(90, 64, 44), width=2)
    im.filter(ImageFilter.GaussianBlur(0.6)).save(path); return path

def mat(name, color=None, tex=None, metal=0.0, rough=0.8, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if tex:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*color, 1)
    return m
STONE = mat('stone', tex=stone_tex(os.path.join(tmp, 'stone.png')))
STONE2 = mat('stone_base', tex=stone_tex(os.path.join(tmp, 'stone2.png'), (205, 200, 190), 5))
GOLD = mat('gold', (0.86, 0.62, 0.18), metal=0.55, rough=0.35)
WOOD = mat('wood', tex=plank_tex(os.path.join(tmp, 'wood.png')))
DOOR = mat('door', (0.33, 0.2, 0.11))
DARK = mat('window', (0.06, 0.06, 0.08))
BLUE = mat('banner', (0.12, 0.22, 0.55), rough=0.9)

parts = []
def box(sx, sy, sz, x, y, z, m, bevel=0.04, uv=1.0):
    """size along X (length), Y (thickness), Z (height); position of the centre"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.object
    o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL'); mod.width = bevel; mod.segments = 2; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=uv * 2.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.append(m); parts.append(o); return o
def cyl(r, h, x, y, z, m, rot=(0, 0, 0), verts=24, depth_half=False):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=(x, y, z), rotation=rot); o = bpy.context.object
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=2.0); bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.append(m); parts.append(o); return o

L, T, Hh = LEN, 2.2, 4.4      # length, thickness, wall height
half = L / 2
# plinth and body
box(L + 0.5, T + 0.5, 0.9, 0, 0, 0.45, STONE2, 0.08, 1.4)
box(L, T, Hh, 0, 0, Hh / 2, STONE, 0.03)
# gold bands
box(L + 0.56, T + 0.56, 0.14, 0, 0, 0.92, GOLD, 0.02)
box(L + 0.3, T + 0.3, 0.14, 0, 0, Hh - 0.55, GOLD, 0.02)
# corbelled parapet overhang + corbels
box(L + 0.3, T + 0.3, 0.5, 0, 0, Hh - 0.22, STONE, 0.03)
for side in (-1, 1):
    x = -half + 0.35
    while x < half - 0.2:
        box(0.22, 0.22, 0.35, x, side * (T / 2 + 0.06), Hh - 0.72, STONE, 0.02); x += 0.62
# walkway (wood) and crenellations front/back with gold caps
box(L - 0.2, T - 0.9, 0.08, 0, 0, Hh + 0.04, WOOD, 0.0)
for side in (-1, 1):
    box(L + 0.3, 0.42, 0.45, 0, side * (T / 2 - 0.06), Hh + 0.25, STONE, 0.03)
    n = int((L + 0.3) / 1.25); step = (L + 0.3) / n
    for i in range(n):
        x = -half - 0.15 + step * (i + 0.5)
        box(0.66, 0.46, 0.7, x, side * (T / 2 - 0.06), Hh + 0.8, STONE, 0.04)
        box(0.74, 0.54, 0.12, x, side * (T / 2 - 0.06), Hh + 1.2, GOLD, 0.03)
# end towers-ish pilasters and front pilasters with gold caps / feet
for x in (-half, half):
    box(1.0, T + 0.7, Hh + 0.3, x, 0, (Hh + 0.3) / 2, STONE, 0.04)
    box(1.1, T + 0.8, 0.14, x, 0, Hh + 0.37, GOLD, 0.02)
fronts = [-half + L * k / 6 for k in (1, 2, 4, 5)]
for side in (-1, 1):
    for x in fronts:
        box(0.55, 0.35, Hh - 1.2, x, side * (T / 2 + 0.17), (Hh - 1.2) / 2 + 0.9, STONE, 0.03)
        box(0.65, 0.45, 0.16, x, side * (T / 2 + 0.2), Hh - 0.25 - 0.06, GOLD, 0.02)
        box(0.75, 0.5, 0.25, x, side * (T / 2 + 0.22), 1.05, GOLD, 0.02)
# doors (front), arched with gold frame
for side in (-1, 1):
    for x in (-half + L * 1.5 / 6, half - L * 1.5 / 6):
        y = side * (T / 2 + 0.02)
        box(1.1, 0.12, 1.5, x, y, 1.75, DOOR, 0.01)
        cyl(0.55, 0.12, x, y, 2.5, DOOR, rot=(math.pi / 2, 0, 0), verts=24)
        for dx in (-0.62, 0.62): box(0.14, 0.18, 1.6, x + dx, y, 1.75, GOLD, 0.01)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.62, minor_radius=0.07, location=(x, y + side * 0.06, 2.5), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(GOLD); parts.append(o)
        box(0.08, 0.14, 1.3, x, y + side * 0.02, 1.85, GOLD, 0.0)  # door seam
    # windows
    for x in [-half + L * k / 12 for k in (2, 6, 10)]:
        y = side * (T / 2 + 0.01)
        box(0.3, 0.1, 0.65, x, y, 2.9, DARK, 0.0)
        cyl(0.15, 0.1, x, y, 3.22, DARK, rot=(math.pi / 2, 0, 0), verts=12)
    # blue banners on the pilasters with a gold rod
    for x in fronts[1:3]:
        y = side * (T / 2 + 0.38)
        box(0.5, 0.04, 1.4, x, y, 2.6, BLUE, 0.0)
        box(0.7, 0.08, 0.06, x, y, 3.32, GOLD, 0.0)
        box(0.12, 0.05, 0.4, x, y + side * 0.01, 2.55, GOLD, 0.0)  # emblem

# join by material, centre on the ground, export (glTF Y-up)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
o = bpy.context.object; o.name = 'mur_benalia'
bpy.ops.object.shade_flat()
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True)
print('exported', out, len(o.data.polygons), 'faces')
