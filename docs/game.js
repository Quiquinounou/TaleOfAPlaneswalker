import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// =====================================================================
// Base
// =====================================================================
const $ = id => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
if (TOUCH) document.body.classList.add('touch');
const LOW = TOUCH;
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const COL = { W: '#fff1c2', U: '#4fb4ff', B: '#a77bff', R: '#ff6a2a', G: '#46d17a' };
const NAMES = { W: 'Blanc', U: 'Bleu', B: 'Noir', R: 'Rouge', G: 'Vert' };

$('ctrlHint').textContent = TOUCH
  ? 'Joystick à gauche · cartes de sort en bas · gros bouton : trait d\'étincelle'
  : 'ZQSD / WASD bouger · clic gauche : trait · 1-4 : sorts · Espace : esquive · F / G / R : capacités de planeswalker · E : lier une terre';

// ---------------- the player's planeswalker ----------------
const PORTRAITS = { F: [0, 1, 2, 3, 4, 5].map(i => `img/pw_${i}.jpg`), H: [6, 7, 8, 9, 10, 11].map(i => `img/pw_${i}.jpg`) };
const SPARKS = [['Or', '#ffd98a'], ['Blanc', COL.W], ['Bleu', COL.U], ['Noir', COL.B], ['Rouge', COL.R], ['Vert', COL.G]];
const NAME_IDEAS = { F: ['Aelis', 'Maëlis', 'Orla', 'Séraphe', 'Isveyn', 'Lyra', 'Nayeli', 'Tamsin'], H: ['Corvin', 'Tarek', 'Kaelen', 'Varen', 'Édric', 'Soren', 'Malik', 'Ivo'] };
const hero = (() => { try { const h = JSON.parse(localStorage.getItem('tap_hero')); if (h && h.name) return h; } catch (e) {} return { name: '', sex: 'F', face: 0, spark: '#ffd98a' }; })();
const heroPortrait = () => PORTRAITS[hero.sex][hero.face] || PORTRAITS.F[0];
function openCreator(onDone) {
  const box = $('creator'); box.classList.remove('hidden'); $('title').classList.add('hidden');
  if (!hero.name) hero.name = NAME_IDEAS[hero.sex][Math.floor(Math.random() * 8)];
  const draw = () => {
    box.innerHTML = `<div class="cw"><div class="cl">
      <h2>Ton planeswalker</h2>
      <label>Nom<div class="nmrow"><input id="cName" maxlength="18" value="${hero.name.replace(/"/g, '')}"><button id="cDice" title="Un autre nom">🎲</button></div></label>
      <label>Sexe</label><div class="seg">${[['F', 'Femme'], ['H', 'Homme']].map(([k, t]) => `<button data-sex="${k}" class="${hero.sex === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label>Visage</label><div class="faces">${PORTRAITS[hero.sex].map((src, i) => `<button data-face="${i}" class="${hero.face === i ? 'on' : ''}"><img src="${src}" alt=""></button>`).join('')}</div>
      <label>Couleur de l'étincelle</label><div class="sparks">${SPARKS.map(([t, c]) => `<button data-spark="${c}" title="${t}" style="--sc:${c}" class="${hero.spark === c ? 'on' : ''}"></button>`).join('')}</div>
    </div><div class="cr">${pwCardHTML(true)}<button class="btn" id="cGo">Commencer l'aventure</button></div></div>`;
    $('cName').addEventListener('input', e => { hero.name = e.target.value.trim(); box.querySelector('.pwc .pn').textContent = hero.name || '…'; });
    $('cDice').onclick = () => { hero.name = NAME_IDEAS[hero.sex].filter(n => n !== hero.name)[Math.floor(Math.random() * 7)]; draw(); };
    box.querySelectorAll('[data-sex]').forEach(b => b.onclick = () => { if (hero.sex !== b.dataset.sex) { hero.sex = b.dataset.sex; hero.name = NAME_IDEAS[hero.sex][Math.floor(Math.random() * 8)]; } draw(); });
    box.querySelectorAll('[data-face]').forEach(b => b.onclick = () => { hero.face = +b.dataset.face; draw(); });
    box.querySelectorAll('[data-spark]').forEach(b => b.onclick = () => { hero.spark = b.dataset.spark; draw(); });
    $('cGo').onclick = () => {
      if (!hero.name) hero.name = NAME_IDEAS[hero.sex][0];
      try { localStorage.setItem('tap_hero', JSON.stringify(hero)); } catch (e) {}
      box.classList.add('hidden'); onDone();
    };
  };
  draw();
}
// planeswalker card: big version for the creator, compact one in the HUD
const PW_ABIL = [
  { k: '+1', key: 'F', name: 'Étincelle vagabonde', txt: 'Récupère 1 mana de chaque couleur, bouclier 2 s. Recharge 10 s.' },
  { k: '−3', key: 'G', name: 'Pas planaire', txt: 'Te téléporte vers la visée (10 m) ; une onde d\'étincelle inflige 60 dégâts à l\'arrivée.' },
  { k: '−8', key: 'R', name: 'Fracture d\'étincelle', txt: 'Les cinq couleurs explosent autour de toi : 140 dégâts.' },
];
function pwCardHTML(big) {
  return `<div class="pwc ${big ? 'big' : ''}" style="--sc:${hero.spark}">
    <div class="ph"><img src="${heroPortrait()}" alt=""><div class="loy" id="${big ? '' : 'pwLoy'}">3</div></div>
    <div class="pb"><div class="pn">${hero.name || '…'}</div><div class="pt">Planeswalker légendaire</div>
    ${PW_ABIL.map((a, i) => `<div class="ab" data-ab="${i}"><b>${a.k}</b><span><em>${a.name}</em>${big ? `<small>${a.txt}</small>` : ''}</span>${big ? '' : `<kbd>${a.key}</kbd><i class="cd"></i>`}</div>`).join('')}</div></div>`;
}

// ---------------- intro cinematic: painted panels, slow camera moves, captions ----------------
const CINE = [
  { img: 'img/cine_1.jpg', kb: 'in', d: 6.5, txt: 'Dominaria. Des siècles de guerres… et elle tient encore debout.' },
  { img: 'img/cine_2.jpg', kb: 'left', d: 7.5, txt: 'Toi, tu n\'étais qu\'un élève de Tolaria Ouest. Des examens, Raff qui parlait trop… et Rona, qui ne souriait jamais.' },
  { img: 'img/cine_3.jpg', kb: 'shake', d: 7, txt: 'Cette nuit-là, ils n\'ont même pas eu à forcer les portes. Quelqu\'un leur avait ouvert. Rona.' },
  { img: 'img/cine_4.jpg', kb: 'out', d: 6.5, txt: 'Et sous les flammes, cette huile noire. Elle bougeait toute seule.' },
  { img: 'img/cine_5.jpg', kb: 'in', d: 7, txt: 'Tu aurais dû mourir là. Quelque chose en toi a refusé.', hero: true },
  { img: 'img/cine_6.jpg', kb: 'right', d: 6.5, txt: 'Ton étincelle. D\'un coup, il n\'y avait plus un monde. Il y en avait mille.' },
];
let cineTimers = [];
function playCine(onDone) {
  const box = $('cine'); box.innerHTML = ''; box.classList.remove('hidden');
  const stage = document.createElement('div'); stage.className = 'stage'; box.appendChild(stage);
  const cap = document.createElement('div'); cap.className = 'cap'; box.appendChild(cap);
  const skip = document.createElement('button'); skip.className = 'skip'; skip.textContent = 'Passer ▸'; box.appendChild(skip);
  let done = false;
  const finish = () => {
    if (done) return; done = true; cineTimers.forEach(clearTimeout); cineTimers = [];
    removeEventListener('keydown', onKey);
    try { localStorage.setItem('tap_cine', '1'); } catch (e) {}
    box.classList.add('out'); setTimeout(() => { box.classList.add('hidden'); box.classList.remove('out'); box.innerHTML = ''; }, 900);
    onDone && onDone();
  };
  const onKey = e => { if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); finish(); } };
  addEventListener('keydown', onKey); skip.onclick = finish;
  let t = 0.3;
  CINE.forEach((sh, i) => {
    cineTimers.push(setTimeout(() => {
      const d = document.createElement('div'); d.className = 'shot kb-' + sh.kb; d.style.backgroundImage = `url(${sh.img})`; d.style.animationDuration = `${sh.d + 1.2}s, 1.1s`;
      if (sh.hero) d.innerHTML = `<div class="heroP" style="--sc:${hero.spark}"><img src="${heroPortrait()}" alt=""></div>`;
      stage.appendChild(d); while (stage.children.length > 2) stage.firstChild.remove();
      cap.classList.remove('on'); setTimeout(() => { cap.textContent = sh.txt; cap.classList.add('on'); }, 450);
    }, t * 1000));
    t += sh.d;
  });
  cineTimers.push(setTimeout(() => {
    cap.classList.remove('on');
    const tc = document.createElement('div'); tc.className = 'tcard'; tc.style.setProperty('--sc', hero.spark);
    tc.innerHTML = `<div class="sp"></div><div class="n">${(hero.name || 'Planeswalker').replace(/</g, '')}</div><div class="r">Planeswalker</div><div class="t">Tale of a Planeswalker · Plan I : Dominaria</div>`;
    box.appendChild(tc);
  }, t * 1000));
  cineTimers.push(setTimeout(finish, (t + 4.6) * 1000));
}

// ---------------- sound: WebAudio effects + streamed music (validated by Quentin, credits in the README) ----------------
const AUD = (() => {
  let ctx = null, master, sfxBus, musBus; const buf = {}, last = {};
  // only the sounds Quentin validated are shipped (snd/); the others stay silent until validated
  const SFX = ['trait', 'frappe', 'tornade', 'dragon', 'sacre', 'charge', 'soin', 'corail', 'pioche', 'bouclier', 'enchant', 'saga', 'tp', 'ultime', 'esquive', 'touche', 'mort', 'blesse', 'lien', 'recomp', 'bossrugit', 'bosscoup', 'precheur', 'rampant'];
  const vol = (() => { try { const v = JSON.parse(localStorage.getItem('tap_vol')); if (v) return v; } catch (e) {} return { mus: 0.55, sfx: 0.8 }; })();
  const tracks = {}; let curTrack = null;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
    musBus = ctx.createGain(); musBus.gain.value = vol.mus; musBus.connect(master);
    for (const n of SFX) fetch('snd/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : null).then(a => a && ctx.decodeAudioData(a)).then(b => { if (b) buf[n] = b; }).catch(() => {});
    for (const n of ['titre', 'explo', 'sombre', 'boss']) {
      const el = new Audio('mus/' + n + '.mp3'); el.loop = true; el.preload = n === 'titre' ? 'auto' : 'none'; el.crossOrigin = 'anonymous';
      const src = ctx.createMediaElementSource(el), g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(musBus);
      tracks[n] = { el, g };
    }
    if (wanted) music(wanted);
  }
  let wanted = null;
  function music(n) {
    wanted = n; if (!ctx || curTrack === n) return;
    const t = ctx.currentTime;
    for (const k in tracks) {
      const T = tracks[k]; T.g.gain.cancelScheduledValues(t); T.g.gain.setValueAtTime(T.g.gain.value, t);
      if (k === n) { if (T.el.paused) { T.el.play().catch(() => {}); } T.g.gain.linearRampToValueAtTime(1, t + 2.5); }
      else { T.g.gain.linearRampToValueAtTime(0, t + 2.5); setTimeout(() => { if (curTrack !== k && !T.el.paused) T.el.pause(); }, 2700); }
    }
    curTrack = n;
  }
  // play(name, volume, world position or null, min gap between two plays in s)
  function play(n, v = 1, pos = null, gap = 0.05) {
    if (!ctx || !buf[n]) return;
    const now = ctx.currentTime; if (last[n] && now - last[n] < gap) return; last[n] = now;
    let g = v;
    if (pos && typeof P !== 'undefined') { const d = Math.hypot(pos.x - P.pos.x, pos.z - P.pos.z); g *= Math.max(0, 1 - d / 45); if (g < 0.02) return; }
    const s = ctx.createBufferSource(); s.buffer = buf[n]; s.playbackRate.value = 0.94 + Math.random() * 0.12;
    const gn = ctx.createGain(); gn.gain.value = g; s.connect(gn); gn.connect(sfxBus); s.start();
  }
  function setVol(k, v) { vol[k] = v; try { localStorage.setItem('tap_vol', JSON.stringify(vol)); } catch (e) {} if (k === 'mus' && musBus) musBus.gain.value = v; if (k === 'sfx' && sfxBus) sfxBus.gain.value = v; }
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, init, { passive: true }));
  return { init, music, play, setVol, vol };
})();
const sfx = AUD.play;

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const FOG_COLOR = new THREE.Color('#d6c3a0');
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0078);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.3, 1200);

// ---- Generated 3D models (concept peint -> TRELLIS)
const GLB = {}, CLIPS = {};
{
  const gl = new GLTFLoader();
  // models are shipped as glTF JSON (embedded base64 buffer); rebuild a GLB in memory so no data: URL fetch is needed
  const load = async (k, url) => {
    try {
      const js = await (await fetch(url)).json();
      const b64 = js.buffers[0].uri.split(',')[1]; delete js.buffers[0].uri;
      const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
      let jb = new TextEncoder().encode(JSON.stringify(js)); const jpad = (4 - jb.length % 4) % 4;
      const bpad = (4 - bin.length % 4) % 4;
      const total = 12 + 8 + jb.length + jpad + 8 + bin.length + bpad;
      const out = new Uint8Array(total), dv = new DataView(out.buffer); let o = 0;
      dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true); o = 12;
      dv.setUint32(o, jb.length + jpad, true); dv.setUint32(o + 4, 0x4E4F534A, true); out.set(jb, o + 8); out.fill(0x20, o + 8 + jb.length, o + 8 + jb.length + jpad); o += 8 + jb.length + jpad;
      dv.setUint32(o, bin.length + bpad, true); dv.setUint32(o + 4, 0x004E4942, true); out.set(bin, o + 8);
      // force <img>-based texture decoding (blob: images are allowed, blob: fetches may not be)
      const cib = window.createImageBitmap; window.createImageBitmap = undefined;
      try { GLB[k] = await gl.parseAsync(out.buffer, ''); } finally { window.createImageBitmap = cib; }
    } catch (e) { console.warn('model', k, e); $('loading').textContent = 'Modèle ' + k + ' indisponible : ' + e.message; }
  };
  $('startBtn').disabled = true; $('loading').textContent = 'Chargement des modèles…';
  await Promise.all([load('rampant', 'models/rampant.gltf.json'), load('heroF', 'models/hero_f.gltf.json'), load('heroH', 'models/hero_h.gltf.json'), load('precheur', 'models/precheur.gltf.json'), load('aron', 'models/aron.gltf.json'), load('npcDanitha', 'models/npc_danitha_rig.gltf.json'), load('npcJaya', 'models/npc_jaya_rig.gltf.json'), load('decoTour', 'models/deco_tour.gltf.json'), load('decoRuines', 'models/deco_ruines.gltf.json'), load('decoBanniere', 'models/deco_banniere.gltf.json'), load('decoMur', 'models/deco_mur.gltf.json'), load('decoMurRuine', 'models/deco_murruine.gltf.json'), load('decoPorte', 'models/deco_porte.gltf.json'), load('decoAutel', 'models/deco_autel.gltf.json'), load('decoCharrette', 'models/deco_charrette.gltf.json')]);
  // motion capture (Bandai Namco Research Motion Dataset, CC BY-NC 4.0), retargeted per rig by tools/bvh_retarget.py
  const ANIMS = { hero_f: ['run', 'walk', 'dash', 'cast'], hero_h: ['run', 'walk', 'dash', 'cast'], precheur: ['walk'], aron: ['walk', 'run', 'slam'] };
  await Promise.all(Object.entries(ANIMS).flatMap(([rig, list]) => list.map(async n => { try { (CLIPS[rig] = CLIPS[rig] || {})[n] = await (await fetch(`anim/${rig}_${n}.json`)).json(); } catch (e) { console.warn('anim', rig, n); } })));
  $('startBtn').disabled = false;
}
function prepModel(gltf, targetH, byLength) {
  const root = gltf.scene.clone();
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = targetH / (byLength ? Math.max(size.x, size.z) : size.y);
  const wrap = new THREE.Group(); root.position.set(-c.x, -box.min.y, -c.z); wrap.add(root); wrap.scale.setScalar(k);
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.metalness = 0; o.material.roughness = 0.8; } });
  return wrap;
}

// =====================================================================
// Terrain function
// =====================================================================
function hash(x, z) { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }

const WATER_Y = -1.15;
const LAKE = { x: 62, z: -8, r: 19 };
const ISLET = { x: 55, z: -3, r: 8, bx: 37, bz: 11 }; // the Island land sits on an islet, reached by a sandbar from the north-west shore
function distSeg(x, z, ax, az, bx, bz) { const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); return Math.hypot(x - ax - vx * t, z - az - vz * t); }
const ARENA = { x: 0, z: -60, r: 17 };
const SPAWN = { x: 0, z: 56 };
const BOUND = 93;
const GOLEM = { x: 36, z: 44, rot: -0.78 };
const LANDS = [
  { id: 'R', name: 'Montagne', x: -10, z: 64, linked: true },
  { id: 'W', name: 'Plaine', x: -58, z: 6, linked: false },
  { id: 'U', name: 'Île', x: 55, z: -3, linked: false },
];

function H(x, z) {
  let h = (fbm(x * 0.017, z * 0.017, 5) - 0.5) * 10;
  h += (fbm(x * 0.07 + 40, z * 0.07, 3) - 0.5) * 1.4;
  const d = Math.hypot(x, z);
  const rim = sstep(82, 130, d);
  h += rim * rim * 42 * (0.55 + 0.9 * fbm(x * 0.028 + 9, z * 0.028, 3));
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  const tl = 1 - sstep(LAKE.r - 7, LAKE.r + 9, dl);
  h = lerp(h, -3.4, tl);
  const di = Math.hypot(x - ISLET.x, z - ISLET.z);
  h = lerp(h, 0.9 + (fbm(x * 0.2, z * 0.2, 2) - 0.5) * 0.8, 1 - sstep(ISLET.r - 2, ISLET.r + 2.5, di));
  h = Math.max(h, lerp(h, -0.55 + (fbm(x * 0.3 + 7, z * 0.3, 2) - 0.5) * 0.3, 1 - sstep(1.6, 3.4, distSeg(x, z, ISLET.x, ISLET.z, ISLET.bx, ISLET.bz))));
  const da = Math.hypot(x - ARENA.x, z - ARENA.z);
  const ta = 1 - sstep(ARENA.r + 1, ARENA.r + 12, da);
  h = lerp(h, 2.4, ta);
  for (const L of LANDS) { const t = 1 - sstep(4, 11, Math.hypot(x - L.x, z - L.z)); h = lerp(h, h * 0.4 + 0.6, t * 0.8); }
  const ts = 1 - sstep(4, 14, Math.hypot(x - SPAWN.x, z - SPAWN.z)); h = lerp(h, 0.5, ts * 0.7);
  return h;
}
const groundY = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 9 ? Math.max(H(x, z), WATER_Y) : H(x, z);

// =====================================================================
// Shared textures
// =====================================================================
function brushTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, l = rnd(8, 34), a = rnd(-0.5, 0.5) + 0.6;
    const v = Math.floor(rnd(195, 255));
    g.strokeStyle = `rgba(${v},${v},${v},${rnd(0.25, 0.6)})`; g.lineWidth = rnd(2, 7); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    // wrap
    g.beginPath(); g.moveTo(x - 512, y); g.lineTo(x - 512 + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    g.beginPath(); g.moveTo(x, y - 512); g.lineTo(x + Math.cos(a) * l, y - 512 + Math.sin(a) * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}
const BRUSH = brushTexture();
const TEX = {};
{
  const tl = new THREE.TextureLoader();
  for (const k of ['grass', 'stone', 'cobble', 'oil', 'rock', 'rust']) {
    const t = tl.load(`img/tex_${k}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; TEX[k] = t;
  }
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture();
function glowSprite(color, size, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}

// =====================================================================
// Sky + painted backdrop
// =====================================================================
const SUN_DIR = new V3(-0.72, 0.46, 0.3).normalize();
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { uSun: { value: SUN_DIR }, uTop: { value: new THREE.Color('#5d8fc9') }, uHor: { value: new THREE.Color('#f4d6a4') }, uSunC: { value: new THREE.Color('#fff0c8') } },
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `uniform vec3 uSun,uTop,uHor,uSunC; varying vec3 vD;
  void main(){ float y = clamp(vD.y,-0.2,1.0); vec3 c = mix(uHor, uTop, pow(clamp(y,0.0,1.0),0.55));
    float s = max(dot(normalize(vD),uSun),0.0); c += uSunC*pow(s,8.0)*0.55 + uSunC*pow(s,300.0)*3.0;
    if(y<0.0) c = mix(c, uHor*0.9, clamp(-y*6.0,0.0,1.0));
    gl_FragColor = vec4(c,1.0);} `
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
scene.add(sky);

const texLoader = new THREE.TextureLoader();
const backTex = texLoader.load('img/backdrop.jpg');
backTex.colorSpace = THREE.SRGBColorSpace; backTex.wrapS = THREE.MirroredRepeatWrapping; backTex.repeat.set(4, 1);
const backMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
  uniforms: { uTex: { value: backTex }, uFog: { value: FOG_COLOR } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `uniform sampler2D uTex; uniform vec3 uFog; varying vec2 vUv;
   void main(){ vec2 uv = vec2(vUv.x*4.0, vUv.y); vec3 c = texture2D(uTex, uv).rgb;
     c = mix(uFog, c, smoothstep(0.02,0.32,vUv.y));
     float a = (1.0 - smoothstep(0.86, 1.0, vUv.y));
     gl_FragColor = vec4(c*1.04, a);} `
});
const backdrop = new THREE.Mesh(new THREE.CylinderGeometry(640, 640, 520, 64, 1, true), backMat);
backdrop.position.y = 70;
scene.add(backdrop);

// =====================================================================
// Lights
// =====================================================================
const hemi = new THREE.HemisphereLight('#ffe6c0', '#5a6e40', 0.55); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd09a', 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 220;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);

// Environment map from the sky (gives metals/oil their sheen)
const pmrem = new THREE.PMREMGenerator(renderer);
{
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat));
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: '#5a5a3a' }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -30; envScene.add(gnd);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
}

// =====================================================================
// Terrain mesh
// =====================================================================
const SIZE = 330, SEG = LOW ? 150 : 230;
const OILU = { mask: { value: null }, sunV: { value: new THREE.Vector3() }, time: { value: 0 } };
{
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, H(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3), spl = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), t = new THREE.Color();
  const G1 = new THREE.Color('#548a2c'), G2 = new THREE.Color('#86b445'), G3 = new THREE.Color('#b4b454'),
    ROCK = new THREE.Color('#857a6c'), ROCK2 = new THREE.Color('#9c8f7a'), SAND = new THREE.Color('#c2ad7d'), WET = new THREE.Color('#5e5a44'),
    OIL = new THREE.Color('#2a2430'), WHEAT = new THREE.Color('#d2b764'), BLUEG = new THREE.Color('#6f8f7a');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n1 = fbm(x * 0.05, z * 0.05, 3), n2 = fbm(x * 0.21 + 7, z * 0.21, 2);
    c.copy(G1).lerp(G2, n1).lerp(G3, sstep(0.55, 0.85, n2) * 0.6);
    const slope = 1 - nor.getY(i);
    // plains golden tint
    const dp = Math.hypot(x - LANDS[1].x, z - LANDS[1].z); c.lerp(WHEAT, (1 - sstep(10, 34, dp)) * 0.55 * (0.6 + n2 * 0.6));
    // island bluish
    const du = Math.hypot(x - LANDS[2].x, z - LANDS[2].z); c.lerp(BLUEG, (1 - sstep(6, 22, du)) * 0.35);
    // sand / wet near lake
    const dlk = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (y < 0.3 && dlk < LAKE.r + 12) c.lerp(SAND, sstep(0.3, -0.5, y) * 0.85 * (1 - sstep(LAKE.r + 4, LAKE.r + 12, dlk)));
    const inLake = dlk < LAKE.r + 9;
    if (y < WATER_Y + 0.1 && inLake) c.lerp(WET, 0.6);
    // rocks on slopes & heights
    t.copy(ROCK).lerp(ROCK2, n2);
    c.lerp(t, sstep(0.18, 0.38, slope));
    c.lerp(t, sstep(14, 30, y) * 0.8);
    // oil corruption near arena
    const da = Math.hypot(x - ARENA.x, z - ARENA.z);
    const oil = (1 - sstep(ARENA.r - 4, ARENA.r + 26, da + (n1 - 0.5) * 18));
    c.lerp(OIL, oil * 0.85);
    // darker far rim, painterly variation
    c.multiplyScalar(1.08 + n2 * 0.2);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    // painted-texture weights: grass where it is meadow, oil near the arena
    const sandK = (y < 0.3 && dlk < LAKE.r + 12) ? sstep(0.3, -0.5, y) * (1 - sstep(LAKE.r + 4, LAKE.r + 12, dlk)) : 0;
    const rockK = Math.max(sstep(0.18, 0.38, slope), sstep(14, 30, y) * 0.8);
    const wheatK = (1 - sstep(10, 34, dp)) * 0.5;
    spl[i * 3] = clamp((1 - rockK) * (1 - sandK) * (1 - oil) * (1 - wheatK) * (y < WATER_Y + 0.1 && inLake ? 0 : 1), 0, 1) * 0.92;
    spl[i * 3 + 1] = clamp(oil * 1.15 - 0.1, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSpl', new THREE.BufferAttribute(spl, 3));
  const tb = BRUSH.clone(); tb.needsUpdate = true; tb.repeat.set(70, 70);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tb, roughness: 0.97, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.tGrass = { value: TEX.grass }; sh.uniforms.tOil = { value: TEX.oil }; sh.uniforms.tOilMask = OILU.mask; sh.uniforms.uSunV = OILU.sunV; sh.uniforms.uOT = OILU.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSpl; varying vec3 vSpl;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpl = aSpl; vOilW = (modelMatrix * vec4(position, 1.0)).xyz;')
      .replace('varying vec3 vSpl;', 'varying vec3 vSpl; varying vec3 vOilW;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrass, tOil, tOilMask; uniform vec3 uSunV; uniform float uOT; varying vec3 vSpl; varying vec3 vOilW;\nfloat oh(vec2 p){ return sin(p.x*1.7+uOT*0.9)*0.5 + sin(p.y*2.1-uOT*0.7)*0.5 + sin((p.x+p.y)*3.3+uOT*1.3)*0.25 + sin((p.x-p.y)*5.1-uOT*1.7)*0.12; }')
      .replace('#include <color_fragment>', `
        vec3 baseC = diffuseColor.rgb * vColor;
        vec2 bu = vMapUv / 70.0;
        vec3 g = mix(texture2D(tGrass, bu * 95.0).rgb, texture2D(tGrass, vec2(bu.y, -bu.x) * 31.0 + 0.37).rgb, 0.38);
        float lum = max(dot(vColor, vec3(0.299,0.587,0.114)), 0.05);
        vec3 gT = g * mix(vec3(1.0), vColor / lum * 0.62, 0.4) * 1.1;
        vec3 o = texture2D(tOil, bu * 55.0).rgb * vec3(0.5, 0.47, 0.56);
        vec3 cc = mix(baseC, gT, vSpl.x);
        cc = mix(cc, o, vSpl.y);
        diffuseColor.rgb = cc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, vSpl.y * 0.8);')
      .replace('#include <opaque_fragment>', `
        {
          float om = texture2D(tOilMask, vMapUv / 70.0).r;
          if (om > 0.003) {
            vec2 p = vOilW.xz; float e = 0.08;
            vec3 dn = vec3(oh(p - vec2(e,0.0)) - oh(p + vec2(e,0.0)), 4.0, oh(p - vec2(0.0,e)) - oh(p + vec2(0.0,e)));
            vec3 Nv = normalize(normal + mat3(viewMatrix) * vec3(dn.x, 0.0, dn.z) * 0.25);
            vec3 V = normalize(vViewPosition);
            float nv = max(dot(Nv, V), 0.0); float fr = pow(1.0 - nv, 3.0);
            vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + nv * 2.0 + oh(p * 0.35) * 0.25 + uOT * 0.02));
            vec3 Rr = reflect(-V, Nv); float sp = max(dot(Rr, uSunV), 0.0);
            vec3 oc = vec3(0.006, 0.005, 0.009) + film * (0.01 + fr * 0.35) + film * pow(sp, 12.0) * 0.12 + vec3(1.0, 0.96, 0.9) * pow(sp, 160.0) * 2.5;
            float rim = smoothstep(0.3, 0.45, om) * (1.0 - smoothstep(0.45, 0.75, om));
            oc += film * rim * 0.12;
            outgoingLight = mix(outgoingLight, oc, smoothstep(0.3, 0.5, om));
          }
        }
        #include <opaque_fragment>`);
  };
  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  scene.add(terrain);
}

// =====================================================================
// Water
// =====================================================================
const waterMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uSun: { value: SUN_DIR }, uDeep: { value: new THREE.Color('#1d4a63') }, uShal: { value: new THREE.Color('#6eb0b6') }, uSky: { value: new THREE.Color('#f7dcaa') }, uFog: { value: FOG_COLOR }, uFogD: { value: 0.0078 }, uC: { value: new THREE.Vector2(LAKE.x, LAKE.z) }, uI: { value: new THREE.Vector4(ISLET.x, ISLET.z, ISLET.bx, ISLET.bz) } },
  vertexShader: `varying vec3 vW; varying float vFogDepth; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vFogDepth = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime,uFogD; uniform vec3 uSun,uDeep,uShal,uSky,uFog; uniform vec2 uC; uniform vec4 uI; varying vec3 vW; varying float vFogDepth;
  float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x), mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x), f.y); }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 v=b-a; float t=clamp(dot(p-a,v)/dot(v,v),0.0,1.0); return length(p-a-v*t); }
  float h(vec2 p){ return sin(p.x*0.9+uTime*1.3)*0.5 + sin(p.y*1.1-uTime*1.1)*0.5 + sin((p.x+p.y)*2.3+uTime*2.1)*0.25 + sin((p.x-p.y)*3.7-uTime*2.7)*0.12; }
  void main(){
    vec2 p = vW.xz;
    float e = 0.05; vec3 n = normalize(vec3(h(p-vec2(e,0.0))-h(p+vec2(e,0.0)), 6.0, h(p-vec2(0.0,e))-h(p+vec2(0.0,e))));
    vec3 V = normalize(cameraPosition - vW);
    float fres = pow(1.0 - max(dot(n,V),0.0), 3.0);
    float d = length(p-uC);
    // depth: deep in the middle, shallow toward the shore, the islet and its sandbar
    float sh = max(smoothstep(6.0, 24.0, d), max(1.0 - smoothstep(7.0, 14.0, length(p - uI.xy)), 1.0 - smoothstep(2.5, 7.0, seg(p, uI.xy, uI.zw))));
    vec3 c = mix(uDeep, uShal, sh);
    // dark weed patches and drifting light caustics in the shallows
    float wn = vn(p*0.18 + vec2(uTime*0.02, 0.0)) * vn(p*0.45 - vec2(0.0, uTime*0.03));
    c *= 1.0 - 0.28 * smoothstep(0.25, 0.55, wn) * (1.0 - sh*0.5);
    vec2 q = p*0.55 + vec2(sin(uTime*0.4), cos(uTime*0.33));
    float ca = abs(sin(q.x*2.1 + vn(q*1.7)*5.0 + uTime*0.9)) * abs(sin(q.y*1.9 + vn(q*1.3+3.0)*5.0 - uTime*0.7));
    c += vec3(0.75,0.95,0.85) * pow(1.0 - ca, 6.0) * 0.32 * sh;
    c = mix(c, uSky, fres*0.75);
    vec3 R = reflect(-V, n); float sp = pow(max(dot(R,uSun),0.0), 120.0);
    c += vec3(1.0,0.9,0.7)*sp*3.0;
    float di = min(length(p - uI.xy) - 6.2, seg(p, uI.xy, uI.zw) - 2.2);
    float foam = max(smoothstep(23.0, 25.5, d), 1.0 - smoothstep(0.0, 1.6, di)) * (0.5+0.5*sin(max(d, 30.0 - di*6.0)*3.0-uTime*2.0)) * (0.6 + 0.4*vn(p*0.8 + uTime*0.2));
    c = mix(c, vec3(1.0,0.97,0.9), foam*0.35);
    float fogF = 1.0 - exp(-uFogD*uFogD*vFogDepth*vFogDepth);
    c = mix(c, uFog, fogF);
    gl_FragColor = vec4(c, 0.88);
  }`
});
{
  const w = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 9, 72), waterMat);
  w.rotation.x = -Math.PI / 2; w.position.set(LAKE.x, WATER_Y, LAKE.z); w.renderOrder = 2;
  scene.add(w);
  // lily pads with a few flowers, reeds along the shore
  const padM = new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.6, side: THREE.DoubleSide }), florM = new THREE.MeshStandardMaterial({ color: '#f3d6e8', emissive: '#4a2a3a', roughness: 0.5 });
  const padG = new THREE.CircleGeometry(0.55, 14, 0.35, Math.PI * 2 - 0.35); padG.rotateX(-Math.PI / 2);
  for (let i = 0; i < 70; i++) {
    const a = rnd(0, 6.28), r = rnd(9, 22), x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r;
    if (H(x, z) > WATER_Y - 0.15) continue;
    const pad = new THREE.Mesh(padG, padM); pad.position.set(x, WATER_Y + 0.03, z); pad.rotation.y = rnd(0, 6.28); pad.scale.setScalar(rnd(0.7, 1.5)); pad.renderOrder = 3; scene.add(pad);
    if (Math.random() < 0.18) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), florM); f.scale.y = 0.7; f.position.set(0.1, 0.08, 0); pad.add(f); }
  }
  const reedM = new THREE.MeshStandardMaterial({ color: '#7a8f4a', roughness: 0.8 }), reedG = new THREE.ConeGeometry(0.05, 1.8, 4); reedG.translate(0, 0.9, 0);
  const reeds = new THREE.InstancedMesh(reedG, reedM, 1500), o3 = new THREE.Object3D(); let nR = 0;
  for (let i = 0; i < 400 && nR < 1495; i++) {
    const a = rnd(0, 6.28), r = rnd(5, 27), x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r, y = H(x, z);
    if (y < WATER_Y - 0.5 || y > WATER_Y + 0.6) continue;
    for (let k = 0; k < 5; k++) { o3.position.set(x + rnd(-0.5, 0.5), Math.max(y, WATER_Y - 0.3), z + rnd(-0.5, 0.5)); o3.rotation.set(rnd(-0.2, 0.2), 0, rnd(-0.2, 0.2)); o3.scale.set(1, rnd(0.6, 1.3), 1); o3.updateMatrix(); reeds.setMatrixAt(nR++, o3.matrix); }
  }
  reeds.count = nR; scene.add(reeds);
}

// =====================================================================
// Colliders
// =====================================================================
const colliders = [];
function pushOut(p, r) {
  for (const c of colliders) {
    const dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, rr = c.r + r;
    if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; p.x += dx * k; p.z += dz * k; }
  }
  const d = Math.hypot(p.x, p.z);
  if (d > BOUND) { p.x *= BOUND / d; p.z *= BOUND / d; }
}
function freeSpot(x, z, pad) {
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 4 + pad) return false;
  if (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 6 + pad) return false;
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 9 + pad) return false;
  if (Math.hypot(x - GOLEM.x, z - GOLEM.z) < 15 + pad) return false;
  for (const L of LANDS) if (Math.hypot(x - L.x, z - L.z) < 9 + pad) return false;
  // keep a loose path free between spawn, lands and arena
  const paths = [[SPAWN, LANDS[1]], [SPAWN, LANDS[2]], [SPAWN, ARENA], [LANDS[1], ARENA], [LANDS[2], ARENA]];
  for (const [a, b] of paths) {
    const abx = b.x - a.x, abz = b.z - a.z, t = clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
    if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < 3.5 + pad) return false;
  }
  return true;
}

// oil spots (shared by grass placement and the pools)
const OIL_SPOTS = [];
{
  for (let i = 0; i < 22; i++) { const a = Math.random() * Math.PI * 2, r = rnd(ARENA.r + 3, ARENA.r + 22); OIL_SPOTS.push([ARENA.x + Math.cos(a) * r, ARENA.z + Math.sin(a) * r, rnd(1.5, 4.5)]); }
  for (const [tx, tz] of [[-52, 6], [40, 10], [0, -22], [-24, -14], [22, -16]]) {
    const dx = tx - ARENA.x, dz = tz - ARENA.z, L = Math.hypot(dx, dz);
    let t = (ARENA.r + 2) / L, k = 0;
    while (t < 0.92) { const w = 1 - t; OIL_SPOTS.push([ARENA.x + dx * t + Math.sin(k * 1.3) * 2.2, ARENA.z + dz * t + Math.cos(k * 1.7) * 2.2, 0.6 + w * 2.6]); t += (2.2 + Math.random() * 1.6) / L; k++; }
    for (let j = 0; j < 4; j++) OIL_SPOTS.push([tx + rnd(-6, 6), tz + rnd(-6, 6), rnd(0.8, 2)]);
  }
}
const inOil = (x, z) => OIL_SPOTS.some(([ox, oz, r]) => (x - ox) ** 2 + (z - oz) ** 2 < (r * 1.05) ** 2);
{
  const N = 2048, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.filter = 'blur(1px)'; g.fillStyle = '#fff';
  const px = v => (v + SIZE / 2) / SIZE * N;
  for (const [x, z, r] of OIL_SPOTS) {
    const seed = Math.random() * 50; g.beginPath();
    for (let s = 0; s <= 40; s++) { const a = s / 40 * Math.PI * 2, rr = r * (0.65 + 0.6 * fbm(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5, 3)); const X = px(x + Math.cos(a) * rr), Y = px(z + Math.sin(a) * rr); s ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; OILU.mask.value = t;
}

// =====================================================================
// Materials
// =====================================================================
const M = {
  stone: new THREE.MeshStandardMaterial({ color: '#f2eadb', map: (() => { const t = TEX.stone.clone(); t.repeat.set(2, 3); t.needsUpdate = true; return t; })(), roughness: 0.9 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: '#8b8172', map: BRUSH, roughness: 0.95 }),
  rock: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }),
  trunk: new THREE.MeshStandardMaterial({ color: '#5a4332', map: BRUSH, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
  oil: new THREE.MeshPhysicalMaterial({ color: '#141219', metalness: 0.9, roughness: 0.22, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 700], clearcoat: 1, clearcoatRoughness: 0.1 }),
  bone: new THREE.MeshStandardMaterial({ color: '#e7dcc8', roughness: 0.55 }),
  eye: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a4a').multiplyScalar(4) }),
};

// See-through for things between the camera and the player (dithered)
const OCC = { uPlayer: { value: new V3() } };
function seeThrough(mat) {
  const prev = mat.onBeforeCompile; const key = (mat.customProgramCacheKey && mat.customProgramCacheKey()) || '';
  mat.customProgramCacheKey = () => 'see-' + key + mat.uuid;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev.call(mat, sh, r);
    sh.uniforms.uPlayer = OCC.uPlayer;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOccW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vOccW = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;
      #else
        vOccW = (modelMatrix * vec4(transformed,1.0)).xyz;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOccW; uniform vec3 uPlayer;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 ab = uPlayer + vec3(0.0,1.0,0.0) - cameraPosition; float t = dot(vOccW - cameraPosition, ab)/dot(ab,ab);
        vec3 q = cameraPosition + ab*clamp(t,0.0,1.0); float d = length(vOccW - q);
        if (t < 0.93 && d < 3.2) { float k = (1.0 - smoothstep(1.2, 3.2, d)); vec2 f = floor(gl_FragCoord.xy); float pat = fract((f.x*0.5 + f.y*0.75) ); if (pat < k*0.9) discard; } }`);
  };
}
triplanar(M.rock, TEX.rock, 0.28, 'rock');
seeThrough(M.leaf); seeThrough(M.trunk); seeThrough(M.stone); seeThrough(M.rock);

// =====================================================================
// Grass (instanced, wind, pushed by the player)
// =====================================================================
const grassMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uP: { value: new V3() }, uFog: { value: FOG_COLOR }, uFogD: { value: 0.0078 }, uSunC: { value: new THREE.Color('#ffd9a0') } },
  vertexShader: `uniform float uTime; uniform vec3 uP; attribute vec3 aCol; varying vec3 vCol; varying float vH; varying float vFogDepth;
  void main(){
    float h = position.y;
    vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0);
    float s = sin(uTime*1.6 + w.x*0.32 + w.z*0.21)*0.32 + sin(uTime*3.3 + w.x*1.4)*0.07;
    w.x += s*h*h*0.9; w.z += s*h*h*0.4;
    vec2 d = w.xz - uP.xz; float dl = length(d); float push = (1.0 - smoothstep(0.0, 1.8, dl));
    w.xz += (d/(dl+0.001))*push*h*0.9; w.y -= push*h*0.35;
    vH = h; vCol = aCol;
    vec4 mv = viewMatrix*w; vFogDepth = -mv.z; gl_Position = projectionMatrix*mv;
  }`,
  fragmentShader: `uniform vec3 uFog,uSunC; uniform float uFogD; varying vec3 vCol; varying float vH; varying float vFogDepth;
  void main(){ vec3 c = vCol*(0.42+0.75*vH) + uSunC*pow(vH,3.0)*0.22;
    float f = 1.0 - exp(-uFogD*uFogD*vFogDepth*vFogDepth); gl_FragColor = vec4(mix(c,uFog,f),1.0);} `
});
{
  const g = new THREE.BufferGeometry();
  const w = 0.07;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.7, 0.5, 0.02, w * 0.7, 0.5, 0.02, 0, 1, 0.08], 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const N = LOW ? 26000 : 75000;
  const mesh = new THREE.InstancedMesh(g, grassMat, N);
  const cols = new Float32Array(N * 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new V3(), p = new V3();
  const ca = new THREE.Color('#6c8f38'), cb = new THREE.Color('#a9b34e'), cc = new THREE.Color('#d6c06a'), tmp = new THREE.Color();
  let n = 0, tries = 0;
  while (n < N && tries < N * 6) {
    tries++;
    const r = Math.sqrt(Math.random()) * 92, a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r + 2;
    const y = H(x, z);
    if (y < WATER_Y + 0.25 && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 9) continue;
    if (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 10) continue;
    if (inOil(x, z)) continue;
    const dens = fbm(x * 0.08 + 3, z * 0.08, 2);
    if (dens < 0.38 && Math.random() < 0.6) continue;
    // slope check
    const sl = Math.abs(H(x + 0.6, z) - y) + Math.abs(H(x, z + 0.6) - y);
    if (sl > 0.5) continue;
    const ht = rnd(0.45, 1.05) * (0.7 + dens * 0.6);
    p.set(x, y - 0.02, z); e.set(rnd(-0.2, 0.2), Math.random() * Math.PI * 2, rnd(-0.2, 0.2)); q.setFromEuler(e); s.set(1, ht, 1);
    m4.compose(p, q, s); mesh.setMatrixAt(n, m4);
    const dp = Math.hypot(x - LANDS[1].x, z - LANDS[1].z);
    tmp.copy(ca).lerp(cb, Math.random() * 0.8 + dens * 0.3).lerp(cc, (1 - sstep(8, 30, dp)) * 0.85);
    cols[n * 3] = tmp.r; cols[n * 3 + 1] = tmp.g; cols[n * 3 + 2] = tmp.b;
    n++;
  }
  mesh.count = n;
  g.setAttribute('aCol', new THREE.InstancedBufferAttribute(cols, 3));
  mesh.frustumCulled = false;
  scene.add(mesh);
}

// Flowers (Plaine: white/gold, elsewhere a few)
{
  const g = new THREE.IcosahedronGeometry(0.09, 0);
  const N = LOW ? 900 : 2200;
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.08 }), N);
  const m4 = new THREE.Matrix4(), c = new THREE.Color(); let n = 0;
  const pal = ['#fff8e6', '#ffe07a', '#f6b8d0', '#c8b6ff', '#ffffff'];
  for (let i = 0; i < N * 3 && n < N; i++) {
    const near = Math.random() < 0.6;
    const x = near ? LANDS[1].x + rnd(-26, 26) : rnd(-85, 85), z = near ? LANDS[1].z + rnd(-26, 26) : rnd(-85, 85);
    const y = H(x, z); if (y < WATER_Y + 0.3 || Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 14 || Math.hypot(x, z) > 90) continue;
    m4.makeTranslation(x, y + rnd(0.3, 0.6), z); mesh.setMatrixAt(n, m4); mesh.setColorAt(n, c.set(pick(pal))); n++;
  }
  mesh.count = n; scene.add(mesh);
}

// =====================================================================
// Trees, rocks, ruins
// =====================================================================
function jitterGeo(g, amt, seed = 1) {
  const p = g.attributes.position; const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let o = map.get(k); if (!o) { o = [rnd(-amt, amt), rnd(-amt, amt), rnd(-amt, amt)]; map.set(k, o); }
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  g.computeVertexNormals(); return g;
}
// ---- 3D value noise for sculpted shapes
function hash3(x, y, z) { const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm3 = (x, y, z, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.07; a *= 0.5; } return s; };
function smoothIco(detail) { const g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g); }
function sculptRock(seed, detail = 5) {
  const g = smoothIco(detail), p = g.attributes.position, v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const ridge = 1 - Math.abs(fbm3(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3, 3) * 2 - 1);
    let r = 0.8 + ridge * 0.3 + (fbm3(v.x * 2.6 + seed, v.y * 2.6 + 9, v.z * 2.6, 4) - 0.5) * 0.32;
    // a few soft cut planes give it a chiselled, weathered silhouette without hard facets
    for (let c = 0; c < 4; c++) { const a1 = seed * 3.1 + c * 1.9, nx = Math.cos(a1), nz = Math.sin(a1), ny = 0.35 - c * 0.2; const d = (v.x * nx + v.y * ny + v.z * nz) * r - 0.72; if (d > 0) r -= d * 0.7; }
    v.multiplyScalar(r);
    if (v.y < -0.25) v.y = -0.25 + (v.y + 0.25) * 0.25; // flat base
    // chiselled planes: quantise slightly toward a few cut directions
    p.setXYZ(i, v.x * (1 + seed % 0.3), v.y * 0.85, v.z);
  }
  g.computeVertexNormals(); return g;
}
function sculptMenhir(w, h, d, seed) {
  const g = new THREE.BoxGeometry(w, h, d, 5, 14, 4); g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = y / h;
    const taper = 1 - 0.38 * t * t; x *= taper; z *= taper * (1 - 0.1 * t);
    // rounded, leaning top
    if (t > 0.82) { const k = (t - 0.82) / 0.18; y -= k * k * h * 0.08 * (Math.abs(x) / (w / 2) + Math.abs(z) / (d / 2)); x += k * 0.06; }
    const n = (fbm3(x * 1.8 + seed, y * 1.1, z * 1.8, 3) - 0.5) * 0.22;
    const nx = Math.sign(x) || 1, nz = Math.sign(z) || 1;
    x += n * nx * 0.9; z += n * nz * 0.9; y += (noise3(x * 3, seed, z * 3) - 0.5) * 0.04;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
// triplanar texturing: no stretching on sculpted shapes, works with instancing
function triplanar(mat, tex, scale, key) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev.call(mat, sh, r);
    sh.uniforms.tTri = { value: tex }; sh.uniforms.uTriS = { value: scale };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpW; varying vec3 vTpN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vTpW = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz; vTpN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
      #else
        vTpW = (modelMatrix * vec4(transformed,1.0)).xyz; vTpN = normalize(mat3(modelMatrix) * objectNormal);
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tTri; uniform float uTriS; varying vec3 vTpW; varying vec3 vTpN;')
      .replace('#include <map_fragment>', `
        vec3 bw = pow(abs(normalize(vTpN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
        vec3 tx = texture2D(tTri, vTpW.zy * uTriS).rgb, ty = texture2D(tTri, vTpW.xz * uTriS).rgb, tz = texture2D(tTri, vTpW.xy * uTriS).rgb;
        diffuseColor.rgb *= (tx * bw.x + ty * bw.y + tz * bw.z) * 1.35;`);
  };
  mat.customProgramCacheKey = () => 'tri-' + key;
  return mat;
}
{
  // trees: bent trunks, branches, many leafy clumps
  const trunkG = new THREE.CylinderGeometry(0.16, 0.42, 1, 8, 6); trunkG.translate(0, 0.5, 0);
  { const p = trunkG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 2.4) * 0.12 * y); p.setZ(i, p.getZ(i) + Math.cos(y * 1.7) * 0.08 * y); } trunkG.computeVertexNormals(); }
  const branchG = new THREE.CylinderGeometry(0.05, 0.13, 1, 6); branchG.translate(0, 0.5, 0);
  const leafVariants = [0, 1, 2].map(k => { const g = smoothIco(3), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); const d = 0.8 + fbm3(n.x * 2.2 + k * 7, n.y * 2.2, n.z * 2.2, 3) * 0.45; v.copy(n).multiplyScalar(d); if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.4; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; });
  const TN = LOW ? 70 : 110;
  const trunks = new THREE.InstancedMesh(trunkG, M.trunk, TN);
  const branches = new THREE.InstancedMesh(branchG, M.trunk, TN * 3);
  const leavesV = leafVariants.map(g => new THREE.InstancedMesh(g, M.leaf, TN * 4));
  const lc = [0, 0, 0];
  for (const o of [trunks, branches, ...leavesV]) { o.castShadow = true; o.receiveShadow = true; }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new V3(), p = new V3(), c = new THREE.Color();
  const pal = ['#4d6e2c', '#5f7f33', '#71883a', '#8e9440', '#b0913c', '#a8642f'];
  let ti = 0, bi = 0;
  for (let k = 0; k < 4000 && ti < TN; k++) {
    const r = rnd(12, 90), a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (fbm(x * 0.04 + 50, z * 0.04, 2) < 0.5) continue;
    if (!freeSpot(x, z, 2)) continue;
    const y = H(x, z); if (y < 0) continue;
    const ht = rnd(3.4, 6.4), sc = rnd(0.9, 1.4), rotY = Math.random() * 6;
    q.setFromEuler(new THREE.Euler(rnd(-0.06, 0.06), rotY, rnd(-0.06, 0.06)));
    m4.compose(p.set(x, y - 0.2, z), q, s.set(sc, ht, sc)); trunks.setMatrixAt(ti, m4);
    const base = pick(pal);
    const tips = [[x, y + ht, z]];
    const nb = 2 + Math.floor(Math.random() * 2);
    for (let b = 0; b < nb && bi < TN * 3; b++) {
      const ba = rotY + b / nb * Math.PI * 2 + rnd(-0.4, 0.4), bl = rnd(1.4, 2.4) * sc, by = y + ht * rnd(0.5, 0.75);
      q2.setFromEuler(new THREE.Euler(Math.cos(ba) * 0.9, 0, -Math.sin(ba) * 0.9 * 0 + 0, 'YXZ'));
      const dir = new V3(Math.sin(ba) * 0.75, 0.66, Math.cos(ba) * 0.75).normalize();
      q2.setFromUnitVectors(new V3(0, 1, 0), dir);
      m4.compose(p.set(x, by, z), q2, s.set(sc, bl, sc)); branches.setMatrixAt(bi++, m4);
      tips.push([x + dir.x * bl, by + dir.y * bl, z + dir.z * bl]);
    }
    for (const [tx, ty, tz] of tips) {
      const nClump = 2 + Math.floor(Math.random() * 2);
      for (let j = 0; j < nClump; j++) {
        const vi = Math.floor(Math.random() * 3); if (lc[vi] >= TN * 4) continue;
        const rr = rnd(0.9, 1.5) * sc;
        p.set(tx + rnd(-0.8, 0.8) * sc, ty + rnd(-0.2, 0.7), tz + rnd(-0.8, 0.8) * sc);
        q2.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0));
        m4.compose(p, q2, s.set(rr, rr * rnd(0.7, 0.9), rr)); leavesV[vi].setMatrixAt(lc[vi], m4);
        leavesV[vi].setColorAt(lc[vi], c.set(base).offsetHSL(rnd(-0.02, 0.02), rnd(-0.05, 0.05), rnd(-0.07, 0.07))); lc[vi]++;
      }
    }
    colliders.push({ x, z, r: 0.6 * sc });
    ti++;
  }
  trunks.count = ti; branches.count = bi; leavesV.forEach((m, i) => m.count = lc[i]);
  scene.add(trunks, branches, ...leavesV);

  // rocks: 3 sculpted variants, triplanar granite
  const rockVariants = [0.11, 3.27, 7.53].map(sd => sculptRock(sd));
  const RN = 160;
  const rockMeshes = rockVariants.map(g => { const m = new THREE.InstancedMesh(g, M.rock, Math.ceil(RN / 3) + 1); m.castShadow = true; m.receiveShadow = true; return m; });
  const rc = [0, 0, 0];
  let ri = 0;
  for (let k = 0; k < 3000 && ri < RN; k++) {
    const big = ri < 40;
    const r = big ? rnd(84, 110) : rnd(10, 90), a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!big && !freeSpot(x, z, 1)) continue;
    const y = H(x, z);
    const scl = big ? rnd(4, 9) : (Math.random() < 0.15 ? rnd(1.2, 2.4) : rnd(0.35, 1.0));
    const vi = ri % 3; const RM = rockMeshes[vi];
    q.setFromEuler(new THREE.Euler(rnd(-0.15, 0.15), Math.random() * 6, rnd(-0.15, 0.15)));
    m4.compose(p.set(x, y + scl * 0.12, z), q, s.set(scl * rnd(0.9, 1.3), scl * rnd(0.6, 1), scl)); RM.setMatrixAt(rc[vi], m4);
    RM.setColorAt(rc[vi], c.set('#b9b4aa').offsetHSL(0, rnd(-0.05, 0.05), rnd(-0.08, 0.06))); rc[vi]++;
    if (scl > 0.8 && !big) colliders.push({ x, z, r: scl * 0.85 });
    ri++;
  }
  rockMeshes.forEach((m, i) => m.count = rc[i]);
  scene.add(...rockMeshes);
}

function flutedShaft(r, h, broken) {
  const g = new THREE.CylinderGeometry(r, r * 1.1, h, 40, 10); g.translate(0, h / 2, 0);
  const p = g.attributes.position; const seed = Math.random() * 10;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const rr = Math.hypot(x, z); if (rr < 1e-4) continue;
    const th = Math.atan2(z, x), t = y / h;
    const flute = 1 - 0.07 * Math.pow(0.5 + 0.5 * Math.cos(th * 16), 2);
    const entasis = 1 + 0.04 * Math.sin(t * Math.PI);
    const wear = 1 - (fbm3(x * 3 + seed, y * 1.5, z * 3, 3) - 0.5) * 0.12;
    const k = flute * entasis * wear; x *= k; z *= k;
    if (broken && t > 0.85) y -= (fbm3(Math.cos(th) * 2 + seed, 0, Math.sin(th) * 2, 2)) * h * 0.18;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
function column(h, broken) {
  const g = new THREE.Group();
  const add = (geo, y) => { const m = new THREE.Mesh(geo, M.stone); m.position.y = y; g.add(m); return m; };
  add(jitterGeo(new THREE.BoxGeometry(1.6, 0.35, 1.6, 2, 1, 2), 0.03), 0.17);
  add(new THREE.TorusGeometry(0.62, 0.12, 8, 32).rotateX(Math.PI / 2), 0.45);
  add(new THREE.TorusGeometry(0.58, 0.08, 8, 32).rotateX(Math.PI / 2), 0.62);
  const shaftH = broken ? h * rnd(0.35, 0.7) : h;
  add(flutedShaft(0.5, shaftH, broken), 0.62);
  if (!broken) {
    const top = 0.62 + shaftH;
    add(new THREE.TorusGeometry(0.52, 0.07, 8, 32).rotateX(Math.PI / 2), top);
    add(new THREE.CylinderGeometry(0.78, 0.52, 0.32, 32), top + 0.18);
    add(jitterGeo(new THREE.BoxGeometry(1.6, 0.32, 1.6, 2, 1, 2), 0.03), top + 0.5);
  } else {
    for (let i = 0; i < 3; i++) {
      const ch = new THREE.Mesh(flutedShaft(0.5, rnd(0.5, 1.1), true), M.stone);
      ch.rotation.z = Math.PI / 2; ch.rotation.y = rnd(0, 6); ch.position.set(rnd(-2, 2), 0.45, rnd(-2, 2)); if (Math.hypot(ch.position.x, ch.position.z) < 1) ch.position.x += 1.4; g.add(ch);
    }
    for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(sculptRock(Math.random() * 9, 2), M.stone); d.scale.setScalar(rnd(0.12, 0.28)); d.position.set(rnd(-1.5, 1.5), 0.08, rnd(-1.5, 1.5)); g.add(d); }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function place(obj, x, z, rotY = 0, dy = 0) { obj.position.set(x, H(x, z) + dy, z); obj.rotation.y = rotY; scene.add(obj); return obj; }
function arch(x, z, rot) {
  const g = new THREE.Group();
  const a = column(5.2, false); a.position.x = -2.2; g.add(a);
  const b = column(5.2, Math.random() < 0.4); b.position.x = 2.2; g.add(b);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.7, 1.4), M.stone); lintel.position.y = 6.4; lintel.castShadow = true; g.add(lintel);
  if (!b.children[2] || b.children.length < 3) lintel.rotation.z = 0.12;
  place(g, x, z, rot, -0.15);
  const c = Math.cos(rot), s = Math.sin(rot);
  colliders.push({ x: x - 2.2 * c, z: z + 2.2 * s, r: 0.9 }, { x: x + 2.2 * c, z: z - 2.2 * s, r: 0.9 });
}
// ruins along the way
arch(-30, -18, 0.9); arch(28, -24, -0.7);
// Bénalia: TRELLIS models from Quentin's images (towers, ruins, banners)
function deco(key, h, x, z, rot, byLength = false, cols = []) {
  if (!GLB[key]) return null;
  const o = prepModel(GLB[key], h, byLength); place(o, x, z, rot, -0.2);
  const c = Math.cos(rot), s = Math.sin(rot);
  for (const [dx, dz, r] of cols) colliders.push({ x: x + dx * c + dz * s, z: z - dx * s + dz * c, r });
  return o;
}
deco('decoTour', 17, -70, -6, 0.6, false, [[0, 0, 2.6]]);
deco('decoTour', 14, 50, 62, -2.3, false, [[0, 0, 2.2]]);
if (GLB.decoRuines) { deco('decoRuines', 10, 0, 22, 0.1, true, [[-3.2, -1, 1.1], [3.2, -1, 1.1]]); deco('decoRuines', 9, -26, 40, 0.4 + Math.PI, true, [[-2.9, 1, 1], [2.9, 1, 1]]); }
else { arch(0, 22, 0.1); arch(-26, 40, 0.4); }
// Bénalian rampart west of the Plain, around the tower
for (const [x, z, r] of [[-78, 8, Math.PI / 2 + 0.15], [-76, 23, Math.PI / 2 + 0.55], [-62, -18, 0.35]]) deco('decoMur', 14, x, z, r, true, [[-5, 0, 1.6], [-1.7, 0, 1.6], [1.7, 0, 1.6], [5, 0, 1.6]]);
deco('decoPorte', 10, 0, 41, 0, true, [[-3.9, 0, 1.9], [3.9, 0, 1.9]]);            // Bénalia gate on the road north
deco('decoAutel', 5, -10, 51, 0.7, false, [[0, 0, 2.0]]);                         // shrine of Serra near the landing spot
deco('decoCharrette', 5, 11, 46, -1.1, true, [[-1.2, 0, 1.3], [1.2, 0, 1.3]]);      // Danitha's supply cart
deco('decoMurRuine', 10, -16, -40, 0.5, true, [[-3, 0, 1.6], [3, 0, 1.6]]);         // broken walls before the sanctuary
deco('decoMurRuine', 9, 17, -42, -0.6 + Math.PI, true, [[-3, 0, 1.5], [3, 0, 1.5]]);
for (const [x, z, r] of [[-7, 35, 0], [7, 35, 0], [-6, -37, 0], [6, -37, 0], [-64, -2, 0.6], [-52, 10, 1.2]]) deco('decoBanniere', 5.5, x, z, r, false, [[0, 0, 0.5]]);
for (const [x, z] of [[8, 30], [-9, 15], [14, 2], [-16, -2], [-38, 30], [36, 34], [22, -40], [-22, -38], [-64, 28], [56, 32], [-44, -30]]) {
  place(column(rnd(4, 6.5), Math.random() < 0.6), x, z, rnd(0, 6), -0.15); colliders.push({ x, z, r: 0.9 });
}
// Arena: ring of columns + platform + oil pools
{
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(ARENA.r + 0.5, ARENA.r + 1.5, 1.2, 48), new THREE.MeshStandardMaterial({ color: '#8d8696', map: (() => { const t = TEX.cobble.clone(); t.repeat.set(7, 7); t.needsUpdate = true; return t; })(), roughness: 0.75, metalness: 0.05 }));
  plat.position.set(ARENA.x, 2.0, ARENA.z); plat.receiveShadow = true; scene.add(plat);
  const inner = new THREE.Mesh(new THREE.RingGeometry(6, 6.6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color('#a77bff').multiplyScalar(1.6), transparent: true, opacity: 0.55 }));
  inner.rotation.x = -Math.PI / 2; inner.position.set(ARENA.x, 2.62, ARENA.z); scene.add(inner);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, x = ARENA.x + Math.cos(a) * (ARENA.r + 0.2), z = ARENA.z + Math.sin(a) * (ARENA.r + 0.2);
    if (Math.abs(Math.sin(a) - 1) < 0.08) continue; // entrance gap facing south
    const col = column(rnd(6, 8), Math.random() < 0.45); col.position.set(x, 2.5, z); scene.add(col);
    for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), M.oil); const ang = rnd(0, 6.28); d.scale.set(1, rnd(4, 9), 0.7); d.position.set(Math.cos(ang) * 0.5, rnd(1.5, 4), Math.sin(ang) * 0.5); col.add(d); }
    colliders.push({ x, z, r: 0.9 });
  }
  // glistening oil: pools around the sanctuary and veins creeping toward the camps
  // (oil is painted into the terrain shader from OIL_SPOTS)
  // dead trees near arena
  const dead = M.oil;
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(ARENA.r + 9, ARENA.r + 26);
    const x = ARENA.x + Math.cos(a) * r, z = ARENA.z + Math.sin(a) * r; if (!freeSpot(x, z, -4) && Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 8) continue;
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 5, 6), dead); t.position.y = 2.5; g.add(t);
    for (let b = 0; b < 4; b++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 2.2, 5), dead); br.position.set(0, 2.5 + b * 0.6, 0); br.rotation.set(rnd(0.6, 1.1), b * 1.7, 0); br.translateY(1); g.add(br);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 5), M.bone); sp.position.set(0, 1.1, 0); br.add(sp); }
    for (let b = 0; b < 3; b++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 5), M.bone); sp.position.set(0, 1 + b * 1.2, 0); sp.rotation.z = (b % 2 ? 1 : -1) * 1.1; sp.rotation.y = b * 2; sp.translateY(0.35); g.add(sp); }
    g.traverse(o => o.castShadow = true); place(g, x, z, rnd(0, 6), -0.2); colliders.push({ x, z, r: 0.5 });
  }
}

// =====================================================================
// Glistening oil (thin-film iridescent, rippling)
// =====================================================================
var OILMAT;
function makeOilMat() { return new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: { uTime: { value: 0 }, uSun: { value: SUN_DIR }, uFog: { value: FOG_COLOR }, uFogD: { value: 0.0078 } },
  vertexShader: `attribute float aEdge; varying vec3 vW; varying float vEdge; varying float vFogDepth;
    void main(){ vEdge = aEdge; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vFogDepth = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime, uFogD; uniform vec3 uSun, uFog; varying vec3 vW; varying float vEdge; varying float vFogDepth;
    float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float nz(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }
    float hgt(vec2 p){ return nz(p*1.3 + uTime*0.18) + 0.5*nz(p*3.1 - uTime*0.25) + 0.25*nz(p*7.0 + uTime*0.4); }
    void main(){
      vec2 p = vW.xz; float e = 0.06;
      vec3 N = normalize(vec3(hgt(p-vec2(e,0.0))-hgt(p+vec2(e,0.0)), 3.0, hgt(p-vec2(0.0,e))-hgt(p+vec2(0.0,e))));
      vec3 V = normalize(cameraPosition - vW);
      float nv = max(dot(N,V),0.0); float fr = pow(1.0-nv, 2.5);
      vec3 film = 0.5 + 0.5*cos(6.2831*(vec3(0.0,0.33,0.67) + nv*1.6 + hgt(p*0.5)*0.7 + uTime*0.02));
      vec3 R = reflect(-V, N); float sp = max(dot(R, uSun), 0.0);
      float sw = smoothstep(0.35, 0.75, nz(p*0.35 + uTime*0.03));
      vec3 col = vec3(0.008,0.007,0.011) + film*(0.004 + fr*0.22) * (0.4 + sw) + film*pow(sp,10.0)*0.18 + vec3(1.0,0.96,0.9)*pow(sp,140.0)*2.2;
      col += film * smoothstep(0.8, 0.97, vEdge) * 0.06;
      float a = (1.0 - smoothstep(0.8, 1.0, vEdge)) * 0.97;
      float f = 1.0 - exp(-uFogD*uFogD*vFogDepth*vFogDepth);
      gl_FragColor = vec4(mix(col, uFog, f), a);
    }`
}); }
// height of the rendered terrain triangles (not the analytic H), so decals sit exactly on it
function meshY(x, z) {
  const st = SIZE / SEG, fx = (x + SIZE / 2) / st, fz = (z + SIZE / 2) / st;
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
  const x0 = -SIZE / 2 + ix * st, z0 = -SIZE / 2 + iz * st;
  const Ha = H(x0, z0), Hb = H(x0, z0 + st), Hc = H(x0 + st, z0 + st), Hd = H(x0 + st, z0);
  return u + v <= 1 ? Ha + (Hd - Ha) * u + (Hb - Ha) * v : Hc + (Hb - Hc) * (1 - u) + (Hd - Hc) * (1 - v);
}
function oilPool(cx, cz, R0) {
  OILMAT = OILMAT || makeOilMat();
  const rings = 6, segs = 36, seed = Math.random() * 50, pos = [], edge = [], idx = [];
  pos.push(cx, meshY(cx, cz) + 0.05, cz); edge.push(0);
  for (let r = 1; r <= rings; r++) for (let s = 0; s < segs; s++) {
    const a = s / segs * Math.PI * 2;
    const rr = R0 * (0.65 + 0.6 * fbm(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5, 3)) * (r / rings);
    const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    pos.push(x, Math.max(meshY(x, z), WATER_Y) + 0.05, z); edge.push(r / rings);
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + (s + 1) % segs, 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = 1 + (r - 1) * segs + s, b = 1 + (r - 1) * segs + (s + 1) % segs, c = 1 + r * segs + s, d = 1 + r * segs + (s + 1) % segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, OILMAT); m.renderOrder = 2; scene.add(m); return m;
}

// =====================================================================
// Landmark: a colossus from the Brothers' War, half buried
// =====================================================================
let golemSeen = false;
const golem = (() => {
  const mat = triplanar(new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.45, roughness: 0.6 }), TEX.rust, 0.18, 'rust');
  const dark = new THREE.MeshStandardMaterial({ color: '#1c1714', metalness: 0.6, roughness: 0.5 });
  const g = new THREE.Group();
  const add = (geo, x, y, z, rx = 0, ry = 0, rz = 0, m = mat, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const roundBox = (w, h, d) => { const b = new THREE.BoxGeometry(w, h, d, 8, 6, 6); const p = b.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = new V3(v.x / (w / 2), v.y / (h / 2), v.z / (d / 2)); const l = Math.max(Math.abs(k.x), Math.abs(k.y), Math.abs(k.z)); const s = k.length() / l; v.multiplyScalar(lerp(1, 1 / s * 1.25, 0.35)); p.setXYZ(i, v.x, v.y, v.z); } b.computeVertexNormals(); return b; };
  // torso lying on its back, tilted
  const torso = add(roundBox(8.5, 4.6, 6.4), 0, 1.0, 0, 0, 0, 0.18);
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(3.3, 0.32, 8, 24, Math.PI), -2.6 + i * 1.75, 1.2, 0, 0, Math.PI / 2, 0);
  add(new THREE.CylinderGeometry(1.1, 1.1, 0.6, 20), 0.2, 3.5, 0.4, 0.2, 0, 0.18, dark); // chest socket
  const core = add(new THREE.SphereGeometry(0.6, 16, 12), 0.2, 3.7, 0.4, 0, 0, 0, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb35a').multiplyScalar(0.6) }));
  // head
  add(new THREE.CylinderGeometry(1.9, 2.2, 3.4, 18), -6.6, 1.6, 0.3, 0, 0, Math.PI / 2 - 0.15);
  add(new THREE.SphereGeometry(1.9, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), -8.2, 1.85, 0.3, 0, 0, Math.PI / 2 - 0.15);
  add(new THREE.BoxGeometry(0.4, 3.2, 0.5), -7.0, 3.2, 0.3, 0, 0, 0.1, dark); // visor slit
  const eye = glowSprite('#ffb35a', 2.2, 0.35); eye.position.set(-7.0, 3.5, 0.9); g.add(eye);
  add(new THREE.BoxGeometry(4.2, 0.5, 0.6), -7.4, 2.6, -1.9, 0.3, 0, 0.1); // crest fin
  // raised arm reaching for the sky
  const sh = add(new THREE.SphereGeometry(1.6, 16, 12), -2.6, 2.6, 3.6);
  const up = new THREE.Group(); up.position.set(-2.6, 2.6, 3.6); up.rotation.set(-0.35, 0, -0.25); g.add(up);
  add(new THREE.CylinderGeometry(0.95, 1.15, 5.2, 14), 0, 2.6, 0, 0, 0, 0, mat, up);
  const el = new THREE.Group(); el.position.y = 5.3; el.rotation.set(0.55, 0, 0.2); up.add(el);
  add(new THREE.SphereGeometry(1.05, 14, 10), 0, 0, 0, 0, 0, 0, mat, el);
  add(new THREE.CylinderGeometry(0.75, 0.95, 4.6, 14), 0, 2.3, 0, 0, 0, 0, mat, el);
  const hand = new THREE.Group(); hand.position.y = 4.8; hand.rotation.x = 0.35; el.add(hand);
  add(new THREE.BoxGeometry(2.0, 1.4, 0.8), 0, 0.6, 0, 0, 0, 0, mat, hand);
  for (let f = 0; f < 4; f++) { const fg = new THREE.Group(); fg.position.set(-0.75 + f * 0.5, 1.3, 0); fg.rotation.x = 0.4 + f * 0.15; hand.add(fg); add(new THREE.CylinderGeometry(0.17, 0.2, 1.3, 8), 0, 0.6, 0, 0, 0, 0, mat, fg); const tip = new THREE.Group(); tip.position.y = 1.25; tip.rotation.x = 0.7; fg.add(tip); add(new THREE.CylinderGeometry(0.13, 0.17, 1.0, 8), 0, 0.5, 0, 0, 0, 0, mat, tip); }
  // buried arm and leg
  add(new THREE.SphereGeometry(1.5, 14, 10), -2.4, 0.4, -3.6);
  add(new THREE.CylinderGeometry(0.9, 1.0, 5, 12), 1.4, -0.2, -4.6, 0, 0.5, Math.PI / 2);
  add(roundBox(3.4, 2.6, 4.6), 5.2, 0.3, 0.2, 0, 0, 0.1);
  add(new THREE.CylinderGeometry(1.2, 1.4, 6, 14), 9.0, 0.9, 1.4, 0, 0.25, Math.PI / 2 - 0.1);
  add(new THREE.SphereGeometry(1.4, 14, 10), 12.2, 1.1, 2.2);
  add(new THREE.CylinderGeometry(1.0, 1.3, 5, 14), 13.4, -1.0, 2.6, 0.6, 0, 0.4);
  // gears half buried
  const gear = r => { const gg = new THREE.Group(); add(new THREE.CylinderGeometry(r, r, 0.6, 28), 0, 0, 0, Math.PI / 2, 0, 0, mat, gg); add(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.9, 14), 0, 0, 0, Math.PI / 2, 0, 0, dark, gg); for (let t = 0; t < 16; t++) { const a = t / 16 * Math.PI * 2; add(new THREE.BoxGeometry(0.6, r * 0.22, 0.55), Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a + Math.PI / 2, mat, gg); } return gg; };
  const g1 = gear(2.4); g1.position.set(3.2, 0.6, 4.6); g1.rotation.set(0.2, 0.6, 0.3); g.add(g1);
  const g2 = gear(1.4); g2.position.set(-10.5, 0.2, -2.8); g2.rotation.set(-0.3, 1.2, 0.5); g.add(g2);
  // scattered plates and rubble
  for (let i = 0; i < 9; i++) { const pl = add(new THREE.BoxGeometry(rnd(1, 2.4), 0.2, rnd(0.8, 1.8)), rnd(-11, 14), 0.1, rnd(-7, 8), rnd(-0.4, 0.4), rnd(0, 6), rnd(-0.4, 0.4)); }
  for (let i = 0; i < 10; i++) { const r = add(sculptRock(Math.random() * 9, 3), rnd(-12, 15), 0, rnd(-8, 8), 0, rnd(0, 6), 0, M.rock); r.scale.setScalar(rnd(0.4, 1.4)); }
  g.position.set(GOLEM.x, H(GOLEM.x, GOLEM.z) - 0.6, GOLEM.z); g.rotation.y = GOLEM.rot; scene.add(g);
  // colliders along the body
  const c = Math.cos(GOLEM.rot), s = Math.sin(GOLEM.rot);
  for (let t = -9; t <= 13; t += 3) colliders.push({ x: GOLEM.x + t * c, z: GOLEM.z - t * s, r: 3.4 });
  colliders.push({ x: GOLEM.x + (-2.6 * c + 3.6 * s), z: GOLEM.z + (2.6 * s + 3.6 * c), r: 1.8 });
  return { g, core, eye };
})();

// Floating islands
const islands = [];
const ISLAND_ROCK = triplanar(new THREE.MeshStandardMaterial({ color: '#a89a86', roughness: 0.95 }), TEX.rock, 0.2, 'island');
{
  for (let i = 0; i < 14; i++) {
    const far = i < 9;
    const a = rnd(0, Math.PI * 2), r = far ? rnd(140, 260) : rnd(40, 80);
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = far ? rnd(30, 90) : rnd(26, 40);
    const s = far ? rnd(6, 16) : rnd(2.5, 5);
    const g = new THREE.Group();
    const rockM = new THREE.Mesh(jitterGeo(new THREE.ConeGeometry(1, 1.8, 9, 3), 0.12), M.rock); rockM.rotation.x = Math.PI; rockM.position.y = -0.9; g.add(rockM);
    rockM.material = ISLAND_ROCK;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1, 0.25, 9), new THREE.MeshStandardMaterial({ color: '#6f8f3a', map: BRUSH, roughness: 1 })); top.position.y = 0.1; g.add(top);
    const tr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshStandardMaterial({ color: '#5b7a2e', roughness: 0.9 })); tr.position.set(rnd(-0.3, 0.3), 0.55, rnd(-0.3, 0.3)); g.add(tr);
    g.scale.setScalar(s); g.position.set(x, y, z); g.rotation.y = rnd(0, 6);
    g.traverse(o => { if (o.isMesh) o.castShadow = !far; });
    scene.add(g); islands.push({ g, y, ph: rnd(0, 6) });
  }
}

// =====================================================================
// Particles
// =====================================================================
class Particles {
  constructor(max, additive) {
    this.max = max; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 3); this.s = new Float32Array(max); this.a = new Float32Array(max);
    this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.a, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: innerHeight * 0.5 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;
        void main(){ vC=color; vA=alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*uScale/max(-mv.z,0.1); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: additive
        ? `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = (1.0 - smoothstep(0.0, 0.5, d)); a*=a; gl_FragColor = vec4(vC*a*vA, 1.0); }`
        : `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = (1.0 - smoothstep(0.15, 0.5, d)); gl_FragColor = vec4(vC, a*vA); }`
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(pos, vel, color, size, life, o = {}) {
    const i = this.i; this.i = (this.i + 1) % this.max;
    this.p[i * 3] = pos.x; this.p[i * 3 + 1] = pos.y; this.p[i * 3 + 2] = pos.z;
    this.v[i * 3] = vel.x; this.v[i * 3 + 1] = vel.y; this.v[i * 3 + 2] = vel.z;
    const c = color.isColor ? color : tmpC.set(color);
    const k = o.bright ?? 1;
    this.c[i * 3] = c.r * k; this.c[i * 3 + 1] = c.g * k; this.c[i * 3 + 2] = c.b * k;
    this.life[i] = life; this.ml[i] = life; this.grav[i] = o.grav ?? 0; this.drag[i] = o.drag ?? 1.5;
    this.s0[i] = size; this.s1[i] = o.end ?? 0;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.a[i] !== 0) { this.a[i] = 0; this.s[i] = 0; } continue; }
      this.life[i] -= dt;
      const t = 1 - this.life[i] / this.ml[i];
      const dr = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= dr; this.v[i * 3 + 1] = this.v[i * 3 + 1] * dr - this.grav[i] * dt; this.v[i * 3 + 2] *= dr;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.s[i] = lerp(this.s0[i], this.s1[i], t);
      this.a[i] = Math.min(1, t * 8) * (1 - t * t);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = g.attributes.alpha.needsUpdate = true;
  }
}
const tmpC = new THREE.Color();
const FX = new Particles(LOW ? 2500 : 5000, true);
const SMOKE = new Particles(LOW ? 900 : 1800, false);
const _v = new V3(), _v2 = new V3();
function burst(pos, color, n, speed, size, life, o = {}) {
  for (let i = 0; i < n; i++) {
    _v.set(rnd(-1, 1), rnd(o.up ?? -0.3, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1));
    (o.smoke ? SMOKE : FX).emit(pos, _v, color, size * rnd(0.6, 1.2), life * rnd(0.6, 1.2), o);
  }
}
function ringBurst(pos, color, n, speed, size, life, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    _v.set(Math.cos(a) * speed, o.vy ?? 0.4, Math.sin(a) * speed);
    FX.emit(pos, _v, color, size, life, o);
  }
}

// Light pool
const LIGHTS = [];
for (let i = 0; i < (LOW ? 4 : 7); i++) { const l = new THREE.PointLight('#fff', 0, 20, 2); scene.add(l); LIGHTS.push({ l, t: 0, d: 1, I: 0 }); }
let lightIdx = 0;
function flash(pos, color, I, dur = 0.35, dist = 20) {
  const L = LIGHTS[lightIdx]; lightIdx = (lightIdx + 1) % LIGHTS.length;
  L.l.position.copy(pos); L.l.color.set(color); L.l.distance = dist; L.t = dur; L.d = dur; L.I = I;
}
let shakeAmt = 0;
const shake = a => { shakeAmt = Math.max(shakeAmt, a); };

// Ground telegraph decals
const decalGeo = new THREE.PlaneGeometry(2, 2); decalGeo.rotateX(-Math.PI / 2);
function makeDecal(color, r) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uP: { value: 0 }, uC: { value: new THREE.Color(color) }, uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform float uP,uA; uniform vec3 uC; varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; if(d>1.0) discard;
      float edge = smoothstep(0.9,0.97,d)*(1.0-smoothstep(0.97,1.0,d));
      float fill = step(d,uP)*0.35*(0.6+0.4*d);
      float wave = smoothstep(uP-0.06,uP,d)*step(d,uP)*0.8;
      gl_FragColor = vec4(uC*(edge*1.2+fill+wave)*uA,1.0);} `
  });
  const mesh = new THREE.Mesh(decalGeo, m); mesh.scale.setScalar(r); mesh.renderOrder = 3; scene.add(mesh);
  return mesh;
}
const decals = [];
function telegraph(x, z, r, dur, color, onDone) {
  const d = makeDecal(color, r); d.position.set(x, groundY(x, z) + 0.12, z);
  decals.push({ d, t: 0, dur, onDone });
}

// =====================================================================
// Lands (sanctuaries)
// =====================================================================
for (const L of LANDS) {
  const g = new THREE.Group();
  const stoneCol = { R: '#a7705a', W: '#e9e0cc', U: '#8fa3b5' }[L.id];
  const sm = triplanar(new THREE.MeshStandardMaterial({ color: stoneCol, roughness: 0.9 }), TEX.rock, 0.35, 'menhir' + L.id);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3, h = rnd(2.6, 4.2);
    const st = new THREE.Mesh(sculptMenhir(rnd(0.9, 1.2), h, rnd(0.55, 0.75), Math.random() * 20), sm);
    st.position.set(Math.cos(a) * 4.6, -0.3, Math.sin(a) * 4.6); st.rotation.set(rnd(-0.08, 0.08), -a, rnd(-0.1, 0.1));
    st.castShadow = true; g.add(st);
    colliders.push({ x: L.x + Math.cos(a) * 4.6, z: L.z + Math.sin(a) * 4.6, r: 0.6 });
  }
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.9, 10), sm); ped.position.y = 0.3; ped.castShadow = true; g.add(ped);
  const crystalMat = new THREE.MeshStandardMaterial({ color: COL[L.id], emissive: COL[L.id], emissiveIntensity: 0.15, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.92 });
  const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), crystalMat); cr.scale.y = 1.6; cr.position.y = 2.6; cr.castShadow = true; g.add(cr);
  const glow = glowSprite(COL[L.id], 5, 0.15); glow.position.y = 2.6; g.add(glow);
  const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(COL[L.id]).multiplyScalar(1.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 60, 16, 1, true), beamMat); beam.position.y = 32; g.add(beam);
  colliders.push({ x: L.x, z: L.z, r: 1.3 });
  place(g, L.x, L.z, 0, 0);
  Object.assign(L, { g, cr, crystalMat, glow, beam, beamMat });
  setLandLit(L, L.linked, true);
}
function setLandLit(L, on, instant) {
  L.lit = on;
  L.crystalMat.emissiveIntensity = on ? 3.2 : 0.12;
  L.glow.material.opacity = on ? 0.9 : 0.12;
  L.glow.scale.setScalar(on ? 9 : 4);
  L.beamMat.opacity = on ? 0.16 : 0;
}

// Arena barrier
const barrierMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uA: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uTime,uA; varying vec3 vN; varying vec3 vW; void main(){
    float f = 1.0-abs(vN.z); float bands = 0.5+0.5*sin(vW.y*2.0 - uTime*1.5 + sin(vW.x*0.3+uTime)*2.0);
    vec3 c = mix(vec3(0.25,0.08,0.45), vec3(0.6,0.95,0.7), bands*0.35) * (0.25 + f*1.2) * (0.6+bands*0.6);
    gl_FragColor = vec4(c*uA,1.0);} `
});
const barrier = new THREE.Mesh(new THREE.SphereGeometry(ARENA.r + 2.5, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), barrierMat);
barrier.position.set(ARENA.x, 1.6, ARENA.z); scene.add(barrier);
let barrierUp = true, barrierFade = 1;

// =====================================================================
// Player — the planeswalker
// =====================================================================
function buildMage() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const robeM = new THREE.MeshStandardMaterial({ color: '#3b4a8c', map: BRUSH, roughness: 0.8 });
  const trimM = new THREE.MeshStandardMaterial({ color: '#c9c2d8', roughness: 0.5, metalness: 0.4 });
  const capeM = new THREE.MeshStandardMaterial({ color: '#1b1f3a', map: BRUSH, roughness: 0.9, side: THREE.DoubleSide });
  const pts = [[0.0, 0], [0.66, 0], [0.6, 0.12], [0.5, 0.55], [0.4, 0.95], [0.33, 1.3], [0.3, 1.45], [0.0, 1.5]].map(p => new THREE.Vector2(p[0], p[1]));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), robeM); body.add(robe);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.035, 6, 32), trimM); hem.rotation.x = Math.PI / 2; hem.position.y = 0.06; body.add(hem);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 28), new THREE.MeshStandardMaterial({ color: '#8a2a36', roughness: 0.7 })); sash.rotation.x = Math.PI / 2; sash.position.y = 0.92; body.add(sash);
  const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.55, 24, 1, true), robeM); mantle.position.y = 1.42; body.add(mantle);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.68), robeM);
  hood.material = robeM; hood.position.set(0, 1.78, -0.02); hood.rotation.x = 0.55; hood.scale.set(1, 1.15, 1.1); body.add(hood);
  const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 12), robeM); hoodTip.position.set(0, 1.92, -0.3); hoodTip.rotation.x = -1.1; body.add(hoodTip);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: '#07070c' })); face.position.set(0, 1.72, 0.06); body.add(face);
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#bfe6ff').multiplyScalar(3) });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), eyeM); e.position.set(0.075 * s, 1.74, 0.25); body.add(e); }
  // spark
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3d0').multiplyScalar(6) }));
  spark.position.set(0, 1.25, 0.36); body.add(spark);
  const sparkGlow = glowSprite('#ffe2a8', 1.3, 0.85); sparkGlow.position.copy(spark.position); body.add(sparkGlow);
  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0.38 * s, 1.38, 0); body.add(sh);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 0.75, 10), robeM); sleeve.position.y = -0.36; sh.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: '#c79c7e', roughness: 0.7 })); hand.position.y = -0.77; sh.add(hand);
    sh.rotation.z = 0.25 * s; sh.rotation.x = 0.15;
    arms.push(sh);
  }
  // staff in right hand
  const staff = new THREE.Group(); staff.position.set(0, -0.77, 0); arms[1].add(staff);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.1, 8), new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.7 })); pole.position.y = 0.25; staff.add(pole);
  const prong = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 16, Math.PI * 1.6), trimM); prong.position.y = 1.35; prong.rotation.z = Math.PI * 0.7; staff.add(prong);
  const gemM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c2').multiplyScalar(4) });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), gemM); gem.position.y = 1.38; staff.add(gem);
  const gemGlow = glowSprite('#fff1c2', 0.9, 0.8); gemGlow.position.y = 1.38; staff.add(gemGlow);
  staff.rotation.x = -0.15;
  // cape (cloth simulated in update)
  const capeG = new THREE.PlaneGeometry(0.95, 1.45, 6, 10); capeG.translate(0, -0.72, 0);
  const cape = new THREE.Mesh(capeG, capeM); cape.position.set(0, 1.5, -0.3); body.add(cape);
  const capeBase = Float32Array.from(capeG.attributes.position.array);
  body.traverse(o => { if (o.isMesh && o.material !== eyeM && o !== face && o !== spark) o.castShadow = true; });
  return { root, body, arms, staff, gem, gemM, gemGlow, cape, capeBase, spark, sparkGlow };
}
// ---------------- rigged characters (Tripo mesh + auto-rig, animated in code) ----------------
// Model space: facing +Z, up +Y, the character's left is +X. Rotations are given around those axes,
// so the same pose code works on every rig whatever its bones' local frames.
const AX = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
function makeRig(gltf, height, key = null) {
  const model = SkeletonUtils.clone(gltf.scene);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), k = height / (box.max.y - box.min.y);
  const c = box.getCenter(new V3());
  const root = new THREE.Group(), holder = new THREE.Group(); root.add(holder); holder.add(model);
  holder.scale.setScalar(k); model.position.set(-c.x, -box.min.y, -c.z);
  const bones = {}, rest = {}, axes = {};
  model.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material) { o.material = o.material.clone(); o.material.side = THREE.FrontSide; } }
  });
  const q = new THREE.Quaternion();
  for (const n in bones) {
    const b = bones[n]; rest[n] = b.quaternion.clone();
    b.getWorldQuaternion(q); q.invert();
    axes[n] = AX.map(a => a.clone().applyQuaternion(q).normalize());
  }
  const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion();
  // pose(name, x, y, z): rotation around the model's X, Y, Z axes on top of the rest pose
  const pose = (n, x = 0, y = 0, z = 0) => {
    const b = bones[n]; if (!b) return; const A = axes[n];
    tq.setFromAxisAngle(A[0], x); tq2.setFromAxisAngle(A[1], y); tq.multiply(tq2); tq2.setFromAxisAngle(A[2], z); tq.multiply(tq2);
    b.quaternion.copy(rest[n]).multiply(tq);
  };
  // add(name, x, y, z): extra rotation on top of whatever the bone has now (reactions, death)
  const add = (n, x = 0, y = 0, z = 0) => {
    const b = bones[n]; if (!b) return; const A = axes[n];
    tq.setFromAxisAngle(A[0], x); tq2.setFromAxisAngle(A[1], y); tq.multiply(tq2); tq2.setFromAxisAngle(A[2], z); tq.multiply(tq2);
    b.quaternion.multiply(tq);
  };
  const hipsY0 = bones.Hips ? bones.Hips.position.y : 0;
  return { root, holder, model, bones, pose, add, rest, hipsY0, ph: 0, k, clips: (key && CLIPS[key]) || {}, runW: 1 };
}
// critically-damped-ish spring: no snaps, a touch of overshoot (z < 1) for weight
function spring(o, k, target, dt, f = 6, z = 0.85) {
  const w = 6.2832 * f; let x = o[k] ?? target, v = o[k + 'V'] || 0;
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { v += (w * w * (target - x) - 2 * z * w * v) * h; x += v * h; }
  o[k] = x; o[k + 'V'] = v; return x;
}
const ease2 = x => x * x * (3 - 2 * x);
// humanoid gait + upper body layers. st: { v (m/s), fwd/side (local move dir), cast, dash, turn, t } all smoothed by the caller
function animHumanoid(r, dt, st) {
  const v = st.v || 0, sp = Math.min(1, v / 6.5), stride = 1.05 + 0.5 * sp;
  // phase advances with the distance covered: feet don't slide, cadence follows speed
  const dir = (st.fwd ?? 1) < -0.35 ? -1 : 1;
  const cR = r.clips.run, cW = r.clips.walk;
  if (cR || cW) {
    r.runW = cR && cW ? clamp((v - 2) / 2.5, 0, 1) : cR ? 1 : 0;
    const rateR = cR ? (6.2832 / cR.dur) * Math.min(1.3, v / 5.5) : 0, rateW = cW ? (6.2832 / cW.dur) * Math.min(1.6, v / 1.4) : 0;
    r.ph += dt * (rateW * (1 - r.runW) + rateR * r.runW) * dir;
  } else r.ph += dt * (v / stride) * Math.PI * dir;
  const ph = r.ph, s = Math.sin(ph), c = Math.cos(ph);
  const t = st.t || 0, idle = 1 - sp;
  // strafing: hips turn toward the movement, legs still walk "forward" relative to the hips
  const strafe = clamp((st.side || 0) * (dir > 0 ? 1 : -1), -1, 1) * 0.75 * Math.min(1, sp * 3);
  const breathe = Math.sin(t * 1.6) * 0.022 * idle, shift = Math.sin(t * 0.55) * 0.035 * idle;
  const lean = 0.1 * sp * dir + 0.42 * (st.dash || 0) + (st.acc || 0) * 0.04;
  const turn = clamp(st.turn || 0, -1, 1);
  // pelvis: yaw with the stride, roll on the support leg, soft double bob per cycle
  r.pose('Hips', 0, s * 0.11 * sp + strafe, c * 0.06 * sp + shift - turn * 0.08);
  r.holder.position.y = (0.5 - 0.5 * Math.cos(2 * ph)) * 0.055 * sp - 0.02 * sp;
  r.holder.position.x = shift * 0.6;
  // spine counter-twist, lean into speed and turns
  r.pose('Spine', lean * 0.45 + breathe, -s * 0.14 * sp - strafe * 0.6 - (st.cast || 0) * 0.28, -turn * 0.1 - c * 0.03 * sp);
  r.pose('Spine01', lean * 0.3 + breathe, -strafe * 0.25 + (st.cast || 0) * 0.08, 0);
  r.pose('Spine02', lean * 0.2 + breathe * 0.5, 0, 0);
  r.pose('neck', -lean * 0.35, s * 0.05 * sp, 0);
  r.pose('Head', -lean * 0.3 + Math.sin(t * 0.9) * 0.02 * idle, s * 0.04 * sp + (st.cast || 0) * 0.12 + Math.sin(t * 0.4) * 0.06 * idle, 0);
  // legs: thigh follows sin, the knee folds smoothly during the swing (raised cosine, squared)
  const L = (0.48 + 0.12 * sp) * sp;
  const kl = ease2(0.5 + 0.5 * Math.cos(ph - 0.35)), kr = ease2(0.5 - 0.5 * Math.cos(ph - 0.35));
  const dashTuck = (st.dash || 0) * 0.25;
  r.pose('LeftUpLeg', -s * L - dashTuck, 0, 0.03 * idle);
  r.pose('RightUpLeg', s * L - dashTuck, 0, -0.03 * idle);
  r.pose('LeftLeg', (0.08 + kl * 1.05) * sp + dashTuck, 0, 0);
  r.pose('RightLeg', (0.08 + kr * 1.05) * sp + dashTuck, 0, 0);
  r.pose('LeftFoot', -kl * 0.35 * sp + s * 0.15 * sp, 0, 0);
  r.pose('RightFoot', -kr * 0.35 * sp - s * 0.15 * sp, 0, 0);
  // arms lag a little behind the legs (follow-through), elbows bend more when running
  const sa = Math.sin(ph - 0.45), A = 0.42 * sp, sway = Math.sin(t * 1.2) * 0.035 * idle;
  const cast = st.cast || 0, dash = st.dash || 0;
  const elL = 0.5 + 0.5 * Math.sin(ph - 0.9), elR = 0.5 - 0.5 * Math.sin(ph - 0.9);
  r.pose('LeftShoulder', 0, 0, -sa * 0.04 * sp);
  r.pose('RightShoulder', 0, 0, sa * 0.04 * sp);
  r.pose('LeftArm', sa * A + 0.6 * dash - 0.4 * cast, 0, -0.2 + sway - 0.05 * sp);
  r.pose('LeftForeArm', -0.22 - (0.3 + 0.35 * elL) * sp - 0.55 * cast, 0, 0);
  r.pose('RightArm', (-sa * A + 0.6 * dash) * (1 - cast) - 1.4 * cast, -0.28 * cast, 0.2 - sway + 0.05 * sp + 0.22 * cast);
  r.pose('RightForeArm', -0.22 - (0.3 + 0.35 * elR) * sp * (1 - cast) + 0.12 * cast, 0, 0);
  // motion capture on top of the procedural layer: locomotion (walk/run blend, phase locked to distance), then one-shots
  if (r.bones.Hips) r.bones.Hips.position.y = r.hipsY0;
  const wL = Math.min(1, sp * 2.2) * (1 - 0.85 * dash), p01 = ((r.ph / 6.2832) % 1 + 1) % 1;
  if (cW && cR) { const a1 = wL * (1 - r.runW), b1 = wL * r.runW; const A = b1 >= 0.999 ? 0 : a1 / (1 - b1); applyClip(r, cW, p01, A, CAST_MASK, cast); applyClip(r, cR, p01, b1, CAST_MASK, cast); }
  else if (cR || cW) applyClip(r, cR || cW, p01, wL, CAST_MASK, cast);
  if (r.clips.dash && st.dashP != null && dash > 0.02) applyClip(r, r.clips.dash, st.dashP, dash, null, 0);
  if (r.clips.cast && st.castP != null && cast > 0.02) applyClip(r, r.clips.cast, st.castP, cast, UPPER, 0);
  if (r.clips.slam && st.slamP != null && st.slamW > 0.02) applyClip(r, r.clips.slam, st.slamP, st.slamW, null, 0);
  // hit: a sharp flinch backward that springs back (st.hit is kicked to 1 by the damage code)
  const h = spring(st, 'hitS', st.hit || 0, Math.min(dt, 0.05), 7, 0.45); st.hit = Math.max(0, (st.hit || 0) - dt * 8);
  if (Math.abs(h) > 0.01) { r.add('Spine', -0.28 * h, 0, 0.1 * h); r.add('Spine02', -0.22 * h, 0, 0); r.add('Head', -0.35 * h, 0.15 * h, 0); r.add('LeftArm', 0.3 * h, 0, 0.25 * h); r.add('RightArm', 0.3 * h, 0, -0.25 * h); }
  // death: knees give, the body topples backward from the feet
  const d = spring(st, 'deadS', st.dead ? 1 : 0, Math.min(dt, 0.05), 1.6, 0.75);
  if (d > 0.01) {
    r.add('LeftUpLeg', -0.5 * d, 0, 0); r.add('RightUpLeg', -0.35 * d, 0, 0); r.add('LeftLeg', 0.9 * d, 0, 0); r.add('RightLeg', 0.7 * d, 0, 0);
    r.add('Spine', 0.25 * d, 0, 0); r.add('Head', 0.3 * d, 0.3 * d, 0); r.add('LeftArm', -0.4 * d, 0, 0.9 * d); r.add('RightArm', -0.3 * d, 0, -1.0 * d);
    r.holder.rotation.x = -1.42 * Math.min(1, d); r.holder.position.y -= 0.15 * d;
  } else r.holder.rotation.x = 0;
}
const UPPER = { Spine: 0.6, Spine01: 0.8, Spine02: 1, neck: 1, Head: 1, LeftShoulder: 1, LeftArm: 1, LeftForeArm: 1, LeftHand: 1, RightShoulder: 1, RightArm: 1, RightForeArm: 1, RightHand: 1 };
// clip in 'delta from rest' form; p01 in [0,1]; mask: per-bone factor (UPPER) or attenuation map (CAST_MASK, scaled by k)
function applyClip(r, C, p01, w, mask, k) {
  if (!C || w < 0.01) return;
  const n0 = C.frames, f = C.loop ? p01 * n0 : clamp(p01, 0, 1) * (n0 - 1), i0 = Math.floor(f) % n0, i1 = C.loop ? (i0 + 1) % n0 : Math.min(i0 + 1, n0 - 1), u = f - Math.floor(f);
  for (const n in C.rot) {
    const b = r.bones[n]; if (!b) continue;
    let ww = w;
    if (mask === UPPER) ww *= mask[n] || 0; else if (mask) ww *= 1 - (k || 0) * (mask[n] || 0);
    if (ww < 0.01) continue;
    const a = C.rot[n];
    _qa.set(a[i0 * 4], a[i0 * 4 + 1], a[i0 * 4 + 2], a[i0 * 4 + 3]); _qb.set(a[i1 * 4], a[i1 * 4 + 1], a[i1 * 4 + 2], a[i1 * 4 + 3]);
    _qa.slerp(_qb, u); _qc.copy(r.rest[n]).multiply(_qa);
    b.quaternion.slerp(_qc, Math.min(1, ww));
  }
  if (C.hipsY && r.bones.Hips && mask !== UPPER) { const h = C.hipsY[i0] * (1 - u) + C.hipsY[i1] * u; r.bones.Hips.position.y += h * w; r.holder.position.y *= 1 - Math.min(1, w); }
}
const CAST_MASK = { RightShoulder: 1, RightArm: 1, RightForeArm: 1, RightHand: 1, LeftArm: 0.6, LeftForeArm: 0.6, Spine: 0.4, Spine01: 0.5, Spine02: 0.5, neck: 0.3, Head: 0.3 };
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
// feed animHumanoid from a world velocity + facing, with springs everywhere
function gaitState(st, dt, vel, face, extra = {}) {
  const vx = vel.x, vz = vel.z, v = Math.hypot(vx, vz);
  const fx = Math.sin(face), fz = Math.cos(face);
  const fwd = v > 0.3 ? (vx * fx + vz * fz) / v : 1, side = v > 0.3 ? (vx * fz - vz * fx) / v : 0;
  spring(st, 'v', v, dt, 4, 0.9); spring(st, 'fwd', fwd, dt, 3, 1); spring(st, 'side', side, dt, 3, 1);
  const dYaw = Math.atan2(Math.sin(face - (st.lastFace ?? face)), Math.cos(face - (st.lastFace ?? face))); st.lastFace = face;
  spring(st, 'turn', clamp(dYaw / Math.max(dt, 1e-3) * 0.15, -1, 1), dt, 3, 0.9);
  spring(st, 'acc', clamp(((v - (st.lastV ?? v)) / Math.max(dt, 1e-3)) * 0.05, -1, 1), dt, 2.5, 1); st.lastV = v;
  spring(st, 'cast', extra.cast || 0, dt, extra.cast ? 9 : 3.5, 0.7);
  spring(st, 'dash', extra.dash || 0, dt, 7, 0.75);
  st.t = extra.t ?? 0;
  return st;
}
function buildHero(gltf, key) {
  const H = 2.3, r = makeRig(gltf, H, key);
  r.model.traverse(o => { if (o.isMesh && o.material.map) { o.material.emissive = new THREE.Color('#ffffff'); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.22; } });
  const root = r.root, body = new THREE.Group();
  root.remove(r.holder); root.add(body); body.add(r.holder);
  const hand = new THREE.Object3D(); r.bones.RightHand.add(hand); hand.position.set(0, 9, 3); // bone units (Armature is scaled 1/100)
  const gemM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c2').multiplyScalar(4) });
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.06 / r.k / 0.01, 10, 8), gemM); hand.add(gem);
  const gemGlow = glowSprite('#fff1c2', 0.9 / r.k / 0.01, 0.8); hand.add(gemGlow);
  const handL = new THREE.Object3D(); r.bones.LeftHand.add(handL); handL.position.set(0, 9, 3);
  const glowL = glowSprite('#fff1c2', 0.55 / r.k / 0.01, 0.5); handL.add(glowL);
  const spark = new THREE.Object3D(); spark.position.set(0, 0.68 * H, 0.2); body.add(spark);
  const sparkGlow = glowSprite('#ffe2a8', 0.7, 0.55); spark.add(sparkGlow);
  return { rig: r, glb: true, root, body, gem: hand, gemM, gemGlow, glowL, spark, sparkGlow };
}
function buildMageGLB(gltf) {
  // single textured mesh -> skinned mesh with 2 shoulder bones (arms raised in A-pose)
  let src = null; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh && !src) src = o; });
  const geo = src.geometry.clone(); geo.applyMatrix4(src.matrixWorld);
  geo.computeBoundingBox(); const bb = geo.boundingBox; const Hh = bb.max.y - bb.min.y;
  const k = 2.2 / Hh; const cx = (bb.max.x + bb.min.x) / 2, cz = (bb.max.z + bb.min.z) / 2;
  geo.translate(-cx, -bb.min.y, -cz); geo.scale(k, k, k);
  const H = 2.2, pos = geo.attributes.position, n = pos.count;
  const xs = 0.13 * H, ys = 0.74 * H;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  let tipR = new V3(0, 0, 0), tipL = new V3(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const w = sstep(xs - 0.01 * H, xs + 0.07 * H, Math.abs(x)) * sstep(0.56 * H, 0.64 * H, y);
    si[i * 4] = 0; si[i * 4 + 1] = x < 0 ? 1 : 2; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w;
    if (x < tipR.x && y > 0.6 * H) tipR.set(x, y, z);
    if (x > tipL.x && y > 0.6 * H) tipL.set(x, y, z);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const b0 = new THREE.Bone(), bR = new THREE.Bone(), bL = new THREE.Bone();
  b0.add(bR); b0.add(bL); bR.position.set(-xs, ys, 0); bL.position.set(xs, ys, 0);
  const mat = src.material.clone(); mat.metalness = 0; mat.roughness = 0.8;
  const sk = new THREE.SkinnedMesh(geo, mat); sk.add(b0); sk.bind(new THREE.Skeleton([b0, bR, bL]));
  sk.castShadow = true; sk.receiveShadow = true; sk.frustumCulled = false;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(sk);
  // casting hand: glowing orb at the right-hand tip (follows bone)
  const hand = new THREE.Object3D(); hand.position.copy(tipR).sub(bR.position).add(new V3(0.04, 0.05, 0.05)); bR.add(hand);
  const gemM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c2').multiplyScalar(4) });
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), gemM); hand.add(gem);
  const gemGlow = glowSprite('#fff1c2', 0.9, 0.8); hand.add(gemGlow);
  const handL = new THREE.Object3D(); handL.position.copy(tipL).sub(bL.position); bL.add(handL);
  const glowL = glowSprite('#fff1c2', 0.6, 0.5); handL.add(glowL);
  const spark = new THREE.Object3D(); spark.position.set(0, 0.6 * H, 0.16); body.add(spark);
  const sparkGlow = glowSprite('#ffe2a8', 0.9, 0.7); spark.add(sparkGlow);
  return { glb: true, root, body, bR, bL, gem: hand, gemM, gemGlow, glowL, spark, sparkGlow };
}
const HEROES = { F: GLB.heroF ? buildHero(GLB.heroF, 'hero_f') : null, H: GLB.heroH ? buildHero(GLB.heroH, 'hero_h') : null };
const MAGE_OLD = GLB.mage ? buildMageGLB(GLB.mage) : (() => { const m = buildMage(); m.body.scale.setScalar(1.12); return m; })();
let mage = HEROES[hero.sex] || HEROES.F || MAGE_OLD;
scene.add(mage.root);
function useHeroBody() { const m = HEROES[hero.sex] || HEROES.F || MAGE_OLD; if (m === mage) return; scene.remove(mage.root); mage = m; scene.add(mage.root); }

const P = {
  pos: new V3(SPAWN.x, 0, SPAWN.z), vel: new V3(), face: Math.PI, hp: 120, maxHp: 120,
  dashT: 0, dashCd: 0, dashDir: new V3(), inv: 0, atkCd: 0, cast: 0, castCol: new THREE.Color('#fff1c2'),
  loyalty: 0, shield: 0, lastHurt: -99, alive: true, respawn: { x: SPAWN.x, z: SPAWN.z }, linkT: 0, linkLand: null, hover: 0,
};
const stats = { spells: 0, start: 0, deaths: 0 };

// =====================================================================
// Cards, deck, mana
// =====================================================================
// Real Dominaria United cards (official French names, checked on Scryfall). Effects are our real-time version.
const CARDS = {
  frappe: { name: 'Frappe foudroyante', c: 'R', cost: { R: 1, any: 1 }, type: 'Éphémère', rar: 'C', art: 'img/art_eclair.jpg', game: 'La foudre frappe la cible : 40 dégâts.' },
  tornade: { name: 'Tornade de feu de Jaya', c: 'R', cost: { R: 1, any: 4 }, type: 'Rituel', rar: 'C', art: 'img/art_tornade.jpg', game: 'Une tornade de feu fond sur la zone : 70 dégâts à la cible, puis brûle tout autour pendant 4 s.' },
  devastateur: { name: 'Dévastateur shivân', c: 'R', cost: { R: 1, X: true }, type: 'Créature', sub: 'Dragon et hydre', rar: 'M', art: 'img/art_devastateur.jpg', game: 'X = tout ton mana restant. Un dragon-hydre volant crache le feu ; sa vie et ses dégâts grandissent avec X.' },
  parangon: { name: 'Parangon de Serra', c: 'W', cost: { W: 2, any: 2 }, type: 'Créature', sub: 'Ange', rar: 'M', art: 'img/art_ange.jpg', game: 'Un ange vole à tes côtés et lance des lances de lumière.' },
  detruire: { name: 'Détruire le mal', c: 'W', cost: { W: 1, any: 1 }, type: 'Éphémère', rar: 'C', art: 'img/art_detruire.jpg', game: 'Un rayon sacré : 90 dégâts aux ennemis massifs (prêcheurs, boss), 40 aux autres.' },
  charge: { name: 'Charge héroïque', c: 'W', cost: { W: 2, any: 2 }, type: 'Éphémère', rar: 'C', art: 'img/art_charge.jpg', game: 'Pendant 8 s, toi et tes créatures infligez +60 % de dégâts et tu tires deux fois plus vite.' },
  herbaliste: { name: 'Herbaliste sanctive', c: 'W', cost: { W: 1, any: 1 }, type: 'Créature', sub: 'Humain et clerc', rar: 'C', art: 'img/art_herbaliste.jpg', game: 'Une guérisseuse te suit et te soigne de 4 PV par seconde.' },
  colonie: { name: 'Colonie corallienne', c: 'U', cost: { U: 1, any: 1 }, type: 'Créature', sub: 'Mur', rar: 'U', art: 'img/art_colonie.jpg', game: 'Un mur de corail surgit : il bloque les ennemis et engourdit la cible 3 s.' },
  impulsion: { name: 'Impulsion', c: 'U', cost: { U: 1, any: 1 }, type: 'Éphémère', rar: 'C', art: 'img/art_impulsion.jpg', game: 'Regarde tes 4 prochaines cartes et prends la meilleure en main, tout de suite.' },
  arrestation: { name: 'Arrestation par un citoyen', c: 'W', cost: { W: 2, any: 1 }, type: 'Enchantement', rar: 'C', art: 'img/art_arrestation.jpg', game: 'Une cage de lumière exile l\'ennemi visé tant que l\'enchantement reste en jeu (20 s). Sur le boss : ses attaques ralentissent.' },
  guerre: { name: 'La Guerre des ancêtres dragons', c: 'R', cost: { R: 2, any: 2 }, type: 'Enchantement', sub: 'Saga', rar: 'R', art: 'img/art_guerre.jpg', game: 'Saga, un chapitre toutes les 5 s. I : 25 dégâts à tous les ennemis proches. II : défausse ta main, pioches-en une neuve. III : un dragon rejoint le combat.' },
  dephasage: { name: 'Le déphasage de Zhalfir', c: 'U', cost: { U: 2, any: 2 }, type: 'Enchantement', sub: 'Saga', rar: 'R', art: 'img/art_dephasage.jpg', game: 'Saga. I et II : l\'ennemi le plus proche passe hors phase tant que la saga dure. III : détruit toutes les créatures proches, les tiennes comprises ; 120 dégâts au boss.' },
  main: { name: 'Main à percussion', c: 'R', cost: { R: 1 }, type: 'Enchantement', sub: 'Aura', rar: 'C', art: 'img/art_main.jpg', game: 'Aura sur toi, 20 s : tes dégâts +50 % (créatures comprises), tir plus rapide, +15 % de vitesse.' },
  renflouage: { name: 'Renflouage', c: 'U', cost: { U: 1 }, type: 'Éphémère', rar: 'C', art: 'img/art_contresort.jpg', game: 'Protection 3 s : dégâts réduits, projectiles renvoyés, esquive rechargée.' },
};
const POOL = { R: ['frappe', 'tornade', 'devastateur', 'guerre', 'main'], W: ['detruire', 'charge', 'herbaliste', 'parangon', 'arrestation'], U: ['colonie', 'impulsion', 'renflouage', 'dephasage'] };
const PLANE_COLORS = ['W', 'U', 'R'];
const MANA_ORDER = ['W', 'U', 'B', 'R', 'G'];
const mana = { W: 0, U: 0, B: 0, R: 4, G: 0 }, PER_LAND = 4, MANA_REGEN = 1.5;
const manaT = { W: 0, U: 0, B: 0, R: 0, G: 0 };
let drawPile = [], discard = [], hand = [null, null, null, null], refill = [0, 0, 0, 0];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function resetDeck() {
  drawPile = shuffle(['frappe', 'frappe', 'frappe', 'frappe', 'tornade', 'tornade', 'devastateur', 'devastateur']); discard = []; hand = [null, null, null, null];
  for (let i = 0; i < 4; i++) hand[i] = draw();
}
function draw() {
  if (!drawPile.length) { drawPile = shuffle(discard); discard = []; }
  return drawPile.pop() || null;
}
// lands give mana of the colour chosen when linking (L.gives)
const landsGiving = c => LANDS.filter(L => L.linked && L.gives === c).length;
const manaMax = c => landsGiving(c) * PER_LAND;
const domain = () => new Set(LANDS.filter(L => L.linked && L.gives === L.id).map(L => L.id)).size;
const devotion = c => landsGiving(c);
const powerFor = c => 1 + 0.08 * domain() + 0.12 * Math.max(0, devotion(c) - 1);
const totalMana = () => MANA_ORDER.reduce((s, c) => s + Math.floor(mana[c]), 0);
function canPay(cost) {
  for (const c of MANA_ORDER) if (cost[c] && mana[c] < cost[c]) return false;
  const col = MANA_ORDER.reduce((s, c) => s + (cost[c] || 0), 0);
  return totalMana() - col >= (cost.any || 0) + (cost.X ? 1 : 0);
}
function pay(cost) { // returns { paid, X }
  const paid = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const c of MANA_ORDER) if (cost[c]) { mana[c] -= cost[c]; paid[c] += cost[c]; }
  let need = cost.any || 0;
  while (need > 0) { const c = MANA_ORDER.reduce((b, k) => mana[k] > mana[b] ? k : b, 'W'); if (mana[c] < 1) break; mana[c]--; paid[c]++; need--; }
  let X = 0;
  if (cost.X) for (const c of MANA_ORDER) { const n = Math.floor(mana[c]); mana[c] -= n; paid[c] += n; X += n; }
  return { paid, X };
}
function refund(paid) { for (const c of MANA_ORDER) mana[c] = Math.min(Math.max(manaMax(c), mana[c]), mana[c] + paid[c]); }
function linkedColor(c) { return landsGiving(c) > 0; }

// --- UI: mana
const manaEl = $('mana');
manaEl.innerHTML = MANA_ORDER.map(c => `<div class="mn" id="mn${c}" style="color:${COL[c]}" title="Mana ${NAMES[c]}"><b style="background:${COL[c]}"></b><div class="pips"></div></div>`).join('') + '<div class="mn bonus" id="mnBonus"></div>';
let lastManaKey = '';
function renderMana() {
  const key = MANA_ORDER.map(c => manaMax(c) + ':' + Math.floor(mana[c])).join('|');
  if (key === lastManaKey) return; lastManaKey = key;
  for (const c of MANA_ORDER) {
    const el = $('mn' + c); const mx = manaMax(c), on = mx > 0;
    el.classList.toggle('lock', !on);
    const pips = el.querySelector('.pips'); if (pips.children.length !== Math.max(mx, 1)) pips.innerHTML = '<i></i>'.repeat(Math.max(mx, 1));
    [...pips.children].forEach((p, i) => p.classList.toggle('on', on && i < Math.floor(mana[c])));
  }
  const best = MANA_ORDER.reduce((b, c) => devotion(c) > devotion(b) ? c : b, 'R');
  $('mnBonus').innerHTML = `Domaine ${domain()} · Dévotion ${devotion(best) > 1 ? NAMES[best].toLowerCase() + ' ' + devotion(best) : '–'}`;
}
// --- UI: hand
const handEl = $('hand');
function cardHTML(id, key) {
  const C = CARDS[id];
  const pips = (C.cost.X ? '<i class="gen">X</i>' : '') + (C.cost.any ? `<i class="gen">${C.cost.any}</i>` : '') + MANA_ORDER.map(c => `<i style="--cc:${COL[c]}"></i>`.repeat(C.cost[c] || 0)).join('');
  return `<img src="${C.art}" alt=""><div class="cost">${pips}</div>${key ? `<div class="key">${key}</div>` : ''}<div class="rar r${C.rar}"></div><div class="ty">${C.type}${C.sub ? ' : ' + C.sub.toLowerCase() : ''}</div><div class="nm${C.name.length > 22 ? ' long' : ''}">${C.name}</div>`;
}
for (let i = 0; i < 4; i++) {
  const d = document.createElement('div'); d.className = 'card empty'; d.dataset.i = i; handEl.appendChild(d);
  const go = e => { e.preventDefault(); e.stopPropagation(); castSlot(i); };
  d.addEventListener(TOUCH ? 'touchstart' : 'mousedown', go, { passive: false });
  if (!TOUCH) {
    d.addEventListener('mouseenter', () => { const id = hand[i]; if (!id) return; const C = CARDS[id]; tip.innerHTML = `<b style="color:${COL[C.c]}">${C.name}</b><i>${C.type}${C.sub ? ' : ' + C.sub.toLowerCase() : ''} · Dominaria United</i><br>${C.game}<br><span class="tr">${TYPE_RULE[C.type]}</span>`; tip.classList.remove('hidden'); const r = d.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - 250, r.left) + 'px'; tip.style.top = (r.top - 110) + 'px'; });
    d.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  }
}
const tip = $('tip');
const TYPE_RULE = { 'Rituel': 'Rituel : incantation de 0,6 s, immobile ; un coup reçu l\'interrompt (carte et mana rendus).', 'Éphémère': 'Éphémère : instantané. Lancé pendant qu\'un ennemi prépare une attaque : RÉPONSE (attaque annulée, effet ×1,5).', 'Créature': 'Créature : reste en jeu avec sa vie. 3 au maximum.', 'Enchantement': 'Enchantement : reste en jeu. 2 au maximum.' };
let handKey = '', deckHTML = '';
function renderHand() {
  const key = hand.join(',');
  if (key !== handKey) {
    handKey = key;
    hand.forEach((id, i) => {
      const d = handEl.children[i];
      if (!id) { d.className = 'card empty'; return; }
      if (d.dataset.id !== id || d.classList.contains('empty')) { d.innerHTML = cardHTML(id, TOUCH ? '' : String(i + 1)); d.dataset.id = id; }
      d.className = 'card'; d.style.setProperty('--cc', COL[CARDS[id].c]);
    });
  }
  hand.forEach((id, i) => { if (id) handEl.children[i].classList.toggle('poor', !canPay(CARDS[id].cost)); });
  const di = `Deck ${drawPile.length + discard.length + hand.filter(Boolean).length} · Pioche ${drawPile.length}<br><kbd>Espace</kbd> esquive · <kbd>F</kbd><kbd>G</kbd><kbd>R</kbd> planeswalker · <kbd>E</kbd> lier · <kbd>Tab</kbd> deck`;
  if (di !== deckHTML) { deckHTML = di; $('deckInfo').innerHTML = di; }
}

// =====================================================================
// Input
// =====================================================================
const keys = {};
const mouse = new THREE.Vector2(0, 0); let mouseDown = false;
const aim = new V3();
addEventListener('keydown', e => {
  if (dlgOpen()) { if (['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); nextLine(); } return; }
  keys[e.code] = true;
  if (state !== 'play') return;
  if (e.code === 'Digit1' || e.code === 'Numpad1') castSlot(0);
  if (e.code === 'Digit2' || e.code === 'Numpad2') castSlot(1);
  if (e.code === 'Digit3' || e.code === 'Numpad3') castSlot(2);
  if (e.code === 'Digit4' || e.code === 'Numpad4') castSlot(3);
  if (e.code === 'Space') { e.preventDefault(); dash(); }
  if (e.code === 'KeyQ' || e.code === 'KeyR') ultimate();
  if (e.code === 'KeyF') pwPlus();
  if (e.code === 'Tab') { e.preventDefault(); DECKV.classList.contains('hidden') ? openDeck() : closeDeck(); }
  if (e.code === 'KeyG') pwMinus3();
});
addEventListener('keyup', e => { keys[e.code] = false; });
// keyboard layout: KeyQ on AZERTY maps to "A" physical code KeyQ — keep both
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1); });
let camYaw = 0, rotDrag = null;
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; if (e.button === 0) mouseDown = true; if (e.button === 2 || e.button === 1) rotDrag = e.clientX; });
addEventListener('pointermove', e => { if (rotDrag !== null && e.pointerType !== 'touch') { camYaw -= (e.clientX - rotDrag) * 0.006; rotDrag = e.clientX; } });
addEventListener('pointerup', e => { if (e.button === 2 || e.button === 1) rotDrag = null; });
addEventListener('pointerup', e => { if (e.pointerType === 'touch') return; if (e.button === 0) mouseDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
let zoom = 1;
canvas.addEventListener('wheel', e => { zoom = clamp(zoom + Math.sign(e.deltaY) * 0.1, 0.65, 2.3); }, { passive: true });

// touch joystick + buttons
const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const joyEl = $('joy'), joyKnob = joyEl.firstElementChild;
let touchAtk = false, linkHeld = false;
if (TOUCH) {
  addEventListener('touchstart', e => {
    if (state !== 'play') return;
    for (const t of e.changedTouches) {
      if (t.target.closest('.tb') || t.target.closest('.card')) continue;
      if (t.clientX < innerWidth * 0.45 && joy.id === null) {
        joy.id = t.identifier; joy.ox = t.clientX; joy.oy = t.clientY; joy.x = joy.y = 0;
        joyEl.style.display = 'block'; joyEl.style.left = t.clientX + 'px'; joyEl.style.top = t.clientY + 'px'; joyKnob.style.transform = '';
      }
    }
  }, { passive: true });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) if (t.identifier === joy.id) {
      let dx = t.clientX - joy.ox, dy = t.clientY - joy.oy; const l = Math.hypot(dx, dy), m = 55;
      if (l > m) { dx *= m / l; dy *= m / l; }
      joy.x = dx / m; joy.y = dy / m; joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    }
  }, { passive: true });
  const endT = e => { for (const t of e.changedTouches) if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; joyEl.style.display = 'none'; } };
  addEventListener('touchend', endT); addEventListener('touchcancel', endT);
  // two free fingers: pinch to zoom, twist/drag to turn the camera
  let pinch = null;
  const free = e => [...e.touches].filter(t => t.identifier !== joy.id && !(t.target.closest && (t.target.closest('.tb') || t.target.closest('.card'))));
  addEventListener('touchstart', e => { const f = free(e); if (f.length === 2) pinch = { d: Math.hypot(f[0].clientX - f[1].clientX, f[0].clientY - f[1].clientY), a: Math.atan2(f[1].clientY - f[0].clientY, f[1].clientX - f[0].clientX), z: zoom, y: camYaw }; }, { passive: true });
  addEventListener('touchmove', e => { const f = free(e); if (pinch && f.length === 2) { const d = Math.hypot(f[0].clientX - f[1].clientX, f[0].clientY - f[1].clientY), a = Math.atan2(f[1].clientY - f[0].clientY, f[1].clientX - f[0].clientX); zoom = clamp(pinch.z * pinch.d / d, 0.65, 2.3); camYaw = pinch.y - (a - pinch.a); } }, { passive: true });
  addEventListener('touchend', e => { if (free(e).length < 2) pinch = null; });
  const hold = (el, on, off) => { el.addEventListener('touchstart', e => { e.preventDefault(); on(); }, { passive: false }); el.addEventListener('touchend', e => { e.preventDefault(); off && off(); }, { passive: false }); };
  hold($('bAtk'), () => touchAtk = true, () => touchAtk = false);
  hold($('bDash'), () => dash());
  hold($('bUlt'), () => ultimate());
  hold($('bLink'), () => linkHeld = true, () => linkHeld = false);
}

// =====================================================================
// Enemies
// =====================================================================
const enemies = [];
const allies = [];
const projectiles = [];
const zones = [];

function buildCrawler() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.6, 18, 14), M.oil); torso.scale.set(0.9, 0.62, 1.35); torso.position.y = 0.9; body.add(torso);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 10), M.oil); head.rotation.x = Math.PI / 2; head.position.set(0, 0.95, 0.95); body.add(head);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.eye); e.position.set(0.14 * s, 1.07, 0.85); body.add(e); }
  for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.55, 6), M.bone); sp.position.set(0, 1.25, -0.5 + i * 0.25); sp.rotation.x = -0.5; body.add(sp); }
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.4, 5), M.bone); jaw.position.set(0.15, 0.8, 1.2); jaw.rotation.x = 1.9; body.add(jaw);
  const jaw2 = jaw.clone(); jaw2.position.x = -0.15; body.add(jaw2);
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? 1 : -1, f = i < 2 ? 1 : -1;
    const hip = new THREE.Group(); hip.position.set(0.42 * s, 0.9, 0.42 * f); body.add(hip);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 6), M.oil); up.position.set(0.32 * s, 0.1, 0); up.rotation.z = -1.1 * s; hip.add(up);
    const lo = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.05, 6), M.bone); lo.rotation.x = Math.PI; lo.position.set(0.62 * s, -0.35, 0); hip.add(lo);
    legs.push({ hip, s, f, ph: i % 2 === 0 ? (i < 2 ? 0 : Math.PI) : (i < 2 ? Math.PI : 0) });
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g, body, legs };
}
function buildPreacher() {
  if (GLB.precheur) {
    const r = makeRig(GLB.precheur, 2.35, 'precheur');
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); r.root.remove(r.holder); body.add(r.holder);
    const halo = new THREE.Group(); halo.position.set(0, 2.15, -0.25); body.add(halo);
    for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.5, 5), M.bone); const a = i / 9 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0); sp.rotation.z = a - Math.PI / 2; halo.add(sp); }
    const arms = [new THREE.Object3D(), new THREE.Object3D()]; // driven by the AI, copied onto the bones
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#b388ff').multiplyScalar(3) })); orb.position.set(0, 1.45, 0.65); orb.scale.setScalar(0.01); body.add(orb);
    return { g, body, halo, arms, orb, rig: r, st: { speed: 0, cast: 0, dash: 0, t: 0 }, lastPos: new V3() };
  }
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const pts = [[0, 0], [0.5, 0.05], [0.42, 0.6], [0.3, 1.4], [0.36, 1.8], [0.22, 2.0], [0, 2.05]].map(p => new THREE.Vector2(p[0], p[1]));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), M.oil); body.add(robe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), M.bone); head.scale.set(0.8, 1.45, 0.9); head.position.y = 2.35; body.add(head);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.04), M.eye); slit.position.set(0, 2.35, 0.2); body.add(slit);
  const halo = new THREE.Group(); halo.position.set(0, 2.4, -0.2); body.add(halo);
  for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.7, 5), M.bone); const a = i / 9 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0); sp.rotation.z = a - Math.PI / 2; halo.add(sp); }
  const arms = [];
  for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(0.35 * s, 1.75, 0); body.add(a); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 1.1, 6), M.oil); m.position.y = -0.5; a.add(m); const c = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.35, 5), M.bone); c.position.y = -1.15; c.rotation.x = Math.PI; a.add(c); a.rotation.z = 0.3 * s; arms.push(a); }
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#b388ff').multiplyScalar(3) })); orb.position.set(0, 1.6, 0.6); orb.scale.setScalar(0.01); body.add(orb);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g, body, halo, arms, orb };
}
function buildBoss() {
  if (GLB.aron) {
    const r = makeRig(GLB.aron, 5.4, 'aron');
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); r.root.remove(r.holder); body.add(r.holder);
    const core = new THREE.Object3D(); r.bones.Spine02.add(core); core.position.set(0, 10, 18); // phyrexian heart, through the breastplate
    const coreGlow = glowSprite('#ff3a4a', 2.2 / r.k / 0.01, 0.8); core.add(coreGlow);
    const eyes = glowSprite('#ff2a2a', 0.9 / r.k / 0.01, 0.9); r.bones.Head.add(eyes); eyes.position.set(0, 12, 14);
    const crown = new THREE.Object3D();
    const arms = [{ sh: new THREE.Object3D(), el: new THREE.Object3D(), s: -1 }, { sh: new THREE.Object3D(), el: new THREE.Object3D(), s: 1 }];
    arms.forEach(a => { a.sh.rotation.z = 0.15 * a.s; a.el.rotation.x = -0.4; });
    return { g, body, arms, core, coreGlow, crown, rig: r, st: { speed: 0, cast: 0, dash: 0, t: 0 } };
  }
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const skirtPts = [[0, 3.4], [1.0, 3.3], [1.4, 2.4], [1.9, 1.0], [2.3, 0.1], [2.0, 0.0], [0, 0]].map(p => new THREE.Vector2(p[0], p[1]));
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts.reverse(), 32), M.oil); body.add(skirt);
  const torsoPts = [[0, 0], [1.05, 0.1], [1.35, 0.9], [1.5, 1.7], [1.2, 2.3], [0.55, 2.55], [0, 2.6]].map(p => new THREE.Vector2(p[0], p[1]));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 28), M.oil); torso.position.y = 3.2; body.add(torso);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#b78cff').multiplyScalar(4) })); core.position.set(0, 4.4, 1.05); body.add(core);
  const coreGlow = glowSprite('#9b6bff', 3.5, 0.8); coreGlow.position.copy(core.position); body.add(coreGlow);
  for (let i = 0; i < 5; i++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(1.05 + i * 0.04, 0.07, 6, 20, Math.PI * 0.85), M.bone); rib.position.set(0, 3.7 + i * 0.32, 0.25); rib.rotation.set(Math.PI / 2 + 0.15, 0, Math.PI * 1.075); body.add(rib); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 22, 16), M.oil); head.scale.set(0.85, 1.35, 0.95); head.position.y = 6.45; body.add(head);
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.5, 22, 16, -0.9, 1.8, 0.3, 2.2), M.bone); mask.scale.set(0.9, 1.35, 1.05); mask.position.set(0, 6.45, 0.06); body.add(mask);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), M.eye); slit.position.set(0, 6.45, 0.6); body.add(slit);
  const crown = new THREE.Group(); crown.position.set(0, 6.8, -0.15); body.add(crown);
  for (let i = 0; i < 9; i++) { const a = -1.3 + i / 8 * 2.6; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.7 - Math.abs(a) * 0.35, 6), M.bone); sp.position.set(Math.sin(a) * 0.5, 0.5, -Math.cos(a) * 0.2); sp.rotation.set(-0.5, 0, -a * 0.7); crown.add(sp); }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(1.55 * s, 5.4, 0); body.add(sh);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), M.oil); sh.add(ball);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 6), M.bone); sp.position.set(0.3 * s, 0.4, -0.2 + k * 0.25); sp.rotation.z = -0.6 * s; ball.add(sp); }
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 10), M.oil); up.position.y = -1.2; sh.add(up);
    const el = new THREE.Group(); el.position.y = -2.3; sh.add(el);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 10), M.oil); lo.position.y = -1.1; el.add(lo);
    const claw = new THREE.Group(); claw.position.y = -2.3; el.add(claw);
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.3, 6), M.bone); c.rotation.x = Math.PI; c.position.set((k - 1) * 0.22, -0.5, (k === 1 ? 0.15 : 0)); c.rotation.z = (k - 1) * 0.25; claw.add(c); }
    sh.rotation.z = 0.15 * s; el.rotation.x = -0.4;
    arms.push({ sh, el, s });
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g, body, arms, core, coreGlow, crown };
}

function buildRampantGLB() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  body.add(prepModel(GLB.rampant, 2.5, true));
  return { g, body, legs: [] };
}
function spawnEnemy(type, x, z, camp) {
  let parts, hp, r;
  if (type === 'crawler') { parts = GLB.rampant ? buildRampantGLB() : buildCrawler(); hp = 46; r = 0.8; }
  else if (type === 'preacher') { parts = buildPreacher(); hp = 38; r = 0.6; }
  else { parts = buildBoss(); hp = 1500; r = 2.4; }
  const e = { type, ...parts, pos: new V3(x, groundY(x, z), z), home: new V3(x, 0, z), hp, maxHp: hp, r, camp, state: 'idle', t: rnd(0, 2), aggro: false, face: rnd(0, 6), slow: 0, flashT: 0, cd: rnd(0.5, 2), alive: true, kb: new V3(), dying: 0, ph: rnd(0, 6), hit: false, lunge: new V3() };
  e.g.position.copy(e.pos);
  if (type === 'boss') e.g.scale.setScalar(1.15);
  e.mats = [];
  scene.add(e.g); enemies.push(e);
  // hp bar
  if (type !== 'boss') { e.bar = document.createElement('div'); e.bar.className = 'ehp'; e.bar.innerHTML = '<i></i>'; e.bar.style.display = 'none'; $('fx').appendChild(e.bar); }
  return e;
}
function populate() {
  for (const e of enemies) { scene.remove(e.g); e.bar && e.bar.remove(); }
  enemies.length = 0;
  spawnEnemy('crawler', 5, 33, 't'); spawnEnemy('crawler', -6, 29, 't');
  for (const [t, x, z] of [['crawler', -47, 17], ['crawler', -52, 1], ['crawler', -62, 17], ['preacher', -66, 6], ['preacher', -50, -6]]) spawnEnemy(t, x, z, 'W');
  for (const [t, x, z] of [['crawler', 40, 8], ['crawler', 46, 4], ['preacher', 56, 1], ['preacher', 52, -7], ['crawler', 59, -4]]) spawnEnemy(t, x, z, 'U');
  for (const [t, x, z] of [['crawler', -20, -12], ['crawler', 22, -14], ['preacher', 2, -24], ['crawler', 4, -28]]) spawnEnemy(t, x, z, 'm');
}
let boss = null, bossActive = false;

function damageEnemy(e, dmg, color = '#ffffff', knock = null) {
  if (!e.alive) return;
  if (e.type === 'boss' && !bossActive) return;
  if (P.buffT > 0) dmg = Math.round(dmg * 1.6);
  if (P.auraT > 0) dmg = Math.round(dmg * 1.5);
  e.hp -= dmg; e.flashT = 0.12; e.aggro = true; if (e.st) e.st.hit = e.type === 'boss' ? 0.45 : 1; sfx('touche', 0.4, e.pos, 0.07);
  if (e.camp) for (const o of enemies) if (o.camp === e.camp && o.alive) o.aggro = true;
  if (knock && e.type !== 'boss') e.kb.add(knock);
  if (color !== '#fffff0') P.loyalty = Math.min(10, P.loyalty + dmg / 90); // planeswalker abilities don't refill loyalty
  floatText(e.pos.clone().setY(e.pos.y + (e.type === 'boss' ? 8 : 2.4)), Math.round(dmg), color);
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.alive = false; e.dying = 1; sfx('mort', e.type === 'boss' ? 1 : 0.6, e.pos);
  const p = e.pos.clone(); p.y += e.type === 'boss' ? 4 : 1;
  burst(p, '#140f1c', e.type === 'boss' ? 160 : 40, 8, 0.9, 1.4, { smoke: true, grav: 6, up: 0 });
  burst(p, '#c9a8ff', e.type === 'boss' ? 120 : 24, 9, 0.35, 0.9, { grav: 4 });
  burst(p, '#e7dcc8', e.type === 'boss' ? 40 : 10, 7, 0.25, 1.2, { grav: 14, bright: 0.6 });
  flash(p, '#b388ff', e.type === 'boss' ? 200 : 40, 0.5);
  if (e.bar) e.bar.remove();
  if (e.type === 'boss') onBossDead();
}

function damagePlayer(dmg, src) {
  if (!P.alive || P.inv > 0 || state !== 'play') return;
  if (P.shield > 0) { dmg *= 0.2; ringBurst(P.pos.clone().setY(P.pos.y + 1.2), '#7cc8ff', 14, 5, 0.3, 0.4); }
  P.hp -= dmg; P.lastHurt = time; sfx('blesse', 0.8, null, 0.25); if (mage.st) mage.st.hit = 1;
  P.linkT = 0;
  if (P.channel) interruptChannel();
  $('hurt').style.boxShadow = 'inset 0 0 140px 40px rgba(170,20,30,.55)';
  setTimeout(() => $('hurt').style.boxShadow = 'inset 0 0 140px 40px rgba(170,20,30,0)', 160);
  shake(0.25);
  floatText(P.pos.clone().setY(P.pos.y + 2.4), Math.round(dmg), '#ff6a6a');
  if (src) { _v.subVectors(P.pos, src).setY(0).normalize().multiplyScalar(4); P.vel.add(_v); }
  if (P.hp <= 0) die();
}

// =====================================================================
// Projectiles
// =====================================================================
const projGeo = new THREE.SphereGeometry(1, 12, 8);
const projMats = {};
function projMat(color) { return projMats[color] || (projMats[color] = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3) })); }
function shoot(o) {
  const m = new THREE.Mesh(projGeo, projMat(o.color)); m.scale.setScalar(o.size || 0.18); m.position.copy(o.pos); scene.add(m);
  const glow = glowSprite(o.color, (o.size || 0.18) * 9, 0.8); m.add(glow); glow.scale.setScalar(9);
  const p = { life: 3, r: 0.6, trail: o.color, ...o, mesh: m };
  projectiles.push(p); return p;
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    if (p.arc) { // fireball arcing to point
      p.t += dt / p.dur; const t = Math.min(1, p.t);
      p.pos.lerpVectors(p.from, p.to, t); p.pos.y += Math.sin(t * Math.PI) * p.h;
      if (t >= 1) { p.onHit(p.pos); p.life = 0; }
    } else {
      if (p.homing && p.homing.alive) { _v.subVectors(p.homing.pos, p.pos); _v.y += p.homing.type === 'boss' ? 4 : 1; _v.normalize().multiplyScalar(p.vel.length()); p.vel.lerp(_v, Math.min(1, dt * 6)); }
      p.pos.addScaledVector(p.vel, dt);
      if (p.owner === 'enemy') {
        // counterspell reflect
        if (P.shield > 0 && p.pos.distanceTo(_v2.copy(P.pos).setY(P.pos.y + 1.1)) < 2.5) {
          p.owner = 'player'; p.dmg *= 2; p.color = '#7cc8ff'; p.mesh.material = projMat('#7cc8ff'); p.mesh.children[0].material.color.set('#7cc8ff');
          const tgt = nearestEnemy(P.pos, 30); p.homing = tgt;
          p.vel.multiplyScalar(-1.4); p.life = 3; ringBurst(p.pos, '#7cc8ff', 12, 4, 0.3, 0.4); flash(p.pos, '#4fb4ff', 30, 0.2);
        } else if (p.pos.distanceTo(_v2.copy(P.pos).setY(P.pos.y + 1.0)) < p.r + 0.5) { damagePlayer(p.dmg, p.pos); burst(p.pos, '#b388ff', 14, 5, 0.35, 0.5); p.life = 0; }
      } else {
        for (const e of enemies) {
          if (!e.alive) continue;
          const hy = e.type === 'boss' ? 4 : 1; const er = e.type === 'boss' ? 2.6 : 1;
          if (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < er + p.r && Math.abs(p.pos.y - (e.pos.y + hy)) < (e.type === 'boss' ? 4 : 1.6)) {
            damageEnemy(e, p.dmg, p.color, _v.copy(p.vel).setY(0).normalize().multiplyScalar(2.5));
            burst(p.pos, p.color, 12, 5, 0.3, 0.4); flash(p.pos, p.color, 15, 0.15, 10);
            p.life = 0; break;
          }
        }
      }
      if (p.pos.y < groundY(p.pos.x, p.pos.z) - 0.2) p.life = 0;
    }
    if (Math.random() < 0.9) FX.emit(p.pos, _v.set(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4)), p.color, (p.size || 0.18) * 3.5, 0.35);
    if (p.owner === 'enemy' && Math.random() < 0.5) SMOKE.emit(p.pos, _v.set(0, -0.5, 0), '#100c16', 0.45, 0.6, { grav: 2 });
    p.mesh.position.copy(p.pos);
    if (p.life <= 0) { scene.remove(p.mesh); projectiles.splice(i, 1); }
  }
}
function nearestEnemy(pos, maxD, except) {
  let best = null, bd = maxD;
  for (const e of enemies) { if (!e.alive || e === except || (except && except.has && except.has(e))) continue; const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z); if (d < bd) { bd = d; best = e; } }
  return best;
}

// =====================================================================
// Spells
// =====================================================================
function staffTip() { mage.gem.updateWorldMatrix(true, false); return mage.gem.getWorldPosition(new V3()); }
function getTarget() {
  if (TOUCH) {
    const e = nearestEnemy(P.pos, 22);
    if (e) return { point: e.pos.clone(), enemy: e };
    return { point: P.pos.clone().add(new V3(Math.sin(P.face) * 8, 0, Math.cos(P.face) * 8)), enemy: null };
  }
  const e = nearestEnemy(aim, 4.5);
  return { point: aim.clone(), enemy: e };
}
function faceTo(p) { P.face = Math.atan2(p.x - P.pos.x, p.z - P.pos.z); P.aimT = 0.55; }

function boltMesh(a, b, color, width) {
  const pts = [a.clone()]; const n = 9;
  for (let i = 1; i < n; i++) { const t = i / n; const p = a.clone().lerp(b, t); const off = Math.sin(t * Math.PI) * 0.9; p.x += rnd(-off, off); p.y += rnd(-off, off) * 0.6; p.z += rnd(-off, off); pts.push(p); }
  pts.push(b.clone());
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, width, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4ee').multiplyScalar(5), transparent: true }));
  const outer = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, width * 3.5, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(core, outer); scene.add(g);
  const z = { life: 0.28, max: 0.28, update(dt) { this.life -= dt; const k = this.life / this.max; core.material.opacity = k; outer.material.opacity = 0.45 * k; return this.life > 0; }, dispose() { scene.remove(g); core.geometry.dispose(); outer.geometry.dispose(); } };
  zones.push(z);
}
const SPELLS = {
  eclair(t) {
    const hit = new Set(); let from = staffTip(); let tgt = t.enemy || nearestEnemy(t.point, 6);
    const dmgs = [30, 22, 16];
    if (!tgt) { const to = t.point.clone(); to.y = groundY(to.x, to.z) + 0.2; boltMesh(from, to, '#ff6a2a', 0.05); burst(to, '#ffb08a', 16, 6, 0.3, 0.4); flash(to, '#ff8a5a', 40, 0.2); return; }
    for (let k = 0; k < 3 && tgt; k++) {
      const to = tgt.pos.clone(); to.y += tgt.type === 'boss' ? 4.4 : 1.0;
      boltMesh(from, to, '#ff6a2a', k ? 0.04 : 0.06);
      damageEnemy(tgt, dmgs[k], '#ffb08a', _v.subVectors(tgt.pos, P.pos).setY(0).normalize().multiplyScalar(2));
      burst(to, '#ffc2a0', 20, 7, 0.32, 0.45); flash(to, '#ff7a4a', 60, 0.18);
      hit.add(tgt); from = to;
      let nb = null, bd = 9; for (const e of enemies) { if (!e.alive || hit.has(e)) continue; const d = e.pos.distanceTo(tgt.pos); if (d < bd) { bd = d; nb = e; } }
      tgt = nb;
    }
    shake(0.12);
  },
  boule(t) {
    const from = staffTip(); const to = (t.enemy ? t.enemy.pos.clone() : t.point.clone());
    if (from.distanceTo(to) > 26) to.copy(P.pos).add(_v.subVectors(to, P.pos).setY(0).normalize().multiplyScalar(26));
    to.y = groundY(to.x, to.z) + 0.4;
    const p = shoot({ pos: from.clone(), color: '#ff7a2a', size: 0.42, owner: 'player', arc: true, from, to, t: 0, dur: Math.max(0.35, from.distanceTo(to) / 26), h: 3,
      onHit(pos) {
        for (const e of enemies) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z); if (d < 5.2 + (e.type === 'boss' ? 2 : 0)) damageEnemy(e, Math.round(55 * (1 - d / 9)), '#ffb070', _v.subVectors(e.pos, pos).setY(0).normalize().multiplyScalar(7)); }
        burst(pos, '#ff8a2a', 80, 13, 0.7, 0.7, { up: -0.1 }); burst(pos, '#ffe0a0', 40, 9, 0.5, 0.5);
        burst(pos, '#2a1d18', 30, 5, 1.4, 1.6, { smoke: true, grav: -1.5, up: 0.2 });
        ringBurst(pos, '#ffb060', 36, 12, 0.5, 0.45, { vy: 0.5 });
        flash(pos, '#ff7a2a', 260, 0.5, 30); shake(0.45);
      } });
  },
  braise(t) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(4) })); g.add(core);
    const rockG = jitterGeo(new THREE.DodecahedronGeometry(0.3, 0), 0.06);
    const rm = new THREE.MeshStandardMaterial({ color: '#2b1f1a', roughness: 0.9, flatShading: true });
    for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(rockG, rm); const a = i / 9 * Math.PI * 2; r.position.set(Math.cos(a) * 0.4, rnd(-0.3, 0.3), Math.sin(a) * 0.4); r.rotation.set(rnd(0, 3), rnd(0, 3), 0); g.add(r); }
    for (const s of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 5), rm); horn.position.set(0.22 * s, 0.45, 0.1); horn.rotation.z = -0.4 * s; g.add(horn); }
    g.add(glowSprite('#ff7a2a', 3, 0.7));
    const p = P.pos.clone().add(new V3(Math.sin(P.face + 1.2) * 1.6, 0, Math.cos(P.face + 1.2) * 1.6));
    g.position.copy(p); scene.add(g);
    burst(p, '#ff8a2a', 50, 7, 0.5, 0.6, { up: 0.3 }); flash(p, '#ff6a2a', 80, 0.4);
    allies.push({ type: 'braise', g, pos: p, life: 15, cd: 0, hop: 0, vel: new V3() });
  },
  soin() {
    const p = P.pos.clone();
    P.hp = Math.min(P.maxHp, P.hp + 50);
    floatText(p.clone().setY(p.y + 2.6), '+50', '#fff1c2');
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 16, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe6a8').multiplyScalar(2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    col.position.copy(p).setY(p.y + 8); scene.add(col);
    zones.push({ life: 1.2, update(dt) { this.life -= dt; col.material.opacity = 0.5 * Math.min(1, this.life * 2); col.scale.x = col.scale.z = 1 + (1.2 - this.life) * 0.3; col.position.x = P.pos.x; col.position.z = P.pos.z; return this.life > 0; }, dispose() { scene.remove(col); } });
    for (let i = 0; i < 60; i++) FX.emit(_v2.set(p.x + rnd(-1.4, 1.4), p.y + rnd(0, 1), p.z + rnd(-1.4, 1.4)), _v.set(0, rnd(2, 6), 0), '#ffe6a8', rnd(0.2, 0.45), rnd(0.8, 1.5), { drag: 0.5 });
    ringBurst(p.clone().setY(p.y + 0.3), '#fff1c2', 30, 6, 0.35, 0.6);
    flash(p.clone().setY(p.y + 3), '#ffe6a8', 120, 0.8, 25);
  },
  ange() {
    const g = new THREE.Group();
    const lightM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3d6').multiplyScalar(2.2), transparent: true, opacity: 0.9 });
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.5, 14, 1, true), lightM); robe.position.y = 0.2; g.add(robe);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), lightM); head.position.y = 1.15; g.add(head);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(4) })); halo.position.y = 1.45; halo.rotation.x = Math.PI / 2; g.add(halo);
    const wingShape = new THREE.Shape(); wingShape.moveTo(0, 0); wingShape.bezierCurveTo(0.6, 0.6, 1.6, 0.9, 2.1, 0.7); wingShape.bezierCurveTo(1.7, 0.4, 1.9, 0.1, 1.5, -0.1); wingShape.bezierCurveTo(1.3, -0.2, 1.4, -0.5, 1.0, -0.6); wingShape.bezierCurveTo(0.6, -0.5, 0.4, -0.7, 0.2, -0.5); wingShape.lineTo(0, 0);
    const wingG = new THREE.ShapeGeometry(wingShape, 12);
    const wingM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c2').multiplyScalar(1.6), transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const wings = [];
    for (const s of [-1, 1]) { const w = new THREE.Mesh(wingG, wingM); w.position.set(0.1 * s, 0.85, -0.15); w.scale.set(s, 1, 1); g.add(w); wings.push(w); }
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(3) })); spear.position.set(0.45, 0.6, 0.1); g.add(spear);
    g.add(glowSprite('#fff1c2', 5, 0.55));
    const p = P.pos.clone().setY(P.pos.y + 12); g.position.copy(p); scene.add(g);
    allies.push({ type: 'ange', g, wings, pos: p, life: 18, cd: 1, intro: 1 });
    flash(P.pos.clone().setY(P.pos.y + 4), '#fff1c2', 150, 0.6, 26);
  },
  contre() {
    P.shield = 3.2;
    const m = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uT,uA; varying vec3 vN; varying vec3 vP; void main(){ float f = pow(1.0-abs(vN.z),2.2); float r = step(0.92, fract(vP.y*3.0+uT*0.8)) + step(0.95, fract(atan(vP.z,vP.x)*3.0)); gl_FragColor = vec4(vec3(0.3,0.7,1.0)*(f*1.6 + r*0.4*f + 0.05)*uA, 1.0);} ` }));
    scene.add(m);
    zones.push({ update(dt) { m.position.copy(P.pos).setY(P.pos.y + 1.1); m.material.uniforms.uT.value += dt; m.material.uniforms.uA.value = Math.min(1, P.shield * 2); m.rotation.y += dt * 0.5; return P.shield > 0; }, dispose() { scene.remove(m); } });
    ringBurst(P.pos.clone().setY(P.pos.y + 1.1), '#7cc8ff', 30, 6, 0.35, 0.5);
    flash(P.pos.clone().setY(P.pos.y + 1.5), '#4fb4ff', 80, 0.4);
  },
  givre(t) {
    const c = (t.enemy ? t.enemy.pos : t.point).clone(); c.y = groundY(c.x, c.z);
    const d = makeDecal('#9fdcff', 6.5); d.position.set(c.x, c.y + 0.15, c.z); d.material.uniforms.uP.value = 1;
    const shardG = new THREE.ConeGeometry(0.25, 1.6, 5); const shardM = new THREE.MeshStandardMaterial({ color: '#cfefff', emissive: '#7cc8ff', emissiveIntensity: 0.7, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 });
    const shards = [];
    for (let i = 0; i < 16; i++) { const s = new THREE.Mesh(shardG, shardM); const a = rnd(0, 6.28), r = rnd(0.5, 6); const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; s.position.set(x, groundY(x, z) - 1.2, z); s.rotation.set(rnd(-0.4, 0.4), 0, rnd(-0.4, 0.4)); s.scale.setScalar(rnd(0.6, 1.4)); scene.add(s); shards.push(s); }
    let tick = 0;
    zones.push({ life: 5.5, update(dt) {
      this.life -= dt; tick -= dt;
      d.material.uniforms.uA.value = Math.min(1, this.life);
      for (const s of shards) { const gy = groundY(s.position.x, s.position.z); s.position.y = lerp(s.position.y, this.life > 0.6 ? gy + 0.5 : gy - 1.5, dt * 6); }
      for (let i = 0; i < 4; i++) FX.emit(_v2.set(c.x + rnd(-6, 6), c.y + rnd(4, 8), c.z + rnd(-6, 6)), _v.set(rnd(-3, 3), -rnd(4, 8), rnd(-1, 1)), '#dff4ff', rnd(0.12, 0.25), 1, { drag: 0.2, bright: 0.8 });
      if (tick <= 0) { tick = 0.5; for (const e of enemies) if (e.alive && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < 6.5 + (e.type === 'boss' ? 2 : 0)) { damageEnemy(e, 9, '#bfe8ff'); e.slow = 2; } }
      return this.life > 0;
    }, dispose() { scene.remove(d); shards.forEach(s => scene.remove(s)); } });
    burst(c.clone().setY(c.y + 1), '#cfefff', 60, 9, 0.4, 0.8);
    flash(c.clone().setY(c.y + 2), '#7cc8ff', 120, 0.5, 26); shake(0.15);
  },
};
Object.assign(SPELLS, {
  frappe(t) {
    const from = staffTip(); const e = t.enemy || nearestEnemy(t.point, 6);
    const to = e ? e.pos.clone().setY(e.pos.y + (e.type === 'boss' ? 4.4 : 1)) : t.point.clone().setY(groundY(t.point.x, t.point.z) + 0.2);
    boltMesh(from, to, '#ff6a2a', 0.07);
    if (e) damageEnemy(e, Math.round(40 * t.m), '#ffb08a', _v.subVectors(e.pos, P.pos).setY(0).normalize().multiplyScalar(3));
    burst(to, '#ffc2a0', 26, 8, 0.35, 0.45); flash(to, '#ff7a4a', 90, 0.2); shake(0.12);
  },
  tornade(t) {
    const c = (t.enemy ? t.enemy.pos : t.point).clone(); c.y = groundY(c.x, c.z);
    if (t.enemy) damageEnemy(t.enemy, Math.round(70 * t.m), '#ffb070');
    flash(c.clone().setY(c.y + 3), '#ff7a2a', 220, 0.6, 30); shake(0.35);
    let tick = 0, ang = 0;
    zones.push({ life: 4, update(dt) {
      this.life -= dt; tick -= dt; ang += dt * 9;
      const tgt = nearestEnemy(c, 14); if (tgt) { _v.subVectors(tgt.pos, c).setY(0); if (_v.length() > 0.5) c.addScaledVector(_v.normalize(), dt * 3.5); }
      c.y = groundY(c.x, c.z);
      for (let k = 0; k < 7; k++) { const h = rnd(0, 7), r = 0.4 + h * 0.28, a = ang + rnd(0, 6.28); FX.emit(_v2.set(c.x + Math.cos(a) * r, c.y + h, c.z + Math.sin(a) * r), _v.set(-Math.sin(a) * 6, 1.5, Math.cos(a) * 6), pick(['#ff6a2a', '#ffb050', '#ffe08a']), rnd(0.3, 0.6), 0.4, { drag: 3 }); }
      if (Math.random() < 0.5) SMOKE.emit(_v2.set(c.x, c.y + 7, c.z), _v.set(rnd(-1, 1), 1, rnd(-1, 1)), '#2a1d18', 1.2, 1.2, { grav: -1 });
      if (tick <= 0) { tick = 0.4; for (const e of enemies) if (e.alive && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < 3.6 + (e.type === 'boss' ? 2 : 0)) damageEnemy(e, Math.round(9 * t.m), '#ffb070', _v.subVectors(e.pos, c).setY(0).normalize().multiplyScalar(2)); }
      return this.life > 0;
    }, dispose() {} });
  },
  devastateur(t) {
    const X = Math.max(1, t.X), g = new THREE.Group();
    const bodyM = new THREE.MeshStandardMaterial({ color: '#8a2414', roughness: 0.5, metalness: 0.2, emissive: '#ff4a1a', emissiveIntensity: 0.25 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), bodyM); body.scale.set(0.8, 0.7, 1.5); g.add(body);
    const heads = [];
    for (let k = -1; k <= 1; k++) { const n = new THREE.Group(); n.position.set(k * 0.35, 0.2, 0.7); n.rotation.set(-0.5, k * 0.4, 0); g.add(n); const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.9, 8), bodyM); neck.position.y = 0.45; n.add(neck); const hd = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.5, 8), bodyM); hd.position.set(0, 0.95, 0.12); hd.rotation.x = 1.3; n.add(hd); heads.push(hd); }
    const wingG = new THREE.ShapeGeometry((() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.8, 0.7); sh.lineTo(1.6, -0.1); sh.lineTo(2.2, -0.4); sh.lineTo(1.2, -0.5); sh.lineTo(0.2, -0.3); sh.lineTo(0, 0); return sh; })());
    const wingM = new THREE.MeshStandardMaterial({ color: '#c2401c', side: THREE.DoubleSide, roughness: 0.6, emissive: '#ff5a1a', emissiveIntensity: 0.2 });
    const wings = [-1, 1].map(sd => { const w = new THREE.Mesh(wingG, wingM); w.position.set(0.2 * sd, 0.2, 0); w.scale.set(sd, 1, 1); g.add(w); return w; });
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.4, 6), bodyM); tail.rotation.x = -Math.PI / 2; tail.position.z = -1.2; g.add(tail);
    g.add(glowSprite('#ff7a2a', 3, 0.4));
    const sc = 0.8 + Math.min(X, 8) * 0.12; g.scale.setScalar(sc);
    const p = P.pos.clone().setY(P.pos.y + 8); g.position.copy(p); scene.add(g);
    summonCap(); flash(P.pos.clone().setY(P.pos.y + 5), '#ff6a2a', 160, 0.6, 28);
    floatText(P.pos.clone().setY(P.pos.y + 3), 'X = ' + X, '#ffb070');
    allies.push({ type: 'dragon', creature: true, g, wings, heads, pos: p, life: 22, cd: 1, hp: 40 + 20 * X, dmg: Math.round((10 + 6 * X) * t.m) });
  },
  parangon(t) { summonCap(); SPELLS.ange(t); const a = allies.at(-1); a.creature = true; a.m = t.m; },
  detruire(t) {
    const e = t.enemy || nearestEnemy(t.point, 8) || nearestEnemy(P.pos, 20); if (!e) return;
    const big = e.type === 'boss' || e.maxHp >= 40;
    const p = e.pos.clone();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 30, 20, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d6').multiplyScalar(3), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    col.position.copy(p).setY(p.y + 15); scene.add(col);
    zones.push({ life: 0.6, update(dt) { this.life -= dt; col.material.opacity = this.life; col.scale.x = col.scale.z = 1 + (0.6 - this.life); return this.life > 0; }, dispose() { scene.remove(col); } });
    damageEnemy(e, Math.round((big ? 90 : 40) * t.m), '#fff1c2');
    burst(p.clone().setY(p.y + 1), '#fff1c2', 50, 9, 0.4, 0.6); flash(p.clone().setY(p.y + 3), '#fff1c2', 220, 0.4, 26); shake(0.2);
  },
  charge(t) {
    P.buffT = 8; ringBurst(P.pos.clone().setY(P.pos.y + 0.6), '#ffd27a', 40, 9, 0.45, 0.6); flash(P.pos.clone().setY(P.pos.y + 2), '#ffd27a', 140, 0.5, 24);
    floatText(P.pos.clone().setY(P.pos.y + 3), 'Charge !', '#ffd27a');
  },
  herbaliste(t) {
    const g = new THREE.Group(), robe = new THREE.MeshStandardMaterial({ color: '#f1ead8', roughness: 0.8 });
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 12), robe); b.position.y = 0.6; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#c79c7e' })); h.position.y = 1.32; g.add(h);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, 1.6), new THREE.MeshStandardMaterial({ color: '#d9b45a' })); hood.position.y = 1.36; g.add(hood);
    { const gs = glowSprite('#c8ffb0', 1.6, 0.5); gs.position.set(0.3, 1, 0.2); g.add(gs); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const p = P.pos.clone().add(new V3(1.5, 0, 1)); g.position.copy(p); scene.add(g); summonCap();
    allies.push({ type: 'herb', creature: true, g, pos: p, life: 18, cd: 0, m: t.m });
  },
  colonie(t) {
    const tgt = t.enemy || nearestEnemy(t.point, 8) || nearestEnemy(P.pos, 18);
    const c = P.pos.clone().lerp(tgt ? tgt.pos : t.point, 0.5); c.y = groundY(c.x, c.z);
    const g = new THREE.Group(), m1 = new THREE.MeshStandardMaterial({ color: '#4fb4c8', roughness: 0.4, emissive: '#1a6a8a', emissiveIntensity: 0.4 }), m2 = new THREE.MeshStandardMaterial({ color: '#ff8aa8', roughness: 0.5 });
    for (let k = 0; k < 14; k++) { const br = new THREE.Mesh(new THREE.ConeGeometry(rnd(0.12, 0.3), rnd(1.2, 2.8), 6), k % 3 ? m1 : m2); br.position.set(rnd(-1.6, 1.6), 0.6, rnd(-0.4, 0.4)); br.rotation.set(rnd(-0.4, 0.4), 0, rnd(-0.5, 0.5)); g.add(br); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.position.copy(c).setY(c.y - 2.5); g.lookAt(P.pos.x, c.y - 2.5, P.pos.z); scene.add(g); summonCap();
    const col = { x: c.x, z: c.z, r: 1.8 }; colliders.push(col);
    if (tgt) { tgt.stun = Math.max(tgt.stun || 0, tgt.type === 'boss' ? 1.5 : 3); tgt.state = tgt.type === 'boss' ? 'recover' : 'idle'; tgt.wt = 0.5; floatText(tgt.pos.clone().setY(tgt.pos.y + 2.6), 'Engourdi', '#9fdcff'); }
    burst(c.clone().setY(c.y + 0.5), '#7cd8e8', 40, 7, 0.4, 0.6); flash(c.clone().setY(c.y + 2), '#4fb4ff', 120, 0.4);
    allies.push({ type: 'wall', creature: true, g, pos: c, life: 12, col });
  },
  impulsion(t) {
    if (drawPile.length < 4) { drawPile = shuffle(discard).concat(drawPile); discard = []; }
    const top = drawPile.splice(-4, 4); if (!top.length) return;
    const score = id => (canPay(CARDS[id].cost) ? 100 : 0) + Object.values(CARDS[id].cost).reduce((a, v) => a + (typeof v === 'number' ? v : 2), 0);
    top.sort((a, b) => score(a) - score(b)); const best = top.pop(); drawPile.unshift(...top);
    hand[t.slot] = best; refill[t.slot] = 0;
    ringBurst(P.pos.clone().setY(P.pos.y + 1.5), '#4fb4ff', 20, 4, 0.3, 0.4); floatText(P.pos.clone().setY(P.pos.y + 3), CARDS[best].name, '#9fdcff');
  },
  renflouage(t) { SPELLS.contre(t); P.dashCd = 0; },
});
// ---------------- enchantments (2 max, shown under the planeswalker card) ----------------
const enchants = [];
function addEnchant(id, o) {
  while (enchants.length >= 2) endEnchant(enchants[0]);
  const en = Object.assign({ id, t: 0, dur: 20, chap: 0 }, o); enchants.push(en); renderEnchants(); return en;
}
function endEnchant(en) {
  const k = enchants.indexOf(en); if (k < 0) return; enchants.splice(k, 1);
  en.onEnd && en.onEnd(); renderEnchants();
}
function updateEnchants(dt) {
  for (const en of enchants.slice()) {
    en.t += dt; en.onTick && en.onTick(dt);
    if (en.chapters) { const c = Math.min(en.chapters.length, 1 + Math.floor(en.t / 5)); while (en.chap < c) { en.chap++; sfx('saga', 0.8); en.chapters[en.chap - 1](); floatText(P.pos.clone().setY(P.pos.y + 3.2), CARDS[en.id].name.split(' ').slice(-2).join(' ') + ' — ' + ['I', 'II', 'III'][en.chap - 1], COL[CARDS[en.id].c]); renderEnchants(); } }
    if (en.t >= en.dur) endEnchant(en);
  }
  const box = $('enchSlot');
  enchants.forEach((en, i) => { const b = box.children[i]?.querySelector('.eb i'); if (b) b.style.transform = `scaleX(${Math.max(0, 1 - en.t / en.dur)})`; });
}
function renderEnchants() {
  $('enchSlot').innerHTML = enchants.map(en => { const C = CARDS[en.id]; return `<div class="ench" style="--cc:${COL[C.c]}"><img src="${C.art}" alt=""><div><b>${C.name}</b>${en.chapters ? `<span class="ch">${['I', 'II', 'III'].map((r, k) => `<i class="${k < en.chap ? 'on' : ''}">${r}</i>`).join('')}</span>` : ''}<div class="eb"><i></i></div></div></div>`; }).join('');
}
// exile / phase out an enemy until released
function banish(e, col) {
  e.jailed = true; e.alive = false; e.g.visible = false; if (e.bar) e.bar.style.display = 'none';
  burst(e.pos.clone().setY(e.pos.y + 1), col, 40, 5, 0.35, 0.6); ringBurst(e.pos.clone().setY(e.pos.y + 0.5), col, 30, 6, 0.3, 0.5);
}
function unbanish(e, col) {
  if (!e.jailed) return; e.jailed = false;
  const L = LANDS.find(l => l.id === e.camp);
  if (L && L.linked) { scene.remove(e.g); e.bar && e.bar.remove(); const k = enemies.indexOf(e); if (k >= 0) enemies.splice(k, 1); return; } // its land is freed: it never comes back
  e.alive = true; e.g.visible = true; e.state = 'idle'; e.stun = 1;
  burst(e.pos.clone().setY(e.pos.y + 1), col, 30, 5, 0.35, 0.5);
}
Object.assign(SPELLS, {
  arrestation(t) {
    const e = t.enemy || nearestEnemy(t.point, 8) || nearestEnemy(P.pos, 20); if (!e) return;
    flash(e.pos.clone().setY(e.pos.y + 2), '#fff1c2', 180, 0.5, 24);
    if (e.type === 'boss') { addEnchant('arrestation', { onTick(dt) { if (e.alive) e.cd += dt * 0.45; } }); floatText(e.pos.clone().setY(e.pos.y + 8), 'Entravé', '#fff1c2'); return; }
    banish(e, '#fff1c2'); addEnchant('arrestation', { onEnd() { unbanish(e, '#fff1c2'); } });
  },
  guerre(t) {
    addEnchant('guerre', { dur: 15.2, chapters: [
      () => { flash(P.pos.clone().setY(P.pos.y + 4), '#ff6a2a', 260, 0.7, 40); shake(0.4); for (const e of enemies) if (e.alive && e.pos.distanceTo(P.pos) < 25) { damageEnemy(e, Math.round(25 * t.m), '#ffb070'); burst(e.pos.clone().setY(e.pos.y + 1), '#ff8a2a', 20, 6, 0.4, 0.5); } },
      () => { for (let i = 0; i < 4; i++) { if (hand[i]) discard.push(hand[i]); hand[i] = draw(); refill[i] = 0; } handKey = ''; ringBurst(P.pos.clone().setY(P.pos.y + 1.5), '#ff6a2a', 30, 6, 0.3, 0.5); },
      () => SPELLS.devastateur({ ...t, X: 4 }),
    ] });
  },
  dephasage(t) {
    const gone = [];
    const phase = () => { const e = enemies.filter(x => x.alive && x.type !== 'boss').sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; if (e && e.pos.distanceTo(P.pos) < 25) { banish(e, '#4fb4ff'); gone.push(e); } };
    addEnchant('dephasage', { dur: 15.2, chapters: [phase, phase, () => {
      flash(P.pos.clone().setY(P.pos.y + 4), '#4fb4ff', 300, 0.8, 40); shake(0.5);
      for (const e of enemies) if (e.alive && e.pos.distanceTo(P.pos) < 25) { if (e.type === 'boss') damageEnemy(e, Math.round(120 * t.m), '#9fdcff'); else killEnemy(e); }
      for (const a of allies) if (a.creature) a.life = 0;
    }], onEnd() { gone.forEach(e => unbanish(e, '#4fb4ff')); } });
  },
  main(t) {
    addEnchant('main', { onTick(dt) { P.auraT = 1; if (Math.random() < 0.5) FX.emit(staffTip(), _v2.set(rnd(-1, 1), 1.5, rnd(-1, 1)), pick(['#ff6a2a', '#ffb050']), 0.2, 0.4); }, onEnd() { P.auraT = 0; } });
    burst(P.pos.clone().setY(P.pos.y + 1.4), '#ff8a2a', 40, 6, 0.35, 0.5); floatText(P.pos.clone().setY(P.pos.y + 3), 'Main à percussion', '#ffb070');
  },
});
function openDeck() {
  if (state !== 'play') return;
  const all = [...drawPile, ...discard, ...hand.filter(Boolean)];
  const cnt = {}; all.forEach(id => cnt[id] = (cnt[id] || 0) + 1);
  const ids = Object.keys(cnt).sort((a, b) => MANA_ORDER.indexOf(CARDS[a].c) - MANA_ORDER.indexOf(CARDS[b].c) || a.localeCompare(b));
  const v = DECKV;
  v.innerHTML = `<div class="dh"><h2>Ton deck · ${all.length} cartes</h2><button class="btn" id="deckClose">Reprendre</button></div><p>Retire les cartes dont tu ne veux plus (8 cartes minimum). Le jeu est en pause.</p><div class="vols"><label>Musique <input type="range" min="0" max="1" step="0.05" value="${AUD.vol.mus}" data-v="mus"></label><label>Effets <input type="range" min="0" max="1" step="0.05" value="${AUD.vol.sfx}" data-v="sfx"></label></div><div class="dg">${ids.map(id => `<div class="dc"><div class="card" style="--cc:${COL[CARDS[id].c]}">${cardHTML(id)}</div><div class="dn">×${cnt[id]}</div><button class="rm" data-id="${id}" ${all.length <= 8 ? 'disabled' : ''}>Retirer 1</button></div>`).join('')}</div>`;
  v.classList.remove('hidden');
  $('deckClose').onclick = closeDeck;
  v.querySelectorAll('[data-v]').forEach(r => r.oninput = () => AUD.setVol(r.dataset.v, +r.value));
  v.querySelectorAll('.rm').forEach(b => b.onclick = () => {
    const id = b.dataset.id;
    for (const pile of [drawPile, discard]) { const k = pile.indexOf(id); if (k >= 0) { pile.splice(k, 1); return openDeck(); } }
    const k = hand.indexOf(id); if (k >= 0) { hand[k] = null; refill[k] = 0.5; handKey = ''; } openDeck();
  });
}
function closeDeck() { DECKV.classList.add('hidden'); }
function windupEnemy() {
  let best = null, bd = 18;
  for (const e of enemies) {
    if (!e.alive) continue;
    const busy = e.type === 'boss' ? ['slam', 'barrage', 'wave'].includes(e.state) : e.state === 'windup';
    const d = e.pos.distanceTo(P.pos); if (busy && d < bd) { bd = d; best = e; }
  }
  return best;
}
function castSlot(i) {
  if (state !== 'play' || !P.alive || P.channel) return;
  const id = hand[i]; if (!id) return;
  const C = CARDS[id]; const el = handEl.children[i];
  if (!canPay(C.cost)) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return; }
  const { paid, X } = pay(C.cost);
  hand[i] = null; refill[i] = 0.7;
  const t = getTarget(); faceTo(t.point); t.m = powerFor(C.c); t.X = X; t.slot = i;
  tip.classList.add('hidden');
  if (C.type === 'Rituel') { // incantation
    P.channel = { id, i, t, paid, time: 0.6, max: 0.6 }; refill[i] = 99;
    P.cast = 0.7; P.castCol.set(COL[C.c]);
    const ring = makeDecal(COL[C.c], 1.6); ring.position.copy(P.pos).setY(groundY(P.pos.x, P.pos.z) + 0.12); P.channel.ring = ring;
    return;
  }
  if (C.type === 'Éphémère') {
    const w = windupEnemy();
    if (w) { // RÉPONSE : the enemy's attack is cancelled
      w.state = 'recover'; w.wt = 1.2; w.stun = Math.max(w.stun || 0, w.type === 'boss' ? 0.8 : 1.2);
      if (w.orb) { w.orb.scale.setScalar(0.01); w.arms && w.arms.forEach(a => a.rotation && (a.rotation.x = 0)); }
      t.m *= 1.5; P.loyalty = Math.min(10, P.loyalty + 1);
      floatText(w.pos.clone().setY(w.pos.y + (w.type === 'boss' ? 8 : 3)), 'RÉPONSE !', '#9fdcff');
      ringBurst(w.pos.clone().setY(w.pos.y + 1), '#9fdcff', 30, 8, 0.4, 0.5); flash(w.pos, '#9fdcff', 120, 0.3);
    }
  }
  resolveCard(id, t);
}
const CARD_SFX = { frappe: 'frappe', tornade: 'tornade', devastateur: 'dragon', parangon: 'sacre', detruire: 'sacre', charge: 'charge', herbaliste: 'soin', colonie: 'corail', impulsion: 'pioche', renflouage: 'bouclier', arrestation: 'enchant', guerre: 'enchant', dephasage: 'enchant', main: 'enchant' };
function resolveCard(id, t) {
  const C = CARDS[id]; sfx(CARD_SFX[id] || 'enchant', 0.9);
  discard.push(id);
  P.cast = 0.45; P.castCol.set(COL[C.c]);
  SPELLS[id](t);
  stats.spells++;
  burst(staffTip(), COL[C.c], 20, 4, 0.3, 0.4);
}
function updateChannel(dt) {
  const ch = P.channel; if (!ch) return;
  ch.time -= dt; P.cast = Math.max(P.cast, 0.2);
  ch.ring.position.set(P.pos.x, groundY(P.pos.x, P.pos.z) + 0.12, P.pos.z);
  ch.ring.material.uniforms.uP.value = 1 - ch.time / ch.max;
  for (let k = 0; k < 2; k++) { const a = rnd(0, 6.28); FX.emit(P.pos.clone().add(_v.set(Math.cos(a) * 1.4, 0.2, Math.sin(a) * 1.4)), _v2.set(0, 2.5, 0), COL[CARDS[ch.id].c], 0.25, 0.5); }
  if (ch.time <= 0) { scene.remove(ch.ring); P.channel = null; refill[ch.i] = 0.4; resolveCard(ch.id, ch.t); }
}
function interruptChannel() {
  const ch = P.channel; if (!ch) return;
  scene.remove(ch.ring); P.channel = null;
  refund(ch.paid);
  if (!hand[ch.i]) hand[ch.i] = ch.id; else drawPile.push(ch.id);
  refill[ch.i] = 0;
  floatText(P.pos.clone().setY(P.pos.y + 2.8), 'Interrompu', '#ffb0a0');
}
function summonCap(type) {
  const mine = allies.filter(a => a.creature);
  if (mine.length >= 3) { mine[0].life = 0; }
}
function basicAttack() {
  if (P.atkCd <= 0 && state === 'play' && P.alive) sfx('trait', 0.45, null, 0.08);
  if (P.atkCd > 0 || !P.alive) return;
  P.atkCd = P.buffT > 0 ? 0.15 : P.auraT > 0 ? 0.2 : 0.3;
  let dir;
  const from = staffTip();
  let target = null;
  if (TOUCH) target = nearestEnemy(P.pos, 20);
  else target = nearestEnemy(aim, 3);
  const to = target ? target.pos.clone().setY(target.pos.y + (target.type === 'boss' ? 4 : 1)) : (TOUCH ? P.pos.clone().add(new V3(Math.sin(P.face) * 10, 1.2, Math.cos(P.face) * 10)) : aim.clone().setY(aim.y + 1.1));
  faceTo(to);
  dir = to.sub(from).normalize().multiplyScalar(32);
  shoot({ pos: from.clone(), vel: dir, color: '#ffe6b0', size: 0.12, owner: 'player', dmg: 9, life: 0.8, homing: target });
  P.cast = Math.max(P.cast, 0.15); P.castCol.set('#fff1c2');
}
function dash() {
  if (state !== 'play' || P.dashCd > 0 || !P.alive || P.channel) return;
  const mv = moveVector();
  if (mv.lengthSq() < 0.01) mv.set(Math.sin(P.face), 0, Math.cos(P.face));
  sfx('esquive', 0.7); P.dashDir.copy(mv).normalize(); P.dashT = 0.22; P.dashCd = 0.9; P.inv = 0.32;
  burst(P.pos.clone().setY(P.pos.y + 1), '#bfe6ff', 24, 5, 0.35, 0.4);
}
function pwPlus() {
  if (state !== 'play' || !P.alive || P.plusCd > 0) return;
  P.plusCd = 10; P.loyalty = Math.min(10, P.loyalty + 1); sfx('bouclier', 0.8);
  for (const c of MANA_ORDER) if (manaMax(c)) mana[c] = Math.min(manaMax(c), mana[c] + 1);
  P.shield = Math.max(P.shield, 2); P.cast = 0.4; P.castCol.set(hero.spark);
  ringBurst(P.pos.clone().setY(P.pos.y + 1), hero.spark, 40, 6, 0.4, 0.6); flash(P.pos.clone().setY(P.pos.y + 2), hero.spark, 120, 0.4);
  floatText(P.pos.clone().setY(P.pos.y + 3), '+1', hero.spark);
}
function pwMinus3() {
  if (state !== 'play' || !P.alive || P.loyalty < 3 || P.channel) return;
  const t = getTarget(); const d = _v.subVectors(t.point, P.pos).setY(0);
  if (d.length() > 10) d.setLength(10);
  const to = P.pos.clone().add(d);
  if (Math.hypot(to.x, to.z) > BOUND - 3 || (barrierUp && Math.hypot(to.x - ARENA.x, to.z - ARENA.z) < ARENA.r + 3)) { floatText(P.pos.clone().setY(P.pos.y + 3), 'Impossible', '#ffb0a0'); return; }
  P.loyalty -= 3; sfx('tp', 1);
  burst(P.pos.clone().setY(P.pos.y + 1), hero.spark, 50, 6, 0.4, 0.5);
  P.pos.x = to.x; P.pos.z = to.z; P.pos.y = groundY(to.x, to.z) + 0.4; P.inv = 1; P.cast = 0.5; P.castCol.set(hero.spark);
  const c = P.pos.clone().setY(P.pos.y + 1);
  ringBurst(c, hero.spark, 70, 12, 0.5, 0.6); flash(c, hero.spark, 220, 0.5, 30); shake(0.3);
  for (const e of enemies) if (e.alive && e.pos.distanceTo(P.pos) < 5 + (e.type === 'boss' ? 2 : 0)) damageEnemy(e, 60, '#fffff0', _v.subVectors(e.pos, P.pos).setY(0).normalize().multiplyScalar(6));
}
function ultimate() {
  if (state !== 'play' || P.loyalty < 8 || !P.alive) return;
  sfx('ultime', 1);
  P.loyalty -= 8; P.cast = 0.8; P.hover = 1.6; P.inv = 1;
  const c = P.pos.clone().setY(P.pos.y + 1);
  ['W', 'U', 'B', 'R', 'G'].forEach((k, i) => setTimeout(() => { ringBurst(c, COL[k], 60, 14 + i * 2, 0.7, 0.9, { vy: 0.2, drag: 1 }); flash(c, COL[k], 160, 0.4, 32); }, i * 90));
  burst(c, '#ffffff', 120, 16, 0.6, 0.9);
  setTimeout(() => { for (const e of enemies) if (e.alive && e.pos.distanceTo(P.pos) < 16) damageEnemy(e, e.type === 'boss' ? 160 : 140, '#fffff0', _v.subVectors(e.pos, P.pos).setY(0).normalize().multiplyScalar(10)); shake(0.7); }, 300);
  toast('Fracture d\'étincelle');
}

// =====================================================================
// HUD helpers
// =====================================================================
const fxEl = $('fx');
const texts = [];
function floatText(pos, txt, color) {
  const d = document.createElement('div'); d.className = 'dmg'; d.textContent = txt; d.style.color = color; fxEl.appendChild(d);
  texts.push({ d, pos: pos.clone().add(new V3(rnd(-0.4, 0.4), 0, rnd(-0.4, 0.4))), t: 0.9 });
}
const _p = new V3();
function toScreen(v) { _p.copy(v).project(camera); return { x: (_p.x + 1) / 2 * innerWidth, y: (1 - _p.y) / 2 * innerHeight, vis: _p.z < 1 }; }
function toast(msg, dur = 3.6) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; $('toast').appendChild(d);
  requestAnimationFrame(() => d.classList.add('on'));
  setTimeout(() => d.classList.remove('on'), dur * 1000); setTimeout(() => d.remove(), dur * 1000 + 600);
  while ($('toast').children.length > 3) $('toast').firstChild.remove();
}
// =====================================================================
// Act I — Bénalia : PNJ, dialogues, quête
// =====================================================================
const WHO = {
  danitha: { name: 'Danitha Capashen', img: 'img/npc_danitha.jpg', col: '#fff1c2' },
  jaya: { name: 'Jaya Ballard', img: 'img/npc_jaya.jpg', col: '#ff6a2a' },
  aron: { name: 'Aron', img: 'img/npc_aron.jpg', col: '#ff3a4a' },
  me: { name: '', img: '', col: '' },
};
let dlg = null;
const dlgOpen = () => !!dlg;
function say(lines, onDone) {
  dlg = { lines, i: -1, onDone, typing: null }; mouseDown = false;
  $('dlg').classList.remove('hidden'); nextLine();
}
function nextLine() {
  if (!dlg) return;
  const box = $('dlg'), txt = box.querySelector('.tx');
  if (dlg.typing) { clearInterval(dlg.typing); dlg.typing = null; txt.textContent = dlg.full; return; } // first tap finishes the line
  dlg.i++;
  if (dlg.i >= dlg.lines.length) { if (voiceEl) { voiceEl.pause(); voiceEl = null; } const cb = dlg.onDone; dlg = null; box.classList.add('hidden'); cb && cb(); return; }
  const [who, line] = dlg.lines[dlg.i], W = who === 'me' ? { name: hero.name, img: heroPortrait(), col: hero.spark } : WHO[who];
  box.querySelector('.pt').src = W.img; box.querySelector('.nm').textContent = W.name; box.style.setProperty('--dc', W.col);
  box.classList.toggle('me', who === 'me');
  playVoice(who, line);
  dlg.full = line.replace(/\{name\}/g, hero.name); txt.textContent = ''; let k = 0;
  dlg.typing = setInterval(() => { k += 2; txt.textContent = dlg.full.slice(0, k); if (k >= dlg.full.length) { clearInterval(dlg.typing); dlg.typing = null; } }, 22);
}
// voiced lines (tools/voices.py): vo/<who>_<djb2 of the line>.mp3
const VOICED = new Set(['danitha', 'aron', 'jaya']);
let voiceEl = null;
function vkey(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(16).padStart(8, '0'); }
function playVoice(who, line) {
  if (voiceEl) { voiceEl.pause(); voiceEl = null; }
  if (!VOICED.has(who)) return;
  voiceEl = new Audio(`vo/${who}_${vkey(line)}.mp3`); voiceEl.volume = Math.min(1, AUD.vol.sfx * 1.15); voiceEl.play().catch(() => {});
}
$('dlg').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); nextLine(); });

// NPC bodies: the hero rig, re-tinted, until they get their own models
const NPCS = {};
function makeNPC(id, x, z, tint, scale = 1, own = null) {
  if (own && own.scene.getObjectByProperty('type', 'SkinnedMesh')) { // own mesh skinned on the hero skeleton (tools/blender_skin.py)
    const r = makeRig(own, 2.25 * scale, 'hero_f'); const g = r.root; g.position.set(x, groundY(x, z), z); scene.add(g);
    const mark = document.createElement('div'); mark.className = 'qmark'; $('fx').appendChild(mark);
    const n = { id, r, g, st: {}, mark, face: 0, walk: null }; NPCS[id] = n; return n;
  }
  if (own) { // own static model (TRELLIS): stands, breathes, turns toward the player
    const g = new THREE.Group(), body = prepModel(own, 2.25 * scale); g.add(body); g.position.set(x, groundY(x, z), z); scene.add(g);
    const mark = document.createElement('div'); mark.className = 'qmark'; $('fx').appendChild(mark);
    const n = { id, g, body, mark, face: 0, still: true }; NPCS[id] = n; return n;
  }
  const src = GLB.heroF || GLB.heroH; if (!src) return null;
  const r = makeRig(src, 2.25 * scale);
  r.model.traverse(o => { if (o.isMesh) { o.material.color = new THREE.Color(tint); o.material.emissive = new THREE.Color(tint); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.55; } });
  const halo = glowSprite(tint, 1.2 / r.k, 0.25); halo.position.y = 1.3 / r.k; r.holder.add(halo);
  const g = r.root; g.position.set(x, groundY(x, z), z); scene.add(g);
  const mark = document.createElement('div'); mark.className = 'qmark'; $('fx').appendChild(mark);
  const n = { id, r, g, st: {}, mark, face: 0 }; NPCS[id] = n; return n;
}
function placeNPC(id, x, z, walk = false) { const n = NPCS[id]; if (!n) return; if (walk && n.r) { n.walk = new V3(x, 0, z); return; } n.walk = null; n.g.position.set(x, groundY(x, z), z); }
let Q = 0; // quest step
const QUEST = [
  'Parler à l\'inconnue en armure',
  'Trouver Jaya au pied de la montagne',
  'Détruire les deux rampants au sud, sous les yeux de Jaya',
  'Revenir voir Jaya',
  'Rejoindre Danitha',
];
function npcWants(id) { return (id === 'danitha' && (Q === 0 || Q === 4)) || (id === 'jaya' && (Q === 1 || Q === 3)); }
function talk(id) {
  if (id === 'danitha' && Q === 0) say([
    ['danitha', 'Tu es tombé du ciel. Littéralement. Je t\'ai vu.'],
    ['danitha', 'Danitha Capashen, Ordre de Bénalia. Et toi, tu es… vivant. C\'est déjà un début.'],
    ['me', '{name}. Je viens de Tolaria Ouest. Enfin, de ce qu\'il en reste.'],
    ['danitha', 'Alors tu as vu l\'huile. Ici aussi, elle a pris des terres entières.'],
    ['danitha', 'Va voir Jaya, au pied de la montagne. Si tu sais faire autre chose que tomber, elle le verra tout de suite.'],
  ], () => { Q = 1; renderObjectives(); });
  else if (id === 'jaya' && Q === 1) say([
    ['jaya', 'Danitha m\'envoie des chiots, maintenant ?'],
    ['jaya', 'Montre tes mains. …Elles brillent. Bon. Une étincelle, ça se voit à trois lieues.'],
    ['me', 'Je ne sais pas encore m\'en servir.'],
    ['jaya', 'Personne ne sait, au début. Moi, j\'ai brûlé ma première bibliothèque. Deux, en fait.'],
    ['jaya', 'Les deux rampants près des ruines, au sud. Grille-les. Je regarde.'],
  ], () => { Q = 2; renderObjectives(); });
  else if (id === 'jaya' && Q === 3) say([
    ['jaya', 'Pas mal. Tu as hésité sur le deuxième. Avec le feu, on n\'hésite jamais.'],
    ['jaya', 'Tiens, ma tornade. Fais-en un meilleur usage que moi à ton âge.'],
    ['jaya', 'Et maintenant, file voir Danitha. Elle déteste attendre.'],
  ], () => { Q = 4; drawPile.push('tornade'); shuffle(drawPile); sfx('recomp', 0.9); toast('Tornade de feu de Jaya rejoint ton deck.', 3); renderObjectives(); });
  else if (id === 'danitha' && Q === 4) say([
    ['danitha', 'Jaya dit que tu tiens la route. Venant d\'elle, c\'est presque un compliment.'],
    ['danitha', 'La Plaine à l\'ouest, l\'Île à l\'est. Libère-en une et le sanctuaire du nord s\'ouvrira.'],
    ['danitha', 'Les deux, ce serait mieux. Ce qui garde le sanctuaire se nourrit des terres malades.'],
    ['danitha', 'Et si tu croises un chevalier en armure blanche… ne l\'approche pas seul. Il était des nôtres.'],
  ], () => { Q = 5; renderObjectives(); });
}
function updateNPCs(dt) {
  npcT += dt; const time = npcT; // NPCs keep breathing and gesturing while a dialogue pauses the world
  for (const id in NPCS) {
    const n = NPCS[id], p = n.g.position, d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    // look at the player when close, otherwise idle
    let want = d < 14 ? Math.atan2(P.pos.x - p.x, P.pos.z - p.z) : n.face;
    const vel = _v3.set(0, 0, 0);
    if (n.walk) { // runs to her next place
      const dx = n.walk.x - p.x, dz = n.walk.z - p.z, L = Math.hypot(dx, dz);
      if (L < 0.6) n.walk = null; else { const sp = Math.min(6.2, L * 2); vel.set(dx / L * sp, 0, dz / L * sp); p.x += vel.x * dt; p.z += vel.z * dt; want = Math.atan2(dx, dz); }
      p.y = groundY(p.x, p.z);
    }
    n.g.rotation.y = lerpAngle(n.g.rotation.y, want, dt * (n.walk ? 8 : 3));
    if (n.still) { const b = Math.sin(time * 1.6 + n.id.length) * 0.012; n.body.scale.y = n.body.scale.x * (1 + b); n.body.rotation.z = Math.sin(time * 0.6 + n.id.length) * 0.015; }
    else {
      gaitState(n.st, dt, vel, n.g.rotation.y, { t: time + n.id.length }); animHumanoid(n.r, dt, n.st);
      const talking = dlg && dlg.lines[dlg.i] && dlg.lines[dlg.i][0] === id;
      const g = spring(n.st, 'talk', talking ? 1 : 0, Math.min(dt, 0.05), 2.5, 0.8);
      if (g > 0.01) { const w = Math.sin(time * 3.1 + id.length), w2 = Math.sin(time * 2.3); n.r.add('RightArm', (-0.55 - 0.2 * w) * g, 0, 0.15 * g); n.r.add('RightForeArm', (-0.6 + 0.25 * w2) * g, 0, 0); n.r.add('LeftArm', (-0.15 + 0.1 * w2) * g, 0, 0); n.r.add('Head', 0.06 * Math.sin(time * 4.3) * g, 0.1 * w * g, 0); }
    }
    const wants = npcWants(id);
    const s = toScreen(_v2.copy(p).setY(p.y + 2.9));
    n.mark.style.display = wants && s.vis && n.g.visible ? 'block' : 'none';
    if (wants) { n.mark.style.transform = `translate(${s.x}px,${s.y + Math.sin(time * 3) * 4}px) translate(-50%,-100%)`; n.mark.textContent = '!'; }
    if (wants && d < 4.5 && state === 'play' && !dlg && P.alive) talk(id);
  }
  // quest: the two crawlers
  if (Q === 2 && !enemies.some(e => e.camp === 't' && (e.alive || e.jailed))) { Q = 3; renderObjectives(); toast('Jaya t\'a vu faire. Retourne la voir.', 3); }
}
function renderObjectives() {
  const free = LANDS.filter(l => !l.linked);
  const items = LANDS.filter(l => l.id !== 'R').map(l => [`Libérer ${l.name === 'Île' ? "l'Île" : 'la ' + l.name}`, l.linked]);
  if (!barrierUp) items.push([bossActive ? `Vaincre Aron, ruine de Bénalia` : `Affronter Aron, au nord${free.length ? ` (${free.length} terre${free.length > 1 ? 's' : ''} corrompue${free.length > 1 ? 's' : ''} le renforce${free.length > 1 ? 'nt' : ''})` : ' (affaibli)'}`, false]);
  const list = Q < 5 ? [[QUEST[Q], false]] : items;
  $('objList').innerHTML = list.map(([t, d]) => `<div class="${d ? 'done' : ''}">${t}</div>`).join('');
}
function reveal(title, color, ids) {
  $('revealTitle').textContent = title; $('reveal').style.setProperty('--rc', color);
  $('revealRow').innerHTML = ids.map((id, i) => `<div class="card" style="--cc:${COL[CARDS[id].c]};animation-delay:${i * 0.15}s">${cardHTML(id)}</div>`).join('');
  $('reveal').classList.add('on');
  setTimeout(() => $('reveal').classList.remove('on'), 3200);
}

// =====================================================================
// Linking lands
// =====================================================================
function landNear() {
  for (const L of LANDS) if (!L.linked && Math.hypot(P.pos.x - L.x, P.pos.z - L.z) < 6.5) return L;
  return null;
}
function enemiesNear(x, z, r) { return enemies.some(e => e.alive && e.type !== 'boss' && Math.hypot(e.pos.x - x, e.pos.z - z) < r); }
function updateLinking(dt) {
  const L = landNear();
  const pr = $('prompt'), bl = $('bLink');
  if (!L || !P.alive) { pr.classList.add('hidden'); bl.classList.add('hidden'); P.linkT = 0; return; }
  pr.classList.remove('hidden');
  if (enemiesNear(L.x, L.z, 16)) { $('promptTxt').textContent = `Des créatures d'huile souillent la ${L.name}`; $('promptBar').style.width = '0'; bl.classList.add('hidden'); P.linkT = 0; return; }
  bl.classList.remove('hidden');
  const holding = keys.KeyE || linkHeld;
  $('promptTxt').textContent = holding ? `Lien avec la ${L.name}…` : (TOUCH ? `Maintiens « Lier » pour lier la ${L.name}` : `Maintiens E pour lier la ${L.name}`);
  if (holding) {
    P.linkT += dt;
    const top = new V3(L.x, L.g.position.y + 2.6, L.z);
    const from = staffTip();
    for (let i = 0; i < 3; i++) { const t = Math.random(); FX.emit(_v2.lerpVectors(top, from, t), _v.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5)), COL[L.id], rnd(0.15, 0.35), 0.4); }
    L.crystalMat.emissiveIntensity = 0.12 + P.linkT;
    P.cast = 0.2; P.castCol.set(COL[L.id]); faceTo(top);
    if (P.linkT >= 2.2) completeLink(L);
  } else { P.linkT = Math.max(0, P.linkT - dt * 2); L.crystalMat.emissiveIntensity = 0.12 + P.linkT; }
  $('promptBar').style.width = (P.linkT / 2.2 * 100) + '%';
}
function completeLink(L) {
  sfx('lien', 1);
  L.linked = true; P.linkT = 0; setLandLit(L, true);
  P.respawn = { x: L.x, z: L.z + 7 };
  const top = new V3(L.x, L.g.position.y + 2.6, L.z);
  burst(top, COL[L.id], 140, 14, 0.6, 1.0); ringBurst(top, COL[L.id], 60, 16, 0.6, 0.8);
  flash(top, COL[L.id], 300, 1, 40); shake(0.35);
  renderObjectives();
  const opts = [L.id, ...new Set(LANDS.filter(l => l.linked && l.gives && l.gives !== L.id).map(l => l.gives))];
  const box = $('choice');
  box.innerHTML = `<h2>${L.name} libérée</h2><p>Quel mana cette terre te donne-t-elle ?</p><div class="opts">${opts.map(c => `<button class="opt" data-c="${c}" style="--cc:${COL[c]}"><b></b><span>${c === L.id ? `Garder le ${NAMES[c].toLowerCase()}` : `Accorder au ${NAMES[c].toLowerCase()}`}</span><small>${c === L.id ? '+1 Domaine : jouer plus de couleurs' : '+1 Dévotion : renforcer ta couleur'}</small></button>`).join('')}</div>`;
  box.classList.remove('hidden');
  box.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => finishLink(L, b.dataset.c), { once: true }));
}
function finishLink(L, c) {
  L.gives = c; mana[c] = manaMax(c); lastManaKey = '';
  const gain = [pick(POOL[c] || POOL.R), pick(POOL[c] || POOL.R)];
  drawPile.push(...gain); shuffle(drawPile);
  const ident = MANA_ORDER.filter(k => landsGiving(k) > 0);
  // only cards the player can actually cast with the colours their lands give
  const opts = shuffle(ident.flatMap(k => POOL[k] || [])).slice(0, 3);
  const box = $('choice');
  box.innerHTML = `<h2>Nouvelles cartes</h2><p>${CARDS[gain[0]].name} et ${CARDS[gain[1]].name} rejoignent ton deck. Choisis une carte de plus :</p><div class="cards">${opts.map(id => `<div class="pickc" data-id="${id}"><div class="card" style="--cc:${COL[CARDS[id].c]}">${cardHTML(id)}</div><div class="gm">${CARDS[id].game}</div></div>`).join('')}</div>`;
  box.querySelectorAll('.pickc').forEach(d => d.addEventListener('click', () => {
    sfx('recomp', 0.9); const id = d.dataset.id; drawPile.push(id); shuffle(drawPile); box.classList.add('hidden');
    toast(`${CARDS[id].name} rejoint ton deck.`, 2.5);
    if (barrierUp && LANDS.filter(l => l.linked).length >= 2) setTimeout(() => { barrierUp = false; renderObjectives(); placeNPC('danitha', ARENA.x + 4, ARENA.z + ARENA.r + 8, true); say([['danitha', 'Le sanctuaire s\'est ouvert. Je t\'attends devant, au nord.'], ['danitha', 'Chaque terre encore malade le rend plus fort. À toi de voir si tu te sens prêt.']]); }, 800);
  }, { once: true }));
}

// =====================================================================
// Enemy AI
// =====================================================================
function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.jailed) continue;
    if (!e.alive) {
      if (e.rig) { // fall first, then melt into the oil
        e.st.dead = true; animHumanoid(e.rig, dt, e.st);
        e.fallT = (e.fallT || 0) + dt; if (e.fallT < (e.type === 'boss' ? 2.2 : 1.1)) continue;
      }
      e.dying -= dt * (e.type === 'boss' ? 0.35 : 1.6);
      e.g.scale.setScalar(Math.max(0.001, e.dying) * (e.type === 'boss' ? 1.15 : 1));
      e.g.position.y -= dt * 0.6;
      if (Math.random() < 0.6) SMOKE.emit(e.pos.clone().setY(e.pos.y + rnd(0, e.type === 'boss' ? 6 : 1.5)), _v.set(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)), '#120e18', rnd(0.6, 1.2), 1.2, { grav: -0.5 });
      if (e.dying <= 0) { scene.remove(e.g); enemies.splice(i, 1); }
      continue;
    }
    e.t += dt; e.cd -= dt; e.flashT -= dt; e.slow = Math.max(0, e.slow - dt);
    const spd = e.slow > 0 ? 0.4 : 1;
    const toP = new V3().subVectors(P.pos, e.pos); toP.y = 0; const dist = toP.length();
    if (!e.aggro && P.alive && dist < (e.type === 'preacher' ? 17 : 14)) { e.aggro = true; if (e.camp) for (const o of enemies) if (o.camp === e.camp) o.aggro = true; }
    if (!P.alive) e.aggro = false;
    if (e.stun > 0) { e.stun -= dt; if (Math.random() < 0.3) FX.emit(e.pos.clone().setY(e.pos.y + rnd(0.5, e.type === 'boss' ? 7 : 2)), _v2.set(rnd(-1, 1), 1, rnd(-1, 1)), '#9fdcff', 0.22, 0.5); if (e.type === 'boss') e.cd += dt; else { e.g.position.copy(e.pos); continue; } }
    if (e.type === 'boss') { updateBoss(e, dt, dist, spd); continue; }
    const move = new V3();
    if (e.type === 'crawler') {
      if (e.state === 'windup') {
        e.wt -= dt * spd; e.body.position.y = -0.18; e.body.rotation.x = 0.2;
        if (e.wt <= 0) { sfx('rampant', 0.6, e.pos, 0.3); e.state = 'lunge'; e.wt = 0.32; e.lunge.copy(toP).normalize().multiplyScalar(19); e.hit = false; }
      } else if (e.state === 'lunge') {
        e.wt -= dt; e.pos.addScaledVector(e.lunge, dt); e.body.position.y = Math.sin((0.32 - e.wt) / 0.32 * Math.PI) * 0.9; e.body.rotation.x = -0.25;
        if (!e.hit && dist < 1.7) { e.hit = true; damagePlayer(15, e.pos); }
        if (Math.random() < 0.7) SMOKE.emit(e.pos.clone().setY(e.pos.y + 0.6), _v2.set(0, 0.5, 0), '#120e18', 0.5, 0.5);
        if (e.wt <= 0) { e.state = 'recover'; e.wt = 0.8; e.body.position.y = 0; e.body.rotation.x = 0; }
      } else if (e.state === 'recover') { e.wt -= dt; if (e.wt <= 0) e.state = 'idle'; }
      else if (e.aggro) {
        if (dist < 4.2 && e.cd <= 0) { e.state = 'windup'; e.wt = 0.55; e.cd = 1.4; telegraph(e.pos.x, e.pos.z, 1.6, 0.55, '#ff3a4a'); }
        else move.copy(toP).normalize().multiplyScalar(5.4 * spd);
        e.face = Math.atan2(toP.x, toP.z);
      } else { // wander
        const h = _v2.subVectors(e.home, e.pos).setY(0); if (h.length() > 3) move.copy(h).normalize().multiplyScalar(1.5);
      }
      // legs
      const sp = move.length();
      e.ph += dt * (sp * 2.4 + 1);
      for (const L of e.legs) { L.hip.rotation.x = Math.sin(e.ph + L.ph) * 0.45 * Math.min(1, sp / 3 + 0.15); L.hip.rotation.z = Math.cos(e.ph + L.ph) * 0.15 * L.s; }
      if (e.state !== 'windup' && e.state !== 'lunge') { e.body.position.y = Math.abs(Math.sin(e.ph * 2)) * (e.legs.length ? 0.08 : 0.06); if (!e.legs.length) { const k = Math.min(1, sp / 3 + 0.1); e.body.rotation.z = Math.sin(e.ph * 2) * 0.06 * k; e.body.rotation.x = Math.sin(e.ph * 4) * 0.025 * k; } }
    } else if (e.type === 'preacher') {
      e.halo.rotation.z += dt * 0.8;
      if (e.rig) {
        const vel = _v3.set((e.pos.x - e.lastPos.x) / Math.max(dt, 1e-3), 0, (e.pos.z - e.lastPos.z) / Math.max(dt, 1e-3)); e.lastPos.copy(e.pos);
        vel.multiplyScalar(0.55); // gliding missionary: short steps
        gaitState(e.st, dt, vel, e.g.rotation.y, { t: e.t });
        animHumanoid(e.rig, dt, e.st);
        const ra = spring(e.st, 'arms', e.arms[0].rotation.x, dt, 4, 0.8);
        if (Math.abs(ra) > 0.01) { e.rig.pose('LeftArm', ra, 0, -0.1 + ra * 0.15); e.rig.pose('RightArm', ra, 0, 0.1 - ra * 0.15); e.rig.pose('LeftForeArm', ra * 0.35, 0, 0); e.rig.pose('RightForeArm', ra * 0.35, 0, 0); }
      }
      if (e.state === 'windup') {
        e.wt -= dt * spd; const k = 1 - e.wt / 0.85; e.orb.scale.setScalar(0.2 + k * 1.1); e.arms.forEach((a, j) => a.rotation.x = -k * 1.3);
        if (Math.random() < 0.5) FX.emit(e.orb.getWorldPosition(_v2), _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), '#b388ff', 0.25, 0.3);
        e.face = Math.atan2(toP.x, toP.z);
        if (e.wt <= 0) {
          const from = e.orb.getWorldPosition(new V3());
          const lead = P.vel.clone().multiplyScalar(0.25);
          const dir = P.pos.clone().add(lead).setY(P.pos.y + 1).sub(from).normalize().multiplyScalar(13);
          shoot({ pos: from, vel: dir, color: '#b388ff', size: 0.3, owner: 'enemy', dmg: 13, life: 3.5, r: 0.5 });
          e.orb.scale.setScalar(0.01); e.arms.forEach(a => a.rotation.x = 0); e.state = 'idle'; e.cd = rnd(2.2, 3.2);
        }
      } else if (e.aggro) {
        e.face = Math.atan2(toP.x, toP.z);
        if (dist > 14) move.copy(toP).normalize().multiplyScalar(3.6 * spd);
        else if (dist < 8) move.copy(toP).normalize().multiplyScalar(-3.2 * spd);
        else move.set(-toP.z, 0, toP.x).normalize().multiplyScalar(Math.sin(e.t * 0.7) * 2.2 * spd);
        if (e.cd <= 0 && dist < 20) { e.state = 'windup'; e.wt = 0.85; sfx('precheur', 0.6, e.pos, 0.5); }
      }
      e.body.position.y = e.rig ? 0.12 + Math.sin(e.t * 2) * 0.08 : 0.5 + Math.sin(e.t * 2) * 0.15;
      if (Math.random() < 0.15) SMOKE.emit(e.pos.clone().setY(e.pos.y + 0.6), _v2.set(0, -1, 0), '#120e18', 0.35, 0.8, { grav: 3 });
    }
    // separation
    for (const o of enemies) { if (o === e || !o.alive) continue; const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz); const rr = e.r + o.r; if (d < rr && d > 0.01) { move.x += dx / d * (rr - d) * 6; move.z += dz / d * (rr - d) * 6; } }
    if (dist < e.r + 0.6 && dist > 0.01) { move.addScaledVector(toP, -(e.r + 0.6 - dist) / dist * 8); }
    e.pos.addScaledVector(move, dt); e.pos.addScaledVector(e.kb, dt); e.kb.multiplyScalar(Math.exp(-dt * 6));
    pushOut(e.pos, e.r);
    // keep out of lake & closed arena
    const dl = Math.hypot(e.pos.x - LAKE.x, e.pos.z - LAKE.z); if (dl < LAKE.r - 2 && H(e.pos.x, e.pos.z) < WATER_Y + 0.3) { e.pos.x = LAKE.x + (e.pos.x - LAKE.x) / dl * (LAKE.r - 2); e.pos.z = LAKE.z + (e.pos.z - LAKE.z) / dl * (LAKE.r - 2); }
    if (barrierUp) { const da = Math.hypot(e.pos.x - ARENA.x, e.pos.z - ARENA.z); if (da < ARENA.r + 3) { e.pos.x = ARENA.x + (e.pos.x - ARENA.x) / da * (ARENA.r + 3); e.pos.z = ARENA.z + (e.pos.z - ARENA.z) / da * (ARENA.r + 3); } }
    e.pos.y = H(e.pos.x, e.pos.z);
    if (e.state !== 'lunge') e.g.rotation.y = lerpAngle(e.g.rotation.y, e.face, dt * 8);
    e.g.position.copy(e.pos);
    // hit flash & frost
    const fl = e.flashT > 0 ? 1 : 0;
    e.g.scale.setScalar(1 + fl * 0.08);
    if (e.bar) {
      if (e.hp < e.maxHp) { const s = toScreen(e.pos.clone().setY(e.pos.y + (e.type === 'preacher' ? 3.2 : 2.2))); e.bar.style.display = s.vis ? 'block' : 'none'; e.bar.style.left = s.x + 'px'; e.bar.style.top = s.y + 'px'; e.bar.firstChild.style.transform = `scaleX(${e.hp / e.maxHp})`; }
    }
    if (e.slow > 0 && Math.random() < 0.3) FX.emit(e.pos.clone().setY(e.pos.y + rnd(0.3, 1.8)), _v2.set(0, 0.5, 0), '#bfe8ff', 0.2, 0.5);
  }
}
function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, t); }

// ---------- Boss
let bossPhase2 = false, bossSummons = 0;
let bossWeak = 0;
function startBoss() {
  bossActive = true; $('boss').classList.remove('hidden');
  bossWeak = LANDS.filter(l => !l.linked).length; boss.maxHp = boss.hp = 1000 + 400 * bossWeak;
  boss.aggro = true; boss.cd = 2.5; boss.state = 'idle'; sfx('bossrugit', 1);
  setTimeout(() => say([
    ['aron', 'Danitha… Tu as grandi.'],
    ['danitha', 'Aron. Tu m\'as appris à tenir une épée. Ne m\'oblige pas à m\'en servir contre toi.'],
    ['aron', 'L\'huile m\'a appris mieux que ça. Elle m\'a appris à ne plus avoir peur.'],
    ['danitha', '{name}, il n\'est plus là-dedans. Aide-moi.'],
  ]), 2600);
  toast('Aron, ruine de Bénalia. Le premier chevalier de l\'Ordre… rongé par l\'huile.', 4.5);
  cinematic(boss.pos.clone(), 3, 22, 0.18); boss.cd = 4;
  shake(0.5); flash(boss.pos.clone().setY(boss.pos.y + 6), '#a77bff', 250, 1.2, 40);
  spawnEnemy('preacher', ARENA.x - 9, ARENA.z + 4, 'a').aggro = true;
  spawnEnemy('preacher', ARENA.x + 9, ARENA.z + 4, 'a').aggro = true;
  renderObjectives();
}
function updateBoss(e, dt, dist, spd) {
  const toP = new V3().subVectors(P.pos, e.pos).setY(0);
  e.coreGlow.material.opacity = 0.6 + Math.sin(time * 4) * 0.3;
  e.crown.rotation.y = Math.sin(time * 0.6) * 0.15;
  if (Math.random() < 0.8) SMOKE.emit(e.pos.clone().add(new V3(rnd(-2, 2), rnd(0, 1), rnd(-2, 2))), _v.set(0, -1, 0), '#110d16', rnd(0.5, 1.1), 1.2, { grav: 4 });
  const [L, R] = e.arms;
  const idleArms = () => { for (const a of e.arms) { a.sh.rotation.x = lerp(a.sh.rotation.x, Math.sin(time * 1.3 + a.s) * 0.15, dt * 4); a.el.rotation.x = lerp(a.el.rotation.x, -0.4, dt * 4); } };
  if (!bossActive) { idleArms(); e.body.position.y = 0.6 + Math.sin(time) * 0.2; return; }
  $('bossBar').firstChild.style.transform = `scaleX(${Math.max(0, e.hp / e.maxHp)})`;
  if (!bossPhase2 && e.hp < e.maxHp * 0.5) { bossPhase2 = true; sfx('bossrugit', 1); toast('Aron arrache son heaume. Il n\'y a plus rien d\'humain dessous.'); flash(e.pos.clone().setY(6), '#ff3a4a', 260, 1, 40); shake(0.5); }
  if (bossWeak >= 2 && (bossSummons === 0 && e.hp < e.maxHp * 0.7 || bossSummons === 1 && e.hp < e.maxHp * 0.35)) {
    bossSummons++;
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28; const c = spawnEnemy('crawler', e.pos.x + Math.cos(a) * 5, e.pos.z + Math.sin(a) * 5, 'a'); c.aggro = true; burst(c.pos.clone().setY(c.pos.y + 1), '#120e18', 30, 6, 1, 1, { smoke: true }); }
  }
  e.face = Math.atan2(toP.x, toP.z);
  e.g.rotation.y = lerpAngle(e.g.rotation.y, e.face, dt * 2.5);
  const rate = bossPhase2 ? 1.35 : 1;
  if (e.state === 'idle') {
    idleArms();
    // drift to keep mid distance, stay in arena
    const m = new V3(); if (dist > 9) m.copy(toP).normalize().multiplyScalar(2.6 * spd); else if (dist < 5) m.copy(toP).normalize().multiplyScalar(-2 * spd);
    e.pos.addScaledVector(m, dt);
    if (e.cd <= 0) {
      const r = Math.random();
      if (dist < 11 && r < 0.45) { e.state = 'slam'; e.wt = 1.15 / rate; e.target = P.pos.clone(); telegraph(e.target.x, e.target.z, 5.5, e.wt, '#ff3a4a'); }
      else if (bossPhase2 && bossWeak >= 1 && r < 0.75) { e.state = 'wave'; e.wt = 1.0; telegraph(e.pos.x, e.pos.z, 3.5, 1.0, '#a77bff'); }
      else { e.state = 'barrage'; e.wt = 0.9 / rate; }
    }
  } else if (e.state === 'slam') {
    e.wt -= dt * spd;
    for (const a of e.arms) { a.sh.rotation.x = lerp(a.sh.rotation.x, -2.6, dt * 6); a.el.rotation.x = lerp(a.el.rotation.x, -0.9, dt * 6); }
    if (e.wt <= 0) {
      for (const a of e.arms) { a.sh.rotation.x = -0.9; a.el.rotation.x = -0.2; }
      const t = e.target; const g = new V3(t.x, groundY(t.x, t.z) + 0.3, t.z); sfx('bosscoup', 1, g);
      burst(g, '#1a1220', 70, 12, 1.1, 1.2, { smoke: true, up: 0.2, grav: 3 }); ringBurst(g, '#c9a8ff', 40, 13, 0.5, 0.5);
      flash(g, '#a77bff', 220, 0.5, 30); shake(0.6);
      if (Math.hypot(P.pos.x - t.x, P.pos.z - t.z) < 5.5) damagePlayer(30, g);
      e.state = 'recover'; e.wt = 0.9; e.cd = rnd(1.4, 2.4) / rate;
    }
  } else if (e.state === 'barrage') {
    e.wt -= dt * spd;
    R.sh.rotation.x = lerp(R.sh.rotation.x, -1.5, dt * 6); L.sh.rotation.x = lerp(L.sh.rotation.x, -1.5, dt * 6);
    if (Math.random() < 0.8) FX.emit(e.core.getWorldPosition(new V3()), _v.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)), '#b388ff', 0.5, 0.4);
    if (e.wt <= 0) {
      const from = e.core.getWorldPosition(new V3());
      const n = (bossPhase2 ? 9 : 5) + bossWeak * 2, spread = bossPhase2 ? 1.2 : 0.9;
      const base = Math.atan2(P.pos.x - from.x, P.pos.z - from.z);
      for (let k = 0; k < n; k++) { const a = base + (k / (n - 1) - 0.5) * spread; const dir = new V3(Math.sin(a), 0, Math.cos(a)); dir.y = (P.pos.y + 1 - from.y) / Math.max(4, dist); dir.normalize().multiplyScalar(11.5); shoot({ pos: from.clone(), vel: dir, color: '#b388ff', size: 0.38, owner: 'enemy', dmg: 14, life: 4, r: 0.55 }); }
      flash(from, '#a77bff', 160, 0.4, 25);
      e.state = 'recover'; e.wt = 0.7; e.cd = rnd(1.2, 2) / rate;
    }
  } else if (e.state === 'wave') {
    e.wt -= dt * spd;
    for (const a of e.arms) { a.sh.rotation.x = lerp(a.sh.rotation.x, -1.0, dt * 4); a.sh.rotation.z = lerp(a.sh.rotation.z, 1.2 * a.s, dt * 4); }
    if (e.wt <= 0) {
      const c = e.pos.clone(); const ring = makeDecal('#c9a8ff', 1); ring.position.set(c.x, groundY(c.x, c.z) + 0.15, c.z); ring.material.uniforms.uP.value = 0.0;
      let r = 1, hitDone = false;
      zones.push({ update(dt) { r += dt * 13; ring.scale.setScalar(r); for (let k = 0; k < 6; k++) { const a = rnd(0, 6.28); FX.emit(_v2.set(c.x + Math.cos(a) * r, c.y + 2.8, c.z + Math.sin(a) * r), _v.set(0, 2, 0), '#b388ff', 0.6, 0.4); }
        const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); if (!hitDone && Math.abs(d - r) < 0.9) { hitDone = true; damagePlayer(24, c); }
        return r < 24; }, dispose() { scene.remove(ring); } });
      shake(0.4); for (const a of e.arms) a.sh.rotation.z = 0.15 * a.s;
      e.state = 'recover'; e.wt = 0.8; e.cd = rnd(1.5, 2.5) / rate;
    }
  } else if (e.state === 'recover') { e.wt -= dt; idleArms(); if (e.wt <= 0) e.state = 'idle'; }
  // stay in arena
  const da = Math.hypot(e.pos.x - ARENA.x, e.pos.z - ARENA.z); if (da > ARENA.r - 4) { e.pos.x = ARENA.x + (e.pos.x - ARENA.x) / da * (ARENA.r - 4); e.pos.z = ARENA.z + (e.pos.z - ARENA.z) / da * (ARENA.r - 4); }
  if (e.rig) {
    e.pos.y = groundY(e.pos.x, e.pos.z); e.body.position.y = 0;
    const r = e.rig, [Ra, La] = e.arms; e.lastPos = e.lastPos || e.pos.clone();
    const vel = _v3.set((e.pos.x - e.lastPos.x) / Math.max(dt, 1e-3), 0, (e.pos.z - e.lastPos.z) / Math.max(dt, 1e-3)); e.lastPos.copy(e.pos);
    vel.multiplyScalar(1 / 2.8); // a 6 m giant: same gait, slower and heavier
    gaitState(e.st, dt, vel, e.g.rotation.y, { t: time });
    if (e.state === 'slam') { if (!e.st.slamOn) { e.st.slamOn = true; e.st.slamT = 0; e.st.slamDur = Math.max(0.3, e.wt) / 0.55; } }
    if (e.st.slamOn) { e.st.slamT += dt; if (e.st.slamT > e.st.slamDur) e.st.slamOn = false; }
    e.st.slamP = e.st.slamOn ? e.st.slamT / e.st.slamDur : 1; spring(e.st, 'slamW', e.st.slamOn ? 1 : 0, dt, 5, 0.9);
    animHumanoid(r, dt, e.st);
    if (!e.st.slamOn) for (const [a, side] of [[Ra, 'Right'], [La, 'Left']]) {
      const k = side[0];
      const x = spring(e.st, 'ax' + k, a.sh.rotation.x, dt, 3.2, 0.7), z = spring(e.st, 'az' + k, a.sh.rotation.z - 0.27 * a.s, dt, 3.2, 0.7), el = spring(e.st, 'el' + k, a.el.rotation.x + 0.15, dt, 3.5, 0.75);
      r.pose(side + 'Arm', x, 0, z); r.pose(side + 'ForeArm', el, 0, 0);
    }
    const sp = spring(e.st, 'spineB', e.state === 'slam' ? -0.3 : e.state === 'wave' ? 0.18 : 0, dt, 2.5, 0.7);
    if (!e.st.slamOn) r.pose('Spine', sp, 0, 0);
  } else { e.pos.y = 2.6; e.body.position.y = 0.5 + Math.sin(time * 1.2) * 0.2; }
  e.g.position.copy(e.pos);
  e.g.scale.setScalar(1.15 * (1 + (e.flashT > 0 ? 0.03 : 0)));
  // leash
  if (dist > ARENA.r + 14 && P.alive) { e.hp = Math.min(e.maxHp, e.hp + dt * 40); }
}
function onBossDead() {
  bossActive = false; $('boss').classList.add('hidden');
  for (const e of enemies) if (e.alive && e.type !== 'boss') killEnemy(e);
  timeScale = 0.25; shake(1);
  setTimeout(() => { timeScale = 1; toast('L\'huile noire recule…', 3); }, 1400);
  setTimeout(() => {
    placeNPC('danitha', boss.pos.x + 3, boss.pos.z + 4);
    say([
      ['danitha', 'Laisse. C\'est à moi de le faire.'],
      ['aron', '…Merci, petite.'],
      ['danitha', 'Repose-toi, Aron. Bénalia se souviendra de l\'homme. Pas de ça.'],
      ['danitha', '{name}… cette huile ne vient pas d\'ici. Elle a suivi une piste entre les mondes.'],
      ['danitha', 'Toi seul peux la suivre. Alors vas-y. Et reviens nous dire où elle mène.'],
    ], winSequence);
  }, 3600);
}

// =====================================================================
// Allies (summons)
// =====================================================================
function updateAllies(dt) {
  for (let i = allies.length - 1; i >= 0; i--) {
    const a = allies[i]; a.life -= dt; a.cd -= dt;
    if (a.type === 'dragon') {
      const goal = P.pos.clone().add(new V3(Math.sin(P.face + 2.4) * 3, 4.5 + Math.sin(time * 1.5) * 0.4, Math.cos(P.face + 2.4) * 3));
      a.pos.lerp(goal, Math.min(1, dt * 2.5)); a.g.position.copy(a.pos);
      const tgt = nearestEnemy(a.pos, 20); const look = tgt ? tgt.pos : P.pos.clone().add(new V3(Math.sin(P.face) * 5, 0, Math.cos(P.face) * 5));
      a.g.rotation.y = lerpAngle(a.g.rotation.y, Math.atan2(look.x - a.pos.x, look.z - a.pos.z), dt * 4);
      const flap = Math.sin(time * 7) * 0.5; a.wings[0].rotation.z = flap; a.wings[1].rotation.z = -flap;
      if (tgt && a.cd <= 0) {
        a.cd = 1.2;
        for (const hd of a.heads) { const from = hd.getWorldPosition(new V3()); const to = tgt.pos.clone().setY(tgt.pos.y + (tgt.type === 'boss' ? 4 : 1)); for (let k = 0; k < 10; k++) FX.emit(from, _v.subVectors(to, from).normalize().multiplyScalar(rnd(14, 20)).add(_v2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), pick(['#ff6a2a', '#ffb050']), rnd(0.3, 0.6), 0.5, { drag: 0.5 }); }
        setTimeout(() => { if (tgt.alive) { damageEnemy(tgt, a.dmg, '#ffb070'); burst(tgt.pos.clone().setY(tgt.pos.y + 1), '#ff8a2a', 20, 5, 0.4, 0.4); } }, 250);
      }
      if (a.life <= 0) { burst(a.pos, '#ff8a2a', 50, 8, 0.5, 0.7); scene.remove(a.g); allies.splice(i, 1); }
      continue;
    }
    if (a.type === 'herb') {
      const goal = P.pos.clone().add(new V3(Math.sin(P.face + 2.6) * 1.8, 0, Math.cos(P.face + 2.6) * 1.8));
      const d = _v.subVectors(goal, a.pos).setY(0); if (d.length() > 0.4) a.pos.addScaledVector(d.normalize(), Math.min(d.length(), 7 * dt));
      a.pos.y = groundY(a.pos.x, a.pos.z); a.g.position.copy(a.pos); a.g.rotation.y = lerpAngle(a.g.rotation.y, P.face, dt * 5);
      if (P.alive && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 4 * (a.m || 1) * dt); if (Math.random() < 0.3) FX.emit(P.pos.clone().add(_v.set(rnd(-0.5, 0.5), rnd(0.3, 1.8), rnd(-0.5, 0.5))), _v2.set(0, 1.2, 0), '#c8ffb0', 0.2, 0.7); }
      if (a.life <= 0) { burst(a.pos.clone().setY(a.pos.y + 1), '#fff1c2', 30, 4, 0.35, 0.6); scene.remove(a.g); allies.splice(i, 1); }
      continue;
    }
    if (a.type === 'wall') {
      a.g.position.y = lerp(a.g.position.y, a.life > 0.6 ? a.pos.y : a.pos.y - 3, dt * 6);
      if (a.life <= 0) { const k = colliders.indexOf(a.col); if (k >= 0) colliders.splice(k, 1); burst(a.pos.clone().setY(a.pos.y + 1), '#7cd8e8', 30, 5, 0.4, 0.5); scene.remove(a.g); allies.splice(i, 1); }
      continue;
    }
    if (a.type === 'braise') {
      const tgt = nearestEnemy(a.pos, 20);
      const goal = tgt ? tgt.pos : P.pos.clone().add(new V3(Math.sin(P.face + 2) * 2.5, 0, Math.cos(P.face + 2) * 2.5));
      const d = _v.subVectors(goal, a.pos).setY(0); const dl = d.length();
      if (dl > (tgt ? 1.4 : 1)) a.pos.addScaledVector(d.normalize(), Math.min(dl, 7.5 * dt));
      a.hop += dt * 9; a.pos.y = groundY(a.pos.x, a.pos.z) + 0.55 + Math.abs(Math.sin(a.hop)) * 0.6;
      pushOut(a.pos, 0.5);
      a.g.position.copy(a.pos); a.g.rotation.y = Math.atan2(d.x, d.z);
      if (tgt && dl < 2.2 && a.cd <= 0) { a.cd = 0.65; damageEnemy(tgt, 13, '#ffb070', d.normalize().multiplyScalar(2)); burst(a.pos, '#ff8a2a', 20, 6, 0.35, 0.4); flash(a.pos, '#ff6a2a', 40, 0.15, 10); }
      if (Math.random() < 0.5) FX.emit(a.pos, _v2.set(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), '#ff8a2a', rnd(0.15, 0.3), 0.6, { grav: -1 });
      if (a.life <= 0) {
        for (const e of enemies) if (e.alive && e.pos.distanceTo(a.pos) < 3.5) damageEnemy(e, 25, '#ffb070');
        burst(a.pos, '#ff8a2a', 60, 10, 0.5, 0.6); flash(a.pos, '#ff6a2a', 120, 0.4); scene.remove(a.g); allies.splice(i, 1);
      }
    } else if (a.type === 'ange') {
      const goal = P.pos.clone().add(new V3(Math.sin(P.face - 2.3) * 2.2, 2.4 + Math.sin(time * 2) * 0.25, Math.cos(P.face - 2.3) * 2.2));
      a.pos.lerp(goal, Math.min(1, dt * (a.intro > 0 ? 3 : 4))); a.intro -= dt;
      a.g.position.copy(a.pos); a.g.rotation.y = lerpAngle(a.g.rotation.y, P.face, dt * 4);
      const flap = Math.sin(time * 6) * 0.35; a.wings[0].rotation.y = -0.5 + flap; a.wings[1].rotation.y = 0.5 - flap;
      const tgt = nearestEnemy(a.pos, 22);
      if (tgt && a.cd <= 0) {
        a.cd = 1.0;
        const from = a.pos.clone().setY(a.pos.y + 0.8);
        const to = tgt.pos.clone().setY(tgt.pos.y + (tgt.type === 'boss' ? 4 : 1));
        shoot({ pos: from, vel: to.sub(from).normalize().multiplyScalar(30), color: '#ffe08a', size: 0.14, owner: 'player', dmg: Math.round(16 * (a.m || 1)), life: 1.2, homing: tgt });
      }
      if (Math.random() < 0.4) FX.emit(a.pos.clone().setY(a.pos.y + rnd(-0.3, 1)), _v2.set(0, -0.6, 0), '#fff1c2', 0.2, 0.8);
      if (a.life <= 0) { burst(a.pos, '#fff1c2', 60, 6, 0.4, 0.8); scene.remove(a.g); allies.splice(i, 1); }
    }
  }
}

// =====================================================================
// Player update
// =====================================================================
const camRight = new V3(), camFwd = new V3();
function moveVector() {
  const m = new V3();
  if (TOUCH) { m.set(joy.x, 0, joy.y); }
  else {
    if (keys.KeyW || keys.KeyZ || keys.ArrowUp) m.z -= 1;
    if (keys.KeyS || keys.ArrowDown) m.z += 1;
    if (keys.KeyA || keys.ArrowLeft) m.x -= 1;   // AZERTY "Q" is KeyA
    if (keys.KeyD || keys.ArrowRight) m.x += 1;
  }
  if (m.lengthSq() > 1) m.normalize();
  const c = Math.cos(camYaw), s = Math.sin(camYaw);
  return new V3(c * m.x + s * m.z, 0, -s * m.x + c * m.z);
}
// AZERTY: the ultimate is on physical "A" (KeyQ). On QWERTY "Q" = KeyQ too. Both fine. KeyA is "move left" for QWERTY and "Q" for AZERTY.
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new V3(0, 1, 0), 0);
function updatePlayer(dt) {
  if (!P.alive) { if (mage.rig) { P.vel.set(0, 0, 0); animateMage(dt, new V3()); } return; }
  P.atkCd -= dt; P.dashCd -= dt; P.inv -= dt; P.cast -= dt; P.shield = Math.max(0, P.shield - dt); P.hover = Math.max(0, P.hover - dt);
  // aim
  if (!TOUCH) {
    plane.constant = -(P.pos.y - 0.4);
    ray.setFromCamera(mouse, camera); ray.ray.intersectPlane(plane, aim);
    if (state === 'play' && mouseDown && !dlg) basicAttack();
  } else if (touchAtk) basicAttack();
  const mv = P.channel ? new V3() : moveVector();
  const speed = P.auraT > 0 ? 8.3 : 7.2;
  P.buffT = Math.max(0, (P.buffT || 0) - dt);
  if (P.buffT > 0 && Math.random() < 0.4) FX.emit(P.pos.clone().add(_v.set(rnd(-0.7, 0.7), rnd(0.2, 2), rnd(-0.7, 0.7))), _v2.set(0, 1.5, 0), '#ffd27a', 0.18, 0.6);
  if (P.dashT > 0) {
    P.dashT -= dt; P.vel.copy(P.dashDir).multiplyScalar(26);
    FX.emit(P.pos.clone().setY(P.pos.y + rnd(0.3, 1.8)), _v.set(0, 0.3, 0), '#9fd4ff', 0.5, 0.35);
  } else {
    _v.copy(mv).multiplyScalar(speed);
    P.vel.lerp(_v, Math.min(1, dt * 10));
  }
  P.pos.addScaledVector(P.vel, dt);
  pushOut(P.pos, 0.55);
  if (barrierUp) { const da = Math.hypot(P.pos.x - ARENA.x, P.pos.z - ARENA.z); if (da < ARENA.r + 3) { P.pos.x = ARENA.x + (P.pos.x - ARENA.x) / da * (ARENA.r + 3); P.pos.z = ARENA.z + (P.pos.z - ARENA.z) / da * (ARENA.r + 3); if (Math.random() < 0.05) toast('Une barrière d\'huile scelle le sanctuaire. Lie d\'abord les terres.', 2.5); } }
  const gy = groundY(P.pos.x, P.pos.z) + 0.35 + P.hover * 1.2;
  P.pos.y = lerp(P.pos.y, gy, Math.min(1, dt * 12));
  // facing
  P.aimT = Math.max(0, (P.aimT || 0) - dt);
  if (P.cast <= 0 && P.aimT <= 0 && !(mouseDown && !TOUCH)) {
    if (mv.lengthSq() > 0.01) P.face = Math.atan2(mv.x, mv.z);
  }
  if (!TOUCH && (mouseDown || P.cast > 0)) { /* face set by casts */ }
  // regen
  if (time - P.lastHurt > 5 && !bossActive) P.hp = Math.min(P.maxHp, P.hp + dt * 3);
  // landmark discovery
  if (!golemSeen && Math.hypot(P.pos.x - GOLEM.x, P.pos.z - GOLEM.z) < 30) { golemSeen = true; cinematic(new V3(GOLEM.x, golem.g.position.y + 3, GOLEM.z), 4.2, 30, 0.25); toast('Un colosse de la guerre des Frères. Il dort depuis des millénaires… presque.', 5); }
  // boss trigger
  if (!barrierUp && !bossActive && boss && boss.alive && Math.hypot(P.pos.x - ARENA.x, P.pos.z - ARENA.z) < ARENA.r - 2) startBoss();
  // grass push
  grassMat.uniforms.uP.value.copy(P.pos); OCC.uPlayer.value.copy(P.pos);
  animateMage(dt, mv);
}
let capeT = 0;
function animateMage(dt, mv) {
  const m = mage;
  m.root.position.copy(P.pos);
  if (m.rig) {
    m.root.position.y -= 0.4; // P.pos floats 0.4 above the ground
    m.yaw = m.yaw ?? P.face; m.yawV = m.yawV || 0;
    { // body turns with a spring, never snaps
      const d = Math.atan2(Math.sin(P.face - m.yaw), Math.cos(P.face - m.yaw)); const w = 6.2832 * 3.2;
      m.yawV += (w * w * d - 2 * 0.9 * w * m.yawV) * Math.min(dt, 0.033); m.yaw += m.yawV * Math.min(dt, 0.033);
      m.root.rotation.y = m.yaw;
    }
    m.st = m.st || {};
    gaitState(m.st, dt, P.vel, m.yaw, { cast: P.cast > 0 ? 1 : 0, dash: P.dashT > 0 ? 1 : 0, t: time });
    m.st.dead = !P.alive;
    if (P.cast > 0) { if (!m.castOn) { m.castOn = true; m.castT = 0; } m.castT += dt; } else if (m.castOn && m.castT > 0.66) m.castOn = false; else if (m.castOn) m.castT += dt;
    m.st.castP = m.castOn ? m.castT / 0.66 : 1;
    m.st.dashP = P.dashT > 0 ? 1 - P.dashT / 0.22 : 1;
    animHumanoid(m.rig, dt, m.st);
    if (P.hover > 0) m.root.position.y += P.hover * 0.5;
    const target = P.cast > 0 ? P.castCol : tmpC.set(hero.spark);
    m.gemM.color.lerp(_c1.copy(target).multiplyScalar(4), dt * 10);
    m.gemGlow.material.color.copy(target); m.gemGlow.material.opacity = P.cast > 0 ? 0.95 : 0.55;
    m.glowL.material.color.copy(target); m.glowL.material.opacity = P.cast > 0 ? 0.7 : 0.2;
    m.sparkGlow.scale.setScalar(0.7 + Math.sin(time * 3) * 0.12 + (P.shield > 0 ? 0.6 : 0));
    if (Math.random() < 0.2) FX.emit(P.pos.clone().add(_v.set(rnd(-0.6, 0.6), rnd(0.3, 1.8), rnd(-0.6, 0.6))), _v2.set(0, 0.6, 0), pick(LANDS.filter(l => l.linked).map(l => COL[l.id])), 0.1, 1.2, { drag: 0.5 });
    m.root.visible = P.inv <= 0 || P.dashT <= 0 || Math.floor(time * 40) % 2 === 0;
    return;
  }
  m.root.position.y += Math.sin(time * 2.2) * 0.08;
  m.root.rotation.y = lerpAngle(m.root.rotation.y, P.face, dt * 12);
  // lean with velocity (local)
  const sp = P.vel.length();
  const lf = Math.cos(P.face) * P.vel.z + Math.sin(P.face) * P.vel.x;
  m.body.rotation.x = lerp(m.body.rotation.x, clamp(lf * 0.035, -0.3, 0.35), dt * 8);
  const casting = P.cast > 0;
  if (m.glb) {
    // A-pose arms lowered to the sides; casting arm swings forward
    const brz = casting ? 0.35 : 1.25 + Math.sin(time * 2) * 0.04, bry = casting ? 1.35 : 0.15;
    m.bR.rotation.z = lerp(m.bR.rotation.z, brz, dt * 14); m.bR.rotation.y = lerp(m.bR.rotation.y, bry, dt * 14);
    m.bL.rotation.z = lerp(m.bL.rotation.z, casting ? -0.7 : -1.25 - Math.sin(time * 2) * 0.04 + sp * 0.02, dt * 10);
    m.bL.rotation.y = lerp(m.bL.rotation.y, casting ? -0.5 : -0.15, dt * 10);
    const target = casting ? P.castCol : tmpC.set(hero.spark);
    m.gemM.color.lerp(_c1.copy(target).multiplyScalar(4), dt * 10);
    m.gemGlow.material.color.copy(target); m.gemGlow.scale.setScalar(casting ? 2.2 : 0.8);
    m.glowL.material.color.copy(target); m.glowL.material.opacity = casting ? 0.7 : 0.25;
    m.sparkGlow.scale.setScalar(0.9 + Math.sin(time * 3) * 0.15 + (P.shield > 0 ? 0.6 : 0));
    m.body.rotation.z = lerp(m.body.rotation.z, Math.sin(time * 1.3) * 0.02, dt * 4);
    if (Math.random() < 0.25) FX.emit(P.pos.clone().add(_v.set(rnd(-0.6, 0.6), rnd(0.5, 2), rnd(-0.6, 0.6))), _v2.set(0, 0.6, 0), pick(LANDS.filter(l => l.linked).map(l => COL[l.id])), 0.12, 1.2, { drag: 0.5 });
    m.root.visible = P.inv <= 0 || P.dashT <= 0 || Math.floor(time * 40) % 2 === 0;
    return;
  }
  // arms
  const R = m.arms[1], L = m.arms[0];
  R.rotation.x = lerp(R.rotation.x, casting ? -1.5 : 0.15 + Math.sin(time * 2) * 0.05, dt * 14);
  L.rotation.x = lerp(L.rotation.x, casting ? -0.9 : 0.15 - sp * 0.04, dt * 10);
  L.rotation.z = lerp(L.rotation.z, casting ? -0.7 : -0.25, dt * 10);
  // gem color
  const target = casting ? P.castCol : tmpC.set(hero.spark);
  m.gemM.color.lerp(_c1.copy(target).multiplyScalar(4), dt * 10);
  m.gemGlow.material.color.copy(target);
  m.gemGlow.scale.setScalar(casting ? 2.2 : 0.9);
  m.sparkGlow.scale.setScalar(1.2 + Math.sin(time * 3) * 0.2 + (P.shield > 0 ? 0.6 : 0));
  // cape cloth
  capeT += dt * (2 + sp * 0.5);
  const pos = m.cape.geometry.attributes.position, base = m.capeBase;
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    const k = -y / 1.45; // 0 top .. 1 bottom
    const wave = Math.sin(capeT * 2 + y * 3 + x * 2) * 0.08 * k + Math.sin(capeT * 3.3 + x * 5) * 0.03 * k;
    const lift = Math.min(sp * 0.07, 0.8) * k * k;
    pos.setZ(i, base[i * 3 + 2] - lift - wave - k * 0.15);
    pos.setY(i, y + lift * 0.45);
  }
  pos.needsUpdate = true; m.cape.geometry.computeVertexNormals();
  // ambient sparks around
  if (Math.random() < 0.25) FX.emit(P.pos.clone().add(_v.set(rnd(-0.6, 0.6), rnd(0.5, 2), rnd(-0.6, 0.6))), _v2.set(0, 0.6, 0), pick(LANDS.filter(l => l.linked).map(l => COL[l.id])), 0.12, 1.2, { drag: 0.5 });
  m.root.visible = P.inv <= 0 || P.dashT <= 0 || Math.floor(time * 40) % 2 === 0;
}
const _c1 = new THREE.Color(), _v3 = new V3();

function die() {
  P.alive = false; P.hp = 0; stats.deaths++;
  burst(P.pos.clone().setY(P.pos.y + 1), '#fff1c2', 80, 8, 0.5, 1.2);
  if (!mage.rig) mage.root.visible = false; // rigged bodies fall instead
  toast('Ton étincelle vacille…', 2.5);
  setTimeout(() => {
    const f = $('fade'); f.style.background = '#000'; f.style.opacity = 1;
    setTimeout(() => {
      P.pos.set(P.respawn.x, 0, P.respawn.z); P.pos.y = groundY(P.pos.x, P.pos.z) + 0.4; P.vel.set(0, 0, 0);
      P.hp = P.maxHp; P.alive = true; mage.root.visible = true; P.inv = 2;
      for (const c of MANA_ORDER) mana[c] = manaMax(c);
      if (bossActive) { bossActive = false; boss.hp = boss.maxHp; bossPhase2 = false; bossSummons = 0; boss.state = 'idle'; boss.pos.set(ARENA.x, 2.6, ARENA.z - 2); $('boss').classList.add('hidden'); for (const e of enemies) if (e.camp === 'a' && e.alive) { e.alive = false; e.dying = 0.01; e.bar && e.bar.remove(); } renderObjectives(); }
      for (const e of enemies) e.aggro = false;
      f.style.opacity = 0; setTimeout(() => f.style.background = '#fff', 900);
      toast('Tu reviens près de la dernière terre liée.', 3);
    }, 900);
  }, 1300);
}

// =====================================================================
// Camera
// =====================================================================
const camPos = new V3(), camLook = new V3();
let camIntro = 0;
let camPitchAuto = 0, cine = null;
function cinematic(target, dur = 3.2, dist = 26, pitch = 0.22) { cine = { target: target.clone(), t: 0, dur, dist, pitch, yaw0: camYaw }; }
function updateCamera(dt) {
  // calm exploration lowers the camera a little; combat raises it back
  const fighting = bossActive || enemies.some(e => e.alive && e.aggro && e.pos.distanceTo(P.pos) < 24);
  camPitchAuto = lerp(camPitchAuto, fighting ? 0 : 1, dt * 0.8);
  const z = zoom * (bossActive ? 1.2 : 1) * (TOUCH ? 1.05 : 1);
  const zt = sstep(1.0, 2.3, z);                                   // 0 = top-down 3/4, 1 = near horizon
  const pitch = lerp(0.74, 0.2, zt) - camPitchAuto * 0.09 * (1 - zt);
  const dist = 19 * Math.min(z, 1.4) + zt * 10;
  const lead = new V3();
  if (!TOUCH && state === 'play') { lead.subVectors(aim, P.pos).setY(0); if (lead.length() > 8) lead.setLength(8); lead.multiplyScalar(0.18 * (1 - zt)); }
  const look = P.pos.clone().add(lead); look.y += 1 + zt * 2.2;
  const off = new V3(Math.sin(camYaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(camYaw) * Math.cos(pitch) * dist);
  const want = look.clone().add(off);
  if (camIntro > 0) { want.y += camIntro * 30; want.addScaledVector(off.clone().setY(0).normalize(), camIntro * 10); }
  if (cine) {
    cine.t += dt; const k = cine.t / cine.dur; const ease = Math.sin(Math.min(1, k) * Math.PI);
    const yaw = cine.yaw0 + (k - 0.5) * 0.7;
    const cw = cine.target.clone().add(new V3(Math.sin(yaw) * Math.cos(cine.pitch) * cine.dist, Math.sin(cine.pitch) * cine.dist + 2, Math.cos(yaw) * Math.cos(cine.pitch) * cine.dist));
    want.lerp(cw, Math.min(1, ease * 1.6)); look.lerp(cine.target.clone().setY(cine.target.y + 4), Math.min(1, ease * 1.6));
    if (k >= 1) cine = null;
  }
  const wy = groundY(want.x, want.z) + 1.5; if (want.y < wy) want.y = wy;   // never under the ground
  camPos.lerp(want, Math.min(1, dt * 5)); camLook.lerp(look, Math.min(1, dt * 7));
  camera.position.copy(camPos);
  if (shakeAmt > 0) { camera.position.x += rnd(-1, 1) * shakeAmt; camera.position.y += rnd(-1, 1) * shakeAmt; shakeAmt = Math.max(0, shakeAmt - dt * 2.2); }
  camera.lookAt(camLook);
  sun.position.copy(P.pos).addScaledVector(SUN_DIR, 90); sun.target.position.copy(P.pos);
}

// =====================================================================
// Post processing
// =====================================================================
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.86);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uV: { value: 0.32 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uV; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(c*vec3(0.92,0.98,1.08), c*vec3(1.06,1.0,0.9), smoothstep(0.05,0.6,l)); // teal shadows, warm highlights
      c = mix(vec3(l), c, 1.08);
      float d = distance(vUv, vec2(0.5)); c *= 1.0 - uV*smoothstep(0.35,0.85,d);
      gl_FragColor = vec4(c,1.0);} `
});
composer.addPass(grade);
composer.addPass(new OutputPass());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  FX.mat.uniforms.uScale.value = SMOKE.mat.uniforms.uScale.value = innerHeight * 0.5;
});

// =====================================================================
// Game flow
// =====================================================================
let state = 'title', time = 0, timeScale = 1;
function newGame() {
  for (const L of LANDS) { L.linked = L.id === 'R'; L.gives = L.linked ? 'R' : null; setLandLit(L, L.linked); }
  P.channel = null; P.buffT = 0; P.auraT = 0;
  for (const e of enemies) if (e.jailed) { e.jailed = false; scene.remove(e.g); }
  enchants.length = 0; renderEnchants();
  mana.W = mana.U = mana.B = mana.G = 0; mana.R = 4;
  barrierUp = true; barrierFade = 1; golemSeen = false; camYaw = 0; bossActive = false; bossPhase2 = false; bossSummons = 0;
  for (const a of allies) scene.remove(a.g); allies.length = 0;
  for (const p of projectiles) scene.remove(p.mesh); projectiles.length = 0;
  populate();
  boss = spawnEnemy('boss', ARENA.x, ARENA.z - 2, 'boss');
  Object.assign(P, { hp: P.maxHp, alive: true, loyalty: 3, plusCd: 0, shield: 0, inv: 0, respawn: { x: SPAWN.x, z: SPAWN.z } });
  P.pos.set(SPAWN.x, groundY(SPAWN.x, SPAWN.z) + 0.4, SPAWN.z); P.face = Math.PI; P.vel.set(0, 0, 0);
  resetDeck(); handKey = ''; lastManaKey = '';
  useHeroBody();
  Q = 0; dlg = null; $('dlg').classList.add('hidden');
  if (!NPCS.danitha) { makeNPC('danitha', SPAWN.x + 5, SPAWN.z - 7, '#f4ecd8', 1, GLB.npcDanitha); makeNPC('jaya', -20, 55, '#ff9a6a', 0.97, GLB.npcJaya); }
  placeNPC('danitha', SPAWN.x + 5, SPAWN.z - 7); placeNPC('jaya', -20, 55);
  $('pwSlot').innerHTML = pwCardHTML(false) + '<button id="deckBtn">Deck</button>';
  $('deckBtn').addEventListener('pointerdown', e => { e.stopPropagation(); openDeck(); });
  $('pwSlot').querySelectorAll('.ab').forEach(el => el.addEventListener('pointerdown', e => { e.stopPropagation(); [pwPlus, pwMinus3, ultimate][+el.dataset.ab](); }));
  stats.spells = 0; stats.deaths = 0; stats.start = performance.now();
  renderObjectives(); renderHand(); renderMana();
}
// ---------------- save (localStorage): quest, lands, deck, position ----------------
const SAVE_KEY = 'tap_save_v1';
const hasSave = () => { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } };
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
function writeSave() {
  if (state !== 'play' || !P.alive || bossActive) return;
  const camps = ['t', 'W', 'U', 'm'].filter(c => !enemies.some(e => e.camp === c && (e.alive || e.jailed)));
  const sv = { v: 1, t: Date.now(), Q, lands: LANDS.map(l => [l.id, l.linked, l.gives]), deck: [...drawPile, ...discard, ...hand.filter(Boolean)],
    pos: [P.pos.x, P.pos.z], respawn: P.respawn, loyalty: P.loyalty, barrierUp, camps };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(sv)); } catch (e) {}
}
function loadSave() {
  let sv; try { sv = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) {} if (!sv) return false;
  for (const [id, linked, gives] of sv.lands) { const L = LANDS.find(l => l.id === id); if (L) { L.linked = linked; L.gives = gives; setLandLit(L, linked); } }
  for (const c of sv.camps || []) for (const e of enemies) if (e.camp === c) { e.alive = false; scene.remove(e.g); e.bar && e.bar.remove(); }
  for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive && enemies[i].type !== 'boss') enemies.splice(i, 1);
  drawPile = shuffle(sv.deck.filter(id => CARDS[id])); discard = []; hand = [null, null, null, null]; for (let i = 0; i < 4; i++) hand[i] = draw();
  for (const c of MANA_ORDER) mana[c] = manaMax(c);
  Q = sv.Q || 0; P.loyalty = sv.loyalty ?? 3; barrierUp = sv.barrierUp !== false; P.respawn = sv.respawn || P.respawn;
  if (!barrierUp) { barrierFade = 0; placeNPC('danitha', ARENA.x + 4, ARENA.z + ARENA.r + 8); }
  P.pos.set(sv.pos[0], groundY(sv.pos[0], sv.pos[1]) + 0.4, sv.pos[1]);
  handKey = ''; lastManaKey = ''; renderObjectives(); renderHand(); renderMana();
  return true;
}
setInterval(writeSave, 5000);
addEventListener('pagehide', writeSave); document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); });

function intro() {
  state = 'intro';
  document.body.classList.add('playing');
  $('title').classList.add('hidden');
  for (const id of ['hud', 'bottom', 'deckInfo']) $(id).classList.remove('hidden');
  if (TOUCH) $('touch').classList.remove('hidden');
  const f = $('fade'); f.style.background = '#fff'; f.style.opacity = 1;
  camIntro = 1; P.hover = 0;
  const startY = P.pos.y + 26; P.pos.y = startY; mage.root.position.copy(P.pos);
  camPos.copy(P.pos).add(new V3(0, 45, 22)); camLook.copy(P.pos);
  setTimeout(() => { f.style.opacity = 0; }, 250);
  let t = 0;
  const descend = dt => {
    t += dt;
    const k = Math.min(1, t / 2.4);
    const e = 1 - Math.pow(1 - k, 3);
    const gy = groundY(P.pos.x, P.pos.z) + 0.35;
    P.pos.y = lerp(startY, gy, e); camIntro = 1 - e;
    if (Math.random() < 0.9) for (let i = 0; i < 3; i++) FX.emit(P.pos.clone().add(_v.set(rnd(-0.4, 0.4), rnd(0, 2), rnd(-0.4, 0.4))), _v2.set(rnd(-1, 1), rnd(2, 5), rnd(-1, 1)), '#fff1c2', rnd(0.2, 0.5), 0.9);
    if (k >= 1) {
      burst(P.pos.clone().setY(gy + 0.5), '#fff1c2', 120, 12, 0.5, 0.9); ringBurst(P.pos.clone().setY(gy + 0.3), '#ffe2a8', 60, 14, 0.5, 0.6);
      flash(P.pos.clone().setY(gy + 2), '#ffe2a8', 220, 0.8, 30); shake(0.5);
      $('plane').classList.add('on'); setTimeout(() => $('plane').classList.remove('on'), 3800);
      setTimeout(() => toast('Ce plan saigne d\'une huile noire. Lie ses terres pour apprendre sa magie.', 5), 4200);
      setTimeout(() => toast(TOUCH ? 'Touche une carte pour lancer son sort. Le mana se recharge seul.' : 'Clic gauche : trait d\'étincelle · 1 à 4 : sorts · Espace : esquive', 5), 9800);
      state = 'play'; introUpdate = null;
    }
  };
  introUpdate = descend;
}
let introUpdate = null;
function winSequence() {
  state = 'win'; clearSave();
  P.hover = 99;
  for (let i = 0; i < 6; i++) setTimeout(() => { burst(P.pos.clone().setY(P.pos.y + 1), '#fff1c2', 60, 10, 0.5, 1); flash(P.pos, '#fff1c2', 200, 0.5); }, i * 250);
  setTimeout(() => { const f = $('fade'); f.style.background = '#fff'; f.style.opacity = 1; }, 1600);
  setTimeout(() => {
    const secs = Math.round((performance.now() - stats.start) / 1000);
    $('endStats').textContent = `Temps : ${Math.floor(secs / 60)} min ${String(secs % 60).padStart(2, '0')} · Sorts lancés : ${stats.spells} · Chutes : ${stats.deaths}`;
    $('end').classList.remove('hidden'); $('fade').style.opacity = 0;
    for (const id of ['hud', 'bottom', 'deckInfo', 'touch']) $(id).classList.add('hidden');
    document.body.classList.remove('playing');
  }, 2600);
}
const cineSeen = () => { try { return localStorage.getItem('tap_cine') === '1'; } catch (e) { return false; } };
$('startBtn').addEventListener('click', () => openCreator(() => { clearSave(); newGame(); if (cineSeen()) intro(); else playCine(intro); }));
$('contBtn').addEventListener('click', () => { newGame(); loadSave(); intro(); });
if (hasSave()) { $('contBtn').classList.remove('hidden'); $('startBtn').textContent = 'Nouvelle partie'; $('startBtn').classList.add('alt'); }
$('cineBtn').addEventListener('click', () => { if (!hero.name) hero.name = 'Planeswalker'; playCine(null); });
$('againBtn').addEventListener('click', () => { $('end').classList.add('hidden'); P.hover = 0; newGame(); intro(); });

// =====================================================================
// Main loop
// =====================================================================
newGame();
camPos.set(0, 30, 90); camLook.set(0, 0, 40);
let last = performance.now(), frames = 0;
const CHOICE = $('choice'), DECKV = $('deckView'); let realDt = 0, npcT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  realDt = dt;
  if (!CHOICE.classList.contains('hidden') || !DECKV.classList.contains('hidden') || dlg) dt = 0; // overlays pause the world
  dt *= timeScale; time += dt;
  frames++;
  if (frames === 2) $('loading').textContent = '';
  grassMat.uniforms.uTime.value = time; waterMat.uniforms.uTime.value = time; OILU.time.value = time; OILU.sunV.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
  golem.eye.material.opacity = 0.25 + Math.max(0, Math.sin(time * 0.7) * Math.sin(time * 2.3)) * 0.5; barrierMat.uniforms.uTime.value = time;

  // music follows the situation
  AUD.music(state === 'title' || state === 'intro' && !$('cine').classList.contains('hidden') || !$('creator').classList.contains('hidden') || !$('cine').classList.contains('hidden') ? 'titre' : bossActive ? 'boss' : LANDS.some(l => !l.linked && Math.hypot(P.pos.x - l.x, P.pos.z - l.z) < 26) || inOil(P.pos.x, P.pos.z) ? 'sombre' : 'explo');
  if (state === 'title') {
    const a = time * 0.05; camera.position.set(Math.sin(a) * 60, 26, Math.cos(a) * 60 + 10); camera.lookAt(0, 4, 0);
    sun.position.set(0, 0, 0).addScaledVector(SUN_DIR, 90); sun.target.position.set(0, 0, 0);
  } else {
    if (introUpdate) introUpdate(dt);
    if (state === 'play' || state === 'win') {
      updatePlayer(dt);
      updateLinking(dt);
    } else animateMage(dt, new V3());
    updateEnemies(state === 'intro' ? 0 : dt);
    updateAllies(dt);
    updateNPCs(dlg ? realDt : dt);
    updateProjectiles(dt);
    // mana regen
    for (const c of MANA_ORDER) { const n = landsGiving(c); if (n && mana[c] < manaMax(c)) { manaT[c] += dt * n; if (manaT[c] >= MANA_REGEN) { manaT[c] = 0; mana[c]++; } } }
    updateChannel(dt);
    if (state === 'play') updateEnchants(dt);
    // hand refill
    for (let i = 0; i < 4; i++) if (!hand[i]) { refill[i] -= dt; if (refill[i] <= 0) { hand[i] = draw(); } }
    updateCamera(dt);
  }
  // zones
  for (let i = zones.length - 1; i >= 0; i--) if (!zones[i].update(dt)) { zones[i].dispose(); zones.splice(i, 1); }
  // decals
  for (let i = decals.length - 1; i >= 0; i--) { const d = decals[i]; d.t += dt; d.d.material.uniforms.uP.value = Math.min(1, d.t / d.dur); if (d.t >= d.dur) { scene.remove(d.d); decals.splice(i, 1); d.onDone && d.onDone(); } }
  // lights
  for (const L of LIGHTS) { if (L.t > 0) { L.t -= dt; L.l.intensity = L.I * Math.max(0, L.t / L.d); } else L.l.intensity = 0; }
  // land animation
  for (const L of LANDS) { L.cr.rotation.y += dt * (L.lit ? 1.2 : 0.3); L.cr.position.y = 2.6 + Math.sin(time * 1.5 + L.x) * 0.15; if (L.lit && Math.random() < 0.3) FX.emit(new V3(L.x + rnd(-3, 3), L.g.position.y + rnd(0, 1), L.z + rnd(-3, 3)), _v.set(0, rnd(1, 3), 0), COL[L.id], rnd(0.15, 0.3), 1.6, { drag: 0.3 }); }
  // barrier
  if (!barrierUp && barrierFade > 0) { barrierFade -= dt * 0.5; barrierMat.uniforms.uA.value = Math.max(0, barrierFade); if (barrierFade <= 0) barrier.visible = false; }
  if (barrierUp) { barrier.visible = true; barrierMat.uniforms.uA.value = 1; }
  // islands bob
  for (const I of islands) I.g.position.y = I.y + Math.sin(time * 0.4 + I.ph) * 1.2;
  // ambient pollen
  if (state !== 'title' && Math.random() < 0.6) FX.emit(_v2.set(P.pos.x + rnd(-25, 25), P.pos.y + rnd(0.5, 6), P.pos.z + rnd(-20, 15)), _v.set(rnd(-0.3, 0.3), rnd(-0.1, 0.2), rnd(-0.3, 0.3)), '#ffe8b0', rnd(0.06, 0.12), rnd(3, 6), { drag: 0.1, bright: 0.7 });
  FX.update(dt); SMOKE.update(dt);
  // HUD
  if (state !== 'title') {
    $('hpBar').firstChild.style.transform = `scaleX(${Math.max(0, P.hp / P.maxHp)})`; $('hpTxt').textContent = Math.ceil(Math.max(0, P.hp));
    P.plusCd = Math.max(0, (P.plusCd || 0) - dt);
    $('loyBar').firstChild.style.transform = `scaleX(${P.loyalty / 10})`;
    $('bUlt').classList.toggle('ready', P.loyalty >= 8);
    const ly = Math.floor(P.loyalty);
    if ($('pwLoy') && $('pwLoy').textContent !== String(ly)) { $('pwLoy').textContent = ly; $('pwLoy').classList.remove('pop'); void $('pwLoy').offsetWidth; $('pwLoy').classList.add('pop'); }
    const abs = $('pwSlot').children[0]?.querySelectorAll('.ab');
    if (abs) { abs[0].classList.toggle('off', P.plusCd > 0); abs[0].querySelector('.cd').style.transform = `scaleX(${P.plusCd / 10})`; abs[1].classList.toggle('off', P.loyalty < 3); abs[2].classList.toggle('off', P.loyalty < 8); abs[2].classList.toggle('ready', P.loyalty >= 8); }
    renderMana(); renderHand();
    for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.t -= dt; t.pos.y += dt * 1.6; const s = toScreen(t.pos); t.d.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%) scale(${0.8 + t.t * 0.4})`; t.d.style.opacity = Math.min(1, t.t * 2.5); if (t.t <= 0) { t.d.remove(); texts.splice(i, 1); } }
  }
  composer.render();
}
requestAnimationFrame(loop);
window.__game = { NPCS: () => NPCS, THREE, setZoom: z => { zoom = z; }, damagePlayer, q: () => Q, dlg: () => !!dlg, P, enemies, LANDS, mana, hand, allies, castSlot, setHand: (i, id) => { hand[i] = id; renderHand(); }, state: () => state, completeLink, startBoss: () => { barrierUp = false; P.pos.set(ARENA.x, 3, ARENA.z + 10); }, damageEnemy, boss: () => boss };
