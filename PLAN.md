# Plan de développement — Loopywoo

Looper audio web pour basse et percussions. Vanilla HTML/CSS/JS, Web Audio API + AudioWorklet, hébergé sur GitHub Pages (dépôt `loopywoo`). Cahier des charges complet : [prompt-claude-code-looper.md](prompt-claude-code-looper.md).

**Méthode** : 7 étapes, chacune validée dans le navigateur avant de passer à la suivante. Un ou plusieurs commits atomiques par étape.

**Estimation totale : 24 à 37 heures** de travail effectif.

---

## Architecture cible

```
Loopywoo/
├── index.html              Interface (une seule page)
├── css/
│   └── style.css           Thème sombre « pédale de loop », responsive
├── js/
│   ├── main.js             Orchestration UI ↔ moteur audio
│   ├── audio-engine.js     Contexte audio, entrée, monitoring, vumètre
│   ├── looper.js           Pistes de boucle (enregistrement, overdub, sync)
│   ├── metronome.js        Métronome (horloge Web Audio)
│   ├── drums.js            Synthèse des sons de percussion
│   └── export-wav.js       Mixage et encodage WAV
├── worklets/
│   └── recorder-worklet.js AudioWorkletProcessor de capture
├── samples/                (vide en v1 — prêt pour des WAV plus tard)
├── README.md               Mode d'emploi (étape 7)
└── PLAN.md                 Ce fichier
```

**Choix techniques clés** (imposés par le cahier des charges) :
- Aucun framework, aucun build : le dépôt est servi tel quel par GitHub Pages.
- `AudioContext` créé/repris uniquement après un geste utilisateur (contrainte mobile), `latencyHint: "interactive"`.
- Capture via **AudioWorklet**, fallback **ScriptProcessorNode** si indisponible.
- Sons de percussion **synthétisés** (pas de fichiers à télécharger), code organisé pour brancher des samples WAV plus tard.
- Compensation de latence d'enregistrement réglable (offset en ms) dans le panneau paramètres.
- Aucune dépendance réseau à l'exécution.

---

## Étape 1 — Squelette HTML/CSS ✅ (fait, en attente de validation)

**Estimation : 2–3 h**

- [x] `git init`, structure de dossiers, `.gitignore`
- [x] `index.html` : entrée audio, transport, 4 pistes, métronome, 8 pads, export, volet paramètres — textes en français
- [x] `style.css` : thème sombre, gros boutons ronds, anneau de progression SVG, code couleur d'état (gris/rouge/orange/vert), responsive mobile sans scroll horizontal
- [x] `main.js` : interactions visuelles de démonstration (cycle d'états, sélection 1–4, espace, pads A/Z/E/R/Q/S/D/F, volet paramètres)
- [ ] **Validation utilisateur du design** ← on est ici

**Critère de sortie** : le design est validé sur desktop et en mode mobile des DevTools (375 px, aucun scroll horizontal).

---

## Étape 2 — Moteur audio : entrée, monitoring, vumètre

**Estimation : 3–5 h**

| Tâche | Détail |
|-------|--------|
| `audio-engine.js` | Création de l'`AudioContext` au premier geste utilisateur (`latencyHint: "interactive"`), reprise (`resume`) sur mobile |
| Permissions micro | `getUserMedia` avec `echoCancellation/noiseSuppression/autoGainControl: false` (signal brut pour la basse) ; message clair si permission refusée |
| Sélection du périphérique | `enumerateDevices` pour remplir le `<select>`, re-capture au changement, mise à jour de la liste sur `devicechange` |
| Vumètre réel | `AnalyserNode` → niveau RMS/crête affiché dans la barre existante (remplace l'animation factice) |
| Monitoring | Routage entrée → sortie activable (gain 0/1), avertissement larsen si haut-parleurs |

**Fichiers** : `js/audio-engine.js` (nouveau), `js/main.js` (branchement UI).

**Validation** : brancher la basse via l'interface USB, choisir le périphérique, voir le vumètre bouger, activer le monitoring et s'entendre. Tester le refus de permission (message d'erreur propre).

---

## Étape 3 — Enregistrement/lecture d'une seule boucle

**Estimation : 4–6 h** — cœur technique du projet.

| Tâche | Détail |
|-------|--------|
| `worklets/recorder-worklet.js` | `AudioWorkletProcessor` qui transmet les blocs d'échantillons au thread principal (transfert de `Float32Array`) |
| Fallback | Même capture via `ScriptProcessorNode` si `audioWorklet` absent (vieux Safari) |
| `js/looper.js` | Classe `PisteBoucle` : états vide → rec → lecture ; assemblage des blocs en `AudioBuffer` ; lecture bouclée via `AudioBufferSourceNode` (`loop: true`) |
| Anneau de progression | Position réelle dans la boucle (`context.currentTime` modulo durée) branchée sur l'anneau SVG |
| UI | Le gros bouton de la piste 1 pilote le vrai moteur (fin du cycle factice) |

**Validation** : enregistrer un riff de basse sur la piste 1, il tourne en boucle sans clic audible au point de bouclage ; stop/effacer fonctionnent.

**Point de vigilance** : le raccord début/fin de boucle (éviter les clics : micro-fondu de quelques ms aux extrémités).

---

## Étape 4 — 4 pistes, overdub, undo, synchronisation

**Estimation : 5–8 h** — étape la plus lourde.

| Tâche | Détail |
|-------|--------|
| Généralisation | Les 4 pistes instancient `PisteBoucle` ; volume et mute par piste (`GainNode`) |
| Boucle maîtresse | La première boucle enregistrée fixe la durée de référence ; les suivantes sont contraintes à ×½ / ×1 / ×2 de cette durée |
| Synchronisation | Démarrage/arrêt d'enregistrement quantifiés sur la frontière de la boucle maîtresse ; toutes les lectures partagent la même origine temporelle |
| Overdub | Mixage du nouveau passage sur le buffer existant (addition des échantillons) |
| Undo | Sauvegarde du buffer avant chaque overdub, restauration au clic sur ↶ (1 niveau) |
| Compensation de latence | Décalage des échantillons enregistrés de l'offset réglé en ms (paramètres) |
| Stop général | Arrêt de toutes les pistes en fin de mesure ou immédiat |

**Validation** : basse sur piste 1, ligne complémentaire en ×2 sur piste 2, overdub sur piste 1, undo, mute/volume — tout reste calé après plusieurs minutes.

**Point de vigilance** : la dérive temporelle — utiliser l'horloge de l'`AudioContext` (jamais `setTimeout`) pour tous les calages.

---

## Étape 5 — Métronome et pads de percussion

**Estimation : 4–6 h**

| Tâche | Détail |
|-------|--------|
| `js/metronome.js` | Horloge par anticipation (lookahead ~25 ms, planification `context.currentTime`) ; tempo 40–240 BPM ; signatures 4/4 et 3/4 ; clic accentué sur le premier temps |
| Décompte | Option : 1 mesure de décompte avant le premier enregistrement |
| `js/drums.js` | 8 sons synthétisés : kick (sinus + chute de fréquence), snare (bruit + tonale), hi-hats fermé/ouvert (bruit filtré haut, enveloppes courtes/longues), clap (rafale de bruit), shaker (bruit passe-haut bref), tom (sinus médium), cowbell (2 ondes carrées ~540/800 Hz) |
| API son | Interface `jouer(nom, temps)` unique — remplaçable plus tard par des lecteurs de samples WAV dans `samples/` sans toucher au reste |
| Intégration | Pads cliquables/tactiles + touches A/Z/E/R/Q/S/D/F ; le bus percussion est routé vers l'enregistreur → les pads s'enregistrent dans les boucles comme la basse |

**Validation** : métronome stable à l'oreille sur 2 minutes ; chaque pad sonne correctement ; enregistrer un groove de pads dans une piste par-dessus la basse.

---

## Étape 6 — Export WAV, raccourcis clavier, paramètres

**Estimation : 3–4 h**

| Tâche | Détail |
|-------|--------|
| `js/export-wav.js` | `OfflineAudioContext` : rendu du mix des pistes actives (volumes/mutes respectés) sur la durée de la boucle maîtresse → encodage WAV 16 bits → téléchargement (`Blob` + lien) |
| Raccourcis | Espace = rec/overdub/lecture sur la piste sélectionnée ; 1–4 = sélection de piste (déjà esquissés à l'étape 1, branchés sur le vrai moteur) |
| Panneau paramètres | Compensation de latence opérationnelle et persistée (`localStorage`) ; volume du métronome ; volume général |

**Validation** : exporter un mix de 2–3 pistes, l'ouvrir dans un lecteur audio, vérifier durée et contenu.

---

## Étape 7 — Tests mobile, ajustements, déploiement

**Estimation : 3–5 h**

| Tâche | Détail |
|-------|--------|
| Tests desktop | Chrome, Firefox, Edge (Windows) |
| Tests mobile | Chrome Android et Safari iOS : déblocage du contexte audio au premier tap, `playsinline`, comportement en veille/changement d'onglet |
| Ergonomie tactile | Tailles de cibles, retours visuels, éventuel `navigator.vibrate` sur les pads (Android) |
| README.md | Description, mode d'emploi, matériel conseillé (interface audio USB), limitations connues sur mobile — en français |
| Déploiement | `gh repo create loopywoo` (**avec confirmation préalable**), push `main`, activation GitHub Pages (branche `main`, racine), test de l'URL publique en HTTPS (requis pour `getUserMedia`) |

**Validation finale** : session complète de loop (basse + pads + export) sur desktop **et** sur téléphone depuis l'URL GitHub Pages.

---

## Récapitulatif des estimations

| # | Étape | Estimation | Risque principal |
|---|-------|-----------|------------------|
| 1 | Squelette HTML/CSS | 2–3 h ✅ | — |
| 2 | Entrée, monitoring, vumètre | 3–5 h | Périphériques/permissions selon navigateur |
| 3 | Boucle unique | 4–6 h | Clic au point de bouclage, latence |
| 4 | 4 pistes, overdub, undo, sync | 5–8 h | Dérive temporelle, calage des overdubs |
| 5 | Métronome + pads | 4–6 h | Qualité des sons synthétisés |
| 6 | Export WAV + raccourcis + paramètres | 3–4 h | — |
| 7 | Mobile + déploiement | 3–5 h | Safari iOS (Web Audio capricieux) |
| | **Total** | **24–37 h** | |

**Rythme conseillé** : une étape par session de travail → 5 à 7 sessions.

## Risques transverses

- **Latence de bout en bout** : dépend de l'interface USB et de l'OS ; la compensation réglable (étape 4/6) est le filet de sécurité.
- **Safari iOS** : restrictions Web Audio (contexte suspendu, sortie mono parfois) ; prévoir du temps de test réel à l'étape 7.
- **Port 8000 réservé sur la machine de dev** : utiliser `python -m http.server 8080` pour les tests locaux.
