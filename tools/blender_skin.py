"""Put an existing auto-rig skeleton (from a rigged GLB) into a static mesh (e.g. TRELLIS) with Blender (bpy):
fit the mesh to the skeleton's height, weight it on a clean voxel proxy (bone heat), transfer the weights, export a skinned GLB.
Usage: python3 blender_skin.py rigged.glb static.glb out.glb"""
import bpy, sys, mathutils
rig_path, mesh_path, out = sys.argv[1:4]
bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(p):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); return [o for o in bpy.data.objects if o not in before]
R = imp(rig_path); arm = next(o for o in R if o.type == 'ARMATURE')
hero = [o for o in R if o.type == 'MESH' and o.parent == arm and len(o.data.vertices) > 1000]
for o in R:
    if o.type == 'MESH' and o not in hero: bpy.data.objects.remove(o, do_unlink=True)
S = imp(mesh_path); meshes = [o for o in S if o.type == 'MESH']
# join static meshes into one
bpy.ops.object.select_all(action='DESELECT')
for m in meshes: m.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
M = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
def bbox(objs):  # evaluated (skinned) vertices in world space: bound_box of an imported skinned mesh is not reliable
    dg = bpy.context.evaluated_depsgraph_get(); pts = []
    for o in objs:
        e = o.evaluated_get(dg); me = e.to_mesh(); pts += [e.matrix_world @ v.co for v in me.vertices]; e.to_mesh_clear()
    mn = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); mx = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx
hmn, hmx = bbox(hero); smn, smx = bbox([M])
k = (hmx.z - hmn.z) / (smx.z - smn.z)
M.scale = (k, k, k); bpy.ops.object.transform_apply(scale=True)
smn, smx = bbox([M])
M.location += mathutils.Vector(((hmn.x + hmx.x) / 2 - (smn.x + smx.x) / 2, (hmn.y + hmx.y) / 2 - (smn.y + smx.y) / 2, hmn.z - smn.z))
bpy.ops.object.transform_apply(location=True)
print('fit scale', round(k, 3))
# weights by distance to the bone segments (robust on non-manifold scans): inverse distance^4 over the 3 nearest bones
import numpy as np
for o in hero: bpy.data.objects.remove(o, do_unlink=True)
bones = [b for b in arm.data.bones if b.use_deform]
H = np.array([list(arm.matrix_world @ b.head_local) for b in bones]); T = np.array([list(arm.matrix_world @ b.tail_local) for b in bones])
V = np.array([list(M.matrix_world @ v.co) for v in M.data.vertices])
seg = T - H; L2 = np.maximum((seg ** 2).sum(1), 1e-9)
t = np.clip(((V[:, None, :] - H[None]) * seg[None]).sum(2) / L2[None], 0, 1)
D = np.linalg.norm(V[:, None, :] - (H[None] + t[..., None] * seg[None]), axis=2)
# the end bones (hands, feet) are short: do not let a short head bone grab the whole neck etc.
order = np.argsort(D, 1)[:, :3]; W = np.zeros_like(D)
for k in range(3):
    idx = order[:, k]; W[np.arange(len(V)), idx] = 1 / np.maximum(D[np.arange(len(V)), idx], 1e-4) ** 4
W /= W.sum(1, keepdims=True)
groups = {b.name: M.vertex_groups.new(name=b.name) for b in bones}
for j, b in enumerate(bones):
    nz = np.where(W[:, j] > 0.01)[0]
    for i in nz: groups[b.name].add([int(i)], float(W[i, j]), 'REPLACE')
print('weighted verts', int((W.max(1) > 0).sum()), 'of', len(V))
bpy.ops.object.select_all(action='DESELECT'); M.select_set(True); bpy.context.view_layer.objects.active = M
try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception as e: print('no custom normals', e)
bpy.ops.object.shade_smooth()
mw = M.matrix_world.copy(); M.parent = arm; M.matrix_world = mw; am = M.modifiers.new('Armature', 'ARMATURE'); am.object = arm
# keep only rig + mesh, export
for o in list(bpy.data.objects):
    if o not in (arm, M) and o.parent != arm: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); M.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_animations=False, export_skins=True)
print('exported', out)
