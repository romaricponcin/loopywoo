# Prompt pour Claude Code — Looper basse & percussions

Copie tout le bloc ci-dessous dans Claude Code (terminal VS Code), après avoir créé un dossier vide (ex. `looper`) et ouvert ce dossier dans VS Code.

---

Je veux créer une application web de looper audio pour basse et percussions, hébergée sur GitHub Pages. Je suis bassiste, l'application doit me permettre d'enregistrer des boucles en direct avec ma basse branchée via une interface audio USB, et d'y superposer des couches.

## Stack technique

- HTML / CSS / JavaScript vanilla, sans framework ni build (pas de npm, pas de bundler) : le site doit fonctionner tel quel sur GitHub Pages.
- Web Audio API avec AudioWorklet pour l'enregistrement et la lecture des boucles (faible latence). Prévoir un fallback ScriptProcessorNode si AudioWorklet n'est pas disponible.
- Un seul dépôt, structure simple : `index.html`, `css/`, `js/`, `worklets/`, `samples/`.
- Compatible desktop (Chrome/Firefox/Edge) et mobile (Chrome Android, Safari iOS). Interface responsive, utilisable au doigt sur téléphone.

## Fonctionnalités — v1

1. **Entrée audio** : sélection du périphérique d'entrée (`getUserMedia` + `enumerateDevices`), avec vumètre pour vérifier le niveau. Option monitoring on/off (entendre l'entrée en direct).
2. **4 pistes de boucle** indépendantes. Sur chaque piste : Enregistrer / Overdub / Lecture / Stop / Effacer, volume, mute.
3. **Boucle maîtresse** : la première boucle enregistrée définit la durée de référence. Les boucles suivantes sont calées sur cette durée (multiples ou sous-multiples : ×½, ×1, ×2).
4. **Undo** du dernier overdub sur chaque piste.
5. **Métronome** : tempo réglable (40–240 BPM), signature 4/4 et 3/4, activable pendant l'enregistrement, avec décompte d'une mesure avant le premier enregistrement (option).
6. **Pads de percussion** : une grille de 6 à 8 pads (kick, snare, hi-hat fermé/ouvert, clap, shaker, tom, cowbell) jouables au clic/tap et au clavier (touches configurées). Les sons sont générés par synthèse Web Audio (pas de fichiers externes à télécharger) pour que le dépôt reste léger — mais organise le code pour pouvoir remplacer facilement par des samples WAV dans `samples/` plus tard. Les pads peuvent être enregistrés dans les pistes de boucle comme n'importe quelle source.
7. **Export** : mixage des pistes actives en un fichier WAV téléchargeable.
8. **Raccourcis clavier** : espace = rec/overdub/play sur la piste sélectionnée, chiffres 1–4 = sélection de piste.

## Interface

- Esthétique pédale de loop / matériel de studio : fond sombre, gros boutons ronds par piste avec code couleur d'état (rouge = enregistrement, orange = overdub, vert = lecture, gris = vide), anneau de progression circulaire montrant la position dans la boucle.
- Tout doit être visible sur un écran de téléphone sans scroll horizontal.
- Textes de l'interface en français.

## Contraintes techniques importantes

- Le contexte audio doit être créé/repris après un geste utilisateur (contrainte navigateurs mobiles).
- Gérer proprement les permissions micro refusées (message clair).
- Latence : utiliser `latencyHint: "interactive"`, et prévoir un réglage de compensation de latence d'enregistrement (offset en ms ajustable dans un panneau paramètres) pour caler les overdubs.
- Pas de dépendance réseau à l'exécution : tout fonctionne hors ligne une fois la page chargée.

## Déploiement

- Initialise un dépôt git, fais des commits atomiques par étape.
- Crée le dépôt GitHub `looper` avec `gh repo create` (demande-moi confirmation avant), pousse le code, et active GitHub Pages sur la branche `main` (racine).
- Ajoute un `README.md` en français : description, mode d'emploi, matériel conseillé (interface audio USB), limitations connues sur mobile.

## Méthode de travail

Procède par étapes en me montrant le résultat à chaque fois :

1. Squelette HTML/CSS de l'interface (statique, sans audio) — je valide le design.
2. Moteur audio : entrée, monitoring, vumètre.
3. Enregistrement/lecture d'une seule boucle.
4. Les 4 pistes, overdub, undo, synchronisation sur la boucle maîtresse.
5. Métronome et pads de percussion.
6. Export WAV, raccourcis clavier, panneau paramètres.
7. Tests sur mobile, ajustements, déploiement GitHub Pages.

À chaque étape, propose-moi de tester dans le navigateur (serveur local `python3 -m http.server` ou extension Live Server) avant de passer à la suivante. Si un choix technique a des alternatives notables, expose-les brièvement et demande-moi de trancher.
