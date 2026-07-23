/* ═══════════════════════════════════════════════════════════════
   Loopywoo — étape 1 : interactions visuelles de démonstration.
   Aucune logique audio : uniquement du feedback visuel pour
   valider le design des états. Le moteur audio arrive à l'étape 2.
   ═══════════════════════════════════════════════════════════════ */

"use strict";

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

/* ── Vumètre de démonstration ────────────────────────────────── */

const niveauVumetre = document.getElementById("vumetre-niveau");
setInterval(() => {
  const niveau = 20 + Math.random() * 55;
  niveauVumetre.style.width = `${niveau}%`;
}, 120);

/* ── Métronome (affichage seulement) ─────────────────────────── */

const rangeTempo = document.getElementById("range-tempo");
const sortieTempo = document.getElementById("sortie-tempo");
const affichageTempo = document.getElementById("affichage-tempo");
const affichageMesure = document.getElementById("affichage-mesure");

rangeTempo.addEventListener("input", () => {
  sortieTempo.textContent = rangeTempo.value;
  affichageTempo.innerHTML = `${rangeTempo.value} <small>BPM</small>`;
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
