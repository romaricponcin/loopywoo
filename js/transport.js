/* ═══════════════════════════════════════════════════════════════
   Loopywoo — transport (étape 3)
   Horloge unique du projet, source de vérité du temps musical.
   Basée exclusivement sur AudioContext.currentTime : toutes les
   entités (pistes, métronome, pads, anneaux) interrogent le
   transport, aucune ne maintient sa propre horloge.
   ═══════════════════════════════════════════════════════════════ */

export class Transport {
  /** @param {AudioContext} contexte */
  constructor(contexte) {
    this.contexte = contexte;
    this.tempo = 120; // BPM
    this.signature = 4; // temps par mesure (4/4 ou 3/4)
    this.mode = "quantifie"; // "libre" | "quantifie"
    this.longueurMesures = 4; // 1, 2, 4 ou 8 (mode quantifié)
    this.origine = null; // currentTime du début de la boucle maîtresse
    this.dureeMaitresse = null; // secondes
  }

  /** Durée d'une mesure au tempo courant, en secondes. */
  get dureeMesure() {
    return (60 / this.tempo) * this.signature;
  }

  /** Durée de boucle imposée en mode quantifié, en secondes. */
  get dureeQuantifiee() {
    return this.dureeMesure * this.longueurMesures;
  }

  get demarre() {
    return this.origine !== null && this.dureeMaitresse !== null;
  }

  /** La première boucle enregistrée fixe la référence. */
  definirMaitresse(duree, origine) {
    this.dureeMaitresse = duree;
    this.origine = origine;
  }

  reinitialiser() {
    this.origine = null;
    this.dureeMaitresse = null;
  }

  /** Position dans la boucle maîtresse, en secondes [0, dureeMaitresse). */
  positionCourante() {
    return this.positionDans(this.dureeMaitresse);
  }

  /**
   * Position dans un cycle de durée quelconque (piste en ×½ ou ×2),
   * mesurée depuis l'origine commune.
   * @param {number} duree
   * @param {number} [temps] instant évalué, par défaut maintenant
   */
  positionDans(duree, temps = this.contexte.currentTime) {
    if (!this.demarre || !duree) return 0;
    const ecoule = temps - this.origine;
    return ((ecoule % duree) + duree) % duree;
  }

  /** currentTime de la prochaine frontière de boucle maîtresse. */
  prochaineFrontiere() {
    if (!this.demarre) return this.contexte.currentTime;
    const ecoule = this.contexte.currentTime - this.origine;
    const cycles = Math.ceil(ecoule / this.dureeMaitresse);
    return this.origine + cycles * this.dureeMaitresse;
  }

  /**
   * Tempo implicite d'une boucle libre : on cherche le nombre de
   * mesures (1 à 8) qui donne un BPM plausible, à titre indicatif.
   */
  estimerTempo(duree) {
    let meilleur = null;
    for (const mesures of [1, 2, 3, 4, 6, 8]) {
      const bpm = (60 * this.signature * mesures) / duree;
      const ecart = Math.min(
        Math.abs(bpm - 100),
        bpm >= 60 && bpm <= 180 ? 0 : Infinity
      );
      if (meilleur === null || ecart < meilleur.ecart) {
        meilleur = { bpm, ecart };
      }
    }
    return Math.round(meilleur.bpm);
  }
}
