
# Plan de développement — Loopywoo

Looper audio web pour basse et percussions. Vanilla HTML/CSS/JS, Web Audio API + AudioWorklet, hébergé sur GitHub Pages (dépôt `loopywoo`). Cahier des charges : [prompt-claude-code-looper.md](prompt-claude-code-looper.md). Revue superviseur intégrée : [prompt-revue-plan-loopywoo.md](prompt-revue-plan-loopywoo.md).

**Méthode** : 7 étapes, chacune validée dans le navigateur avant de passer à la suivante. Un ou plusieurs commits atomiques par étape.

**Estimation totale : 28 à 41 heures** de travail effectif.

---

## Architecture cible

```
Loopywoo/
├── index.html              Interface (une seule page)
├── css/
│   └── style.css           Thèmes via variables CSS (data-theme), responsive
├── js/
│   ├── main.js             Orchestration UI ↔ moteur audio
│   ├── audio-engine.js     Contexte audio, entrée, monitoring, vumètre
│   ├── transport.js        Horloge unique du projet (source de vérité du temps)
│   ├── looper.js           Pistes de boucle (client du transport)
│   ├── metronome.js        Métronome (client du transport)
│   ├── drums.js            Synthèse des sons de percussion
│   └── export-wav.js       Mixage et encodage WAV
├── worklets/
│   └── recorder-worklet.js AudioWorkletProcessor de capture
├── samples/                (vide en v1 — prêt pour des WAV plus tard)
├── README.md               Mode d'emploi (étape 7)
└── PLAN.md                 Ce fichier
```

**Choix techniques clés** :
- Aucun framework, aucun build : le dépôt est servi tel quel par GitHub Pages.
- `AudioContext` créé/repris uniquement après un geste utilisateur (contrainte mobile), `latencyHint: "interactive"`.
- Capture via **AudioWorklet** uniquement (supporté par tous les navigateurs actuels, Safari compris). Pas de fallback `ScriptProcessorNode` en v1 — sauf s'il tient en ~10 lignes, auquel cas il sera marqué « best effort, non testé ».
- Sons de percussion **synthétisés** (pas de fichiers à télécharger), API `jouer(nom, temps)` remplaçable par des samples WAV plus tard.
- **Pads enregistrés par événements, pas par capture audio** (voir « Capture des percussions » ci-dessous).
- Compensation de latence d'enregistrement réglable (offset en ms) — appliquée à la **seule entrée instrument**.
- Aucune dépendance réseau à l'exécution (polices système comprises).

### Transport : l'horloge unique

`js/transport.js`, introduit dès l'étape 3, est la **source de vérité unique du temps**, basée exclusivement sur `AudioContext.currentTime` (jamais `setTimeout`/`Date.now` pour le musical) :

- origine temporelle commune du morceau ;
- durée de la boucle maîtresse ;
- tempo et signature courants ;
- API minimale : `positionCourante()`, `prochaineFrontiere()`, `dureeMaitresse`.

**Toutes les entités — pistes, métronome, pads, anneaux de progression SVG — interrogent le transport ; aucune ne maintient sa propre horloge.** `looper.js` (étape 3) et `metronome.js` (étape 5) sont conçus comme clients du transport dès leur première version, pour que l'étape 4 soit une généralisation et non une réécriture.

### Deux modes de fonctionnement

Sélectionnables dans l'interface (posés dans la maquette dès l'étape 1) :

- **Mode libre** (métronome coupé) : la première boucle enregistrée définit librement la durée maîtresse ; le tempo implicite en découle et s'affiche à titre indicatif.
- **Mode quantifié** (métronome actif) : l'utilisateur choisit le tempo, la signature **et la longueur de boucle en mesures (1, 2, 4 ou 8)** avant d'enregistrer. Décompte d'une mesure, puis l'enregistrement démarre et se ferme automatiquement sur les frontières de mesure. C'est le mode qui répond à la limitation « boucles trop courtes » des loopers existants.

### Capture des percussions : par événements

Router le bus percussion vers le worklet mélangerait deux signaux de latences différentes (la basse subit la latence d'entrée de l'interface, les pads non). Décision :

- Quand une piste est en enregistrement/overdub, chaque frappe de pad est **journalisée** (son, timestamp transport).
- Les frappes sont ensuite **rendues dans le buffer de la piste** aux timestamps exacts (`OfflineAudioContext` ou écriture directe des échantillons synthétisés).
- Avantages : latence nulle sur les pads ; la compensation en ms ne concerne que l'entrée instrument.
- Conséquence architecture : une piste contient un buffer audio (instrument) **et** une liste d'événements percussion rendus dans ce buffer ; l'undo d'overdub restaure buffer + journal.

### Identité visuelle : Loopywoo, fun et thémable

Le nom officiel **Loopywoo** apparaît dans le titre de page, l'en-tête, le README et les métadonnées. Esprit : ludique et chaleureux, lisibilité « pédale de loop » conservée (gros boutons d'état, code couleur), micro-animations (rebond des pads à la frappe, pulsation au tempo), transitions douces, un soupçon d'humour dans les micro-textes français.

**Architecture de thèmes** (posée dès l'étape 1) :
- Tout le style passe par des **variables CSS** (couleurs, rayons, ombres, police, reliefs) définies sur `body[data-theme="…"]`. **Aucune couleur en dur dans les règles.**
- Sélecteur de thème dans le panneau paramètres, choix persisté en `localStorage`.
- **v1 : deux thèmes** — **Funk/Soul** (défaut : chaud et vintage, orange/crème/brun, boutons bombés années 70, police arrondie) et **Rock** (sombre et contrasté, noir/rouge, métal brossé, typographie anguleuse).
- Contrainte : changements purement cosmétiques — aucune logique conditionnelle par thème dans le JS, disposition identique, états rec/overdub/lecture immédiatement lisibles dans tous les thèmes.

---

## Étape 1 — Squelette HTML/CSS (révisée) ✅

**Estimation : 4–6 h** — faite et validée.

- [x] `git init`, structure de dossiers, `.gitignore`
- [x] `index.html` : entrée audio, transport, 4 pistes, métronome, 8 pads, export, volet paramètres — textes en français
- [x] `style.css` : gros boutons ronds, anneau de progression SVG, code couleur d'état, responsive mobile sans scroll horizontal
- [x] `main.js` : interactions visuelles de démonstration
- [x] **Révision** : sélecteur de mode libre/quantifié + longueur en mesures (1/2/4/8, visible en quantifié seulement) + affichage tempo/mesures dans le transport
- [x] **Révision** : système de thèmes par variables CSS (`data-theme`), thèmes Funk/Soul (défaut) et Rock, sélecteur dans les paramètres persisté en `localStorage`
- [x] **Révision** : micro-animations (rebond des pads, pulsation au tempo, transitions douces) avec respect de `prefers-reduced-motion`
- [x] **Validation utilisateur de la maquette révisée** — validée le 26/07/2026

**Critère de sortie** : design validé sur desktop et mobile (375 px, aucun scroll horizontal), bascule des deux thèmes fonctionnelle, états lisibles dans les deux.

---

## Étape 2 — Moteur audio : entrée, monitoring, vumètre ✅

Validée le 26/07/2026 avec le micro intégré (interface audio USB à confirmer lors d'une prochaine session — aucun impact code attendu).

**Estimation : 3–4 h**

| Tâche | Détail |
|-------|--------|
| `audio-engine.js` | Création de l'`AudioContext` au premier geste utilisateur (`latencyHint: "interactive"`), reprise (`resume`) sur mobile |
| Permissions micro | `getUserMedia` avec `echoCancellation/noiseSuppression/autoGainControl: false` (signal brut pour la basse) ; message clair (et un brin d'humour) si permission refusée |
| Sélection du périphérique | `enumerateDevices` pour remplir le `<select>`, re-capture au changement, mise à jour sur `devicechange` |
| Vumètre réel | `AnalyserNode` → niveau RMS/crête dans la barre existante |
| Monitoring | Routage entrée → sortie activable (gain 0/1), avertissement larsen si haut-parleurs |

**Validation** : basse branchée via l'interface USB, vumètre vivant, monitoring audible, refus de permission géré proprement.

---

## Étape 3 — Transport + enregistrement/lecture d'une seule boucle ✅

Validée le 26/07/2026 (micro intégré) : boucle propre, aucun clic au raccord.

**Estimation : 5–7 h** — cœur technique du projet.

| Tâche | Détail |
|-------|--------|
| `js/transport.js` | Horloge unique (voir section dédiée) : origine commune, durée maîtresse, tempo/signature, `positionCourante()`, `prochaineFrontiere()` |
| `worklets/recorder-worklet.js` | `AudioWorkletProcessor` qui transmet les blocs d'échantillons au thread principal (transfert de `Float32Array`) |
| `js/looper.js` | Classe `PisteBoucle` **cliente du transport** : états vide → rec → lecture ; assemblage en `AudioBuffer` ; lecture bouclée (`AudioBufferSourceNode`, `loop: true`) calée sur le transport |
| Modes | Mode libre : fin d'enregistrement = durée maîtresse. Mode quantifié : durée = longueur choisie en mesures, démarrage/fermeture sur frontières |
| Anneau de progression | Position réelle interrogée auprès du transport |

**Validation** : un riff de basse tourne en boucle sans clic audible au raccord ; stop/effacer OK ; en quantifié, la boucle fait exactement N mesures.

**Avance prise sur l'étape 4** : `PisteBoucle` étant générique, les 4 pistes enregistrent et lisent déjà, calées sur la boucle maîtresse (rapport ×1). Restent pour l'étape 4 : overdub, undo, rapports ×½/×2 et arrêts quantifiés sur frontière. Estimation étape 4 ramenée à **4–6 h**.

**Point de vigilance** : le raccord début/fin (micro-fondu de quelques ms aux extrémités).

---

## Étape 4 — 4 pistes, overdub, undo, synchronisation ✅ (à valider à la basse)

**Estimation : 4–6 h** — codée, en attente de validation utilisateur.

| Tâche | Détail | État |
|-------|--------|------|
| Généralisation | Les 4 pistes instancient `PisteBoucle` ; volume et mute par piste (`GainNode`) | ✅ étape 3 |
| Boucle maîtresse | Première boucle = durée de référence (transport) ; les suivantes en ×½ / ×1 / ×2 | ✅ |
| Synchronisation | Départ quantifié à `prochaineFrontiere()` (état « attente ») ; toutes les lectures partagent l'origine du transport | ✅ |
| Overdub | Mixage du nouveau passage sur le buffer existant (addition des échantillons) | ✅ |
| Undo | Sauvegarde du buffer avant chaque overdub, restauration au ↶ (1 niveau) | ✅ (journal percussion : étape 5) |
| Compensation de latence | Décalage des échantillons **instrument** de l'offset réglé en ms | ✅ |
| Stop général | Arrêt immédiat de toutes les pistes | ✅ |
| Limiteur de sortie | `DynamicsCompressorNode` en bout de chaîne : empiler 4 pistes et des overdubs dépasse vite 0 dBFS | ✅ (ajout non prévu au plan) |

**Validation** : basse piste 1, ligne en ×2 piste 2, overdub piste 1, undo, mute/volume — tout reste calé après plusieurs minutes.

**Point de vigilance** : dérive temporelle — tous les calages passent par le transport, jamais `setTimeout`. Les fermetures de prise se font au compte d'échantillons.

---

## Étape 5 — Métronome et pads de percussion ✅ (à valider à l'oreille)

**Estimation : 5–7 h** — codée, en attente de validation utilisateur.

| Tâche | Détail | État |
|-------|--------|------|
| `js/metronome.js` | **Client du transport** : ordonnancement par anticipation (réveil 25 ms, clics placés 120 ms d'avance sur l'horloge audio), tempo 40–240 BPM, signatures 4/4 et 3/4, clic accentué sur le premier temps | ✅ |
| Décompte | 1 mesure de décompte avant le premier enregistrement (mode quantifié, option) — allume le métronome si besoin | ✅ |
| `js/drums.js` | 8 sons synthétisés : kick (sinus + chute de fréquence), snare (bruit + tonale), hi-hats fermé/ouvert (bruit filtré, enveloppes courte/longue), clap (3 rafales + queue), shaker (bruit passe-bande bref), tom (sinus médium + attaque), cowbell (2 carrées 540/800 Hz passe-bande) | ✅ |
| API son | Rendu **une fois** dans des `AudioBuffer` via `OfflineAudioContext`, puis `jouer(nom, temps)` / `tampon(nom)`. Le direct et l'enregistré utilisent le même son. Passer aux samples WAV de `samples/` ne touchera que `precharger()` | ✅ |
| Niveaux | Chaque son normalisé à une crête cible : kit équilibré, aucun son ne sature seul | ✅ (ajout non prévu au plan) |
| Enregistrement des pads | **Par événements** : frappes journalisées (son + instant) pendant rec/overdub, puis écrites dans le tampon de la piste après les fondus — latence nulle, débordement replié en début de boucle | ✅ |
| Intégration | Pads cliquables/tactiles + touches A/Z/E/R/Q/S/D/F, rebond visuel à la frappe | ✅ |

**Validation** : métronome stable à l'oreille sur 2 minutes ; chaque pad sonne juste ; un groove de pads enregistré dans une piste tombe exactement sur la grille.

**Simplification constatée** : les pads étant écrits dans le tampon, l'undo d'overdub n'a pas besoin de restaurer un journal séparé — la copie du tampon suffit, contrairement à ce que prévoyait la revue.

---

## Étape 7 — Déploiement ✅ (06/08/2026)

Dépôt **public** `romaricponcin/loopywoo`, GitHub Pages activé sur `main` à la racine :
**https://romaricponcin.github.io/loopywoo/**

- Public parce que Pages ne fonctionne sur un dépôt privé qu'avec une formule payante — et l'usage mobile était le but.
- Les sauvegardes de profils (`profils/`) sont sorties du suivi git : réglages personnels, pas fichiers du projet.
- Vérifié en ligne : tous les fichiers servis avec le bon type MIME (dont `manifest+json` pour le manifeste), application chargée sans erreur JavaScript.

**Reste à valider par l'utilisateur** : tests réels sur Chrome Android et Safari iOS.

---

## Étape 6 octies — Pads à deux mains (demande du 30/07/2026)

Mappage demandé : **A Z E R** main gauche (kick, snare, clap, tom), **J K L M** main droite (hi-hat fermé, hi-hat ouvert, shaker, cowbell) — J K L M étant la position de repos de la main droite sur un clavier français.

Deux conséquences traitées :

- **Conflit sur M**, jusque-là raccourci « muet ». Les percussions sont bien plus sollicitées que les commandes de piste : M leur revient, et le muet passe sur **C** (« Couper »). Solo reste sur S.
- **Grille réordonnée** : la seconde rangée devient Clap, Tom, Shaker, Cowbell au lieu de Clap, Shaker, Tom, Cowbell, pour que les touches se lisent E R L M de gauche à droite. Chaque main couvre ainsi les deux pads de son côté, à l'écran comme sous les doigts.

---

## Étape 6 septies — Lancement PC et profils (demande du 30/07/2026)

**Lancement** — `Lancer Loopywoo.cmd` → `outils/Lancer-Loopywoo.ps1` : cherche un port libre (Windows en réserve certains, dont 8000 sur cette machine), sert le dossier via Python ou, à défaut, son propre `HttpListener`, puis ouvre Chrome ou Edge en mode application. Un serveur reste indispensable : en `file://` les navigateurs refusent les modules ES et l'AudioWorklet.

Le `.cmd` est volontairement en ASCII pur — cmd.exe mangeait les accents et les caractères de cadre, ce qui produisait des erreurs à chaque lancement.

**Installation** — manifeste + service worker + icônes générées : l'application s'installe depuis Chrome et s'ouvre depuis le menu Démarrer. Service worker en « réseau d'abord, cache en secours » : toujours frais quand le serveur tourne, mais ouvrable sans lui.

**Profils** — `js/profils.js`. Une seule clé de stockage, ce qui rend l'export et l'import triviaux. Les réglages sont écrits en continu dans le profil actif (pas de bouton « Enregistrer » à oublier), les anciennes clés individuelles sont récupérées au premier lancement, et tout import est assaini champ par champ. Le périphérique d'entrée est retenu par son **libellé** et non son identifiant, qui change au fil des réinitialisations de permissions.

Hors profils, volontairement : contenu des boucles, volumes de piste, mutes et solos — choix musicaux du moment, pas préférences.

**Vérifié** : 32 contrôles (reprise des anciennes clés, persistance, profils multiples, refus de supprimer le dernier, export/import sans écrasement, fichiers invalides, stockage corrompu) ; lanceur exécuté pour de vrai, HTTP 200 et fenêtre application, sans erreur.

**Reste ouvert** : GitHub Pages, pour l'usage mobile et l'accès depuis n'importe où.

---

## Étape 6 sexies — Six ambiances graphiques (demande du 27/07/2026)

**Funk/Soul**, **Rock** (chrome, noir, rouge), **Techno**, **Blues**, **Reggae**, **Jazz**. Deux thèmes clairs, quatre sombres.

Le pari du système de variables posé à l'étape 1 tient : les quatre nouveaux thèmes n'ont demandé **aucune modification du HTML ni du JavaScript**, uniquement des blocs `body[data-theme="…"]`.

Deux variables ajoutées, définies dans les six thèmes :
- `--fond-page` — fond du document, qui peut être un dégradé (halo radial pour Techno, dégradé vertical pour Rock et Blues) là où `--fond` reste une couleur plate pour les surfaces creusées.
- `--solo` — le bouton solo réutilisait `--overdub`, indiscernable de l'accent sur les palettes laiton (Blues, Jazz). Chaque thème choisit désormais une couleur qui tranche avec son accent.

Contrainte respectée : les états rec/overdub/lecture gardent leur sémantique de couleur partout, seule la teinte s'accorde à la palette (le rouge d'enregistrement vire au magenta en Techno, sans cesser d'alerter).

---

## Étape 6 quinquies — Solo et clavier réorganisé (demande du 27/07/2026)

Bouton **S** à côté de **M** sur chaque piste : le solo l'emporte sur le mute, plusieurs solos se cumulent, les pistes silencieuses s'affichent en grisé, et l'export suit ce qu'on entend. Effacer une piste remet son solo à zéro.

Clavier réorganisé en deux familles : rangée du milieu pour les commandes de piste (**S** solo, **M** muet, **Échap** stop), rangées du haut et du bas pour les percussions (**A Z E R** / **W X C V**, l'une au-dessus de l'autre sur un clavier français). La sélection de piste est lue sur `event.code` et non `event.key` : sur AZERTY la rangée du haut produit « & é " ' », elle ne marchait qu'au pavé numérique.

**Corrigé au passage** : `.accordeur { display: flex }` l'emportait sur l'attribut `hidden`, le cadre de l'accordeur restait déplié en permanence.

---

## Étape 6 ter — Accordeur (demande du 27/07/2026)

**Estimation : 2–3 h** — codé, en attente de validation utilisateur.

Cadre dépliable placé sous l'entrée audio (plutôt qu'un onglet : l'accordeur exploite le même signal que le vumètre, et replié il ne coûte aucune hauteur).

| Point | Choix |
|-------|-------|
| Méthode | **Autocorrélation normalisée**, pas de FFT : à 41 Hz (mi grave), la résolution d'une FFT devient trop grossière, alors qu'un signal de basse est très périodique — cas idéal pour l'autocorrélation. |
| Coût | Sous-échantillonnage ×4 avant analyse (inutile de travailler à 48 kHz pour des fondamentales sous 400 Hz ; la moyenne glissante atténue au passage les harmoniques). **1,3 ms par analyse**, rafraîchie toutes les 70 ms. |
| Erreurs d'octave | On retient le **premier** sommet proche du maximum, pas le plus haut : le pic à la période double l'emporte souvent quand l'harmonique 2 domine, et l'accordeur afficherait une octave trop bas. |
| Précision | Interpolation parabolique du sommet → **0,01 cent** sur les cordes à vide en test synthétique, 0,00 cent sur signal réel injecté dans le graphe. |
| Fenêtre | Analyseur dédié à `fftSize` 8192 (≈ 170 ms, soit 7,7 périodes d'un mi grave). Le vumètre garde le sien à 2048 pour rester réactif. |
| Rejet | Seuils de niveau (RMS) et de clarté : le silence et le bruit blanc ne produisent aucune lecture plutôt qu'une valeur fausse. |
| Affichage | Note en français + notation internationale, jauge d'écart ±50 cents avec zone juste à ±5, fréquence en Hz, et les quatre cordes de basse dont la plus proche s'allume. |

**Validation** : accorder la basse au calme, comparer avec un accordeur du commerce.

---

## Étape 6 bis — Départ d'enregistrement (demande du 26/07/2026)

**Estimation : 1–2 h** — codée, en attente de validation utilisateur.

Trois façons de lancer la première boucle, choisies dans un sélecteur dédié (réglage persisté) :

| Mode | Comportement |
|------|--------------|
| **Immédiat** | Départ dès le clic (comportement d'origine). |
| **Après une mesure à vide** | Le métronome s'allume si besoin, donne une mesure pleine à partir de la prochaine, puis l'enregistrement part sur le premier temps. Remplace l'ancienne case à cocher « Décompte », trop discrète. |
| **À la première note** | La piste attend (« Joue quand tu veux »), scrute le flux capté et démarre au premier échantillon dépassant le seuil, en gardant **5 ms avant la note** pour ne pas rogner l'attaque. Détection dans les blocs capturés, donc précise à l'échantillon. Abandon automatique après 60 s sans note. Seuil réglable dans les paramètres (1–20 %, défaut 3 %). |

Dès qu'une boucle maîtresse existe, ces réglages sont ignorés : la prochaine frontière commande, pour que tout reste en place.

**Correction au passage** : l'origine du transport était fixée à l'instant du clic au lieu du début utile de la prise. Sans conséquence avec le décompte (décalage d'un nombre entier de mesures), mais faux avec le déclenchement à la note — la grille du métronome aurait été décalée d'un temps arbitraire.

---

## Étape 6 — Export WAV, raccourcis clavier, paramètres ← à valider

**Estimation : 3–4 h** — codée, en attente de validation utilisateur.

| Tâche | Détail | État |
|-------|--------|------|
| `js/export-wav.js` | `OfflineAudioContext` : rendu du mix des pistes actives (volumes respectés, pistes muettes exclues) sur la durée de la **piste la plus longue** ; les pistes plus courtes y sont répétées → encodage WAV PCM 16 bits → téléchargement (`Blob` + lien) | ✅ |
| Format | **WAV seul** (décision du 26/07/2026) : aucun navigateur ne sait encoder du MP3, cela imposerait un encodeur tiers dans le dépôt | ✅ |
| Limiteur partagé | `creerLimiteur()` exporté par `audio-engine.js` et utilisé par l'écoute **et** l'export : le fichier sonne comme le mix entendu | ✅ |
| Garde-fou de crête | Le limiteur laisse passer les transitoires ; une réduction de gain ramène le mix sous 1 avant encodage, sans écrêtage | ✅ (ajout non prévu au plan) |
| Raccourcis | Espace = rec/overdub/lecture sur la piste sélectionnée ; 1–4 = sélection ; A/Z/E/R/Q/S/D/F = pads | ✅ |
| Panneau paramètres | Compensation de latence, volume général, volume du métronome, thème — tous persistés en `localStorage` | ✅ |

**Validation** : exporter un mix avec une piste ×2 → le fichier dure la longueur de la piste ×2 et les pistes courtes y tournent deux fois. Vérifié en headless (22 contrôles, en-tête RIFF et données PCM inspectées octet par octet).

---

## Étape 7 — Tests mobile, ajustements, déploiement

**Estimation : 3–5 h**

**Cadrage mobile (révisé)** — cible réaliste : **enregistrement instrument sur desktop ; lecture, mixage et pads sur mobile**. L'enregistrement de basse sur navigateur mobile reste possible mais documenté comme non garanti (latence).

| Tâche | Détail |
|-------|--------|
| Tests desktop | Chrome, Firefox, Edge (Windows) — parcours complet basse + pads + export |
| Tests mobile | Chrome Android et Safari iOS : déblocage du contexte audio au premier tap, lecture/mixage/pads ; comportement en veille/changement d'onglet |
| Ergonomie tactile | Tailles de cibles, retours visuels, éventuel `navigator.vibrate` sur les pads (Android) |
| README.md | Description, mode d'emploi, matériel conseillé (interface audio USB), cadrage desktop/mobile ci-dessus, limitations connues — en français, ton Loopywoo |
| Déploiement | `gh repo create loopywoo` (**avec confirmation préalable**), push `main`, activation GitHub Pages (branche `main`, racine), test de l'URL publique en HTTPS (requis pour `getUserMedia`) |

**Validation finale** : session complète sur desktop ; lecture + pads sur téléphone depuis l'URL GitHub Pages.

---

## Récapitulatif des estimations

| # | Étape | Estimation | Risque principal |
|---|-------|-----------|------------------|
| 1 | Squelette HTML/CSS (révisée : modes, thèmes, animations) | 4–6 h (2–3 h faites) | — |
| 2 | Entrée, monitoring, vumètre | 3–4 h | Périphériques/permissions selon navigateur |
| 3 | Transport + boucle unique | 5–7 h | Clic au raccord, latence |
| 4 | 4 pistes, overdub, undo, sync | 5–8 h | Dérive temporelle, calage des overdubs |
| 5 | Métronome + pads (rendu par événements) | 5–7 h | Qualité des sons synthétisés, rendu offline |
| 6 | Export WAV + raccourcis + paramètres | 3–4 h | — |
| 7 | Mobile + déploiement | 3–5 h | Safari iOS (Web Audio capricieux) |
| | **Total** | **28–41 h** | |

**Rythme conseillé** : une étape par session de travail → 5 à 7 sessions.

## Risques transverses

- **Latence de bout en bout** : dépend de l'interface USB et de l'OS ; la compensation réglable (entrée instrument uniquement) est le filet de sécurité.
- **Safari iOS** : restrictions Web Audio (contexte suspendu, sortie mono parfois) ; temps de test réel prévu à l'étape 7.
- **Port 8000 réservé sur la machine de dev** : utiliser `python -m http.server 8080` pour les tests locaux.

## Après v1 (hors périmètre)

- **v1.1 — Auto-calibrage de latence** : émettre un clic en sortie, le capter en entrée, mesurer l'écart, proposer automatiquement l'offset de compensation.
- **v1.1 — Thèmes supplémentaires** : Jazz (bleu nuit/laiton, feutré), Électro (néons sur fond sombre, ambiance grille), Reggae/Dub (vert/jaune/rouge, détendu). Le système de variables CSS de l'étape 1 doit les rendre possibles **sans toucher au HTML ni au JS** (vérifié lors de la revue de l'étape 1).
- **Remplacement des sons synthétisés par des samples WAV** dans `samples/` (l'API `jouer(nom, temps)` est prévue pour).
