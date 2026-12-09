"""Rigged GLB (Tripo + Meshy rigging) -> .gltf.json for the artifact host (it refuses .glb).
Keeps mesh + skin, drops the bind-pose animation, keeps only the colour texture (resized JPEG),
optionally the normal map. Usage: glb2json.py in.glb out.gltf.json [--size 1024] [--normal] [--metal 0.0] [--rough 0.85]"""
import sys, json, struct, io, base64, argparse
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--size', type=int, default=1024); ap.add_argument('--normal', action='store_true')
ap.add_argument('--metal', type=float, default=0.0); ap.add_argument('--rough', type=float, default=0.85)
a = ap.parse_args()
b = open(a.src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + jl])
off = 20 + jl; bl = struct.unpack('<I', b[off:off + 4])[0]; BIN = b[off + 8:off + 8 + bl]
js.pop('animations', None)
mat = js['materials'][0]; pbr = mat.setdefault('pbrMetallicRoughness', {})
col_tex = pbr['baseColorTexture']['index']; nor_tex = mat.get('normalTexture', {}).get('index')
pbr.pop('metallicRoughnessTexture', None); pbr['metallicFactor'] = a.metal; pbr['roughnessFactor'] = a.rough
keep_tex = [col_tex] + ([nor_tex] if a.normal and nor_tex is not None else [])
if not a.normal: mat.pop('normalTexture', None)
# rebuild textures/images: only the kept ones, re-encoded as JPEG
new_imgs, new_tex, remap, img_data = [], [], {}, {}
for ti in keep_tex:
    t = js['textures'][ti]; im = js['images'][t['source']]; bv = js['bufferViews'][im['bufferView']]
    raw = BIN[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
    pil = Image.open(io.BytesIO(raw)).convert('RGB')
    if max(pil.size) > a.size: pil = pil.resize((a.size, a.size), Image.LANCZOS)
    o = io.BytesIO(); pil.save(o, 'JPEG', quality=86); img_data[len(new_imgs)] = o.getvalue()
    remap[ti] = len(new_tex); new_tex.append({**t, 'source': len(new_imgs)}); new_imgs.append({'mimeType': 'image/jpeg', 'bufferView': None})
pbr['baseColorTexture']['index'] = remap[col_tex]
if a.normal and nor_tex is not None: mat['normalTexture']['index'] = remap[nor_tex]
# rebuild buffer: accessor views first, then the new images
used = sorted({acc['bufferView'] for acc in js['accessors'] if 'bufferView' in acc})
out = bytearray(); views = []; vmap = {}
for vi in used:
    v = js['bufferViews'][vi]; s = v.get('byteOffset', 0)
    while len(out) % 4: out.append(0)
    nv = {k: x for k, x in v.items() if k != 'byteOffset'}; nv['byteOffset'] = len(out); nv['buffer'] = 0
    out += BIN[s:s + v['byteLength']]; vmap[vi] = len(views); views.append(nv)
for k, data in img_data.items():
    while len(out) % 4: out.append(0)
    new_imgs[k]['bufferView'] = len(views); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}); out += data
for acc in js['accessors']:
    if 'bufferView' in acc: acc['bufferView'] = vmap[acc['bufferView']]
js['bufferViews'] = views; js['images'] = new_imgs; js['textures'] = new_tex
js['samplers'] = js.get('samplers') or [{}]
js['buffers'] = [{'byteLength': len(out), 'uri': 'data:application/octet-stream;base64,' + base64.b64encode(bytes(out)).decode()}]
json.dump(js, open(a.dst, 'w'), separators=(',', ':'))
print(a.dst, round(len(out) / 1e6, 2), 'MB bin')
