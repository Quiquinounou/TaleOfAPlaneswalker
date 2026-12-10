"""Voice every dialogue line of game.js for the characters Quentin validated.
Free and local: Kokoro (kokoro-onnx) and Piper. Lines are keyed by a hash of their text, same hash as in game.js (vkey).
Usage: voices.py VOIX_DIR  (VOIX_DIR holds kok/ and models/ with the downloaded weights)"""
import re, sys, os, subprocess, soundfile as sf
VD = sys.argv[1]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'game', 'vo'); os.makedirs(OUT, exist_ok=True)
from kokoro_onnx import Kokoro
K = Kokoro(f'{VD}/kok/kokoro-v1.0.onnx', f'{VD}/kok/voices-v1.0.bin')
def vkey(s):  # djb2 over UTF-16 code units, like game.js
    h = 5381
    for ch in s.encode('utf-16-le').hex() and [int.from_bytes(s.encode('utf-16-le')[i:i+2], 'little') for i in range(0, len(s.encode('utf-16-le')), 2)]:
        h = ((h * 33) ^ ch) & 0xffffffff
    return format(h, '08x')
def kok(txt, out, voice, speed):
    v = sum(K.get_voice_style(n) * w for n, w in voice); s, sr = K.create(txt, voice=v, speed=speed, lang='fr-fr'); sf.write(out, s, sr)
def pip(txt, out, model, spk=None, ls=1.0):
    cmd = ['python3', '-m', 'piper', '-m', f'{VD}/models/{model}.onnx', '-f', out, '--length-scale', str(ls)] + (['-s', str(spk)] if spk is not None else [])
    subprocess.run(cmd, input=txt.encode(), capture_output=True)
VOICES = {  # validated 10/12 by Quentin
    'danitha': (lambda t, o: kok(t, o, (('ff_siwis', 0.7), ('af_bella', 0.3)), 1.0), 'loudnorm=I=-16:TP=-1.5'),
    'jaya': (lambda t, o: kok(t, o, (('ff_siwis', 0.6), ('af_sarah', 0.4)), 0.9), 'rubberband=pitch=0.8909:formant=preserved,loudnorm=I=-16:TP=-1.5'),
    'aron': (lambda t, o: pip(t, o, 'fr_FR-gilles-low', None, 1.1), 'rubberband=pitch=0.8909,lowpass=f=3200,acrusher=bits=12:mix=0.15,aecho=0.8:0.6:60|120:0.35|0.2,loudnorm=I=-16:TP=-1.5'),
}
src = open(os.path.join(ROOT, 'game', 'game.js'), encoding='utf-8').read()
lines = re.findall(r"\['(danitha|jaya|aron|me)', '((?:[^'\\]|\\.)*)'\]", src)
n = 0
for who, raw in lines:
    if who not in VOICES: continue
    text = raw.replace("\\'", "'")
    spoken = re.sub(r'\{name\}[,…]?\s*', '', text).strip()
    dst = os.path.join(OUT, f'{who}_{vkey(text)}.mp3')
    if os.path.exists(dst): continue
    make, af = VOICES[who]; tmp = dst + '.wav'; make(spoken, tmp)
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', tmp, '-af', af, '-ac', '1', '-b:a', '80k', dst]); os.remove(tmp); n += 1
print('voiced', n, 'lines ->', OUT)
