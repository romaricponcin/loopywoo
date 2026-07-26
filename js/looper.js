/* ═══════════════════════════════════════════════════════════════
   Loopywoo — pistes de boucle (étape 3)
   PisteBoucle est cliente du transport : elle ne connaît pas d'autre
   horloge que lui. Overdub, undo et rapports ×½/×2 : étape 4.
   ═══════════════════════════════════════════════════════════════ */

const FONDU_SECONDES = 0.002; // micro-fondu anti-clic aux extrémités

export class PisteBoucle {
  /**
   * @param {number} numero
   * @param {import("./audio-engine.js").MoteurAudio} moteur
   * @param {import("./transport.js").Transport} transport
   */
  constructor(numero, moteur, transport) {
    this.numero = numero;
    this.moteur = moteur;
    this.transport = transport;

    this.etat = "vide"; // vide | rec | lecture | stop
    this.tampon = null;
    this.source = null;

    this.gain = moteur.contexte.createGain();
    this.gain.connect(moteur.busSortie);
    this.volume = 0.8;
    this.muet = false;
    this._appliquerGain();

    this.blocs = [];
    this.echantillonsCollectes = 0;
    this.echantillonsVises = null;
    this.debutCapture = 0;

    this.surChangementEtat = () => {};
  }

  get vide() {
    return this.tampon === null;
  }

  get duree() {
    return this.tampon ? this.tampon.duration : 0;
  }

  _changerEtat(etat) {
    this.etat = etat;
    this.surChangementEtat(this);
  }

  _appliquerGain() {
    const cible = this.muet ? 0 : this.volume;
    const maintenant = this.moteur.contexte.currentTime;
    this.gain.gain.cancelScheduledValues(maintenant);
    this.gain.gain.setTargetAtTime(cible, maintenant, 0.01);
  }

  reglerVolume(valeur) {
    this.volume = valeur;
    this._appliquerGain();
  }

  reglerMuet(muet) {
    this.muet = muet;
    this._appliquerGain();
  }

  /* ── Enregistrement ─────────────────────────────────────────── */

  /** Action principale du gros bouton : dépend de l'état courant. */
  basculer() {
    if (this.etat === "rec") return this.terminerEnregistrement();
    if (this.etat === "lecture") return this.arreter();
    if (this.etat === "stop") return this.lire();
    return this.enregistrer();
  }

  enregistrer() {
    this.blocs = [];
    this.echantillonsCollectes = 0;

    const frequence = this.moteur.contexte.sampleRate;
    const latence = this.moteur.latenceEchantillons;

    // En quantifié — ou calé sur une maîtresse existante — la durée est
    // connue d'avance : la fermeture se fait au compte d'échantillons,
    // donc à l'échantillon près (aucun setTimeout dans la boucle).
    let dureeVisee = null;
    if (this.transport.demarre) {
      dureeVisee = this.transport.dureeMaitresse;
    } else if (this.transport.mode === "quantifie") {
      dureeVisee = this.transport.dureeQuantifiee;
    }
    this.echantillonsVises =
      dureeVisee === null ? null : Math.round(dureeVisee * frequence) + latence;

    this.debutCapture = this.moteur.demarrerCapture((bloc) => {
      this.blocs.push(bloc);
      this.echantillonsCollectes += bloc.length;
      if (
        this.echantillonsVises !== null &&
        this.echantillonsCollectes >= this.echantillonsVises
      ) {
        this.terminerEnregistrement();
      }
    });

    // Si une boucle maîtresse existe, l'enregistrement part de la position
    // courante : on mémorise la phase pour recoller le tampon au bon endroit.
    this.phaseDebut = this.transport.demarre ? this.transport.positionCourante() : 0;

    this._changerEtat("rec");
  }

  terminerEnregistrement() {
    if (this.etat !== "rec") return;
    this.moteur.arreterCapture();

    const frequence = this.moteur.contexte.sampleRate;
    const latence = this.moteur.latenceEchantillons;

    const dureeVisee =
      this.echantillonsVises !== null
        ? (this.echantillonsVises - latence) / frequence
        : this.moteur.contexte.currentTime - this.debutCapture;

    const longueur = Math.max(1, Math.round(dureeVisee * frequence));

    // Si le transport tournait déjà, l'enregistrement a commencé en cours
    // de boucle : on fait tourner le tampon pour que son index 0 corresponde
    // à la position 0 de la boucle maîtresse.
    const rotation = this.transport.demarre
      ? Math.round(this.phaseDebut * frequence) % longueur
      : 0;
    this.tampon = this._assembler(longueur, latence, rotation);

    if (!this.transport.demarre) {
      // Première boucle : elle devient la référence du projet. L'index 0 du
      // tampon correspond au clic de l'utilisateur (la latence d'entrée a
      // déjà été ôtée), donc l'origine du transport est ce clic.
      this.transport.definirMaitresse(this.tampon.duration, this.debutCapture);
    }

    this.echantillonsVises = null;
    this.blocs = [];
    this.lire();
  }

  /**
   * Concatène les blocs capturés en un AudioBuffer d'exactement
   * `longueur` échantillons : saute la latence d'entrée (`decalage`)
   * et place l'échantillon capturé k à l'index (rotation + k) % longueur.
   */
  _assembler(longueur, decalage, rotation = 0) {
    const contexte = this.moteur.contexte;
    const tampon = contexte.createBuffer(1, longueur, contexte.sampleRate);
    const sortie = tampon.getChannelData(0);

    let indexSource = 0; // position absolue dans le flux capturé
    for (const bloc of this.blocs) {
      for (let i = 0; i < bloc.length; i += 1) {
        const k = indexSource + i - decalage; // index dans la prise, latence ôtée
        if (k >= 0 && k < longueur) sortie[(rotation + k) % longueur] = bloc[i];
      }
      indexSource += bloc.length;
      if (indexSource - decalage >= longueur) break;
    }

    this._appliquerFondus(sortie, contexte.sampleRate, rotation);
    return tampon;
  }

  /**
   * Micro-fondu au raccord pour supprimer les clics. Le raccord se situe
   * à `couture` : début du tampon en temps normal, point de départ de la
   * prise quand le tampon a été tourné.
   */
  _appliquerFondus(echantillons, frequence, couture = 0) {
    const total = echantillons.length;
    const n = Math.min(Math.round(FONDU_SECONDES * frequence), Math.floor(total / 4));
    for (let i = 0; i < n; i += 1) {
      const facteur = i / n;
      echantillons[(couture + i) % total] *= facteur; // fondu entrant
      echantillons[(couture - 1 - i + total) % total] *= facteur; // fondu sortant
    }
  }

  /* ── Lecture ────────────────────────────────────────────────── */

  lire() {
    if (this.vide) return;
    this._arreterSource();

    const contexte = this.moteur.contexte;
    const source = contexte.createBufferSource();
    source.buffer = this.tampon;
    source.loop = true;
    source.connect(this.gain);

    // Phase : on entre dans la boucle là où en est le transport, pour
    // rester calé même si le démarrage arrive quelques ms en retard.
    const position = this.transport.demarre
      ? this.transport.positionCourante() % this.tampon.duration
      : 0;
    source.start(contexte.currentTime, position);

    this.source = source;
    this._changerEtat("lecture");
  }

  arreter() {
    this._arreterSource();
    if (!this.vide) this._changerEtat("stop");
  }

  effacer() {
    if (this.etat === "rec") this.moteur.arreterCapture();
    this._arreterSource();
    this.tampon = null;
    this.blocs = [];
    this.echantillonsCollectes = 0;
    this.echantillonsVises = null;
    this._changerEtat("vide");
  }

  _arreterSource() {
    if (!this.source) return;
    try {
      this.source.stop();
    } catch {
      // déjà arrêtée
    }
    this.source.disconnect();
    this.source = null;
  }

  /** Progression [0, 1] pour l'anneau SVG. */
  progression() {
    if (this.etat === "rec") {
      if (this.echantillonsVises === null) return 0; // durée libre : inconnue
      return Math.min(1, this.echantillonsCollectes / this.echantillonsVises);
    }
    if (this.etat === "lecture" && this.tampon && this.transport.demarre) {
      return (this.transport.positionCourante() % this.tampon.duration) / this.tampon.duration;
    }
    return 0;
  }
}
