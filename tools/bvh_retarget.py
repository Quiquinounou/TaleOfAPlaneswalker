"""Retarget a BVH (Bandai Namco Research Motion Dataset, CC BY-NC 4.0) onto our auto-rig (Meshy skeleton),
offline, in the same 'delta from rest' JSON format as extract_clip.py.
Direction-based retarget: each rig bone is turned so it points like its BVH counterpart; hips and chest also get
their full orientation (left/up axes) so the body twists. Loops (walk/run) are cut to one gait cycle.
Usage: bvh_retarget.py rig.gltf.json in.bvh out.json [--loop] [--frames 40] [--start s --end s]"""
import json, re, sys, argparse, numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('rig'); ap.add_argument('bvh'); ap.add_argument('out')
ap.add_argument('--loop', action='store_true'); ap.add_argument('--frames', type=int, default=40)
ap.add_argument('--start', type=float, default=None); ap.add_argument('--end', type=float, default=None)
ap.add_argument('--mirror', action='store_true')
a = ap.parse_args()

# ---------- quaternion / matrix helpers (x, y, z, w) ----------
def qmul(p, q):
    x1, y1, z1, w1 = p; x2, y2, z2, w2 = q
    return np.array([w1*x2 + x1*w2 + y1*z2 - z1*y2, w1*y2 - x1*z2 + y1*w2 + z1*x2, w1*z2 + x1*y2 - y1*x2 + z1*w2, w1*w2 - x1*x2 - y1*y2 - z1*z2])
def qinv(q): return np.array([-q[0], -q[1], -q[2], q[3]])
def qrot(q, v): return qmul(qmul(q, np.array([*v, 0.0])), qinv(q))[:3]
def qaxis(ax, ang): ax = np.asarray(ax, float); ax = ax / np.linalg.norm(ax); s = np.sin(ang / 2); return np.array([*(ax * s), np.cos(ang / 2)])
def qarc(u, v):
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v); d = np.dot(u, v)
    if d < -0.9999:
        ax = np.cross([1, 0, 0], u); ax = ax if np.linalg.norm(ax) > 1e-6 else np.cross([0, 1, 0], u); return qaxis(ax, np.pi)
    c = np.cross(u, v); q = np.array([*c, 1 + d]); return q / np.linalg.norm(q)
def qfrommat(m):
    t = np.trace(m)
    if t > 0: s = np.sqrt(t + 1) * 2; return np.array([(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s])
    i = np.argmax(np.diag(m)); j, k = (i + 1) % 3, (i + 2) % 3
    s = np.sqrt(1 + m[i, i] - m[j, j] - m[k, k]) * 2; q = np.zeros(4); q[i] = 0.25 * s; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    return q
def basis(left, up):
    l = left / np.linalg.norm(left); u = up - l * np.dot(up, l); u /= np.linalg.norm(u); f = np.cross(l, u)
    return np.stack([l, u, f], 1)  # columns
def slerp(p, q, t):
    d = np.dot(p, q)
    if d < 0: q = -q; d = -d
    if d > 0.9995: r = p + t * (q - p); return r / np.linalg.norm(r)
    th = np.arccos(d); return (np.sin((1 - t) * th) * p + np.sin(t * th) * q) / np.sin(th)
def Rm(axis, deg):
    r = np.radians(deg); c, s = np.cos(r), np.sin(r)
    return {'X': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'Y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 'Z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]

# ---------- rig rest pose (model space) ----------
J = json.load(open(a.rig)); N = J['nodes']; byname = {n.get('name'): i for i, n in enumerate(N)}
parent = {}
for i, n in enumerate(N):
    for c in n.get('children', []): parent[c] = i
restL = {n.get('name'): np.array(n.get('rotation', [0, 0, 0, 1]), float) for n in N}
def world(i):
    n = N[i]; q = np.array(n.get('rotation', [0, 0, 0, 1]), float); t = np.array(n.get('translation', [0, 0, 0]), float); s = np.array(n.get('scale', [1, 1, 1]), float)
    if i in parent:
        pq, pt, ps = world(parent[i]); return qmul(pq, q), pt + qrot(pq, t * ps), ps * s
    return q, t, s
RW = {n: world(i) for n, i in byname.items()}  # name -> (world quat, world pos, scale)
def rpos(n): return RW[n][1]

# ---------- BVH ----------
txt = open(a.bvh).read(); hier, motion = txt.split('MOTION')
joints, stack, cur = [], [], None
for tok in re.finditer(r'(ROOT|JOINT|End Site)[ \t]*(\w*)|OFFSET\s+(\S+)\s+(\S+)\s+(\S+)|CHANNELS\s+(\d+)\s+([^\n]+)|(\{)|(\})', hier):
    if tok.group(1):
        name = tok.group(2) if tok.group(1) != 'End Site' else (cur['name'] + '_end')
        j = {'name': name, 'parent': stack[-1] if stack else None, 'ch': [], 'end': tok.group(1) == 'End Site'}; joints.append(j); cur = j
    elif tok.group(3): cur['off'] = np.array([float(tok.group(3)), float(tok.group(4)), float(tok.group(5))])
    elif tok.group(6): cur['ch'] = tok.group(7).split()
    elif tok.group(8): stack.append(len(joints) - 1)
    elif tok.group(9): stack.pop(); cur = joints[stack[-1]] if stack else None
ml = motion.strip().split('\n'); nf = int(ml[0].split()[1]); ft = float(ml[1].split()[2])
data = np.array([[float(x) for x in l.split()] for l in ml[2:2 + nf]])
def fk(fr):
    P, R, k = {}, {}, 0
    for idx, j in enumerate(joints):
        pr = j['parent']; t = j['off'].copy(); rot = np.eye(3)
        for c in j['ch']:
            v = fr[k]; k += 1
            if c.endswith('position'): t['XYZ'.index(c[0])] = v
            else: rot = rot @ Rm(c[0], v)
        if pr is None: R[idx] = rot; P[idx] = t
        else: R[idx] = R[pr] @ rot; P[idx] = P[pr] + R[pr] @ t
    return {joints[i]['name']: P[i] for i in P}
FR = [fk(data[f]) for f in range(nf)]
if a.mirror:  # swap left/right and flip X
    FR = [{(k.replace('_L', '_TMP').replace('_R', '_L').replace('_TMP', '_R')): v * np.array([-1, 1, 1]) for k, v in d.items()} for d in FR]

# BVH frame -> model frame: left = +X, up = +Y, forward = +Z (fixed, from the first frame)
p0 = FR[0]; L0 = p0['UpperLeg_L'] - p0['UpperLeg_R']; L0[1] = 0
B = basis(L0, np.array([0, 1, 0.0]))   # columns: bvh left, up, fwd
M = B.T                                  # bvh vector -> model (x=left,y=up,z=fwd)
# sanity: rig's left is +X?
assert rpos('LeftUpLeg')[0] > rpos('RightUpLeg')[0], 'rig left is not +X'

# ---------- time range / loop cut ----------
t_all = np.arange(nf) * ft
s0 = int((a.start or 0) / ft); s1 = int((a.end / ft) if a.end else nf - 1)
if a.loop:
    # gait cycle from the left foot height: two consecutive minima
    y = np.array([FR[f]['Foot_L'][1] for f in range(nf)]); seg = range(max(s0, int(0.25 * nf)), min(s1, nf - 1))
    mins = [f for f in seg if y[f] <= y[f - 1] and y[f] <= y[f + 1] and y[f] < np.percentile(y, 30)]
    mins = [m for i, m in enumerate(mins) if i == 0 or m - mins[i - 1] > 8]
    if len(mins) >= 2: s0, s1 = mins[0], mins[1]
    else: s0, s1 = 0, nf - 1  # the file is already one cycle
dur = (s1 - s0) * ft
frames = np.linspace(s0, s1, a.frames, endpoint=not a.loop)
hips0 = np.mean([FR[f]['Hips'][1] for f in range(s0, s1 + 1)])
scale = N[byname['Hips']]['translation'][1] / FR[0]['Hips'][1]  # rig cm / bvh cm (hips heights)

def sample(f):
    i = int(np.floor(f)); u = f - i; j = min(i + 1, nf - 1)
    return {k: (FR[i][k] * (1 - u) + FR[j][k] * u) for k in FR[i]}

DIRS = {  # rig bone -> (bvh from, bvh to)
    'LeftShoulder': ('Shoulder_L', 'UpperArm_L'), 'LeftArm': ('UpperArm_L', 'LowerArm_L'), 'LeftForeArm': ('LowerArm_L', 'Hand_L'),
    'RightShoulder': ('Shoulder_R', 'UpperArm_R'), 'RightArm': ('UpperArm_R', 'LowerArm_R'), 'RightForeArm': ('LowerArm_R', 'Hand_R'),
    'LeftUpLeg': ('UpperLeg_L', 'LowerLeg_L'), 'LeftLeg': ('LowerLeg_L', 'Foot_L'), 'LeftFoot': ('Foot_L', 'Toes_L'),
    'RightUpLeg': ('UpperLeg_R', 'LowerLeg_R'), 'RightLeg': ('LowerLeg_R', 'Foot_R'), 'RightFoot': ('Foot_R', 'Toes_R'),
    'neck': ('Neck', 'Head'),
}
ORDER = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
         'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
# rest bases of the rig
rHips = basis(rpos('LeftUpLeg') - rpos('RightUpLeg'), rpos('Spine02') - rpos('Hips'))
rChest = basis(rpos('LeftArm') - rpos('RightArm'), rpos('neck') - rpos('Spine02'))
out = {'name': a.bvh.split('/')[-1], 'dur': float(dur), 'frames': a.frames, 'loop': a.loop, 'rot': {n: [] for n in ORDER}, 'hipsY': []}
for f in frames:
    P = sample(f); P = {k: M @ v for k, v in P.items()}
    W = {}  # new world quats
    # hips: full orientation
    bH = basis(P['UpperLeg_L'] - P['UpperLeg_R'], P['Chest'] - P['Hips'])
    W['Hips'] = qmul(qfrommat(bH @ rHips.T), RW['Hips'][0])
    bC = basis(P['UpperArm_L'] - P['UpperArm_R'], P['Neck'] - P['Chest'])
    wChest = qmul(qfrommat(bC @ rChest.T), RW['Spine02'][0])
    # spine chain: blend hips -> chest in world, expressed through the rig's rest chain
    rel = lambda n: qmul(qinv(RW['Hips'][0]), RW[n][0])
    hipDelta = qmul(W['Hips'], qinv(RW['Hips'][0])); chestDelta = qmul(wChest, qinv(RW['Spine02'][0]))
    for n, t in (('Spine', 1 / 3), ('Spine01', 2 / 3), ('Spine02', 1.0)):
        W[n] = qmul(slerp(hipDelta, chestDelta, t), RW[n][0])
    def local(n):
        pn = N[parent[byname[n]]].get('name'); pw = W.get(pn, RW[pn][0]) if pn in W else None
        return qmul(qinv(pw), W[n])
    for n in ORDER:
        if n in ('Hips', 'Spine', 'Spine01', 'Spine02'): continue
        pn = N[parent[byname[n]]].get('name'); pw = W[pn]
        w0 = qmul(pw, restL[n])
        if n in DIRS:
            fa, fb = DIRS[n]; tgt = P[fb] - P[fa]; d0 = qrot(w0, [0, 1, 0])
            W[n] = qmul(qarc(d0, tgt), w0)
        else: W[n] = w0
    for n in ORDER:
        pi = parent[byname[n]]; pn = N[pi].get('name')
        pw = W[pn] if pn in W else RW[pn][0]
        loc = qmul(qinv(pw), W[n]); d = qmul(qinv(restL[n]), loc); d /= np.linalg.norm(d)
        if out['rot'][n] and np.dot(d, np.array(out['rot'][n][-4:])) < 0: d = -d
        out['rot'][n] += [round(float(x), 4) for x in d]
    out['hipsY'].append(round(float((P['Hips'][1] - (M @ np.array([0, hips0, 0]))[1]) * scale), 2))
json.dump(out, open(a.out, 'w'), separators=(',', ':'))
print(a.out, 'dur', round(dur, 2), 'frames', a.frames, 'range', s0, s1, 'hipsY', min(out['hipsY']), max(out['hipsY']))
