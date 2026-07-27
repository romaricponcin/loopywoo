/* ═══════════════════════════════════════════════════════════════
   Loopywoo — accordeur (détection de hauteur)

   Méthode : autocorrélation normalisée. Elle est bien plus fiable
   qu'une FFT dans le grave — un mi grave de basse tombe à 41 Hz, où
   la résolution fréquentielle d'une FFT devient trop grossière, alors
   qu'un signal de basse est très périodique, cas idéal pour
   l'autocorrélation.

   Le signal est d'abord sous-échantillonné : inutile de travailler à
   48 kHz pour chercher des fondamentales sous 400 Hz, et la moyenne
   glissante atténue au passage les harmoniques aiguës.
   ═══════════════════════════════════════════════════════════════ */

const FACTEUR_REDUCTION = 4;
const FREQUENCE_MIN = 28; // un si grave de basse 5 cordes tombe à 30,9 Hz
const FREQUENCE_MAX = 420;
const CLARTE_MIN = 0.55; // en dessous, le son n'est pas franchement périodique
const RMS_MIN = 0.008; // en dessous, on considère qu'on n'joue pas

const NOMS_FR = ["Do", "Do♯", "Ré", "Ré♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
const NOMS_INT = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** Cordes d'une basse en accordage standard, du grave à l'aigu. */
export const CORDES_BASSE = [
  { midi: 28, nom: "Mi", lettre: "E", octave: 1 },
  { midi: 33, nom: "La", lettre: "A", octave: 1 },
  { midi: 38, nom: "Ré", lettre: "D", octave: 2 },
  { midi: 43, nom: "Sol", lettre: "G", octave: 2 },
];

/** Moyenne glissante puis décimation : filtre anti-repliement du pauvre. */
function reduire(donnees, facteur) {
  const taille = Math.floor(donnees.length / facteur);
  const reduit = new Float32Array(taille);
  for (let i = 0; i < taille; i += 1) {
    let somme = 0;
    for (let j = 0; j < facteur; j += 1) somme += donnees[i * facteur + j];
    reduit[i] = somme / facteur;
  }
  return reduit;
}

/**
 * Cherche la fréquence fondamentale d'un bloc d'échantillons.
 * @param {Float32Array} donnees signal temporel
 * @param {number} frequenceEchantillonnage
 * @returns {{frequence: number, clarte: number}|null} null si trop faible
 *   ou trop peu périodique pour qu'une hauteur ait un sens
 */
export function detecterFrequence(donnees, frequenceEchantillonnage) {
  let energie = 0;
  for (let i = 0; i < donnees.length; i += 1) energie += donnees[i] * donnees[i];
  if (Math.sqrt(energie / donnees.length) < RMS_MIN) return null;

  const signal = reduire(donnees, FACTEUR_REDUCTION);
  const frequenceReduite = frequenceEchantillonnage / FACTEUR_REDUCTION;
  const taille = signal.length;

  const decalageMin = Math.max(2, Math.floor(frequenceReduite / FREQUENCE_MAX));
  const decalageMax = Math.min(
    taille - 2,
    Math.ceil(frequenceReduite / FREQUENCE_MIN)
  );
  if (decalageMax <= decalageMin) return null;

  // Autocorrélation normalisée : le résultat vaut 1 pour une période exacte,
  // quelle que soit l'amplitude du signal.
  const correlation = new Float32Array(decalageMax + 1);
  for (let decalage = decalageMin; decalage <= decalageMax; decalage += 1) {
    let produit = 0;
    let energieA = 0;
    let energieB = 0;
    const n = taille - decalage;
    for (let i = 0; i < n; i += 1) {
      const a = signal[i];
      const b = signal[i + decalage];
      produit += a * b;
      energieA += a * a;
      energieB += b * b;
    }
    const norme = Math.sqrt(energieA * energieB);
    correlation[decalage] = norme > 0 ? produit / norme : 0;
  }

  let maximum = 0;
  for (let d = decalageMin; d <= decalageMax; d += 1) {
    if (correlation[d] > maximum) maximum = correlation[d];
  }
  if (maximum < CLARTE_MIN) return null;

  // On retient le PREMIER sommet proche du maximum, pas le plus haut : le
  // pic à la période double est souvent le plus fort, et l'accordeur
  // afficherait alors une octave trop bas.
  const seuil = 0.9 * maximum;
  let meilleur = -1;
  for (let d = decalageMin + 1; d < decalageMax; d += 1) {
    if (
      correlation[d] >= seuil &&
      correlation[d] >= correlation[d - 1] &&
      correlation[d] >= correlation[d + 1]
    ) {
      meilleur = d;
      break;
    }
  }
  if (meilleur < 0) return null;

  // Interpolation parabolique : le vrai sommet tombe entre deux échantillons.
  const avant = correlation[meilleur - 1];
  const pic = correlation[meilleur];
  const apres = correlation[meilleur + 1];
  const denominateur = 2 * (2 * pic - avant - apres);
  const ajustement = denominateur !== 0 ? (apres - avant) / denominateur : 0;
  const periode = meilleur + ajustement;

  return { frequence: frequenceReduite / periode, clarte: maximum };
}

/**
 * Traduit une fréquence en note, avec l'écart en cents.
 * @param {number} frequence
 * @param {number} [diapason] La3 de référence, 440 Hz par défaut
 */
export function frequenceVersNote(frequence, diapason = 440) {
  const exact = 69 + 12 * Math.log2(frequence / diapason);
  const midi = Math.round(exact);
  const cents = Math.round((exact - midi) * 100);
  const classe = ((midi % 12) + 12) % 12;
  return {
    midi,
    cents,
    nom: NOMS_FR[classe],
    lettre: NOMS_INT[classe],
    octave: Math.floor(midi / 12) - 1,
  };
}

/** Corde de basse la plus proche de la note détectée. */
export function cordeLaPlusProche(midi) {
  return CORDES_BASSE.reduce((meilleure, corde) =>
    Math.abs(corde.midi - midi) < Math.abs(meilleure.midi - midi) ? corde : meilleure
  );
}
