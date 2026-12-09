"""Builds the GitHub Pages site (docs/) from game/: same game, plus what makes it
an installable app (manifest, icons, offline cache). Run after each change: python3 tools/mksite.py"""
import os, shutil, hashlib, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT, SITE = os.path.join(ROOT, 'game'), os.path.join(ROOT, 'docs'), os.path.join(ROOT, 'tools', 'site')
shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(SRC, OUT)
for n in (180, 192, 512): shutil.copy(os.path.join(SITE, f'icon-{n}.png'), OUT)
open(os.path.join(OUT, '.nojekyll'), 'w').close()
json.dump({
  'name': 'Tale of a Planeswalker', 'short_name': 'Planeswalker', 'lang': 'fr',
  'start_url': './', 'scope': './', 'display': 'fullscreen', 'orientation': 'landscape',
  'background_color': '#05060c', 'theme_color': '#05060c',
  'icons': [{'src': f'icon-{n}.png', 'sizes': f'{n}x{n}', 'type': 'image/png', 'purpose': 'any maskable' if n == 512 else 'any'} for n in (192, 512)],
}, open(os.path.join(OUT, 'manifest.webmanifest'), 'w'), ensure_ascii=False, indent=1)
# cache version = hash of the game files, so every change reaches installed apps
h = hashlib.sha1()
for d, _, fs in sorted(os.walk(SRC)):
  for f in sorted(fs): h.update(open(os.path.join(d, f), 'rb').read())
ver = h.hexdigest()[:10]
open(os.path.join(OUT, 'sw.js'), 'w').write(f'''// network first (always the latest version when online), cache as fallback (offline)
const C = 'tap-{ver}';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;
  e.respondWith(fetch(e.request).then(r => {{ if (r.ok) {{ const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }} return r; }}).catch(() => caches.match(e.request)));
}});
''')
p = os.path.join(OUT, 'index.html'); s = open(p, encoding='utf-8').read()
head = '''<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Planeswalker">
<meta name="theme-color" content="#05060c">
'''
tail = '''<script>
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
// Android: go full screen on the first touch
addEventListener('pointerdown', () => { const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen && matchMedia('(pointer:coarse)').matches) d.requestFullscreen().catch(() => {}); }, { once: true });
</script>
'''
assert '</head>' in s or '<style>' in s
s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + head, 1)
s = s.replace('</body>', tail + '</body>', 1) if '</body>' in s else s + tail
open(p, 'w', encoding='utf-8').write(s)
print('docs/ built, cache', ver)
