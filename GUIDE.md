# Guide d'utilisation de Loopywoo

Loopywoo est un looper audio qui tourne dans le navigateur. Tu branches ta basse, tu enregistres une boucle, tu empiles des couches par-dessus, tu ajoutes des percussions, et tu repars avec un fichier WAV.

Tout se passe sur une seule page, sans rien installer.

![Vue d'ensemble de Loopywoo](docs/captures/vue-ensemble.png)

---

## 1. Démarrer

Double-clique **`Lancer Loopywoo.cmd`** à la racine du dossier. Une fenêtre noire s'ouvre — c'est le serveur, laisse-la ouverte — et Loopywoo apparaît dans sa propre fenêtre. Pour tout arrêter, ferme la fenêtre noire.

Rien ne fonctionne tant que tu n'as pas cliqué sur **🎸 Activer l'entrée audio** — c'est une règle des navigateurs : ils n'ouvrent le micro qu'après un geste de ta part.

Le navigateur te demande alors l'autorisation d'accéder au micro : accepte.

![Panneau d'entrée audio](docs/captures/entree-audio.png)

Ensuite :

- **Choisis ton périphérique** dans la liste. Si ton interface USB est branchée, elle y apparaît sous son nom.
- **Joue une note** : la barre colorée (le vumètre) doit bouger. Verte c'est bien, rouge c'est trop fort — baisse le gain de ton interface.
- **Monitoring** te fait entendre ta basse en direct. Utilise-le **au casque** : dans des haut-parleurs, tu risques le larsen.

> Si le vumètre reste plat, vérifie que tu as choisi le bon périphérique et que le volume d'entrée de ton interface n'est pas à zéro.

---

## 2. S'accorder

Avant de boucler, autant partir juste. Le cadre **Accordeur**, sous l'entrée audio, se déplie avec le bouton **Ouvrir** et se replie quand tu n'en as plus besoin.

![Accordeur : corde trop basse](docs/captures/accordeur.png)

Joue une corde à vide et laisse-la sonner. Loopywoo affiche la note reconnue, sa fréquence, et surtout l'écart avec la note juste :

- **L'aiguille** se place à gauche si tu es trop bas, à droite si tu es trop haut. Le centre de la jauge, en vert, c'est la zone juste.
- **La couleur** te renseigne d'un coup d'œil : rouge tu es loin, orange tu approches, vert c'est bon.
- **La phrase sous la jauge** te dit quoi faire, et de combien tu es loin.

![Accordeur : corde juste](docs/captures/accordeur-juste.png)

L'accordeur est **chromatique** : il reconnaît toute note jouée, sans rien régler. Il marche donc tel quel en standard (Mi La Ré Sol), en Drop D (Ré La Ré Sol), un ton plus bas (Ré Sol Do Fa) ou en Drop C (Do Sol Do Fa) : tourne la mécanique jusqu'à voir s'afficher la note voulue, puis centre l'aiguille. Il descend jusqu'au si grave d'une cinq cordes. Sa précision est de l'ordre du centième de demi-ton, largement au-delà de ce que l'oreille distingue.

> Joue **une seule corde à la fois**, et plutôt à vide. Si l'aiguille sautille, c'est souvent qu'une autre corde vibre encore : étouffe-les avec la paume.

---

## 3. Choisir comment l'enregistrement démarre

![Départ d'enregistrement](docs/captures/depart.png)

Trois façons de lancer ta première boucle. Ton choix est mémorisé.

| Mode | Pour quoi faire |
|------|-----------------|
| **⏺ Immédiat** | L'enregistrement part dès le clic. Simple et direct, mais il faut être prêt à jouer. |
| **🥁 Après une mesure à vide** | Le métronome te donne une mesure complète pour prendre le tempo, puis l'enregistrement part tout seul sur le premier temps. |
| **🎸 À la première note** | Tu cliques tranquillement, tu prends ton temps, et l'enregistrement démarre quand tu joues ta première note. Le plus confortable quand on est seul. |

Ces trois modes ne concernent que **la toute première boucle**. Dès qu'une boucle tourne, tout nouvel enregistrement démarre automatiquement au début de la boucle suivante, pour que rien ne se décale.

---

## 4. Libre ou quantifié ?

En haut de la page, deux boutons décident de la longueur de tes boucles.

**Libre** — tu enregistres aussi longtemps que tu veux. Tu cliques pour démarrer, tu joues ta phrase, tu recliques pour fermer la boucle. C'est ta phrase qui donne la durée, et Loopywoo en déduit un tempo indicatif.

**Quantifié** — tu décides à l'avance : tempo, signature et longueur en mesures (1, 2, 4 ou 8, dans le panneau Métronome). L'enregistrement se ferme tout seul au bout du compte. C'est le mode à utiliser pour des boucles longues et carrées, là où beaucoup de loopers t'imposent des boucles courtes.

![Panneau métronome](docs/captures/metronome.png)

---

## 5. Enregistrer et empiler

![Les quatre pistes](docs/captures/pistes.png)

Tu disposes de **quatre pistes**. Chacune a un gros bouton rond entouré d'un anneau qui montre où tu en es dans la boucle. La couleur dit tout :

| Couleur | État |
|---------|------|
| Gris | La piste est vide. |
| Bleu | Elle attend — le décompte, ta première note, ou le début de la boucle suivante. |
| Rouge | Elle enregistre. |
| Vert | Elle joue. |
| Orange | Elle enregistre une couche par-dessus (overdub). |

### Le geste de base

Le gros bouton enchaîne les états à chaque clic : **vide → enregistrement → lecture → overdub → lecture…**

1. Clique sur le gros bouton de la piste 1 et joue ta ligne de basse.
2. En mode quantifié, l'enregistrement se ferme seul et la boucle part en lecture. En mode libre, reclique pour la fermer.
3. Clique sur la piste 2 et joue une deuxième partie : elle se cale automatiquement sur la première.
4. Reclique sur une piste qui joue pour lui ajouter une couche par-dessus.

### Les autres commandes de chaque piste

- **■** arrête la piste (elle garde son contenu, reclique sur le gros bouton pour la relancer).
- **↶** annule le dernier overdub. Grisé quand il n'y a rien à annuler.
- **✕** efface complètement la piste.
- Le **curseur** règle son volume.
- **M** rend la piste muette. **S** la met en solo : dès qu'une piste est en solo, on n'entend qu'elle, et les autres s'affichent en grisé pour que tu voies pourquoi elles se taisent. Plusieurs pistes peuvent être en solo à la fois, et le solo l'emporte sur le mute — comme partout ailleurs en audio.
- **×½ / ×1 / ×2** définit sa longueur par rapport à la première boucle. À choisir **avant** d'enregistrer : les boutons se verrouillent ensuite, et se rouvrent si tu effaces la piste.

> L'export suit ce que tu entends : si une piste est en solo, c'est elle seule qui part dans le fichier WAV.

> La première boucle enregistrée sert de référence à toutes les autres. Pour repartir de zéro, efface les quatre pistes.

---

## 6. Ajouter des percussions

![Pads de percussion](docs/captures/pads.png)

Huit percussions, jouables à la souris, au doigt sur téléphone, ou au clavier avec les touches indiquées sur chaque pad.

Le clavier est fait pour se jouer **à deux mains**, comme un vrai pad de batterie :

| | Colonne 1 | Colonne 2 | Colonne 3 | Colonne 4 |
|---|---|---|---|---|
| **Rangée du haut** | Kick **A** | Snare **Z** | Hi-hat fermé **J** | Hi-hat ouvert **K** |
| **Rangée du bas** | Clap **E** | Tom **R** | Shaker **L** | Cowbell **M** |

La **main gauche** tient A Z E R, la **main droite** J K L M — sa position de repos naturelle sur un clavier français. Chaque main couvre les deux pads de son côté, exactement comme ils sont disposés à l'écran : tu peux jouer un kick et un hi-hat simultanément sans croiser les doigts.

Frappe-les pendant un enregistrement ou un overdub : elles entrent dans la boucle exactement là où tu les as jouées. Contrairement à ta basse, les pads ne passent pas par l'entrée audio, donc ils ne subissent aucune latence — ils tombent toujours juste.

---

## 7. Exporter ton morceau

Le bouton **⬇ Exporter le mix (WAV)**, en bas de page, s'active dès qu'une piste contient quelque chose. Tu récupères un fichier nommé par exemple `loopywoo-120bpm-2026-07-26-0925.wav`, prêt à ouvrir dans n'importe quel logiciel de musique.

Quelques précisions utiles :

- Le fichier dure aussi longtemps que **ta piste la plus longue**. Les pistes plus courtes y tournent en boucle jusqu'au bout.
- Les pistes **muettes sont exclues** du mix.
- Les volumes de chaque piste sont respectés, mais pas le volume général — celui-là ne concerne que ton écoute.
- Le format est du WAV non compressé : compte environ **700 Ko pour 8 secondes**. Le MP3 n'est pas proposé parce qu'aucun navigateur ne sait en produire.

---

## 8. Les raccourcis clavier

| Touche | Effet |
|--------|-------|
| **1 à 4** | Choisit la piste active (rangée du haut ou pavé numérique) |
| **Espace** | Fait avancer la piste sélectionnée : enregistrer, lire, overdub… |
| **Échap** | Arrête la piste sélectionnée |
| **S** | Solo de la piste sélectionnée |
| **C** | Coupe le son de la piste sélectionnée (muet) |
| **A Z E R** | Percussions, main gauche : kick, snare, clap, tom |
| **J K L M** | Percussions, main droite : hi-hat fermé, hi-hat ouvert, shaker, cowbell |

La piste sélectionnée est celle qui a un contour coloré.

> **C** et non **M** pour le muet : la lettre M sert désormais au cowbell, les percussions étant bien plus sollicitées que les commandes de piste. Retiens-le comme « **C**ouper ».

---

## 9. Les réglages

![Panneau des paramètres](docs/captures/parametres.png)

Le bouton **⚙** en haut à droite ouvre les paramètres. Tout ce que tu y règles est **enregistré automatiquement** dans le profil actif — aucun bouton à penser à cliquer.

**Profils** — en haut du panneau. Crée un profil par contexte : un pour le studio avec ta compensation de latence habituelle, un autre pour la scène, un troisième pour une autre basse. Le sélecteur bascule de l'un à l'autre, et tous tes réglages suivent.

Deux boutons servent de vraie sauvegarde. **⬇ Sauvegarder dans un fichier** produit un `.json` daté que tu peux archiver ou emporter ; **⬆ Restaurer un fichier** le relit. Les profils importés s'ajoutent aux tiens sans jamais en écraser : si un nom est déjà pris, le nouveau reçoit un suffixe.

Le contenu de tes boucles n'est pas dans les profils — ce sont des réglages, pas des enregistrements. Pour garder une boucle, exporte-la en WAV.

**Thème** — deux ambiances au choix, *Funk / Soul* (chaleureuse) et *Rock* (sombre). Purement décoratif : la disposition ne change pas.

**Compensation de latence (ms)** — c'est le réglage important si tu joues sur une interface USB. Ta basse met quelques millisecondes à arriver dans l'ordinateur, ce qui peut décaler tes couches successives. Elle ne s'applique qu'à l'instrument — les pads sont déjà à l'heure.

Plutôt que de chercher la bonne valeur à l'oreille, utilise le bouton **🎯 Mesurer en jouant** juste en dessous :

1. **Mets ton casque** (sinon les clics repartent dans le micro et faussent tout).
2. Clique sur le bouton. Tu entends **4 clics graves** de décompte.
3. Sur les **8 clics aigus** suivants, joue une note franche à chaque fois, en te calant du mieux que tu peux.
4. Loopywoo compare tes attaques à la grille et affiche la latence mesurée, avec sa dispersion. **Applique cette valeur** si la mesure est annoncée fiable.

C'est bien plus précis que l'oreille : l'écart est mesuré au millième de seconde sur chaque note, et Loopywoo retient la valeur médiane pour qu'une note ratée ne fausse pas le résultat. Si la dispersion dépasse une douzaine de millisecondes, refais un essai en te calant mieux sur les clics.

Une ligne au-dessus donne aussi l'**estimation du navigateur** (entrée, sortie, traitement). Elle est instantanée mais seulement indicative : elle ignore une partie du trajet réel du signal. La mesure en jouant fait foi, car elle inclut tout, y compris la façon dont tu te cales sur ce que tu entends.

**Volume général** — pour ton écoute uniquement, sans effet sur l'export.

**Volume du métronome** — pour qu'il te guide sans couvrir ta basse.

**Seuil de déclenchement** — la sensibilité du mode « À la première note ». Baisse-le si Loopywoo ne réagit pas quand tu joues doucement, monte-le s'il démarre sur un bruit parasite.

---

## 10. Changer d'ambiance

Six habillages au choix dans ⚙ Paramètres. Ils ne changent **que l'apparence** : mêmes boutons, mêmes places, mêmes gestes. Et dans tous, les couleurs d'état restent lisibles — gris vide, rouge enregistrement, orange overdub, vert lecture — pour que tu ne sois jamais perdu en changeant de tenue.

**Funk / Soul** — crème, orange brûlé, boutons bombés. Une pochette soul des années 70. C'est le thème par défaut, le plus accueillant.

![Thème Funk / Soul](docs/captures/theme-funk.png)

**Rock** — chrome, noir et rouge. Le reflet des boutons imite un cylindre poli : clair en haut, sombre au milieu, clair en bas. Angles serrés, typographie condensée.

![Thème Rock](docs/captures/theme-rock.png)

**Techno** — néons cyan et magenta sur noir. Tout est plat et tranchant, la lumière ne vient plus d'un reflet mais des halos.

![Thème Techno](docs/captures/theme-techno.png)

**Blues** — bleu nuit et laiton. Lumière basse de club, cuivres qui accrochent la lumière, contours doux.

![Thème Blues](docs/captures/theme-blues.png)

**Reggae** — vert, or et rouge sur fond terreux. Angles très arrondis : rien ne presse.

![Thème Reggae](docs/captures/theme-reggae.png)

**Jazz** — ivoire, encre et laiton, avec une typographie à empattements. Sobre, comme une pochette Blue Note.

![Thème Jazz](docs/captures/theme-jazz.png)

> Ton choix est mémorisé : tu retrouves ton ambiance à la session suivante.

---

## 11. Sur téléphone

<img src="docs/captures/mobile.png" alt="Loopywoo sur téléphone" width="360">

L'interface s'adapte : les pistes passent en deux colonnes, les pads en deux rangées, et tout reste accessible au doigt sans défilement horizontal.

En revanche, sois réaliste sur ce que le téléphone sait faire :

- **Lecture, mixage et pads** : parfaitement utilisable en mobilité.
- **Enregistrement d'un instrument** : possible, mais la latence des navigateurs mobiles n'est pas garantie. Pour enregistrer ta basse sérieusement, reste sur l'ordinateur.

---

## En cas de souci

**« Accès au micro refusé »** — clique sur l'icône 🔒 dans la barre d'adresse de ton navigateur, autorise le micro, puis recharge la page.

**« L'entrée audio est occupée par une autre application »** — ferme le logiciel qui utilise déjà ton interface (un DAW, une visio) et réessaie.

**Le son est saturé** — baisse le gain sur ton interface audio, ou le volume des pistes. Loopywoo protège déjà la sortie contre la saturation, mais mieux vaut un signal propre à l'entrée.

**Mes couches ne tombent pas juste** — c'est la latence de ta chaîne audio. Ouvre les paramètres et lance **🎯 Mesurer en jouant** : Loopywoo trouve la bonne valeur à ta place.

**La mesure de latence ne trouve rien** — joue plus franchement, une note bien nette sur chaque clic aigu, et vérifie que le vumètre réagit. Si Loopywoo dit que les notes sont trop éparpillées, c'est que le calage sur les clics était trop irrégulier : recommence en te concentrant sur le décompte.

**Tout est décalé et je ne m'en sors plus** — efface les quatre pistes avec les boutons **✕** : la boucle de référence est remise à zéro et tu repars proprement.

**L'accordeur n'affiche rien** — vérifie que l'entrée audio est activée et que le vumètre bouge. Joue une seule corde à la fois, franchement, et laisse-la sonner : sur une note trop faible ou un accord, l'accordeur préfère ne rien afficher plutôt que t'induire en erreur.
