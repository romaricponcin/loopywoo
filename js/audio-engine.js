/* ═══════════════════════════════════════════════════════════════
   Loopywoo — moteur audio (étape 2)
   Contexte audio, entrée instrument, monitoring, analyse de niveau.
   Le contexte n'est créé qu'après un geste utilisateur (contrainte
   des navigateurs mobiles).
   ═══════════════════════════════════════════════════════════════ */

/**
 * Limiteur transparent de bout de chaîne. Empiler quatre pistes et des
 * overdubs fait vite dépasser 0 dBFS ; il n'agit que sur les crêtes.
 * Partagé par l'écoute et l'export, pour que le fichier sonne comme le mix.
 * @param {BaseAudioContext} contexte
 */
export function creerLimiteur(contexte) {
  const limiteur = contexte.createDynamicsCompressor();
  limiteur.threshold.value = -3;
  limiteur.knee.value = 6;
  limiteur.ratio.value = 12;
  limiteur.attack.value = 0.003;
  limiteur.release.value = 0.15;
  return limiteur;
}

export class MoteurAudio {
  constructor() {
    this.contexte = null;
    this.flux = null;
    this.sourceEntree = null;
    this.analyseur = null;
    this.donneesAnalyse = null;
    this.gainMonitoring = null;
    this.analyseurAccordeur = null; // fenêtre longue, pour la détection de hauteur
    this.donneesAccordeur = null;

    this.busSortie = null; // les pistes s'y branchent
    this.limiteur = null; // protection anti-saturation en bout de chaîne
    this.puitsSilencieux = null; // maintient le worklet dans le graphe
    this.noeudEnregistreur = null;
    this.surBlocCapture = null; // consommateur courant de la capture
    this.latenceMs = 0; // compensation, entrée instrument uniquement
  }

  get actif() {
    return this.contexte !== null && this.flux !== null;
  }

  /** À appeler depuis un geste utilisateur (clic/tap). */
  async initialiser() {
    if (!this.contexte) {
      this.contexte = new AudioContext({ latencyHint: "interactive" });
    }
    if (this.contexte.state === "suspended") {
      await this.contexte.resume();
    }
    if (!this.busSortie) {
      this.limiteur = creerLimiteur(this.contexte);
      this.limiteur.connect(this.contexte.destination);
      this.busSortie = this.contexte.createGain();
      this.busSortie.connect(this.limiteur);
    }
    if (!this.puitsSilencieux) {
      this.puitsSilencieux = this.contexte.createGain();
      this.puitsSilencieux.gain.value = 0;
      this.puitsSilencieux.connect(this.contexte.destination);
    }
  }

  /**
   * Capture l'entrée audio (signal brut, sans traitement : la basse
   * n'aime ni l'annulation d'écho ni le contrôle de gain automatique).
   * @param {string} [idPeripherique] périphérique précis, sinon défaut
   */
  async demarrerEntree(idPeripherique) {
    await this.initialiser();

    const contraintes = {
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        ...(idPeripherique ? { deviceId: { exact: idPeripherique } } : {}),
      },
      video: false,
    };

    const flux = await navigator.mediaDevices.getUserMedia(contraintes);
    this.arreterEntree();
    this.flux = flux;

    if (!this.analyseur) {
      this.analyseur = this.contexte.createAnalyser();
      this.analyseur.fftSize = 2048;
      this.donneesAnalyse = new Float32Array(this.analyseur.fftSize);
    }
    if (!this.analyseurAccordeur) {
      // Fenêtre longue : il faut plusieurs périodes d'un mi grave (41 Hz)
      // pour que l'autocorrélation soit fiable. 8192 échantillons ≈ 170 ms.
      this.analyseurAccordeur = this.contexte.createAnalyser();
      this.analyseurAccordeur.fftSize = 8192;
      this.donneesAccordeur = new Float32Array(this.analyseurAccordeur.fftSize);
    }
    if (!this.gainMonitoring) {
      this.gainMonitoring = this.contexte.createGain();
      this.gainMonitoring.gain.value = 0;
      this.gainMonitoring.connect(this.contexte.destination);
    }

    this.sourceEntree = this.contexte.createMediaStreamSource(flux);
    this.sourceEntree.connect(this.analyseur);
    this.sourceEntree.connect(this.analyseurAccordeur);
    this.sourceEntree.connect(this.gainMonitoring);
    if (this.noeudEnregistreur) {
      this.sourceEntree.connect(this.noeudEnregistreur);
    }
  }

  arreterEntree() {
    if (this.sourceEntree) {
      this.sourceEntree.disconnect();
      this.sourceEntree = null;
    }
    if (this.flux) {
      this.flux.getTracks().forEach((piste) => piste.stop());
      this.flux = null;
    }
  }

  /** Les libellés ne sont complets qu'une fois la permission accordée. */
  async listerPeripheriquesEntree() {
    const peripheriques = await navigator.mediaDevices.enumerateDevices();
    return peripheriques.filter((p) => p.kind === "audioinput");
  }

  get idPeripheriqueActuel() {
    const piste = this.flux?.getAudioTracks()[0];
    return piste ? piste.getSettings().deviceId ?? null : null;
  }

  /** Monitoring : rampe courte pour éviter les clics. */
  reglerMonitoring(actif) {
    if (!this.gainMonitoring) return;
    const maintenant = this.contexte.currentTime;
    this.gainMonitoring.gain.cancelScheduledValues(maintenant);
    this.gainMonitoring.gain.setTargetAtTime(actif ? 1 : 0, maintenant, 0.015);
  }

  /* ── Capture pour les boucles ──────────────────────────────── */

  /**
   * Prépare le worklet d'enregistrement (une seule instance partagée :
   * une seule piste enregistre à la fois).
   */
  async preparerEnregistreur() {
    if (this.noeudEnregistreur) return;
    await this.contexte.audioWorklet.addModule("worklets/recorder-worklet.js");

    this.noeudEnregistreur = new AudioWorkletNode(this.contexte, "enregistreur", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    // Sortie muette : garde le nœud dans le graphe de rendu
    this.noeudEnregistreur.connect(this.puitsSilencieux);
    if (this.sourceEntree) this.sourceEntree.connect(this.noeudEnregistreur);

    this.noeudEnregistreur.port.onmessage = (evenement) => {
      this.surBlocCapture?.(evenement.data);
    };
  }

  /** @param {(bloc: Float32Array) => void} surBloc */
  demarrerCapture(surBloc) {
    this.surBlocCapture = surBloc;
    this.noeudEnregistreur.port.postMessage("demarrer");
    return this.contexte.currentTime;
  }

  arreterCapture() {
    this.noeudEnregistreur?.port.postMessage("arreter");
    this.surBlocCapture = null;
  }

  /** Compensation de latence exprimée en échantillons. */
  get latenceEchantillons() {
    return Math.max(0, Math.round((this.latenceMs / 1000) * this.contexte.sampleRate));
  }

  /** Bloc temporel long de l'entrée, pour l'accordeur. */
  echantillonsEntree() {
    if (!this.analyseurAccordeur || !this.flux) return null;
    this.analyseurAccordeur.getFloatTimeDomainData(this.donneesAccordeur);
    return this.donneesAccordeur;
  }

  /** Niveau instantané de l'entrée : { rms, crete } entre 0 et ~1. */
  mesurerNiveau() {
    if (!this.analyseur || !this.flux) return { rms: 0, crete: 0 };
    this.analyseur.getFloatTimeDomainData(this.donneesAnalyse);
    let somme = 0;
    let crete = 0;
    for (const echantillon of this.donneesAnalyse) {
      const absolu = Math.abs(echantillon);
      somme += echantillon * echantillon;
      if (absolu > crete) crete = absolu;
    }
    return { rms: Math.sqrt(somme / this.donneesAnalyse.length), crete };
  }
}
