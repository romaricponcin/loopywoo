# Prompt pour Claude Code — Révision du plan avant validation

Copie le bloc ci-dessous dans Claude Code, dans le dossier du projet Loopywoo.

---

Le plan (PLAN.md) a été relu par un superviseur développeur. Verdict : feu vert conditionnel. Avant de valider l'étape 1 et de lancer l'étape 2, mets à jour PLAN.md pour intégrer les décisions suivantes. Ne code rien tant que le plan révisé ne m'a pas été présenté pour validation.

## 1. Créer un module `transport.js` dès l'étape 3 — horloge unique du projet

Le timing est actuellement dispersé (sync à l'étape 4, métronome à l'étape 5). Un looper repose sur une horloge partagée. Ajoute `js/transport.js`, introduit dès l'étape 3, comme source de vérité unique du temps :

- origine temporelle commune (basée exclusivement sur `AudioContext.currentTime`) ;
- durée de la boucle maîtresse ;
- API minimale : `positionCourante()`, `prochaineFrontiere()`, `dureeMaitresse`, tempo/signature courants ;
- toutes les entités (pistes, métronome, pads, anneaux de progression SVG) interrogent le transport, aucune ne maintient sa propre horloge.

`looper.js` (étape 3) et `metronome.js` (étape 5) doivent être conçus comme des clients du transport dès leur première version, pour que l'étape 4 soit une vraie généralisation et non une réécriture.

## 2. Spécifier deux modes de fonctionnement : « libre » et « quantifié »

La relation métronome ↔ boucle maîtresse doit être explicite. Documente et implémente deux modes, sélectionnables dans l'interface :

- **Mode libre** (métronome coupé) : la première boucle enregistrée définit librement la durée maîtresse ; le tempo implicite en découle (affiché à titre indicatif). Comportement actuel du plan.
- **Mode quantifié** (métronome actif) : l'utilisateur choisit le tempo, la signature **et la longueur de boucle en mesures (1, 2, 4 ou 8)** avant d'enregistrer. Le décompte d'une mesure s'applique, l'enregistrement démarre et se ferme automatiquement sur les frontières de mesure. C'est le mode qui répond à la limitation des loopers existants (boucles trop courtes).

Impact étape 1 : ajouter au HTML le sélecteur de mode et le choix de longueur en mesures (visible uniquement en mode quantifié), ainsi que l'affichage tempo/mesures. Présente-moi la maquette mise à jour.

## 3. Corriger la spec d'export (étape 6)

Bug de spec : l'export rend le mix « sur la durée de la boucle maîtresse », mais des pistes peuvent être en ×2. La durée d'export doit être celle de la **piste la plus longue** ; les pistes plus courtes y sont répétées autant de fois que nécessaire. Mets à jour l'étape 6.

## 4. Trancher la capture des pads de percussion

Router le bus percussion vers le worklet d'enregistrement mélange deux signaux de latences différentes : la basse subit la latence d'entrée de l'interface audio, les pads sont générés dans le graphe sans cette latence. Une compensation unique en ms sera juste pour l'un, fausse pour l'autre.

Décision retenue : **enregistrer les pads par événements, pas par capture audio**. Quand une piste est en enregistrement/overdub, chaque frappe de pad est journalisée (son, timestamp transport) puis rendue dans le buffer de la piste aux timestamps exacts (via `OfflineAudioContext` ou écriture directe des échantillons synthétisés). Avantages : latence nulle sur les pads, compensation en ms réservée à la seule entrée instrument. Documente ce choix dans PLAN.md (étapes 4–5) et signale les conséquences éventuelles sur l'architecture.

## 5. Ajustements secondaires

- **Fallback ScriptProcessorNode** : AudioWorklet est supporté par tous les navigateurs actuels, Safari compris. Supprime le fallback du périmètre v1, sauf s'il tient en une dizaine de lignes ; dans ce cas, marque-le explicitement « best effort, non testé ».
- **Auto-calibrage de latence (v1.1, hors périmètre v1)** : ajoute une section « Après v1 » dans PLAN.md avec cette piste — émettre un clic en sortie, le capter en entrée, mesurer l'écart, proposer l'offset automatiquement. Ne pas l'implémenter maintenant.
- **Cadrage mobile** : reformule l'objectif mobile de l'étape 7 et du README — cible réaliste : « enregistrement instrument sur desktop ; lecture, mixage et pads sur mobile ». L'enregistrement de basse sur navigateur mobile reste possible mais documenté comme non garanti (latence).

## 6. Identité visuelle : plus de fun, et des thèmes par style musical

Le nom officiel du logiciel est **Loopywoo** — fais-le apparaître dans le titre de la page, l'en-tête de l'interface, le README et les métadonnées. L'esprit visuel doit suivre le nom : ludique et chaleureux, pas austère. On garde la lisibilité « pédale de loop » (gros boutons d'état, code couleur), mais avec de la personnalité : micro-animations sur les interactions (rebond léger des pads à la frappe, pulsation de l'anneau au tempo), transitions douces, un soupçon d'humour dans les micro-textes français (messages d'erreur, états vides).

**Architecture de thèmes** — à poser dès l'étape 1 :

- Tout le style passe par des **variables CSS** (couleurs, rayons, ombres, police, textures éventuelles) définies sur un attribut `data-theme` du `<body>`. Aucune couleur en dur dans les règles.
- Un sélecteur de thème dans le panneau paramètres, choix persisté en `localStorage`.
- **Périmètre v1 : deux thèmes** pour valider le mécanisme :
  - **Funk/Soul** (thème par défaut) : chaud et vintage — orange/crème/brun, boutons bombés années 70, police arrondie.
  - **Rock** : sombre et contrasté — noir/rouge, aspect métal brossé/pédale d'effet, typographie anguleuse.
- **v1.1 (section « Après v1 » du PLAN.md)** : thèmes supplémentaires — Jazz (bleu nuit/laiton, feutré), Électro (néons sur fond sombre, ambiance grille), Reggae/Dub (vert/jaune/rouge, détendu). Ne pas les implémenter maintenant, mais vérifier que le système de variables les rend possibles sans toucher au HTML ni au JS.

Contrainte : les changements de thème sont purement cosmétiques — aucune logique conditionnelle par thème dans le JS, la disposition des éléments reste identique. Les états des pistes (rec/overdub/lecture) doivent rester immédiatement lisibles dans tous les thèmes (contraste suffisant).

## Livrable attendu

1. PLAN.md révisé (diff visible dans le commit), estimations réajustées si nécessaire.
2. Maquette étape 1 mise à jour : sélecteur de mode, longueur en mesures, affichage tempo, en-tête Loopywoo, les deux thèmes commutables et les micro-animations.
3. Un court résumé des changements et de leurs impacts sur les estimations, puis attends ma validation avant de commencer l'étape 2.
