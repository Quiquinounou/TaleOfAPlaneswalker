# Tale of a Planeswalker

Jeu d'aventure en 3D (navigateur, three.js) sur le lore de Magic: The Gathering. Tu incarnes un planeswalker dont l'étincelle vient de s'éveiller, et tu vis les aventures des plans. Premier plan : Dominaria (Dominaria United).

Projet perso, non officiel. Magic: The Gathering, ses noms de cartes et de personnages et le mot « Planeswalker » appartiennent à Wizards of the Coast. Ne pas publier en l'état.

## Jouer

- Site / appli : https://quiquinounou.github.io/TaleOfAPlaneswalker/ (sur iPhone : Safari › Partager › Sur l'écran d'accueil)
- En ligne (artefact Claude) : https://claude.ai/artifact/9jAekvY4sBTkxGhdBpoEGn
- En local : `python3 tools/cspserve.py` puis ouvrir http://localhost:8765/index.html

## Contenu du dépôt

| Dossier | Rôle |
|---|---|
| `game/` | Les fichiers servis : `index.html`, `game.js`, `img/` (illustrations de cartes, portraits, textures), `models/` (modèles 3D en `.gltf.json`) |
| `tools/gen/` | Scripts de génération gratuite (FLUX.1-schnell pour les images, TRELLIS pour la 3D, via Hugging Face) et de nettoyage des modèles. Le jeton se passe par la variable `HF_TOKEN`, jamais dans le code |
| `tools/cspserve.py` | Serveur local qui reproduit la politique de sécurité de l'hébergeur d'artefacts |
| `tests/` | Parcours automatiques Playwright (capture d'écran de chaque étape) |
| `concepts/` | Concepts 2D qui ont servi à générer les modèles 3D |

## Gameplay (v1)

- Cartes réelles de Dominaria United, noms français, vrais coûts (mana générique et X)
- Rituel (incantation interruptible), éphémère (bonus « Réponse » qui annule une attaque), créature (3 max)
- Chaque terre libérée donne du mana : garder sa couleur (Domaine) ou l'accorder à la tienne (Dévotion)
- Créateur de personnage (nom, sexe, 12 visages, couleur d'étincelle) et carte de planeswalker (+1 / −3 / −8)
- Boss accessible tôt, affaibli par chaque terre libérée

Document de gameplay : https://claude.ai/artifact/7NuKTDEHG8cNHLYuhL3qRr

## Crédits audio

- Musiques : Kevin MacLeod (incompetech.com), licence CC BY 4.0 — « Five Armies » (titre), « Lord of the Land » (exploration), « Dark Times » (terres corrompues), « Volatile Reaction » (combat contre Aron).
- Bruitages : OpenGameArt — 80 CC0 RPG SFX, 40 CC0 Water/Splash/Slime SFX, RPG Sound Pack, Teleport Spell (CC0) ; Spell Sounds Starter Pack (CC BY-SA 3.0) ; Magic SFX Preview Pack (CC BY 3.0). Bruitages générés pour le jeu avec Mirelo (Higgsfield).

## Crédits animation

- Animations captées : [Bandai Namco Research Motion Dataset](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset), licence CC BY-NC 4.0 (usage non commercial), adaptées à nos squelettes par `tools/bvh_retarget.py`.
