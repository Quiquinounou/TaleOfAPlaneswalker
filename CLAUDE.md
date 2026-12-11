# Consignes pour Claude

- `game/` est la source de vérité du jeu. L'artefact claude.ai n'en est que la publication.
- Publier : `publish_files` en mode patch sur le slug et la version de `PUBLISHED`, avec seulement les fichiers changés (`git diff --name-only <commit publié> -- game/`), chemins servis relatifs à `game/`. Puis mettre à jour `PUBLISHED` (version et commit) et committer.
- L'hébergeur refuse les `.glb` : convertir en `.gltf.json` (le jeu reconstruit le GLB en mémoire). Il bloque aussi `data:` et `blob:` en fetch.
- Vérifier la syntaxe : `node --input-type=module --check < game/game.js` (`node --check` rate les erreurs de module).
- Tester : lancer `tools/cspserve.py` (il sert `game/`), puis les scripts de `tests/` (Chrome avec `--use-angle=swiftshader`).
- Jamais de jeton dans le dépôt : `HF_TOKEN` en variable d'environnement uniquement.
- Quentin valide les sons et musiques dans un lecteur avant intégration.
- Backlog et décisions : docs du projet claude.ai « Créateur De Jeu » (`claude/etincelle-backlog.md`).
- Site GitHub Pages (appli installable, comme Abracadabeer) : `docs/`, construit par `python3 tools/mksite.py` à partir de `game/`. Le relancer avant chaque commit qui touche `game/`.
- Animations : BVH du Bandai Namco Research Motion Dataset (clone en lecture dans /home/claude/bandainamcoresearchinc/…), adaptées à chaque squelette par `tools/bvh_retarget.py rig.gltf.json clip.bvh game/anim/<rig>_<anim>.json [--loop | --start s --end s]`. Blender (`pip install bpy`) est disponible dans l'environnement de travail.
