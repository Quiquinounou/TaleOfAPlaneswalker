import trimesh, numpy as np
from PIL import Image
sc=trimesh.load('/tmp/gen/mage_final.glb')
g=list(sc.geometry.values())[0]; m=g.visual.material
a=np.asarray(m.baseColorTexture.convert('RGB')).astype(np.float32)/255
import colorsys
hsv=np.array(Image.fromarray((a*255).astype(np.uint8)).convert('HSV')).astype(np.float32)/255
H,S,V=hsv[...,0],hsv[...,1],hsv[...,2]
red=((H<0.06)|(H>0.92))&(S>0.35)
skin=((H>0.02)&(H<0.12)&(S>0.25)&(V>0.35))
mask=(~red)&(~skin)&(V<0.55)
H2=np.where(mask,0.64,H); S2=np.where(mask,np.maximum(S,0.5),S); V2=np.where(mask,np.clip(0.2+V*1.4,0,0.75),V)
out=Image.fromarray((np.stack([H2,S2,V2],-1)*255).astype(np.uint8),'HSV').convert('RGB')
m.baseColorTexture=out
sc.export('/tmp/gen/mage_final.glb'); print('ok')
