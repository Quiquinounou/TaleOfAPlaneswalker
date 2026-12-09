import os
import sys, shutil
from gradio_client import Client, handle_file
from PIL import Image, ImageDraw
c=Client('trellis-community/TRELLIS', token=os.environ['HF_TOKEN'], verbose=False, httpx_kwargs={'timeout':300})
for name in sys.argv[1:]:
    im=Image.open(f'/tmp/gen/c_{name}.png').convert('RGB'); w,h=im.size
    ImageDraw.Draw(im).rectangle([int(w*0.72),int(h*0.86),w,h],fill='white')
    im.save(f'/tmp/gen/c_{name}_clean.png')
    try:
        c.predict(api_name='/start_session')
        r=c.predict(image=handle_file(f'/tmp/gen/c_{name}_clean.png'), multiimages=[], seed=1, ss_guidance_strength=7.5, ss_sampling_steps=12, slat_guidance_strength=3, slat_sampling_steps=12, multiimage_algo='stochastic', mesh_simplify=0.95, texture_size=1024, api_name='/generate_and_extract_glb')
        shutil.copy(r[1], f'/tmp/gen/{name}.glb'); shutil.copy(r[0]['video'], f'/tmp/gen/{name}_turn.mp4'); print('ok',name)
    except Exception as e: print('ERR',name,str(e)[:300])
