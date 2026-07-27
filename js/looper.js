/* ═══════════════════════════════════════════════════════════════
   Loopywoo — pistes de boucle (étapes 3 et 4)
   PisteBoucle est cliente du transport : elle ne connaît pas d'autre
   horloge que lui. Toutes les durées sont calculées en échantillons,
   ce qui rend les fermetures exactes et interdit toute dérive.
   ═══════════════════════════════════════════════════════════════ */

const FONDU_SECONDES = 0.002; // micro-fondu anti-clic au raccord
const PRE_ATTAQUE = 0.005; // gardé avant la note déclenchante, pour son attaque
const ATTENTE_MAX = 60; // secondes d'attente d'une note avant d'abandonner

export class PisteBoucle {
  /**
   * @param {number} numero
   * @param {import("./audio-engine.js").MoteurAudio} moteur
   * @param {import("./transport.js").Transport} transport
   */
  constructor(numero, moteur, transport, batterie = null) {
    this.numero = numero;
    this.moteur = moteur;
    this.transport = transport;
    this.batterie = batterie;

    this.etat = "vide"; // vide | attente | rec | overdub | lecture | stop
    this.tampon = null;
    this.tamponAvantOverdub = null; // un niveau d'undo
    this.source = null;
    this.rapport = 1; // ×½, ×1 ou ×2 par rapport à la boucle maîtresse

    this.gain = moteur.contexte.createGain();
    this.gain.connect(moteur.busSortie);
    this.volume = 0.8;
    this.muet = false;
    this.solo = false;
    // Dès qu'une piste est en solo, les autres se taisent : la piste ne peut
    // pas le savoir seule, l'orchestrateur lui fournit la réponse.
    this.soloActifQuelquePart = () => false;
    this._appliquerGain();

    this.blocs = [];
    this.echantillonsCollectes = 0;
    this.echantillonsIgnores = 0; // attente de frontière + latence d'entrée
    this.echantillonsVises = null;
    this.phaseDebut = 0;
    this.attenteSecondes = 0; // délai avant le début utile de la prise
    this.evenementsPads = []; // frappes journalisées pendant la prise
    this.seuilDeclenchement = null; // non nul = on attend une note
    this.dureeVisee = null;

    this.surChangementEtat = () => {};
    this.surMessage = () => {};
  }

  get vide() {
    return this.tampon === null;
  }

  get duree() {
    return this.tampon ? this.tampon.duration : 0;
  }

  get enPrise() {
    return this.etat === "attente" || this.etat === "rec" || this.etat === "overdub";
  }

  get peutAnnuler() {
    return this.tamponAvantOverdub !== null;
  }

  _changerEtat(etat) {
    this.etat = etat;
    this.surChangementEtat(this);
  }

  /** Le solo l'emporte sur le mute : c'est la règle partout ailleurs. */
  get sonore() {
    return this.soloActifQuelquePart() ? this.solo : !this.muet;
  }

  /** Piste que l'on entend réellement — sert aussi à l'export. */
  get audible() {
    return !this.vide && this.sonore;
  }

  _appliquerGain() {
    const cible = this.sonore ? this.volume : 0;
    const maintenant = this.moteur.contexte.currentTime;
    this.gain.gain.cancelScheduledValues(maintenant);
    this.gain.gain.setTargetAtTime(cible, maintenant, 0.01);
  }

  /** À rappeler quand le solo d'une autre piste change la donne. */
  rafraichirGain() {
    this._appliquerGain();
  }

  reglerVolume(valeur) {
    this.volume = valeur;
    this._appliquerGain();
  }

  reglerMuet(muet) {
    this.muet = muet;
    this._appliquerGain();
  }

  reglerSolo(solo) {
    this.solo = solo;
    this._appliquerGain();
  }

  reglerRapport(rapport) {
    if (this.vide) this.rapport = rapport;
  }

  /* ── Bouton principal ───────────────────────────────────────── */

  basculer() {
    if (this.enPrise) return this.terminerPrise();
    if (this.etat === "lecture") return this.overdub();
    if (this.etat === "stop") return this.lire();
    return this.enregistrer();
  }

  /* ── Prises (enregistrement et overdub) ─────────────────────── */

  /**
   * @param {object} [options]
   * @param {number} [options.attente] délai avant le début utile, en secondes
   *   (décompte du métronome).
   * @param {number} [options.seuil] amplitude à partir de laquelle la prise
   *   démarre (déclenchement à la première note). Exclusif avec `attente`.
   *
   * Si le transport tourne déjà, ces deux options sont ignorées : c'est la
   * prochaine frontière de boucle qui commande, pour rester en place.
   */
  enregistrer({ attente: attenteImposee = 0, seuil = null } = {}) {
    const frequence = this.moteur.contexte.sampleRate;
    const latence = this.moteur.latenceEchantillons;

    // Durée visée : imposée par la maîtresse (au rapport près) ou par le
    // mode quantifié. En mode libre sans maîtresse, c'est l'utilisateur
    // qui ferme la boucle.
    let dureeVisee = null;
    if (this.transport.demarre) {
      dureeVisee = this.transport.dureeMaitresse * this.rapport;
    } else if (this.transport.mode === "quantifie") {
      dureeVisee = this.transport.dureeQuantifiee;
    }

    // Si le transport tourne, la prise démarre à la prochaine frontière :
    // on capture tout de suite mais on ignore les échantillons d'attente.
    let attente = Math.max(0, attenteImposee);
    let seuilRetenu = seuil;
    if (this.transport.demarre) {
      const frontiere = this.transport.prochaineFrontiere();
      attente = Math.max(0, frontiere - this.moteur.contexte.currentTime);
      seuilRetenu = null; // la frontière prime : pas d'attente de note
      this.phaseDebut = this.transport.positionDans(dureeVisee, frontiere);
    } else {
      this.phaseDebut = 0;
    }

    this._lancerPrise(dureeVisee, attente, frequence, latence, seuilRetenu);
    this._changerEtat(seuilRetenu !== null || attente > 0.01 ? "attente" : "rec");
  }

  overdub() {
    if (this.vide) return;
    const frequence = this.moteur.contexte.sampleRate;
    const latence = this.moteur.latenceEchantillons;

    // Sauvegarde pour l'undo, puis prise d'un cycle complet à partir
    // d'ici : en bouclant, elle couvre exactement toute la boucle.
    this.tamponAvantOverdub = this._copierTampon(this.tampon);
    this.phaseDebut = this.transport.positionDans(this.duree);

    this._lancerPrise(this.duree, 0, frequence, latence);
    this._changerEtat("overdub");
  }

  _lancerPrise(dureeVisee, attente, frequence, latence, seuil = null) {
    this.blocs = [];
    this.evenementsPads = [];
    this.echantillonsCollectes = 0;
    this.attenteSecondes = attente;
    this.dureeVisee = dureeVisee;
    this.seuilDeclenchement = seuil;
    this.echantillonsIgnores = Math.round(attente * frequence) + latence;
    this.echantillonsVises =
      dureeVisee === null || seuil !== null
        ? null // en attente de note, la cible se calcule au déclenchement
        : Math.round(dureeVisee * frequence) + this.echantillonsIgnores;

    this.debutCapture = this.moteur.demarrerCapture((bloc) => {
      const debutBloc = this.echantillonsCollectes;
      this.blocs.push(bloc);
      this.echantillonsCollectes += bloc.length;

      if (this.seuilDeclenchement !== null) {
        this._guetterNote(bloc, debutBloc, frequence);
        return; // rien d'autre tant que la note n'est pas venue
      }

      if (
        this.etat === "attente" &&
        this.echantillonsCollectes >= this.echantillonsIgnores
      ) {
        this._changerEtat("rec");
      }
      if (
        this.echantillonsVises !== null &&
        this.echantillonsCollectes >= this.echantillonsVises
      ) {
        this.terminerPrise();
      }
    });
  }

  /** Cherche la première note au-dessus du seuil dans le bloc capturé. */
  _guetterNote(bloc, debutBloc, frequence) {
    for (let i = 0; i < bloc.length; i += 1) {
      if (Math.abs(bloc[i]) >= this.seuilDeclenchement) {
        this._declencherSurNote(debutBloc + i, frequence);
        return;
      }
    }
    if (this.echantillonsCollectes > ATTENTE_MAX * frequence) {
      this.surMessage(
        "Aucune note détectée après une minute — enregistrement annulé. Baisse le seuil dans les paramètres si besoin."
      );
      this.arreter();
    }
  }

  /**
   * La note est là : on fait comme si la prise avait commencé un rien
   * avant elle, pour ne pas rogner l'attaque.
   */
  _declencherSurNote(indexNote, frequence) {
    const latence = this.moteur.latenceEchantillons;
    const preAttaque = Math.round(PRE_ATTAQUE * frequence);

    this.seuilDeclenchement = null;
    this.echantillonsIgnores = Math.max(0, indexNote - preAttaque);
    // Instant réel de la note : la latence d'entrée l'a fait arriver en retard.
    this.attenteSecondes = Math.max(
      0,
      (this.echantillonsIgnores - latence) / frequence
    );
    if (this.dureeVisee !== null) {
      this.echantillonsVises =
        Math.round(this.dureeVisee * frequence) + this.echantillonsIgnores;
    }
    this._changerEtat("rec");
  }

  terminerPrise() {
    if (!this.enPrise) return;
    const etaitOverdub = this.etat === "overdub";
    this.moteur.arreterCapture();

    const frequence = this.moteur.contexte.sampleRate;

    const dureeVisee =
      this.echantillonsVises !== null
        ? (this.echantillonsVises - this.echantillonsIgnores) / frequence
        : this.moteur.contexte.currentTime -
          this.debutCapture -
          this.echantillonsIgnores / frequence;

    const longueur = Math.max(1, Math.round(dureeVisee * frequence));
    const rotation = Math.round(this.phaseDebut * frequence) % longueur;
    const prise = this._assembler(longueur, this.echantillonsIgnores, rotation);
    // Les pads sont ajoutés après les fondus : ils ne subissent ni la
    // latence d'entrée ni l'atténuation du raccord.
    this._rendrePads(prise, rotation, frequence);

    if (etaitOverdub) {
      this._melanger(this.tampon, prise);
    } else {
      this.tampon = prise;
      if (!this.transport.demarre) {
        // Première boucle du projet : elle devient la référence. L'index 0
        // du tampon correspond au début utile de la prise — après le
        // décompte ou la note déclenchante, latence d'entrée déjà ôtée.
        this.transport.definirMaitresse(
          this.tampon.duration,
          this.debutCapture + this.attenteSecondes
        );
      }
    }

    this.echantillonsVises = null;
    this.echantillonsIgnores = 0;
    this.blocs = [];
    this.evenementsPads = [];
    this.lire();
  }

  /* ── Percussions : journal d'événements ─────────────────────── */

  /**
   * Journalise une frappe de pad pendant une prise. Les pads sont
   * générés dans le graphe, sans la latence d'entrée de l'instrument :
   * on retient donc l'instant exact plutôt que le signal capté.
   */
  journaliserPad(nom) {
    if (!this.enPrise || this.etat === "attente") return;
    const debutUtile = this.debutCapture + this.attenteSecondes;
    const offset = this.moteur.contexte.currentTime - debutUtile;
    if (offset >= 0) this.evenementsPads.push({ nom, offset });
  }

  /** Écrit les frappes journalisées dans le tampon de la prise. */
  _rendrePads(tampon, rotation, frequence) {
    if (!this.batterie || this.evenementsPads.length === 0) return;
    const sortie = tampon.getChannelData(0);
    const longueur = sortie.length;

    for (const evenement of this.evenementsPads) {
      const son = this.batterie.tampon(evenement.nom);
      if (!son) continue;
      const echantillons = son.getChannelData(0);
      const depart =
        (rotation + Math.round(evenement.offset * frequence)) % longueur;
      // Le son déborde en fin de boucle : il repart au début, comme à la lecture.
      for (let i = 0; i < echantillons.length; i += 1) {
        sortie[(depart + i) % longueur] += echantillons[i];
      }
    }
  }

  /** Annule le dernier overdub (un seul niveau). */
  annuler() {
    if (!this.peutAnnuler) return;
    this.tampon = this.tamponAvantOverdub;
    this.tamponAvantOverdub = null;
    if (this.etat === "lecture") this.lire();
    else this.surChangementEtat(this);
  }

  /* ── Fabrication des tampons ────────────────────────────────── */

  _copierTampon(source) {
    const copie = this.moteur.contexte.createBuffer(
      1,
      source.length,
      source.sampleRate
    );
    copie.getChannelData(0).set(source.getChannelData(0));
    return copie;
  }

  /** Ajoute la prise au tampon existant (overdub). */
  _melanger(tampon, prise) {
    const base = tampon.getChannelData(0);
    const ajout = prise.getChannelData(0);
    const n = Math.min(base.length, ajout.length);
    for (let i = 0; i < n; i += 1) base[i] += ajout[i];
  }

  /**
   * Concatène les blocs capturés en un AudioBuffer d'exactement
   * `longueur` échantillons : saute `decalage` échantillons de tête
   * (attente de frontière + latence d'entrée) et place l'échantillon
   * capturé k à l'index (rotation + k) % longueur.
   */
  _assembler(longueur, decalage, rotation = 0) {
    const contexte = this.moteur.contexte;
    const tampon = contexte.createBuffer(1, longueur, contexte.sampleRate);
    const sortie = tampon.getChannelData(0);

    let indexSource = 0; // position absolue dans le flux capturé
    for (const bloc of this.blocs) {
      for (let i = 0; i < bloc.length; i += 1) {
        const k = indexSource + i - decalage; // index dans la prise utile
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

    // On entre dans la boucle là où en est le transport : la piste reste
    // calée même si le démarrage arrive quelques millisecondes en retard.
    const position = this.transport.positionDans(this.tampon.duration);
    source.start(contexte.currentTime, position);

    this.source = source;
    this._changerEtat("lecture");
  }

  arreter() {
    if (this.enPrise) {
      // Une prise interrompue avant terme ne laisse rien derrière elle.
      const etaitOverdub = this.etat === "overdub";
      this.moteur.arreterCapture();
      this.blocs = [];
      this.evenementsPads = [];
      this.echantillonsVises = null;
      this.echantillonsIgnores = 0;
      this.seuilDeclenchement = null;
      if (etaitOverdub) this.tamponAvantOverdub = null; // rien à annuler
      if (this.vide) return this._changerEtat("vide");
    }
    this._arreterSource();
    if (!this.vide) this._changerEtat("stop");
  }

  effacer() {
    if (this.enPrise) this.moteur.arreterCapture();
    this._arreterSource();
    this.tampon = null;
    this.tamponAvantOverdub = null;
    this.blocs = [];
    this.evenementsPads = [];
    this.echantillonsCollectes = 0;
    this.echantillonsIgnores = 0;
    this.echantillonsVises = null;
    this.seuilDeclenchement = null;
    // Une piste vide ne doit pas continuer d'étouffer les autres par son solo.
    this.solo = false;
    this.muet = false;
    this._appliquerGain();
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
    if (this.etat === "attente") {
      // En attente d'une note, la durée est inconnue : anneau au repos.
      if (this.seuilDeclenchement !== null) return 0;
      return this.echantillonsIgnores
        ? Math.min(1, this.echantillonsCollectes / this.echantillonsIgnores)
        : 0;
    }
    if (this.etat === "rec" || this.etat === "overdub") {
      if (this.echantillonsVises === null) return 0; // durée libre : inconnue
      const utile = this.echantillonsCollectes - this.echantillonsIgnores;
      const total = this.echantillonsVises - this.echantillonsIgnores;
      return Math.min(1, Math.max(0, utile / total));
    }
    if (this.etat === "lecture" && this.tampon) {
      return this.transport.positionDans(this.tampon.duration) / this.tampon.duration;
    }
    return 0;
  }
}
