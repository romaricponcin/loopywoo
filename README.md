# Loopywoo

Looper audio pour basse et percussions, qui tourne dans le navigateur. Enregistre des boucles, superpose des couches, ajoute des percussions, repars avec un fichier WAV.

Pas de framework, pas d'installation de dépendances : le dossier se sert tel quel.

### 👉 [Ouvrir Loopywoo](https://romaricponcin.github.io/loopywoo/)

![Loopywoo](docs/captures/vue-ensemble.png)

👉 **[Guide d'utilisation illustré](GUIDE.md)** — pour apprendre à s'en servir.

---

## Lancer Loopywoo sur le PC

Double-clique **`Lancer Loopywoo.cmd`**.

Une fenêtre noire s'ouvre (laisse-la ouverte, c'est le serveur) et Loopywoo apparaît dans sa propre fenêtre, sans barre d'adresse. Pour arrêter, ferme la fenêtre noire.

Ce script cherche un port libre, sert le dossier, puis ouvre Chrome ou Edge en mode application. Il utilise Python s'il est installé, sinon son propre serveur — dans les deux cas tu n'as rien à installer.

> **Pourquoi un serveur ?** Ouvrir `index.html` en double-cliquant ne marche pas : les navigateurs refusent de charger des modules JavaScript et l'AudioWorklet depuis un fichier local. Il leur faut une adresse `http://`. Au passage, `localhost` est considéré comme sûr, ce qui autorise l'accès au micro.

### L'installer comme une vraie application

Une fois Loopywoo ouvert, Chrome affiche une icône d'installation dans la barre d'adresse (ou menu **⋮ → Caster, enregistrer et partager → Installer**). Après installation, Loopywoo a son icône dans le menu Démarrer et s'ouvre dans sa propre fenêtre.

L'application garde une copie locale de ses fichiers : si tu la lances sans démarrer le serveur, elle s'ouvre quand même. Lance quand même le serveur pour être sûr d'avoir la dernière version.

### En ligne, depuis n'importe où

Loopywoo est publié sur GitHub Pages : **[romaricponcin.github.io/loopywoo](https://romaricponcin.github.io/loopywoo/)**. Rien à lancer, rien à installer — l'adresse est en HTTPS, ce qui autorise l'accès au micro. C'est la voie à privilégier depuis le téléphone ou un autre ordinateur.

Chaque `git push` sur `main` met le site à jour automatiquement.

Cadrage réaliste côté mobile : **lecture, mixage et pads** fonctionnent bien ; **l'enregistrement d'un instrument** reste possible mais sans garantie sur la latence. Pour enregistrer sérieusement, reste sur l'ordinateur.

> Les réglages et les profils sont stockés par le navigateur, séparément pour chaque adresse : ceux de `localhost` et ceux du site en ligne ne se mélangent pas. Pour transporter les tiens, utilise **⬇ Sauvegarder dans un fichier** d'un côté et **⬆ Restaurer un fichier** de l'autre.

---

## Matériel conseillé

- Une **interface audio USB** avec entrée instrument. C'est elle qui fait la différence sur la latence et la qualité.
- Un **casque**. Indispensable si tu utilises le monitoring, et pour la mesure de latence.
- Si ton interface a un **monitoring direct** (bouton ou potentiomètre « Direct » / « Mix »), utilise-le plutôt que celui de Loopywoo : ton signal te revient sans passer par l'ordinateur, donc sans latence.

---

## Réglages et profils

Tout ce qui se règle dans **⚙ Paramètres** est enregistré automatiquement : ambiance, compensation de latence, volumes, seuil de déclenchement, mode de départ, tempo, signature, longueur de boucle, périphérique d'entrée.

- **Plusieurs profils** : crée-en un par contexte (studio, scène, autre basse). Le sélecteur en haut du panneau bascule de l'un à l'autre.
- **Sauvegarde dans un fichier** : un `.json` que tu peux archiver ou emporter sur un autre ordinateur.
- **Restauration** : les profils importés s'ajoutent aux tiens, ils n'écrasent rien.

Ce qui n'est **pas** dans les profils : le contenu des boucles, les volumes de piste, les mutes et solos — ce sont des choix musicaux du moment, pas des préférences.

---

## Limitations connues

- **La latence dépend de ta chaîne audio.** Un casque Bluetooth ajoute à lui seul 100 à 200 ms : passe en filaire. L'assistant **🎯 Mesurer en jouant** (dans les paramètres) trouve la bonne valeur de compensation à ta place.
- **Les boucles ne survivent pas à un rechargement de page.** Exporte en WAV ce que tu veux garder.
- **Export en WAV uniquement.** Aucun navigateur ne sait encoder du MP3 ; produire du MP3 imposerait un encodeur tiers dans le dépôt.
- **Safari iOS** est le navigateur le plus capricieux avec l'audio web. Chrome ou Edge sur ordinateur restent la valeur sûre.

---

## Structure du projet

```
index.html              Interface, page unique
css/style.css           Styles et les six ambiances (variables CSS)
js/main.js              Orchestration interface / moteur audio
js/audio-engine.js      Contexte audio, entrée, monitoring, limiteur
js/transport.js         Horloge unique du projet
js/looper.js            Pistes de boucle
js/metronome.js         Métronome
js/drums.js             Percussions synthétisées
js/tuner.js             Accordeur (autocorrélation)
js/latence.js           Mesure de la latence
js/export-wav.js        Mixage et encodage WAV
js/profils.js           Profils de réglages
worklets/               Capture audio sur le thread audio
outils/                 Script de lancement
docs/captures/          Captures du guide
```

Détail des choix techniques et historique des étapes : [PLAN.md](PLAN.md).
