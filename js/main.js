/* ═══════════════════════════════════════════════════════════════
   Loopywoo — orchestration UI ↔ moteur audio.
   Étape 3 : transport, enregistrement et lecture des boucles.
   Overdub, undo et rapports ×½/×2 : étape 4.
   ═══════════════════════════════════════════════════════════════ */

import { MoteurAudio } from "./audio-engine.js";
import { Transport } from "./transport.js";
import { PisteBoucle } from "./looper.js";
import { BoiteARythmes } from "./drums.js";
import { Metronome, jouerClic } from "./metronome.js";
import {
  estimerLatenceNavigateur,
  detecterAttaques,
  mesurerDecalage,
} from "./latence.js";
import { Profils, nomSauvegarde } from "./profils.js";
import { rendreMix, encoderWav, telecharger, nomFichier } from "./export-wav.js";
import {
  detecterFrequence,
  frequenceVersNote,
} from "./tuner.js";

const CIRCONFERENCE = 282.74; // 2π × r(45), voir style.css

const LIBELLES_ETAT = {
  vide: "Vide",
  attente: "Au prochain tour…",
  rec: "Enregistrement",
  overdub: "Overdub",
  lecture: "Lecture",
  stop: "Stop",
};

const moteur = new MoteurAudio();
const profils = new Profils(); // ne touche que le stockage local, pas l'audio
let transport = null;
let batterie = null;
let metronome = null;
let boucles = []; // PisteBoucle[], créées à l'activation de l'audio

/* ── Éléments d'interface ────────────────────────────────────── */

const elementsPistes = Array.from(document.querySelectorAll(".piste"));
const btnActiverAudio = document.getElementById("btn-activer-audio");
const selectPeriph = document.getElementById("select-periph");
const chkMonitoring = document.getElementById("chk-monitoring");
const messageEntree = document.getElementById("entree-message");
const niveauVumetre = document.getElementById("vumetre-niveau");
const rangeTempo = document.getElementById("range-tempo");
const sortieTempo = document.getElementById("sortie-tempo");
const affichageTempo = document.getElementById("affichage-tempo");
const affichageMesure = document.getElementById("affichage-mesure");
const affichageLongueur = document.getElementById("affichage-longueur");
const affichagePosition = document.getElementById("affichage-position");
const numLatence = document.getElementById("num-latence");
const chkMetronome = document.getElementById("chk-metronome");
const departAide = document.getElementById("depart-aide");
const rangeSeuil = document.getElementById("range-seuil");
const valeurSeuil = document.getElementById("valeur-seuil");
const btnExport = document.getElementById("btn-export");
const rangeVolumeGeneral = document.getElementById("range-volume-general");
const rangeVolumeMetronome = document.getElementById("range-volume-metronome");

let pisteSelectionnee = 1;

/* ── Messages ────────────────────────────────────────────────── */

function afficherMessageEntree(texte, type = "info") {
  messageEntree.hidden = !texte;
  messageEntree.textContent = texte || "";
  messageEntree.className =
    "entree__message" + (type === "info" ? "" : ` entree__message--${type}`);
}

const MESSAGES_ERREUR = {
  NotAllowedError:
    "Accès au micro refusé. Sans entrée, pas de boucle : autorise le micro via l'icône 🔒 de la barre d'adresse, puis réessaie.",
  NotFoundError:
    "Aucune entrée audio trouvée. Branche ton interface USB (ou un micro) et réessaie.",
  NotReadableError:
    "L'entrée audio est occupée par une autre application. Ferme-la et réessaie.",
  OverconstrainedError:
    "Ce périphérique n'est plus disponible. Choisis-en un autre dans la liste.",
};

function messagePourErreur(erreur) {
  return (
    MESSAGES_ERREUR[erreur.name] ??
    `Impossible d'ouvrir l'entrée audio (${erreur.name}). Réessaie, et si ça persiste, recharge la page.`
  );
}

/* ── Affichage des pistes ────────────────────────────────────── */

function elementPiste(numero) {
  return elementsPistes.find((el) => Number(el.dataset.piste) === numero);
}

function refletEtat(boucle) {
  const element = elementPiste(boucle.numero);
  element.dataset.etat = boucle.etat;
  element.querySelector(".piste__etat-libelle").textContent =
    boucle.etat === "attente" && boucle.seuilDeclenchement !== null
      ? "Joue quand tu veux"
      : LIBELLES_ETAT[boucle.etat];
  if (boucle.etat === "vide") {
    element.querySelector(".piste__anneau-progression").style.strokeDashoffset =
      CIRCONFERENCE;
  }
  element.querySelector(".piste__undo").disabled = !boucle.peutAnnuler;
  // Le rapport ne se change qu'avant d'enregistrer.
  element
    .querySelectorAll(".piste__longueur .btn--choix")
    .forEach((bouton) => {
      bouton.disabled = !boucle.vide;
    });
  rafraichirExport();
}

/** L'export n'a de sens qu'avec au moins une piste audible. */
function rafraichirExport() {
  btnExport.disabled = !boucles.some((boucle) => boucle.audible);
}

function selectionnerPiste(numero) {
  pisteSelectionnee = numero;
  elementsPistes.forEach((element) => {
    element.classList.toggle(
      "piste--selectionnee",
      Number(element.dataset.piste) === numero
    );
  });
}

function exigerAudio() {
  if (boucles.length > 0) return true;
  afficherMessageEntree(
    "Avant de boucler, active l'entrée audio ci-dessus. 🎸",
    "erreur"
  );
  return false;
}

/** Une seule piste enregistre à la fois : on ferme celle en cours. */
function libererEnregistreur(sauf) {
  const enCours = boucles.find((boucle) => boucle.enPrise && boucle !== sauf);
  if (enCours) enCours.terminerPrise();
}

/**
 * Options de départ de la toute première boucle. Dès qu'une boucle
 * maîtresse existe, c'est sa frontière qui commande et ces réglages
 * sont ignorés (le looper les écarte de lui-même).
 */
function optionsDepart() {
  const mode = document.querySelector('[data-depart][aria-checked="true"]')
    .dataset.depart;

  if (mode === "note") {
    return { seuil: Number(rangeSeuil.value) / 100 };
  }

  if (mode === "decompte") {
    // On attend le début de la prochaine mesure, puis une mesure pleine.
    if (!metronome.actif) {
      metronome.demarrer();
      chkMetronome.checked = true;
    }
    const dureeMesure = (60 / transport.tempo) * transport.signature;
    return {
      attente: Math.max(
        0,
        metronome.prochaineMesure() + dureeMesure - moteur.contexte.currentTime
      ),
    };
  }

  return {};
}

function declencherPiste(numero) {
  const boucle = boucles[numero - 1];
  libererEnregistreur(boucle);
  if (boucle.etat === "vide") boucle.enregistrer(optionsDepart());
  else boucle.basculer();
}

/* ── Muet et solo ────────────────────────────────────────────── */

/**
 * Le solo change ce qu'on entend sur toutes les pistes, pas seulement
 * sur celle qu'on vient de toucher : on recalcule tout à chaque fois.
 */
function rafraichirEcoute() {
  boucles.forEach((boucle) => {
    boucle.rafraichirGain();
    const element = elementPiste(boucle.numero);
    element.classList.toggle("piste--etouffee", !boucle.vide && !boucle.sonore);
    element
      .querySelector(".piste__mute")
      .setAttribute("aria-pressed", String(boucle.muet));
    element
      .querySelector(".piste__solo")
      .setAttribute("aria-pressed", String(boucle.solo));
  });
  rafraichirExport();
}

function basculerMuet(numero) {
  const boucle = boucles[numero - 1];
  boucle.reglerMuet(!boucle.muet);
  rafraichirEcoute();
}

function basculerSolo(numero) {
  const boucle = boucles[numero - 1];
  boucle.reglerSolo(!boucle.solo);
  rafraichirEcoute();
}

/* Quand tout est effacé, le projet repart d'une page blanche. */
function reinitialiserSiVide() {
  if (transport && boucles.every((boucle) => boucle.vide)) {
    transport.reinitialiser();
  }
}

elementsPistes.forEach((element) => {
  const numero = Number(element.dataset.piste);

  element.addEventListener("click", () => selectionnerPiste(numero));

  element.querySelector(".piste__bouton").addEventListener("click", () => {
    selectionnerPiste(numero);
    if (!exigerAudio()) return;
    declencherPiste(numero);
  });

  element.querySelector(".piste__stop").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    if (!exigerAudio()) return;
    boucles[numero - 1].arreter();
  });

  element.querySelector(".piste__undo").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    if (!exigerAudio()) return;
    boucles[numero - 1].annuler();
  });

  element.querySelector(".piste__effacer").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    if (!exigerAudio()) return;
    boucles[numero - 1].effacer();
    rafraichirEcoute();
    reinitialiserSiVide();
  });

  element.querySelector(".piste__volume").addEventListener("input", (evt) => {
    boucles[numero - 1]?.reglerVolume(Number(evt.currentTarget.value) / 100);
  });

  element.querySelector(".piste__mute").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    if (!exigerAudio()) return;
    basculerMuet(numero);
  });

  element.querySelector(".piste__solo").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    if (!exigerAudio()) return;
    basculerSolo(numero);
  });

  // Rapport de longueur par rapport à la boucle maîtresse
  element.querySelectorAll(".piste__longueur .btn--choix").forEach((bouton) => {
    bouton.addEventListener("click", (evt) => {
      evt.stopPropagation();
      selectionnerPiste(numero);
      element
        .querySelectorAll(".piste__longueur .btn--choix")
        .forEach((b) => b.setAttribute("aria-checked", "false"));
      bouton.setAttribute("aria-checked", "true");
      boucles[numero - 1]?.reglerRapport(Number(bouton.dataset.rapport));
    });
  });
});

document.getElementById("btn-stop-general").addEventListener("click", () => {
  boucles.forEach((boucle) => boucle.arreter());
  // Le métronome a pu s'allumer tout seul pour un décompte : « tout
  // arrêter » l'arrête aussi, et l'interrupteur suit.
  if (metronome?.actif) {
    metronome.arreter();
    chkMetronome.checked = false;
  }
});

/* ═══════════════════════════════════════════════════════════════
   Accordeur
   ═══════════════════════════════════════════════════════════════ */

const btnAccordeur = document.getElementById("btn-accordeur");
const panneauAccordeur = document.getElementById("accordeur");
const accNom = document.getElementById("acc-nom");
const accLettre = document.getElementById("acc-lettre");
const accHz = document.getElementById("acc-hz");
const accAiguille = document.getElementById("acc-aiguille");
const accMessage = document.getElementById("acc-message");

const PERIODE_ANALYSE = 70; // ms entre deux analyses (l'œil n'en demande pas plus)
const OUBLI = 900; // ms sans note avant de remettre l'affichage à zéro
const LISSAGE = 5; // mesures gardées pour la médiane
let derniereAnalyse = 0;
let derniereNote = 0;
let mesuresRecentes = []; // fréquences récentes, pour un affichage stable

/** Médiane : écarte les mesures aberrantes (octave ratée, attaque bruitée). */
function mediane(valeurs) {
  const triees = [...valeurs].sort((x, y) => x - y);
  const milieu = Math.floor(triees.length / 2);
  return triees.length % 2 ? triees[milieu] : (triees[milieu - 1] + triees[milieu]) / 2;
}

function accordeurOuvert() {
  return !panneauAccordeur.hidden;
}

btnAccordeur.addEventListener("click", () => {
  const ouvrir = panneauAccordeur.hidden;
  panneauAccordeur.hidden = !ouvrir;
  btnAccordeur.setAttribute("aria-expanded", String(ouvrir));
  btnAccordeur.textContent = ouvrir ? "Fermer" : "Ouvrir";
  if (ouvrir && !moteur.actif) {
    accMessage.textContent = "Active d'abord l'entrée audio ci-dessus.";
  } else if (!ouvrir) {
    reinitialiserAccordeur();
  }
});

function reinitialiserAccordeur() {
  panneauAccordeur.dataset.etat = "";
  accNom.textContent = "—";
  accLettre.textContent = "";
  accHz.textContent = "—";
  accAiguille.style.left = "50%";
  accMessage.textContent = "Joue une corde à vide.";
  mesuresRecentes = [];
}

function analyserHauteur(horodatage) {
  if (horodatage - derniereAnalyse < PERIODE_ANALYSE) return;
  derniereAnalyse = horodatage;

  const echantillons = moteur.echantillonsEntree();
  if (!echantillons) return;

  const mesure = detecterFrequence(echantillons, moteur.contexte.sampleRate);
  if (!mesure) {
    if (horodatage - derniereNote > OUBLI) reinitialiserAccordeur();
    return;
  }
  derniereNote = horodatage;

  // Nouvelle note : dès que deux mesures d'affilée s'accordent à plus d'un
  // demi-ton de l'affichage, on repart d'elles pour suivre sans traîner.
  // Une mesure isolée (octave ratée) reste, elle, noyée dans la médiane.
  const centsEntre = (f1, f2) => Math.abs(1200 * Math.log2(f1 / f2));
  const precedente = mesuresRecentes[mesuresRecentes.length - 1];
  if (
    precedente &&
    centsEntre(mesure.frequence, mediane(mesuresRecentes)) > 100 &&
    centsEntre(mesure.frequence, precedente) < 100
  ) {
    mesuresRecentes = [precedente];
  }
  mesuresRecentes.push(mesure.frequence);
  if (mesuresRecentes.length > LISSAGE) mesuresRecentes.shift();
  const frequence = mediane(mesuresRecentes);

  // Chromatique : on vise toujours le demi-ton le plus proche. Ça marche
  // pour n'importe quel accordage sans rien choisir.
  const note = frequenceVersNote(frequence);
  const ecart = Math.abs(note.cents);
  panneauAccordeur.dataset.etat =
    ecart <= 5 ? "juste" : ecart <= 20 ? "proche" : "loin";

  accNom.textContent = note.nom;
  accLettre.textContent = `${note.lettre}${note.octave}`;
  accHz.textContent = frequence.toFixed(1);
  // ±50 cents occupent toute la largeur de la jauge
  accAiguille.style.left = `${50 + Math.max(-50, Math.min(50, note.cents))}%`;
  accMessage.textContent =
    ecart <= 5
      ? `${note.nom} (${note.lettre}) : c'est juste. 🎯`
      : note.cents > 0
        ? `${ecart} cents trop haut — détends un peu.`
        : `${ecart} cents trop bas — tends un peu.`;
}

/* ── Boucle d'animation : anneaux, vumètre, position ─────────── */

function rafraichirAffichage(horodatage) {
  const { crete } = moteur.mesurerNiveau();
  niveauVumetre.style.width = `${Math.min(100, crete * 130)}%`;

  if (accordeurOuvert() && moteur.actif) analyserHauteur(horodatage);

  boucles.forEach((boucle) => {
    const anneau = elementPiste(boucle.numero).querySelector(
      ".piste__anneau-progression"
    );
    anneau.style.strokeDashoffset = CIRCONFERENCE * (1 - boucle.progression());
  });

  if (transport?.demarre) {
    const position = transport.positionCourante();
    const temps = Math.floor(position / (60 / transport.tempo));
    const mesure = Math.floor(temps / transport.signature) + 1;
    affichagePosition.textContent = `${mesure}.${(temps % transport.signature) + 1}`;
  } else {
    affichagePosition.textContent = "—.—";
  }

  requestAnimationFrame(rafraichirAffichage);
}
requestAnimationFrame(rafraichirAffichage);

/* ═══════════════════════════════════════════════════════════════
   Entrée audio
   ═══════════════════════════════════════════════════════════════ */

async function remplirPeripheriques() {
  const peripheriques = await moteur.listerPeripheriquesEntree();
  const idActuel = moteur.idPeripheriqueActuel;
  selectPeriph.innerHTML = "";
  peripheriques.forEach((periph, index) => {
    const option = document.createElement("option");
    option.value = periph.deviceId;
    option.textContent = periph.label || `Entrée audio ${index + 1}`;
    option.selected = periph.deviceId === idActuel;
    selectPeriph.appendChild(option);
  });
}

async function creerPistes() {
  transport = new Transport(moteur.contexte);
  synchroniserTransport();

  batterie = new BoiteARythmes(moteur.contexte, moteur.busSortie);
  await batterie.precharger();
  metronome = new Metronome(moteur.contexte, transport, moteur.busSortie);

  // Réglages mémorisés d'une session à l'autre
  moteur.busSortie.gain.value = Number(rangeVolumeGeneral.value) / 100;
  metronome.reglerVolume(Number(rangeVolumeMetronome.value) / 100);
  if (chkMetronome.checked) metronome.demarrer();

  boucles = [1, 2, 3, 4].map((numero) => {
    const boucle = new PisteBoucle(numero, moteur, transport, batterie);
    boucle.surChangementEtat = (source) => {
      refletEtat(source);
      // En mode libre, la boucle maîtresse donne le tempo (indicatif).
      if (source.etat === "lecture" && transport.mode === "libre" && transport.demarre) {
        const estimation = transport.estimerTempo(transport.dureeMaitresse);
        transport.tempo = estimation;
        appliquerTempo(estimation, false);
      }
    };
    boucle.surMessage = (texte) => afficherMessageEntree(texte, "erreur");
    boucle.soloActifQuelquePart = () => boucles.some((autre) => autre.solo);
    const curseur = elementPiste(numero).querySelector(".piste__volume");
    boucle.reglerVolume(Number(curseur.value) / 100);
    refletEtat(boucle); // undo grisé, rapports actifs tant que la piste est vide
    return boucle;
  });
}

btnActiverAudio.addEventListener("click", async () => {
  btnActiverAudio.disabled = true;
  afficherMessageEntree("Ouverture de l'entrée audio…");
  try {
    await moteur.demarrerEntree();
    await moteur.preparerEnregistreur();
  } catch (erreur) {
    afficherMessageEntree(messagePourErreur(erreur), "erreur");
    btnActiverAudio.disabled = false;
    return;
  }
  await creerPistes();
  await remplirPeripheriques();
  // Le profil est réappliqué maintenant : le contexte audio existe enfin,
  // les volumes et le tempo peuvent réellement partir sur les bonnes valeurs.
  appliquerReglages(profils.reglagesActifs);
  await restaurerPeripherique();
  afficherEstimationNavigateur();
  if (accordeurOuvert()) reinitialiserAccordeur();
  btnActiverAudio.hidden = true;
  selectPeriph.disabled = false;
  chkMonitoring.disabled = false;
  afficherMessageEntree(
    "Prêt à boucler. Clique sur le gros bouton d'une piste pour lancer l'enregistrement. 🎶",
    "succes"
  );
});

selectPeriph.addEventListener("change", async () => {
  afficherMessageEntree("Changement de périphérique…");
  try {
    await moteur.demarrerEntree(selectPeriph.value);
    afficherMessageEntree("C'est branché.", "succes");
    sauvegarderProfilActif();
  } catch (erreur) {
    afficherMessageEntree(messagePourErreur(erreur), "erreur");
  }
});

/**
 * Rebranche le périphérique mémorisé dans le profil. On le retrouve par
 * son libellé et non par son identifiant : celui-ci change au fil des
 * réinitialisations de permissions, le nom de l'interface non.
 */
async function restaurerPeripherique() {
  const voulu = profils.reglagesActifs.peripherique;
  if (!voulu) return;
  const option = Array.from(selectPeriph.options).find((o) => o.textContent === voulu);
  if (!option || option.selected) return;
  selectPeriph.value = option.value;
  try {
    await moteur.demarrerEntree(option.value);
    afficherMessageEntree(`Entrée rebranchée sur « ${voulu} ». 🎸`, "succes");
  } catch {
    afficherMessageEntree(
      `« ${voulu} » est indisponible : choisis une autre entrée dans la liste.`,
      "erreur"
    );
  }
}

navigator.mediaDevices?.addEventListener("devicechange", () => {
  if (moteur.actif) remplirPeripheriques();
});

chkMonitoring.addEventListener("change", () => {
  moteur.reglerMonitoring(chkMonitoring.checked);
  afficherMessageEntree(
    chkMonitoring.checked
      ? "Monitoring actif — au casque de préférence, sinon gare au larsen !"
      : ""
  );
});

/* ═══════════════════════════════════════════════════════════════
   Réglages musicaux (transport)
   ═══════════════════════════════════════════════════════════════ */

function synchroniserTransport() {
  if (!transport) return;
  transport.tempo = Number(rangeTempo.value);
  transport.signature = Number(
    document.querySelector('.metronome__signature [aria-checked="true"]')
      .textContent.split("/")[0]
  );
  transport.mode = document.body.dataset.mode;
  transport.longueurMesures = Number(
    document.querySelector('[data-mesures][aria-checked="true"]').dataset.mesures
  );
}

function appliquerTempo(bpm, propager = true) {
  rangeTempo.value = bpm;
  sortieTempo.textContent = bpm;
  affichageTempo.innerHTML = `${bpm} <small>BPM</small>`;
  // Cale les animations « battement » sur le tempo
  document.documentElement.style.setProperty("--duree-battement", `${60 / bpm}s`);
  if (propager) {
    synchroniserTransport();
    metronome?.reinitialiser();
  }
}

/* ── Départ d'enregistrement ─────────────────────────────────── */

const AIDES_DEPART = {
  immediat: "Départ dès le clic.",
  decompte:
    "Une mesure de métronome à vide donne le tempo, puis l'enregistrement part sur le premier temps.",
  note: "Clique, puis joue : l'enregistrement démarre sur ta première note, attaque comprise.",
};

document.querySelectorAll("[data-depart]").forEach((bouton) => {
  bouton.addEventListener("click", () => {
    document
      .querySelectorAll("[data-depart]")
      .forEach((b) => b.setAttribute("aria-checked", "false"));
    bouton.setAttribute("aria-checked", "true");
    departAide.textContent = AIDES_DEPART[bouton.dataset.depart];
    sauvegarderProfilActif();
  });
});

rangeSeuil.addEventListener("input", () => {
  valeurSeuil.textContent = rangeSeuil.value;
  sauvegarderProfilActif();
});

chkMetronome.addEventListener("change", () => {
  if (!metronome) return;
  if (chkMetronome.checked) metronome.demarrer();
  else metronome.arreter();
});

rangeTempo.addEventListener("input", () => {
  appliquerTempo(Number(rangeTempo.value));
  sauvegarderProfilActif();
});

document
  .querySelectorAll(".metronome__signature .btn--choix")
  .forEach((bouton) => {
    bouton.addEventListener("click", () => {
      document
        .querySelectorAll(".metronome__signature .btn--choix")
        .forEach((b) => b.setAttribute("aria-checked", "false"));
      bouton.setAttribute("aria-checked", "true");
      affichageMesure.textContent = bouton.textContent;
      synchroniserTransport();
      metronome?.reinitialiser();
      sauvegarderProfilActif();
    });
  });

document.querySelectorAll("[data-mode-choix]").forEach((bouton) => {
  bouton.addEventListener("click", () => {
    document
      .querySelectorAll("[data-mode-choix]")
      .forEach((b) => b.setAttribute("aria-checked", "false"));
    bouton.setAttribute("aria-checked", "true");
    document.body.dataset.mode = bouton.dataset.modeChoix;
    synchroniserTransport();
    sauvegarderProfilActif();
  });
});

document.querySelectorAll("[data-mesures]").forEach((bouton) => {
  bouton.addEventListener("click", () => {
    document
      .querySelectorAll("[data-mesures]")
      .forEach((b) => b.setAttribute("aria-checked", "false"));
    bouton.setAttribute("aria-checked", "true");
    affichageLongueur.innerHTML = `${bouton.dataset.mesures} <small>mes.</small>`;
    synchroniserTransport();
    sauvegarderProfilActif();
  });
});

/* ═══════════════════════════════════════════════════════════════
   Export WAV
   ═══════════════════════════════════════════════════════════════ */

btnExport.addEventListener("click", async () => {
  const libelleInitial = btnExport.textContent;
  btnExport.disabled = true;
  btnExport.textContent = "Mixage en cours…";
  try {
    const mix = await rendreMix(boucles);
    if (!mix) {
      afficherMessageEntree("Rien à exporter : enregistre d'abord une boucle.", "erreur");
      return;
    }
    telecharger(encoderWav(mix), nomFichier(transport.tempo));
    afficherMessageEntree(
      `Mix exporté : ${mix.duration.toFixed(1)} s. Bon groove ! 🎧`,
      "succes"
    );
  } catch (erreur) {
    afficherMessageEntree(`L'export a échoué (${erreur.name}).`, "erreur");
  } finally {
    btnExport.textContent = libelleInitial;
    rafraichirExport();
  }
});

/* ═══════════════════════════════════════════════════════════════
   Réglages
   ═══════════════════════════════════════════════════════════════ */

rangeVolumeGeneral.addEventListener("input", () => {
  const valeur = Number(rangeVolumeGeneral.value) / 100;
  moteur.busSortie?.gain.setTargetAtTime(valeur, moteur.contexte.currentTime, 0.01);
  sauvegarderProfilActif();
});

rangeVolumeMetronome.addEventListener("input", () => {
  metronome?.reglerVolume(Number(rangeVolumeMetronome.value) / 100);
  sauvegarderProfilActif();
});

numLatence.addEventListener("change", () => {
  moteur.latenceMs = Number(numLatence.value) || 0;
  sauvegarderProfilActif();
});

/* ═══════════════════════════════════════════════════════════════
   Assistant de mesure de la latence
   ═══════════════════════════════════════════════════════════════ */

const btnMesurerLatence = document.getElementById("btn-mesurer-latence");
const btnAppliquerLatence = document.getElementById("btn-appliquer-latence");
const latenceEstimation = document.getElementById("latence-estimation");
const latenceConsigne = document.getElementById("latence-consigne");
const latenceResultat = document.getElementById("latence-resultat");
const latenceValeur = document.getElementById("latence-valeur");
const latenceDetail = document.getElementById("latence-detail");

const TEMPO_MESURE = 100; // BPM : assez lent pour être joué sans effort
const CLICS_DECOMPTE = 4;
const CLICS_MESURES = 8;

let latenceMesuree = null;

function afficherEstimationNavigateur() {
  if (!moteur.actif) return;
  const { entree, sortie, traitement, total } = estimerLatenceNavigateur(
    moteur.contexte,
    moteur.flux
  );
  latenceEstimation.textContent =
    `Estimation du navigateur : ${total.toFixed(0)} ms ` +
    `(entrée ${entree.toFixed(0)}, sortie ${sortie.toFixed(0)}, traitement ${traitement.toFixed(1)}). ` +
    `Indicative — la mesure en jouant fait foi.`;
}

async function mesurerLatence() {
  if (!moteur.actif) {
    latenceConsigne.hidden = false;
    latenceConsigne.textContent = "Active d'abord l'entrée audio.";
    return;
  }
  if (boucles.some((boucle) => boucle.enPrise)) {
    latenceConsigne.hidden = false;
    latenceConsigne.textContent = "Termine l'enregistrement en cours avant de mesurer.";
    return;
  }

  btnMesurerLatence.disabled = true;
  latenceResultat.hidden = true;
  latenceConsigne.hidden = false;

  const contexte = moteur.contexte;
  const frequence = contexte.sampleRate;
  const intervalle = 60 / TEMPO_MESURE;
  const depart = contexte.currentTime + 0.5;

  // Décompte puis clics à jouer. Le métronome habituel est laissé de côté :
  // l'assistant a besoin d'une grille à lui, indépendante du transport.
  const clicsMesures = [];
  for (let i = 0; i < CLICS_DECOMPTE + CLICS_MESURES; i += 1) {
    const temps = depart + i * intervalle;
    const aJouer = i >= CLICS_DECOMPTE;
    // Les clics à jouer sont les aigus : le décompte reste sourd, on
    // entend clairement le moment où il faut attaquer.
    jouerClic(contexte, moteur.busSortie, temps, aJouer);
    if (aJouer) clicsMesures.push(temps);
  }

  const blocs = [];
  const debutCapture = moteur.demarrerCapture((bloc) => blocs.push(bloc));

  latenceConsigne.textContent =
    "Au casque : 4 clics graves de décompte, puis joue une note franche " +
    "sur chacun des 8 clics aigus.";

  const fin = clicsMesures[clicsMesures.length - 1] + 0.6;
  await new Promise((resoudre) =>
    setTimeout(resoudre, Math.max(0, (fin - contexte.currentTime) * 1000))
  );
  moteur.arreterCapture();

  // Concaténation des blocs capturés
  const total = blocs.reduce((somme, bloc) => somme + bloc.length, 0);
  const signal = new Float32Array(total);
  let position = 0;
  for (const bloc of blocs) {
    signal.set(bloc, position);
    position += bloc.length;
  }

  const attaques = detecterAttaques(signal, frequence);
  const resultat = mesurerDecalage(attaques, clicsMesures, debutCapture, frequence);

  btnMesurerLatence.disabled = false;
  latenceConsigne.hidden = true;

  if (!resultat) {
    latenceConsigne.hidden = false;
    latenceConsigne.textContent =
      attaques.length === 0
        ? "Aucune note entendue. Vérifie le vumètre et joue plus franchement."
        : "Notes trop éparpillées pour conclure. Réessaie en jouant bien sur chaque clic.";
    return;
  }

  latenceMesuree = Math.round(resultat.latenceMs);
  latenceResultat.hidden = false;
  latenceValeur.textContent = `Latence mesurée : ${latenceMesuree} ms`;

  const fiable = resultat.dispersionMs <= 12 && resultat.retenues >= 6;
  latenceDetail.textContent =
    `${resultat.retenues} notes sur ${resultat.attendues} exploitées, ` +
    `dispersion ±${resultat.dispersionMs.toFixed(0)} ms. ` +
    (fiable
      ? "Mesure fiable."
      : "Mesure dispersée : refais un essai en te calant bien sur les clics.");
}

btnMesurerLatence.addEventListener("click", mesurerLatence);

btnAppliquerLatence.addEventListener("click", () => {
  if (latenceMesuree === null) return;
  numLatence.value = String(latenceMesuree);
  moteur.latenceMs = latenceMesuree;
  sauvegarderProfilActif();
  latenceResultat.hidden = true;
  latenceConsigne.hidden = false;
  latenceConsigne.textContent = `Compensation réglée sur ${latenceMesuree} ms. ✅`;
});

/* ═══════════════════════════════════════════════════════════════
   Pads (flash visuel — synthèse à l'étape 5)
   ═══════════════════════════════════════════════════════════════ */

/**
 * Jeu à deux mains, disposition française : la main gauche tient
 * A Z E R, la main droite J K L M — sa position de repos naturelle.
 * Chaque main couvre les deux pads de son côté dans les deux rangées,
 * exactement comme ils sont affichés à l'écran.
 */
const TOUCHES_PADS = {
  a: "kick",
  z: "snare",
  e: "clap",
  r: "tom",
  j: "hihat-ferme",
  k: "hihat-ouvert",
  l: "shaker",
  m: "cowbell",
};

/**
 * Sélection de piste par position physique de la touche : sur un clavier
 * français, la rangée du haut donne « & é " ' » et non « 1 2 3 4 ».
 */
const PISTE_PAR_TOUCHE = {
  Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4,
  Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4,
};

function flasherPad(pad) {
  pad.classList.add("pad--actif");
  setTimeout(() => pad.classList.remove("pad--actif"), 120);
}

/**
 * Frappe d'un pad : son immédiat, et journalisation si une piste
 * enregistre — les pads ne passent pas par la capture audio, ils sont
 * écrits dans la boucle à l'instant exact de la frappe.
 */
function frapperPad(nom) {
  const pad = document.querySelector(`.pad[data-son="${nom}"]`);
  if (pad) flasherPad(pad);
  if (!batterie) return;
  batterie.jouer(nom);
  boucles.find((boucle) => boucle.enPrise)?.journaliserPad(nom);
}

document.querySelectorAll(".pad").forEach((pad) => {
  pad.addEventListener("pointerdown", () => frapperPad(pad.dataset.son));
});

/* ── Clavier global ──────────────────────────────────────────── */

document.addEventListener("keydown", (evt) => {
  if (evt.repeat) return;
  const cible = evt.target;
  if (cible instanceof HTMLInputElement || cible instanceof HTMLSelectElement) {
    return; // ne pas voler les touches des champs de saisie
  }
  if (evt.ctrlKey || evt.altKey || evt.metaKey) return; // raccourcis du navigateur

  const piste = PISTE_PAR_TOUCHE[evt.code];
  if (piste) {
    selectionnerPiste(piste);
    return;
  }

  const touche = evt.key.toLowerCase();

  if (touche === " ") {
    evt.preventDefault();
    if (!exigerAudio()) return;
    declencherPiste(pisteSelectionnee);
    return;
  }

  if (evt.key === "Escape") {
    if (!exigerAudio()) return;
    boucles[pisteSelectionnee - 1].arreter();
    return;
  }

  if (touche === "s") {
    if (!exigerAudio()) return;
    basculerSolo(pisteSelectionnee);
    return;
  }

  // « Couper » : M est passé aux percussions, bien plus sollicitées.
  if (touche === "c") {
    if (!exigerAudio()) return;
    basculerMuet(pisteSelectionnee);
    return;
  }

  const son = TOUCHES_PADS[touche];
  if (son) frapperPad(son);
});

/* ═══════════════════════════════════════════════════════════════
   Panneau paramètres et thèmes
   ═══════════════════════════════════════════════════════════════ */

const panneauParametres = document.getElementById("panneau-parametres");
const voile = document.getElementById("voile");

function ouvrirParametres(ouvrir) {
  panneauParametres.hidden = !ouvrir;
  voile.hidden = !ouvrir;
}

document
  .getElementById("btn-parametres")
  .addEventListener("click", () => ouvrirParametres(true));
document
  .getElementById("btn-fermer-parametres")
  .addEventListener("click", () => ouvrirParametres(false));
voile.addEventListener("click", () => ouvrirParametres(false));

const selectTheme = document.getElementById("select-theme");

selectTheme.addEventListener("change", () => {
  document.body.dataset.theme = selectTheme.value;
  sauvegarderProfilActif();
});

/* ═══════════════════════════════════════════════════════════════
   Profils de réglages

   Les réglages du panneau sont enregistrés en continu dans le profil
   actif — pas de bouton « Enregistrer » à oublier. Les profils nommés
   servent à basculer entre plusieurs contextes, et l'export dans un
   fichier à emporter ses réglages ailleurs.
   ═══════════════════════════════════════════════════════════════ */

const selectProfil = document.getElementById("select-profil");
const profilMessage = document.getElementById("profil-message");
const fichierProfil = document.getElementById("fichier-profil");
const AIDE_PROFILS = profilMessage.textContent;

let profilsPrets = false; // évite d'écraser un profil pendant son application

function choisirDansGroupe(selecteur, estChoisi) {
  document
    .querySelectorAll(selecteur)
    .forEach((bouton) => bouton.setAttribute("aria-checked", String(estChoisi(bouton))));
}

/** Photographie l'état courant du panneau de réglages. */
function lireReglages() {
  return {
    theme: selectTheme.value,
    latenceMs: Number(numLatence.value) || 0,
    volumeGeneral: Number(rangeVolumeGeneral.value),
    volumeMetronome: Number(rangeVolumeMetronome.value),
    seuil: Number(rangeSeuil.value),
    depart: document.querySelector('[data-depart][aria-checked="true"]').dataset.depart,
    mode: document.body.dataset.mode,
    tempo: Number(rangeTempo.value),
    signature: Number(
      document
        .querySelector('.metronome__signature [aria-checked="true"]')
        .textContent.split("/")[0]
    ),
    mesures: Number(
      document.querySelector('[data-mesures][aria-checked="true"]').dataset.mesures
    ),
    peripherique: selectPeriph.disabled
      ? profils.reglagesActifs.peripherique
      : selectPeriph.selectedOptions[0]?.textContent ?? null,
  };
}

function appliquerReglages(reglages) {
  profilsPrets = false;

  selectTheme.value = reglages.theme;
  document.body.dataset.theme = reglages.theme;

  numLatence.value = String(reglages.latenceMs);
  moteur.latenceMs = reglages.latenceMs;

  rangeVolumeGeneral.value = String(reglages.volumeGeneral);
  if (moteur.busSortie) moteur.busSortie.gain.value = reglages.volumeGeneral / 100;
  rangeVolumeMetronome.value = String(reglages.volumeMetronome);
  metronome?.reglerVolume(reglages.volumeMetronome / 100);

  rangeSeuil.value = String(reglages.seuil);
  valeurSeuil.textContent = String(reglages.seuil);

  const depart = AIDES_DEPART[reglages.depart] ? reglages.depart : "immediat";
  choisirDansGroupe("[data-depart]", (b) => b.dataset.depart === depart);
  departAide.textContent = AIDES_DEPART[depart];

  const mode = reglages.mode === "libre" ? "libre" : "quantifie";
  choisirDansGroupe("[data-mode-choix]", (b) => b.dataset.modeChoix === mode);
  document.body.dataset.mode = mode;

  choisirDansGroupe(".metronome__signature .btn--choix", (b) =>
    b.textContent.startsWith(String(reglages.signature))
  );
  affichageMesure.textContent = `${reglages.signature}/4`;

  choisirDansGroupe("[data-mesures]", (b) => Number(b.dataset.mesures) === reglages.mesures);
  affichageLongueur.innerHTML = `${reglages.mesures} <small>mes.</small>`;

  appliquerTempo(reglages.tempo); // propage au transport et au métronome
  profilsPrets = true;
}

function sauvegarderProfilActif() {
  if (!profilsPrets) return;
  profils.enregistrer(profils.actif, lireReglages());
}

function remplirSelectProfils() {
  selectProfil.innerHTML = "";
  for (const nom of profils.noms) {
    const option = document.createElement("option");
    option.value = nom;
    option.textContent = nom;
    option.selected = nom === profils.actif;
    selectProfil.appendChild(option);
  }
  document.getElementById("btn-profil-supprimer").disabled = profils.noms.length <= 1;
}

function informerProfil(texte) {
  profilMessage.textContent = texte;
  setTimeout(() => {
    profilMessage.textContent = AIDE_PROFILS;
  }, 6000);
}

selectProfil.addEventListener("change", () => {
  if (!profils.activer(selectProfil.value)) return;
  appliquerReglages(profils.reglagesActifs);
  informerProfil(`Profil « ${profils.actif} » chargé.`);
});

document.getElementById("btn-profil-nouveau").addEventListener("click", () => {
  const nom = prompt("Nom du nouveau profil ?", "");
  if (nom === null) return;
  if (!nom.trim()) {
    informerProfil("Il faut un nom pour créer un profil.");
    return;
  }
  // Le nouveau profil part des réglages actuels : on duplique plutôt que de repartir de zéro.
  profils.enregistrer(nom, lireReglages());
  remplirSelectProfils();
  informerProfil(`Profil « ${profils.actif} » créé à partir des réglages actuels.`);
});

document.getElementById("btn-profil-supprimer").addEventListener("click", () => {
  const nom = profils.actif;
  if (!confirm(`Supprimer le profil « ${nom} » ?`)) return;
  if (!profils.supprimer(nom)) {
    informerProfil("Impossible : il faut garder au moins un profil.");
    return;
  }
  remplirSelectProfils();
  appliquerReglages(profils.reglagesActifs);
  informerProfil(`Profil « ${nom} » supprimé. « ${profils.actif} » est actif.`);
});

document.getElementById("btn-profil-exporter").addEventListener("click", () => {
  const blob = new Blob([profils.exporter()], { type: "application/json" });
  telecharger(blob, nomSauvegarde());
  informerProfil("Sauvegarde téléchargée.");
});

document.getElementById("btn-profil-importer").addEventListener("click", () => {
  fichierProfil.value = ""; // pour pouvoir réimporter le même fichier
  fichierProfil.click();
});

fichierProfil.addEventListener("change", async () => {
  const fichier = fichierProfil.files?.[0];
  if (!fichier) return;
  const resultat = profils.importer(await fichier.text());
  if (!resultat) {
    informerProfil("Ce fichier ne contient pas de profils Loopywoo.");
    return;
  }
  remplirSelectProfils();
  appliquerReglages(profils.reglagesActifs);
  informerProfil(
    `${resultat.importes.length} profil(s) restauré(s) : ${resultat.importes.join(", ")}.`
  );
});

/* Application des réglages au démarrage — en dernier, quand tous les
   éléments et fonctions ci-dessus existent. */
remplirSelectProfils();
appliquerReglages(profils.reglagesActifs);
