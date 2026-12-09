import os, sys, json, shutil
from gradio_client import Client
from PIL import Image
c=Client('black-forest-labs/FLUX.1-schnell', token=os.environ['HF_TOKEN'], verbose=False)
BASE=', hand-painted textures with visible brush strokes, Arcane art style, painterly game character concept art, full body visible including feet, centered, plain pure white background, no shadow on the ground, no text, no signature'
P=json.load(open(sys.argv[1]))
for name,prompt,seed,w,h in P:
    try:
        r=c.predict(prompt=prompt+BASE, seed=seed, randomize_seed=False, width=w, height=h, num_inference_steps=4, api_name='/infer')
        Image.open(r[0]).convert('RGB').save(f'/tmp/gen/{name}.png'); print('ok',name)
    except Exception as e: print('ERR',name,str(e)[:200])
