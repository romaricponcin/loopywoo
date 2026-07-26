/* ═══════════════════════════════════════════════════════════════
   Loopywoo — orchestration UI.
   Étape 2 : entrée audio réelle (périphériques, monitoring, vumètre).
   Les pistes restent en démonstration visuelle jusqu'à l'étape 3.
   ═══════════════════════════════════════════════════════════════ */

import { MoteurAudio } from "./audio-engine.js";

/* ── Libellés d'état ─────────────────────────────────────────── */

const LIBELLES_ETAT = {
  vide: "Vide",
  rec: "Enregistrement",
  overdub: "Overdub",
  lecture: "Lecture",
  stop: "Stop",
};

/* Cycle de démonstration au clic sur le gros bouton */
const CYCLE_DEMO = {
  vide: "rec",
  rec: "lecture",
  lecture: "overdub",
  overdub: "lecture",
  stop: "lecture",
};

const CIRCONFERENCE = 282.74; // 2π × r(45), voir style.css

const pistes = Array.from(document.querySelectorAll(".piste"));
let pisteSelectionnee = 1;

function definirEtat(piste, etat) {
  piste.dataset.etat = etat;
  piste.querySelector(".piste__etat-libelle").textContent = LIBELLES_ETAT[etat];
  if (etat === "vide") {
    piste.querySelector(".piste__anneau-progression").style.strokeDashoffset = CIRCONFERENCE;
  }
}

function selectionnerPiste(numero) {
  pisteSelectionnee = numero;
  pistes.forEach((piste) => {
    piste.classList.toggle(
      "piste--selectionnee",
      Number(piste.dataset.piste) === numero
    );
  });
}

pistes.forEach((piste) => {
  const numero = Number(piste.dataset.piste);

  piste.addEventListener("click", () => selectionnerPiste(numero));

  piste.querySelector(".piste__bouton").addEventListener("click", () => {
    definirEtat(piste, CYCLE_DEMO[piste.dataset.etat]);
  });

  piste.querySelector(".piste__stop").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    if (piste.dataset.etat !== "vide") definirEtat(piste, "stop");
  });

  piste.querySelector(".piste__effacer").addEventListener("click", (evt) => {
    evt.stopPropagation();
    selectionnerPiste(numero);
    definirEtat(piste, "vide");
  });

  piste.querySelector(".piste__mute").addEventListener("click", (evt) => {
    evt.stopPropagation();
    const bouton = evt.currentTarget;
    bouton.setAttribute(
      "aria-pressed",
      bouton.getAttribute("aria-pressed") === "true" ? "false" : "true"
    );
  });

  // Sélecteur de longueur ×½ / ×1 / ×2 (exclusif)
  piste.querySelectorAll(".piste__longueur .btn--choix").forEach((bouton) => {
    bouton.addEventListener("click", () => {
      piste
        .querySelectorAll(".piste__longueur .btn--choix")
        .forEach((b) => b.setAttribute("aria-checked", "false"));
      bouton.setAttribute("aria-checked", "true");
    });
  });
});

/* ── Stop général ────────────────────────────────────────────── */

document.getElementById("btn-stop-general").addEventListener("click", () => {
  pistes.forEach((piste) => {
    if (piste.dataset.etat !== "vide") definirEtat(piste, "stop");
  });
});

/* ── Animation de démonstration de l'anneau de progression ───── */

let progressionDemo = 0;

function animerAnneaux(horodatage) {
  progressionDemo = (horodatage % 4000) / 4000; // boucle fictive de 4 s
  pistes.forEach((piste) => {
    const etat = piste.dataset.etat;
    if (etat === "rec" || etat === "overdub" || etat === "lecture") {
      piste.querySelector(".piste__anneau-progression").style.strokeDashoffset =
        CIRCONFERENCE * (1 - progressionDemo);
    }
  });
  requestAnimationFrame(animerAnneaux);
}
requestAnimationFrame(animerAnneaux);

/* ═══════════════════════════════════════════════════════════════
   Entrée audio réelle (étape 2)
   ═══════════════════════════════════════════════════════════════ */

const moteur = new MoteurAudio();

const btnActiverAudio = document.getElementById("btn-activer-audio");
const selectPeriph = document.getElementById("select-periph");
const chkMonitoring = document.getElementById("chk-monitoring");
const messageEntree = document.getElementById("entree-message");
const niveauVumetre = document.getElementById("vumetre-niveau");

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

btnActiverAudio.addEventListener("click", async () => {
  btnActiverAudio.disabled = true;
  afficherMessageEntree("Ouverture de l'entrée audio…");
  try {
    await moteur.demarrerEntree();
  } catch (erreur) {
    afficherMessageEntree(messagePourErreur(erreur), "erreur");
    btnActiverAudio.disabled = false;
    return;
  }
  await remplirPeripheriques();
  btnActiverAudio.hidden = true;
  selectPeriph.disabled = false;
  chkMonitoring.disabled = false;
  afficherMessageEntree(
    "Entrée active. Joue une note : le vumètre doit bouger. 🎶",
    "succes"
  );
});

selectPeriph.addEventListener("change", async () => {
  afficherMessageEntree("Changement de périphérique…");
  try {
    await moteur.demarrerEntree(selectPeriph.value);
    afficherMessageEntree("C'est branché.", "succes");
  } catch (erreur) {
    afficherMessageEntree(messagePourErreur(erreur), "erreur");
  }
});

/* Liste tenue à jour quand on branche/débranche du matériel */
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

/* ── Vumètre réel ────────────────────────────────────────────── */

function animerVumetre() {
  const { crete } = moteur.mesurerNiveau();
  niveauVumetre.style.width = `${Math.min(100, crete * 130)}%`;
  requestAnimationFrame(animerVumetre);
}
requestAnimationFrame(animerVumetre);

/* ── Métronome (affichage seulement) ─────────────────────────── */

const rangeTempo = document.getElementById("range-tempo");
const sortieTempo = document.getElementById("sortie-tempo");
const affichageTempo = document.getElementById("affichage-tempo");
const affichageMesure = document.getElementById("affichage-mesure");
const affichageLongueur = document.getElementById("affichage-longueur");

function appliquerTempo(bpm) {
  sortieTempo.textContent = bpm;
  affichageTempo.innerHTML = `${bpm} <small>BPM</small>`;
  // Cale les animations « battement » sur le tempo
  document.documentElement.style.setProperty("--duree-battement", `${60 / bpm}s`);
}

rangeTempo.addEventListener("input", () => appliquerTempo(Number(rangeTempo.value)));
appliquerTempo(Number(rangeTempo.value));

document
  .querySelectorAll(".metronome__signature .btn--choix")
  .forEach((bouton) => {
    bouton.addEventListener("click", () => {
      document
        .querySelectorAll(".metronome__signature .btn--choix")
        .forEach((b) => b.setAttribute("aria-checked", "false"));
      bouton.setAttribute("aria-checked", "true");
      affichageMesure.textContent = bouton.textContent;
    });
  });

/* ── Mode libre / quantifié ──────────────────────────────────── */

document.querySelectorAll("[data-mode-choix]").forEach((bouton) => {
  bouton.addEventListener("click", () => {
    document
      .querySelectorAll("[data-mode-choix]")
      .forEach((b) => b.setAttribute("aria-checked", "false"));
    bouton.setAttribute("aria-checked", "true");
    document.body.dataset.mode = bouton.dataset.modeChoix;
  });
});

/* ── Longueur de boucle en mesures (mode quantifié) ──────────── */

document.querySelectorAll("[data-mesures]").forEach((bouton) => {
  bouton.addEventListener("click", () => {
    document
      .querySelectorAll("[data-mesures]")
      .forEach((b) => b.setAttribute("aria-checked", "false"));
    bouton.setAttribute("aria-checked", "true");
    affichageLongueur.innerHTML = `${bouton.dataset.mesures} <small>mes.</small>`;
  });
});

/* ── Pads : flash visuel au clic et au clavier ───────────────── */

const TOUCHES_PADS = {
  a: "kick",
  z: "snare",
  e: "hihat-ferme",
  r: "hihat-ouvert",
  q: "clap",
  s: "shaker",
  d: "tom",
  f: "cowbell",
};

function flasherPad(pad) {
  pad.classList.add("pad--actif");
  setTimeout(() => pad.classList.remove("pad--actif"), 120);
}

document.querySelectorAll(".pad").forEach((pad) => {
  pad.addEventListener("pointerdown", () => flasherPad(pad));
});

/* ── Clavier global ──────────────────────────────────────────── */

document.addEventListener("keydown", (evt) => {
  if (evt.repeat) return;
  const cible = evt.target;
  if (cible instanceof HTMLInputElement || cible instanceof HTMLSelectElement) {
    return; // ne pas voler les touches des champs de saisie
  }

  const touche = evt.key.toLowerCase();

  // 1–4 : sélection de piste
  if (["1", "2", "3", "4"].includes(touche)) {
    selectionnerPiste(Number(touche));
    return;
  }

  // Espace : cycle d'état sur la piste sélectionnée
  if (touche === " ") {
    evt.preventDefault();
    const piste = pistes.find(
      (p) => Number(p.dataset.piste) === pisteSelectionnee
    );
    definirEtat(piste, CYCLE_DEMO[piste.dataset.etat]);
    return;
  }

  // Pads
  const son = TOUCHES_PADS[touche];
  if (son) {
    const pad = document.querySelector(`.pad[data-son="${son}"]`);
    if (pad) flasherPad(pad);
  }
});

/* ── Panneau paramètres ──────────────────────────────────────── */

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

/* ── Thèmes (Funk/Soul par défaut, Rock) ─────────────────────── */

const selectTheme = document.getElementById("select-theme");
const CLE_THEME = "loopywoo-theme";

const themeMemorise = localStorage.getItem(CLE_THEME);
if (themeMemorise) {
  document.body.dataset.theme = themeMemorise;
  selectTheme.value = themeMemorise;
}

selectTheme.addEventListener("change", () => {
  document.body.dataset.theme = selectTheme.value;
  localStorage.setItem(CLE_THEME, selectTheme.value);
});
