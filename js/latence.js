/* ═══════════════════════════════════════════════════════════════
   Loopywoo — mesure de la latence

   Deux approches complémentaires :

   1. L'estimation du navigateur, instantanée mais indicative : les
      valeurs annoncées par l'API ne tiennent pas compte de tout le
      trajet réel du signal.

   2. La mesure en jouant, qui fait autorité : on demande de jouer sur
      des clics, on repère les attaques dans le signal capté, et on
      compare avec la grille. L'écart médian est exactement la valeur
      de compensation à appliquer — il englobe la sortie, l'entrée, et
      la façon dont l'instrumentiste se cale sur ce qu'il entend.
   ═══════════════════════════════════════════════════════════════ */

/**
 * Estimation à partir des valeurs annoncées par le navigateur.
 * Indicative : à confronter à une mesure réelle.
 * @returns {{entree: number, sortie: number, traitement: number, total: number}}
 *   en millisecondes
 */
export function estimerLatenceNavigateur(contexte, flux) {
  const traitement = (contexte.baseLatency || 0) * 1000;
  const sortie = (contexte.outputLatency || 0) * 1000;
  const piste = flux?.getAudioTracks?.()[0];
  const reglages = piste?.getSettings?.() ?? {};
  const entree = (reglages.latency || 0) * 1000;
  return { entree, sortie, traitement, total: entree + sortie + traitement };
}

/**
 * Repère le début de chaque note dans un signal.
 * Le seuil est relatif à la crête du passage : peu importe que tu joues
 * fort ou doux, ce sont les attaques qui ressortent.
 * @param {Float32Array} signal
 * @param {number} frequence
 * @param {object} [options]
 * @param {number} [options.seuilRelatif] part de la crête déclenchant une attaque
 * @param {number} [options.refractaire] silence imposé après une attaque, en secondes
 * @returns {number[]} indices d'échantillon
 */
export function detecterAttaques(
  signal,
  frequence,
  { seuilRelatif = 0.2, refractaire = 0.12, creteMin = 0.02 } = {}
) {
  let crete = 0;
  for (let i = 0; i < signal.length; i += 1) {
    const valeur = Math.abs(signal[i]);
    if (valeur > crete) crete = valeur;
  }
  if (crete < creteMin) return [];

  const seuil = crete * seuilRelatif;
  const silence = Math.round(refractaire * frequence);
  const attaques = [];
  let derniere = -Infinity;

  for (let i = 0; i < signal.length; i += 1) {
    if (Math.abs(signal[i]) >= seuil && i - derniere > silence) {
      attaques.push(i);
      derniere = i;
    }
  }
  return attaques;
}

function mediane(valeurs) {
  const triees = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(triees.length / 2);
  return triees.length % 2
    ? triees[milieu]
    : (triees[milieu - 1] + triees[milieu]) / 2;
}

/**
 * Compare les attaques détectées à la grille de clics.
 * On utilise la médiane et non la moyenne : une note ratée ou un clic
 * manqué ne doit pas fausser tout le résultat.
 *
 * @param {number[]} attaques indices d'échantillon dans le signal capté
 * @param {number[]} clics instants des clics, en secondes (horloge audio)
 * @param {number} debutCapture instant du premier échantillon capté
 * @param {number} frequence
 * @param {number} tolerance écart maximal accepté, en secondes
 * @returns {{latenceMs: number, dispersionMs: number, retenues: number,
 *            attendues: number, ecarts: number[]}|null}
 */
export function mesurerDecalage(attaques, clics, debutCapture, frequence, tolerance = 0.25) {
  const ecarts = [];

  for (const clic of clics) {
    let meilleur = null;
    for (const attaque of attaques) {
      const instant = debutCapture + attaque / frequence;
      const ecart = instant - clic;
      if (Math.abs(ecart) > tolerance) continue;
      if (meilleur === null || Math.abs(ecart) < Math.abs(meilleur)) meilleur = ecart;
    }
    if (meilleur !== null) ecarts.push(meilleur * 1000);
  }

  if (ecarts.length < 3) return null; // trop peu de notes exploitables

  const latenceMs = mediane(ecarts);
  // Écart absolu médian : plus parlant que l'écart-type quand il reste
  // une note aberrante, et il dit si la mesure est fiable.
  const dispersionMs = mediane(ecarts.map((e) => Math.abs(e - latenceMs)));

  return {
    latenceMs,
    dispersionMs,
    retenues: ecarts.length,
    attendues: clics.length,
    ecarts,
  };
}
