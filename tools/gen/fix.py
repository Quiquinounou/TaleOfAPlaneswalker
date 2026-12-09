import trimesh, sys, numpy as np
from PIL import Image, ImageEnhance
for name in sys.argv[1:]:
    sc=trimesh.load(f'/tmp/gen/{name}_clean.glb')
    for k,g in sc.geometry.items():
        H=g.extents[1]; ymin=g.bounds[0][1]
        fy=g.vertices[g.faces][:,:,1].max(1)
        n=g.face_normals
        # thin bottom slab: faces entirely in bottom 2.5% and mostly horizontal
        bad=(fy < ymin+H*0.025) & (np.abs(n[:,1])>0.6)
        print(name,'removed bottom faces',bad.sum())
        g.update_faces(~bad); g.remove_unreferenced_vertices()
        m=g.visual.material; im=m.baseColorTexture.convert('RGB')
        a=np.asarray(im).astype(np.float32)/255.0
        a=np.power(a,0.72)  # lift darks
        im=Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8))
        im=ImageEnhance.Color(im).enhance(1.35)
        m.baseColorTexture=im
        m.metallicFactor=0.0; m.roughnessFactor=0.85; m.metallicRoughnessTexture=None
    sc.export(f'/tmp/gen/{name}_final.glb')
