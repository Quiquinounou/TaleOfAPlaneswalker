"""Extract the animation of a rigged+animated Meshy GLB as rotation deltas from the rest pose,
so the same clip can drive every rig made by the same auto-rigger (same bone names).
Usage: extract_clip.py anim.glb out.json [--frames 32]"""
import sys, json, struct, argparse
import numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('dst'); ap.add_argument('--frames', type=int, default=32)
a = ap.parse_args()
b = open(a.src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + jl])
off = 20 + jl; BIN = b[off + 8:off + 8 + struct.unpack('<I', b[off:off + 4])[0]]
def acc(i):
    A = js['accessors'][i]; v = js['bufferViews'][A['bufferView']]; n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[A['type']]
    o = v.get('byteOffset', 0) + A.get('byteOffset', 0); st = v.get('byteStride', 4 * n)
    arr = np.frombuffer(BIN, dtype=np.float32, count=A['count'] * (st // 4), offset=o).reshape(A['count'], st // 4)[:, :n]
    return arr.copy()
def qmul(p, q):
    x1, y1, z1, w1 = p; x2, y2, z2, w2 = q
    return np.array([w1*x2 + x1*w2 + y1*z2 - z1*y2, w1*y2 - x1*z2 + y1*w2 + z1*x2, w1*z2 + x1*y2 - y1*x2 + z1*w2, w1*w2 - x1*x2 - y1*y2 - z1*z2])
def qinv(q): return np.array([-q[0], -q[1], -q[2], q[3]]) / np.dot(q, q)
def slerp(p, q, t):
    d = np.dot(p, q)
    if d < 0: q = -q; d = -d
    if d > 0.9995: r = p + t * (q - p); return r / np.linalg.norm(r)
    th = np.arccos(d); return (np.sin((1 - t) * th) * p + np.sin(t * th) * q) / np.sin(th)
anim = js['animations'][0]; nodes = js['nodes']
dur = max(acc(anim['samplers'][c['sampler']]['input'])[-1, 0] for c in anim['channels'])
F = a.frames; ts = np.linspace(0, dur, F, endpoint=False)
out = {'name': anim.get('name'), 'dur': float(dur), 'frames': F, 'rot': {}, 'hipsY': None}
for c in anim['channels']:
    n = nodes[c['target']['node']]; name = n.get('name'); path = c['target']['path']
    s = anim['samplers'][c['sampler']]; T = acc(s['input'])[:, 0]; V = acc(s['output'])
    if path == 'rotation':
        rest = np.array(n.get('rotation', [0, 0, 0, 1]), dtype=float)
        res = []
        for t in ts:
            k = np.searchsorted(T, t) - 1; k = max(0, min(k, len(T) - 2))
            u = 0 if T[k + 1] == T[k] else (t - T[k]) / (T[k + 1] - T[k]); u = min(max(u, 0), 1)
            q = slerp(V[k].astype(float), V[k + 1].astype(float), u)
            d = qmul(qinv(rest), q); d /= np.linalg.norm(d)
            res += [round(float(x), 4) for x in d]
        out['rot'][name] = res
    elif path == 'translation' and name == 'Hips':
        rest = np.array(n.get('translation', [0, 0, 0]), dtype=float); res = []
        for t in ts:
            k = np.searchsorted(T, t) - 1; k = max(0, min(k, len(T) - 2))
            u = 0 if T[k + 1] == T[k] else (t - T[k]) / (T[k + 1] - T[k]); u = min(max(u, 0), 1)
            res.append(round(float((V[k][1] * (1 - u) + V[k + 1][1] * u) - rest[1]), 3))
        out['hipsY'] = res
json.dump(out, open(a.dst, 'w'), separators=(',', ':'))
print(a.dst, out['name'], round(dur, 2), 's', len(out['rot']), 'bones', 'hipsY range', (min(out['hipsY']), max(out['hipsY'])) if out['hipsY'] else None)
