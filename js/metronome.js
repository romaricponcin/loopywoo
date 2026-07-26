/* ═══════════════════════════════════════════════════════════════
   Loopywoo — métronome (étape 5)
   Client du transport : il ne décide ni du tempo ni de la signature,
   il les lit. Ordonnancement par anticipation — un minuteur réveille
   le planificateur, mais chaque clic est placé sur l'horloge audio,
   seule garante de la précision.
   ═══════════════════════════════════════════════════════════════ */

const PERIODE_REVEIL = 25; // ms entre deux passages du planificateur
const AVANCE = 0.12; // secondes de clics planifiés d'avance

export class Metronome {
  /**
   * @param {AudioContext} contexte
   * @param {import("./transport.js").Transport} transport
   * @param {AudioNode} destination
   */
  constructor(contexte, transport, destination) {
    this.contexte = contexte;
    this.transport = transport;

    this.gain = contexte.createGain();
    this.gain.gain.value = 0.5;
    this.gain.connect(destination);

    this.actif = false;
    this.minuteur = null;
    this.origineLibre = 0;
    this.prochainTemps = 0;
  }

  /** Origine de la grille : celle du transport s'il tourne. */
  get origine() {
    return this.transport.demarre ? this.transport.origine : this.origineLibre;
  }

  get intervalle() {
    return 60 / this.transport.tempo;
  }

  reglerVolume(valeur) {
    this.gain.gain.setTargetAtTime(valeur, this.contexte.currentTime, 0.01);
  }

  demarrer() {
    if (this.actif) return;
    this.actif = true;
    if (!this.transport.demarre) this.origineLibre = this.contexte.currentTime;
    this.prochainTemps = 0;
    this.minuteur = setInterval(() => this._planifier(), PERIODE_REVEIL);
    this._planifier();
  }

  arreter() {
    this.actif = false;
    clearInterval(this.minuteur);
    this.minuteur = null;
  }

  /** Le tempo ou la signature a changé : on refait la grille. */
  reinitialiser() {
    if (!this.actif) return;
    if (!this.transport.demarre) this.origineLibre = this.contexte.currentTime;
    this.prochainTemps = 0;
  }

  /** Instant du début de la prochaine mesure, pour caler un décompte. */
  prochaineMesure() {
    const dureeMesure = this.intervalle * this.transport.signature;
    const ecoule = this.contexte.currentTime - this.origine;
    const mesures = Math.max(0, Math.ceil(ecoule / dureeMesure));
    return this.origine + mesures * dureeMesure;
  }

  _planifier() {
    const maintenant = this.contexte.currentTime;
    const intervalle = this.intervalle;
    const origine = this.origine;

    let n = Math.max(this.prochainTemps, Math.ceil((maintenant - origine) / intervalle));
    while (origine + n * intervalle < maintenant + AVANCE) {
      const accentue = n % this.transport.signature === 0;
      this._clic(origine + n * intervalle, accentue);
      n += 1;
    }
    this.prochainTemps = n;
  }

  /** Clic court : sinus bref, plus aigu sur le premier temps. */
  _clic(temps, accentue) {
    const osc = this.contexte.createOscillator();
    osc.type = "sine";
    osc.frequency.value = accentue ? 1600 : 1000;

    const enveloppe = this.contexte.createGain();
    enveloppe.gain.setValueAtTime(0.0001, temps);
    enveloppe.gain.exponentialRampToValueAtTime(accentue ? 1 : 0.6, temps + 0.002);
    enveloppe.gain.exponentialRampToValueAtTime(0.0001, temps + 0.05);

    osc.connect(enveloppe).connect(this.gain);
    osc.start(temps);
    osc.stop(temps + 0.06);
  }
}
